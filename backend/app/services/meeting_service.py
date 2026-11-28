import shutil
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from app.core.config import settings
from app.repositories.meeting_repository import MeetingRepository
from app.services.audio_service import AudioService
from app.services.transcription_service import TranscriptionService
from app.utils.logger import logger


class MeetingService:
    """The transcription pipeline: split -> transcribe pieces in parallel -> save segments."""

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
            pieces = self.audio_service.split(media, pieces_dir)
            MeetingRepository.update_meeting(db, meeting_id, {
                "status": "transcribing",
                "progress_total": len(pieces),
                "progress_done": 0,
                "duration": info["duration"] or pieces[-1][0] + settings.CHUNK_SECONDS,
                "has_video": info["has_video"],
            })

            texts = self._transcribe_pieces(db, meeting_id, pieces, meeting.context or "")
            segments = self._build_segments(pieces, texts, info["duration"])

            MeetingRepository.update_meeting(db, meeting_id, {
                "segments": segments, "status": "transcribed", "error": None,
            })
        except Exception as error:  # keep the media, show the reason in the UI
            logger.error("meeting %s failed: %s", meeting_id, error)
            MeetingRepository.update_meeting(db, meeting_id, {"status": "failed", "error": str(error)})
        finally:
            shutil.rmtree(pieces_dir, ignore_errors=True)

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
