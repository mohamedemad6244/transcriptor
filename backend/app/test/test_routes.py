import io
import shutil
import subprocess
import time

import pytest

HAS_FFMPEG = shutil.which("ffmpeg") is not None


def make_media(tmp_path, with_video=False):
    path = tmp_path / ("a.mp4" if with_video else "a.mp3")
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "sine=d=40"]
    if with_video:
        cmd += ["-f", "lavfi", "-i", "testsrc=d=40:s=160x120:r=10", "-shortest", "-c:v", "libx264", "-c:a", "aac"]
    subprocess.run(cmd + [str(path)], check=True)
    return path


def wait_done(client, headers, meeting_id):
    for _ in range(100):
        meeting = client.get(f"/meetings/{meeting_id}", headers=headers).json()
        if meeting["status"] in ("transcribed", "failed"):
            return meeting
        time.sleep(0.1)
    raise AssertionError("timeout")


def test_health(client):
    assert client.get("/").json()["status"] == "active"


def test_rejects_unsupported_extension(client, admin_headers):
    r = client.post("/meetings", files={"file": ("a.mov", io.BytesIO(b"x"))}, headers=admin_headers)
    assert r.status_code == 400


def test_unknown_meeting_is_404(client, admin_headers):
    assert client.get("/meetings/nope", headers=admin_headers).status_code == 404
    assert client.get("/meetings/abc123/media", headers=admin_headers).status_code == 404


@pytest.mark.skipif(not HAS_FFMPEG, reason="ffmpeg not installed")
def test_full_flow_with_video(client, admin_headers, tmp_path, monkeypatch):
    from app.core.config import settings
    monkeypatch.setattr(settings, "SPLIT_MODE", "fixed")  # this test checks fixed 15 s pieces
    h = admin_headers
    media = make_media(tmp_path, with_video=True)
    r = client.post("/meetings", files={"file": ("اجتماع.mp4", media.read_bytes())},
                    data={"context": "متطلبات تطبيق"}, headers=h)
    assert r.status_code == 200
    mid = r.json()["id"]

    meeting = wait_done(client, h, mid)
    assert meeting["status"] == "transcribed", meeting["error"]
    assert meeting["has_video"] is True
    assert len(meeting["segments"]) == 3          # 40 s in 15 s pieces
    assert meeting["segments"][1]["start"] == 15.0
    assert meeting["progress_done"] == meeting["progress_total"] == 3

    # notes
    r = client.put(f"/meetings/{mid}/notes", json={"notes": "ملاحظة"}, headers=h)
    assert r.json()["notes"] == "ملاحظة"

    # summary, analysis, ask
    assert client.post(f"/meetings/{mid}/summary", headers=h).json()["summary"]["decisions"] == ["قرار"]
    analysis = client.post(f"/meetings/{mid}/analysis", headers=h).json()["analysis"]
    assert analysis["requirements"][0]["id"] == "R1" and analysis["missing"][0]["area"] == "الأمان"
    ask = client.post(f"/meetings/{mid}/ask", json={"question": "إيه الناقص؟"}, headers=h).json()
    assert "[00:00]" in ask["answer"] and len(ask["chat"]) == 2

    # translation (background task runs inline in TestClient)
    r = client.post(f"/meetings/{mid}/translate", headers=h)
    assert r.status_code == 200
    meeting = wait_translated(client, h, mid)
    assert meeting["translate_status"] == "done", meeting.get("translate_error")
    assert meeting["segments_en"][0]["text"] == "hello"

    # media with HTTP range (needed for seeking in the player)
    r = client.get(f"/meetings/{mid}/media", headers={**h, "Range": "bytes=0-99"})
    assert r.status_code == 206 and len(r.content) == 100

    # export
    md = client.get(f"/meetings/{mid}/export", headers=h).text
    assert "## الملخص" in md and "## المتطلبات" in md and "ملاحظة" in md and "[00:15]" in md
    assert "## English Transcript" in md
    assert client.get(f"/meetings/{mid}/export?format=txt", headers=h).text.startswith("[00:00]")

    # dashboard picks up the summary action items
    tasks = client.get("/dashboard/tasks", headers=h).json()
    assert any(t["task"] == "مهمة" and t["assigned"] is False for t in tasks["data"])

    # list + delete
    assert client.get("/meetings", headers=h).json()["count"] >= 1
    assert client.delete(f"/meetings/{mid}", headers=h).status_code == 200
    assert client.get(f"/meetings/{mid}", headers=h).status_code == 404


