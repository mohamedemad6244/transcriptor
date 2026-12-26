"""What each answer looks like, for the API documentation.

These models describe answers that are built as plain dicts in the routes. They are attached with
`responses=docs(Model)`, never with `response_model`, so they change the documentation only and
never what the API returns. `app/test/test_response_docs.py` calls the API and fails when a real
answer has a field that is missing here, or misses a field that is required here.
"""

from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.meeting_schema import MeetingListItemSchema


def docs(model, code: int = 200) -> dict:
    """For a route decorator: `@router.get("/x", responses=docs(XDoc))`."""
    return {code: {"model": model}}


class Doc(BaseModel):
    # An unknown field is an error, so the test notices when an answer grows a field.
    model_config = ConfigDict(extra="forbid")


Reach = Literal["own", "department", "heads", "all"]
# Value per allowed action: a reach for the actions that take one, otherwise true.
Permissions = dict[str, Reach | bool]


# ---------- small answers ----------

class OkDoc(Doc):
    ok: bool


class DeletedDoc(Doc):
    deleted: bool


class RemovedDoc(Doc):
    removed: bool


class RevokedDoc(Doc):
    revoked: bool


class EmailDoc(Doc):
    email: str = Field(description="Empty when Odoo has no address for this person.")


class SenderDoc(Doc):
    email: str
    name: str


# ---------- workspaces and access ----------

class PersonRefDoc(Doc):
    id: int
    name: str


class OwnerDoc(PersonRefDoc):
    username: str


class WorkspaceDoc(Doc):
    id: int
    code: str = Field(description="The workspace ID people type when they sign in.")
    name: str
    color: str
    owner: Optional[OwnerDoc]
    odoo_enabled: bool
    managers_see_all: bool
    role: str = Field(description="The name of my role in this workspace.")


class WorkspaceTokenDoc(Doc):
    token: str = Field(description="A new sign-in token for this workspace. Use it from now on.")
    workspace_id: int


class WorkspaceCreatedDoc(WorkspaceDoc):
    token: str
    workspace_id: int


class MyRoleDoc(Doc):
    id: Optional[int]
    name: str
    is_admin: bool
    is_manager: bool


class DepartmentRefDoc(Doc):
    id: int
    name: str
    color: str


class MyDepartmentDoc(DepartmentRefDoc):
    is_head: bool


class AccessMeDoc(Doc):
    workspace: Optional[WorkspaceDoc]
    workspaces: list[WorkspaceDoc]
    role: MyRoleDoc
    department: Optional[DepartmentRefDoc] = Field(description="My main department.")
    departments: list[MyDepartmentDoc]
    is_head: bool
    sees_all: bool
    odoo_enabled: bool
    server_admin: bool = Field(description="Admin of the main workspace: may change server-wide settings.")
    permissions: Permissions = Field(description="Only the actions I may do. See GET /permissions for all of them.")


class ActionDoc(Doc):
    key: str
    group: str
    label: str
    reach: bool = Field(description="True when the action takes a reach (own, department, heads, all).")
    odoo: bool = Field(description="True when the action needs Odoo to be on in the workspace.")


class PermissionCatalogueDoc(Doc):
    reaches: list[Reach]
    actions: list[ActionDoc]


class RoleDoc(Doc):
    id: int
    name: str
    description: str
    color: str
    is_system: bool = Field(description="The built-in Admin role. It cannot be changed or deleted.")
    is_manager: bool
    permissions: Permissions
    people: int


class ProjectRefDoc(Doc):
    id: int
    name: str
    color: str


class DepartmentDoc(Doc):
    id: int
    name: str
    color: str
    people: int
    heads: list[PersonRefDoc]
    meetings: int
    projects: list[ProjectRefDoc]


class MemberRoleDoc(Doc):
    id: int
    name: str
    color: str
    is_system: bool
    is_manager: bool


class MemberDoc(Doc):
    user_id: int
    username: str
    display_name: str
    is_active: bool
    odoo_user_name: str
    role: Optional[MemberRoleDoc]
    department: Optional[DepartmentRefDoc]
    departments: list[MyDepartmentDoc]
    is_head: bool
    sees_all: bool


# ---------- a person's history ----------

