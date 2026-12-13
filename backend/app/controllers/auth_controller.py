import secrets

from fastapi import HTTPException, status

from app.core.security import create_token, hash_password, verify_password
from app.repositories.user_repository import UserRepository

ROLES = {"admin", "manager", "member"}


class AuthController:

    @staticmethod
    def login(db, username: str, password: str, workspace: str = ""):
        from app.models.user_model import UserModel
        from app.services.workspace_service import account_in, find_workspace, memberships_for
        name = username.strip().lower()
        wrong = HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Wrong workspace, username or password.")
        if workspace.strip():
            # same answer for an unknown workspace, a stranger and a wrong password, so nothing can be probed
            spaces = find_workspace(db, workspace)
            user, ws_id = None, None
            for ws in spaces:
                user, ws_id = account_in(db, ws.id, name), ws.id
                if user:
                    break
            if not user or not verify_password(password, user.password_hash):
                raise wrong
            mine = [m for m in memberships_for(db, user.id) if m.workspace_id == ws_id]
            if not mine:
                raise wrong
        else:
            found = db.query(UserModel).filter(UserModel.username == name).all()
            if len(found) > 1:
                raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED,
                                    detail="Type your workspace ID to sign in.")
            user = found[0] if found else None
            if not user or not verify_password(password, user.password_hash):
                raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="اسم المستخدم أو كلمة السر غلط")
            mine = memberships_for(db, user.id)
        AuthController.check_can_sign_in(user)
        from datetime import datetime
        user = UserRepository.update(db, user.id, {"last_login_at": datetime.utcnow()})
        return {"token": create_token(user.id, user.username, user.role, mine[0].workspace_id if mine else None),
                "user": user}

    @staticmethod
    def check_can_sign_in(user) -> None:
        """Blocked and on-hold accounts cannot sign in or use an existing session."""
        from datetime import datetime
        reason = f" ({user.status_reason})" if user.status_reason else ""
        if not user.is_active:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=f"This account is blocked{reason}. Contact your admin.")
        if user.hold_until and user.hold_until > datetime.utcnow():
            until = user.hold_until.strftime("%Y-%m-%d %H:%M")
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN,
                                detail=f"This account is on hold until {until} UTC{reason}.")

    @staticmethod
    def create_user(db, body, workspace_id: int | None = None):
        username = body.username.strip().lower()
        if body.role not in ROLES:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="الدور لازم يكون admin أو manager أو member")
        from app.services.workspace_service import username_taken
        if (username_taken(db, workspace_id, username) if workspace_id is not None
                else UserRepository.get_by_username(db, username)):
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="اسم المستخدم ده موجود")
        password = (body.password or "").strip()
        if password and len(password) < 6:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Password must be at least 6 characters")
        temporary = password or AuthController.temporary_password()
        user = UserRepository.create(
            db,
            username=username,
            workspace_id=workspace_id,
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
    def request_reset(db, username: str, workspace: str = "") -> None:
        """Mark that this user asked for a new password. Silent when the user does not
        exist, so the login page cannot be used to find out which usernames exist."""
        from datetime import datetime
        from app.models.user_model import UserModel
        from app.services.workspace_service import account_in, find_workspace
        name = (username or "").strip().lower()
        if workspace.strip():
            user = next((u for u in (account_in(db, w.id, name) for w in find_workspace(db, workspace)) if u), None)
        else:
            found = db.query(UserModel).filter(UserModel.username == name).all()
            user = found[0] if len(found) == 1 else None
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
    def set_status(db, user_id: int, body, actor):
        """hold (until a date), block (until unblocked) or activate."""
        from datetime import datetime
        user = UserRepository.get_by_id(db, user_id)
        if not user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="المستخدم مش موجود")
        if user.id == actor.id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You cannot hold or block your own account")
        reason = (body.reason or "").strip()[:300]
        if body.action == "hold":
            until = body.until.replace(tzinfo=None) if body.until else None
            if not until or until <= datetime.utcnow():
                raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Choose a date in the future")
            data = {"hold_until": until, "status_reason": reason, "is_active": True}
        elif body.action == "block":
            data = {"is_active": False, "hold_until": None, "status_reason": reason}
        elif body.action == "activate":
            data = {"is_active": True, "hold_until": None, "status_reason": ""}
        else:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="action must be hold, block or activate")
        return UserRepository.update(db, user_id, data)

    @staticmethod
    def delete_user(db, user_id: int, actor):
        if user_id == actor.id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="مينفعش تمسح حسابك")
        # keep their meetings: they move to the admin who removes the account
        from app.models.integration_model import Connection, OAuthAttempt
        db.query(Connection).filter_by(user_id=user_id).delete()
        db.query(OAuthAttempt).filter(OAuthAttempt.owner.like(f"%:{user_id}:%")).delete(synchronize_session=False)
        from app.models.meeting_model import MeetingModel
        db.query(MeetingModel).filter(MeetingModel.owner_id == user_id).update({"owner_id": actor.id})
        db.commit()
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
