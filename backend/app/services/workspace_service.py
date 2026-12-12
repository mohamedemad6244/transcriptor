"""Creating workspaces, moving today's data into the first one, and loading a person's access."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy.orm import Session

from app.models.access_model import DepartmentModel, MembershipModel, RoleModel, WorkspaceModel
from app.services.access_service import (DEFAULT_DEPARTMENTS, Access, admin_permissions, legacy_role,
                                         manager_permissions, member_permissions)


def create_default_roles(db: Session, workspace_id: int, member_view_reach: str = "all") -> dict:
    roles = {
        "admin": RoleModel(workspace_id=workspace_id, name="Admin", color="#155dfc", is_system=True,
                           is_manager=True, permissions=admin_permissions(),
                           description="Everything in this workspace, including people, roles and settings."),
        "manager": RoleModel(workspace_id=workspace_id, name="Manager", color="#2b7fff", is_manager=True,
                             permissions=manager_permissions(),
                             description="Runs projects and sends tasks to Odoo for the departments they head."),
        "member": RoleModel(workspace_id=workspace_id, name="Member", color="#8e51ff",
                            permissions=member_permissions(member_view_reach),
                            description="Reads meetings, uploads their own and works on their own tasks."),
    }
    for role in roles.values():
        db.add(role)
    db.flush()
    return roles


def create_departments(db: Session, workspace_id: int, names=DEFAULT_DEPARTMENTS) -> list:
    rows = [DepartmentModel(workspace_id=workspace_id, name=name, color=color) for name, color in names]
    for row in rows:
        db.add(row)
    db.flush()
    return rows


def username_taken(db: Session, workspace_id: int, username: str, except_user: int | None = None) -> bool:
    """Is this username already used by someone in this workspace (as home or as member)?"""
    from app.models.user_model import UserModel
    name = (username or "").strip().lower()
    member_ids = {m.user_id for m in db.query(MembershipModel).filter_by(workspace_id=workspace_id)}
    return any(u.id != except_user and (u.workspace_id == workspace_id or u.id in member_ids)
               for u in db.query(UserModel).filter(UserModel.username == name))


def account_in(db: Session, workspace_id: int, username: str):
    """The account called username in this workspace: its home account first, else a member."""
    from app.models.user_model import UserModel
    found = db.query(UserModel).filter(UserModel.username == (username or "").strip().lower()).all()
    member_ids = {m.user_id for m in db.query(MembershipModel).filter_by(workspace_id=workspace_id)}
    home = [u for u in found if u.workspace_id == workspace_id]
    return (home or [u for u in found if u.id in member_ids] or [None])[0]


def code_for(workspace_id: int) -> str:
    return f"mts-{workspace_id:03d}"


def find_workspace(db: Session, text: str) -> list[WorkspaceModel]:
    """Workspaces matching what was typed at sign-in: the code (mts-001) or the exact name, any case."""
    wanted = (text or "").strip().lower()
    if not wanted:
        return []
    return [w for w in db.query(WorkspaceModel).all()
            if (w.code or code_for(w.id)).lower() == wanted or (w.name or "").strip().lower() == wanted]


def create_workspace(db: Session, name: str, color: str, creator_id: int, with_departments: bool = True) -> WorkspaceModel:
    """A new, empty workspace whose creator is its Admin. Odoo starts off."""
    workspace = WorkspaceModel(name=name, color=color or "#155dfc", odoo_enabled=False,
                               managers_see_all=False, created_by=creator_id, created_at=datetime.utcnow())
    db.add(workspace)
    db.flush()
    workspace.code = code_for(workspace.id)
    roles = create_default_roles(db, workspace.id)
    departments = create_departments(db, workspace.id) if with_departments else []
    db.add(MembershipModel(user_id=creator_id, workspace_id=workspace.id, role_id=roles["admin"].id,
                           department_id=departments[0].id if departments else None))
    db.commit()
    db.refresh(workspace)
    return workspace


def bootstrap(db: Session, meeting_visibility: str = "all") -> None:
    """First run on an existing database: everything goes into one workspace "MeetScribe",
    department "General". Safe to run again: it only fills what is missing."""
    from app.models.meeting_model import MeetingModel
    from app.models.project_model import ProjectModel
    from app.models.user_model import UserModel

    workspace = db.query(WorkspaceModel).order_by(WorkspaceModel.id).first()
    if workspace is None:
        # Odoo was always on before workspaces existed, so the first workspace keeps it on.
        workspace = WorkspaceModel(name="MeetScribe", color="#155dfc", odoo_enabled=True,
                                   managers_see_all=False, created_at=datetime.utcnow())
        db.add(workspace)
        db.flush()
        workspace.code = code_for(workspace.id)
        create_default_roles(db, workspace.id, "own" if meeting_visibility == "own" else "all")
        db.add(DepartmentModel(workspace_id=workspace.id, name="General", color="#62748e"))
        create_departments(db, workspace.id)
        db.flush()

    general = _general(db, workspace.id)
    for user in db.query(UserModel).all():
        first = ensure_membership(db, user, workspace, general)
        if user.workspace_id is None and first is not None:
            user.workspace_id = first.workspace_id      # older accounts: home = first workspace

    db.query(MeetingModel).filter(MeetingModel.workspace_id.is_(None)).update(
        {"workspace_id": workspace.id}, synchronize_session=False)
    db.query(ProjectModel).filter(ProjectModel.workspace_id.is_(None)).update(
        {"workspace_id": workspace.id}, synchronize_session=False)
    if general is not None:
        db.query(MeetingModel).filter(MeetingModel.department_id.is_(None),
                                      MeetingModel.workspace_id == workspace.id).update(
            {"department_id": general.id}, synchronize_session=False)
    db.commit()


def _general(db: Session, workspace_id: int):
    return (db.query(DepartmentModel).filter_by(workspace_id=workspace_id, name="General").first()
            or db.query(DepartmentModel).filter_by(workspace_id=workspace_id).order_by(DepartmentModel.id).first())


def roles_by_legacy(db: Session, workspace_id: int) -> dict:
    """{"admin": Admin role, "manager": first manager role, "member": first other role}"""
    out = {}
    for role in db.query(RoleModel).filter_by(workspace_id=workspace_id).order_by(RoleModel.id):
        out.setdefault(legacy_role(role), role)
    return out


def ensure_membership(db: Session, user, workspace=None, department=None) -> MembershipModel | None:
    """A user with no membership anywhere joins the first workspace with the role matching users.role."""
    existing = db.query(MembershipModel).filter_by(user_id=user.id).order_by(MembershipModel.id).first()
    if existing:
        return existing
    workspace = workspace or db.query(WorkspaceModel).order_by(WorkspaceModel.id).first()
    if workspace is None:
        return None
    roles = roles_by_legacy(db, workspace.id)
    role = roles.get(user.role) or roles.get("member")
    if role is None:
        return None
    department = department or _general(db, workspace.id)
    membership = MembershipModel(user_id=user.id, workspace_id=workspace.id, role_id=role.id,
                                 department_id=department.id if department else None,
                                 is_head=user.role == "manager")
    db.add(membership)
    db.flush()
    return membership


def join_workspace(db: Session, user, workspace_id: int) -> None:
    """Put `user` in workspace_id with the role matching users.role (or update that role)."""
    role = roles_by_legacy(db, workspace_id).get(user.role)
    if role is None:
        return
    membership = db.query(MembershipModel).filter_by(user_id=user.id, workspace_id=workspace_id).first()
    if membership is None:
        department = _general(db, workspace_id)
        db.add(MembershipModel(user_id=user.id, workspace_id=workspace_id, role_id=role.id,
                               department_id=department.id if department else None,
                               is_head=user.role == "manager"))
    else:
        membership.role_id = role.id
    db.commit()


def teams(db: Session, membership) -> list[tuple[int, bool]]:
    """[(department_id, is_head)] for a membership, main department first."""
    from app.models.access_model import MembershipDepartmentModel
    rows = (db.query(MembershipDepartmentModel).filter_by(membership_id=membership.id)
            .order_by(MembershipDepartmentModel.id).all())
    if rows:
        out = [(r.department_id, bool(r.is_head)) for r in rows]
        main = membership.department_id
        out.sort(key=lambda item: item[0] != main)
        return out
    return [(membership.department_id, bool(membership.is_head))] if membership.department_id else []


def set_teams(db: Session, membership, items: list[tuple[int, bool]]) -> None:
    """Replace a person's departments. The first one becomes their main department."""
    from app.models.access_model import MembershipDepartmentModel
    seen, clean = set(), []
    for department_id, is_head in items:
        if department_id not in seen:
            seen.add(department_id)
            clean.append((department_id, bool(is_head)))
    db.query(MembershipDepartmentModel).filter_by(membership_id=membership.id).delete(synchronize_session=False)
    for department_id, is_head in clean:
        db.add(MembershipDepartmentModel(membership_id=membership.id, department_id=department_id, is_head=is_head))
    membership.department_id = clean[0][0] if clean else None
    membership.is_head = any(head for _, head in clean)
    db.flush()


