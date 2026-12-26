"""The interest form of the landing page and /contact: a demo, a plan or a question.

POST is public. Reading, changing and deleting the requests is for the owner of the product
(an Admin of the main workspace), not for workspace admins.
"""

import threading
import time
from collections import deque
from datetime import datetime
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.deps import get_db, require_instance_admin
from app.models.interest_model import InterestModel

router = APIRouter(tags=["Interest form"])

EMAIL = r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$"


class InterestBody(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    kind: Literal["demo", "plan", "question"]
    plan: Literal["start", "team", "company", ""] = ""
    name: str = Field(min_length=1, max_length=120)
    email: str = Field(max_length=200, pattern=EMAIL)
    company: str = Field(default="", max_length=160)
    phone: str = Field(default="", max_length=40)
    size: str = Field(default="", max_length=40)
    message: str = Field(default="", max_length=4000)
    consent: bool = False
    lang: str = Field(default="", max_length=10)
    source: str = Field(default="", max_length=200)
    website: str = Field(default="", max_length=500, description="Must stay empty. Filled in only by robots.")


class InterestDoc(BaseModel):
    id: int
    created_at: datetime
    updated_at: Optional[datetime]
    status: Literal["new", "contacted", "closed"]
    kind: str
    plan: str
    name: str
    email: str
    company: str
    phone: str
    size: str
    message: str
    consent: bool
    lang: str
    source: str
    note: str
    model_config = ConfigDict(from_attributes=True)


class InterestList(BaseModel):
    count: int
    data: list[InterestDoc]


class InterestUpdate(BaseModel):
    status: Optional[Literal["new", "contacted", "closed"]] = None
    note: Optional[str] = Field(default=None, max_length=4000)


class Received(BaseModel):
    ok: bool


# ---------- a small limit per address, kept in memory ----------

LIMIT, WINDOW = 5, 600          # five requests per address in ten minutes
_seen: dict[str, deque] = {}
_lock = threading.Lock()


def _too_many(address: str) -> bool:
    now = time.monotonic()
    with _lock:
        hits = _seen.setdefault(address, deque())
        while hits and now - hits[0] > WINDOW:
            hits.popleft()
        if len(hits) >= LIMIT:
            return True
        hits.append(now)
        if len(_seen) > 10000:          # forget quiet addresses so memory stays small
            for key in [k for k, v in _seen.items() if not v or now - v[-1] > WINDOW]:
                _seen.pop(key, None)
        return False


@router.post("/public/interest", status_code=201, response_model=Received,
             responses={422: {"description": "A field is missing, too long, or consent is not true"},
                        429: {"description": "Too many requests from this address. Try again later."}})
def receive_interest(body: InterestBody, request: Request, db=Depends(get_db)):
    """No sign in. Saves the request with status "new". Personal data is never logged."""
    if _too_many(request.client.host if request.client else "unknown"):
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="Too many requests. Try again later.")
    if body.website:                     # a robot filled the hidden field: look fine, keep nothing
        return {"ok": True}
    if not body.consent:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Consent is required.")
    if body.kind == "plan" and not body.plan:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Choose a plan.")
    db.add(InterestModel(**body.model_dump(exclude={"website"})))
    db.commit()
    return {"ok": True}


def _find(db, request_id: int) -> InterestModel:
    row = db.get(InterestModel, request_id)
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Request not found")
    return row


@router.get("/admin/interest", response_model=InterestList)
def list_interest(status_: Optional[Literal["new", "contacted", "closed"]] = None, limit: int = 100, offset: int = 0,
                  db=Depends(get_db), _owner=Depends(require_instance_admin)):
    """Newest first. `status_` is sent as ?status_=new."""
    q = db.query(InterestModel)
    if status_:
        q = q.filter(InterestModel.status == status_)
    total = q.count()
    rows = q.order_by(InterestModel.id.desc()).offset(max(offset, 0)).limit(min(max(limit, 1), 500)).all()
    return {"count": total, "data": rows}


@router.patch("/admin/interest/{request_id}", response_model=InterestDoc)
def update_interest(request_id: int, body: InterestUpdate, db=Depends(get_db), _owner=Depends(require_instance_admin)):
    row = _find(db, request_id)
    if body.status is not None:
        row.status = body.status
    if body.note is not None:
        row.note = body.note
    db.commit()
    return row


@router.delete("/admin/interest/{request_id}", status_code=204)
def delete_interest(request_id: int, db=Depends(get_db), _owner=Depends(require_instance_admin)):
    """When the person asks to be forgotten."""
    db.delete(_find(db, request_id))
    db.commit()
    return Response(status_code=204)
