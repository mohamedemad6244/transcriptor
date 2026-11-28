import shutil
import subprocess
from pathlib import Path

from app.core.config import settings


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
            import json
            data = json.loads(out)
            info["duration"] = float(data.get("format", {}).get("duration") or 0) or None
            info["has_video"] = any(s.get("codec_type") == "video" for s in data.get("streams", []))
        except Exception:
            pass
        return info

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
            raise RuntimeError("ffmpeg فشل: " + result.stderr[-300:])

        parts = sorted(out_dir.glob("part_*.mp3"))
        if not parts:
            raise RuntimeError("مفيش صوت في الملف.")

        return [(index * seconds, part) for index, part in enumerate(parts)]

    def _single_piece(self, path: Path) -> list[tuple[float, Path]]:
        """Fallback without ffmpeg: only small files can be sent as they are."""
        if path.stat().st_size > settings.MAX_UPLOAD_BYTES:
            raise RuntimeError("الملف أكبر من 24MB ومحتاج ffmpeg. نزّله: winget install Gyan.FFmpeg")
        return [(0.0, path)]
