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

    def user_email(self, user_id: int) -> str:
        uid = self._uid()
        rows = self._models().execute_kw(self.db, uid, self.api_key, "res.users", "read",
                                         [[user_id]], {"fields": ["email", "login"]})
        if not rows:
            return ""
        email = rows[0].get("email") or rows[0].get("login") or ""
        return email if "@" in email else ""

    def send_chat(self, user_id: int, text: str) -> dict:
        """Direct Discuss message from the connected Odoo account to an Odoo user.
        Finds the existing one-to-one chat or creates it (Odoo 17+: discuss.channel,
        Odoo 16: mail.channel). Needs no admin rights, unlike sending emails."""
        uid = self._uid()
        models = self._models()
        call = lambda model, method, args, kw=None: models.execute_kw(self.db, uid, self.api_key, model, method, args, kw or {})

        def partner(user):
            rows = call("res.users", "read", [[user]], {"fields": ["partner_id", "name"]})
            if not rows or not rows[0].get("partner_id"):
                raise RuntimeError("This Odoo user has no contact (partner).")
            return rows[0]["partner_id"][0], rows[0].get("name", "")

        me, _ = partner(uid)
        them, their_name = partner(user_id)
        if me == them:
            raise RuntimeError("That Odoo user is the account MeetScribe connects with; pick another person.")

        last_error = None
        for model in ("discuss.channel", "mail.channel"):
            try:
                ids = call(model, "search", [[["channel_type", "=", "chat"],
                                               ["channel_member_ids.partner_id", "in", [me]],
                                               ["channel_member_ids.partner_id", "in", [them]]]], {"limit": 1})
                channel = ids[0] if ids else call(model, "create", [{
                    "name": their_name, "channel_type": "chat",
                    "channel_member_ids": [(0, 0, {"partner_id": me}), (0, 0, {"partner_id": them})],
                }])
            except Exception as error:  # model missing on this version: try the other name
                last_error = error
                continue
            try:
                call(model, "message_post", [[channel]], {"body": text, "message_type": "comment",
                                                          "subtype_xmlid": "mail.mt_comment"})
            except Exception as error:  # message_post returns a record some servers cannot marshal
                if "marshal" not in str(error).lower():
                    raise
            return {"channel_id": channel, "to": their_name}
        raise RuntimeError(f"Could not open an Odoo chat: {last_error}")

    def sender_email(self, user_id: int | None = None) -> str:
        """The address mail goes out from: the given Odoo user's email, else the
        account MeetScribe connects with (its login is usually an email)."""
        if user_id:
            email = self.user_email(user_id)
            if email:
                return email
        uid = self._uid()
        rows = self._models().execute_kw(self.db, uid, self.api_key, "res.users", "read", [[uid]], {"fields": ["email", "login", "name"]})
        row = rows[0] if rows else {}
        email = row.get("email") or row.get("login") or self.username
        return email if "@" in (email or "") else ""

    def send_email(self, to: str, subject: str, text: str, from_email: str = "", from_name: str = "") -> dict:
        """Send a plain-text message as an email through Odoo's outgoing mail server.
        Returns {id, state, error}; state is "sent", "exception" or "outgoing" (queued)."""
        import html
        uid = self._uid()
        models = self._models()
        body = "<p>" + html.escape(text).replace("\n\n", "</p><p>").replace("\n", "<br/>") + "</p>"
        mail_id = models.execute_kw(self.db, uid, self.api_key, "mail.mail", "create",
                                    [{"subject": subject, "body_html": body, "email_to": to, "auto_delete": False,
                                      **({"email_from": f'"{from_name}" <{from_email}>' if from_name else from_email,
                                          "reply_to": from_email} if from_email else {})}])
        try:
            models.execute_kw(self.db, uid, self.api_key, "mail.mail", "send", [[mail_id]])
        except Exception as error:  # send() returns None, which some servers cannot marshal
            if "marshal" not in str(error).lower() and "none" not in str(error).lower():
                raise
        rows = models.execute_kw(self.db, uid, self.api_key, "mail.mail", "read",
                                 [[mail_id]], {"fields": ["state", "failure_reason"]})
        row = rows[0] if rows else {}
        return {"id": mail_id, "state": row.get("state") or "sent", "error": row.get("failure_reason") or ""}

    def update_task(self, task_id: int, user_id: int | None = None, clear_user: bool = False,
                    deadline: str | None = None, name: str | None = None) -> None:
        """Change the assignee, deadline ("" clears it) and/or title of an existing task."""
        uid = self._uid()
        models = self._models()
        values: dict = {}
        if name:
            values["name"] = name
        if deadline is not None:
            values["date_deadline"] = deadline or False
        if values:
            models.execute_kw(self.db, uid, self.api_key, "project.task", "write", [[task_id], values])
        if user_id or clear_user:
            ids = [user_id] if user_id else []
            try:
                models.execute_kw(self.db, uid, self.api_key, "project.task", "write", [[task_id], {"user_ids": [(6, 0, ids)]}])
            except Exception:
                models.execute_kw(self.db, uid, self.api_key, "project.task", "write", [[task_id], {"user_id": user_id or False}])

    def task_states(self, task_ids: list[int]) -> dict[int, dict]:
        """{odoo_task_id: {closed, stage, assignee}} for the tasks that still exist.
        Tasks deleted in Odoo are simply missing from the result (archived ones are kept)."""
        if not task_ids:
            return {}
        uid = self._uid()
        rows = self._models().execute_kw(
            self.db, uid, self.api_key, "project.task", "search_read",
            [[["id", "in", list(set(task_ids))], ["active", "in", [True, False]]]],
            {"fields": ["is_closed", "stage_id", "active", "date_deadline"]})
        return {
            row["id"]: {
                "closed": bool(row.get("is_closed")) or not row.get("active", True),
                "stage": (row.get("stage_id") or [None, ""])[1] if row.get("stage_id") else "",
                "deadline": row.get("date_deadline") or None,
            }
            for row in rows
        }

    def tasks_closed(self, task_ids: list[int]) -> dict[int, bool]:
        """{odoo_task_id: is_closed} for tasks MeetScribe created."""
        if not task_ids:
            return {}
        uid = self._uid()
        rows = self._models().execute_kw(self.db, uid, self.api_key, "project.task", "read",
                                         [list(set(task_ids))], {"fields": ["is_closed"]})
        return {row["id"]: bool(row.get("is_closed")) for row in rows}

