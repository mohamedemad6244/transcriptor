from fastapi import APIRouter, Depends

from app.controllers.auth_controller import AuthController
from app.core.deps import get_current_user, get_db, require_perm, require_roles
from app.repositories.user_repository import UserRepository
from fastapi import HTTPException, status

from app.schemas.auth_schema import (LoginRequestSchema, LoginResponseSchema, OdooKeySchema,
                                     PasswordChangeSchema, ResetRequestSchema, UserCreateSchema, UserStatusSchema,
                                     UserCreatedSchema, UserListResponseSchema, UserResponseSchema,
                                     UserUpdateSchema)
from app.schemas.response_docs import OkDoc, UserHistoryDoc, docs

router = APIRouter(prefix="/auth", tags=["Auth"])

controller = AuthController()


@router.post("/login", response_model=LoginResponseSchema)
def login(body: LoginRequestSchema, db=Depends(get_db)):
    return controller.login(db, body.username, body.password, body.workspace)


@router.post("/password-reset-requests", responses=docs(OkDoc))
def request_password_reset(body: ResetRequestSchema, db=Depends(get_db)):
    """Login page "forgot password": no sign-in needed. Admins see the request on the Users page."""
    controller.request_reset(db, body.username, body.workspace)
    return {"ok": True}  # same answer whether or not the user exists


@router.get("/me", response_model=UserResponseSchema)
def me(user=Depends(get_current_user)):
    return user


@router.put("/me/password", response_model=UserResponseSchema)
def change_password(body: PasswordChangeSchema, user=Depends(get_current_user), db=Depends(get_db)):
    return controller.change_password(db, user, body.old_password, body.new_password)


@router.put("/me/odoo-key", response_model=UserResponseSchema)
def save_my_odoo_key(body: OdooKeySchema, user=Depends(get_current_user), db=Depends(get_db)):
    """Optional: my own Odoo login + API key. Checked against Odoo before it is saved."""
    from app.controllers.odoo_controller import OdooController
    if not body.login.strip() or not body.api_key.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Enter your Odoo login and API key.")
    try:
        return OdooController.save_personal_key(db, user, body.login, body.api_key)
    except Exception as error:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(error))


@router.delete("/me/odoo-key", response_model=UserResponseSchema)
def remove_my_odoo_key(user=Depends(get_current_user), db=Depends(get_db)):
    from app.controllers.odoo_controller import OdooController
    return OdooController.remove_personal_key(db, user)


def _in_my_workspace(db, user_id: int, actor, account: bool = False):
    """404 unless the account belongs to the actor's current workspace.

    account=True is for changes to the account itself (password, hold/block, edit, delete):
    those also need the person to be in no other workspace, unless the actor is an Admin of
    the main workspace. Otherwise one workspace's Admin could take over another's people."""
    from app.core.deps import is_instance_admin
    from app.models.access_model import MembershipModel
    access = getattr(actor, "access", None)
    if access is None or access.workspace_id is None or not db.query(MembershipModel).filter_by(
            user_id=user_id, workspace_id=access.workspace_id).first():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    if account and user_id != actor.id and not is_instance_admin(actor) and db.query(MembershipModel).filter(
            MembershipModel.user_id == user_id, MembershipModel.workspace_id != access.workspace_id).count():
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN,
                            detail="This person is also in another workspace. Only an Admin of the main workspace can change their account.")


@router.get("/users", response_model=UserListResponseSchema)
def list_users(db=Depends(get_db), _admin=Depends(require_perm("team.manage"))):
    """Accounts in the current workspace only."""
    from app.models.access_model import MembershipModel
    ids = {m.user_id for m in db.query(MembershipModel).filter_by(workspace_id=_admin.access.workspace_id)}
    users = [u for u in UserRepository.get_all(db) if u.id in ids]
    return {"count": len(users), "data": users}


@router.post("/users", response_model=UserCreatedSchema)
def create_user(body: UserCreateSchema, db=Depends(get_db), _admin=Depends(require_perm("team.manage"))):
    access = getattr(_admin, "access", None)
    user = controller.create_user(db, body, access.workspace_id if access is not None else None)
    _join_actor_workspace(db, user, _admin)
    return user


def _join_actor_workspace(db, user, actor):
    """A new account joins the workspace of the admin who created it, with the matching role."""
    from app.services.workspace_service import join_workspace
    access = getattr(actor, "access", None)
    if access is not None and access.workspace_id is not None:
        join_workspace(db, user, access.workspace_id)


