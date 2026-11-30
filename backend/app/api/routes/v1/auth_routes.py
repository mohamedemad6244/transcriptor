from fastapi import APIRouter, Depends

from app.controllers.auth_controller import AuthController
from app.core.deps import get_current_user, get_db, require_roles
from app.repositories.user_repository import UserRepository
from app.schemas.auth_schema import (LoginRequestSchema, LoginResponseSchema,
                                     PasswordChangeSchema, ResetRequestSchema, UserCreateSchema,
                                     UserCreatedSchema, UserListResponseSchema, UserResponseSchema,
                                     UserUpdateSchema)

router = APIRouter(prefix="/auth", tags=["Auth"])

controller = AuthController()


@router.post("/login", response_model=LoginResponseSchema)
def login(body: LoginRequestSchema, db=Depends(get_db)):
    return controller.login(db, body.username, body.password)


@router.post("/password-reset-requests")
def request_password_reset(body: ResetRequestSchema, db=Depends(get_db)):
    """Login page "forgot password": no sign-in needed. Admins see the request on the Users page."""
    controller.request_reset(db, body.username)
    return {"ok": True}  # same answer whether or not the user exists


@router.get("/me", response_model=UserResponseSchema)
def me(user=Depends(get_current_user)):
    return user


@router.put("/me/password", response_model=UserResponseSchema)
def change_password(body: PasswordChangeSchema, user=Depends(get_current_user), db=Depends(get_db)):
    return controller.change_password(db, user, body.old_password, body.new_password)


@router.get("/users", response_model=UserListResponseSchema)
def list_users(db=Depends(get_db), _admin=Depends(require_roles("admin"))):
    users = UserRepository.get_all(db)
    return {"count": len(users), "data": users}


@router.post("/users", response_model=UserCreatedSchema)
def create_user(body: UserCreateSchema, db=Depends(get_db), _admin=Depends(require_roles("admin"))):
    return controller.create_user(db, body)


@router.post("/users/{user_id}/reset-password", response_model=UserCreatedSchema)
def reset_password(user_id: int, db=Depends(get_db), _admin=Depends(require_roles("admin"))):
    """New temporary password; the user must change it at the next login."""
    return controller.reset_password(db, user_id)


@router.put("/users/{user_id}", response_model=UserResponseSchema)
def update_user(user_id: int, body: UserUpdateSchema, db=Depends(get_db), actor=Depends(require_roles("admin"))):
    return controller.update_user(db, user_id, body, actor)


@router.delete("/users/{user_id}", response_model=UserResponseSchema)
def delete_user(user_id: int, db=Depends(get_db), actor=Depends(require_roles("admin"))):
    return controller.delete_user(db, user_id, actor)
