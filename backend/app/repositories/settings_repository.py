from sqlalchemy.orm import Session

from app.models.settings_model import AppSettingModel


class SettingsRepository:
    """Key/value settings (Odoo connection) stored in the database."""

    @staticmethod
    def get(db: Session, key: str, default: str = "") -> str:
        row = db.query(AppSettingModel).filter(AppSettingModel.key == key).first()
        return row.value if row and row.value else default

    @staticmethod
    def set(db: Session, key: str, value: str):
        row = db.query(AppSettingModel).filter(AppSettingModel.key == key).first()
        if row:
            row.value = value
        else:
            row = AppSettingModel(key=key, value=value)
            db.add(row)
        db.commit()
        return row
