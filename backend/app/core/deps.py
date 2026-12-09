from fastapi import Depends, Header, HTTPException, Query, status, Request
from sqlalchemy.orm import Session

from app.core.security import decode_token
from app.database.db import SessionLocal
from app.repositories.user_repository import UserRepository


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


PASSWORD_CHANGE_PATHS = {"/auth/me", "/auth/me/password"}
# Reachable without a workspace, so the app can show "ask an Admin to add you".
NO_WORKSPACE_PATHS = {"/auth/me", "/auth/me/password", "/access/me"}


def get_current_user(
    request: Request,
    authorization: str = Header(None),
    token: str = Query(None),  # the <video> player cannot send headers, so media accepts ?token=
    db: Session = Depends(get_db),
):
    raw = None
    if authorization and authorization.startswith("Bearer "):
        raw = authorization[len("Bearer "):]
    elif token:
        raw = token

    payload = decode_token(raw) if raw else None
    if not payload:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="سجّل دخول الأول")

    user = UserRepository.get_by_id(db, int(payload["sub"]))
    if not user or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="الحساب غير متاح")
    from datetime import datetime
    if user.hold_until and user.hold_until > datetime.utcnow():
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="This account is on hold")
    # A temporary password only opens the "choose your password" step.
    if user.must_change_password and request.url.path not in PASSWORD_CHANGE_PATHS:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="password_change_required")
    # Workspace access: the token's workspace, else the person's first one (older tokens have none).
    from app.services.workspace_service import load_access
    ws = payload.get("ws")
    user.access = load_access(db, user, int(ws) if str(ws or "").isdigit() else None)
    if user.access.workspace_id is None and request.url.path not in NO_WORKSPACE_PATHS:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN,
                            detail="You are not in any workspace. Ask an Admin to add you.")
    return user


def require_roles(*roles: str):
    """Older check by role name, read from the workspace role
    (Admin -> admin, a manager role -> manager, any other -> member)."""
    def checker(user=Depends(get_current_user)):
        role = user.role
        access = getattr(user, "access", None)
        if access is not None and access.workspace_id is not None:
            role = "admin" if access.is_admin else ("manager" if access.is_manager else "member")
        if role not in roles:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="مش عندك صلاحية للعملية دي")
        return user
    return checker


def require_perm(action: str):
    """The person must have `action` in their current workspace (Odoo actions also need Odoo on)."""
    def checker(user=Depends(get_current_user)):
        access = getattr(user, "access", None)
        if access is None or not access.has(action):
            from app.services.access_service import ODOO_ACTIONS
            if access is not None and action in ODOO_ACTIONS and not access.odoo_enabled:
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Odoo is turned off for this workspace.")
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have permission for this.")
        return user
    return checker


def require_odoo_on(user=Depends(get_current_user)):
    access = getattr(user, "access", None)
    if access is not None and access.workspace_id is not None and not access.odoo_enabled:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Odoo is turned off for this workspace.")
    return user


def is_instance_admin(user) -> bool:
    """Admin of the first workspace: the one that owns this server. Server-wide settings
    (AI keys and models, Langfuse, prices, glossary, the Odoo connection) belong to it."""
    access = getattr(user, "access", None)
    if access is None or not access.is_admin or access.workspace_id is None:
        return False
    from app.database.db import SessionLocal
    from app.models.access_model import WorkspaceModel
    db = SessionLocal()
    try:
        first = db.query(WorkspaceModel.id).order_by(WorkspaceModel.id).first()
    finally:
        db.close()
    return first is not None and first[0] == access.workspace_id


def require_instance_admin(user=Depends(get_current_user)):
    if not is_instance_admin(user):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN,
                            detail="Only an Admin of the main workspace can change server-wide settings.")
    return user
