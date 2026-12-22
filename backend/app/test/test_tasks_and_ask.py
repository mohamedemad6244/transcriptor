"""Task ids, per-task send results, task add/edit/delete, answer sources, list paging."""
from datetime import datetime

import pytest

from app.services import ask_service, task_service


def make(meeting_id, **fields):
    from app.database.db import SessionLocal, engine
    from app.repositories.meeting_repository import MeetingRepository
    from app.services import search_service
    db = SessionLocal()
    defaults = dict(title=meeting_id, filename="t.mp3", media_path="/tmp/x.mp3", status="transcribed",
                    segments=[{"start": 0, "end": 4, "text": "هنستخدم جهاز البصمة الموجود"},
                              {"start": 4, "end": 9, "text": "التسليم يوم الخميس"}])
    meeting = MeetingRepository.create_meeting(db, id=meeting_id, **{**defaults, **fields})
    search_service.index_meeting(engine, meeting)
    db.close()


@pytest.fixture
def odoo(client, admin_headers, monkeypatch):
    """Odoo that accepts every task except those whose title starts with "fail"."""
    client.put("/odoo/settings", headers=admin_headers,
               json={"url": "https://odoo.example.com", "db": "db", "username": "user", "api_key": "key"})
    created = []

    class Service:
        def create_task(self, project_id, name, description="", user_id=None, deadline=None):
            if name.startswith("fail"):
                raise RuntimeError("Odoo said no")
            created.append(name)
            return {"id": 100 + len(created), "url": f"https://odoo.example.com/task/{100 + len(created)}"}

        def update_task(self, task_id, **changes):
            created.append(("update", task_id, changes))

    from app.controllers import odoo_controller
    monkeypatch.setattr(odoo_controller.OdooController, "_service", staticmethod(lambda db, user=None: Service()))
    return created


# ---------- ids ----------

def test_with_ids_links_old_records_and_keeps_sent_tasks():
    summary = {"action_items": [{"task": "a"}, {"task": "a"}, {"task": "b"}]}
    summary, assignments, changed = task_service.with_ids(summary, [{"task": "a", "odoo_task_id": 1}])
    ids = [i["id"] for i in summary["action_items"]]
    assert changed and len(set(ids)) == 3
    assert assignments[0]["task_id"] == ids[0]          # the first "a", not both
    # a new summary with the same wording keeps the id of the task that was sent
    again, _, _ = task_service.with_ids({"action_items": [{"task": "a"}]}, assignments)
    assert again["action_items"][0]["id"] == ids[0]


def test_summary_gives_every_task_an_id(client, admin_headers):
    make("ids1")
    meeting = client.post("/meetings/ids1/summary", headers=admin_headers).json()
    assert meeting["summary"]["action_items"][0]["id"].startswith("t_")
    assert meeting["summary"]["decisions"] == ["قرار"]


# ---------- sending ----------

def test_send_reports_each_task_and_keeps_the_ones_that_worked(client, admin_headers, odoo):
    make("send1", summary={"action_items": [{"id": "t_1", "task": "ok one"}, {"id": "t_2", "task": "fail two"},
                                            {"id": "t_3", "task": "ok three"}]})
    r = client.post("/odoo/assign/send1", headers=admin_headers, json={"project_id": 3, "items": [
        {"task_id": "t_1", "task": "ok one"}, {"task_id": "t_2", "task": "fail two"}, {"task_id": "t_3", "task": "ok three"}]})
    assert r.status_code == 200, r.text
    body = r.json()
    assert [x["ok"] for x in body["send_results"]] == [True, False, True]
    assert body["send_results"][1]["error"] == "Odoo said no"
    assert [a["task_id"] for a in body["assignments"]] == ["t_1", "t_3"]
    tasks = {t["task_id"]: t for t in client.get("/dashboard/tasks", headers=admin_headers).json()["data"]
             if t["meeting_id"] == "send1"}
    assert tasks["t_1"]["assigned"] and not tasks["t_2"]["assigned"]


