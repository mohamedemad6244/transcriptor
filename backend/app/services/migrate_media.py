"""Offline, non-destructive migration of existing MeetScribe recordings to S3."""
import argparse
import hashlib
from pathlib import Path
from types import SimpleNamespace

from app.core.config import settings
from app.database.db import SessionLocal
from app.models.meeting_model import MeetingModel
from app.services import media_store


def migrate(db, meeting, apply=False):
    if meeting.media_path.startswith("s3://"):
        return "already on S3"
    path = Path(meeting.media_path)
    folder = Path(settings.UPLOAD_DIR).resolve() / meeting.id
    ext = path.suffix.lower()
    key = media_store.object_key(meeting.workspace_id, meeting.id, ext)
    if path.resolve() != folder / ("media" + ext) or not path.is_file():
        raise ValueError("Recording missing or outside expected meeting directory")
    if meeting.status in ("uploaded", "transcribing"):
        raise ValueError("Meeting is still processing")
    if not apply:
        return "eligible"
    from botocore.exceptions import ClientError
    try:
        media_store.client().head_object(Bucket=settings.S3_BUCKET, Key=key)
    except ClientError as exc:
        if exc.response["ResponseMetadata"]["HTTPStatusCode"] != 404:
            raise
    else:
        raise ValueError("Destination already exists. Inspect it before retrying.")
    with path.open("rb") as src:
        digest = hashlib.file_digest(src, "sha256").hexdigest()
        if meeting.media_sha256 and meeting.media_sha256 != digest:
            raise ValueError("Source checksum mismatch")
        result = media_store.save(src, meeting.workspace_id, meeting.id, ext, backend="s3")
    candidate = SimpleNamespace(id=meeting.id, workspace_id=meeting.workspace_id, **result)
    with media_store.materialize(candidate) as copy:
        if copy.stat().st_size != path.stat().st_size or digest != result["media_sha256"]:
            raise ValueError("Verification failed")
    changed = db.query(MeetingModel).filter_by(id=meeting.id, media_path=meeting.media_path).update(result)
    if changed != 1:
        db.rollback()
        raise ValueError("Meeting changed during migration")
    db.commit()
    return "verified and migrated"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="Write to storage and update verified database rows")
    parser.add_argument("--workspace", required=True, type=int)
    args = parser.parse_args()
    with SessionLocal() as db:
        rows = db.query(MeetingModel).filter_by(workspace_id=args.workspace).all()
        for row in rows:
            print(row.id, migrate(db, row, args.apply))
