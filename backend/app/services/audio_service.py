import json
import math
import os
import re
import shutil
import subprocess
from pathlib import Path

from app.core.config import settings
from app.utils.logger import logger


def _add_winget_ffmpeg_to_path() -> None:
    """A terminal opened before `winget install Gyan.FFmpeg` keeps the old PATH, so the
    backend would not see ffmpeg until the IDE is restarted. winget puts its command
    aliases in one known folder; add it to this process's PATH if ffmpeg is there."""
    if shutil.which("ffmpeg"):
        return
    links = Path(os.environ.get("LOCALAPPDATA", "")) / "Microsoft" / "WinGet" / "Links"
    if (links / "ffmpeg.exe").exists():
        os.environ["PATH"] = str(links) + os.pathsep + os.environ.get("PATH", "")
        logger.info("ffmpeg found in %s (added to PATH for this process)", links)


_add_winget_ffmpeg_to_path()

# (start_seconds, end_seconds or None if unknown, piece_path)
Piece = tuple[float, float | None, Path]

# Extra audio kept around each speech piece so the first and last words are not clipped.
PAD_SECONDS = 0.15


# --- pure helpers (no ffmpeg, easy to test) ---------------------------------------

def parse_silences(ffmpeg_stderr: str) -> list[tuple[float, float]]:
    """ffmpeg silencedetect output -> [(silence_start, silence_end), ...].

    A silence still open at the end of the file has no silence_end; it is returned
    with end = inf and clipped to the duration later.
    """
    silences: list[tuple[float, float]] = []
    start: float | None = None
    for line in ffmpeg_stderr.splitlines():
        m = re.search(r"silence_start: (-?[\d.]+)", line)
        if m:
            start = max(0.0, float(m.group(1)))
            continue
        m = re.search(r"silence_end: ([\d.]+)", line)
        if m and start is not None:
            silences.append((start, float(m.group(1))))
            start = None
    if start is not None:
        silences.append((start, math.inf))
    return silences


def speech_intervals(silences: list[tuple[float, float]], duration: float,
                     min_speech: float = 0.2) -> list[tuple[float, float]]:
    """The parts of [0, duration] that are not silence, ignoring tiny slivers."""
    speech: list[tuple[float, float]] = []
    cursor = 0.0
    for s_start, s_end in sorted(silences):
        if s_start - cursor >= min_speech:
            speech.append((cursor, min(s_start, duration)))
        cursor = max(cursor, s_end)
    if duration - cursor >= min_speech:
        speech.append((cursor, duration))
    return speech


def plan_pieces(speech: list[tuple[float, float]], min_seconds: float,
                max_seconds: float) -> list[tuple[float, float]]:
    """Group speech into pieces: one per utterance, merging very short ones and
    hard-cutting any that run longer than max_seconds without a pause."""
    merged: list[list[float]] = []
    for start, end in speech:
        if merged:
            current = merged[-1]
            too_short = current[1] - current[0] < min_seconds
            if too_short and end - current[0] <= max_seconds:
                current[1] = end
                continue
        merged.append([start, end])

    pieces: list[tuple[float, float]] = []
    for start, end in merged:
        parts = max(1, math.ceil((end - start) / max_seconds))
        step = (end - start) / parts
        for i in range(parts):
            pieces.append((start + i * step, start + (i + 1) * step))
    return pieces


# --- service ----------------------------------------------------------------------