def test_send_answers_502_only_when_everything_failed(client, admin_headers, odoo):
    make("send2", summary={"action_items": [{"id": "t_1", "task": "fail"}]})
    r = client.post("/odoo/assign/send2", headers=admin_headers,
                    json={"project_id": 3, "items": [{"task_id": "t_1", "task": "fail"}]})
    assert r.status_code == 502 and "Odoo said no" in r.json()["detail"]


def test_same_words_twice_are_two_tasks(client, admin_headers, odoo):
    make("dup1", summary={"action_items": [{"id": "t_a", "task": "call client"}, {"id": "t_b", "task": "call client"}]})
    client.post("/odoo/assign/dup1", headers=admin_headers, json={"project_id": 3, "items": [
        {"task_id": "t_a", "task": "call client"}, {"task_id": "t_b", "task": "call client"}]})
    r = client.delete("/odoo/assign/dup1", params={"task_id": "t_a"}, headers=admin_headers)
    assert [a["task_id"] for a in r.json()["assignments"]] == ["t_b"]


# ---------- edit / add / delete ----------

def test_add_edit_delete_task(client, admin_headers, odoo):
    make("tedit1", summary={"summary": "s", "action_items": [{"id": "t_1", "task": "old words"}]})
    h = admin_headers
    r = client.post("/meetings/tedit1/action-items", headers=h, json={"task": "  missed task ", "owner": "Mona"})
    assert r.status_code == 200, r.text
    added = r.json()["summary"]["action_items"][1]
    assert added["task"] == "missed task" and added["manual"] is True and added["id"] != "t_1"

    client.post("/odoo/assign/tedit1", headers=h, json={"project_id": 3, "items": [{"task_id": "t_1", "task": "old words"}]})
    r = client.patch("/meetings/tedit1/action-items/t_1", headers=h, json={"task": "new words"})
    body = r.json()
    assert body["summary"]["action_items"][0]["task"] == "new words"
    assert body["assignments"][0]["task"] == "new words" and body["assignments"][0]["task_id"] == "t_1"
    assert odoo[-1] == ("update", 101, {"user_id": None, "clear_user": False, "deadline": None, "name": "new words"})

    assert client.patch("/meetings/tedit1/action-items/t_1", headers=h, json={"task": " "}).status_code == 422
    assert client.patch("/meetings/tedit1/action-items/nope", headers=h, json={"due": "x"}).status_code == 404
    # the old way, by position, still works
    assert client.patch("/meetings/tedit1/action-items/1", headers=h, json={"due": "2027-01-05"}).json()[
        "summary"]["action_items"][1]["due"] == "2027-01-05"

    r = client.delete("/meetings/tedit1/action-items/t_1", headers=h)
    assert [a["task"] for a in r.json()["summary"]["action_items"]] == ["missed task"]
    assert r.json()["assignments"] == []


# ---------- sources ----------

def test_answer_sources_point_at_real_lines(client, admin_headers):
    make("ask1")
    r = client.post("/meetings/ask1/ask", headers=admin_headers, json={"question": "إمتى التسليم؟"})
    body = r.json()
    assert body["sources"] == [{"meeting_id": "ask1", "meeting_title": "ask1", "index": 0, "start": 0.0,
                                "time": "00:00", "text": "هنستخدم جهاز البصمة الموجود", "speaker": None}]
    assert body["chat"][-1]["sources"] == body["sources"] and body["chat"][0]["sources"] == []


def test_sources_ignore_marks_that_fit_no_line():
    from types import SimpleNamespace
    meeting = SimpleNamespace(id="m", title="t", segments=[{"start": 0, "end": 4, "text": "a"}, {"start": 65, "end": 70, "text": "b"}])
    found = ask_service.sources_in("x [01:06] y [59:59] z [01:06]", meeting)
    assert [s["index"] for s in found] == [1]


