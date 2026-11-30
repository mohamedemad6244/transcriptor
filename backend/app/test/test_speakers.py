from pathlib import Path
from types import SimpleNamespace

import httpx

from app.core.config import settings
from app.database.db import SessionLocal
from app.repositories.meeting_repository import MeetingRepository
from app.services.audio_service import long_cut_points
from app.services.diarize_service import DiarizeService, friendly_names, map_later_piece, rename_speakers
from app.services.transcription_service import TranscriptionService

REAL_DIARIZED = TranscriptionService.transcribe_diarized


def test_friendly_names_by_first_appearance():
    segs = [{"speaker": "B"}, {"speaker": "A"}, {"speaker": "B"}]
    assert friendly_names(segs) == {"B": "Speaker 1", "A": "Speaker 2"}
    assert [s["speaker"] for s in segs] == ["Speaker 1", "Speaker 2", "Speaker 1"]


def test_later_pieces_keep_names_and_number_new_voices():
    state = {"known": {"Speaker 1", "Speaker 2"}, "mapping": {}, "next": 3}
    piece2 = [{"speaker": "Speaker 1"}, {"speaker": "X"}]
    piece3 = [{"speaker": "X"}, {"speaker": "Y"}]
    map_later_piece(piece2, state)
    map_later_piece(piece3, state)
    assert [s["speaker"] for s in piece2 + piece3] == ["Speaker 1", "Speaker 3", "Speaker 3", "Speaker 4"]


def test_long_cuts_prefer_pauses():
    assert long_cut_points(1000, 1300, []) == [0.0]
    assert long_cut_points(3000, 1300, [700, 1250, 2400]) == [0.0, 1250, 2400]
    assert long_cut_points(3000, 1300, []) == [0.0, 1300, 2600]  # no pause: hard cut


def test_rename_updates_transcript_english_and_owners():
    meeting = SimpleNamespace(
        segments=[{"speaker": "Speaker 1", "text": "a"}, {"speaker": "Speaker 2", "text": "b"}],
        segments_en=[{"speaker": "Speaker 1", "text": "a"}],
        summary={"action_items": [{"task": "t", "owner": "Speaker 1"}]},
    )
    changes = rename_speakers(meeting, {"Speaker 1": "Mona", "Speaker 9": "", "Speaker 2": "Speaker 2"})
    assert [s["speaker"] for s in changes["segments"]] == ["Mona", "Speaker 2"]
    assert changes["segments_en"][0]["speaker"] == "Mona"
    assert changes["summary"]["action_items"][0]["owner"] == "Mona"
    assert meeting.segments[0]["speaker"] == "Speaker 1"  # original untouched


class FakeAudio:
    def compress(self, media, workdir):
        return Path("full.mp3")

    def split_long(self, path, out_dir, max_seconds):
        return [(0.0, 1300.0, Path("p0")), (1300.0, 2000.0, Path("p1"))]

    def clip(self, path, start, seconds, out_path):
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_bytes(b"RIFF")
        return out_path


class FakeModel:
    def __init__(self):
        self.calls = []

    def transcribe_diarized(self, path, known_speakers=None, seconds=None):
        self.calls.append((path.name, [n for n, _ in (known_speakers or [])]))
        if path.name == "p0":
            return [{"start": 0.0, "end": 5.0, "text": "اهلا", "speaker": "A"},
                    {"start": 5.0, "end": 9.0, "text": "ازيك", "speaker": "B"}]
        # the model recognised Speaker 1 from the voice sample, and a new voice "C"
        return [{"start": 1.0, "end": 4.0, "text": "تمام", "speaker": "Speaker 1"},
                {"start": 4.0, "end": 6.0, "text": "جديد", "speaker": "C"}]


