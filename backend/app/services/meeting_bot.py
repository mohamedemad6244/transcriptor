"""The recording bot: a hidden browser joins an online meeting as a guest and records its audio.

Each bot runs in its own thread with its own Playwright instance. When the meeting ends the
recording goes through the normal pipeline (media_store -> MeetingModel -> transcribe job).
Only Google Meet is supported for now; the runner is per platform so Teams and Zoom can follow.
"""
from __future__ import annotations

import base64
import secrets
import tempfile
import threading
import time
from datetime import datetime
from pathlib import Path
from urllib.parse import urlparse

from fastapi import HTTPException

from app.core.config import settings
from app.database.db import SessionLocal
from app.models.bot_model import BotSessionModel
from app.utils.logger import logger

BOT_NAME = "MeetScribe Notetaker"
ACTIVE = ("queued", "joining", "waiting", "recording", "processing")
MAX_BOTS = int(getattr(settings, "BOT_MAX_CONCURRENT", 2) or 2)
MAX_MINUTES = int(getattr(settings, "BOT_MAX_MINUTES", 180) or 180)
ALONE_GRACE = 120          # leave this many seconds after everyone else has gone
ADMIT_TIMEOUT = 10 * 60    # give up if nobody admits the bot


def parse_link(raw: str) -> tuple[str, str]:
    """Return (platform, clean https link). Checked on the server: the bot opens this address."""
    link = (raw or "").strip()
    parsed = urlparse(link)
    host = (parsed.hostname or "").lower()
    if parsed.scheme != "https" or parsed.username or parsed.password or parsed.port not in (None, 443):
        raise HTTPException(422, "Paste a full https meeting link.")
    if host == "meet.google.com":
        code = parsed.path.strip("/").split("/")[0]
        if not code or len(code) > 40 or not all(c.isalnum() or c == "-" for c in code):
            raise HTTPException(422, "That Google Meet link has no meeting code.")
        return "google-meet", f"https://meet.google.com/{code}"
    if host.endswith("zoom.us") or host in ("teams.microsoft.com", "teams.live.com"):
        raise HTTPException(422, "The bot joins Google Meet for now. Teams and Zoom are coming next.")
    raise HTTPException(422, "Only Google Meet links are supported for now.")


# ---------- the browser side ----------

# Mix every remote WebRTC audio track into one stream, record it, hand chunks to Python.
CAPTURE_JS = r"""
(() => {
  const ctx = new AudioContext();
  const mix = ctx.createMediaStreamDestination();
  const seen = new Set();
  let recorder = null;
  function start() {
    if (recorder) return;
    recorder = new MediaRecorder(mix.stream, { mimeType: 'audio/webm;codecs=opus' });
    recorder.ondataavailable = async (e) => {
      if (!e.data.size) return;
      const buf = new Uint8Array(await e.data.arrayBuffer());
      let s = '';
      for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      window.__msChunk(btoa(s));
    };
    recorder.start(5000);
  }
  window.__msStop = () => new Promise(r => { if (!recorder || recorder.state === 'inactive') return r(); recorder.onstop = () => setTimeout(r, 300); recorder.stop(); });
  window.__msTracks = () => seen.size;
  const Orig = window.RTCPeerConnection;
  function Patched(...args) {
    const pc = new Orig(...args);
    pc.addEventListener('track', (ev) => {
      if (ev.track.kind !== 'audio' || seen.has(ev.track.id)) return;
      seen.add(ev.track.id);
      ctx.resume();
      ctx.createMediaStreamSource(new MediaStream([ev.track])).connect(mix);
      start();
    });
    return pc;
  }
  Patched.prototype = Orig.prototype;
  window.RTCPeerConnection = Patched;
})();
"""

MEET_ENDED = ("You left the meeting", "You've been removed", "The call has ended", "Return to home screen",
              "You can't join this video call", "No one responded to your request",
              "Someone in the call denied your request")
MEET_ALONE = ("You're the only one here", "No one else is here")


class Stopped(Exception):
    pass


def _set(session_id: str, **fields) -> None:
    with SessionLocal() as db:
        db.query(BotSessionModel).filter_by(id=session_id).update(fields)
        db.commit()


