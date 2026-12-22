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
    def _service(db, user=None) -> OdooService:
        """The Odoo connection. With a user who saved their own Odoo key, calls run as that
        person (Odoo shows them as the author and applies their rights); otherwise the shared
        company connection from the Settings page is used."""
        url = SettingsRepository.get(db, "odoo_url", settings.ODOO_URL)
        database = SettingsRepository.get(db, "odoo_db", settings.ODOO_DB)
        login = (getattr(user, "odoo_login", "") or "").strip()
        token = getattr(user, "odoo_api_key_enc", "") or ""
        if login and token:
            from app.core.secret_box import decrypt
            key = decrypt(token)
            if key is None:
                raise RuntimeError("Your saved Odoo API key can no longer be read. Save it again under My account.")
            return OdooService(url, database, login, key)
        return OdooService(
            url, database,
            SettingsRepository.get(db, "odoo_username", settings.ODOO_USERNAME),
            SettingsRepository.get(db, "odoo_api_key", settings.ODOO_API_KEY),
        )

    # ---------- personal key (any user) ----------

    @staticmethod
    def save_personal_key(db, user, login: str, api_key: str):
        """Check the login + key against Odoo, then store them (key encrypted) and link the
        user to that Odoo account."""
        from app.core.secret_box import encrypt
        login, api_key = login.strip(), api_key.strip()
        service = OdooService(
            SettingsRepository.get(db, "odoo_url", settings.ODOO_URL),
            SettingsRepository.get(db, "odoo_db", settings.ODOO_DB),
            login, api_key,
        )
        uid = service._uid()   # raises with a clear message when Odoo refuses
        name = ""
        try:
            rows = service._models().execute_kw(service.db, uid, api_key, "res.users", "read", [[uid]], {"fields": ["name"]})
            name = rows[0]["name"] if rows else ""
        except Exception:
            pass
        user.odoo_login = login
        user.odoo_api_key_enc = encrypt(api_key)
        user.odoo_user_id = uid
        user.odoo_user_name = name or login
        db.commit()
        db.refresh(user)
        return user

    @staticmethod
    def remove_personal_key(db, user):
        user.odoo_login = ""
        user.odoo_api_key_enc = ""
        db.commit()
        db.refresh(user)
        return user

    # ---------- connection ----------

    def test_connection(self, db):
        return self._service(db).test_connection()

    def list_projects(self, db):
        return self._service(db).list_projects()

    def list_users(self, db):
        return self._service(db).list_users()

    # ---------- assignment ----------

    def assign(self, db, meeting, body, actor):
        """Create one Odoo task per item. Each task is saved here as soon as Odoo accepts it, so a
        failure half way never loses the ones already created (sending again would duplicate
        them). Returns (meeting, results): one result per item, in the order sent."""
        from app.services.task_service import action_items
        service = self._service(db, actor)
        known = action_items(meeting)
        by_id = {a.get("id"): a for a in known if a.get("id")}
        by_text = {}
        for a in known:
            by_text.setdefault(a.get("task"), a)
        results = []
        for item in body.items:
            action = by_id.get(item.task_id) if item.task_id else by_text.get(item.task)
            task_id = (action or {}).get("id") or item.task_id or ""
            outcome = {"task_id": task_id, "task": item.task, "ok": False, "error": "",
                       "odoo_task_id": None, "odoo_task_url": None}
            results.append(outcome)
            if item.task_id and action is None:
                outcome["error"] = "This task is no longer in the meeting."
                continue
            try:
                created = service.create_task(
                    body.project_id, item.task, item.description or "",
                    item.odoo_user_id, item.due or None,
                )
            except Exception as error:
                outcome["error"] = str(error)
                continue
            current = MeetingRepository.get_meeting_by_id(db, meeting.id)
            kept = [a for a in (current.assignments or [])
                    if not ((task_id and a.get("task_id") == task_id) or (not a.get("task_id") and a.get("task") == item.task))]
            kept.append({
                "task_id": task_id,
                "task": item.task,
                "odoo_task_id": created["id"],
                "odoo_task_url": created["url"],
                "assignee_name": item.assignee_name,
                "assigned_by": actor.display_name or actor.username,
                "assigned_at": datetime.utcnow().isoformat(timespec="seconds"),
                "deadline": item.due or None,  # YYYY-MM-DD, used for "overdue" on the dashboard
            })
            MeetingRepository.update_meeting(db, meeting.id, {"assignments": kept})
            outcome.update(ok=True, odoo_task_id=created["id"], odoo_task_url=created["url"])
        return MeetingRepository.get_meeting_by_id(db, meeting.id), results

    def unassign(self, db, meeting, task_text: str = "", task_id: str = ""):
        """Forget that a task was sent (the Odoo task itself is not touched)."""
        if task_id:
            assignments = [a for a in (meeting.assignments or []) if a.get("task_id") != task_id]
        else:
            assignments = [a for a in (meeting.assignments or []) if a.get("task") != task_text]
        MeetingRepository.update_meeting(db, meeting.id, {"assignments": assignments})
        return MeetingRepository.get_meeting_by_id(db, meeting.id)

    def sync_tasks(self, db, user=None):
        """Bring sent tasks in line with Odoo: forget tasks deleted there (they become open
        again here) and store each remaining task's stage and done flag."""
        from datetime import datetime
        from app.services.visibility import visible
        meetings = [m for m in visible(user, MeetingRepository.get_all_meetings(db)) if m.assignments]
        ids = [a.get("odoo_task_id") for m in meetings for a in m.assignments if a.get("odoo_task_id")]
        # Always the shared connection: a personal key may not see every task, and an
        # unseen task would be taken for deleted.
        states = self._service(db).task_states(ids)
        removed, done, total = 0, 0, 0
        now = datetime.utcnow().isoformat(timespec="seconds")
        for meeting in meetings:
            kept = []
            for a in meeting.assignments:
                tid = a.get("odoo_task_id")
                if tid and tid not in states:
                    removed += 1
                    continue
                if tid:
                    a = {**a, "odoo_closed": states[tid]["closed"], "odoo_stage": states[tid]["stage"], "synced_at": now,
                         "deadline": states[tid].get("deadline") or a.get("deadline")}
                    done += int(states[tid]["closed"])
                total += 1
                kept.append(a)
            if kept != meeting.assignments:
                MeetingRepository.update_meeting(db, meeting.id, {"assignments": kept})
        return {"total": total, "done": done, "removed": removed, "synced_at": now}

    # ---------- dashboard ----------

    @staticmethod
    def dashboard_tasks(db, user=None):
        from app.services.task_service import finder
        from app.services.visibility import visible
        meetings = visible(user, MeetingRepository.get_all_meetings(db))
        items = []
        for meeting in meetings:
            action_items = (meeting.summary or {}).get("action_items") or []
            find = finder(meeting.assignments)
            for action in action_items:
                record = find(action)
                items.append({
                    "task_id": action.get("id", ""),
                    "meeting_id": meeting.id,
                    "meeting_title": meeting.title,
                    "project_id": getattr(meeting, "project_id", None),
                    "meeting_date": meeting.created_at.isoformat() if meeting.created_at else None,
                    "task": action.get("task", ""),
                    "owner": action.get("owner"),
                    "owner_odoo_user_id": action.get("odoo_user_id"),
                    "due": action.get("due"),
                    "time": action.get("time"),
                    "assigned": bool(record),
                    "odoo_task_id": record.get("odoo_task_id") if record else None,
                    "odoo_task_url": record.get("odoo_task_url") if record else None,
                    "assignee_name": record.get("assignee_name") if record else None,
                    "assigned_by": record.get("assigned_by") if record else None,
                    "assigned_at": record.get("assigned_at") if record else None,
                    "deadline": record.get("deadline") if record else None,
                    "odoo_closed": record.get("odoo_closed") if record else None,
                    "odoo_stage": record.get("odoo_stage") if record else None,
                    "synced_at": record.get("synced_at") if record else None,
                })
        return {"count": len(items), "data": items}
