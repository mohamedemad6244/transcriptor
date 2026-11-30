import secrets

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
        password = (body.password or "").strip()
        if password and len(password) < 6:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Password must be at least 6 characters")
        temporary = password or AuthController.temporary_password()
        user = UserRepository.create(
            db,
            username=username,
            display_name=body.display_name.strip() or username,
            password_hash=hash_password(temporary),
            role=body.role,
            must_change_password=True,
            odoo_user_id=body.odoo_user_id or None,
            odoo_user_name=(body.odoo_user_name or "").strip() if body.odoo_user_id else "",
        )
        user.temporary_password = temporary
        return user

    @staticmethod
    def temporary_password() -> str:
        # readable: no 0/O/1/l confusion, 10 characters
        alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789"
        return "".join(secrets.choice(alphabet) for _ in range(10))

    @staticmethod
    def request_reset(db, username: str) -> None:
        """Mark that this user asked for a new password. Silent when the user does not
        exist, so the login page cannot be used to find out which usernames exist."""
        from datetime import datetime
        user = UserRepository.get_by_username(db, (username or "").strip().lower())
        if user and user.is_active:
            UserRepository.update(db, user.id, {"reset_requested_at": datetime.utcnow()})

    @staticmethod
    def reset_password(db, user_id: int):
        user = UserRepository.get_by_id(db, user_id)
        if not user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="المستخدم مش موجود")
        temporary = AuthController.temporary_password()
        user = UserRepository.update(db, user_id, {"password_hash": hash_password(temporary), "must_change_password": True,
                                                   "reset_requested_at": None})
        user.temporary_password = temporary
        return user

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
            data["reset_requested_at"] = None  # the admin answered the request
        if body.clear_odoo_user:
            data["odoo_user_id"], data["odoo_user_name"] = None, ""
        elif body.odoo_user_id:
            data["odoo_user_id"] = body.odoo_user_id
            data["odoo_user_name"] = (body.odoo_user_name or "").strip()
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
        if verify_password(new_password, user.password_hash):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Choose a password different from the temporary one")
        return UserRepository.update(db, user.id, {"password_hash": hash_password(new_password), "must_change_password": False})
