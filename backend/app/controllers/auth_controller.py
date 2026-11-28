from fastapi import HTTPException, status

from app.core.security import create_token, hash_password, verify_password
from app.repositories.user_repository import UserRepository

ROLES = {"admin", "manager", "member"}


class AuthController:

    @staticmethod
    def login(db, username: str, password: str):
        user = UserRepository.get_by_username(db, username.strip())
        if not user or not verify_password(password, user.password_hash):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid username or password")
        if not user.is_active:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="This account is disabled. Contact your admin.")
        return {"token": create_token(user.id, user.username, user.role), "user": user}

    @staticmethod
    def create_user(db, body):
        username = body.username.strip().lower()
        if body.role not in ROLES:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Role must be admin, manager, or member")
        if UserRepository.get_by_username(db, username):
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="That username is already taken")
        return UserRepository.create(
            db,
            username=username,
            display_name=body.display_name.strip() or username,
            password_hash=hash_password(body.password),
            role=body.role,
        )

    @staticmethod
    def update_user(db, user_id: int, body, actor):
        user = UserRepository.get_by_id(db, user_id)
        if not user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
        data = {}
        if body.display_name is not None:
            data["display_name"] = body.display_name.strip() or user.username
        if body.role is not None:
            if body.role not in ROLES:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Role must be admin, manager, or member")
            if user.id == actor.id and body.role != "admin":
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You cannot remove your own admin role")
            data["role"] = body.role
        if body.is_active is not None:
            if user.id == actor.id and not body.is_active:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You cannot deactivate your own account")
            data["is_active"] = body.is_active
        if body.password:
            data["password_hash"] = hash_password(body.password)
        return UserRepository.update(db, user_id, data)

    @staticmethod
    def delete_user(db, user_id: int, actor):
        if user_id == actor.id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You cannot delete your own account")
        user = UserRepository.delete(db, user_id)
        if not user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
        return user

    @staticmethod
    def change_password(db, user, old_password: str, new_password: str):
        if not verify_password(old_password, user.password_hash):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="The current password is wrong")
        return UserRepository.update(db, user.id, {"password_hash": hash_password(new_password)})
