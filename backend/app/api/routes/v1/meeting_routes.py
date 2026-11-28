import mimetypes
import os

from fastapi import (APIRouter, BackgroundTasks, Depends, File, Form,
                     HTTPException, UploadFile, status)
from fastapi.responses import FileResponse, PlainTextResponse

from app.controllers.meeting_controller import MeetingController
from app.core.deps import get_current_user, get_db
from app.repositories.meeting_repository import MeetingRepository
from app.schemas.meeting_schema import (AskRequestSchema, AskResponseSchema,
                                        MeetingDeleteResponseSchema,
                                        MeetingListResponseSchema,
                                        MeetingResponseSchema,
                                        NotesUpdateSchema, SpeakersUpdateSchema)

router = APIRouter(prefix="/meetings", tags=["Meetings"])

controller = MeetingController()


def get_meeting_or_404(db, meeting_id: str):
    if not meeting_id.isalnum():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Meeting not found")
    meeting = controller.get_meeting_by_id(db, meeting_id)
    if not meeting:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Meeting not found")
    return meeting


def ai_error(error: Exception):
    return HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(error))


def require_transcript(meeting):
    if not meeting.segments:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Transcription is not finished yet")


# =========================
# UPLOAD + READ
# =========================
# Plain `def` handlers: FastAPI runs them in a thread pool, so slow work never blocks other requests.

@router.post("", response_model=MeetingResponseSchema)
def create_meeting(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    context: str = Form(""),
    db=Depends(get_db),
    _user=Depends(get_current_user),
):
    if not controller.is_allowed(file.filename):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported format. Supported: flac, mp3, mp4, mpeg, mpga, m4a, ogg, wav, webm",
        )

    meeting = controller.create_meeting(db, file, context)
    background_tasks.add_task(controller.process_meeting, meeting.id)
    return meeting


@router.get("", response_model=MeetingListResponseSchema)
def get_meetings(db=Depends(get_db), _user=Depends(get_current_user)):
    meetings = controller.get_meetings(db)
    return {"count": len(meetings), "data": meetings}


@router.get("/{meeting_id}", response_model=MeetingResponseSchema)
def get_meeting(meeting_id: str, db=Depends(get_db), _user=Depends(get_current_user)):
    return get_meeting_or_404(db, meeting_id)


@router.delete("/{meeting_id}", response_model=MeetingDeleteResponseSchema)
def delete_meeting(meeting_id: str, db=Depends(get_db), _user=Depends(get_current_user)):
    get_meeting_or_404(db, meeting_id)
    deleted = controller.delete_meeting(db, meeting_id)
    return {"message": "Meeting deleted", "deleted": deleted}


@router.get("/{meeting_id}/media")
def get_media(meeting_id: str, db=Depends(get_db), _user=Depends(get_current_user)):
    meeting = get_meeting_or_404(db, meeting_id)
    if not os.path.exists(meeting.media_path):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Media file not found")
    media_type = mimetypes.guess_type(meeting.media_path)[0] or "application/octet-stream"
    return FileResponse(meeting.media_path, media_type=media_type)


# =========================
# SPEAKERS
# =========================

@router.put("/{meeting_id}/speakers", response_model=MeetingResponseSchema)
def rename_speakers(meeting_id: str, body: SpeakersUpdateSchema, db=Depends(get_db), _user=Depends(get_current_user)):
    get_meeting_or_404(db, meeting_id)
    return controller.rename_speakers(db, meeting_id, body.renames)


# =========================
# NOTES + AI
# =========================

@router.put("/{meeting_id}/notes", response_model=MeetingResponseSchema)
def update_notes(meeting_id: str, body: NotesUpdateSchema, db=Depends(get_db), _user=Depends(get_current_user)):
    get_meeting_or_404(db, meeting_id)
    return controller.update_notes(db, meeting_id, body.notes)


@router.post("/{meeting_id}/summary", response_model=MeetingResponseSchema)
def create_summary(meeting_id: str, db=Depends(get_db), _user=Depends(get_current_user)):
    meeting = get_meeting_or_404(db, meeting_id)
    require_transcript(meeting)
    try:
        return controller.summarize(db, meeting)
    except Exception as error:
        raise ai_error(error)


@router.post("/{meeting_id}/analysis", response_model=MeetingResponseSchema)
def create_analysis(meeting_id: str, db=Depends(get_db), _user=Depends(get_current_user)):
    meeting = get_meeting_or_404(db, meeting_id)
    require_transcript(meeting)
    try:
        return controller.analyze(db, meeting)
    except Exception as error:
        raise ai_error(error)


@router.post("/{meeting_id}/ask", response_model=AskResponseSchema)
def ask_question(meeting_id: str, body: AskRequestSchema, db=Depends(get_db), _user=Depends(get_current_user)):
    meeting = get_meeting_or_404(db, meeting_id)
    require_transcript(meeting)
    if not body.question.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="The question is empty")
    try:
        answer, chat = controller.ask(db, meeting, body.question.strip())
    except Exception as error:
        raise ai_error(error)
    return {"answer": answer, "chat": chat}


@router.delete("/{meeting_id}/chat", response_model=MeetingResponseSchema)
def clear_chat(meeting_id: str, db=Depends(get_db), _user=Depends(get_current_user)):
    get_meeting_or_404(db, meeting_id)
    return controller.clear_chat(db, meeting_id)


@router.post("/{meeting_id}/retry", response_model=MeetingResponseSchema)
def retry_meeting(meeting_id: str, background_tasks: BackgroundTasks,
                  db=Depends(get_db), _user=Depends(get_current_user)):
    meeting = get_meeting_or_404(db, meeting_id)
    if meeting.status != "failed":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Processing is already running or has finished")
    MeetingRepository.update_meeting(db, meeting_id, {
        "status": "uploaded", "error": None, "progress_done": 0, "progress_total": 0,
    })
    background_tasks.add_task(controller.process_meeting, meeting_id)
    return controller.get_meeting_by_id(db, meeting_id)


# =========================
# TRANSLATION
# =========================

@router.post("/{meeting_id}/translate", response_model=MeetingResponseSchema)
def translate_meeting(meeting_id: str, background_tasks: BackgroundTasks,
                      db=Depends(get_db), _user=Depends(get_current_user)):
    meeting = get_meeting_or_404(db, meeting_id)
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
    meeting = get_meeting_or_404(db, meeting_id)
    if format == "txt":
        body, name = controller.export_text(meeting), f"{meeting.id}.txt"
    else:
        body, name = controller.export_markdown(meeting), f"{meeting.id}.md"
    return PlainTextResponse(body, headers={"Content-Disposition": f'attachment; filename="{name}"'})
