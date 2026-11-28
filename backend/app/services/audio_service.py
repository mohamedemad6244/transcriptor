import shutil
import logging
import subprocess
from pathlib import Path

from app.core.config import settings

logger = logging.getLogger(__name__)


class AudioService:
    """Prepares uploaded audio or video for transcription with ffmpeg."""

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
            import json
            data = json.loads(out)
            info["duration"] = float(data.get("format", {}).get("duration") or 0) or None
            info["has_video"] = any(s.get("codec_type") == "video" for s in data.get("streams", []))
        except Exception:
            pass
        return info

    def compress(self, path: Path, out_dir: Path) -> Path | None:
        """One compressed mono mp3 for the whole file, or None when it still exceeds
        the upload limit (very long recordings fall back to chunked transcription)."""
        if not self.has_ffmpeg():
            return path if path.stat().st_size <= settings.MAX_UPLOAD_BYTES else None

        out_dir.mkdir(parents=True, exist_ok=True)
        out_path = out_dir / "full.mp3"
        result = subprocess.run(
            ["ffmpeg", "-y", "-i", str(path), "-vn", "-ac", "1", "-ar", "16000", "-b:a", "32k", str(out_path)],
            capture_output=True, text=True, encoding="utf-8", errors="replace",
        )
        if result.returncode != 0:
            raise RuntimeError("ffmpeg failed: " + result.stderr[-300:])
        if not out_path.exists():
            raise RuntimeError("No audio track found in the file.")
        # 32 kbps mono is ~14 MB per hour, so only very long meetings overflow the limit.
        if out_path.stat().st_size > settings.MAX_UPLOAD_BYTES:
            return None
        return out_path

    def split_diarize(self, path: Path, out_dir: Path, max_seconds: float) -> list[tuple[float, Path]]:
        """Split a compressed audio file into chunks of at most max_seconds, cutting at
        silence points when possible (falling back to a hard cut). Needed because the
        diarization model rejects audio longer than ~1400s per request."""
        if not self.has_ffmpeg():
            raise RuntimeError(
                "The file is too long for one diarization request (~23 min max) and splitting "
                "it needs ffmpeg. Install it: winget install Gyan.FFmpeg")
        out_dir.mkdir(parents=True, exist_ok=True)
        duration = self.probe(path)["duration"]
        if not duration:
            raise RuntimeError("Could not read the audio duration.")

        points = self._cut_points(path, duration, max_seconds)
        chunks: list[tuple[float, Path]] = []
        for index, start in enumerate(points):
            end = points[index + 1] if index + 1 < len(points) else None
            out_path = out_dir / f"dpart_{index:05d}.mp3"
            args = ["ffmpeg", "-y", "-ss", f"{start:.3f}", "-i", str(path)]
            if end is not None:
                args += ["-t", f"{end - start:.3f}"]
            args += ["-vn", "-ac", "1", "-ar", "16000", "-b:a", "32k", str(out_path)]
            result = subprocess.run(args, capture_output=True, text=True, encoding="utf-8", errors="replace")
            if result.returncode != 0:
                raise RuntimeError("ffmpeg failed: " + result.stderr[-300:])
            chunks.append((start, out_path))
            logger.info("split chunk %d/%d ready (%.0fs - %.0fs)", index + 1, len(points),
                        start, end if end is not None else duration)
        return chunks

    def clip(self, path: Path, start: float, seconds: float, out_path: Path) -> Path:
        """Extract a short mono wav clip, used as a known-speaker voice reference."""
        out_path.parent.mkdir(parents=True, exist_ok=True)
        result = subprocess.run(
            ["ffmpeg", "-y", "-ss", f"{start:.3f}", "-t", f"{seconds:.3f}", "-i", str(path),
             "-vn", "-ac", "1", "-ar", "16000", str(out_path)],
            capture_output=True, text=True, encoding="utf-8", errors="replace",
        )
        if result.returncode != 0:
            raise RuntimeError("ffmpeg failed: " + result.stderr[-300:])
        return out_path

    def _cut_points(self, path: Path, duration: float, max_seconds: float) -> list[float]:
        """Chunk start offsets: [0.0, cut1, cut2, ...]; every chunk <= max_seconds."""
        silences = self._silence_points(path)
        points = [0.0]
        t = 0.0
        while duration - t > max_seconds:
            limit = t + max_seconds
            window_start = t + max_seconds * 0.5
            candidates = [s for s in silences if window_start <= s <= limit]
            cut = max(candidates) if candidates else limit
            points.append(cut)
            t = cut
        return points

    @staticmethod
    def _silence_points(path: Path) -> list[float]:
        import re
        result = subprocess.run(
            ["ffmpeg", "-i", str(path), "-af", "silencedetect=noise=-35dB:d=0.4", "-f", "null", "-"],
            capture_output=True, text=True, encoding="utf-8", errors="replace",
        )
        points = []
        start = None
        for line in result.stderr.splitlines():
            m = re.search(r"silence_start: ([\d.]+)", line)
            if m:
                start = float(m.group(1))
                continue
            m = re.search(r"silence_end: ([\d.]+)", line)
            if m and start is not None:
                points.append((start + float(m.group(1))) / 2)
                start = None
        return points

    def split(self, path: Path, out_dir: Path) -> list[tuple[float, Path]]:
        """Return [(start_seconds, piece_path)]. The -vn flag drops the video track."""
        if not self.has_ffmpeg():
            return self._single_piece(path)

        out_dir.mkdir(parents=True, exist_ok=True)
        seconds = max(15, settings.CHUNK_SECONDS)
        pattern = str(out_dir / "part_%05d.mp3")

        result = subprocess.run(
            ["ffmpeg", "-y", "-i", str(path), "-vn", "-ac", "1", "-ar", "16000",
             "-b:a", "48k", "-f", "segment", "-segment_time", str(seconds), pattern],
            capture_output=True, text=True, encoding="utf-8", errors="replace",
        )
        if result.returncode != 0:
            raise RuntimeError("ffmpeg failed: " + result.stderr[-300:])

        parts = sorted(out_dir.glob("part_*.mp3"))
        if not parts:
            raise RuntimeError("No audio track found in the file.")

        return [(index * seconds, part) for index, part in enumerate(parts)]

    def _single_piece(self, path: Path) -> list[tuple[float, Path]]:
        """Fallback without ffmpeg: only small files can be sent as they are."""
        if path.stat().st_size > settings.MAX_UPLOAD_BYTES:
            raise RuntimeError("The file is over 24MB and needs ffmpeg. Install it: winget install Gyan.FFmpeg")
        return [(0.0, path)]