def department_people(db: Session, workspace_id: int, department_id: int) -> list[tuple[int, bool]]:
    """[(user_id, is_head)] for everyone in a department."""
    out = []
    for m in db.query(MembershipModel).filter_by(workspace_id=workspace_id).all():
        for dep, head in teams(db, m):
            if dep == department_id:
                out.append((m.user_id, head))
    return out


def memberships_for(db: Session, user_id: int) -> list[MembershipModel]:
    return db.query(MembershipModel).filter_by(user_id=user_id).order_by(MembershipModel.id).all()


def load_access(db: Session, user, workspace_id: int | None = None) -> Access:
    """The person's access in workspace_id (from the token), else their first workspace."""
    membership = None
    if workspace_id is not None:
        membership = db.query(MembershipModel).filter_by(user_id=user.id, workspace_id=workspace_id).first()
    if membership is None:
        # The person's first workspace. Nobody is added to a workspace here: someone removed
        # from every workspace has no access until an Admin adds them again.
        mine = memberships_for(db, user.id)
        membership = mine[0] if mine else None
    if membership is None:
        return Access(user_id=user.id, workspace_id=None)
    workspace = db.get(WorkspaceModel, membership.workspace_id)
    role = db.get(RoleModel, membership.role_id)
    mine = teams(db, membership)
    return Access(
        department_ids=frozenset(d for d, _ in mine), head_ids=frozenset(d for d, head in mine if head),
        user_id=user.id, workspace_id=membership.workspace_id,
        role_id=role.id if role else None, role_name=role.name if role else "",
        is_admin=bool(role and role.is_system), is_manager=bool(role and role.is_manager),
        department_id=membership.department_id, is_head=any(head for _, head in mine),
        sees_all=bool(membership.sees_all),
        managers_see_all=bool(workspace and workspace.managers_see_all),
        odoo_enabled=bool(workspace and workspace.odoo_enabled),
        permissions=dict(role.permissions or {}) if role else {},
    )
