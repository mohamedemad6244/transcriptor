"""Workspaces, roles, departments and members of the current workspace."""

from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.core.deps import get_current_user, get_db, is_instance_admin, require_perm
from app.core.security import create_token
from app.models.access_model import DepartmentModel, MembershipModel, RoleModel, WorkspaceModel
from app.models.meeting_model import MeetingModel
from app.models.user_model import UserModel
from app.services import workspace_service
from app.services.access_service import ACTIONS, REACHES, clean_permissions, legacy_role
from app.schemas.response_docs import AccessMeDoc, DeletedDoc, DepartmentDoc, MemberDoc, PermissionCatalogueDoc, RemovedDoc, RoleDoc, WorkspaceCreatedDoc, WorkspaceDoc, WorkspaceTokenDoc, docs

router = APIRouter(tags=["Workspaces and access"])


def _ws(user) -> int:
    access = getattr(user, "access", None)
    if access is None or access.workspace_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You are not in a workspace.")
    return access.workspace_id


def _owner(db, ws: WorkspaceModel):
    """The workspace owner: created_by, or the first Admin when that is not set or has left."""
    from sqlalchemy.orm import object_session
    db = db or object_session(ws)
    admin_roles = [r.id for r in db.query(RoleModel).filter_by(workspace_id=ws.id, is_system=True)]
    members = db.query(MembershipModel).filter(MembershipModel.workspace_id == ws.id,
                                               MembershipModel.role_id.in_(admin_roles)).order_by(MembershipModel.id).all()
    ids = [m.user_id for m in members]
    owner_id = ws.created_by if ws.created_by in ids else (ids[0] if ids else None)
    return db.get(UserModel, owner_id) if owner_id else None


def _workspace_dict(ws: WorkspaceModel, role_name: str = "", db=None) -> dict:
    from app.services.workspace_service import code_for
    owner = _owner(db, ws)
    return {"id": ws.id, "code": ws.code or code_for(ws.id), "name": ws.name, "color": ws.color,
            "owner": {"id": owner.id, "name": owner.display_name or owner.username, "username": owner.username} if owner else None, "odoo_enabled": bool(ws.odoo_enabled),
            "managers_see_all": bool(ws.managers_see_all), "role": role_name}


# ---------- me ----------

@router.get("/access/me", responses=docs(AccessMeDoc))
def access_me(db=Depends(get_db), user=Depends(get_current_user)):
    """My workspaces, the current one, my role, department and what I may do here."""
    access = user.access
    workspaces = []
    for membership in workspace_service.memberships_for(db, user.id):
        ws = db.get(WorkspaceModel, membership.workspace_id)
        role = db.get(RoleModel, membership.role_id)
        if ws:
            workspaces.append(_workspace_dict(ws, role.name if role else ""))
    current = db.get(WorkspaceModel, access.workspace_id) if access.workspace_id else None
    department = db.get(DepartmentModel, access.department_id) if access.department_id else None
    return {
        "workspace": _workspace_dict(current, access.role_name) if current else None,
        "workspaces": workspaces,
        "role": {"id": access.role_id, "name": access.role_name, "is_admin": access.is_admin,
                 "is_manager": access.is_manager},
        "department": {"id": department.id, "name": department.name, "color": department.color} if department else None,
        "departments": [{"id": d.id, "name": d.name, "color": d.color, "is_head": d.id in access.my_heads()}
                        for d in (db.get(DepartmentModel, i) for i in sorted(access.my_departments(),
                                  key=lambda i: i != access.department_id)) if d],
        "is_head": access.is_head,
        "sees_all": access.sees_all,
        "odoo_enabled": access.odoo_enabled,
        # Admin of the main workspace: may change server-wide settings (AI, Langfuse, prices, glossary, Odoo connection).
        "server_admin": is_instance_admin(user),
        "permissions": access.effective() if access.workspace_id is not None else {},
    }


@router.get("/permissions", responses=docs(PermissionCatalogueDoc))
def permission_catalogue(_user=Depends(get_current_user)):
    return {"reaches": list(REACHES),
            "actions": [{"key": k, "group": g, "label": l, "reach": r, "odoo": o} for k, g, l, r, o in ACTIONS]}


