from typing import Optional

from pydantic import BaseModel


class OdooSettingsResponseSchema(BaseModel):
    url: str = ""
    db: str = ""
    username: str = ""
    api_key_set: bool = False
    langfuse_configured: bool = False


class OdooSettingsUpdateSchema(BaseModel):
    url: str = ""
    db: str = ""
    username: str = ""
    api_key: str = ""  # empty keeps the stored key


class OdooTestResponseSchema(BaseModel):
    ok: bool
    server_version: str = ""
    uid: Optional[int] = None
    error: str = ""


class OdooProjectSchema(BaseModel):
    id: int
    name: str


class OdooUserSchema(BaseModel):
    id: int
    name: str
    login: str = ""


class AssignItemSchema(BaseModel):
    task_id: str = ""                  # id of the action item (preferred); empty = match by text
    task: str
    description: str = ""
    odoo_user_id: Optional[int] = None
    assignee_name: str = ""
    due: Optional[str] = None  # YYYY-MM-DD


class AssignRequestSchema(BaseModel):
    project_id: int
    items: list[AssignItemSchema]


class SendResultSchema(BaseModel):
    """What happened to one task of an "assign" request."""
    task_id: str = ""
    task: str
    ok: bool
    error: str = ""
    odoo_task_id: Optional[int] = None
    odoo_task_url: Optional[str] = None


class OdooProjectListSchema(BaseModel):
    count: int = 0
    data: list[OdooProjectSchema]


class OdooUserListSchema(BaseModel):
    count: int = 0
    data: list[OdooUserSchema]


class TaskDraftSchema(BaseModel):
    task_id: str = ""
    task: str
    markdown: str                      # description to review, then send as `description`
    ai: bool = False                   # false = the plain template (the model was off or failed)


class TaskDraftListSchema(BaseModel):
    drafts: list[TaskDraftSchema]


class DashboardTaskSchema(BaseModel):
    task_id: str = ""
    meeting_id: str
    meeting_title: str
    project_id: Optional[int] = None
    meeting_date: Optional[str] = None
    task: str
    owner: Optional[str] = None
    owner_odoo_user_id: Optional[int] = None
    due: Optional[str] = None
    time: Optional[str] = None
    assigned: bool = False
    odoo_task_id: Optional[int] = None
    odoo_task_url: Optional[str] = None
    assignee_name: Optional[str] = None
    assigned_by: Optional[str] = None
    assigned_at: Optional[str] = None
    deadline: Optional[str] = None
    odoo_closed: Optional[bool] = None
    odoo_stage: Optional[str] = None
    synced_at: Optional[str] = None


class DashboardTasksResponseSchema(BaseModel):
    count: int
    data: list[DashboardTaskSchema]
