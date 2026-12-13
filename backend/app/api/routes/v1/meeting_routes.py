import mimetypes
import os

from fastapi import (APIRouter, BackgroundTasks, Depends, File, Form, Header,
                     HTTPException, UploadFile, status)
from fastapi.responses import FileResponse, PlainTextResponse

from app.controllers.meeting_controller import MeetingController
from app.core.deps import get_current_user, get_db
from app.repositories.meeting_repository import MeetingRepository
from app.schemas.meeting_schema import (AskRequestSchema, AskResponseSchema,
                                        MeetingDeleteResponseSchema,
                                        MeetingListResponseSchema,
                                        MeetingResponseSchema,
                                        MeetingUpdateSchema, NotesUpdateSchema, ActionItemUpdateSchema,
                                        SegmentUpdateSchema, SpeakersUpdateSchema)

router = APIRouter(prefix="/meetings", tags=["Meetings"])

controller = MeetingController()


def get_meeting_or_404(db, meeting_id: str, user=None, action: str | None = None):
    """The meeting, or 404 if it does not exist or this user may not see it
    (same answer in both cases, so ids cannot be probed). With `action`, the person's role
    must also allow that action on this meeting (403 otherwise)."""
    from app.services.visibility import can, can_see
    if not meeting_id.isalnum():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Meeting not found")
    meeting = controller.get_meeting_by_id(db, meeting_id)
    if not meeting or not can_see(user, meeting):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Meeting not found")
    if action and user is not None and not can(user, action, meeting):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have permission for this.")
    return meeting


def ai_error(error: Exception):
    return HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(error))


def require_transcript(meeting):
    if not meeting.segments:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="التفريغ لسه ما خلصش")


# =========================
# UPLOAD + READ
# =========================
# Plain `def` handlers: FastAPI runs them in a thread pool, so slow work never blocks other requests.

def _upload_department(access, requested: str):
    """The department a new meeting belongs to: the one picked, if the person is in it, else
    their main department."""
    if access is None:
        return None
    if requested.strip().isdigit() and int(requested) in access.my_departments():
        return int(requested)
    return access.department_id


