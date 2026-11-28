from sqlalchemy import Column, String, Text

from app.database.base import Base


class AppSettingModel(Base):
    """Simple key/value store for admin-managed config (Odoo connection)."""

    __tablename__ = "app_settings"

    key = Column(String, primary_key=True)
    value = Column(Text, default="")
