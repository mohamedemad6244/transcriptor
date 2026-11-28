import shutil
import subprocess

import httpx
import pytest

from app.core.config import settings
from app.services.transcription_service import TranscriptionService

# The conftest fixture replaces transcribe_file with a fake; these tests need the real one.
REAL_TRANSCRIBE = TranscriptionService.transcribe_file

HAS_FFMPEG = shutil.which("ffmpeg") is not None


@pytest.fixture
def real_transcribe_and_no_sleep(monkeypatch):
    import time
    monkeypatch.setattr(time, "sleep", lambda s: None)
    monkeypatch.setattr(settings, "OPENAI_API_KEY", "sk-test")
    monkeypatch.setattr(TranscriptionService, "transcribe_file", REAL_TRANSCRIBE)


def test_retries_until_success(real_transcribe_and_no_sleep, monkeypatch, tmp_path):
    calls = {"n": 0}

    def fake_post(*a, **k):
        calls["n"] += 1
        if calls["n"] < 3:
            raise httpx.ConnectError("10054")
        return httpx.Response(200, json={"text": " مرحبا "})

    monkeypatch.setattr(httpx, "post", fake_post)
    f = tmp_path / "a.mp3"
    f.write_bytes(b"abc")
    assert TranscriptionService().transcribe_file(f) == "مرحبا"
    assert calls["n"] == 3


def test_gives_up_after_max_attempts(real_transcribe_and_no_sleep, monkeypatch, tmp_path):
    monkeypatch.setattr(httpx, "post", lambda *a, **k: (_ for _ in ()).throw(httpx.ReadError("reset")))
    f = tmp_path / "a.mp3"
    f.write_bytes(b"abc")
    with pytest.raises(RuntimeError):
        TranscriptionService().transcribe_file(f)


def test_4xx_not_retried(real_transcribe_and_no_sleep, monkeypatch, tmp_path):
    calls = {"n": 0}

    def fake_post(*a, **k):
        calls["n"] += 1
        return httpx.Response(401, text="bad key")

    monkeypatch.setattr(httpx, "post", fake_post)
    f = tmp_path / "a.mp3"
    f.write_bytes(b"abc")
    with pytest.raises(RuntimeError):
        TranscriptionService().transcribe_file(f)
    assert calls["n"] == 1


@pytest.mark.skipif(not HAS_FFMPEG, reason="ffmpeg not installed")
def test_retry_route_reprocesses_failed_meeting(client, admin_headers, tmp_path):
    media = tmp_path / "a.mp3"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "sine=d=5", str(media)], check=True)
    from app.database.db import SessionLocal
    from app.repositories.meeting_repository import MeetingRepository
    db = SessionLocal()
    MeetingRepository.create_meeting(db, id="retry1", title="t", filename="a.mp3",
                                     media_path=str(media), status="failed", error="boom")
    db.close()

    h = admin_headers
    r = client.post("/meetings/retry1/retry", headers=h)
    assert r.status_code == 200
    assert r.json()["status"] in ("uploaded", "transcribing", "transcribed")
    import time
    for _ in range(100):
        meeting = client.get("/meetings/retry1", headers=h).json()
        if meeting["status"] in ("transcribed", "failed"):
            break
        time.sleep(0.1)
    assert meeting["status"] == "transcribed", meeting.get("error")

    # retrying a finished meeting is rejected
    assert client.post("/meetings/retry1/retry", headers=h).status_code == 409