# ---------- workspaces ----------

class WorkspaceCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    color: str = "#155dfc"
    with_departments: bool = True


class WorkspaceUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=80)
    color: str | None = None
    odoo_enabled: bool | None = None
    managers_see_all: bool | None = None


def _token_for(user, workspace_id: int) -> dict:
    return {"token": create_token(user.id, user.username, user.role, workspace_id), "workspace_id": workspace_id}


@router.post("/workspaces", responses=docs(WorkspaceCreatedDoc))
def create_workspace(body: WorkspaceCreate, db=Depends(get_db), user=Depends(require_perm("workspace.settings"))):
    """Any Admin of a workspace can create another one; they become its Admin. Odoo starts off."""
    name = body.name.strip()
    if not name:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="The name cannot be empty")
    ws = workspace_service.create_workspace(db, name, body.color, user.id, body.with_departments)
    return {**_workspace_dict(ws, "Admin"), **_token_for(user, ws.id)}


@router.post("/workspaces/{workspace_id}/switch", responses=docs(WorkspaceTokenDoc))
def switch_workspace(workspace_id: int, db=Depends(get_db), user=Depends(get_current_user)):
    membership = db.query(MembershipModel).filter_by(user_id=user.id, workspace_id=workspace_id).first()
    if membership is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")
    return _token_for(user, workspace_id)


@router.put("/workspaces/current", responses=docs(WorkspaceDoc))
def update_workspace(body: WorkspaceUpdate, db=Depends(get_db), user=Depends(require_perm("workspace.settings"))):
    ws = db.get(WorkspaceModel, _ws(user))
    if body.odoo_enabled is not None and not user.access.has("workspace.odoo"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You cannot change the Odoo switch.")
    if body.name is not None and body.name.strip():
        ws.name = body.name.strip()
    if body.color:
        ws.color = body.color
    if body.odoo_enabled is not None:
        ws.odoo_enabled = body.odoo_enabled
    if body.managers_see_all is not None:
        ws.managers_see_all = body.managers_see_all
    db.commit()
    return _workspace_dict(ws, user.access.role_name, db)


class OwnerBody(BaseModel):
    user_id: int


@router.put("/workspaces/current/owner", responses=docs(WorkspaceDoc))
def move_ownership(body: OwnerBody, db=Depends(get_db), user=Depends(require_perm("workspace.settings"))):
    """Any Admin can hand the workspace to another person in it; that person becomes an Admin."""
    if not user.access.is_admin:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only an Admin can move ownership.")
    ws = db.get(WorkspaceModel, _ws(user))
    m = db.query(MembershipModel).filter_by(user_id=body.user_id, workspace_id=ws.id).first()
    target = db.get(UserModel, body.user_id)
    if not m or not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Person not found in this workspace")
    if not target.is_active:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="This account is blocked.")
    admin_role = db.query(RoleModel).filter_by(workspace_id=ws.id, is_system=True).first()
    if admin_role and m.role_id != admin_role.id:
        m.role_id = admin_role.id
        _sync_legacy_role(db, target.id, m.id, admin_role)
    ws.created_by = target.id
    db.commit()
    return _workspace_dict(ws, user.access.role_name, db)


def _is_owner(db, ws_id: int, user_id: int) -> bool:
    owner = _owner(db, db.get(WorkspaceModel, ws_id))
    return bool(owner and owner.id == user_id)


# ---------- roles ----------

