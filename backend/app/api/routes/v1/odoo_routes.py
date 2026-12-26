from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel

from app.controllers.meeting_controller import MeetingController
from app.controllers.odoo_controller import OdooController
from app.core.deps import (get_current_user, get_db, require_instance_admin, require_odoo_on, require_perm,
                           require_roles)
from app.schemas.odoo_schema import (AssignRequestSchema, OdooProjectListSchema, OdooUserListSchema,
                                     SendResultSchema, TaskDraftListSchema,
                                     DashboardTasksResponseSchema,
                                     OdooSettingsResponseSchema,
                                     OdooSettingsUpdateSchema,
                                     OdooTestResponseSchema)
from app.schemas.meeting_schema import MeetingResponseSchema
from app.schemas.response_docs import ChatSentDoc, EmailDoc, EmailSentDoc, ProjectProgressMapDoc, SenderDoc, TaskSyncDoc, docs

router = APIRouter(tags=["Odoo"])

odoo = OdooController()
meetings = MeetingController()


def odoo_error(error: Exception):
    return HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(error))


@router.get("/odoo/settings", response_model=OdooSettingsResponseSchema)
def get_settings(db=Depends(get_db), _admin=Depends(require_perm("workspace.odoo"))):
    return odoo.get_settings(db)


@router.put("/odoo/settings", response_model=OdooSettingsResponseSchema)
def update_settings(body: OdooSettingsUpdateSchema, db=Depends(get_db), _admin=Depends(require_instance_admin)):
    return odoo.update_settings(db, body)


@router.post("/odoo/test", response_model=OdooTestResponseSchema)
def test_connection(db=Depends(get_db), _user=Depends(require_perm("workspace.odoo"))):
    try:
        return odoo.test_connection(db)
    except Exception as error:
        raise odoo_error(error)


@router.get("/odoo/projects", response_model=OdooProjectListSchema, dependencies=[Depends(require_odoo_on)])
def list_projects(db=Depends(get_db), _user=Depends(require_perm("odoo.send"))):
    try:
        return {"count": 0, "data": odoo.list_projects(db)}
    except Exception as error:
        raise odoo_error(error)


@router.get("/odoo/users", response_model=OdooUserListSchema, dependencies=[Depends(require_odoo_on)])
def list_users(db=Depends(get_db), _user=Depends(require_perm("odoo.send"))):
    try:
        return {"count": 0, "data": odoo.list_users(db)}
    except Exception as error:
        raise odoo_error(error)


class AssignResponseSchema(MeetingResponseSchema):
    """The meeting after sending, plus what happened to each task that was sent."""
    send_results: list[SendResultSchema] = []


def _meeting_to_send(db, meeting_id: str, user):
    from app.services.visibility import can_see
    meeting = meetings.get_meeting_by_id(db, meeting_id) if meeting_id.isalnum() else None
    if not meeting or not can_see(user, meeting):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Meeting not found")
    return meeting


@router.post("/odoo/assign/{meeting_id}", response_model=AssignResponseSchema, dependencies=[Depends(require_odoo_on)])
def assign_tasks(meeting_id: str, body: AssignRequestSchema, db=Depends(get_db),
                 actor=Depends(require_perm("odoo.send"))):
    """Create an Odoo task for each item. `send_results` has one row per item, in the order
    sent, with `ok` and, when it failed, `error`. Tasks that worked are kept even when others
    fail, so send only the failed ones again. Answers 502 only when every task failed."""
    meeting = _meeting_to_send(db, meeting_id, actor)
    if not body.items:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="مفيش مهام متعلم عليها")
    try:
        updated, results = odoo.assign(db, meeting, body, actor)
    except Exception as error:   # no connection to Odoo at all
        raise odoo_error(error)
    if not any(r["ok"] for r in results):
        raise odoo_error(RuntimeError(results[0]["error"]))
    answer = AssignResponseSchema.model_validate(updated, from_attributes=True)
    answer.send_results = [SendResultSchema(**r) for r in results]
    return answer


@router.delete("/odoo/assign/{meeting_id}", response_model=MeetingResponseSchema, dependencies=[Depends(require_odoo_on)])
def unassign_task(meeting_id: str, task: str = "", task_id: str = "", db=Depends(get_db),
                  _user=Depends(require_perm("odoo.send"))):
    """Forget that a task was sent. Give `task_id` (preferred) or, as before, the task's text."""
    meeting = _meeting_to_send(db, meeting_id, _user)
    if not task and not task_id:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Give task_id or task")
    return odoo.unassign(db, meeting, task, task_id)


@router.get("/dashboard/tasks", response_model=DashboardTasksResponseSchema)
def dashboard_tasks(db=Depends(get_db), _user=Depends(get_current_user)):
    return odoo.dashboard_tasks(db, user=_user)


class OdooEmailRequest(BaseModel):
    to: str = ""                       # email address; empty = the Odoo user's email
    odoo_user_id: int | None = None
    subject: str
    message: str


