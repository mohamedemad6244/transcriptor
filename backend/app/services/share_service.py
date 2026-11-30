"""Public read-only links to a meeting's summary."""

import secrets
from datetime import datetime, timedelta

from app.models.project_model import ShareLinkModel


def create(db, meeting_id: str, created_by: str, days: int | None, include_transcript: bool) -> ShareLinkModel:
    link = ShareLinkModel(
        token=secrets.token_urlsafe(24),       # about 190 bits, not guessable
        meeting_id=meeting_id,
        created_by=created_by,
        created_at=datetime.utcnow(),
        expires_at=datetime.utcnow() + timedelta(days=days) if days else None,
        include_transcript=include_transcript,
    )
    db.add(link)
    db.commit()
    db.refresh(link)
    return link


def list_for(db, meeting_id: str) -> list[ShareLinkModel]:
    return (db.query(ShareLinkModel)
            .filter(ShareLinkModel.meeting_id == meeting_id, ShareLinkModel.revoked.is_(False))
            .order_by(ShareLinkModel.created_at.desc()).all())


def revoke(db, token: str) -> bool:
    link = db.get(ShareLinkModel, token)
    if not link:
        return False
    link.revoked = True
    db.commit()
    return True


def resolve(db, token: str) -> ShareLinkModel | None:
    """The link if it exists, is not revoked and has not expired."""
    link = db.get(ShareLinkModel, token)
    if not link or link.revoked:
        return None
    if link.expires_at and link.expires_at < datetime.utcnow():
        return None
    return link


def public_view(meeting, link: ShareLinkModel) -> dict:
    """Only these fields leave the server. No notes, chat, assignments, media or ids."""
    summary = meeting.summary or {}
    view = {
        "title": meeting.title,
        "date": meeting.created_at.isoformat() if meeting.created_at else None,
        "duration": meeting.duration,
        "summary": {
            "summary": summary.get("summary", ""),
            "decisions": summary.get("decisions") or [],
            "action_items": [
                {"task": a.get("task", ""), "owner": a.get("owner"), "due": a.get("due")}
                for a in summary.get("action_items") or []
            ],
            "risks": summary.get("risks") or [],
            "open_questions": summary.get("open_questions") or [],
            "next_steps": summary.get("next_steps") or [],
        } if summary else None,
        "transcript": None,
        "expires_at": link.expires_at.isoformat() if link.expires_at else None,
    }
    if link.include_transcript:
        view["transcript"] = [
            {"start": s.get("start", 0), "text": s.get("text", ""), "speaker": s.get("speaker")}
            for s in meeting.segments or []
        ]
    return view
