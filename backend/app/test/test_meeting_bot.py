"""The recording bot, with the browser replaced by a fake that writes some audio bytes."""
import time

import pytest
from fastapi import HTTPException

from app.services import meeting_bot
from app.test.conftest import create_user


def wait_for(client, headers, sid, states=("done", "failed", "stopped"), seconds=10):
    end = time.time() + seconds
    while time.time() < end:
        row = next(b for b in client.get("/bots", headers=headers).json() if b["id"] == sid)
        if row["state"] in states:
            return row
        time.sleep(0.05)
    raise AssertionError(f"bot stuck in {row['state']}")


def test_links_are_checked_on_the_server():
    assert meeting_bot.parse_link(" https://meet.google.com/abc-defg-hij?authuser=1 ") == (
        "google-meet", "https://meet.google.com/abc-defg-hij")
    for bad in ("http://meet.google.com/abc", "https://evil.com/meet.google.com/abc", "javascript:alert(1)",
                "https://meet.google.com/", "https://user@meet.google.com/abc", "https://meet.google.com:8443/abc"):
        with pytest.raises(HTTPException):
            meeting_bot.parse_link(bad)
    with pytest.raises(HTTPException) as later:
        meeting_bot.parse_link("https://us02web.zoom.us/j/123")
    assert "coming next" in later.value.detail


def test_bot_records_and_creates_a_meeting(client, admin_headers, monkeypatch):
    def fake(session_id, link, out, stop):
        meeting_bot._set(session_id, state="recording")
        out.write(b"\x1a\x45\xdf\xa3" + b"\0" * 8000)
    monkeypatch.setitem(meeting_bot.RUNNERS, "google-meet", fake)
    r = client.post("/bots", headers=admin_headers, json={"link": "https://meet.google.com/aaa-bbbb-ccc", "title": "Standup"})
    assert r.status_code == 200, r.text
    row = wait_for(client, admin_headers, r.json()["id"])
    assert row["state"] == "done" and row["meeting_id"]
    meeting = client.get(f"/meetings/{row['meeting_id']}", headers=admin_headers).json()
    assert meeting["title"] == "Standup"


def test_empty_recording_fails_with_a_reason(client, admin_headers, monkeypatch):
    monkeypatch.setitem(meeting_bot.RUNNERS, "google-meet", lambda *a: None)
    r = client.post("/bots", headers=admin_headers, json={"link": "https://meet.google.com/zzz-zzzz-zzz"})
    row = wait_for(client, admin_headers, r.json()["id"])
    assert row["state"] == "failed" and "No audio" in row["error"]


def test_stop_and_permission(client, admin_headers, monkeypatch):
    def slow(session_id, link, out, stop):
        out.write(b"\0" * 8000)
        stop.wait(10)
    monkeypatch.setitem(meeting_bot.RUNNERS, "google-meet", slow)
    first = client.post("/bots", headers=admin_headers, json={"link": "https://meet.google.com/sto-pppp-ing"})
    assert first.status_code == 200, first.text
    sid = first.json()["id"]
    assert client.post("/bots", headers=admin_headers,
                       json={"link": "https://meet.google.com/sto-pppp-ing"}).status_code == 409   # one bot per meeting
    assert client.post(f"/bots/{sid}/stop", headers=admin_headers).status_code == 200
    assert wait_for(client, admin_headers, sid)["state"] == "done"      # stopping still keeps what was recorded

    member, _ = create_user(client, admin_headers, "bot_member")
    assert client.post("/bots", headers=member, json={"link": "https://meet.google.com/abc-defg-hij"}).status_code == 403
    assert client.post(f"/bots/{sid}/stop", headers=member).status_code == 403