@router.post("/users/{user_id}/reset-password", response_model=UserCreatedSchema)
def reset_password(user_id: int, db=Depends(get_db), _admin=Depends(require_perm("team.manage"))):
    _in_my_workspace(db, user_id, _admin, account=True)
    """New temporary password; the user must change it at the next login."""
    return controller.reset_password(db, user_id)


@router.post("/users/{user_id}/status", response_model=UserResponseSchema)
def set_user_status(user_id: int, body: UserStatusSchema, db=Depends(get_db), actor=Depends(require_perm("team.manage"))):
    _in_my_workspace(db, user_id, actor, account=True)
    """Hold (until a date), block or reactivate an account."""
    return controller.set_status(db, user_id, body, actor)


@router.get("/users/{user_id}/history", responses=docs(UserHistoryDoc))
def user_history(user_id: int, db=Depends(get_db), _admin=Depends(require_perm("team.manage"))):
    _in_my_workspace(db, user_id, _admin)
    """A user's meetings and the action items from them, for the user page."""
    from fastapi import HTTPException, status
    from app.models.meeting_model import MeetingModel
    from app.services.dashboard_service import list_item
    from app.services.task_service import finder
    user = UserRepository.get_by_id(db, user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    meetings = (db.query(MeetingModel).filter(MeetingModel.owner_id == user_id)
                .order_by(MeetingModel.created_at.desc()).all())
    tasks = []
    for meeting in meetings:
        find = finder(meeting.assignments)
        for action in (meeting.summary or {}).get("action_items") or []:
            record = find(action)
            tasks.append({
                "task_id": action.get("id", ""), "meeting_id": meeting.id, "meeting_title": meeting.title, "task": action.get("task", ""),
                "owner": action.get("owner"), "due": action.get("due"), "time": action.get("time"),
                "assigned": bool(record), "odoo_task_url": (record or {}).get("odoo_task_url"),
                "assignee_name": (record or {}).get("assignee_name"), "deadline": (record or {}).get("deadline"),
            })
    # tasks sent to this person in Odoo, from anyone's meetings
    assigned_to_them = []
    if user.odoo_user_name:
        for meeting in db.query(MeetingModel).all():
            for record in meeting.assignments or []:
                if record.get("assignee_name") == user.odoo_user_name:
                    assigned_to_them.append({
                        "meeting_id": meeting.id, "meeting_title": meeting.title, "task": record.get("task", ""),
                        "odoo_task_url": record.get("odoo_task_url"), "deadline": record.get("deadline"),
                        "assigned_by": record.get("assigned_by"), "assigned_at": record.get("assigned_at"),
                    })
    return {
        "stats": {
            "meetings": len(meetings),
            "minutes": round(sum(m.duration or 0 for m in meetings) / 60, 1),
            "action_items": len(tasks),
            "sent_to_odoo": sum(1 for t in tasks if t["assigned"]),
            "assigned_to_them": len(assigned_to_them),
        },
        "meetings": [list_item(m) for m in meetings],
        "tasks": tasks,
        "assigned_to_them": assigned_to_them,
    }


@router.put("/users/{user_id}", response_model=UserResponseSchema)
def update_user(user_id: int, body: UserUpdateSchema, db=Depends(get_db), actor=Depends(require_perm("team.manage"))):
    _in_my_workspace(db, user_id, actor, account=True)
    user = controller.update_user(db, user_id, body, actor)
    if body.role is not None:
        _join_actor_workspace(db, user, actor)
    return user


@router.delete("/users/{user_id}", response_model=UserResponseSchema)
def delete_user(user_id: int, db=Depends(get_db), actor=Depends(require_perm("team.manage"))):
    _in_my_workspace(db, user_id, actor, account=True)
    from app.models.access_model import MembershipModel
    if db.query(MembershipModel).filter(MembershipModel.user_id == user_id,
                                        MembershipModel.workspace_id != actor.access.workspace_id).count():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT,
                            detail="This person is also in another workspace. Remove them from this workspace in Team → People instead.")
    from app.api.routes.v1.access_routes import _is_owner
    if _is_owner(db, actor.access.workspace_id, user_id):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT,
                            detail="This person owns the workspace. Move ownership first (Settings → Workspace).")
    deleted = controller.delete_user(db, user_id, actor)
    db.query(MembershipModel).filter_by(user_id=user_id).delete()
    db.commit()
    return deleted
