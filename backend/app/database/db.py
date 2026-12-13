import os

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.config import settings
from app.database.base import Base

# Import models to register them with Base.metadata before calling create_all
from app.models.meeting_model import MeetingModel  # noqa: F401
from app.models.settings_model import AppSettingModel  # noqa: F401
from app.models.user_model import UserModel  # noqa: F401
from app.models.usage_model import UsageLogModel  # noqa: F401
from app.models.project_model import ProjectModel, ShareLinkModel  # noqa: F401
from app.models.job_model import JobModel  # noqa: F401
from app.models.bot_model import BotSessionModel  # noqa: F401
from app.models.integration_model import Connection, ImportedFile, OAuthAttempt  # noqa: F401
from app.models.access_model import (DepartmentModel, MembershipDepartmentModel, MembershipModel,  # noqa: F401
                                     ProjectDepartmentModel, RoleModel,  # noqa: F401
                                     WorkspaceModel)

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
    ("platform_connections", "calendar_snapshot", "calendar_snapshot TEXT"),
    ("platform_connections", "synced_at", "synced_at INTEGER"),
    ("meetings", "media_bytes", "media_bytes BIGINT"),
    ("meetings", "media_sha256", "media_sha256 VARCHAR"),
    ("meetings", "media_type", "media_type VARCHAR"),
    ("meetings", "segments_en", "segments_en JSON"),
    ("meetings", "translate_status", "translate_status VARCHAR DEFAULT '' NOT NULL"),
    ("meetings", "translate_error", "translate_error TEXT"),
    ("meetings", "assignments", "assignments JSON"),
    ("meetings", "project_id", "project_id INTEGER"),
    ("meetings", "tags", "tags JSON"),
    ("meetings", "owner_id", "owner_id INTEGER"),
    ("meetings", "diarize", "diarize BOOLEAN DEFAULT 0"),
    ("users", "must_change_password", "must_change_password BOOLEAN DEFAULT 0"),
    ("users", "odoo_user_id", "odoo_user_id INTEGER"),
    ("users", "odoo_user_name", "odoo_user_name VARCHAR DEFAULT ''"),
    ("users", "odoo_login", "odoo_login VARCHAR DEFAULT ''"),
    ("users", "odoo_api_key_enc", "odoo_api_key_enc VARCHAR DEFAULT ''"),
    ("users", "reset_requested_at", "reset_requested_at DATETIME"),
    ("users", "hold_until", "hold_until DATETIME"),
    ("users", "status_reason", "status_reason VARCHAR DEFAULT ''"),
    ("users", "last_login_at", "last_login_at DATETIME"),
    ("projects", "odoo_project_id", "odoo_project_id INTEGER"),
    ("projects", "odoo_project_name", "odoo_project_name VARCHAR DEFAULT ''"),
    ("meetings", "workspace_id", "workspace_id INTEGER"),
    ("meetings", "department_id", "department_id INTEGER"),
    ("projects", "workspace_id", "workspace_id INTEGER"),
    ("projects", "department_id", "department_id INTEGER"),
    ("workspaces", "code", "code VARCHAR DEFAULT ''"),
    ("users", "workspace_id", "workspace_id INTEGER"),
]


def _apply_migrations():
    with engine.connect() as conn:
        for table, column, ddl in MIGRATIONS:
            existing = {row[1] for row in conn.exec_driver_sql(f"PRAGMA table_info({table})")}
            if column not in existing:
                conn.exec_driver_sql(f"ALTER TABLE {table} ADD COLUMN {ddl}")
        # ALTER TABLE leaves old rows NULL; list columns must hold a list for the API.
        conn.exec_driver_sql("UPDATE workspaces SET code = 'mts-' || substr('00' || id, -3, 3) "
                             "WHERE (code IS NULL OR code = '') AND id < 1000")
        conn.exec_driver_sql("UPDATE workspaces SET code = 'mts-' || id WHERE code IS NULL OR code = ''")
        # usernames used to be unique server-wide; now only inside a workspace (checked in code)
        unique = conn.exec_driver_sql(
            "SELECT 1 FROM sqlite_master WHERE type='index' AND name='ix_users_username' AND sql LIKE 'CREATE UNIQUE%'").first()
        if unique:
            conn.exec_driver_sql("DROP INDEX ix_users_username")
            conn.exec_driver_sql("CREATE INDEX ix_users_username ON users (username)")
        for column in ("tags", "assignments", "chat", "segments"):
            conn.exec_driver_sql(f"UPDATE meetings SET {column} = '[]' WHERE {column} IS NULL")
        conn.commit()


def recover_interrupted_meetings() -> int:
    """Background work dies with the server process. A meeting left in an in-progress
    state after a restart would spin forever, so mark it failed; the existing Retry
    button starts it again."""
    from app.models.job_model import JobModel
    from app.models.meeting_model import MeetingModel
    db = SessionLocal()
    try:
        queued = {j.meeting_id for j in db.query(JobModel).filter(JobModel.status.in_(["queued", "running"])).all()}
        stuck = [m for m in db.query(MeetingModel).filter(MeetingModel.status.in_(["uploaded", "transcribing"])).all()
                 if m.id not in queued]  # meetings with a queued job will simply run again
        for meeting in stuck:
            meeting.status = "failed"
            meeting.error = "The server restarted while this meeting was being transcribed. Press Retry."
        stuck_translations = db.query(MeetingModel).filter(MeetingModel.translate_status == "translating").all()
        for meeting in stuck_translations:
            meeting.translate_status = "failed"
            meeting.translate_error = "The server restarted during translation. Try again."
        db.commit()
        return len(stuck)
    finally:
        db.close()


def _assign_ownerless_meetings():
    """Meetings uploaded before owners existed go to the first admin (visible to admins
    and managers anyway; members only see what they uploaded)."""
    with engine.connect() as conn:
        admin = conn.exec_driver_sql("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1").scalar()
        if admin is not None:
            conn.exec_driver_sql("UPDATE meetings SET owner_id = ? WHERE owner_id IS NULL", (admin,))
            conn.commit()


def init_db():
    db_file_path = settings.DATABASE_URL.replace("sqlite:///", "")
    os.makedirs(os.path.dirname(os.path.abspath(db_file_path)), exist_ok=True)
    os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
    Base.metadata.create_all(bind=engine)
    _apply_migrations()
    _assign_ownerless_meetings()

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
        # Workspaces, departments and roles: today's data goes into the first workspace.
        from app.services.workspace_service import bootstrap
        bootstrap(db, settings.MEETING_VISIBILITY)
    finally:
        db.close()
