from pathlib import Path
from types import SimpleNamespace
import pytest

from app.core.config import settings
from app.database.db import SessionLocal
from app.models.meeting_model import MeetingModel
from app.services import media_store
from app.services.migrate_media import migrate


def test_reject_unsafe_legacy_paths(tmp_path):
    unsafe = tmp_path / "unrelated.mp4"
    unsafe.write_bytes(b"unrelated")
    with pytest.raises(ValueError, match="outside"):
        migrate(None, SimpleNamespace(id="unsafe",workspace_id=1,media_path=str(unsafe)),True)


def test_verified_multipart_migration_and_rollback(client,monkeypatch):
    moto = pytest.importorskip("moto")
    for name, value in dict(S3_ENDPOINT="https://s3.amazonaws.com", S3_REGION="us-east-1",
                            S3_ACCESS_KEY="fake",S3_SECRET_KEY="fake",S3_BUCKET="test-meetscribe").items():
        monkeypatch.setattr(settings,name,value)
    with moto.mock_aws(), SessionLocal() as db:
        s3=media_store.client()
        s3.create_bucket(Bucket=settings.S3_BUCKET)
        path=Path(settings.UPLOAD_DIR)/"migration1"/"media.mp4"
        path.parent.mkdir(parents=True,exist_ok=True)
        path.write_bytes(b"x" * (9*1024**2))
        row=MeetingModel(id="migration1",workspace_id=7,media_path=str(path),
                         title="test",filename="meeting.mp4",status="transcribed")
        db.add(row)
        db.commit()
        try:
            assert migrate(db,row)=="eligible"
            assert row.media_path==str(path)
            assert migrate(db,row,True)=="verified and migrated"
            assert path.exists() and row.media_path.startswith("s3://")
            assert migrate(db,row,True)=="already on S3"
            with media_store.materialize(row) as result:
                assert result.read_bytes()==path.read_bytes()
            s3.put_object(Bucket=settings.S3_BUCKET,Key=media_store.key_for(row),Body=b"changed")
            with pytest.raises(IOError,match="checksum"):
                with media_store.materialize(row):
                    pytest.fail("A damaged recording should never reach transcription")
        finally:
            db.delete(row)
            db.commit()
