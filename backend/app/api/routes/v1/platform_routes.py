"""Personal cloud imports and calendars. Single-process scheduler like the transcription worker."""
import json
import secrets
import threading
import time
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from tempfile import TemporaryFile

import httpx
from cryptography.fernet import InvalidToken
from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel
from sqlalchemy.exc import IntegrityError

from app.api.routes.v1.projects_routes import can_see_project, project_teams
from app.core.config import settings
from app.core.deps import get_current_user, get_db
from app.database.db import SessionLocal
from app.models.integration_model import Connection, ImportedFile, ImportRequest
from app.models.job_model import JobModel
from app.models.meeting_model import MeetingModel
from app.models.project_model import ProjectModel
from app.models.user_model import UserModel
from app.services import media_store, platforms as api
from app.services.workspace_service import load_access
from app.services.visibility import can, can_see
from app.schemas.response_docs import AgendaDoc, AutomaticDoc, ConnectDoc, ConnectedDoc, ImportJobDoc, ImportedDoc, PlatformItemDoc, PlatformsDoc, QueuedDoc, RetryDoc, docs


def private(response: Response):
    response.headers["Cache-Control"] = "private, no-store"


router = APIRouter(prefix="/platforms", tags=["Personal integrations"], dependencies=[Depends(private)])
locks = [threading.Lock() for _ in range(128)]


class Grant(BaseModel):
    code: str
    state: str


class Destination(BaseModel):
    project_id: int | None = None
    department_id: int | None = None
    diarize: bool = False
    insights: bool = False


class Selection(Destination):
    file_id: str
    context: str = ""


def owned(db, user, provider):
    api.config(provider)
    return db.query(Connection).filter_by(workspace_id=user.access.workspace_id, user_id=user.id,
                                          provider=provider)


@contextmanager
def guard(user, provider):
    lock = locks[hash(api.owner(user, provider)) % len(locks)]
    if not lock.acquire(False):
        raise HTTPException(409, "Sync in progress. Try again shortly.")
    try:
        yield
    except (httpx.HTTPError, InvalidToken, IntegrityError, KeyError, ValueError) as exc:
        status = getattr(getattr(exc, "response", None), "status_code", None)
        if status in (401, 403):
            raise HTTPException(409, "Provider access denied. Check permissions and reconnect.") from None
        if status == 404:
            raise HTTPException(404, "Recording or Recordings folder unavailable.") from None
        raise HTTPException(502, "Sync failed. Check provider configuration or try again.") from None
    finally:
        lock.release()


def connection(db, user, provider):
    row = owned(db, user, provider).first()
    if not row or not api.enabled(provider):
        raise HTTPException(409, "Connect this account first.")
    return row


@router.get("", responses=docs(PlatformsDoc))
def status(db=Depends(get_db), user=Depends(get_current_user)):
    result = {}
    for provider in api.PROVIDERS:
        row = owned(db, user, provider).first()
        result[provider] = dict(configured=api.enabled(provider), connected=bool(row),
                                automatic=bool(row and row.auto_since), error=row.error if row else None,
                                last_check=row.last_check if row else None)
    return {"storage": settings.MEDIA_STORAGE, "providers": result}


@router.post("/{provider}/connect", responses=docs(ConnectDoc))
def connect(provider: str, db=Depends(get_db), user=Depends(get_current_user)):
    return api.begin(db, user, provider)


@router.post("/{provider}/confirm", responses=docs(ConnectedDoc))
def confirm(provider: str, grant: Grant, db=Depends(get_db), user=Depends(get_current_user)):
    with guard(user, provider):
        if owned(db, user, provider).first():
            raise HTTPException(409, "Disconnect the current account first.")
        api.finish(db, user, provider, grant.state, grant.code)
    return {"connected": True}


@router.delete("/{provider}", responses=docs(ConnectedDoc))
def disconnect(provider: str, db=Depends(get_db), user=Depends(get_current_user)):
    with guard(user, provider):
        ids = owned(db, user, provider).with_entities(Connection.id)
        db.query(ImportRequest).filter(ImportRequest.connection_id.in_(ids)).delete(synchronize_session=False)
        owned(db, user, provider).delete()
        db.query(api.OAuthAttempt).filter_by(owner=api.owner(user, provider)).delete()
        db.commit()
    return {"connected": False}


def fingerprint(conn, file_id):
    return api.digest(f"{conn.workspace_id}:{conn.user_id}:{conn.provider}:{file_id}")


