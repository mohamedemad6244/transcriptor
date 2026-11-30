import pytest

from app.database.db import SessionLocal
from app.repositories.meeting_repository import MeetingRepository
from app.services.transcript_edit_service import edit_segment


def test_edit_keeps_raw_and_clears_stale_english():
    segments = [{"start": 0, "end": 5, "text": "الفيدباك وصل"}, {"start": 5, "end": 9, "text": "تمام"}]
    english = [{"start": 0, "end": 5, "text": "feedback arrived"}, {"start": 5, "end": 9, "text": "ok"}]
    new, new_en = edit_segment(segments, english, 0, "الـ feedback وصل")
    assert new[0]["text"] == "الـ feedback وصل" and new[0]["raw"] == "الفيدباك وصل" and new[0]["edited"]
    assert new_en[0]["text"] == "" and new_en[1]["text"] == "ok"
    assert segments[0]["text"] == "الفيدباك وصل"  # input untouched

    # a second edit keeps the model's original, and editing back clears the flag
    again, _ = edit_segment(new, None, 0, "الفيدباك وصل")
    assert again[0]["raw"] == "الفيدباك وصل" and again[0]["edited"] is False


def test_edit_rejects_bad_input():
    with pytest.raises(IndexError):
        edit_segment([{"text": "a"}], None, 3, "x")
    with pytest.raises(ValueError):
        edit_segment([{"text": "a"}], None, 0, "   ")


def _make(client, mid):
    db = SessionLocal()
    MeetingRepository.create_meeting(db, id=mid, title="old", filename="a.mp3", media_path="a.mp3",
                                     status="transcribed", segments=[{"start": 0, "end": 3, "text": "سطر"}])
    db.close()


def test_routes_edit_segment_and_title(client, admin_headers):
    _make(client, "edit1")
    r = client.patch("/meetings/edit1/segments/0", json={"text": "سطر مصحح"}, headers=admin_headers)
    assert r.status_code == 200
    seg = r.json()["segments"][0]
    assert seg["text"] == "سطر مصحح" and seg["raw"] == "سطر" and seg["edited"] is True
    assert client.patch("/meetings/edit1/segments/9", json={"text": "x"}, headers=admin_headers).status_code == 404

    r = client.patch("/meetings/edit1", json={"title": "  New title "}, headers=admin_headers)
    assert r.json()["title"] == "New title"
    assert client.patch("/meetings/edit1", json={"title": " "}, headers=admin_headers).status_code == 422


def test_glossary_routes(client, admin_headers):
    r = client.put("/settings/glossary", json={"terms": ["Odoo", " Samanco ", "Odoo", ""]}, headers=admin_headers)
    assert r.json()["terms"] == ["Odoo", "Samanco"]
    r = client.post("/settings/glossary/terms", json={"term": "settlement"}, headers=admin_headers)
    assert r.json()["terms"] == ["Odoo", "Samanco", "settlement"]

    from app.services.glossary_service import all_terms
    assert all_terms()[:3] == ["Odoo", "Samanco", "settlement"]
