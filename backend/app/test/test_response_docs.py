"""The documented answers (app/schemas/response_docs.py) against what the API really returns.

Every model forbids unknown fields and requires its fields, so a renamed, new or missing field
fails here. The new frontend reads these fields by name (frontend/src/api/shapes.js).
"""

import time
from datetime import datetime, timedelta, timezone

from cryptography.fernet import Fernet
from pydantic import TypeAdapter

from app.controllers.odoo_controller import OdooController
from app.core.config import settings
from app.database.db import SessionLocal
from app.main import app
from app.models.integration_model import Connection
from app.repositories.meeting_repository import MeetingRepository
from app.schemas import response_docs as d
from app.services import platforms
from app.test.conftest import create_user

NOT_JSON = {("get", "/"), ("get", "/meetings/{meeting_id}/export"), ("get", "/meetings/{meeting_id}/media")}


def fits(model, response, code=200):
    assert response.status_code == code, response.text
    TypeAdapter(model).validate_python(response.json())
    return response.json()


def test_every_json_answer_is_documented():
    missing = []
    for path, operations in app.openapi()["paths"].items():
        for method, operation in operations.items():
            answers = [v for k, v in operation["responses"].items() if k.startswith("2")]
            if (method, path) not in NOT_JSON and not any(
                    a.get("content", {}).get("application/json", {}).get("schema") for a in answers):
                missing.append(f"{method.upper()} {path}")
    assert missing == []


def test_a_documented_answer_must_match_exactly():
    good = {"deleted": True}
    TypeAdapter(d.DeletedDoc).validate_python(good)
    for bad in ({}, {"deleted": True, "extra": 1}):
        try:
            TypeAdapter(d.DeletedDoc).validate_python(bad)
        except ValueError:
            continue
        raise AssertionError(f"{bad} was accepted")


def test_access_team_and_workspace_answers(client, admin_headers):
    h = admin_headers
    me = fits(d.AccessMeDoc, client.get("/access/me", headers=h))
    assert me["workspace"]["owner"] and me["server_admin"] is True
    catalogue = fits(d.PermissionCatalogueDoc, client.get("/permissions", headers=h))
    assert set(me["permissions"]) == {a["key"] for a in catalogue["actions"]}

    role = fits(d.RoleDoc, client.post("/roles", headers=h, json={
        "name": "Docs role", "permissions": {"meetings.view": "department", "team.view": True}}))
    assert role["permissions"] == {"meetings.view": "department", "team.view": True}
    fits(d.RoleDoc, client.put(f"/roles/{role['id']}", headers=h, json={"name": "Docs role 2", "permissions": {}}))
    fits(list[d.RoleDoc], client.get("/roles", headers=h))

    team = fits(d.DepartmentDoc, client.post("/departments", headers=h, json={"name": "Docs team"}))
    fits(d.DepartmentDoc, client.put(f"/departments/{team['id']}", headers=h, json={"name": "Docs team 2"}))

    member_headers, user_id = create_user(client, h, "docsmember")
    fits(d.AccessMeDoc, client.get("/access/me", headers=member_headers))
    fits(d.MemberDoc, client.put(f"/members/{user_id}", headers=h, json={
        "role_id": role["id"], "departments": [{"id": team["id"], "is_head": True}]}))
    members = fits(list[d.MemberDoc], client.get("/members", headers=h))
    assert any(m["departments"] for m in members)
    assert fits(list[d.DepartmentDoc], client.get("/departments", headers=h))
    fits(d.UserHistoryDoc, client.get(f"/auth/users/{user_id}/history", headers=h))
    fits(d.OkDoc, client.post("/auth/password-reset-requests", json={"username": "nobody"}))

    fits(d.WorkspaceDoc, client.put("/workspaces/current", headers=h, json={"managers_see_all": False}))
    fits(d.WorkspaceDoc, client.put("/workspaces/current/owner", headers=h, json={"user_id": me["workspace"]["owner"]["id"]}))

    # a second workspace: its token, adding a person from the first one, removing them
    second = fits(d.WorkspaceCreatedDoc, client.post("/workspaces", headers=h, json={"name": "Docs space"}))
    there = {"Authorization": f"Bearer {second['token']}"}
    admin_role = next(r for r in client.get("/roles", headers=there).json() if r["is_system"])
    fits(d.MemberDoc, client.post("/members", headers=there, json={"username": "docsmember", "role_id": admin_role["id"]}))
    fits(d.RemovedDoc, client.delete(f"/members/{user_id}", headers=there))
    fits(d.WorkspaceTokenDoc, client.post(f"/workspaces/{me['workspace']['id']}/switch", headers=there))

    client.put(f"/members/{user_id}", headers=h, json={"departments": []})
    fits(d.DeletedDoc, client.delete(f"/departments/{team['id']}", headers=h))
    member_role = next(r for r in client.get("/roles", headers=h).json() if r["name"] == "Member")
    fits(d.DeletedDoc, client.delete(f"/roles/{role['id']}?move_to={member_role['id']}", headers=h))


