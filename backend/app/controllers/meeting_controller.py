import os
import shutil
import uuid
from pathlib import Path

from app.core.config import settings
from app.database.db import SessionLocal
from app.repositories.meeting_repository import MeetingRepository
from app.services.export_service import ExportService
from app.services.llm_service import LLMService
from app.services.meeting_service import MeetingService
from app.utils.logger import logger

ALLOWED_EXTENSIONS = {".flac", ".mp3", ".mp4", ".mpeg", ".mpga", ".m4a", ".ogg", ".wav", ".webm"}


class MeetingController:

    def __init__(self):
        self.meeting_service = MeetingService()
        self.llm_service = LLMService()
        self.export_service = ExportService()

    # ---------- upload + transcription ----------

    @staticmethod
    def is_allowed(filename: str) -> bool:
        return Path(filename or "").suffix.lower() in ALLOWED_EXTENSIONS

    def create_meeting(self, db, upload_file, context: str):
        meeting_id = uuid.uuid4().hex[:12]
        extension = Path(upload_file.filename).suffix.lower()
        folder = Path(settings.UPLOAD_DIR) / meeting_id
        folder.mkdir(parents=True, exist_ok=True)
        media_path = folder / f"media{extension}"

        with media_path.open("wb") as out:
            shutil.copyfileobj(upload_file.file, out)

        title = Path(upload_file.filename).stem or "Meeting"
        return MeetingRepository.create_meeting(
            db,
            id=meeting_id,
            title=title,
            filename=upload_file.filename,
            media_path=str(media_path),
            context=context.strip(),
            status="uploaded",
        )

    def process_meeting(self, meeting_id: str):
        """Runs in the background, so it opens its own database session."""
        db = SessionLocal()
        try:
            self.meeting_service.process(db, meeting_id)
        finally:
            db.close()

    # ---------- read / delete ----------

    def get_meetings(self, db):
        return MeetingRepository.get_all_meetings(db)

    def get_meeting_by_id(self, db, meeting_id: str):
        return MeetingRepository.get_meeting_by_id(db, meeting_id)

    def delete_meeting(self, db, meeting_id: str):
        meeting = MeetingRepository.delete_meeting(db, meeting_id)
        if meeting:
            shutil.rmtree(Path(meeting.media_path).parent, ignore_errors=True)
        return meeting

    # ---------- speakers ----------

    def rename_speakers(self, db, meeting_id: str, renames: dict):
        """Rename speaker labels everywhere they appear: transcript, English
        transcript, and summary action-item owners (which feed the tasks
        dashboard and Odoo assignment descriptions)."""
        meeting = MeetingRepository.get_meeting_by_id(db, meeting_id)
        if not meeting:
            return None
        clean = {
            str(old).strip(): str(new).strip()
            for old, new in (renames or {}).items()
            if str(old).strip() and str(new).strip() and str(old).strip() != str(new).strip()
        }
        if not clean:
            return meeting

        def rename_segments(segments):
            changed = False
            for segment in segments or []:
                if segment.get("speaker") in clean:
                    segment["speaker"] = clean[segment["speaker"]]
                    changed = True
            return changed

        import json
        updates = {}
        segments = json.loads(json.dumps(meeting.segments or []))
        if rename_segments(segments):
            updates["segments"] = segments
        if meeting.segments_en:
            segments_en = json.loads(json.dumps(meeting.segments_en))
            if rename_segments(segments_en):
                updates["segments_en"] = segments_en
        if meeting.summary:
            summary = json.loads(json.dumps(meeting.summary))
            summary_changed = False
            for item in summary.get("action_items") or []:
                if item.get("owner") in clean:
                    item["owner"] = clean[item["owner"]]
                    summary_changed = True
            if summary_changed:
                updates["summary"] = summary

        if updates:
            meeting = MeetingRepository.update_meeting(db, meeting_id, updates)
        return meeting

    # ---------- notes + AI ----------

    def update_notes(self, db, meeting_id: str, notes: str):
        return MeetingRepository.update_meeting(db, meeting_id, {"notes": notes})

    def summarize(self, db, meeting):
        summary = self.llm_service.summarize(meeting)
        return MeetingRepository.update_meeting(db, meeting.id, {"summary": summary})

    def analyze(self, db, meeting):
        analysis = self.llm_service.analyze_requirements(meeting)
        return MeetingRepository.update_meeting(db, meeting.id, {"analysis": analysis})

    def ask(self, db, meeting, question: str):
        answer = self.llm_service.ask(meeting, question)
        chat = list(meeting.chat or []) + [
            {"role": "user", "text": question},
            {"role": "assistant", "text": answer},
        ]
        updated = MeetingRepository.update_meeting(db, meeting.id, {"chat": chat})
        return answer, updated.chat

    def clear_chat(self, db, meeting_id: str):
        return MeetingRepository.update_meeting(db, meeting_id, {"chat": []})

    # ---------- translation ----------

    def translate_meeting(self, meeting_id: str):
        """Runs in the background, so it opens its own database session."""
        db = SessionLocal()
        try:
            meeting = MeetingRepository.get_meeting_by_id(db, meeting_id)
            if not meeting or not meeting.segments:
                return
            segments_en = self._translate_segments(meeting.segments)
            MeetingRepository.update_meeting(db, meeting_id, {
                "segments_en": segments_en,
                "translate_status": "done",
                "translate_error": None,
            })
        except Exception as error:
            logger.error("translation %s failed: %s", meeting_id, error)
            MeetingRepository.update_meeting(db, meeting_id, {
                "translate_status": "failed", "translate_error": str(error),
            })
        finally:
            db.close()

    def _translate_segments(self, segments: list[dict]) -> list[dict]:
        """Translate in batches so one bad batch does not kill the whole meeting."""
        translated: dict[int, str] = {}
        batch: list[dict] = []
        size = 0

        def flush():
            nonlocal size
            if not batch:
                return
            for row in self.llm_service.translate_chunk(batch):
                try:
                    translated[int(row["i"])] = str(row["en"])
                except (KeyError, TypeError, ValueError):
                    continue
            batch.clear()
            size = 0

        for index, segment in enumerate(segments):
            text = segment.get("text", "")
            batch.append({"i": index, "text": text})
            size += len(text)
            if size >= settings.TRANSLATE_CHUNK_CHARS:
                flush()
        flush()

        return [
            {"start": s["start"], "end": s["end"], "text": translated.get(i, ""), "speaker": s.get("speaker")}
            for i, s in enumerate(segments)
        ]

    # ---------- export ----------

    def export_markdown(self, meeting) -> str:
        return self.export_service.to_markdown(meeting)

    def export_text(self, meeting) -> str:
        return self.export_service.to_text(meeting)
