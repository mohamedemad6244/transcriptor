from sqlalchemy import Column, Integer, String, Text, UniqueConstraint
from app.database.base import Base


class Connection(Base):
    __tablename__ = "platform_connections"
    id = Column(String, primary_key=True)
    user_id = Column(Integer, nullable=False)
    workspace_id = Column(Integer, nullable=False)
    provider = Column(String, nullable=False)
    credentials = Column(Text, nullable=False)
    auto_since = Column(Integer)
    destination = Column(Text)
    last_check = Column(Integer)
    error = Column(String)
    calendar_snapshot = Column(Text)
    synced_at = Column(Integer)
    __table_args__ = (UniqueConstraint("workspace_id", "user_id", "provider"),)


class OAuthAttempt(Base):
    __tablename__ = "platform_oauth"
    digest = Column(String, primary_key=True)
    owner = Column(String, nullable=False)
    expires = Column(Integer, nullable=False)
    verifier = Column(Text, nullable=False)


class ImportedFile(Base):
    __tablename__ = "platform_imports"
    fingerprint = Column(String, primary_key=True)
    meeting_id = Column(String, nullable=False)


class ImportRequest(Base):
    """One active request per source file. The payload never contains a download URL."""
    __tablename__ = "platform_requests"
    id = Column(String, primary_key=True)
    fingerprint = Column(String, nullable=False, unique=True)
    connection_id = Column(String, index=True, nullable=False)
    payload = Column(Text, nullable=False)
    created = Column(Integer, nullable=False)
    due = Column(Integer, nullable=False, index=True)
    attempts = Column(Integer, nullable=False, default=0)
    state = Column(String, nullable=False, default="queued")
    error = Column(String)
    meeting_id = Column(String)
    automatic = Column(Integer, nullable=False, default=0)
