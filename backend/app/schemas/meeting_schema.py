from datetime import datetime
from typing import Any, Optional

from pydantic import BaseModel


class SegmentSchema(BaseModel):
    start: float
    end: float
    text: str
    speaker: Optional[str] = None


class ChatMessageSchema(BaseModel):
    role: str
    text: str


class AssignmentSchema(BaseModel):
    task: str
    odoo_task_id: int
    odoo_task_url: str
    assignee_name: str = ""
    assigned_by: str = ""
    assigned_at: str = ""


class MeetingResponseSchema(BaseModel):
    id: str
    title: str
    filename: str
    status: str
    error: Optional[str] = None
    progress_done: int = 0
    progress_total: int = 0
    duration: Optional[float] = None
    has_video: bool = False
    created_at: datetime

    context: str = ""
    segments: list[SegmentSchema] = []
    segments_en: Optional[list[SegmentSchema]] = None
    translate_status: str = ""
    translate_error: Optional[str] = None
    notes: str = ""
    summary: Optional[dict[str, Any]] = None
    analysis: Optional[dict[str, Any]] = None
    chat: list[ChatMessageSchema] = []
    assignments: list[AssignmentSchema] = []

    class Config:
        from_attributes = True


class MeetingListItemSchema(BaseModel):
    id: str
    title: str
    filename: str
    status: str
    error: Optional[str] = None
    progress_done: int = 0
    progress_total: int = 0
    duration: Optional[float] = None
    has_video: bool = False
    created_at: datetime

    class Config:
        from_attributes = True


class MeetingListResponseSchema(BaseModel):
    count: int
    data: list[MeetingListItemSchema]


class NotesUpdateSchema(BaseModel):
    notes: str


class SpeakersUpdateSchema(BaseModel):
    renames: dict[str, str]  # {"Speaker 1": "Ahmed"}


class AskRequestSchema(BaseModel):
    question: str


class AskResponseSchema(BaseModel):
    answer: str
    chat: list[ChatMessageSchema]


class MeetingDeleteResponseSchema(BaseModel):
    message: str
    deleted: MeetingListItemSchema