class RoleBody(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    description: str = ""
    color: str = "#62748e"
    is_manager: bool = False
    permissions: dict = {}


def _role_dict(db, role: RoleModel) -> dict:
    people = db.query(MembershipModel).filter_by(role_id=role.id).count()
    return {"id": role.id, "name": role.name, "description": role.description or "", "color": role.color,
            "is_system": bool(role.is_system), "is_manager": bool(role.is_manager),
            "permissions": dict(role.permissions or {}), "people": people}


def _role_in_ws(db, role_id: int, ws: int) -> RoleModel:
    role = db.get(RoleModel, role_id)
    if not role or role.workspace_id != ws:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Role not found")
    return role


def _sync_legacy_role(db, user_id: int, membership_id: int, role: RoleModel) -> None:
    """users.role (admin/manager/member) follows the role in the person's first workspace."""
    first = db.query(MembershipModel).filter_by(user_id=user_id).order_by(MembershipModel.id).first()
    if first and first.id == membership_id:
        user = db.get(UserModel, user_id)
        if user:
            user.role = legacy_role(role)


@router.get("/roles", responses=docs(list[RoleDoc]))
def list_roles(db=Depends(get_db), user=Depends(require_perm("team.view"))):
    ws = _ws(user)
    return [_role_dict(db, r) for r in db.query(RoleModel).filter_by(workspace_id=ws).order_by(RoleModel.id)]


@router.post("/roles", responses=docs(RoleDoc))
def create_role(body: RoleBody, db=Depends(get_db), user=Depends(require_perm("roles.manage"))):
    role = RoleModel(workspace_id=_ws(user), name=body.name.strip(), description=body.description.strip(),
                     color=body.color, is_manager=body.is_manager, permissions=clean_permissions(body.permissions),
                     created_at=datetime.utcnow())
    db.add(role)
    db.commit()
    return _role_dict(db, role)


@router.put("/roles/{role_id}", responses=docs(RoleDoc))
def update_role(role_id: int, body: RoleBody, db=Depends(get_db), user=Depends(require_perm("roles.manage"))):
    role = _role_in_ws(db, role_id, _ws(user))
    role.name = body.name.strip() or role.name
    role.description = body.description.strip()
    role.color = body.color
    if not role.is_system:  # the Admin role always keeps everything
        role.is_manager = body.is_manager
        role.permissions = clean_permissions(body.permissions)
        for m in db.query(MembershipModel).filter_by(role_id=role.id).all():
            _sync_legacy_role(db, m.user_id, m.id, role)
    db.commit()
    return _role_dict(db, role)


@router.delete("/roles/{role_id}", responses=docs(DeletedDoc))
def delete_role(role_id: int, move_to: int | None = None, db=Depends(get_db),
                user=Depends(require_perm("roles.manage"))):
    ws = _ws(user)
    role = _role_in_ws(db, role_id, ws)
    if role.is_system:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="The Admin role cannot be deleted.")
    members = db.query(MembershipModel).filter_by(role_id=role.id).all()
    if members:
        if move_to is None:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT,
                                detail=f"{len(members)} people have this role. Choose a role to move them to.")
        target = _role_in_ws(db, move_to, ws)
        for m in members:
            m.role_id = target.id
            _sync_legacy_role(db, m.user_id, m.id, target)
    db.delete(role)
    db.commit()
    return {"deleted": True}


# ---------- departments ----------

