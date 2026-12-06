"""Encrypt small secrets (personal Odoo API keys) before they go into the database.

The encryption key is derived from JWT_SECRET, which only lives in the server's settings
file. Changing JWT_SECRET makes stored secrets unreadable: users then save their key again.
"""
import base64
import hashlib

from cryptography.fernet import Fernet, InvalidToken

from app.core.config import settings


def _box() -> Fernet:
    digest = hashlib.sha256(("odoo-key:" + settings.JWT_SECRET).encode("utf-8")).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def encrypt(text: str) -> str:
    return _box().encrypt(text.encode("utf-8")).decode("ascii")


def decrypt(token: str) -> str | None:
    """The plain text, or None when it cannot be read (e.g. JWT_SECRET changed)."""
    try:
        return _box().decrypt(token.encode("ascii")).decode("utf-8")
    except (InvalidToken, ValueError):
        return None
