from datetime import datetime

from fastapi import HTTPException, status

from app.core.config import settings
from app.repositories.meeting_repository import MeetingRepository
from app.repositories.settings_repository import SettingsRepository
from app.services.odoo_service import OdooService

KEYS = ("odoo_url", "odoo_db", "odoo_username", "odoo_api_key")


class OdooController:

    # ---------- settings (admin) ----------

    @staticmethod
    def get_settings(db):
        return {
            "url": SettingsRepository.get(db, "odoo_url", settings.ODOO_URL),
            "db": SettingsRepository.get(db, "odoo_db", settings.ODOO_DB),
            "username": SettingsRepository.get(db, "odoo_username", settings.ODOO_USERNAME),
            "api_key_set": bool(SettingsRepository.get(db, "odoo_api_key", settings.ODOO_API_KEY)),
            "langfuse_configured": bool(settings.LANGFUSE_PUBLIC_KEY and settings.LANGFUSE_SECRET_KEY),
        }

    @staticmethod
    def update_settings(db, body):
        SettingsRepository.set(db, "odoo_url", body.url.strip())
        SettingsRepository.set(db, "odoo_db", body.db.strip())
        SettingsRepository.set(db, "odoo_username", body.username.strip())
        if body.api_key.strip():
            SettingsRepository.set(db, "odoo_api_key", body.api_key.strip())
        return OdooController.get_settings(db)

    @staticmethod
    def _service(db) -> OdooService:
        return OdooService(
            SettingsRepository.get(db, "odoo_url", settings.ODOO_URL),
            SettingsRepository.get(db, "odoo_db", settings.ODOO_DB),
            SettingsRepository.get(db, "odoo_username", settings.ODOO_USERNAME),
            SettingsRepository.get(db, "odoo_api_key", settings.ODOO_API_KEY),
        )

    # ---------- connection ----------

    def test_connection(self, db):
        return self._service(db).test_connection()

    def list_projects(self, db):
        return self._service(db).list_projects()

    def list_users(self, db):
        return self._service(db).list_users()

    # ---------- assignment ----------

    def assign(self, db, meeting, body, actor):
        service = self._service(db)
        assignments = list(meeting.assignments or [])
        for item in body.items:
            result = service.create_task(
                body.project_id, item.task, item.description or "",
                item.odoo_user_id, item.due or None,
            )
            assignments = [a for a in assignments if a.get("task") != item.task]
            assignments.append({
                "task": item.task,
                "odoo_task_id": result["id"],
                "odoo_task_url": result["url"],
                "assignee_name": item.assignee_name,
                "assigned_by": actor.display_name or actor.username,
                "assigned_at": datetime.utcnow().isoformat(timespec="seconds"),
                "deadline": item.due or None,  # YYYY-MM-DD, used for "overdue" on the dashboard
            })
        MeetingRepository.update_meeting(db, meeting.id, {"assignments": assignments})
        return MeetingRepository.get_meeting_by_id(db, meeting.id)

    def unassign(self, db, meeting, task_text: str):
        assignments = [a for a in (meeting.assignments or []) if a.get("task") != task_text]
        MeetingRepository.update_meeting(db, meeting.id, {"assignments": assignments})
        return MeetingRepository.get_meeting_by_id(db, meeting.id)

    # ---------- dashboard ----------

    @staticmethod
    def dashboard_tasks(db, user=None):
        from app.services.visibility import visible
        meetings = visible(user, MeetingRepository.get_all_meetings(db))
        items = []
        for meeting in meetings:
            action_items = (meeting.summary or {}).get("action_items") or []
            assignments = {a.get("task"): a for a in (meeting.assignments or [])}
            for action in action_items:
                record = assignments.get(action.get("task"))
                items.append({
                    "meeting_id": meeting.id,
                    "meeting_title": meeting.title,
                    "project_id": getattr(meeting, "project_id", None),
                    "meeting_date": meeting.created_at.isoformat() if meeting.created_at else None,
                    "task": action.get("task", ""),
                    "owner": action.get("owner"),
                    "due": action.get("due"),
                    "time": action.get("time"),
                    "assigned": bool(record),
                    "odoo_task_id": record.get("odoo_task_id") if record else None,
                    "odoo_task_url": record.get("odoo_task_url") if record else None,
                    "assignee_name": record.get("assignee_name") if record else None,
                    "assigned_by": record.get("assigned_by") if record else None,
                    "assigned_at": record.get("assigned_at") if record else None,
                    "deadline": record.get("deadline") if record else None,
                })
        return {"count": len(items), "data": items}