class HistoryStatsDoc(Doc):
    meetings: int
    minutes: float
    action_items: int
    sent_to_odoo: int
    assigned_to_them: int


class HistoryTaskDoc(Doc):
    task_id: str
    meeting_id: str
    meeting_title: str
    task: str
    owner: Optional[str]
    due: Optional[str]
    time: Optional[str]
    assigned: bool
    odoo_task_url: Optional[str]
    assignee_name: Optional[str]
    deadline: Optional[str]


class AssignedToThemDoc(Doc):
    meeting_id: str
    meeting_title: str
    task: str
    odoo_task_url: Optional[str]
    deadline: Optional[str]
    assigned_by: Optional[str]
    assigned_at: Optional[str]


class UserHistoryDoc(Doc):
    stats: HistoryStatsDoc
    meetings: list[MeetingListItemSchema]
    tasks: list[HistoryTaskDoc]
    assigned_to_them: list[AssignedToThemDoc]


# ---------- dashboard ----------

class OutcomeDoc(Doc):
    meeting_id: str
    meeting_title: str
    project_id: Optional[int]
    kind: Literal["decision", "task", "question"]
    text: str
    # Only on tasks:
    time: Optional[str] = None
    owner: Optional[str] = None
    due: Optional[str] = None


class DigestDoc(Doc):
    start: str = Field(description="First day of the week, YYYY-MM-DD.")
    end: str = Field(description="Last day of the week, YYYY-MM-DD.")
    outcomes: list[OutcomeDoc]


class TotalsDoc(Doc):
    meetings: int
    projects_this_week: int
    transcribed: int
    in_progress: int
    failed: int
    hours: float
    open_tasks: int
    open_questions: int
    overdue_tasks: int
    due_this_week: int


class WeekDoc(Doc):
    week: str
    meetings: int
    minutes: float


class PricesSetDoc(Doc):
    transcribe: bool
    llm: bool


class CostDoc(Doc):
    audio_minutes: float
    input_tokens: int
    output_tokens: int
    transcribe_cost: Optional[float] = Field(description="Null when the price is not set on the server.")
    llm_cost: Optional[float] = Field(description="Null when the price is not set on the server.")
    total_cost: Optional[float] = Field(description="Null when the price is not set on the server.")
    prices_configured: PricesSetDoc


class OpenTaskDoc(Doc):
    task_id: str
    meeting_id: str
    meeting_title: str
    task: str
    owner: Optional[str]
    due: Optional[str]
    time: Optional[str]


class OpenQuestionDoc(Doc):
    meeting_id: str
    meeting_title: str
    text: str


class TopOwnerDoc(Doc):
    name: str
    tasks: int


class TopProjectDoc(Doc):
    id: int
    name: str
    minutes: int


class InsightsDoc(Doc):
    avg_minutes: float
    no_summary: int
    no_analysis: int
    no_project: int
    action_items: int
    tasks_no_owner: int
    tasks_no_due: int
    sent_to_odoo: int
    done_in_odoo: int
    unclear: int
    conflicts: int
    risks: int
    top_owners: list[TopOwnerDoc]
    top_project: Optional[TopProjectDoc]


class OverviewDoc(Doc):
    totals: TotalsDoc
    weekly: list[WeekDoc]
    cost_this_month: CostDoc
    recent_meetings: list[MeetingListItemSchema]
    open_tasks: list[OpenTaskDoc]
    open_questions: list[OpenQuestionDoc]
    insights: InsightsDoc


# ---------- projects, search, sharing ----------

class ProjectDoc(Doc):
    departments: list[DepartmentRefDoc] = Field(description="The teams on this project. Empty: everyone sees it.")
    id: int
    name: str
    client: str
    color: str
    odoo_project_id: Optional[int]
    odoo_project_name: str
    meetings: int
    minutes: float
    open_action_items: int


class SearchHitDoc(Doc):
    meeting_id: str
    meeting_title: str
    meeting_date: Optional[str]
    project_id: Optional[int]
    index: int = Field(description="Which line of the transcript.")
    start: float = Field(description="Seconds from the start of the recording.")
    text: str


class SearchDoc(Doc):
    query: str
    results: list[SearchHitDoc]


