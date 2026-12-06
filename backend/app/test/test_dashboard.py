from datetime import date, datetime
from types import SimpleNamespace

import pytest

from app.core.config import settings
from app.database.db import SessionLocal, init_db
from app.models.meeting_model import MeetingModel
from app.models.usage_model import UsageLogModel
from app.services import dashboard_service, usage_service

TODAY = date(2026, 11, 25)  # a Wednesday


@pytest.fixture()
def db():
    init_db()
    session = SessionLocal()
    session.query(MeetingModel).delete()
    session.query(UsageLogModel).delete()
    session.commit()
    yield session
    session.query(MeetingModel).delete()
    session.query(UsageLogModel).delete()
    session.commit()
    session.close()


def add_meeting(db, mid, created, status="transcribed", duration=600.0, actions=(), assignments=()):
    db.add(MeetingModel(
        id=mid, title=mid, filename="a.mp3", media_path="a.mp3", status=status, duration=duration,
        created_at=created, summary={"summary": "ملخص الاجتماع", "action_items": list(actions)},
        assignments=list(assignments), segments=[],
    ))
    db.commit()


def test_counters_weekly_and_tasks(db):
    add_meeting(db, "m1", datetime(2026, 11, 24, 10), duration=1800,
                actions=[{"task": "send spec", "due": "next week"}, {"task": "fix VAT"}],
                assignments=[{"task": "fix VAT", "deadline": "2026-11-20"}])          # overdue
    add_meeting(db, "m2", datetime(2026, 11, 17, 10), duration=1800,
                actions=[{"task": "call client"}],
                assignments=[{"task": "call client", "deadline": "2026-11-28"}])      # due this week
    add_meeting(db, "m3", datetime(2026, 11, 25, 9), status="transcribing", duration=None)
    add_meeting(db, "m4", datetime(2026, 11, 25, 9), status="failed", duration=None)

    data = dashboard_service.overview(db, today=TODAY)
    totals = data["totals"]
    assert totals["meetings"] == 4 and totals["transcribed"] == 2
    assert totals["in_progress"] == 1 and totals["failed"] == 1
    assert totals["hours"] == 1.0
    assert totals["open_tasks"] == 1            # only "send spec" has no Odoo assignment
    assert totals["overdue_tasks"] == 1 and totals["due_this_week"] == 1
    # free-text "next week" from the LLM never counts as a deadline
    assert data["open_tasks"][0]["task"] == "send spec"

    weekly = data["weekly"]
    assert len(weekly) == 12 and weekly[-1]["week"] == "2026-11-23"
    assert weekly[-1]["meetings"] == 3 and weekly[-2]["meetings"] == 1


def test_cost_is_none_without_prices(db, monkeypatch):
    monkeypatch.setattr(settings, "TRANSCRIBE_PRICE_PER_MINUTE", 0.0)
    monkeypatch.setattr(settings, "LLM_PRICE_INPUT_PER_1M", 0.0)
    monkeypatch.setattr(settings, "LLM_PRICE_OUTPUT_PER_1M", 0.0)
    db.add(UsageLogModel(created_at=datetime(2026, 11, 3), kind="transcribe", audio_seconds=600))
    db.commit()
    cost = dashboard_service.overview(db, today=TODAY)["cost_this_month"]
    assert cost["audio_minutes"] == 10.0
    assert cost["total_cost"] is None and cost["transcribe_cost"] is None


def test_digest_uses_current_week_and_meeting_visibility(db, monkeypatch):
    monkeypatch.setattr(settings, "MEETING_VISIBILITY", "own")
    for mid, created, owner in [
        ("previous", datetime(2026, 11, 22, 23, 59), 1),
        ("start", datetime(2026, 11, 23), 1),
        ("private", datetime(2026, 11, 24), 2),
        ("end", datetime(2026, 11, 29, 23, 59), 1),
        ("next", datetime(2026, 11, 30), 1),
    ]:
        add_meeting(db, mid, created)
        meeting = db.get(MeetingModel, mid)
        meeting.owner_id = owner
        meeting.summary = {"decisions": ["Approve spec"], "action_items": [
            {"task": "Review invoice", "owner": "Mariam", "time": "00:18"}
        ], "open_questions": ["Which tax rate?"]}
    db.commit()

    digest = dashboard_service.weekly_digest(db, SimpleNamespace(role="member", id=1), TODAY)
    assert (digest["start"], digest["end"]) == ("2026-11-23", "2026-11-29")
    assert {row["meeting_id"] for row in digest["outcomes"]} == {"start", "end"}
    assert [row["kind"] for row in digest["outcomes"]] == ["decision", "task", "question"] * 2
    assert digest["outcomes"][1]["time"] == "00:18"


def test_cost_with_prices_only_counts_this_month(db, monkeypatch):
    monkeypatch.setattr(settings, "TRANSCRIBE_PRICE_PER_MINUTE", 0.006)
    monkeypatch.setattr(settings, "LLM_PRICE_INPUT_PER_1M", 2.0)
    monkeypatch.setattr(settings, "LLM_PRICE_OUTPUT_PER_1M", 8.0)
    db.add_all([
        UsageLogModel(created_at=datetime(2026, 11, 3), kind="transcribe", audio_seconds=600),
        UsageLogModel(created_at=datetime(2026, 11, 4), kind="llm", input_tokens=1_000_000, output_tokens=500_000),
        UsageLogModel(created_at=datetime(2026, 10, 30), kind="transcribe", audio_seconds=6000),  # last month
    ])
    db.commit()
    cost = dashboard_service.overview(db, today=TODAY)["cost_this_month"]
    assert cost["transcribe_cost"] == pytest.approx(0.06)
    assert cost["llm_cost"] == pytest.approx(6.0)
    assert cost["total_cost"] == pytest.approx(6.06)


def test_record_llm_ignores_missing_usage(db):
    usage_service.record_llm("m", None)
    usage_service.record_llm("m", {"input_tokens": 10, "output_tokens": 5})
    rows = db.query(UsageLogModel).all()
    assert [(r.input_tokens, r.output_tokens) for r in rows] == [(10, 5)]


def test_list_item_has_card_fields(db):
    add_meeting(db, "m1", datetime(2026, 11, 24), actions=[{"task": "a"}, {"task": "b"}],
                assignments=[{"task": "a"}])
    item = dashboard_service.list_item(db.get(MeetingModel, "m1"))
    assert item["summary_excerpt"] == "ملخص الاجتماع"
    assert item["action_items"] == 2 and item["open_action_items"] == 1
