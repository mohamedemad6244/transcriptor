import xmlrpc.client


class OdooService:
    """Odoo connection over XML-RPC (built into Python, no extra package).

    The API key comes from the Settings page (stored in the database) or .env.
    """

    def __init__(self, url: str, db: str, username: str, api_key: str):
        self.url = (url or "").rstrip("/")
        self.db = db
        self.username = username
        self.api_key = api_key
        if not (self.url and self.db and self.username and self.api_key):
            raise RuntimeError("كمّل إعدادات Odoo الأول من صفحة الإعدادات (الرابط، القاعدة، المستخدم، API key).")

    def _common(self):
        return xmlrpc.client.ServerProxy(f"{self.url}/xmlrpc/2/common")

    def _models(self):
        return xmlrpc.client.ServerProxy(f"{self.url}/xmlrpc/2/object")

    def _uid(self) -> int:
        try:
            uid = self._common().authenticate(self.db, self.username, self.api_key, {})
        except xmlrpc.client.Fault as fault:
            # Odoo answers an unknown database with a long server traceback ending in
            # KeyError: '<name>' or 'database "<name>" does not exist'. Say it plainly.
            text = str(fault.faultString)
            if f"KeyError: '{self.db}'" in text or "does not exist" in text:
                raise RuntimeError(
                    f"Odoo database '{self.db}' was not found on {self.url}. Use the technical "
                    "database name, not the company name: open Odoo in the browser, press F12, "
                    "and type odoo.info.db in the Console."
                ) from None
            raise RuntimeError(f"Odoo error: {text.strip().splitlines()[-1][:300]}") from None
        if not uid:
            raise RuntimeError("Odoo رفض الدخول. اتأكد من الرابط واسم القاعدة والمستخدم والـ API key.")
        return uid

    def test_connection(self) -> dict:
        version = self._common().version().get("server_version", "")
        return {"ok": True, "server_version": version, "uid": self._uid()}

    def list_projects(self) -> list[dict]:
        uid = self._uid()
        return self._models().execute_kw(
            self.db, uid, self.api_key,
            "project.project", "search_read",
            [[["active", "=", True]]],
            {"fields": ["id", "name"], "order": "name"},
        )

    def list_users(self) -> list[dict]:
        uid = self._uid()
        return self._models().execute_kw(
            self.db, uid, self.api_key,
            "res.users", "search_read",
            [[["active", "=", True], ["share", "=", False]]],
            {"fields": ["id", "name", "login"], "order": "name", "limit": 200},
        )

    def create_task(self, project_id: int, name: str, description: str = "",
                    user_id: int | None = None, deadline: str | None = None) -> dict:
        uid = self._uid()
        models = self._models()
        values: dict = {"name": name, "project_id": project_id}
        if description:
            from app.utils.markdown_html import to_html
            values["description"] = to_html(description)  # Odoo stores HTML; drafts are Markdown
        if deadline:
            values["date_deadline"] = deadline  # YYYY-MM-DD

        if user_id:
            try:
                # Odoo 16+: assignees live in the many2many user_ids
                task_id = models.execute_kw(
                    self.db, uid, self.api_key, "project.task", "create",
                    [{**values, "user_ids": [(6, 0, [user_id])]}],
                )
            except Exception:
                # Older Odoo: single user_id
                task_id = models.execute_kw(
                    self.db, uid, self.api_key, "project.task", "create",
                    [{**values, "user_id": user_id}],
                )
        else:
            task_id = models.execute_kw(self.db, uid, self.api_key, "project.task", "create", [values])

        return {"id": task_id, "url": f"{self.url}/web#id={task_id}&model=project.task&view_type=form"}

    def project_progress(self, project_ids: list[int]) -> dict[int, dict]:
        """{odoo_project_id: {"total", "done"}} using Odoo's own "closed" flag (done or cancelled)."""
        uid = self._uid()
        models = self._models()
        result = {}
        for pid in project_ids:
            total = models.execute_kw(self.db, uid, self.api_key, "project.task", "search_count", [[["project_id", "=", pid]]])
            done = models.execute_kw(self.db, uid, self.api_key, "project.task", "search_count",
                                     [[["project_id", "=", pid], ["is_closed", "=", True]]])
            result[pid] = {"total": total, "done": done}
        return result

    def tasks_closed(self, task_ids: list[int]) -> dict[int, bool]:
        """{odoo_task_id: is_closed} for tasks MeetScribe created."""
        if not task_ids:
            return {}
        uid = self._uid()
        rows = self._models().execute_kw(self.db, uid, self.api_key, "project.task", "read",
                                         [list(set(task_ids))], {"fields": ["is_closed"]})
        return {row["id"]: bool(row.get("is_closed")) for row in rows}

