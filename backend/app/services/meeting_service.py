import shutil
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from app.core.config import settings
from app.repositories.meeting_repository import MeetingRepository
from app.services.audio_service import AudioService
from app.services.llm_service import LLMService
from app.services.glossary_service import all_terms
from app.services.transcript_cleanup import clean_text
from app.services.transcription_service import TranscriptionService
from app.services.usage_service import record_transcription
from app.utils.logger import logger


class MeetingService:
    """The transcription pipeline: split -> transcribe pieces in parallel -> save segments."""

    def __init__(self):
        self.audio_service = AudioService()
        self.transcription_service = TranscriptionService()
        self.llm_service = LLMService()

    def process(self, db, meeting_id: str) -> None:
        meeting = MeetingRepository.get_meeting_by_id(db, meeting_id)
        if not meeting:
            return

        from app.services.media_store import materialize
        try:
            with materialize(meeting) as media:
                self._process_media(db, meeting, media)
        except Exception:
            db.rollback()
            MeetingRepository.update_meeting(db, meeting_id, {
                "status": "failed", "error": "Recording unavailable. Check storage and retry."})
            raise RuntimeError("Recording unavailable") from None

    def _process_media(self, db, meeting, media):
        meeting_id = meeting.id
        pieces_dir = media.parent / "pieces"

        try:
            info = self.audio_service.probe(media)
            if getattr(meeting, "diarize", False) and self.audio_service.has_ffmpeg():
                segments = self._try_diarize(db, meeting_id, media, pieces_dir, info)
                if segments is not None:
                    self._save(db, meeting_id, segments)
                    return
            pieces = self.audio_service.split(media, pieces_dir)
            MeetingRepository.update_meeting(db, meeting_id, {
                "status": "transcribing",
                "progress_total": len(pieces),
                "progress_done": 0,
                "duration": info["duration"] or (pieces[-1][1] or pieces[-1][0] + settings.CHUNK_SECONDS),
                "has_video": info["has_video"],
            })

            texts = self._transcribe_pieces(db, meeting_id, pieces, meeting.context or "")
            record_transcription(settings.TRANSCRIBE_MODEL,
                                 self._audio_seconds(pieces, info["duration"]), meeting_id)
            segments = self._build_segments(pieces, texts, info["duration"])
            segments = self.improve_segments(segments)
            self._save(db, meeting_id, segments)
        except Exception as error:  # keep the media, show the reason in the UI
            logger.error("meeting %s failed: %s", meeting_id, error)
            MeetingRepository.update_meeting(db, meeting_id, {"status": "failed", "error": str(error)})
        finally:
            shutil.rmtree(pieces_dir, ignore_errors=True)

    @staticmethod
    def _save(db, meeting_id: str, segments: list[dict]) -> None:
        updated = MeetingRepository.update_meeting(db, meeting_id, {
            "segments": segments, "status": "transcribed", "error": None,
        })
        from app.database.db import engine
        from app.services import search_service
        search_service.index_meeting(engine, updated)

    def _try_diarize(self, db, meeting_id, media: Path, workdir: Path, info: dict) -> list[dict] | None:
        """Transcribe with speaker labels. Returns None (and logs why) when it fails, so
        the caller falls back to the normal transcription instead of failing the meeting."""
        from app.services.diarize_service import DiarizeService
        MeetingRepository.update_meeting(db, meeting_id, {
            "status": "transcribing", "progress_total": 1, "progress_done": 0,
            "duration": info["duration"], "has_video": info["has_video"],
        })

        def on_progress(done: int, total: int) -> None:
            MeetingRepository.update_meeting(db, meeting_id, {"progress_total": total, "progress_done": done})

        try:
            segments, seconds = DiarizeService(self.audio_service, self.transcription_service).transcribe(
                media, workdir / "diarize", on_progress)
        except Exception as error:
            logger.warning("meeting %s: speaker detection failed, using normal transcription: %s", meeting_id, error)
            shutil.rmtree(workdir / "diarize", ignore_errors=True)
            return None
        record_transcription(settings.DIARIZE_MODEL, seconds, meeting_id)
        return self.improve_segments(segments)

    def _transcribe_pieces(self, db, meeting_id, pieces, context) -> list[str]:
        texts: list[str] = [""] * len(pieces)
        done = 0
        with ThreadPoolExecutor(max_workers=settings.TRANSCRIBE_WORKERS) as pool:
            futures = {
                pool.submit(self.transcription_service.transcribe_file, path, context,
                            seconds=(end - start) if end is not None else None): index
                for index, (start, end, path) in enumerate(pieces)
            }
            for future, index in futures.items():
                texts[index] = future.result()
                done += 1
                MeetingRepository.update_meeting(db, meeting_id, {"progress_done": done})
        return texts

    @staticmethod
    def _audio_seconds(pieces, duration) -> float:
        """Seconds of audio sent for transcription (what OpenAI bills)."""
        total = 0.0
        for start, end, _ in pieces:
            if end is None:
                end = duration or start
            total += max(0.0, end - start)
        return total

    @staticmethod
    def _build_segments(pieces, texts, duration) -> list[dict]:
        """One segment per piece, at the piece's real start/end in the meeting."""
        segments = []
        for (start, end, _), text in zip(pieces, texts):
            if not text:
                continue
            if end is None:
                end = duration or start + settings.CHUNK_SECONDS
            segments.append({"start": float(start), "end": float(end), "text": text})
        return segments

    # --- transcript quality ---------------------------------------------------------

    def improve_segments(self, segments: list[dict]) -> list[dict]:
        """Filter invented lines and loops, then let the LLM fix English terms.

        The text as the model produced it is kept in "raw" so nothing is ever lost.
        Any failure here is logged and the uncorrected text is used: a weaker
        transcript is better than a failed meeting.
        """
        for segment in segments:
            segment.setdefault("raw", segment["text"])
            if settings.TRANSCRIPT_FILTER:
                segment["text"] = clean_text(segment["text"])
        segments = [s for s in segments if s["text"]]

        if settings.TRANSCRIPT_LLM_CORRECTION and segments:
            try:
                self._correct_terms(segments)
            except Exception as error:
                logger.warning("term correction skipped: %s", error)
        return segments

    def _correct_terms(self, segments: list[dict]) -> None:
        glossary = all_terms()
        for batch in self._batches(segments, settings.TRANSLATE_CHUNK_CHARS):
            items = [{"i": i, "text": segments[i]["text"]} for i in batch]
            for item in self.llm_service.correct_terms(items, glossary):
                i, text = item.get("i"), (item.get("text") or "").strip()
                if i in batch and self._safe_correction(segments[i]["text"], text):
                    segments[i]["text"] = text

    @staticmethod
    def _batches(segments: list[dict], max_chars: int) -> list[list[int]]:
        batches, current, size = [], [], 0
        for i, segment in enumerate(segments):
            if current and size + len(segment["text"]) > max_chars:
                batches.append(current)
                current, size = [], 0
            current.append(i)
            size += len(segment["text"])
        if current:
            batches.append(current)
        return batches

    @staticmethod
    def _safe_correction(before: str, after: str) -> bool:
        """Accept the LLM's version only if it did not rewrite or drop content.

        Swapping a transliterated word for its English spelling keeps the word count
        about the same (the "الـ" article may be split off), so a big change in length
        means the model summarised or invented text: keep the original then.
        """
        if not after:
            return False
        n_before, n_after = len(before.split()), len(after.split())
        return 0.8 * n_before <= n_after <= 1.3 * n_before + 2
