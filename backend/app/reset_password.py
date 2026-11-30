"""Reset a user's password from the server, for when nobody can sign in (e.g. the admin
forgot theirs). Prints a temporary password; the user must choose a new one at login.

Usage, from the backend folder:
    python -m app.reset_password admin
    python -m app.reset_password --list
"""

import sys

from app.controllers.auth_controller import AuthController
from app.core.security import hash_password
from app.database.db import SessionLocal, init_db
from app.repositories.user_repository import UserRepository


def main(argv: list[str]) -> int:
    init_db()
    db = SessionLocal()
    try:
        if not argv or argv[0] in ("-h", "--help"):
            print(__doc__)
            return 1
        if argv[0] == "--list":
            for user in UserRepository.get_all(db):
                print(f"{user.username:20} {user.role:8} {'active' if user.is_active else 'disabled'}")
            return 0

        user = UserRepository.get_by_username(db, argv[0].strip().lower())
        if not user:
            print(f"No user called {argv[0]!r}. See: python -m app.reset_password --list")
            return 2
        temporary = AuthController.temporary_password()
        # also re-enable the account, so a locked-out admin can always get back in
        UserRepository.update(db, user.id, {
            "password_hash": hash_password(temporary), "must_change_password": True, "is_active": True,
        })
        print(f"User:               {user.username}")
        print(f"Temporary password: {temporary}")
        print("Sign in with it; you will be asked to choose a new password.")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
