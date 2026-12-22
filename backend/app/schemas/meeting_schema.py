from datetime import datetime
from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

# What a meeting is doing. "uploaded" = waiting for its turn, "transcribing" = being worked on
# (see progress_done / progress_total), "transcribed" = ready, "failed" = see `error`, then Retry.
MeetingStatus = Literal["uploaded", "transcribing", "transcribed", "failed"]
# "" = never translated.
TranslateStatus = Literal["", "translating", "done", "failed"]


def _texts(value) -> list[str]:
    """The model sometimes sends null, one string, or objects where a list of strings is expected."""
    if value is None:
        return []
    if isinstance(value, str):
        return [value] if value.strip() else []
    if not isinstance(value, list):
        return []
    return [v if isinstance(v, str) else str(v) for v in value if v not in (None, "")]


def _rows(value) -> list:
    return [v for v in value if isinstance(v, dict)] if isinstance(value, list) else []


def _text_or_none(value):
    return None if value is None else str(value)


def _blank(value) -> str:
    return "" if value is None else str(value)


def _before(fn, *fields):
    """A "before" validator that runs a plain one-argument function on the named fields."""
    return field_validator(*fields, mode="before")(classmethod(lambda cls, value: fn(value)))


class _Loose(BaseModel):
    """Written by the language model, so unknown extra fields are kept, not rejected."""
    model_config = ConfigDict(extra="allow")


class ActionItemSchema(_Loose):
    id: str = ""                         # stable id; use it to edit, delete or send the task
    task: str = ""
    owner: Optional[str] = None
    due: Optional[str] = None            # as said in the meeting, or YYYY-MM-DD once edited
    time: Optional[str] = None           # mm:ss in the recording where it was said
    odoo_user_id: Optional[int] = None   # set when the owner was picked from Odoo
    manual: bool = False                 # added by a person, not found by the model

    check_str = _before(_text_or_none, "owner", "due", "time")
    check_user = _before(lambda v: v if isinstance(v, int) and not isinstance(v, bool) else None, "odoo_user_id")

    @field_validator("task", "id", mode="before")
    @classmethod
    def _none_is_blank(cls, value):
        return "" if value is None else str(value)


class SummarySchema(_Loose):
    summary: str = ""
    topics: list[str] = []
    decisions: list[str] = []
    action_items: list[ActionItemSchema] = []
    risks: list[str] = []
    open_questions: list[str] = []
    next_steps: list[str] = []

    check_lists = _before(_texts, "topics", "decisions", "risks", "open_questions", "next_steps")
    check_items = _before(_rows, "action_items")

    @field_validator("summary", mode="before")
    @classmethod
    def _none_is_blank(cls, value):
        return "" if value is None else str(value)


class RequirementSchema(_Loose):
    id: str = ""
    text: str = ""
    type: Optional[str] = None           # functional | non-functional
    priority: Optional[str] = None       # high | medium | low | unknown
    clear: Optional[bool] = None
    time: Optional[str] = None           # mm:ss
    evidence: Optional[str] = None

    check_str = _before(_blank, "id", "text")
    check_opt = _before(_text_or_none, "type", "priority", "time", "evidence")
    check_clear = _before(lambda v: v if isinstance(v, bool) else None, "clear")


class MissingAreaSchema(_Loose):
    area: Optional[str] = None
    why: Optional[str] = None

    check_opt = _before(_text_or_none, "area", "why")


class UnclearSchema(_Loose):
    item: Optional[str] = None
    question: Optional[str] = None

    check_opt = _before(_text_or_none, "item", "question")


class ConflictSchema(_Loose):
    a: Optional[str] = None
    b: Optional[str] = None
    time: Optional[str] = None

    check_opt = _before(_text_or_none, "a", "b", "time")


class AnalysisSchema(_Loose):
    requirements: list[RequirementSchema] = []
    missing: list[MissingAreaSchema] = []
    unclear: list[UnclearSchema] = []
    conflicts: list[ConflictSchema] = []
    questions_to_ask: list[str] = []

    check_rows = _before(_rows, "requirements", "missing", "unclear", "conflicts")
    check_lists = _before(_texts, "questions_to_ask")


class SourceSchema(BaseModel):
    """A line of a recording that an answer points at."""
    meeting_id: str
    meeting_title: str = ""
    index: int                           # position of the line in the meeting's segments
    start: float                         # seconds from the start of the recording
    time: str                            # the same moment as mm:ss
    text: str
    speaker: Optional[str] = None


class SegmentSchema(BaseModel):
    start: float
    end: float
    text: str
    raw: Optional[str] = None        # text as the model produced it, before cleanup/edits
    speaker: Optional[str] = None
    edited: bool = False


class ChatMessageSchema(BaseModel):
    role: str                            # user | assistant
    text: str
    sources: list[SourceSchema] = []     # on assistant messages: the lines the answer cites


class AssignmentSchema(BaseModel):
    task_id: str = ""                    # id of the action item this Odoo task was made from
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
    status: MeetingStatus
    error: Optional[str] = None
    progress_done: int = 0
    progress_total: int = 0
    duration: Optional[float] = None
    has_video: bool = False
    created_at: datetime

    context: str = ""
    segments: list[SegmentSchema] = []
    segments_en: Optional[list[SegmentSchema]] = None
    translate_status: TranslateStatus = ""
    translate_error: Optional[str] = None
    notes: str = ""
    summary: Optional[SummarySchema] = None
    analysis: Optional[AnalysisSchema] = None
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
    status: MeetingStatus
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
    count: int                           # rows in `data`
    total: int = 0                       # rows that match the filters, before limit/offset
    limit: Optional[int] = None
    offset: int = 0
    data: list[MeetingListItemSchema]


class NotesUpdateSchema(BaseModel):
    notes: str


class ActionItemCreateSchema(BaseModel):
    """Add a task the model missed."""
    task: str = Field(min_length=1, max_length=500)
    owner: Optional[str] = None
    odoo_user_id: Optional[int] = None
    due: Optional[str] = None
    time: Optional[str] = None           # mm:ss, when the task comes from a moment in the recording


class ActionItemUpdateSchema(BaseModel):
    """Edit one action item of the summary. Send only the fields to change."""
    task: Optional[str] = None           # new wording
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
    sources: list[SourceSchema] = []     # the lines the answer cites, in the order cited
    chat: list[ChatMessageSchema]


class AskAllRequestSchema(BaseModel):
    question: str
    project_id: Optional[int] = None     # only meetings of this project


class AskAllResponseSchema(BaseModel):
    answer: str
    sources: list[SourceSchema] = []
    meetings_searched: int = 0           # meetings whose lines were given to the model


class MeetingDeleteResponseSchema(BaseModel):
    message: str
    deleted: MeetingListItemSchema
