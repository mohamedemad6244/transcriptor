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
            raise RuntimeError("Complete the Odoo settings first on the Settings page (URL, database, user, API key).")

    def _common(self):
        return xmlrpc.client.ServerProxy(f"{self.url}/xmlrpc/2/common")

    def _models(self):
        return xmlrpc.client.ServerProxy(f"{self.url}/xmlrpc/2/object")

    def _uid(self) -> int:
        uid = self._common().authenticate(self.db, self.username, self.api_key, {})
        if not uid:
            raise RuntimeError("Odoo rejected the login. Check the URL, database name, user, and API key.")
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
            values["description"] = description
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
