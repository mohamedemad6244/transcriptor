import httpx
import pytest

from app.core.config import settings
from app.services.transcription_service import TranscriptionService

# The conftest fixture replaces transcribe_file with a fake; the diarized path is
# a separate method and is exercised for real here (with httpx mocked).
@pytest.fixture
def no_sleep_and_key(monkeypatch):
    import time
    monkeypatch.setattr(time, "sleep", lambda s: None)
    monkeypatch.setattr(settings, "OPENAI_API_KEY", "sk-test")


def test_diarize_request_has_no_prompt(no_sleep_and_key, monkeypatch, tmp_path):
    sent = {}

    def fake_post(url, headers, data, files, timeout):
        sent["url"] = url
        sent["data"] = data
        return httpx.Response(200, json={
            "task": "transcribe",
            "duration": 30.0,
            "text": "أهلا بالعالم",
            "segments": [
                {"id": "0", "start": 0.0, "end": 3.0, "speaker": "A", "text": "أهلا", "type": "transcript.text.segment"},
                {"id": "1", "start": 3.0, "end": 6.0, "speaker": "B", "text": "بالعالم", "type": "transcript.text.segment"},
            ],
        })

    monkeypatch.setattr(httpx, "post", fake_post)
    f = tmp_path / "meeting.mp3"
    f.write_bytes(b"abc")

    segments = TranscriptionService().transcribe_file_diarized(f, context="اجتماع متطلبات")

    # The diarization model rejects prompt/include/timestamp_granularities.
    assert "prompt" not in sent["data"]
    assert sent["data"]["response_format"] == "diarized_json"
    assert sent["data"]["chunking_strategy"] == "auto"
    assert segments == [
        {"start": 0.0, "end": 3.0, "text": "أهلا", "speaker": "A"},
        {"start": 3.0, "end": 6.0, "text": "بالعالم", "speaker": "B"},
    ]


def test_diarize_plain_text_fallback(no_sleep_and_key, monkeypatch, tmp_path):
    def fake_post(url, headers, data, files, timeout):
        return httpx.Response(200, json={"text": "نص كامل بدون مقاطع"})

    monkeypatch.setattr(httpx, "post", fake_post)
    f = tmp_path / "meeting.mp3"
    f.write_bytes(b"abc")

    segments = TranscriptionService().transcribe_file_diarized(f)
    assert segments == [{"start": 0.0, "end": 0.0, "text": "نص كامل بدون مقاطع", "speaker": ""}]