class DepartmentBody(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    color: str = "#62748e"


def _department_dict(db, d: DepartmentModel) -> dict:
    members = workspace_service.department_people(db, d.workspace_id, d.id)
    heads = [db.get(UserModel, uid) for uid, head in members if head]
    return {"id": d.id, "name": d.name, "color": d.color, "people": len(members),
            "heads": [{"id": u.id, "name": u.display_name or u.username} for u in heads if u],
            "meetings": db.query(MeetingModel).filter_by(workspace_id=d.workspace_id, department_id=d.id).count(),
            "projects": _department_projects(db, d.id)}


def _department_projects(db, department_id: int) -> list[dict]:
    from app.models.access_model import ProjectDepartmentModel
    from app.models.project_model import ProjectModel
    rows = db.query(ProjectDepartmentModel).filter_by(department_id=department_id).order_by(ProjectDepartmentModel.id)
    return [{"id": p.id, "name": p.name, "color": p.color or "indigo"}
            for p in (db.get(ProjectModel, r.project_id) for r in rows) if p]


def _department_in_ws(db, department_id: int, ws: int) -> DepartmentModel:
    d = db.get(DepartmentModel, department_id)
    if not d or d.workspace_id != ws:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Department not found")
    return d


@router.get("/departments", responses=docs(list[DepartmentDoc]))
def list_departments(db=Depends(get_db), user=Depends(get_current_user)):
    ws = _ws(user)
    return [_department_dict(db, d) for d in
            db.query(DepartmentModel).filter_by(workspace_id=ws).order_by(DepartmentModel.name)]


@router.post("/departments", responses=docs(DepartmentDoc))
def create_department(body: DepartmentBody, db=Depends(get_db), user=Depends(require_perm("roles.manage"))):
    d = DepartmentModel(workspace_id=_ws(user), name=body.name.strip(), color=body.color)
    db.add(d)
    db.commit()
    return _department_dict(db, d)


@router.put("/departments/{department_id}", responses=docs(DepartmentDoc))
def update_department(department_id: int, body: DepartmentBody, db=Depends(get_db),
                      user=Depends(require_perm("roles.manage"))):
    d = _department_in_ws(db, department_id, _ws(user))
    d.name = body.name.strip() or d.name
    d.color = body.color
    db.commit()
    return _department_dict(db, d)


@router.delete("/departments/{department_id}", responses=docs(DeletedDoc))
def delete_department(department_id: int, db=Depends(get_db), user=Depends(require_perm("roles.manage"))):
    ws = _ws(user)
    d = _department_in_ws(db, department_id, ws)
    if workspace_service.department_people(db, ws, d.id):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Move the people in this department first.")
    db.query(MeetingModel).filter_by(workspace_id=ws, department_id=d.id).update({"department_id": None})
    from app.models.access_model import ProjectDepartmentModel
    db.query(ProjectDepartmentModel).filter_by(department_id=d.id).delete(synchronize_session=False)
    db.delete(d)
    db.commit()
    return {"deleted": True}


# ---------- members ----------

class MemberDepartment(BaseModel):
    id: int
    is_head: bool = False


class MemberUpdate(BaseModel):
    role_id: int | None = None
    # Every department of the person; the first is their main one. Replaces what was there.
    departments: list[MemberDepartment] | None = None
    # Older single-department form, still accepted: move to this department / head of the main one.
    department_id: int | None = None
    is_head: bool | None = None
    sees_all: bool | None = None


class MemberAdd(BaseModel):
    username: str
    workspace: str = ""     # their home workspace ID, needed when the username exists in several
    role_id: int
    department_id: int | None = None


def _member_dict(db, m: MembershipModel) -> dict:
    user = db.get(UserModel, m.user_id)
    role = db.get(RoleModel, m.role_id)
    d = db.get(DepartmentModel, m.department_id) if m.department_id else None
    return {"user_id": m.user_id, "username": user.username if user else "",
            "display_name": (user.display_name or user.username) if user else "",
            "is_active": bool(user and user.is_active), "odoo_user_name": (user.odoo_user_name or "") if user else "",
            "role": {"id": role.id, "name": role.name, "color": role.color, "is_system": bool(role.is_system),
                     "is_manager": bool(role.is_manager)} if role else None,
            "department": {"id": d.id, "name": d.name, "color": d.color} if d else None,
            "departments": [{"id": dep.id, "name": dep.name, "color": dep.color, "is_head": head}
                            for dep, head in ((db.get(DepartmentModel, i), h) for i, h in workspace_service.teams(db, m)) if dep],
            "is_head": any(h for _, h in workspace_service.teams(db, m)), "sees_all": bool(m.sees_all)}


@router.get("/members", responses=docs(list[MemberDoc]))
def list_members(db=Depends(get_db), user=Depends(require_perm("team.view"))):
    ws = _ws(user)
    return [_member_dict(db, m) for m in
            db.query(MembershipModel).filter_by(workspace_id=ws).order_by(MembershipModel.id)]


@router.post("/members", responses=docs(MemberDoc))
def add_member(body: MemberAdd, db=Depends(get_db), user=Depends(require_perm("team.manage"))):
    """Add an existing account (from another workspace) to this one."""
    ws = _ws(user)
    name = body.username.strip().lower()
    if body.workspace.strip():
        found = [u for u in (workspace_service.account_in(db, w.id, name)
                             for w in workspace_service.find_workspace(db, body.workspace)) if u]
    else:
        found = db.query(UserModel).filter_by(username=name).all()
    if not found:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No account with this username")
    if len(found) > 1:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT,
                            detail="Several workspaces have this username. Add their workspace ID too.")
    target = found[0]
    if workspace_service.username_taken(db, ws, name, except_user=target.id):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Someone in this workspace already uses this username.")
    if db.query(MembershipModel).filter_by(user_id=target.id, workspace_id=ws).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Already in this workspace")
    role = _role_in_ws(db, body.role_id, ws)
    department = _department_in_ws(db, body.department_id, ws) if body.department_id else None
    m = MembershipModel(user_id=target.id, workspace_id=ws, role_id=role.id,
                        department_id=department.id if department else None)
    db.add(m)
    db.commit()
    return _member_dict(db, m)


