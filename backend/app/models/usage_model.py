from datetime import datetime

from sqlalchemy import Column, DateTime, Float, Integer, String

from app.database.base import Base


class UsageLogModel(Base):
    """One row per paid model call, so the dashboard can show what the month cost.

    Only quantities are stored (tokens, audio seconds). Cost is computed when it is
    shown, from the prices in settings, so changing a price fixes past months too.
    """

    __tablename__ = "usage_log"

    id = Column(Integer, primary_key=True, autoincrement=True)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)
    kind = Column(String, nullable=False)          # "llm" | "transcribe"
    model = Column(String, default="")
    meeting_id = Column(String, nullable=True, index=True)
    input_tokens = Column(Integer, default=0)
    output_tokens = Column(Integer, default=0)
    audio_seconds = Column(Float, default=0.0)