@router.post("", response_model=MeetingResponseSchema)
def create_meeting(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    context: str = Form(""),
    project_id: str = Form(""),
    diarize: str = Form(""),
    department_id: str = Form(""),
    db=Depends(get_db),
    _user=Depends(get_current_user),
):
    if not controller.is_allowed(file.filename):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="صيغة غير مدعومة. المدعوم: flac, mp3, mp4, mpeg, mpga, m4a, ogg, wav, webm",
        )

    access = getattr(_user, "access", None)
    if access is not None and access.workspace_id is not None and not access.has("meetings.create"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have permission for this.")
    meeting = controller.create_meeting(
        db, file, context, owner_id=_user.id, workspace_id=access.workspace_id if access else None,
        diarize=diarize.strip().lower() in ("1", "true", "yes", "on"),
        department_id=_upload_department(access, department_id))
    if project_id.strip().isdigit():
        from app.models.project_model import ProjectModel
        project = db.get(ProjectModel, int(project_id))
        if project and (access is None or project.workspace_id in (None, access.workspace_id)):
            meeting = MeetingRepository.update_meeting(db, meeting.id, {"project_id": int(project_id)})
    from app.services.job_queue import get_queue
    get_queue().enqueue(meeting.id)
    return meeting


@router.get("", response_model=MeetingListResponseSchema)
def get_meetings(db=Depends(get_db), _user=Depends(get_current_user)):
    from app.services.dashboard_service import list_item
    from app.services.visibility import visible
    meetings = []
    for meeting in visible(_user, controller.get_meetings(db)):
        chat = meeting.chat or []
        question = next((msg["text"] for msg in reversed(chat) if msg.get("role") == "user" and msg.get("text")), "")
        meetings.append({**list_item(meeting), "chat_count": len(chat),
                         "chat_preview": " ".join(question.split())[:160]})
    return {"count": len(meetings), "data": meetings}


@router.get("/{meeting_id}", response_model=MeetingResponseSchema)
def get_meeting(meeting_id: str, db=Depends(get_db), _user=Depends(get_current_user)):
    return get_meeting_or_404(db, meeting_id, _user)


@router.delete("/{meeting_id}", response_model=MeetingDeleteResponseSchema)
def delete_meeting(meeting_id: str, db=Depends(get_db), _user=Depends(get_current_user)):
    from app.services.visibility import can
    meeting = get_meeting_or_404(db, meeting_id, _user)
    if not can(_user, "meetings.delete", meeting):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have permission to delete this meeting.")
    deleted = controller.delete_meeting(db, meeting_id)
    from app.database.db import engine
    from app.services import search_service
    search_service.remove_meeting(engine, meeting_id)
    return {"message": "Meeting deleted", "deleted": deleted}


@router.get("/{meeting_id}/media")
def get_media(meeting_id: str, db=Depends(get_db), _user=Depends(get_current_user),
              requested: str | None = Header(None, alias="Range")):
    meeting = get_meeting_or_404(db, meeting_id, _user)
    if meeting.media_path.startswith("s3://"):
        from app.services.media_store import playback
        return playback(meeting, requested)
    if not os.path.exists(meeting.media_path):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Media file not found")
    media_type = mimetypes.guess_type(meeting.media_path)[0] or "application/octet-stream"
    return FileResponse(meeting.media_path, media_type=media_type)


@router.patch("/{meeting_id}", response_model=MeetingResponseSchema)
def update_meeting(meeting_id: str, body: MeetingUpdateSchema, db=Depends(get_db), _user=Depends(get_current_user)):
    """Rename a meeting or change its topic."""
    get_meeting_or_404(db, meeting_id, _user, "meetings.edit")
    changes = {}
    if body.title is not None:
        title = body.title.strip()
        if not title:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="The title cannot be empty")
        changes["title"] = title[:200]
    if body.context is not None:
        changes["context"] = body.context.strip()[:500]
    if body.clear_project:
        changes["project_id"] = None
    elif body.project_id is not None:
        from app.models.project_model import ProjectModel
        if not db.get(ProjectModel, body.project_id):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
        changes["project_id"] = body.project_id
    if body.tags is not None:
        tags = [t.strip()[:40] for t in body.tags if t and t.strip()]
        changes["tags"] = list(dict.fromkeys(tags))[:20]
    return MeetingRepository.update_meeting(db, meeting_id, changes) if changes else get_meeting_or_404(db, meeting_id, _user)


@router.put("/{meeting_id}/speakers", response_model=MeetingResponseSchema)
def rename_speakers(meeting_id: str, body: SpeakersUpdateSchema, db=Depends(get_db), _user=Depends(get_current_user)):
    """Rename speakers everywhere: transcript, English transcript and action-item owners."""
    from app.services.diarize_service import rename_speakers as speaker_changes
    meeting = get_meeting_or_404(db, meeting_id, _user, "transcript.edit")
    changes = speaker_changes(meeting, body.renames)
    return MeetingRepository.update_meeting(db, meeting_id, changes) if changes else meeting


@router.patch("/{meeting_id}/segments/{index}", response_model=MeetingResponseSchema)
def update_segment(meeting_id: str, index: int, body: SegmentUpdateSchema, db=Depends(get_db),
                   _user=Depends(get_current_user)):
    """Correct one transcript line by hand. The model's version stays in "raw"."""
    from app.services.transcript_edit_service import edit_segment
    meeting = get_meeting_or_404(db, meeting_id, _user, "transcript.edit")
    try:
        segments, segments_en = edit_segment(meeting.segments or [], meeting.segments_en, index, body.text)
    except IndexError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No such line")
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(error))
    changes = {"segments": segments}
    if segments_en is not None:
        changes["segments_en"] = segments_en
    updated = MeetingRepository.update_meeting(db, meeting_id, changes)
    from app.database.db import engine
    from app.services import search_service
    search_service.index_meeting(engine, updated)
    return updated


# =========================
# NOTES + AI
# =========================

@router.put("/{meeting_id}/notes", response_model=MeetingResponseSchema)
def update_notes(meeting_id: str, body: NotesUpdateSchema, db=Depends(get_db), _user=Depends(get_current_user)):
    get_meeting_or_404(db, meeting_id, _user, "notes.use")
    return controller.update_notes(db, meeting_id, body.notes)