def make_meeting(owner_id):
    db = SessionLocal()
    workspace_id = db.execute(__import__("sqlalchemy").text("SELECT id FROM workspaces ORDER BY id LIMIT 1")).scalar()
    MeetingRepository.create_meeting(
        db, id="docs1", title="Docs meeting", filename="a.mp3", media_path="/nowhere/a.mp3", status="transcribed",
        owner_id=owner_id, workspace_id=workspace_id, duration=600,
        segments=[{"start": 0, "end": 4, "text": "budget review", "speaker": "A"}],
        summary={"summary": "s", "decisions": ["d"], "open_questions": ["q"], "risks": [], "next_steps": [],
                 "action_items": [{"id": "t1", "task": "send the budget", "owner": "Sara", "due": None, "time": "00:03"}]})
    db.close()


def test_project_dashboard_search_and_share_answers(client, admin_headers):
    h = admin_headers
    make_meeting(client.get("/auth/me", headers=h).json()["id"])
    team = client.post("/departments", headers=h, json={"name": "Docs projects team"}).json()
    project = fits(d.ProjectDoc, client.post("/projects", headers=h, json={"name": "Docs project", "departments": [team["id"]]}))
    assert project["departments"][0]["id"] == team["id"]
    fits(d.ProjectDoc, client.put(f"/projects/{project['id']}", headers=h, json={"name": "Docs project 2"}))
    fits(d.ProjectDoc, client.put(f"/projects/{project['id']}/departments", headers=h, json={"departments": []}))
    assert fits(list[d.ProjectDoc], client.get("/projects", headers=h))

    overview = fits(d.OverviewDoc, client.get("/dashboard/overview", headers=h))
    assert overview["recent_meetings"] and overview["open_tasks"] and overview["open_questions"]
    digest = fits(d.DigestDoc, client.get("/dashboard/digest", headers=h))
    assert {o["kind"] for o in digest["outcomes"]} == {"decision", "task", "question"}
    me = client.get("/auth/me", headers=h).json()["id"]
    history = fits(d.UserHistoryDoc, client.get(f"/auth/users/{me}/history", headers=h))
    assert history["meetings"] and history["tasks"]

    fits(d.SearchDoc, client.get("/search?q=budget", headers=h))
    share = fits(d.ShareDoc, client.post("/meetings/docs1/shares", headers=h, json={"days": 7, "include_transcript": True}))
    assert fits(list[d.ShareDoc], client.get("/meetings/docs1/shares", headers=h))
    public = fits(d.PublicShareDoc, client.get(f"/public/shares/{share['token']}"))
    assert public["transcript"] and public["summary"]["action_items"]
    fits(d.RevokedDoc, client.delete(f"/shares/{share['token']}", headers=h))
    fits(d.DeletedDoc, client.delete(f"/projects/{project['id']}", headers=h))
    with SessionLocal() as db:      # leave nothing behind for the test files that run after this one
        MeetingRepository.delete_meeting(db, "docs1")


def test_settings_answers(client, admin_headers):
    h = admin_headers
    before = fits(d.GlossaryDoc, client.get("/settings/glossary", headers=h))["terms"]
    fits(d.GlossaryDoc, client.post("/settings/glossary/terms", headers=h, json={"term": "Dawwin"}))
    fits(d.GlossaryDoc, client.put("/settings/glossary", headers=h, json={"terms": ["Dawwin"]}))
    fits(d.CostSettingsDoc, client.get("/settings/costs", headers=h))
    fields = fits(d.AppSettingsDoc, client.get("/settings/app", headers=h))
    assert any(f["is_set"] is not None for f in fields.values()) and any(f["is_set"] is None for f in fields.values())
    fits(d.AppSettingsDoc, client.put("/settings/app", headers=h, json={}))
    client.put("/settings/glossary", headers=h, json={"terms": before})


class FakeOdoo:
    """Answers in the form OdooService gives (see test_odoo_email.py for the real calls)."""
    def user_email(self, user_id): return "sara@example.com"
    def sender_email(self, user_id=None): return "admin@example.com"
    def send_email(self, *a, **k): return {"id": 9, "state": "sent", "error": ""}
    def send_chat(self, user_id, text): return {"channel_id": 4, "to": "Sara"}
    def task_states(self, ids): return {}
    def project_progress(self, ids): return {i: {"total": 5, "done": 2} for i in ids}
    def tasks_closed(self, ids): return {}