def test_ask_all_meetings(client, admin_headers, monkeypatch):
    make("all1", title="HR review")
    make("all2", title="Sales", segments=[{"start": 0, "end": 3, "text": "العميل طلب عرض سعر"}])
    asked = {}

    def fake_call(self, instructions, user_input, json_mode=False, trace_name="llm"):
        asked["input"] = user_input
        return "اتفقوا على جهاز البصمة [M1 00:00] والتسليم الخميس [M1 00:04] [M9 00:00]"

    from app.services.llm_service import LLMService
    monkeypatch.setattr(LLMService, "_call", fake_call)
    r = client.post("/ask", headers=admin_headers, json={"question": "إيه اللي اتقال عن جهاز البصمة؟"})
    assert r.status_code == 200, r.text
    body = r.json()
    assert "عرض سعر" not in asked["input"] and "[M1 00:00]" in asked["input"]
    assert {s["meeting_id"] for s in body["sources"]} <= {"ask1", "all1", "ids1"} and len(body["sources"]) == 2
    assert [s["time"] for s in body["sources"]] == ["00:00", "00:04"]

    r = client.post("/ask", headers=admin_headers, json={"question": "zzzqqq"})
    assert r.json() == {"answer": ask_service.NOTHING_FOUND, "sources": [], "meetings_searched": 0}
    assert client.post("/ask", headers=admin_headers, json={"question": " "}).status_code == 400


def test_ask_all_skips_meetings_the_person_cannot_see(client, admin_headers):
    from types import SimpleNamespace
    from app.database.db import SessionLocal, engine
    make("hidden1", title="secret", segments=[{"start": 0, "end": 2, "text": "كلمةسرية نادرة"}], workspace_id=987654)
    db = SessionLocal()
    try:
        access = SimpleNamespace(workspace_id=1, covers=lambda action, owner, dept, ws: ws in (None, 1))
        found = ask_service._candidates(db, engine, "كلمةسرية", SimpleNamespace(id=1, access=access), None)
        assert found == []
    finally:
        db.close()


# ---------- list ----------

def test_list_pages_and_filters(client, admin_headers):
    make("page1", title="budget alpha", created_at=datetime(2031, 3, 1, 10), project_id=None)
    make("page2", title="budget beta", created_at=datetime(2031, 3, 2, 10), status="failed")
    make("page3", title="budget gamma", created_at=datetime(2031, 3, 3, 10))
    h = admin_headers
    everything = client.get("/meetings", headers=h).json()
    assert everything["total"] == everything["count"] >= 3 and everything["limit"] is None

    r = client.get("/meetings", headers=h, params={"q": "budget", "limit": 2}).json()
    assert r["total"] == 3 and r["count"] == 2 and [m["id"] for m in r["data"]] == ["page3", "page2"]
    r = client.get("/meetings", headers=h, params={"q": "budget", "limit": 2, "offset": 2}).json()
    assert [m["id"] for m in r["data"]] == ["page1"]
    r = client.get("/meetings", headers=h, params={"q": "budget", "status": "failed"}).json()
    assert [m["id"] for m in r["data"]] == ["page2"]
    r = client.get("/meetings", headers=h, params={"date_from": "2031-03-02", "date_to": "2031-03-02"}).json()
    assert [m["id"] for m in r["data"]] == ["page2"]
    assert client.get("/meetings", headers=h, params={"limit": 0}).status_code == 422


def test_media_plays_with_the_token_in_the_link(client, admin_headers, tmp_path):
    clip = tmp_path / "a.mp3"
    clip.write_bytes(b"ID3fake")
    make("media1", media_path=str(clip))
    token = admin_headers["Authorization"].split(" ", 1)[1]
    assert client.get("/meetings/media1/media").status_code == 401
    r = client.get("/meetings/media1/media", params={"token": token})
    assert r.status_code == 200 and r.content == b"ID3fake"
