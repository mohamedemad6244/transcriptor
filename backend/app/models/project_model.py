from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, Integer, String

from app.database.base import Base


class ProjectModel(Base):
    """A client or project that meetings belong to."""

    __tablename__ = "projects"

    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String, nullable=False)
    client = Column(String, default="")
    color = Column(String, default="indigo")
    # tasks from this project's meetings go to this Odoo project by default
    odoo_project_id = Column(Integer, nullable=True)
    odoo_project_name = Column(String, default="")
    workspace_id = Column(Integer, nullable=True, index=True)
    department_id = Column(Integer, nullable=True, index=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class ShareLinkModel(Base):
    """A read-only public link to one meeting's summary (and optionally its transcript)."""

    __tablename__ = "share_links"

    token = Column(String, primary_key=True)
    meeting_id = Column(String, nullable=False, index=True)
    created_by = Column(String, default="")
    created_at = Column(DateTime, default=datetime.utcnow)
    expires_at = Column(DateTime, nullable=True)
    revoked = Column(Boolean, default=False)
    include_transcript = Column(Boolean, default=False)
