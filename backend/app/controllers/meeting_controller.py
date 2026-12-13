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


def _is_iso_day(value) -> bool:
    import re
    return bool(value) and bool(re.match(r"^\d{4}-\d{2}-\d{2}$", str(value)))


class MeetingController:

    def __init__(self):
        self.meeting_service = MeetingService()
        self.llm_service = LLMService()
        self.export_service = ExportService()

    # ---------- upload + transcription ----------

    @staticmethod
    def is_allowed(filename: str) -> bool:
        return Path(filename or "").suffix.lower() in ALLOWED_EXTENSIONS

    def create_meeting(self, db, upload_file, context: str, **ownership):
        from app.services.media_store import save
        meeting_id = uuid.uuid4().hex[:12]
        extension = Path(upload_file.filename).suffix.lower()
        media = save(upload_file.file, ownership.get("workspace_id"), meeting_id, extension)

        title = Path(upload_file.filename).stem or "اجتماع"
        return MeetingRepository.create_meeting(
            db,
            id=meeting_id,
            title=title,
            filename=upload_file.filename,
            **media,
            **ownership,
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
        from app.services.media_store import remove
        existing = self.get_meeting_by_id(db, meeting_id)
        if existing:
            remove(existing)
        meeting = MeetingRepository.delete_meeting(db, meeting_id)
        if meeting:
            self.remove_meeting_folder(meeting_id)
        return meeting

    @staticmethod
    def remove_meeting_folder(meeting_id: str) -> bool:
        """Delete UPLOAD_DIR/<meeting_id> and nothing else.

        The folder is built from the meeting id, never from the stored media_path: a bad or
        relative media_path (e.g. "a.mp3") once pointed at the working directory and wiped it.
        """
        if not meeting_id or not meeting_id.isalnum():
            return False
        uploads = Path(settings.UPLOAD_DIR).resolve()
        folder = (uploads / meeting_id).resolve()
        if folder.parent != uploads or not folder.is_dir():
            return False
        shutil.rmtree(folder, ignore_errors=True)
        return True

    # ---------- notes + AI ----------

    def update_notes(self, db, meeting_id: str, notes: str):
        return MeetingRepository.update_meeting(db, meeting_id, {"notes": notes})

    def update_action_item(self, db, meeting, index: int, body, user=None):
        summary = dict(meeting.summary or {})
        items = [dict(a) for a in summary.get("action_items") or []]
        if not 0 <= index < len(items):
            return None
        item = items[index]
        if body.owner is not None:
            item["owner"] = body.owner.strip()[:120]
        if body.odoo_user_id is not None:
            item["odoo_user_id"] = body.odoo_user_id
        if body.clear_odoo_user or (body.owner is not None and body.odoo_user_id is None):
            item.pop("odoo_user_id", None)
        if body.due is not None:
            item["due"] = body.due.strip()[:40]
        summary["action_items"] = items
        data = {"summary": summary}

        record = next((a for a in (getattr(meeting, "assignments", None) or []) if a.get("task") == item.get("task")), None)
        if record and record.get("odoo_task_id"):
            iso_due = item.get("due") if body.due is not None and _is_iso_day(item.get("due")) else None
            from app.controllers.odoo_controller import OdooController
            OdooController._service(db, user).update_task(
                record["odoo_task_id"],
                user_id=body.odoo_user_id,
                clear_user=body.owner is not None and body.odoo_user_id is None and not body.owner.strip(),
                deadline=iso_due if body.due is not None and (iso_due or body.due == "") else None,
            )
            updated = dict(record)
            if body.owner is not None:
                updated["assignee_name"] = item.get("owner", "")
            if body.due is not None and (iso_due or body.due == ""):
                updated["deadline"] = iso_due
            data["assignments"] = [updated if a is record else a for a in meeting.assignments]
        return MeetingRepository.update_meeting(db, meeting.id, data)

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
            {"start": s["start"], "end": s["end"], "text": translated.get(i, "")}
            for i, s in enumerate(segments)
        ]

    # ---------- export ----------

    def export_markdown(self, meeting) -> str:
        return self.export_service.to_markdown(meeting)

    def export_text(self, meeting) -> str:
        return self.export_service.to_text(meeting)
