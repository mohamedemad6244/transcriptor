from datetime import datetime

from sqlalchemy import Column, DateTime, Integer, String, Text

from app.database.base import Base


class JobModel(Base):
    """A unit of background work (today: transcribing one meeting).

    Lives in the database, so work queued or running when the server stops is picked
    up again at the next start instead of being lost.
    """

    __tablename__ = "jobs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    kind = Column(String, nullable=False, default="transcribe")
    meeting_id = Column(String, nullable=False, index=True)
    status = Column(String, nullable=False, default="queued", index=True)  # queued | running | done | failed
    attempts = Column(Integer, default=0)
    error = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    started_at = Column(DateTime, nullable=True)
    finished_at = Column(DateTime, nullable=True)
