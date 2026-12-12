from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, Integer, String

from app.database.base import Base


class UserModel(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, autoincrement=True)
    # Unique inside a workspace only: two workspaces can each have an "ahmed".
    username = Column(String, nullable=False, index=True)
    # The workspace the account was made in (its "home"). Sign-in is workspace + username.
    workspace_id = Column(Integer, nullable=True, index=True)
    display_name = Column(String, nullable=False, default="")
    password_hash = Column(String, nullable=False)
    role = Column(String, nullable=False, default="member")  # admin | manager | member
    is_active = Column(Boolean, default=True)
    # set when an admin creates the user or resets the password: the user must pick their own
    must_change_password = Column(Boolean, default=False)
    # the same person in Odoo (used as the default assignee for their tasks)
    odoo_user_id = Column(Integer, nullable=True)
    odoo_user_name = Column(String, default="")
    # Optional personal Odoo login + API key (encrypted). When set, Odoo calls this user
    # makes run as them; otherwise the shared company connection is used.
    odoo_login = Column(String, default="")
    odoo_api_key_enc = Column(String, default="")
    # set when the user clicks "forgot password" on the login page; cleared by a reset
    reset_requested_at = Column(DateTime, nullable=True)
    # Hold: no sign-in until this time (reopens by itself). Block: is_active = False.
    hold_until = Column(DateTime, nullable=True)
    status_reason = Column(String, default="")      # why the account is on hold or blocked
    last_login_at = Column(DateTime, nullable=True)

    created_at = Column(DateTime, default=datetime.utcnow)

    @property
    def odoo_key_set(self) -> bool:
        return bool(self.odoo_login and self.odoo_api_key_enc)
