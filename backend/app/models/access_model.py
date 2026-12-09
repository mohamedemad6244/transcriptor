"""Workspaces, departments, roles and memberships.

A workspace is one company or team. A person joins it through a membership, which gives them
one role and one department there. A role is a set of actions, each with a reach
(see app/services/access_service.py for the catalogue).
"""

from datetime import datetime

from sqlalchemy import JSON, Boolean, Column, DateTime, Integer, String, UniqueConstraint

from app.database.base import Base


class WorkspaceModel(Base):
    __tablename__ = "workspaces"

    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String, nullable=False)
    color = Column(String, default="#155dfc")
    # Odoo controls are hidden and Odoo calls refused while this is off.
    odoo_enabled = Column(Boolean, default=False)
    # Manager roles normally see only the departments they head; on = they see everything.
    managers_see_all = Column(Boolean, default=False)
    created_by = Column(Integer, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class DepartmentModel(Base):
    __tablename__ = "departments"

    id = Column(Integer, primary_key=True, autoincrement=True)
    workspace_id = Column(Integer, nullable=False, index=True)
    name = Column(String, nullable=False)
    color = Column(String, default="#62748e")
    created_at = Column(DateTime, default=datetime.utcnow)


class RoleModel(Base):
    __tablename__ = "roles"

    id = Column(Integer, primary_key=True, autoincrement=True)
    workspace_id = Column(Integer, nullable=False, index=True)
    name = Column(String, nullable=False)
    description = Column(String, default="")
    color = Column(String, default="#62748e")
    # The Admin role: every action, reach "all", cannot be edited down or deleted.
    is_system = Column(Boolean, default=False)
    # Follows the workspace's "What managers can see" rule.
    is_manager = Column(Boolean, default=False)
    # {action: reach} for actions with a reach ("own" | "department" | "heads" | "all"),
    # {action: true} for the others. Missing = not allowed.
    permissions = Column(JSON, default=dict)
    created_at = Column(DateTime, default=datetime.utcnow)


class MembershipModel(Base):
    __tablename__ = "memberships"
    __table_args__ = (UniqueConstraint("user_id", "workspace_id", name="uq_membership_user_workspace"),)

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, nullable=False, index=True)
    workspace_id = Column(Integer, nullable=False, index=True)
    role_id = Column(Integer, nullable=False)
    department_id = Column(Integer, nullable=True)
    is_head = Column(Boolean, default=False)      # head of department_id
    sees_all = Column(Boolean, default=False)     # per-person exception: sees every department
    created_at = Column(DateTime, default=datetime.utcnow)
