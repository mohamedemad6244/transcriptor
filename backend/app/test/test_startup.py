import pytest

from app.core.config import Settings, check_security, insecure_defaults
from app.database.db import SessionLocal, init_db, recover_interrupted_meetings
from app.repositories.meeting_repository import MeetingRepository


def test_production_refuses_default_secrets():
    current = Settings(APP_ENV="production", JWT_SECRET="change-me-in-production", ADMIN_PASSWORD="admin123")
    assert insecure_defaults(current) == ["JWT_SECRET", "ADMIN_PASSWORD"]
    with pytest.raises(RuntimeError, match="Refusing to start in production"):
        check_security(current)


def test_development_only_warns():
    check_security(Settings(APP_ENV="development", JWT_SECRET="change-me-in-production"))


def test_production_with_real_secrets_starts():
    check_security(Settings(APP_ENV="production", JWT_SECRET="x" * 40, ADMIN_PASSWORD="s3cret-pass"))


def test_interrupted_meetings_are_marked_failed(tmp_path):
    init_db()
    db = SessionLocal()
    MeetingRepository.create_meeting(db, id="stuck1", title="t", filename="t.mp3",
                                     media_path=str(tmp_path / "t.mp3"), status="transcribing")
    MeetingRepository.create_meeting(db, id="done1", title="t", filename="t.mp3",
                                     media_path=str(tmp_path / "t.mp3"), status="transcribed")
    db.close()

    assert recover_interrupted_meetings() >= 1

    db = SessionLocal()
    assert MeetingRepository.get_meeting_by_id(db, "stuck1").status == "failed"
    assert "Retry" in MeetingRepository.get_meeting_by_id(db, "stuck1").error
    assert MeetingRepository.get_meeting_by_id(db, "done1").status == "transcribed"
    db.close()


def test_rows_from_before_new_columns_still_load(tmp_path):
    """Columns added by ALTER TABLE are NULL on old rows; the API must still return them."""
    from sqlalchemy import text
    from app.database.db import engine
    from app.schemas.meeting_schema import MeetingResponseSchema
    init_db()
    db = SessionLocal()
    MeetingRepository.create_meeting(db, id="oldrow1", title="t", filename="a.mp3", media_path="a.mp3", status="transcribed")
    db.close()
    with engine.begin() as conn:
        conn.execute(text("UPDATE meetings SET tags = NULL, chat = NULL, assignments = NULL WHERE id = 'oldrow1'"))

    db = SessionLocal()
    MeetingResponseSchema.model_validate(MeetingRepository.get_meeting_by_id(db, "oldrow1"))  # tolerant schema
    db.close()

    init_db()  # the startup backfill fixes the data itself
    with engine.begin() as conn:
        assert conn.execute(text("SELECT tags FROM meetings WHERE id = 'oldrow1'")).scalar() == "[]"
