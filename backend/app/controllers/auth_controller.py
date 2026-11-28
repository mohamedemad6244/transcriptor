from fastapi import HTTPException, status

from app.core.security import create_token, hash_password, verify_password
from app.repositories.user_repository import UserRepository

ROLES = {"admin", "manager", "member"}


class AuthController:

    @staticmethod
    def login(db, username: str, password: str):
        user = UserRepository.get_by_username(db, username.strip())
        if not user or not verify_password(password, user.password_hash):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="اسم المستخدم أو كلمة السر غلط")
        if not user.is_active:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="الحساب متوقف. كلم الأدمن.")
        return {"token": create_token(user.id, user.username, user.role), "user": user}

    @staticmethod
    def create_user(db, body):
        username = body.username.strip().lower()
        if body.role not in ROLES:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="الدور لازم يكون admin أو manager أو member")
        if UserRepository.get_by_username(db, username):
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="اسم المستخدم ده موجود")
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
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="المستخدم مش موجود")
        data = {}
        if body.display_name is not None:
            data["display_name"] = body.display_name.strip() or user.username
        if body.role is not None:
            if body.role not in ROLES:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="الدور لازم يكون admin أو manager أو member")
            if user.id == actor.id and body.role != "admin":
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="مينفعش تشيل صلاحية الأدمن من نفسك")
            data["role"] = body.role
        if body.is_active is not None:
            if user.id == actor.id and not body.is_active:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="مينفعش توقف حسابك")
            data["is_active"] = body.is_active
        if body.password:
            data["password_hash"] = hash_password(body.password)
        return UserRepository.update(db, user_id, data)

    @staticmethod
    def delete_user(db, user_id: int, actor):
        if user_id == actor.id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="مينفعش تمسح حسابك")
        user = UserRepository.delete(db, user_id)
        if not user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="المستخدم مش موجود")
        return user

    @staticmethod
    def change_password(db, user, old_password: str, new_password: str):
        if not verify_password(old_password, user.password_hash):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="كلمة السر الحالية غلط")
        return UserRepository.update(db, user.id, {"password_hash": hash_password(new_password)})
