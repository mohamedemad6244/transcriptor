import pytest

from app.core.config import settings
from app.database.db import SessionLocal, engine
from app.repositories.meeting_repository import MeetingRepository
from app.repositories.user_repository import UserRepository
from app.services import search_service


def login(client, admin_headers, username):
    client.post("/auth/users", json={"username": username, "display_name": username, "password": "secret1", "role": "member"},
                headers=admin_headers)
    token = client.post("/auth/login", json={"username": username, "password": "secret1"}).json()["token"]
    db = SessionLocal()
    user_id = UserRepository.get_by_username(db, username).id
    db.close()
    return {"Authorization": f"Bearer {token}"}, user_id


def make(mid, owner_id):
    db = SessionLocal()
    meeting = MeetingRepository.create_meeting(
        db, id=mid, title=mid, filename="a.mp3", media_path="a.mp3", status="transcribed", owner_id=owner_id,
        segments=[{"start": 0, "end": 2, "text": f"كلمة سرية visibility{mid}"}],
    )
    search_service.index_meeting(engine, meeting)
    db.close()


@pytest.fixture()
def own_mode(monkeypatch):
    monkeypatch.setattr(settings, "MEETING_VISIBILITY", "own")


def test_default_mode_everyone_sees_everything(client, admin_headers):
    alice, alice_id = login(client, admin_headers, "alice_all")
    make("visall1", owner_id=None)
    assert client.get("/meetings/visall1", headers=alice).status_code == 200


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