def _other_admins(db, ws: int, without_user: int) -> int:
    admin_roles = [r.id for r in db.query(RoleModel).filter_by(workspace_id=ws, is_system=True)]
    return db.query(MembershipModel).filter(MembershipModel.workspace_id == ws,
                                            MembershipModel.role_id.in_(admin_roles),
                                            MembershipModel.user_id != without_user).count()


@router.put("/members/{user_id}", responses=docs(MemberDoc))
def update_member(user_id: int, body: MemberUpdate, db=Depends(get_db), user=Depends(require_perm("team.manage"))):
    ws = _ws(user)
    m = db.query(MembershipModel).filter_by(user_id=user_id, workspace_id=ws).first()
    if not m:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Person not found in this workspace")
    if body.role_id is not None and body.role_id != m.role_id:
        new_role = _role_in_ws(db, body.role_id, ws)
        current = db.get(RoleModel, m.role_id)
        if current and current.is_system and not new_role.is_system and _other_admins(db, ws, user_id) == 0:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST,
                                detail="This is the last Admin. Make someone else Admin first.")
        if current and current.is_system and not new_role.is_system and _is_owner(db, ws, user_id):
            raise HTTPException(status_code=status.HTTP_409_CONFLICT,
                                detail="This person owns the workspace. Move ownership first (Settings → Workspace).")
        m.role_id = new_role.id
        _sync_legacy_role(db, user_id, m.id, new_role)
    if body.departments is not None:
        workspace_service.set_teams(db, m, [(_department_in_ws(db, d.id, ws).id, d.is_head) for d in body.departments])
    else:
        current = workspace_service.teams(db, m)
        if body.department_id is not None:
            target = _department_in_ws(db, body.department_id, ws).id
            head = dict(current).get(target, current[0][1] if current else False)
            current = [(target, head)]  # the old form moves the person to one department
            workspace_service.set_teams(db, m, current)
        if body.is_head is not None:
            current = workspace_service.teams(db, m)
            if current:
                workspace_service.set_teams(db, m, [(current[0][0], body.is_head)] + current[1:])
    if body.sees_all is not None:
        m.sees_all = body.sees_all
    db.commit()
    return _member_dict(db, m)


@router.delete("/members/{user_id}", responses=docs(RemovedDoc))
def remove_member(user_id: int, db=Depends(get_db), user=Depends(require_perm("team.manage"))):
    """Remove a person from this workspace (their account and other workspaces stay)."""
    ws = _ws(user)
    m = db.query(MembershipModel).filter_by(user_id=user_id, workspace_id=ws).first()
    if not m:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Person not found in this workspace")
    role = db.get(RoleModel, m.role_id)
    if role and role.is_system and _other_admins(db, ws, user_id) == 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="This is the last Admin.")
    if _is_owner(db, ws, user_id):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT,
                            detail="This person owns the workspace. Move ownership first (Settings → Workspace).")
    from app.models.integration_model import Connection, OAuthAttempt
    db.query(Connection).filter_by(user_id=user_id, workspace_id=ws).delete()
    db.query(OAuthAttempt).filter(OAuthAttempt.owner.like(f"{ws}:{user_id}:%")).delete(synchronize_session=False)
    db.delete(m)
    db.commit()
    return {"removed": True}
