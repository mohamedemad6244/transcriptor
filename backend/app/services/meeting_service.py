import shutil
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from app.core.config import settings
from app.repositories.meeting_repository import MeetingRepository
from app.services.audio_service import AudioService
from app.services.transcription_service import TranscriptionService
from app.utils.logger import logger


class MeetingService:
    """The transcription pipeline.

    Preferred path: compress the whole file to one small mp3 and diarize it with
    speaker labels. The diarization model accepts ~1400s per request, so short
    meetings go in one call and longer ones are split at silence points; chunk
    2+ requests carry voice references built from the first chunk's speakers so
    labels stay consistent across chunks. Fallback (no ffmpeg, or the diarization
    request fails): split into chunks and transcribe them in parallel without
    speaker labels.
    """

    def __init__(self):
        self.audio_service = AudioService()
        self.transcription_service = TranscriptionService()

    def process(self, db, meeting_id: str) -> None:
        meeting = MeetingRepository.get_meeting_by_id(db, meeting_id)
        if not meeting:
            return

        media = Path(meeting.media_path)
        pieces_dir = media.parent / "pieces"

        try:
            info = self.audio_service.probe(media)
            base_updates = {"duration": info["duration"], "has_video": info["has_video"]}

            single = self.audio_service.compress(media, pieces_dir)
            if single is not None:
                try:
                    MeetingRepository.update_meeting(db, meeting_id, {
                        **base_updates, "status": "transcribing", "progress_total": 1, "progress_done": 0,
                    })
                    segments = self._diarize(single, meeting.context or "")
                    MeetingRepository.update_meeting(db, meeting_id, {
                        **base_updates, "segments": segments, "status": "transcribed",
                        "error": None, "progress_done": 1,
                    })
                    return
                except Exception as error:
                    # Fall back to chunked plain transcription rather than failing the meeting.
                    logger.warning("meeting %s: diarized transcription failed, using chunked fallback: %s",
                                   meeting_id, error)

            pieces = self.audio_service.split(media, pieces_dir)
            MeetingRepository.update_meeting(db, meeting_id, {
                **base_updates,
                "status": "transcribing",
                "progress_total": len(pieces),
                "progress_done": 0,
                "duration": info["duration"] or pieces[-1][0] + settings.CHUNK_SECONDS,
            })

            texts = self._transcribe_pieces(db, meeting_id, pieces, meeting.context or "")
            segments = self._build_segments(pieces, texts, info["duration"])

            MeetingRepository.update_meeting(db, meeting_id, {
                **base_updates, "segments": segments, "status": "transcribed", "error": None,
            })
        except Exception as error:  # keep the media, show the reason in the UI
            logger.error("meeting %s failed: %s", meeting_id, error)
            MeetingRepository.update_meeting(db, meeting_id, {"status": "failed", "error": str(error)})
        finally:
            shutil.rmtree(pieces_dir, ignore_errors=True)

    # ---------- diarized path ----------

    # The diarization model rejects audio longer than ~1400s per request.
    DIARIZE_SINGLE_MAX = 1380.0
    DIARIZE_CHUNK_MAX = 1300.0
    MAX_KNOWN_SPEAKERS = 4

    def _diarize(self, single_file: Path, context: str) -> list[dict]:
        duration = self.audio_service.probe(single_file)["duration"] or 0
        if not duration or duration <= self.DIARIZE_SINGLE_MAX:
            try:
                segments = self.transcription_service.transcribe_file_diarized(single_file, context)
                self._normalize_speakers(segments)
                return segments
            except RuntimeError as error:
                if duration or "longer than" not in str(error):
                    raise
                # Unknown duration and the file was too long for one request: split it.

        chunks = self.audio_service.split_diarize(
            single_file, single_file.parent / "dchunks", self.DIARIZE_CHUNK_MAX)
        if len(chunks) == 1:
            segments = self.transcription_service.transcribe_file_diarized(chunks[0][1], context)
            self._normalize_speakers(segments)
            return segments

        references: list[tuple[str, str]] = []
        all_segments: list[dict] = []
        for index, (offset, chunk_path) in enumerate(chunks):
            segments = self.transcription_service.transcribe_file_diarized(
                chunk_path, context, known_speakers=references or None)
            if index == 0:
                self._normalize_speakers(segments)
                references = self._build_references(chunk_path, segments)
            else:
                self._map_chunk_speakers(segments, references)
            for segment in segments:
                segment["start"] += offset
                segment["end"] += offset
            all_segments.extend(segments)
        return all_segments

    @staticmethod
    def _normalize_speakers(segments: list[dict]) -> dict:
        """Rename raw model labels (A, B, ...) to friendly labels by first appearance
        (Speaker 1, Speaker 2, ...), in place. Returns the friendly-name -> raw mapping."""
        labels: dict[str, str] = {}
        for segment in segments:
            raw = segment.get("speaker") or ""
            friendly = next((f for f, r in labels.items() if r == raw), None)
            if friendly is None:
                friendly = f"Speaker {len(labels) + 1}"
                labels[friendly] = raw
            segment["speaker"] = friendly
        return labels

    def _build_references(self, chunk_path: Path, segments: list[dict]) -> list[tuple[str, str]]:
        """Voice references for the first chunk's speakers (longest clip of each, max 4),
        so later chunks get matching labels from the model."""
        import base64
        longest: dict[str, tuple[dict, float]] = {}
        for segment in segments:
            name = segment.get("speaker") or ""
            length = float(segment.get("end") or 0) - float(segment.get("start") or 0)
            if name and length >= 2.0 and (name not in longest or length > longest[name][1]):
                longest[name] = (segment, length)

        references: list[tuple[str, str]] = []
        for name in list(longest.keys())[: self.MAX_KNOWN_SPEAKERS]:
            segment, length = longest[name]
            clip_path = chunk_path.parent / f"ref_{len(references):02d}.wav"
            try:
                self.audio_service.clip(chunk_path, float(segment["start"]),
                                        min(length, self.REF_CLIP_SECONDS), clip_path)
            except Exception:
                continue
            data_url = "data:audio/wav;base64," + base64.b64encode(clip_path.read_bytes()).decode()
            references.append((name, data_url))
        return references

    REF_CLIP_SECONDS = 8.0

    @staticmethod
    def _map_chunk_speakers(segments: list[dict], references: list[tuple[str, str]]) -> None:
        """After chunk 1, speakers matched via references already carry friendly names.
        Map any leftover raw labels to the next unused friendly numbers."""
        known_names = {name for name, _ in references}
        next_index = len(known_names) + 1
        mapping: dict[str, str] = {}
        for segment in segments:
            raw = segment.get("speaker") or ""
            if raw in known_names:
                continue
            if raw not in mapping:
                while f"Speaker {next_index}" in known_names:
                    next_index += 1
                mapping[raw] = f"Speaker {next_index}"
                next_index += 1
            segment["speaker"] = mapping[raw]

    # ---------- plain chunked path ----------

    def _transcribe_pieces(self, db, meeting_id, pieces, context) -> list[str]:
        texts: list[str] = [""] * len(pieces)
        done = 0
        with ThreadPoolExecutor(max_workers=settings.TRANSCRIBE_WORKERS) as pool:
            futures = {
                pool.submit(self.transcription_service.transcribe_file, path, context): index
                for index, (_, path) in enumerate(pieces)
            }
            for future, index in futures.items():
                texts[index] = future.result()
                done += 1
                MeetingRepository.update_meeting(db, meeting_id, {"progress_done": done})
        return texts

    @staticmethod
    def _build_segments(pieces, texts, duration) -> list[dict]:
        segments = []
        for index, ((start, _), text) in enumerate(zip(pieces, texts)):
            if not text:
                continue
            end = pieces[index + 1][0] if index + 1 < len(pieces) else (duration or start + settings.CHUNK_SECONDS)
            segments.append({"start": float(start), "end": float(end), "text": text})
        return segments
