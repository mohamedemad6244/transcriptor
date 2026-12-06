from app.services.odoo_service import OdooService


def service(monkeypatch, calls, state="sent"):
    class Models:
        def execute_kw(self, db, uid, key, model, method, args, kw=None):
            calls.append((model, method, args))
            if (model, method) == ("mail.mail", "create"):
                return 9
            if (model, method) == ("mail.mail", "read"):
                return [{"state": state, "failure_reason": "SMTP down" if state == "exception" else False}]
            if (model, method) == ("res.users", "read"):
                return [{"email": "ayman@example.com", "login": "ayman"}]
            return True

    s = OdooService("https://odoo.example.com", "db", "u@example.com", "k" * 40)
    monkeypatch.setattr(s, "_uid", lambda: 1)
    monkeypatch.setattr(s, "_models", lambda: Models())
    return s


def test_send_email_creates_and_sends(monkeypatch):
    calls = []
    result = service(monkeypatch, calls).send_email("a@b.c", "Your account", "Hi <x>,\n\nLink: y")
    created = calls[0][2][0]
    assert created["email_to"] == "a@b.c" and created["subject"] == "Your account"
    assert created["body_html"] == "<p>Hi &lt;x&gt;,</p><p>Link: y</p>"
    assert ("mail.mail", "send", [[9]]) in calls
    assert result == {"id": 9, "state": "sent", "error": ""}


def test_send_email_reports_failure(monkeypatch):
    result = service(monkeypatch, [], state="exception").send_email("a@b.c", "s", "t")
    assert result["state"] == "exception" and result["error"] == "SMTP down"


def test_user_email(monkeypatch):
    assert service(monkeypatch, []).user_email(5) == "ayman@example.com"


def test_send_email_from_my_address(monkeypatch):
    calls = []
    service(monkeypatch, calls).send_email("a@b.c", "s", "t", from_email="me@x.com", from_name="Admin")
    created = calls[0][2][0]
    assert created["email_from"] == '"Admin" <me@x.com>' and created["reply_to"] == "me@x.com"


def test_sender_is_linked_odoo_user(monkeypatch):
    assert service(monkeypatch, []).sender_email(5) == "ayman@example.com"


def chat_service(monkeypatch, calls, existing=None, missing_model=None):
    class Models:
        def execute_kw(self, db, uid, key, model, method, args, kw=None):
            calls.append((model, method, args, kw))
            if model == missing_model:
                raise RuntimeError("Object discuss.channel doesn't exist")
            if (model, method) == ("res.users", "read"):
                user = args[0][0]
                return [{"partner_id": [100 + user, "P"], "name": f"User {user}"}]
            if method == "search":
                return existing or []
            if method == "create":
                return 55
            return True

    s = OdooService("https://odoo.example.com", "db", "u@example.com", "k" * 40)
    monkeypatch.setattr(s, "_uid", lambda: 1)
    monkeypatch.setattr(s, "_models", lambda: Models())
    return s


def test_chat_creates_channel_and_posts(monkeypatch):
    calls = []
    result = chat_service(monkeypatch, calls).send_chat(7, "Hi")
    create = next(c for c in calls if c[1] == "create")
    assert create[0] == "discuss.channel" and create[2][0]["channel_type"] == "chat"
    post = next(c for c in calls if c[1] == "message_post")
    assert post[2] == [[55]] and post[3]["body"] == "Hi"
    assert result == {"channel_id": 55, "to": "User 7"}


def test_chat_reuses_existing_and_falls_back_to_mail_channel(monkeypatch):
    calls = []
    result = chat_service(monkeypatch, calls, existing=[9], missing_model="discuss.channel").send_chat(7, "Hi")
    assert result["channel_id"] == 9
    assert any(c[0] == "mail.channel" and c[1] == "message_post" for c in calls)