class ShareDoc(Doc):
    token: str
    created_by: Optional[str]
    created_at: Optional[str]
    expires_at: Optional[str] = Field(description="Null: the link does not expire.")
    include_transcript: bool


class PublicTaskDoc(Doc):
    task: str
    owner: Optional[str]
    due: Optional[str]


class PublicSummaryDoc(Doc):
    summary: str
    decisions: list
    action_items: list[PublicTaskDoc]
    risks: list
    open_questions: list
    next_steps: list


class PublicLineDoc(Doc):
    start: float
    text: str
    speaker: Optional[str]


class PublicShareDoc(Doc):
    title: str
    date: Optional[str]
    duration: Optional[float]
    summary: Optional[PublicSummaryDoc]
    transcript: Optional[list[PublicLineDoc]] = Field(description="Null unless the link includes the transcript.")
    expires_at: Optional[str]


# ---------- settings ----------

class GlossaryDoc(Doc):
    terms: list[str]
    env_terms: list[str] = Field(description="Terms from the server's .env file. They cannot be changed here.")


class CostSettingsDoc(Doc):
    transcribe_price_per_minute: float
    llm_price_input_per_1m: float
    llm_price_output_per_1m: float
    transcribe_model: str
    llm_model: str


class AppSettingDoc(Doc):
    value: Optional[Any] = Field(description="Null for a secret: secrets are never sent.")
    is_set: Optional[bool] = Field(description="For a secret: whether it has a value. Null for other fields.")
    source: Literal["settings", ".env"]
    kind: str


AppSettingsDoc = dict[str, AppSettingDoc]


# ---------- Odoo ----------

class ProjectProgressDoc(Doc):
    total: int
    done: int
    meeting_tasks: int = Field(description="Tasks sent to Odoo from this project's meetings.")
    meeting_tasks_done: int


# Keyed by our project id. Empty when no project is linked to Odoo.
ProjectProgressMapDoc = dict[str, ProjectProgressDoc]


class EmailSentDoc(Doc):
    id: int
    state: str = Field(description="Odoo's state of the mail: sent, outgoing, exception...")
    error: str
    to: str
    from_: str = Field(alias="from")


class ChatSentDoc(Doc):
    channel_id: int
    to: str


class TaskSyncDoc(Doc):
    total: int
    done: int
    removed: int
    synced_at: str


# ---------- connected apps ----------

class ProviderDoc(Doc):
    configured: bool = Field(description="The server has this app's client id and secret.")
    connected: bool
    automatic: bool
    error: Optional[str]
    last_check: Optional[float]


class PlatformsDoc(Doc):
    storage: str
    providers: dict[str, ProviderDoc] = Field(
        description="Keys: google, microsoft, zoom, google-calendar, microsoft-calendar.")


class ConnectDoc(Doc):
    url: str = Field(description="Send the person here. They come back to /platform-callback.html with code and state.")
    state: str


class ConnectedDoc(Doc):
    connected: bool


class AutomaticDoc(Doc):
    automatic: bool


class AgendaItemDoc(Doc):
    id: str
    name: str
    date: str
    end: Optional[str]
    links: list[str]


class AgendaDoc(Doc):
    items: list[AgendaItemDoc]
    synced_at: Optional[float]
    stale: bool = Field(description="True when the app could not be reached and these are the last saved items.")


class PlatformItemDoc(Doc):
    """A recording. For a calendar app the items are events: `end` and `links` in place of `imported`."""
    id: str
    name: str
    date: str
    imported: Optional[bool] = None
    end: Optional[str] = None
    links: Optional[list[str]] = None


class ImportedDoc(Doc):
    id: str = Field(description="The id of the new meeting.")


ImportState = Literal["queued", "downloading", "transcribing", "analyzing", "retrying", "failed", "imported"]


class QueuedDoc(Doc):
    id: str
    state: ImportState


class ImportJobDoc(Doc):
    id: str
    provider: str
    state: ImportState
    error: Optional[str]
    attempts: int
    created: float = Field(description="Seconds since 1970.")
    automatic: bool
    meeting_id: Optional[str]
    title: Optional[str]
    transcription: Optional[str] = Field(description="The status of the meeting, once there is one.")


class RetryDoc(Doc):
    state: ImportState
