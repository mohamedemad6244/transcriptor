from datetime import datetime
from typing import Any, Optional

from pydantic import BaseModel, field_validator


class SegmentSchema(BaseModel):
    start: float
    end: float
    text: str
    raw: Optional[str] = None        # text as the model produced it, before cleanup/edits
    speaker: Optional[str] = None
    edited: bool = False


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
    deadline: Optional[str] = None
    odoo_stage: Optional[str] = None
    odoo_closed: Optional[bool] = None
    synced_at: Optional[str] = None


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
    project_id: Optional[int] = None
    tags: list[str] = []
    diarize: bool = False
    owner_id: Optional[int] = None
    owner_name: str = ""

    @field_validator("tags", "chat", "assignments", "segments", mode="before")
    @classmethod
    def _none_is_empty(cls, value):
        """Rows created before a column existed hold NULL there."""
        return [] if value is None else value

    @field_validator("diarize", mode="before")
    @classmethod
    def _none_is_false(cls, value):
        return bool(value)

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
    # Filled by the list endpoint for the meeting cards
    summary_excerpt: str = ""
    action_items: int = 0
    open_action_items: int = 0
    has_summary: bool = False
    decisions: int = 0
    requirements: int = 0
    unclear: int = 0
    speakers: int = 0
    has_notes: bool = False
    chat_count: int = 0
    chat_preview: str = ""
    project_id: Optional[int] = None
    tags: list[str] = []
    owner_id: Optional[int] = None
    owner_name: str = ""

    class Config:
        from_attributes = True


class MeetingListResponseSchema(BaseModel):
    count: int
    data: list[MeetingListItemSchema]


class NotesUpdateSchema(BaseModel):
    notes: str


class ActionItemUpdateSchema(BaseModel):
    """Edit one action item of the summary. Send only the fields to change."""
    owner: Optional[str] = None          # free text, or the Odoo user's name
    odoo_user_id: Optional[int] = None   # set when the owner was picked from Odoo
    clear_odoo_user: bool = False
    due: Optional[str] = None            # usually YYYY-MM-DD; "" clears it


class SegmentUpdateSchema(BaseModel):
    text: str


class MeetingUpdateSchema(BaseModel):
    title: Optional[str] = None
    context: Optional[str] = None
    project_id: Optional[int] = None
    clear_project: bool = False
    tags: Optional[list[str]] = None


class SpeakersUpdateSchema(BaseModel):
    renames: dict[str, str]


class GlossarySchema(BaseModel):
    terms: list[str]


class GlossaryTermSchema(BaseModel):
    term: str


class AskRequestSchema(BaseModel):
    question: str


class AskResponseSchema(BaseModel):
    answer: str
    chat: list[ChatMessageSchema]


class MeetingDeleteResponseSchema(BaseModel):
    message: str
    deleted: MeetingListItemSchema