def test_multi_piece_diarization_offsets_and_names(tmp_path):
    model = FakeModel()
    segments, seconds = DiarizeService(FakeAudio(), model).transcribe(Path("m.mp3"), tmp_path)
    assert seconds == 2000.0
    assert model.calls[0] == ("p0", [])
    assert model.calls[1] == ("p1", ["Speaker 1", "Speaker 2"])          # voice samples sent
    assert [(s["start"], s["speaker"]) for s in segments] == [
        (0.0, "Speaker 1"), (5.0, "Speaker 2"), (1301.0, "Speaker 1"), (1304.0, "Speaker 3"),
    ]


def test_diarize_request_sends_no_prompt(monkeypatch, tmp_path):
    seen = {}

    def fake_post(url, **kwargs):
        seen.update(kwargs["data"])
        return httpx.Response(200, json={"text": "x", "segments": [{"start": 0, "end": 1, "text": "x", "speaker": "A"}]})

    monkeypatch.setattr(settings, "OPENAI_API_KEY", "sk-test")
    monkeypatch.setattr(httpx, "post", fake_post)
    audio = tmp_path / "a.mp3"
    audio.write_bytes(b"abc")
    segments = REAL_DIARIZED(TranscriptionService(), audio, seconds=1.0)
    assert segments[0]["speaker"] == "A"
    assert "prompt" not in seen and seen["response_format"] == "diarized_json"


def test_failed_diarization_falls_back_to_normal_transcription(monkeypatch, tmp_path):
    from app.services import diarize_service
    from app.services.meeting_service import MeetingService

    def boom(*args, **kwargs):
        raise RuntimeError("speaker model unavailable")
    monkeypatch.setattr(diarize_service.DiarizeService, "transcribe", boom)

    from app.database.db import init_db
    init_db()
    media = tmp_path / "m.mp3"
    media.write_bytes(b"ID3")
    db = SessionLocal()
    MeetingRepository.create_meeting(db, id="spk1", title="t", filename="m.mp3", media_path=str(media),
                                     status="uploaded", diarize=True)
    service = MeetingService()
    monkeypatch.setattr(service.audio_service, "has_ffmpeg", lambda: True)
    monkeypatch.setattr(service.audio_service, "probe", lambda p: {"duration": 5.0, "has_video": False})
    monkeypatch.setattr(service.audio_service, "split", lambda m, d: [(0.0, 5.0, media)])
    service.process(db, "spk1")
    meeting = MeetingRepository.get_meeting_by_id(db, "spk1")
    db.close()
    assert meeting.status == "transcribed"
    assert meeting.segments[0]["text"].startswith("نص تجريبي")   # the normal path ran


def test_rename_route(client, admin_headers):
    db = SessionLocal()
    MeetingRepository.create_meeting(db, id="spk2", title="t", filename="a.mp3", media_path="a.mp3", status="transcribed",
                                     segments=[{"start": 0, "end": 1, "text": "x", "speaker": "Speaker 1"}])
    db.close()
    r = client.put("/meetings/spk2/speakers", json={"renames": {"Speaker 1": "Mona"}}, headers=admin_headers)
    assert r.status_code == 200 and r.json()["segments"][0]["speaker"] == "Mona"


def test_real_compress_and_split_long(tmp_path):
    import shutil
    import subprocess

    import pytest
    if shutil.which("ffmpeg") is None:
        pytest.skip("ffmpeg not installed")
    from app.services.audio_service import AudioService
    media = tmp_path / "talk.wav"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "sine=f=440:d=4",
                    "-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono:d=1", "-f", "lavfi", "-i", "sine=f=440:d=4",
                    "-filter_complex", "[0][1][2]concat=n=3:v=0:a=1", str(media)], check=True)
    audio = AudioService()
    full = audio.compress(media, tmp_path / "work")
    pieces = audio.split_long(full, tmp_path / "work" / "long", max_seconds=6)
    assert len(pieces) == 2
    assert 4.0 <= pieces[1][0] <= 5.2          # cut inside the 1 s pause, not at the hard 6 s limit
    assert all(p[2].exists() for p in pieces)
