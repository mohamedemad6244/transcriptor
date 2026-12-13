from sqlalchemy import Boolean, Column, DateTime, Integer, String, Text

from app.database.base import Base


class BotSessionModel(Base):
    """One recording bot sent to one online meeting.

    state: queued -> joining -> waiting (asked to join) -> recording -> processing -> done
           or failed / stopped at any point.
    """
    __tablename__ = "bot_sessions"
    id = Column(String, primary_key=True)
    workspace_id = Column(Integer, nullable=False, index=True)
    user_id = Column(Integer, nullable=False, index=True)
    platform = Column(String, nullable=False)
    link = Column(Text, nullable=False)
    title = Column(String, default="")
    project_id = Column(Integer, nullable=True)
    department_id = Column(Integer, nullable=True)
    diarize = Column(Boolean, default=False)
    state = Column(String, nullable=False, default="queued", index=True)
    error = Column(String, nullable=True)
    meeting_id = Column(String, nullable=True)
    created_at = Column(DateTime, nullable=False)
    started_at = Column(DateTime, nullable=True)
    ended_at = Column(DateTime, nullable=True)
