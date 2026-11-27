"""Split long recordings so every piece stays under the 25 MB API limit."""
import shutil
import subprocess
from pathlib import Path

MAX_BYTES = 24 * 1024 * 1024  # stay safely under 25 MB
CHUNK_SECONDS = 600  # 10 minutes per piece


def needs_split(path: Path) -> bool:
    return path.stat().st_size > MAX_BYTES


def split_audio(path: Path, out_dir: Path) -> list[Path]:
    """Re-encode to mono 16 kHz mp3 pieces of 10 minutes (needs ffmpeg)."""
    if shutil.which("ffmpeg") is None:
        raise RuntimeError("الملف أكبر من 25MB ومحتاج ffmpeg مثبت عشان يتقسم.")
    out_dir.mkdir(parents=True, exist_ok=True)
    pattern = str(out_dir / "part_%03d.mp3")
    subprocess.run(
        ["ffmpeg", "-y", "-i", str(path), "-ac", "1", "-ar", "16000",
         "-b:a", "48k", "-f", "segment", "-segment_time", str(CHUNK_SECONDS), pattern],
        check=True, capture_output=True,
    )
    return sorted(out_dir.glob("part_*.mp3"))
