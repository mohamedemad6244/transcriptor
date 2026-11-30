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
    return user


def require_roles(*roles: str):
    def checker(user=Depends(get_current_user)):
        if user.role not in roles:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="مش عندك صلاحية للعملية دي")
        return user
    return checker