@router.get("/{provider}/agenda", responses=docs(AgendaDoc))
def agenda(provider: str, start: datetime, end: datetime, refresh: bool = False,
           db=Depends(get_db), user=Depends(get_current_user)):
    if provider not in ("google-calendar", "microsoft-calendar"):
        raise HTTPException(404)
    if not start.tzinfo or not end.tzinfo or not timedelta(0) < end-start <= timedelta(days=32):
        raise HTTPException(422, "Choose up to one month with explicit UTC offsets.")
    with guard(user, provider):
        conn = connection(db, user, provider)
        now = int(time.time())
        age = now - (conn.synced_at or 0)
        period = [d.astimezone(timezone.utc).isoformat() for d in (start, end)]
        cached = None
        if conn.calendar_snapshot and age < 86400:
            payload = api.open_secret(conn.calendar_snapshot)
            if payload["connection"] == conn.id and payload["period"] == period:
                cached = payload["items"]
        if cached is not None and age < (60 if refresh else 900):
            return dict(items=cached, synced_at=conn.synced_at, stale=False)
        access = api.token(db, conn)
        try:
            rows = list(api.events(provider, access, start, end))
        except httpx.HTTPError as exc:
            status_code = getattr(getattr(exc, "response", None), "status_code", None)
            if cached is None or status_code in (401, 403, 404):
                raise
            return dict(items=cached, synced_at=conn.synced_at, stale=True)
        conn.calendar_snapshot = api.seal(dict(connection=conn.id, period=period, items=rows))
        conn.synced_at = now
        db.commit()
        return dict(items=rows, synced_at=now, stale=False)


@router.get("/{provider}/items", responses=docs(list[PlatformItemDoc]))
def items(provider: str, db=Depends(get_db), user=Depends(get_current_user)):
    with guard(user, provider):
        conn = connection(db, user, provider)
        access = api.token(db, conn)
        if provider.endswith("-calendar"):
            return sorted(api.events(provider, access), key=lambda e: e["date"])
        files = list(api.recordings(provider, access))
        seen = set()
        keys = [fingerprint(conn, f["id"]) for f in files]
        for start in range(0, len(keys), 500):
            seen.update(x[0] for x in db.query(ImportedFile.fingerprint).filter(
                ImportedFile.fingerprint.in_(keys[start:start+500])))
        return sorted([dict(id=f["id"], name=f["name"], date=f["date"],
                            imported=fingerprint(conn, f["id"]) in seen) for f in files],
                      key=lambda f: f["date"], reverse=True)


def validate(db, user, dest):
    access = user.access
    if dest.insights and not access.has("summary.generate"):
        raise HTTPException(403, "Cannot generate summaries")
    if not access.has("meetings.create") or not user.is_active or user.must_change_password:
        raise HTTPException(403, "Cannot create meetings")
    if dest.department_id is not None and dest.department_id not in access.my_departments():
        raise HTTPException(403, "Department unavailable")
    if dest.project_id is not None:
        project = db.get(ProjectModel, dest.project_id)
        if (not project or project.workspace_id != access.workspace_id
                or not can_see_project(user, project_teams(db, project.id))):
            raise HTTPException(403, "Project unavailable")


def ingest(db, user, conn, access, item, dest, context=""):
    validate(db, user, dest)
    key = fingerprint(conn, item["id"])
    prior = db.get(ImportedFile, key)
    if prior:
        meeting = db.get(MeetingModel, prior.meeting_id)
        if not meeting or not can_see(user, meeting):
            raise HTTPException(409, "Recording previously imported")
        return prior.meeting_id
    if item["size"] > settings.IMPORT_MAX_BYTES:
        raise HTTPException(413, "Recording exceeds import limit")
    mid = secrets.token_hex(12)
    ext = ".m4a" if item["name"].lower().endswith(".m4a") else ".mp4"
    ws = conn.workspace_id
    with TemporaryFile() as stream:
        api.download(conn.provider, access, item, stream)
        db.expire_all()
        user.access = load_access(db, user, ws)
        if user.access.workspace_id != ws:
            raise HTTPException(403, "Workspace unavailable")
        validate(db, user, dest)
        media = media_store.save(stream, ws, mid, ext)
    meeting = MeetingModel(id=mid, workspace_id=ws, owner_id=user.id, project_id=dest.project_id,
                           department_id=dest.department_id or user.access.department_id, diarize=dest.diarize,
                           title=Path(item["name"]).stem[:250], filename="recording" + ext,
                           context=context.strip(), status="uploaded", **media)
    db.add_all([meeting, ImportedFile(fingerprint=key, meeting_id=mid),
                JobModel(meeting_id=mid, kind="transcribe", status="queued")])
    try:
        db.commit()
    except Exception:
        db.rollback()
        if media["media_path"].startswith("s3://"):
            media_store.remove(meeting)
        else:
            Path(media["media_path"]).unlink(missing_ok=True)
        raise
    return mid


@router.post("/{provider}/import", responses=docs(ImportedDoc))
def import_file(provider: str, body: Selection, db=Depends(get_db), user=Depends(get_current_user)):
    with guard(user, provider):
        conn = connection(db, user, provider)
        validate(db, user, body)
        access = api.token(db, conn)
        for item in api.recordings(provider, access):
            if item["id"] == body.file_id:
                return {"id": ingest(db, user, conn, access, item, body, body.context)}
        raise HTTPException(404, "Recording unavailable")


