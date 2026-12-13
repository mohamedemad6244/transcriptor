"""Send the recording bot to an online meeting, watch it, stop it."""
import secrets
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.core.deps import get_db, require_perm
from app.models.bot_model import BotSessionModel
from app.models.project_model import ProjectModel
from app.services import meeting_bot

router = APIRouter(prefix="/bots", tags=["Recording bot"])


class BotRequest(BaseModel):
    link: str = Field(max_length=2000)
    title: str = Field(default="", max_length=250)
    project_id: int | None = None
    department_id: int | None = None
    diarize: bool = False


def _view(s: BotSessionModel) -> dict:
    return {"id": s.id, "platform": s.platform, "link": s.link, "title": s.title, "state": s.state,
            "error": s.error, "meeting_id": s.meeting_id, "created_at": s.created_at,
            "started_at": s.started_at, "ended_at": s.ended_at}


def _mine(db, user):
    return db.query(BotSessionModel).filter_by(workspace_id=user.access.workspace_id, user_id=user.id)


@router.post("")
def send_bot(body: BotRequest, db=Depends(get_db), user=Depends(require_perm("bot.use"))):
    access = user.access
    if not access.has("meetings.create"):
        raise HTTPException(403, "You cannot add meetings.")
    platform, link = meeting_bot.parse_link(body.link)
    if body.department_id is not None and body.department_id not in access.my_departments():
        raise HTTPException(403, "Department unavailable")
    if body.project_id is not None:
        from app.api.routes.v1.projects_routes import can_see_project, project_teams
        project = db.get(ProjectModel, body.project_id)
        if not project or project.workspace_id != access.workspace_id or not can_see_project(user, project_teams(db, project.id)):
            raise HTTPException(403, "Project unavailable")
    if _mine(db, user).filter(BotSessionModel.link == link, BotSessionModel.state.in_(meeting_bot.ACTIVE)).first():
        raise HTTPException(409, "A bot is already in this meeting.")
    session = BotSessionModel(id=secrets.token_hex(12), workspace_id=access.workspace_id, user_id=user.id,
                              platform=platform, link=link, title=body.title.strip(), project_id=body.project_id,
                              department_id=body.department_id or access.department_id, diarize=body.diarize,
                              state="queued", created_at=datetime.utcnow())
    db.add(session)
    db.commit()
    try:
        meeting_bot.start(session)
    except HTTPException:
        db.delete(session)
        db.commit()
        raise
    return _view(session)


@router.get("")
def list_bots(db=Depends(get_db), user=Depends(require_perm("bot.use"))):
    rows = _mine(db, user).order_by(BotSessionModel.created_at.desc()).limit(30).all()
    return [_view(s) for s in rows]


@router.post("/{session_id}/stop")
def stop_bot(session_id: str, db=Depends(get_db), user=Depends(require_perm("bot.use"))):
    session = _mine(db, user).filter_by(id=session_id).first()
    if not session:
        raise HTTPException(404, "Bot not found")
    if session.state not in meeting_bot.ACTIVE:
        raise HTTPException(409, "This bot already finished.")
    if not meeting_bot.stop(session_id):
        session.state, session.error = "stopped", "Stopped."
        db.commit()
    return {"stopping": True}
