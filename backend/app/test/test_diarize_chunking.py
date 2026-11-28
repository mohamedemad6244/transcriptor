import httpx
import pytest

from app.core.config import settings
from app.services.audio_service import AudioService
from app.services.meeting_service import MeetingService
from app.services.transcription_service import TranscriptionService


@pytest.fixture
def no_sleep_and_key(monkeypatch):
    import time
    monkeypatch.setattr(time, "sleep", lambda s: None)
    monkeypatch.setattr(settings, "OPENAI_API_KEY", "sk-test")


def test_diarize_sends_known_speaker_references(no_sleep_and_key, monkeypatch, tmp_path):
    sent = {}

    def fake_post(url, headers, data, files, timeout):
        sent["data"] = data
        return httpx.Response(200, json={
            "task": "transcribe", "duration": 5.0, "text": "أهلا",
            "segments": [{"id": "0", "start": 0.0, "end": 2.0, "speaker": "Speaker 1",
                          "text": "أهلا", "type": "transcript.text.segment"}],
        })

    monkeypatch.setattr(httpx, "post", fake_post)
    f = tmp_path / "chunk.mp3"
    f.write_bytes(b"abc")

    TranscriptionService().transcribe_file_diarized(
        f, known_speakers=[("Speaker 1", "data:audio/wav;base64,UklGRg=="),
                           ("Speaker 2", "data:audio/wav;base64,UklGRg==")])

    assert sent["data"]["known_speaker_names[]"] == ["Speaker 1", "Speaker 2"]
    assert sent["data"]["known_speaker_references[]"] == [
        "data:audio/wav;base64,UklGRg==", "data:audio/wav;base64,UklGRg=="]


def test_cut_points_respect_max_and_use_silence(monkeypatch, tmp_path):
    service = AudioService()
    f = tmp_path / "long.mp3"
    f.write_bytes(b"abc")
    # Silences at 700s and 1250s; chunk max 1300s.
    monkeypatch.setattr(service, "_silence_points", lambda p: [700.0, 1250.0])

    points = service._cut_points(f, duration=2800.0, max_seconds=1300.0)
    assert points[0] == 0.0
    for index, start in enumerate(points):
        end = points[index + 1] if index + 1 < len(points) else 2800.0
        assert end - start <= 1300.0
    # First cut lands on the latest silence in the second half of the window.
    assert points[1] == 1250.0


def test_cut_points_hard_cut_without_silence(monkeypatch, tmp_path):
    service = AudioService()
    f = tmp_path / "long.mp3"
    f.write_bytes(b"abc")
    monkeypatch.setattr(service, "_silence_points", lambda p: [])

    points = service._cut_points(f, duration=3000.0, max_seconds=1300.0)
    assert points == [0.0, 1300.0, 2600.0]


def test_diarize_multi_chunk_offsets_and_speaker_mapping(monkeypatch, tmp_path):
    service = MeetingService()
    f = tmp_path / "long.mp3"
    f.write_bytes(b"abc")

    monkeypatch.setattr(service.audio_service, "probe",
                        lambda p: {"duration": 2800.0, "has_video": False})
    monkeypatch.setattr(service.audio_service, "split_diarize",
                        lambda p, d, max_seconds: [(0.0, tmp_path / "c0.mp3"),
                                                   (1200.0, tmp_path / "c1.mp3"),
                                                   (2400.0, tmp_path / "c2.mp3")])
    def fake_clip(p, start, seconds, out):
        out.write_bytes(b"wav-bytes")
        return out
    monkeypatch.setattr(service.audio_service, "clip", fake_clip)

    calls = []

    def fake_diarize(path, context, known_speakers=None):
        calls.append(known_speakers)
        if path.name == "c0.mp3":
            return [
                {"start": 0.0, "end": 5.0, "text": "مرحبا", "speaker": "A"},
                {"start": 5.0, "end": 9.0, "text": "أهلا", "speaker": "B"},
            ]
        # Later chunks: "Speaker 1" comes back via the voice reference; raw "C" is new.
        return [
            {"start": 0.0, "end": 4.0, "text": "تابع", "speaker": "Speaker 1"},
            {"start": 4.0, "end": 8.0, "text": "جديد", "speaker": "C"},
        ]

    monkeypatch.setattr(service.transcription_service, "transcribe_file_diarized", fake_diarize)

    segments = service._diarize(f, "")

    # References were built from chunk 0 and passed to chunks 1 and 2.
    assert calls[0] is None
    assert calls[1] == calls[2]
    assert [name for name, _ in calls[1]] == ["Speaker 1", "Speaker 2"]
    assert calls[1][0][1].startswith("data:audio/wav;base64,")

    # Offsets applied and speakers consistent across chunks.
    assert [(s["start"], s["end"], s["speaker"]) for s in segments] == [
        (0.0, 5.0, "Speaker 1"),
        (5.0, 9.0, "Speaker 2"),
        (1200.0, 1204.0, "Speaker 1"),
        (1204.0, 1208.0, "Speaker 3"),
        (2400.0, 2404.0, "Speaker 1"),
        (2404.0, 2408.0, "Speaker 3"),
    ]


def test_diarize_single_file_stays_single(monkeypatch, tmp_path):
    service = MeetingService()
    f = tmp_path / "short.mp3"
    f.write_bytes(b"abc")
    monkeypatch.setattr(service.audio_service, "probe",
                        lambda p: {"duration": 900.0, "has_video": False})

    called = {"split": False}
    monkeypatch.setattr(service.audio_service, "split_diarize",
                        lambda *a, **k: called.__setitem__("split", True) or [])
    monkeypatch.setattr(service.transcription_service, "transcribe_file_diarized",
                        lambda p, c, known_speakers=None: [
                            {"start": 0.0, "end": 2.0, "text": "أهلا", "speaker": "A"}])

    segments = service._diarize(f, "")
    assert not called["split"]
    assert segments == [{"start": 0.0, "end": 2.0, "text": "أهلا", "speaker": "Speaker 1"}]
