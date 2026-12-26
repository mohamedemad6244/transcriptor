from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, Integer, String, Text

from app.database.base import Base


class InterestModel(Base):
    """A request from the landing page or /contact: a demo, a plan or a question.

    Holds personal data (name, email, phone). It is never written to the logs, and an
    operator can delete a request when the person asks.
    """

    __tablename__ = "interest_requests"

    id = Column(Integer, primary_key=True, autoincrement=True)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    status = Column(String, default="new", index=True)       # new | contacted | closed
    kind = Column(String, nullable=False)                    # demo | plan | question
    plan = Column(String, default="")                        # start | team | company | ""
    name = Column(String, nullable=False)
    email = Column(String, nullable=False)
    company = Column(String, default="")
    phone = Column(String, default="")
    size = Column(String, default="")
    message = Column(Text, default="")
    consent = Column(Boolean, default=False)
    lang = Column(String, default="")
    source = Column(String, default="")
    note = Column(Text, default="")                          # the operator's own note