@router.put("/{provider}/automatic", responses=docs(AutomaticDoc))
def automatic(provider: str, body: Destination | None = None, db=Depends(get_db), user=Depends(get_current_user)):
    with guard(user, provider):
        conn = connection(db, user, provider)
        if provider.endswith("-calendar"):
            raise HTTPException(400)
        if body:
            validate(db, user, body)
        else:
            db.query(ImportRequest).filter_by(connection_id=conn.id, automatic=1).filter(
                ImportRequest.meeting_id.is_(None)).delete(synchronize_session=False)
        conn.destination = body.model_dump_json() if body else None
        conn.auto_since = int(time.time()) if body else None
        conn.last_check = conn.error = None
        db.commit()
        return {"automatic": bool(body)}


def poll_one(db, conn, *, enqueue=False):
    user = db.get(UserModel, conn.user_id)
    if not user:
        return
    user.access = load_access(db, user, conn.workspace_id)
    if user.access.workspace_id != conn.workspace_id:
        return
    with guard(user, conn.provider):
        db.refresh(conn)
        if not conn.auto_since:
            return
        dest = Destination(**json.loads(conn.destination))
        validate(db, user, dest)
        access = api.token(db, conn)
        failed = False
        for item in api.recordings(conn.provider, access):
            if datetime.fromisoformat(item["date"].replace("Z", "+00:00")).timestamp() < conn.auto_since:
                continue
            if db.get(ImportedFile, fingerprint(conn, item["id"])):
                continue
            if enqueue:
                queue_file(db, conn, Selection(**dest.model_dump(), file_id=item["id"]), True)
                continue
            try:
                ingest(db, user, conn, access, item, dest)
            except (httpx.HTTPError, HTTPException):
                failed = True
        conn.last_check = int(time.time())
        conn.error = "Some recordings could not be imported." if failed else None
        db.commit()


def run_sync(stop):
    from app.utils.logger import logger
    while not stop.wait(60):
        if not settings.INTEGRATION_KEY:
            continue
        try:
            with SessionLocal() as db:
                db.query(Connection).filter(Connection.synced_at < time.time()-86400).update(
                    dict(calendar_snapshot=None, synced_at=None))
                db.query(api.OAuthAttempt).filter(api.OAuthAttempt.expires < time.time()).delete()
                db.query(ImportRequest).filter(~ImportRequest.connection_id.in_(
                    db.query(Connection.id))).delete(synchronize_session=False)
                db.commit()
                ids = [r.id for r in db.query(Connection.id).filter(Connection.auto_since.isnot(None)).all()]
            for cid in ids:
                if stop.is_set():
                    return
                with SessionLocal() as db:
                    conn = db.get(Connection, cid)
                    if not conn or not conn.auto_since or (conn.last_check or 0) > time.time()-900:
                        continue
                    try:
                        poll_one(db, conn, enqueue=True)
                    except Exception:
                        db.rollback()
                        db.query(Connection).filter_by(id=cid).update(dict(
                            last_check=int(time.time()), error="Sync failed. Check permissions or reconnect."))
                        db.commit()
        except Exception:
            logger.warning("Platform sync unavailable. Retrying next cycle.")

def queue_file(db, conn, selection, automatic=False):
    key = fingerprint(conn, selection.file_id)
    existing = db.query(ImportRequest).filter_by(fingerprint=key).first()
    if existing:
        return existing
    if db.get(ImportedFile, key):
        raise HTTPException(409, "Already imported")
    now = int(time.time())
    job = ImportRequest(id=secrets.token_hex(16), connection_id=conn.id, fingerprint=key,
                        payload=api.seal(selection.model_dump()), created=now, due=now,
                        automatic=int(automatic))
    db.add(job)
    db.commit()
    return job


@router.post("/{provider}/queue", responses=docs(QueuedDoc, 202), status_code=202)
def enqueue_import(provider: str, body: Selection, db=Depends(get_db), user=Depends(get_current_user)):
    if provider.endswith("-calendar") or not 0 < len(body.file_id) <= 512 or len(body.context) > 4000:
        raise HTTPException(422, "Invalid recording selection")
    with guard(user, provider):
        conn = connection(db, user, provider)
        validate(db, user, body)
        job = queue_file(db, conn, body)
        return {"id": job.id, "state": job.state}


def personal_jobs(db, user):
    return db.query(ImportRequest, Connection.provider).join(
        Connection, Connection.id == ImportRequest.connection_id
    ).filter(Connection.workspace_id == user.access.workspace_id, Connection.user_id == user.id)