def run_google_meet(session_id: str, link: str, out, stop: threading.Event) -> None:
    from playwright.sync_api import sync_playwright

    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=settings.BOT_HEADLESS if hasattr(settings, "BOT_HEADLESS") else True,
                                     args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",
                                           "--autoplay-policy=no-user-gesture-required",
                                           "--disable-blink-features=AutomationControlled"])
        try:
            ctx = browser.new_context(permissions=["microphone", "camera"], locale="en-US",
                                      viewport={"width": 1280, "height": 800})
            ctx.expose_function("__msChunk", lambda b64: out.write(base64.b64decode(b64)))
            ctx.add_init_script(CAPTURE_JS)
            page = ctx.new_page()
            page.goto(link, wait_until="domcontentloaded", timeout=60000)
            name = page.locator("input[type=text]").first
            try:
                name.wait_for(timeout=45000)
            except Exception:
                body = page.inner_text("body")
                if "can't join this video call" in body:
                    raise RuntimeError("Google Meet refused the bot. Set BOT_HEADLESS=false on the server, "
                                       "and allow guests in this meeting.") from None
                raise RuntimeError("The meeting page did not show the join screen. Check the link.") from None
            name.fill(BOT_NAME)
            for label in ("Turn off microphone", "Turn off camera"):
                button = page.get_by_role("button", name=label)
                if button.count():
                    button.first.click()
            page.get_by_role("button", name="Ask to join").click()
            _set(session_id, state="waiting")

            asked = time.time()
            admitted_at = None
            alone_since = None
            while True:
                if stop.wait(3):
                    raise Stopped()
                body = page.inner_text("body")
                ended = next((t for t in MEET_ENDED if t in body), None)
                if ended:
                    if admitted_at is None:
                        raise RuntimeError("The bot was not let in: " + ended)
                    break
                if admitted_at is None:
                    if page.get_by_role("button", name="Leave call").count():
                        admitted_at = time.time()
                        _set(session_id, state="recording", started_at=datetime.utcnow())
                    elif time.time() - asked > ADMIT_TIMEOUT:
                        raise RuntimeError("Nobody admitted the bot within 10 minutes.")
                    continue
                if time.time() - admitted_at > MAX_MINUTES * 60:
                    break
                if any(t in body for t in MEET_ALONE):
                    alone_since = alone_since or time.time()
                    if time.time() - alone_since > ALONE_GRACE:
                        break
                else:
                    alone_since = None
        except Stopped:
            pass
        finally:
            try:
                page.evaluate("window.__msStop()")
                page.wait_for_timeout(800)
                leave = page.get_by_role("button", name="Leave call")
                if leave.count():
                    leave.first.click()
            except Exception:
                pass
            browser.close()


RUNNERS = {"google-meet": run_google_meet}


# ---------- lifecycle ----------

_stops: dict[str, threading.Event] = {}
_lock = threading.Lock()


def running_count() -> int:
    with _lock:
        return len(_stops)


def start(session: BotSessionModel) -> None:
    with _lock:
        if len(_stops) >= MAX_BOTS:
            raise HTTPException(429, f"{MAX_BOTS} bots are already in meetings. Try again when one finishes.")
        stop = threading.Event()
        _stops[session.id] = stop
    threading.Thread(target=_run, args=(session.id, stop), daemon=True, name=f"bot-{session.id[:6]}").start()


def stop(session_id: str) -> bool:
    with _lock:
        event = _stops.get(session_id)
    if event:
        event.set()
    return bool(event)


def stop_all() -> None:
    with _lock:
        for event in _stops.values():
            event.set()


def _run(session_id: str, stop_event: threading.Event) -> None:
    with SessionLocal() as db:
        session = db.get(BotSessionModel, session_id)
        platform, link = session.platform, session.link
    _set(session_id, state="joining")
    handle, name = tempfile.mkstemp(suffix=".webm", prefix="bot-")
    import os
    os.close(handle)
    path = Path(name)
    try:
        with path.open("wb") as out:
            RUNNERS[platform](session_id, link, out, stop_event)
        if path.stat().st_size < 4096:
            raise RuntimeError("No audio was recorded. Check that people spoke and the bot was admitted.")
        _set(session_id, state="processing")
        final = dict(state="done", meeting_id=_to_meeting(session_id, path), error=None)
    except Exception as error:
        logger.warning("Bot %s failed: %s", session_id, error)
        # Only our own messages reach the user; browser internals stay in the log.
        message = str(error) if isinstance(error, RuntimeError) and "\n" not in str(error) else \
            "The bot could not join the meeting. Try again, or check the server log."
        final = dict(state="failed", error=message[:300])
    finally:
        path.unlink(missing_ok=True)
        with _lock:                      # free the slot before anyone can see the bot as finished
            _stops.pop(session_id, None)
    _set(session_id, ended_at=datetime.utcnow(), **final)


def _to_meeting(session_id: str, path: Path) -> str:
    """Same path as an upload: store the media, add the meeting, queue transcription."""
    from app.models.job_model import JobModel
    from app.models.meeting_model import MeetingModel
    from app.services import media_store

    with SessionLocal() as db:
        session = db.get(BotSessionModel, session_id)
        mid = secrets.token_hex(12)
        with path.open("rb") as stream:
            media = media_store.save(stream, session.workspace_id, mid, ".webm")
        when = (session.started_at or session.created_at).strftime("%Y-%m-%d %H:%M")
        db.add(MeetingModel(id=mid, workspace_id=session.workspace_id, owner_id=session.user_id,
                            project_id=session.project_id, department_id=session.department_id,
                            diarize=bool(session.diarize), title=(session.title or f"Google Meet {when}")[:250],
                            filename="recording.webm", status="uploaded", **media))
        db.add(JobModel(meeting_id=mid, kind="transcribe", status="queued"))
        db.commit()
        return mid


def recover() -> None:
    """Bots that were in a meeting when the server stopped cannot resume."""
    with SessionLocal() as db:
        db.query(BotSessionModel).filter(BotSessionModel.state.in_(ACTIVE)).update(
            {"state": "failed", "error": "The server restarted during the meeting.", "ended_at": datetime.utcnow()},
            synchronize_session=False)
        db.commit()