def wait_translated(client, headers, meeting_id):
    for _ in range(100):
        meeting = client.get(f"/meetings/{meeting_id}", headers=headers).json()
        if meeting["translate_status"] in ("done", "failed"):
            return meeting
        time.sleep(0.1)
    raise AssertionError("timeout")


@pytest.mark.skipif(not HAS_FFMPEG, reason="ffmpeg not installed")
def test_split_drops_video_track(tmp_path):
    from app.services.audio_service import AudioService
    media = make_media(tmp_path, with_video=True)
    pieces = AudioService().split(media, tmp_path / "pieces")
    streams = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "stream=codec_type", "-of", "csv=p=0", str(pieces[0][2])],
        capture_output=True, text=True).stdout.split()
    assert streams == ["audio"]


def test_ai_requires_transcript(client, admin_headers, tmp_path):
    from app.controllers.meeting_controller import MeetingController
    from app.database.db import SessionLocal
    from app.repositories.meeting_repository import MeetingRepository
    db = SessionLocal()
    MeetingRepository.create_meeting(db, id="empty1", title="t", filename="t.mp3", media_path=str(tmp_path / "x.mp3"))
    db.close()
    assert client.post("/meetings/empty1/summary", headers=admin_headers).status_code == 409


def test_meeting_conversation_index(client, admin_headers):
    from app.database.db import SessionLocal
    from app.repositories.meeting_repository import MeetingRepository

    mid = "chatindex"
    with SessionLocal() as db:
        MeetingRepository.create_meeting(db, id=mid, title="Invoice review", filename="audio.mp3", media_path="audio.mp3")
        MeetingRepository.update_meeting(db, mid, {"segments": [{"start": 0, "end": 4, "text": "فاتورة"}]})

    def listed_meeting():
        rows = client.get("/meetings", headers=admin_headers).json()["data"]
        return next(row for row in rows if row["id"] == mid)

    assert listed_meeting()["chat_count"] == 0
    for question in ["ما القرار؟", "من يراجع الفاتورة؟"]:
        response = client.post(f"/meetings/{mid}/ask", json={"question": question}, headers=admin_headers)
        assert response.status_code == 200
    row = listed_meeting()
    assert row["chat_count"] == 4 and row["chat_preview"] == question
    assert "chat" not in row
    assert client.get(f"/meetings/{mid}", headers=admin_headers).json()["chat"] == response.json()["chat"]
    assert client.delete(f"/meetings/{mid}/chat", headers=admin_headers).status_code == 200
    row = listed_meeting()
    assert row["chat_count"] == 0 and row["chat_preview"] == ""


from app.services.transcription_service import TranscriptionService as _TS
from app.services.llm_service import LLMService as _LS
REAL_TRANSCRIBE = _TS.transcribe_file
REAL_LLM_CALL = _LS._call


def test_llm_http_request_format(monkeypatch, tmp_path):
    import httpx
    seen = {}

    def handler(request):
        seen["body"] = request.read()
        return httpx.Response(200, json={"text": " مرحبا "})

    real_post = httpx.post
    monkeypatch.setattr(
        httpx, "post",
        lambda *a, **k: httpx.Client(transport=httpx.MockTransport(handler)).post(*a, **k),
    )
    from app.core.config import settings
    monkeypatch.setattr(settings, "OPENAI_API_KEY", "sk-test")
    f = tmp_path / "x.mp3"
    f.write_bytes(b"abc")
    assert REAL_TRANSCRIBE(_TS(), f) == "مرحبا"
    assert seen["body"].count(b"languages[]") == 2


from app.services.llm_service import LLMService as _LS
REAL_LLM_CALL = _LS._call


def test_llm_json_mode_input_mentions_json(monkeypatch):
    import httpx
    sent = {}

    def fake_post(url, **kwargs):
        sent.update(kwargs["json"])
        return httpx.Response(200, json={"output_text": "{}"})

    monkeypatch.setattr(httpx, "post", fake_post)
    from app.core.config import settings
    monkeypatch.setattr(settings, "OPENAI_API_KEY", "sk-test")
    REAL_LLM_CALL(_LS(), "x", "نص", json_mode=True)
    assert "json" in sent["input"].lower()
    assert sent["text"]["format"]["type"] == "json_object"
