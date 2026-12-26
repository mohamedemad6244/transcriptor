from sqlalchemy import Column, Integer, String, Text, UniqueConstraint
from app.database.base import Base


class Connection(Base):
    __tablename__ = "platform_connections"
    id = Column(String, primary_key=True)
    user_id = Column(Integer, nullable=False)
    workspace_id = Column(Integer, nullable=False)
    provider = Column(String, nullable=False)
    credentials = Column(Text, nullable=False)
    # Left from recording imports, which were removed. Kept so old databases still load.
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
