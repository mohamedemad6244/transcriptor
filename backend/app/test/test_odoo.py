import pytest

from app.services.odoo_service import OdooService


class FakeProxy:
    """Records execute_kw calls and fakes authenticate/version."""

    def __init__(self, url):
        self.url = url
        self.calls = []

    def version(self):
        return {"server_version": "17.0"}

    def authenticate(self, db, username, api_key, _empty):
        if api_key == "bad":
            return False
        return 7

    def execute_kw(self, db, uid, api_key, model, method, args, kwargs=None):
        self.calls.append((model, method, args, kwargs))
        if method == "search_read":
            return [{"id": 3, "name": "Mobile App"}]
        return 42


@pytest.fixture
def fake_xmlrpc(monkeypatch):
    import xmlrpc.client
    created = {}

    def fake_proxy(url):
        proxy = FakeProxy(url)
        created[url] = proxy
        return proxy

    monkeypatch.setattr(xmlrpc.client, "ServerProxy", fake_proxy)
    return created


def test_requires_settings():
    with pytest.raises(RuntimeError):
        OdooService("", "db", "user", "key")


def test_test_connection_and_lists(fake_xmlrpc):
    service = OdooService("https://odoo.example.com/", "db", "user", "key")
    result = service.test_connection()
    assert result["ok"] and result["uid"] == 7 and result["server_version"] == "17.0"
    assert service.list_projects() == [{"id": 3, "name": "Mobile App"}]
    assert service.list_users() == [{"id": 3, "name": "Mobile App"}]


def test_bad_key_rejected(fake_xmlrpc):
    service = OdooService("https://odoo.example.com", "db", "user", "bad")
    with pytest.raises(RuntimeError):
        service.test_connection()


def test_create_task_uses_user_ids(fake_xmlrpc):
    service = OdooService("https://odoo.example.com", "db", "user", "key")
    result = service.create_task(3, "مهمة", "وصف", user_id=9, deadline="2026-12-01")
    assert result["id"] == 42
    assert "id=42" in result["url"] and "project.task" in result["url"]
    models = fake_xmlrpc["https://odoo.example.com/xmlrpc/2/object"]
    values = models.calls[-1][2][0]
    assert values["user_ids"] == [(6, 0, [9])]
    assert values["project_id"] == 3 and values["date_deadline"] == "2026-12-01"


def test_settings_roundtrip_and_assign(client, admin_headers, fake_xmlrpc):
    h = admin_headers
    # save settings (admin only)
    r = client.put("/odoo/settings", headers=h,
                   json={"url": "https://odoo.example.com", "db": "db", "username": "user", "api_key": "key"})
    assert r.status_code == 200 and r.json()["api_key_set"] is True
    # key is never returned
    assert "api_key" not in client.get("/odoo/settings", headers=h).json()

    # test connection through the API
    assert client.post("/odoo/test", headers=h).json()["ok"] is True

    # assign a task from a meeting's summary
    from app.database.db import SessionLocal
    from app.repositories.meeting_repository import MeetingRepository
    db = SessionLocal()
    MeetingRepository.create_meeting(db, id="assign1", title="t", filename="t.mp3",
                                     media_path="/tmp/x.mp3", status="transcribed",
                                     segments=[{"start": 0, "end": 1, "text": "x"}],
                                     summary={"action_items": [{"task": "اعمل login", "owner": "أحمد", "due": None}]})
    db.close()

    r = client.post("/odoo/assign/assign1", headers=h,
                    json={"project_id": 3, "items": [{"task": "اعمل login", "assignee_name": "Ahmed",
                                                      "odoo_user_id": 9, "due": "2026-12-01"}]})
    assert r.status_code == 200, r.text
    assignment = r.json()["assignments"][0]
    assert assignment["odoo_task_id"] == 42 and assignment["assignee_name"] == "Ahmed"

    tasks = client.get("/dashboard/tasks", headers=h).json()
    row = next(t for t in tasks["data"] if t["meeting_id"] == "assign1")
    assert row["assigned"] is True and row["odoo_task_url"].endswith("view_type=form")

    # unassign
    r = client.delete("/odoo/assign/assign1", params={"task": "اعمل login"}, headers=h)
    assert r.status_code == 200 and r.json()["assignments"] == []


def test_unknown_database_gives_clear_message(monkeypatch):
    import xmlrpc.client
    from app.services.odoo_service import OdooService

    class Common:
        def authenticate(self, *args):
            raise xmlrpc.client.Fault(1, "Traceback (most recent call last):\n ...\nKeyError: 'Alfa Software'\n")

    monkeypatch.setattr(OdooService, "_common", lambda self: Common())
    service = OdooService("https://odoo.example.com", "Alfa Software", "me@example.com", "k" * 40)
    with pytest.raises(RuntimeError, match="database 'Alfa Software' was not found"):
        service._uid()
