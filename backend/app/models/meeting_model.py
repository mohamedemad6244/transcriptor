from datetime import datetime

from sqlalchemy import JSON, Boolean, Column, DateTime, Float, Integer, String, Text

from app.database.base import Base


class MeetingModel(Base):
    __tablename__ = "meetings"

    id = Column(String, primary_key=True)

    title = Column(String, nullable=False)
    filename = Column(String, nullable=False)
    media_path = Column(String, nullable=False)
    context = Column(Text, default="")

    # uploaded -> transcribing -> transcribed -> failed
    status = Column(String, nullable=False, default="uploaded", index=True)
    error = Column(Text, nullable=True)
    progress_done = Column(Integer, default=0)
    progress_total = Column(Integer, default=0)

    duration = Column(Float, nullable=True)
    has_video = Column(Boolean, default=False)

    segments = Column(JSON, default=list)         # [{start, end, text}] original (Arabic)
    segments_en = Column(JSON, nullable=True)     # [{start, end, text}] English translation
    translate_status = Column(String, nullable=False, default="")  # "" | translating | done | failed
    translate_error = Column(Text, nullable=True)

    notes = Column(Text, default="")
    summary = Column(JSON, nullable=True)
    analysis = Column(JSON, nullable=True)
    chat = Column(JSON, default=list)             # [{role, text}]
    project_id = Column(Integer, nullable=True, index=True)
    owner_id = Column(Integer, nullable=True, index=True)  # user who uploaded it
    diarize = Column(Boolean, default=False)  # transcribe with speaker labels
    tags = Column(JSON, default=list)
    assignments = Column(JSON, default=list)      # [{task, odoo_task_id, odoo_task_url, assignee_name, assigned_by, assigned_at}]

    created_at = Column(DateTime, default=datetime.utcnow)
