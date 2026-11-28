from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field


class LoginRequestSchema(BaseModel):
    username: str
    password: str


class UserResponseSchema(BaseModel):
    id: int
    username: str
    display_name: str
    role: str
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True


class LoginResponseSchema(BaseModel):
    token: str
    user: UserResponseSchema


class UserCreateSchema(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    display_name: str = ""
    password: str = Field(min_length=6)
    role: str = "member"  # admin | manager | member


class UserUpdateSchema(BaseModel):
    display_name: Optional[str] = None
    role: Optional[str] = None
    is_active: Optional[bool] = None
    password: Optional[str] = Field(default=None, min_length=6)


class PasswordChangeSchema(BaseModel):
    old_password: str
    new_password: str = Field(min_length=6)


class UserListResponseSchema(BaseModel):
    count: int
    data: list[UserResponseSchema]