def test_odoo_answers(client, admin_headers, monkeypatch):
    h = admin_headers
    monkeypatch.setattr(OdooController, "_service", lambda self, db, user=None: FakeOdoo())
    before = client.get("/access/me", headers=h).json()["workspace"]["odoo_enabled"]
    assert client.put("/workspaces/current", headers=h, json={"odoo_enabled": True}).status_code == 200
    fits(d.SenderDoc, client.get("/odoo/sender", headers=h))
    fits(d.EmailDoc, client.get("/odoo/users/5/email", headers=h))
    fits(d.EmailSentDoc, client.post("/odoo/send-email", headers=h, json={"odoo_user_id": 5, "subject": "s", "message": "m"}))
    fits(d.ChatSentDoc, client.post("/odoo/send-chat", headers=h, json={"odoo_user_id": 5, "message": "m"}))
    fits(d.TaskSyncDoc, client.post("/odoo/tasks/sync", headers=h))
    assert fits(d.ProjectProgressMapDoc, client.get("/odoo/project-progress", headers=h)) == {}
    project = client.post("/projects", headers=h, json={"name": "Docs Odoo", "odoo_project_id": 3, "odoo_project_name": "X"}).json()
    progress = fits(d.ProjectProgressMapDoc, client.get("/odoo/project-progress", headers=h))
    assert progress[str(project["id"])] == {"total": 5, "done": 2, "meeting_tasks": 0, "meeting_tasks_done": 0}
    client.delete(f"/projects/{project['id']}", headers=h)
    client.put("/workspaces/current", headers=h, json={"odoo_enabled": before})


def test_connected_app_answers(client, admin_headers, monkeypatch):
    h = admin_headers
    monkeypatch.setattr(settings, "INTEGRATION_KEY", Fernet.generate_key().decode())
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "client")
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_SECRET", "secret")
    monkeypatch.setattr(platforms, "exchange", lambda *a: platforms.seal(
        dict(access="mock-access", refresh="mock-refresh", expires=time.time() + 3600)))
    from app.services.job_queue import get_queue
    monkeypatch.setattr(get_queue(), "_handlers", {"transcribe": lambda mid: None})
    files = [dict(id=i, name=f"{i}.mp4", date="2020-01-01T00:00:00Z", url="https://example.com/x", size=20)
             for i in ("docs-a", "docs-b")]
    monkeypatch.setattr(platforms, "recordings", lambda *a: iter(files))
    monkeypatch.setattr(platforms, "download", lambda p, a, i, out: out.write(b"mock recording"))
    event = dict(id="e1", name="Standup", date="2026-01-05T09:00:00+00:00", end="2026-01-05T09:30:00+00:00",
                 links=["https://meet.example.com/x"])
    monkeypatch.setattr(platforms, "events", lambda *a: iter([event]))

    for provider in ("google", "google-calendar"):
        base = f"/platforms/{provider}"
        start = fits(d.ConnectDoc, client.post(base + "/connect", headers=h))
        fits(d.ConnectedDoc, client.post(base + "/confirm", headers=h, json=dict(code="abc", state=start["state"])))
    state = fits(d.PlatformsDoc, client.get("/platforms", headers=h))
    assert set(state["providers"]) == {"google", "microsoft", "zoom", "google-calendar", "microsoft-calendar"}
    assert state["providers"]["google"]["connected"] and not state["providers"]["zoom"]["connected"]

    base = "/platforms/google"
    listed = fits(list[d.PlatformItemDoc], client.get(base + "/items", headers=h))
    assert set(listed[0]) == {"id", "name", "date", "imported"}
    fits(d.ImportedDoc, client.post(base + "/import", headers=h, json={"file_id": "docs-a"}))
    job = fits(d.QueuedDoc, client.post(base + "/queue", headers=h, json={"file_id": "docs-b"}), 202)
    fits(list[d.ImportJobDoc], client.get("/platforms/imports/history", headers=h))
    with SessionLocal() as db:
        from app.api.routes.v1.platform_routes import ImportRequest
        db.query(ImportRequest).filter_by(id=job["id"]).update({"state": "failed", "error": "x"})
        db.commit()
    history = fits(list[d.ImportJobDoc], client.get("/platforms/imports/history", headers=h))
    assert history[0]["state"] == "failed"
    fits(d.RetryDoc, client.post(f"/platforms/imports/{job['id']}/retry", headers=h))
    assert fits(d.AutomaticDoc, client.put(base + "/automatic", headers=h, json={}))["automatic"] is True
    # null turns automatic import off
    off = client.put(base + "/automatic", headers={**h, "Content-Type": "application/json"}, content="null")
    assert fits(d.AutomaticDoc, off)["automatic"] is False

    calendar = "/platforms/google-calendar"
    now = datetime(2026, 1, 5, tzinfo=timezone.utc)
    period = {"start": now.isoformat(), "end": (now + timedelta(days=7)).isoformat()}
    agenda = fits(d.AgendaDoc, client.get(calendar + "/agenda", headers=h, params=period))
    assert agenda["items"] == [event]
    assert client.get(base + "/agenda", headers=h, params=period).status_code == 404
    fits(list[d.PlatformItemDoc], client.get(calendar + "/items", headers=h))
    for provider in ("google", "google-calendar"):
        assert fits(d.ConnectedDoc, client.delete(f"/platforms/{provider}", headers=h)) == {"connected": False}
    with SessionLocal() as db:
        assert db.query(Connection).count() == 0
