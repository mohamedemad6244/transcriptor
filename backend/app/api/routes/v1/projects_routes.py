from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel

from app.core.deps import get_current_user, get_db, require_perm, require_roles
from app.database.db import engine
from app.models.meeting_model import MeetingModel
from app.models.project_model import ProjectModel
from app.services import search_service, share_service
from app.services.dashboard_service import list_item

router = APIRouter(tags=["Projects, search, sharing"])

COLORS = {"indigo", "emerald", "amber", "rose", "sky", "violet"}


class ProjectBody(BaseModel):
    name: str
    client: str = ""
    color: str = "indigo"
    odoo_project_id: int | None = None
    odoo_project_name: str = ""


class ShareBody(BaseModel):
    days: int | None = 30
    include_transcript: bool = False


def _project_dict(project, meetings: list) -> dict:
    mine = [m for m in meetings if m.project_id == project.id]
    return {
        "id": project.id, "name": project.name, "client": project.client or "", "color": project.color or "indigo",
        "odoo_project_id": project.odoo_project_id, "odoo_project_name": project.odoo_project_name or "",
        "meetings": len(mine),
        "minutes": round(sum((m.duration or 0) for m in mine) / 60, 1),
        "open_action_items": sum(list_item(m)["open_action_items"] for m in mine),
    }


def _project_in_workspace(db, project_id: int, user):
    """The project, or 404 when it does not exist or belongs to another workspace."""
    from app.services.visibility import workspace_of
    project = db.get(ProjectModel, project_id)
    ws = workspace_of(user)
    if not project or (ws is not None and project.workspace_id not in (None, ws)):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    return project


def _clean(body: ProjectBody) -> dict:
    name = body.name.strip()
    if not name:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="The name cannot be empty")
    return {"name": name[:120], "client": body.client.strip()[:120],
            "color": body.color if body.color in COLORS else "indigo",
            "odoo_project_id": body.odoo_project_id or None,
            "odoo_project_name": (body.odoo_project_name or "").strip()[:200] if body.odoo_project_id else ""}


# ---------- projects ----------

@router.get("/projects")
def list_projects(db=Depends(get_db), _user=Depends(get_current_user)):
    from app.services.visibility import visible
    from app.services.visibility import workspace_of
    meetings = visible(_user, db.query(MeetingModel).all())
    ws = workspace_of(_user)
    query = db.query(ProjectModel)
    if ws is not None:
        query = query.filter(ProjectModel.workspace_id == ws)
    projects = query.order_by(ProjectModel.name).all()
    return [_project_dict(p, meetings) for p in projects]


@router.post("/projects")
def create_project(body: ProjectBody, db=Depends(get_db), _user=Depends(require_perm("projects.manage"))):
    from app.services.visibility import workspace_of
    access = getattr(_user, "access", None)
    project = ProjectModel(created_at=datetime.utcnow(), workspace_id=workspace_of(_user),
                           department_id=access.department_id if access else None, **_clean(body))
    db.add(project)
    db.commit()
    db.refresh(project)
    return _project_dict(project, [])


@router.put("/projects/{project_id}")
def update_project(project_id: int, body: ProjectBody, db=Depends(get_db),
                   _user=Depends(require_perm("projects.manage"))):
    project = _project_in_workspace(db, project_id, _user)
    for key, value in _clean(body).items():
        setattr(project, key, value)
    db.commit()
    return _project_dict(project, db.query(MeetingModel).filter(MeetingModel.project_id == project_id).all())


@router.delete("/projects/{project_id}")
def delete_project(project_id: int, db=Depends(get_db), _user=Depends(require_perm("projects.manage"))):
    """Deletes the project only; its meetings stay, without a project."""
    project = _project_in_workspace(db, project_id, _user)
    db.query(MeetingModel).filter(MeetingModel.project_id == project_id).update({"project_id": None})
    db.delete(project)
    db.commit()
    return {"deleted": True}


# ---------- search ----------

@router.get("/search")
def search(q: str, project_id: int | None = None, db=Depends(get_db), _user=Depends(get_current_user)):
    from app.services.visibility import can_see
    hits = search_service.search(db, engine, q, project_id, limit=200)
    allowed = {h["meeting_id"] for h in hits if can_see(_user, db.get(MeetingModel, h["meeting_id"]))}
    return {"query": q, "results": [h for h in hits if h["meeting_id"] in allowed][:50]}


# ---------- sharing ----------

def _meeting_for_sharing(db, meeting_id: str, user):
    """The meeting, if this person may see it and manage its share links."""
    from app.services.visibility import can, can_see
    found = db.get(MeetingModel, meeting_id)
    if not found or not can_see(user, found):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Meeting not found")
    if not can(user, "share.manage", found):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have permission for this.")
    return found


def _link_dict(link) -> dict:
    return {"token": link.token, "created_by": link.created_by,
            "created_at": link.created_at.isoformat() if link.created_at else None,
            "expires_at": link.expires_at.isoformat() if link.expires_at else None,
            "include_transcript": bool(link.include_transcript)}


@router.post("/meetings/{meeting_id}/shares")
def create_share(meeting_id: str, body: ShareBody, db=Depends(get_db),
                 user=Depends(get_current_user)):
    _meeting_for_sharing(db, meeting_id, user)
    days = body.days if body.days and body.days > 0 else None
    link = share_service.create(db, meeting_id, user.display_name or user.username,
                                min(days, 365) if days else None, body.include_transcript)
    return _link_dict(link)


@router.get("/meetings/{meeting_id}/shares")
def list_shares(meeting_id: str, db=Depends(get_db), _user=Depends(get_current_user)):
    _meeting_for_sharing(db, meeting_id, _user)
    return [_link_dict(link) for link in share_service.list_for(db, meeting_id)]


@router.delete("/shares/{share_token}")
def revoke_share(share_token: str, db=Depends(get_db), _user=Depends(get_current_user)):
    from app.models.project_model import ShareLinkModel
    link = db.query(ShareLinkModel).filter_by(token=share_token).first()
    if link is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Link not found")
    _meeting_for_sharing(db, link.meeting_id, _user)
    if not share_service.revoke(db, share_token):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Link not found")
    return {"revoked": True}


@router.get("/public/shares/{share_token}")
def public_share(share_token: str, db=Depends(get_db)):
    """No login. Every failure answers the same way, so tokens cannot be probed."""
    link = share_service.resolve(db, share_token)
    meeting = db.get(MeetingModel, link.meeting_id) if link else None
    if not link or not meeting:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="This link is not valid")
    return share_service.public_view(meeting, link)
