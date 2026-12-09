import pytest

from app.core.config import settings
from app.database.db import SessionLocal, engine
from app.repositories.meeting_repository import MeetingRepository
from app.repositories.user_repository import UserRepository
from app.services import search_service


def login(client, admin_headers, username):
    from app.test.conftest import create_user
    return create_user(client, admin_headers, username)


def make(mid, owner_id, department_id=None):
    db = SessionLocal()
    meeting = MeetingRepository.create_meeting(
        db, id=mid, title=mid, filename="a.mp3", media_path="a.mp3", status="transcribed", owner_id=owner_id,
        department_id=department_id,
        segments=[{"start": 0, "end": 2, "text": f"كلمة سرية visibility{mid}"}],
    )
    search_service.index_meeting(engine, meeting)
    db.close()


@pytest.fixture()
def own_mode(monkeypatch):
    monkeypatch.setattr(settings, "MEETING_VISIBILITY", "own")


def _member_role(client, admin_headers):
    return next(r for r in client.get("/roles", headers=admin_headers).json() if r["name"] == "Member")


def test_member_role_with_view_all_sees_everything(client, admin_headers):
    """MEETING_VISIBILITY only sets the starting reach; the Member role's reach decides now."""
    role = _member_role(client, admin_headers)
    original = dict(role["permissions"])
    alice, alice_id = login(client, admin_headers, "alice_all")
    make("visall1", owner_id=None)
    try:
        client.put(f"/roles/{role['id']}", headers=admin_headers,
                   json={**role, "permissions": {**original, "meetings.view": "all"}})
        assert client.get("/meetings/visall1", headers=alice).status_code == 200
    finally:
        client.put(f"/roles/{role['id']}", headers=admin_headers, json={**role, "permissions": original})


def test_default_is_own_and_managers_see_their_department(client, admin_headers):
    assert settings.MEETING_VISIBILITY == "own"
    erin, erin_id = login(client, admin_headers, "erin_own")
    manager, mike_id = __import__("app.test.conftest", fromlist=["create_user"]).create_user(client, admin_headers, "mike_mgr", role="manager")
    members = {m["user_id"]: m for m in client.get("/members", headers=admin_headers).json()}
    erin_department = members[erin_id]["department"]["id"]
    client.put(f"/members/{mike_id}", headers=admin_headers, json={"department_id": erin_department, "is_head": True})
    make("viserin", owner_id=erin_id, department_id=erin_department)
    make("visother", owner_id=None)
    ids = {m["id"] for m in client.get("/meetings", headers=erin).json()["data"]}
    assert "viserin" in ids and "visother" not in ids
    listed = {m["id"]: m for m in client.get("/meetings", headers=manager).json()["data"]}
    assert listed["viserin"]["owner_name"] == "erin_own"
    assert client.get("/meetings/viserin", headers=manager).json()["owner_name"] == "erin_own"


def test_ownerless_meetings_go_to_the_first_admin():
    from app.database.db import init_db
    make("visorphan", owner_id=None)
    init_db()
    db = SessionLocal()
    meeting = MeetingRepository.get_meeting_by_id(db, "visorphan")
    assert meeting.owner_id is not None and meeting.owner.role == "admin"
    db.close()


def test_own_mode_members_see_only_their_meetings(client, admin_headers, own_mode):
    bob, bob_id = login(client, admin_headers, "bob_own")
    carol, carol_id = login(client, admin_headers, "carol_own")
    make("visbob", owner_id=bob_id)
    make("viscarol", owner_id=carol_id)

    ids = {m["id"] for m in client.get("/meetings", headers=bob).json()["data"]}
    assert "visbob" in ids and "viscarol" not in ids
    assert client.get("/meetings/viscarol", headers=bob).status_code == 404       # same as "does not exist"
    assert client.patch("/meetings/viscarol/segments/0", json={"text": "x"}, headers=bob).status_code == 404
    hits = client.get("/search", params={"q": "visibilityviscarol"}, headers=bob).json()["results"]
    assert hits == []
    assert client.get("/search", params={"q": "visibilityvisbob"}, headers=bob).json()["results"]

    # admins still see everything
    assert client.get("/meetings/viscarol", headers=admin_headers).status_code == 200


def test_upload_records_the_owner(client, admin_headers, own_mode, monkeypatch):
    dave, dave_id = login(client, admin_headers, "dave_own")
    from app.services.job_queue import get_queue
    monkeypatch.setattr(get_queue(), "enqueue", lambda *a, **k: None)  # no transcription needed here
    r = client.post("/meetings", files={"file": ("talk.mp3", b"ID3fake")}, headers=dave)
    assert r.status_code == 200
    mid = r.json()["id"]
    assert client.get(f"/meetings/{mid}", headers=dave).status_code == 200
    db = SessionLocal()
    assert MeetingRepository.get_meeting_by_id(db, mid).owner_id == dave_id
    db.close()
