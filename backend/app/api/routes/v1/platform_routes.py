"""Personal calendars: each person connects their own Google or Microsoft calendar, sees their
meetings and joins them from here. Recordings are not read from any meeting platform."""
import threading
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
import time

import httpx
from cryptography.fernet import InvalidToken
from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel
from sqlalchemy.exc import IntegrityError

from app.core.deps import get_current_user, get_db
from app.models.integration_model import Connection
from app.services import platforms as api
from app.schemas.response_docs import AgendaDoc, ConnectDoc, ConnectedDoc, PlatformsDoc, docs


def private(response: Response):
    response.headers["Cache-Control"] = "private, no-store"


router = APIRouter(prefix="/platforms", tags=["Personal calendars"], dependencies=[Depends(private)])
locks = [threading.Lock() for _ in range(128)]


class Grant(BaseModel):
    code: str
    state: str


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
            raise HTTPException(409, "Calendar access denied. Check permissions and reconnect.") from None
        if status == 404:
            raise HTTPException(404, "Calendar unavailable.") from None
        raise HTTPException(502, "Could not read the calendar. Try again.") from None
    finally:
        lock.release()


def connection(db, user, provider):
    row = owned(db, user, provider).first()
    if not row or not api.enabled(provider):
        raise HTTPException(409, "Connect this calendar first.")
    return row


@router.get("", responses=docs(PlatformsDoc))
def status(db=Depends(get_db), user=Depends(get_current_user)):
    """My calendars: whether the server has the app set up, and whether I connected mine."""
    result = {}
    for provider in api.PROVIDERS:
        row = owned(db, user, provider).first()
        result[provider] = dict(configured=api.enabled(provider), connected=bool(row), error=row.error if row else None)
    return {"providers": result}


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
        owned(db, user, provider).delete()
        db.query(api.OAuthAttempt).filter_by(owner=api.owner(user, provider)).delete()
        db.commit()
    return {"connected": False}


@router.get("/{provider}/agenda", responses=docs(AgendaDoc))
def agenda(provider: str, start: datetime, end: datetime, refresh: bool = False,
           db=Depends(get_db), user=Depends(get_current_user)):
    """My meetings between start and end (up to a month), each with its join links."""
    api.config(provider)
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
        conn.error = None
        db.commit()
        return dict(items=rows, synced_at=now, stale=False)