@router.post("/odoo/send-email", responses=docs(EmailSentDoc), dependencies=[Depends(require_odoo_on)])
def send_email(body: OdooEmailRequest, db=Depends(get_db), _admin=Depends(require_perm("odoo.message"))):
    """Send a message (e.g. sign-in details) by email through Odoo's mail server."""
    try:
        service = odoo._service(db, _admin)
        to = body.to.strip() or (service.user_email(body.odoo_user_id) if body.odoo_user_id else "")
        if "@" not in to:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No email address for this person in Odoo. Type one.")
        sender = service.sender_email(getattr(_admin, "odoo_user_id", None))
        result = service.send_email(to, body.subject[:200], body.message[:5000],
                                    from_email=sender, from_name=_admin.display_name or _admin.username)
    except HTTPException:
        raise
    except Exception as error:
        raise odoo_error(error)
    if result["state"] == "exception":
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=f"Odoo could not send the email: {result['error'] or 'check the outgoing mail server'}")
    return {**result, "to": to, "from": sender}


class OdooChatRequest(BaseModel):
    odoo_user_id: int
    message: str


@router.post("/odoo/send-chat", responses=docs(ChatSentDoc), dependencies=[Depends(require_odoo_on)])
def send_chat(body: OdooChatRequest, db=Depends(get_db), _admin=Depends(require_perm("odoo.message"))):
    """Send a message to an Odoo user as a direct Discuss chat message."""
    try:
        return odoo._service(db, _admin).send_chat(body.odoo_user_id, body.message[:5000])
    except Exception as error:
        raise odoo_error(error)


@router.get("/odoo/sender", responses=docs(SenderDoc), dependencies=[Depends(require_odoo_on)])
def odoo_sender(db=Depends(get_db), _admin=Depends(require_perm("odoo.message"))):
    """Which address invitation emails are sent from."""
    try:
        return {"email": odoo._service(db, _admin).sender_email(getattr(_admin, "odoo_user_id", None)),
                "name": _admin.display_name or _admin.username}
    except Exception as error:
        raise odoo_error(error)


@router.get("/odoo/users/{user_id}/email", responses=docs(EmailDoc), dependencies=[Depends(require_odoo_on)])
def odoo_user_email(user_id: int, db=Depends(get_db), _admin=Depends(require_perm("odoo.message"))):
    try:
        return {"email": odoo._service(db).user_email(user_id)}
    except Exception as error:
        raise odoo_error(error)


@router.post("/odoo/tasks/sync", responses=docs(TaskSyncDoc), dependencies=[Depends(require_odoo_on)])
def sync_tasks(db=Depends(get_db), _user=Depends(require_perm("odoo.sync"))):
    """Re-read every sent task from Odoo: deleted ones go back to open, the rest get their stage."""
    try:
        return odoo.sync_tasks(db, user=_user)
    except Exception as error:
        raise odoo_error(error)


class TaskDraftRequest(BaseModel):
    meeting_id: str
    task_ids: list[str] = []          # action item ids (preferred)
    tasks: list[str] = []             # or, as before, their texts
    app_url: str = ""
    use_ai: bool = True


@router.post("/odoo/task-drafts", response_model=TaskDraftListSchema, dependencies=[Depends(require_odoo_on)])
def task_drafts(body: TaskDraftRequest, db=Depends(get_db), user=Depends(require_perm("odoo.send"))):
    """Markdown descriptions (brief, requirements, acceptance criteria, source, quote) to review before sending."""
    from app.services import task_draft_service
    from app.services.visibility import can_see
    meeting = meetings.get_meeting_by_id(db, body.meeting_id) if body.meeting_id.isalnum() else None
    if not meeting or not can_see(user, meeting):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Meeting not found")
    return {"drafts": task_draft_service.drafts(meeting, body.tasks[:30], body.app_url, body.use_ai,
                                                task_ids=body.task_ids[:30])}


@router.get("/odoo/project-progress", responses=docs(ProjectProgressMapDoc), dependencies=[Depends(require_odoo_on)])
def project_progress(db=Depends(get_db), _user=Depends(require_perm("odoo.sync"))):
    """For each MeetScribe project linked to Odoo: the Odoo project's done/total, and how many of
    the tasks sent from its meetings are done."""
    from app.models.meeting_model import MeetingModel
    from app.models.project_model import ProjectModel
    projects = db.query(ProjectModel).filter(ProjectModel.odoo_project_id.isnot(None)).all()
    if not projects:
        return {}
    try:
        service = odoo._service(db)
        overall = service.project_progress([p.odoo_project_id for p in projects])
        sent: dict[int, list[int]] = {}
        for p in projects:
            ids = []
            for m in db.query(MeetingModel).filter(MeetingModel.project_id == p.id).all():
                ids += [a.get("odoo_task_id") for a in (m.assignments or []) if a.get("odoo_task_id")]
            sent[p.id] = ids
        closed = service.tasks_closed([i for ids in sent.values() for i in ids])
    except Exception as error:
        raise odoo_error(error)
    return {
        p.id: {
            **overall.get(p.odoo_project_id, {"total": 0, "done": 0}),
            "meeting_tasks": len(sent[p.id]),
            "meeting_tasks_done": sum(1 for i in sent[p.id] if closed.get(i)),
        }
        for p in projects
    }

