import math
import shutil
import subprocess
from pathlib import Path

import pytest

from app.core.config import settings
from app.services.audio_service import AudioService, parse_silences, plan_pieces, speech_intervals
from app.services.meeting_service import MeetingService
from app.services.transcription_service import TranscriptionService

FFMPEG_STDERR = """
[silencedetect @ 0x1] silence_start: 0
[silencedetect @ 0x1] silence_end: 1.2 | silence_duration: 1.2
[silencedetect @ 0x1] silence_start: 6.5
[silencedetect @ 0x1] silence_end: 7.3 | silence_duration: 0.8
[silencedetect @ 0x1] silence_start: 58.0
"""


def test_parse_silences_including_open_silence_at_the_end():
    assert parse_silences(FFMPEG_STDERR) == [(0.0, 1.2), (6.5, 7.3), (58.0, math.inf)]


def test_speech_is_the_gaps_between_silences():
    speech = speech_intervals(parse_silences(FFMPEG_STDERR), duration=60.0)
    assert speech == [(1.2, 6.5), (7.3, 58.0)]


def test_no_silence_means_one_speech_block():
    assert speech_intervals([], duration=12.0) == [(0.0, 12.0)]


def test_short_utterances_are_merged_until_min_length():
    speech = [(0.0, 1.0), (1.5, 2.5), (3.0, 8.0), (9.0, 15.0)]
    pieces = plan_pieces(speech, min_seconds=4, max_seconds=25)
    assert pieces == [(0.0, 8.0), (9.0, 15.0)]


def test_long_speech_without_pause_is_hard_cut():
    pieces = plan_pieces([(0.0, 60.0)], min_seconds=4, max_seconds=25)
    assert len(pieces) == 3
    assert all(end - start <= 25 for start, end in pieces)
    assert pieces[0][0] == 0.0 and pieces[-1][1] == 60.0


def test_merge_never_exceeds_max_length():
    speech = [(0.0, 3.0), (3.5, 30.0)]
    pieces = plan_pieces(speech, min_seconds=4, max_seconds=25)
    assert all(end - start <= 25 + 1e-9 for start, end in pieces)


def test_segments_use_real_piece_times():
    pieces = [(1.2, 6.5, Path("a")), (7.3, 20.0, Path("b")), (21.0, None, Path("c"))]
    segments = MeetingService._build_segments(pieces, ["أول", "", "تالت"], duration=30.0)
    assert segments == [
        {"start": 1.2, "end": 6.5, "text": "أول"},
        {"start": 21.0, "end": 30.0, "text": "تالت"},
    ]


def test_silence_failure_falls_back_to_fixed(monkeypatch, tmp_path):
    service = AudioService()
    monkeypatch.setattr(settings, "SPLIT_MODE", "silence")
    monkeypatch.setattr(service, "has_ffmpeg", lambda: True)
    monkeypatch.setattr(service, "split_at_silence", lambda *a: (_ for _ in ()).throw(RuntimeError("x")))
    monkeypatch.setattr(service, "split_fixed", lambda path, out: [(0.0, None, path)])
    assert service.split(tmp_path / "m.mp3", tmp_path / "p") == [(0.0, None, tmp_path / "m.mp3")]


# --- transcription cost ------------------------------------------------------------

def test_cost_from_billed_duration(monkeypatch):
    monkeypatch.setattr(settings, "TRANSCRIBE_PRICE_PER_MINUTE", 0.006)
    assert TranscriptionService._cost({"type": "duration", "seconds": 30}, seconds=99) == pytest.approx(0.003)


def test_cost_from_piece_length_when_api_gives_none(monkeypatch):
    monkeypatch.setattr(settings, "TRANSCRIBE_PRICE_PER_MINUTE", 0.006)
    assert TranscriptionService._cost(None, seconds=120) == pytest.approx(0.012)


def test_no_cost_without_price(monkeypatch):
    monkeypatch.setattr(settings, "TRANSCRIBE_PRICE_PER_MINUTE", 0.0)
    assert TranscriptionService._cost({"type": "duration", "seconds": 30}, seconds=30) is None


# --- real ffmpeg (skipped when it is not installed) ------------------------------

@pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="ffmpeg not installed")
def test_real_split_at_silence(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "SPLIT_MODE", "silence")
    # 3 s tone, 2 s silence, 3 s tone  -> two pieces, second one starting near 5 s
    media = tmp_path / "talk.wav"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error",
                    "-f", "lavfi", "-i", "sine=f=440:d=3", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono:d=2",
                    "-f", "lavfi", "-i", "sine=f=440:d=3",
                    "-filter_complex", "[0][1][2]concat=n=3:v=0:a=1", str(media)], check=True)
    monkeypatch.setattr(settings, "MIN_PIECE_SECONDS", 1.0)
    pieces = AudioService().split(media, tmp_path / "pieces")
    assert len(pieces) == 2
    assert pieces[1][0] == pytest.approx(5.0, abs=0.3)
    assert all(p[2].exists() for p in pieces)
