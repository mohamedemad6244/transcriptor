import os

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.config import settings
from app.database.base import Base

# Import models to register them with Base.metadata before calling create_all
from app.models.meeting_model import MeetingModel  # noqa: F401
from app.models.settings_model import AppSettingModel  # noqa: F401
from app.models.user_model import UserModel  # noqa: F401

engine = create_engine(
    settings.DATABASE_URL,
    connect_args={"check_same_thread": False}
)

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine
)

# Columns added after v2: (table, column, ddl). create_all never alters existing tables,
# so older databases get the new columns here.
MIGRATIONS = [
    ("meetings", "segments_en", "segments_en JSON"),
    ("meetings", "translate_status", "translate_status VARCHAR DEFAULT '' NOT NULL"),
    ("meetings", "translate_error", "translate_error TEXT"),
    ("meetings", "assignments", "assignments JSON"),
]


def _apply_migrations():
    with engine.connect() as conn:
        for table, column, ddl in MIGRATIONS:
            existing = {row[1] for row in conn.exec_driver_sql(f"PRAGMA table_info({table})")}
            if column not in existing:
                conn.exec_driver_sql(f"ALTER TABLE {table} ADD COLUMN {ddl}")
        conn.commit()


def init_db():
    db_file_path = settings.DATABASE_URL.replace("sqlite:///", "")
    os.makedirs(os.path.dirname(os.path.abspath(db_file_path)), exist_ok=True)
    os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
    Base.metadata.create_all(bind=engine)
    _apply_migrations()

    # Bootstrap the first admin so the app is never locked out.
    from app.core.security import hash_password
    from app.repositories.user_repository import UserRepository

    db = SessionLocal()
    try:
        if UserRepository.count(db) == 0:
            UserRepository.create(
                db,
                username=settings.ADMIN_USERNAME,
                display_name="Admin",
                password_hash=hash_password(settings.ADMIN_PASSWORD),
                role="admin",
            )
    finally:
        db.close()
