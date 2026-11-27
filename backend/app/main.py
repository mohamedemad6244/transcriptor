import json
import uuid
from datetime import datetime, timezone
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse

from .audio import needs_split, split_audio
from .transcribe import merge_parts, transcribe_file

load_dotenv(Path(__file__).resolve().parents[2] / ".env")

DATA = Path(__file__).resolve().parents[1] / "data"
ALLOWED = {".flac", ".mp3", ".mp4", ".mpeg", ".mpga", ".m4a", ".ogg", ".wav", ".webm"}

app = FastAPI(title="Arabic Meeting Transcriptor")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173"],
                   allow_methods=["*"], allow_headers=["*"])


def _dir(mid: str) -> Path:
    if not mid.isalnum():
        raise HTTPException(400, "bad id")
    return DATA / mid


@app.post("/api/meetings")
async def create_meeting(file: UploadFile = File(...)):
    ext = Path(file.filename or "").suffix.lower()
    if ext not in ALLOWED:
        raise HTTPException(400, f"صيغة غير مدعومة. المدعوم: {', '.join(sorted(ALLOWED))}")
    mid = uuid.uuid4().hex[:12]
    d = _dir(mid)
    d.mkdir(parents=True)
    audio = d / f"audio{ext}"
    audio.write_bytes(await file.read())
    meta = {"id": mid, "filename": file.filename, "status": "processing",
            "created_at": datetime.now(timezone.utc).isoformat()}
    (d / "meta.json").write_text(json.dumps(meta, ensure_ascii=False))
    try:
        parts = split_audio(audio, d / "chunks") if needs_split(audio) else [audio]
        result = merge_parts([transcribe_file(p) for p in parts])
        (d / "transcript.txt").write_text(result["text"], encoding="utf-8")
        meta.update(status="done", parts=result["parts"])
    except Exception as e:  # keep the audio, report the error
        meta.update(status="failed", error=str(e))
    (d / "meta.json").write_text(json.dumps(meta, ensure_ascii=False))
    if meta["status"] == "failed":
        raise HTTPException(500, meta["error"])
    return {**meta, "text": result["text"]}


@app.get("/api/meetings")
def list_meetings():
    if not DATA.exists():
        return []
    items = [json.loads(p.read_text()) for p in DATA.glob("*/meta.json")]
    return sorted(items, key=lambda m: m["created_at"], reverse=True)


@app.get("/api/meetings/{mid}")
def get_meeting(mid: str):
    d = _dir(mid)
    if not (d / "meta.json").exists():
        raise HTTPException(404, "not found")
    meta = json.loads((d / "meta.json").read_text())
    t = d / "transcript.txt"
    meta["text"] = t.read_text(encoding="utf-8") if t.exists() else ""
    return meta


@app.get("/api/meetings/{mid}/transcript.txt", response_class=PlainTextResponse)
def download(mid: str):
    t = _dir(mid) / "transcript.txt"
    if not t.exists():
        raise HTTPException(404, "not found")
    return t.read_text(encoding="utf-8")