@router.get("/imports/history", responses=docs(list[ImportJobDoc]))
def history(db=Depends(get_db), user=Depends(get_current_user)):
    rows = personal_jobs(db, user).order_by(ImportRequest.created.desc()).limit(100).all()
    result = []
    for job, provider in rows:
        meeting = db.get(MeetingModel, job.meeting_id) if job.meeting_id else None
        if job.meeting_id and (not meeting or not can_see(user, meeting)):
            continue
        result.append(dict(id=job.id, provider=provider, state=job.state, error=job.error,
                           attempts=job.attempts, created=job.created, automatic=bool(job.automatic),
                           meeting_id=job.meeting_id, title=meeting.title if meeting else None,
                           transcription=meeting.status if meeting else None))
    return result


@router.post("/imports/{job_id}/retry", responses=docs(RetryDoc))
def retry_import(job_id: str, db=Depends(get_db), user=Depends(get_current_user)):
    row = personal_jobs(db, user).filter(ImportRequest.id == job_id).first()
    if not row:
        raise HTTPException(404)
    job, provider = row
    with guard(user, provider):
        db.refresh(job)
        if job.state != "failed":
            raise HTTPException(409, "This request is not waiting for retry")
        validate(db, user, Selection(**api.open_secret(job.payload)))
        job.state, job.attempts, job.error, job.due = "queued", 0, None, int(time.time())
        db.commit()
        return {"state": job.state}


def process_request(db, job):
    conn = db.get(Connection, job.connection_id)
    if not conn:
        db.delete(job)
        db.commit()
        return
    user = db.get(UserModel, conn.user_id)
    if not user or not user.is_active:
        raise HTTPException(403, "Account unavailable")
    user.access = load_access(db, user, conn.workspace_id)
    if user.access.workspace_id != conn.workspace_id:
        raise HTTPException(403, "Workspace unavailable")
    with guard(user, conn.provider):
        db.refresh(conn)
        if job.automatic and not conn.auto_since and not job.meeting_id:
            db.delete(job)
            db.commit()
            return
        selection = Selection(**api.open_secret(job.payload))
        validate(db, user, selection)
        previous = db.get(ImportedFile, job.fingerprint)
        if previous:
            job.meeting_id = previous.meeting_id
        if not job.meeting_id:
            job.state = "downloading"
            db.commit()
            access = api.token(db, conn)
            item = next((f for f in api.recordings(conn.provider, access)
                         if f["id"] == selection.file_id), None)
            if not item:
                raise HTTPException(404, "Recording unavailable")
            job.meeting_id = ingest(db, user, conn, access, item, selection, selection.context)
            job.attempts = 0
            db.commit()
        meeting = db.get(MeetingModel, job.meeting_id)
        if not meeting or not can_see(user, meeting):
            raise HTTPException(403, "Meeting unavailable")
        if selection.insights and meeting.status in ("uploaded", "transcribing"):
            job.state, job.due = "transcribing", int(time.time()) + 10
            db.commit()
            return
        if selection.insights:
            if meeting.status != "transcribed":
                raise HTTPException(422, "Retry transcription first")
            if not can(user, "summary.generate", meeting):
                raise HTTPException(403, "Summary access denied")
            from app.controllers.meeting_controller import MeetingController
            controller = MeetingController()
            job.state = "analyzing"
            db.commit()
            if not meeting.summary:
                controller.summarize(db, meeting)
            if not meeting.analysis:
                controller.analyze(db, meeting)
        job.state, job.error = "imported", None
        job.payload = ""
        db.commit()


def process_next():
    with SessionLocal() as db:
        job = db.query(ImportRequest).filter(
            ImportRequest.state.notin_(["failed", "imported"]), ImportRequest.due <= time.time()
        ).order_by(ImportRequest.due, ImportRequest.created).first()
        if not job:
            return False
        jid = job.id
        try:
            process_request(db, job)
        except Exception as exc:
            db.rollback()
            job = db.get(ImportRequest, jid)
            if not job:
                return True
            code = exc.status_code if isinstance(exc, HTTPException) else 503
            if code == 409 and str(exc.detail).startswith("Sync in progress"):
                job.due = int(time.time()) + 5
                db.commit()
                return True
            job.attempts += 1
            job.state = "retrying" if code >= 500 and job.attempts < 3 else "failed"
            job.due = int(time.time()) + 30 * 2 ** (job.attempts - 1)
            job.error = str(exc.detail) if isinstance(exc, HTTPException) and code < 500 else (
                "Analysis failed" if job.meeting_id else "Download or storage unavailable")
            db.commit()
        return True


def run_imports(stop):
    from app.utils.logger import logger
    delay = 1
    while not stop.wait(delay):
        try:
            delay = 0.1 if settings.INTEGRATION_KEY and process_next() else 3
        except Exception:
            logger.warning("Import worker unavailable. Retrying.")
            delay = 10