class AudioService:
    """Turns an uploaded audio or video file into small mono mp3 pieces with start times."""

    def has_ffmpeg(self) -> bool:
        return shutil.which("ffmpeg") is not None

    def has_ffprobe(self) -> bool:
        return shutil.which("ffprobe") is not None

    def probe(self, path: Path) -> dict:
        """Return {"duration": float | None, "has_video": bool}."""
        info = {"duration": None, "has_video": path.suffix.lower() == ".mp4"}
        if not self.has_ffprobe():
            return info
        try:
            out = subprocess.run(
                ["ffprobe", "-v", "error", "-show_entries",
                 "format=duration:stream=codec_type", "-of", "json", str(path)],
                capture_output=True, text=True, encoding="utf-8", errors="replace", check=True,
            ).stdout
            data = json.loads(out)
            info["duration"] = float(data.get("format", {}).get("duration") or 0) or None
            info["has_video"] = any(s.get("codec_type") == "video" for s in data.get("streams", []))
        except Exception:
            pass
        return info

    def split(self, path: Path, out_dir: Path) -> list[Piece]:
        """Return [(start, end, piece_path)] in time order.

        SPLIT_MODE=silence cuts at pauses so every transcript line gets its real
        start time; it falls back to fixed-length pieces if silence detection fails.
        """
        if not self.has_ffmpeg():
            logger.warning("ffmpeg not found: %s is sent as ONE piece, so the transcript gets a single "
                           "timestamp and no cost. Install it: winget install Gyan.FFmpeg", path.name)
            return self._single_piece(path)
        if settings.SPLIT_MODE == "silence":
            try:
                return self.split_at_silence(path, out_dir)
            except Exception as error:
                logger.warning("silence split failed, using fixed pieces: %s", error)
                shutil.rmtree(out_dir, ignore_errors=True)
        return self.split_fixed(path, out_dir)

    def split_at_silence(self, path: Path, out_dir: Path) -> list[Piece]:
        out_dir.mkdir(parents=True, exist_ok=True)
        # One mono 16 kHz copy first: detection and cutting are then fast and exact.
        work = out_dir / "work.wav"
        self._run(["ffmpeg", "-y", "-i", str(path), "-vn", "-ac", "1", "-ar", "16000", str(work)])
        duration = self.probe(work)["duration"]
        if not duration:
            raise RuntimeError("could not read the audio duration")

        detect = subprocess.run(
            ["ffmpeg", "-i", str(work), "-af",
             f"silencedetect=noise={settings.SILENCE_NOISE_DB}dB:d={settings.SILENCE_MIN_SECONDS}",
             "-f", "null", "-"],
            capture_output=True, text=True, encoding="utf-8", errors="replace",
        )
        if detect.returncode != 0:
            raise RuntimeError("silencedetect failed: " + detect.stderr[-300:])

        speech = speech_intervals(parse_silences(detect.stderr), duration)
        if not speech:
            raise RuntimeError("مفيش كلام في الملف (كله سكوت).")
        plan = plan_pieces(speech, settings.MIN_PIECE_SECONDS, settings.MAX_PIECE_SECONDS)

        pieces: list[Piece] = []
        for index, (start, end) in enumerate(plan):
            cut_start = max(0.0, start - PAD_SECONDS)
            cut_end = min(duration, end + PAD_SECONDS)
            out_path = out_dir / f"part_{index:05d}.mp3"
            self._run(["ffmpeg", "-y", "-ss", f"{cut_start:.3f}", "-t", f"{cut_end - cut_start:.3f}",
                       "-i", str(work), "-ac", "1", "-ar", "16000", "-b:a", "48k", str(out_path)])
            pieces.append((start, end, out_path))
        work.unlink(missing_ok=True)
        logger.info("split %s into %d speech pieces (%.0fs of speech in %.0fs)",
                    path.name, len(pieces), sum(e - s for s, e, _ in pieces), duration)
        return pieces

    def split_fixed(self, path: Path, out_dir: Path) -> list[Piece]:
        """Cut every CHUNK_SECONDS. The -vn flag drops the video track."""
        out_dir.mkdir(parents=True, exist_ok=True)
        seconds = max(15, settings.CHUNK_SECONDS)
        pattern = str(out_dir / "part_%05d.mp3")
        self._run(["ffmpeg", "-y", "-i", str(path), "-vn", "-ac", "1", "-ar", "16000",
                   "-b:a", "48k", "-f", "segment", "-segment_time", str(seconds), pattern])

        parts = sorted(out_dir.glob("part_*.mp3"))
        if not parts:
            raise RuntimeError("مفيش صوت في الملف.")
        starts = [float(index * seconds) for index in range(len(parts))]
        return [(start, starts[i + 1] if i + 1 < len(starts) else None, part)
                for i, (start, part) in enumerate(zip(starts, parts))]

    @staticmethod
    def _run(args: list[str]) -> None:
        result = subprocess.run(args, capture_output=True, text=True, encoding="utf-8", errors="replace")
        if result.returncode != 0:
            raise RuntimeError("ffmpeg فشل: " + result.stderr[-300:])

    def _single_piece(self, path: Path) -> list[Piece]:
        """Fallback without ffmpeg: only small files can be sent as they are."""
        if path.stat().st_size > settings.MAX_UPLOAD_BYTES:
            raise RuntimeError("الملف أكبر من 24MB ومحتاج ffmpeg. نزّله: winget install Gyan.FFmpeg")
        return [(0.0, None, path)]

    # ---- speaker detection (diarization) needs big pieces, not utterances ------------

    def compress(self, path: Path, out_dir: Path) -> Path:
        """The whole recording as one small mono mp3 (32 kbps: about 14 MB per hour)."""
        out_dir.mkdir(parents=True, exist_ok=True)
        out_path = out_dir / "full.mp3"
        self._run(["ffmpeg", "-y", "-i", str(path), "-vn", "-ac", "1", "-ar", "16000", "-b:a", "32k", str(out_path)])
        if not out_path.exists():
            raise RuntimeError("No audio track found in the file.")
        return out_path

    def split_long(self, path: Path, out_dir: Path, max_seconds: float) -> list[Piece]:
        """Pieces of at most max_seconds, cut in the middle of a pause when possible."""
        duration = self.probe(path)["duration"] or 0.0
        if duration and duration <= max_seconds:
            return [(0.0, duration, path)]
        detect = subprocess.run(
            ["ffmpeg", "-i", str(path), "-af",
             f"silencedetect=noise={settings.SILENCE_NOISE_DB}dB:d={settings.SILENCE_MIN_SECONDS}", "-f", "null", "-"],
            capture_output=True, text=True, encoding="utf-8", errors="replace",
        )
        pause_middles = [(s + min(e, duration)) / 2 for s, e in parse_silences(detect.stderr)]
        cuts = long_cut_points(duration, max_seconds, pause_middles)
        pieces: list[Piece] = []
        out_dir.mkdir(parents=True, exist_ok=True)
        for index, start in enumerate(cuts):
            end = cuts[index + 1] if index + 1 < len(cuts) else duration
            out_path = out_dir / f"long_{index:03d}.mp3"
            self._run(["ffmpeg", "-y", "-ss", f"{start:.3f}", "-t", f"{end - start:.3f}", "-i", str(path),
                       "-ac", "1", "-ar", "16000", "-b:a", "32k", str(out_path)])
            pieces.append((start, end, out_path))
        return pieces

    def clip(self, path: Path, start: float, seconds: float, out_path: Path) -> Path:
        """A short mono wav, used as a voice sample of one speaker."""
        out_path.parent.mkdir(parents=True, exist_ok=True)
        self._run(["ffmpeg", "-y", "-ss", f"{start:.3f}", "-t", f"{seconds:.3f}", "-i", str(path),
                   "-vn", "-ac", "1", "-ar", "16000", str(out_path)])
        return out_path


def long_cut_points(duration: float, max_seconds: float, pauses: list[float]) -> list[float]:
    """Start offsets [0, cut1, ...] with every piece <= max_seconds, preferring a pause
    in the second half of each window over a hard cut."""
    points = [0.0]
    t = 0.0
    while duration - t > max_seconds:
        limit = t + max_seconds
        candidates = [p for p in pauses if t + max_seconds * 0.5 <= p <= limit]
        cut = max(candidates) if candidates else limit
        points.append(cut)
        t = cut
    return points

