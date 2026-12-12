from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field, field_validator


class LoginRequestSchema(BaseModel):
    username: str
    password: str
    workspace: str = ""     # code (mts-001) or name; empty = the person's first workspace


class UserResponseSchema(BaseModel):
    id: int
    username: str
    display_name: str
    role: str
    is_active: bool
    created_at: datetime
    must_change_password: bool = False
    odoo_user_id: Optional[int] = None
    odoo_user_name: str = ""
    reset_requested_at: Optional[datetime] = None
    hold_until: Optional[datetime] = None
    status_reason: str = ""
    last_login_at: Optional[datetime] = None
    odoo_login: str = ""
    odoo_key_set: bool = False   # never the key itself

    @field_validator("odoo_user_name", "status_reason", "odoo_login", mode="before")
    @classmethod
    def _none_is_blank(cls, value):
        return value or ""

    @field_validator("must_change_password", mode="before")
    @classmethod
    def _none_is_false(cls, value):
        return bool(value)

    class Config:
        from_attributes = True


class LoginResponseSchema(BaseModel):
    token: str
    user: UserResponseSchema


class UserCreateSchema(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    display_name: str = ""
    # empty = generate a temporary password; either way the user must change it at first login
    password: Optional[str] = None
    role: str = "member"  # admin | manager | member
    odoo_user_id: Optional[int] = None
    odoo_user_name: str = ""


class UserUpdateSchema(BaseModel):
    display_name: Optional[str] = None
    role: Optional[str] = None
    is_active: Optional[bool] = None
    password: Optional[str] = Field(default=None, min_length=6)
    odoo_user_id: Optional[int] = None
    odoo_user_name: Optional[str] = None
    clear_odoo_user: bool = False


class PasswordChangeSchema(BaseModel):
    old_password: str
    new_password: str = Field(min_length=6)


class UserCreatedSchema(UserResponseSchema):
    temporary_password: str  # shown once so the admin can send it


class UserStatusSchema(BaseModel):
    action: str                         # hold | block | activate
    until: Optional[datetime] = None    # hold: reopen at this time
    reason: str = ""


class ResetRequestSchema(BaseModel):
    username: str
    workspace: str = ""


class UserListResponseSchema(BaseModel):
    count: int
    data: list[UserResponseSchema]


class OdooKeySchema(BaseModel):
    login: str          # the Odoo login (usually the email used to sign in to Odoo)
    api_key: str
