from fastapi import APIRouter, Depends, HTTPException, status

from app.controllers.meeting_controller import MeetingController
from app.controllers.odoo_controller import OdooController
from app.core.deps import get_current_user, get_db, require_roles
from app.schemas.odoo_schema import (AssignRequestSchema,
                                     DashboardTasksResponseSchema,
                                     OdooSettingsResponseSchema,
                                     OdooSettingsUpdateSchema,
                                     OdooTestResponseSchema)
from app.schemas.meeting_schema import MeetingResponseSchema

router = APIRouter(tags=["Odoo"])

odoo = OdooController()
meetings = MeetingController()


def odoo_error(error: Exception):
    return HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(error))


@router.get("/odoo/settings", response_model=OdooSettingsResponseSchema)
def get_settings(db=Depends(get_db), _admin=Depends(require_roles("admin"))):
    return odoo.get_settings(db)


@router.put("/odoo/settings", response_model=OdooSettingsResponseSchema)
def update_settings(body: OdooSettingsUpdateSchema, db=Depends(get_db), _admin=Depends(require_roles("admin"))):
    return odoo.update_settings(db, body)


@router.post("/odoo/test", response_model=OdooTestResponseSchema)
def test_connection(db=Depends(get_db), _user=Depends(require_roles("admin", "manager"))):
    try:
        return odoo.test_connection(db)
    except Exception as error:
        raise odoo_error(error)


@router.get("/odoo/projects")
def list_projects(db=Depends(get_db), _user=Depends(require_roles("admin", "manager"))):
    try:
        return {"count": 0, "data": odoo.list_projects(db)}
    except Exception as error:
        raise odoo_error(error)


@router.get("/odoo/users")
def list_users(db=Depends(get_db), _user=Depends(require_roles("admin", "manager"))):
    try:
        return {"count": 0, "data": odoo.list_users(db)}
    except Exception as error:
        raise odoo_error(error)


@router.post("/odoo/assign/{meeting_id}", response_model=MeetingResponseSchema)
def assign_tasks(meeting_id: str, body: AssignRequestSchema, db=Depends(get_db),
                 actor=Depends(require_roles("admin", "manager"))):
    meeting = meetings.get_meeting_by_id(db, meeting_id) if meeting_id.isalnum() else None
    if not meeting:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Meeting not found")
    if not body.items:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="مفيش مهام متعلم عليها")
    try:
        return odoo.assign(db, meeting, body, actor)
    except Exception as error:
        raise odoo_error(error)


@router.delete("/odoo/assign/{meeting_id}", response_model=MeetingResponseSchema)
def unassign_task(meeting_id: str, task: str, db=Depends(get_db),
                  _user=Depends(require_roles("admin", "manager"))):
    meeting = meetings.get_meeting_by_id(db, meeting_id) if meeting_id.isalnum() else None
    if not meeting:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Meeting not found")
    return odoo.unassign(db, meeting, task)


@router.get("/dashboard/tasks", response_model=DashboardTasksResponseSchema)
def dashboard_tasks(db=Depends(get_db), _user=Depends(get_current_user)):
    return odoo.dashboard_tasks(db, user=_user)