@router.patch("/{meeting_id}/action-items/{index}", response_model=MeetingResponseSchema)
def update_action_item(meeting_id: str, index: int, body: ActionItemUpdateSchema, db=Depends(get_db), _user=Depends(get_current_user)):
    """Set an action item's owner (an Odoo user or any name) and due date."""
    meeting = get_meeting_or_404(db, meeting_id, _user, "tasks.edit")
    try:
        updated = controller.update_action_item(db, meeting, index, body, user=_user)
    except Exception as error:  # Odoo rejected the change
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=f"Odoo: {error}")
    if updated is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Action item not found")
    return updated


@router.post("/{meeting_id}/summary", response_model=MeetingResponseSchema)
def create_summary(meeting_id: str, db=Depends(get_db), _user=Depends(get_current_user)):
    meeting = get_meeting_or_404(db, meeting_id, _user, "summary.generate")
    require_transcript(meeting)
    try:
        return controller.summarize(db, meeting)
    except Exception as error:
        raise ai_error(error)


@router.post("/{meeting_id}/analysis", response_model=MeetingResponseSchema)
def create_analysis(meeting_id: str, db=Depends(get_db), _user=Depends(get_current_user)):
    meeting = get_meeting_or_404(db, meeting_id, _user, "summary.generate")
    require_transcript(meeting)
    try:
        return controller.analyze(db, meeting)
    except Exception as error:
        raise ai_error(error)


@router.post("/{meeting_id}/ask", response_model=AskResponseSchema)
def ask_question(meeting_id: str, body: AskRequestSchema, db=Depends(get_db), _user=Depends(get_current_user)):
    meeting = get_meeting_or_404(db, meeting_id, _user)
    require_transcript(meeting)
    if not body.question.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="السؤال فاضي")
    try:
        answer, chat = controller.ask(db, meeting, body.question.strip())
    except Exception as error:
        raise ai_error(error)
    return {"answer": answer, "chat": chat}


@router.delete("/{meeting_id}/chat", response_model=MeetingResponseSchema)
def clear_chat(meeting_id: str, db=Depends(get_db), _user=Depends(get_current_user)):
    get_meeting_or_404(db, meeting_id, _user)
    return controller.clear_chat(db, meeting_id)


@router.post("/{meeting_id}/retry", response_model=MeetingResponseSchema)
def retry_meeting(meeting_id: str, background_tasks: BackgroundTasks,
                  db=Depends(get_db), _user=Depends(get_current_user)):
    meeting = get_meeting_or_404(db, meeting_id, _user, "transcript.edit")
    if meeting.status != "failed":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="المعالجة شغالة أصلاً أو خلصت")
    MeetingRepository.update_meeting(db, meeting_id, {
        "status": "uploaded", "error": None, "progress_done": 0, "progress_total": 0,
    })
    from app.services.job_queue import get_queue
    get_queue().enqueue(meeting_id)
    return controller.get_meeting_by_id(db, meeting_id)


# =========================
# TRANSLATION
# =========================

@router.post("/{meeting_id}/translate", response_model=MeetingResponseSchema)
def translate_meeting(meeting_id: str, background_tasks: BackgroundTasks,
                      db=Depends(get_db), _user=Depends(get_current_user)):
    meeting = get_meeting_or_404(db, meeting_id, _user, "transcript.edit")
    require_transcript(meeting)
    if meeting.translate_status == "translating":
        return meeting
    MeetingRepository.update_meeting(db, meeting_id, {"translate_status": "translating", "translate_error": None})
    background_tasks.add_task(controller.translate_meeting, meeting_id)
    return controller.get_meeting_by_id(db, meeting_id)


# =========================
# EXPORT
# =========================

@router.get("/{meeting_id}/export", response_class=PlainTextResponse)
def export_meeting(meeting_id: str, format: str = "md", db=Depends(get_db), _user=Depends(get_current_user)):
    meeting = get_meeting_or_404(db, meeting_id, _user, "meetings.export")
    if format == "docx":
        from fastapi.responses import Response
        from app.services.export_service import to_docx
        return Response(
            to_docx(meeting),
            media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            headers={"Content-Disposition": f'attachment; filename="{meeting.id}.docx"'},
        )
    if format == "txt":
        body, name = controller.export_text(meeting), f"{meeting.id}.txt"
    else:
        body, name = controller.export_markdown(meeting), f"{meeting.id}.md"
    return PlainTextResponse(body, headers={"Content-Disposition": f'attachment; filename="{name}"'})
