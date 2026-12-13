"""Export verified S3 media referenced by a completed SQLite snapshot."""
import sqlite3
import sys
import tarfile
import shutil
import tempfile
from pathlib import Path
from types import SimpleNamespace
from app.services.media_store import materialize, key_for


def backup(snapshot, destination):
    db = sqlite3.connect(Path(snapshot).resolve().as_uri() + "?mode=ro", uri=True)
    try:
        if not any(row[1] == "media_sha256" for row in db.execute("PRAGMA table_info(meetings)")):
            return
        rows = db.execute("SELECT id, workspace_id, media_path, media_sha256 FROM meetings "
                          "WHERE media_path LIKE 's3://%'").fetchall()
    finally:
        db.close()
    if not rows:
        return
    temp = destination.with_suffix(".partial")
    try:
        with tarfile.open(temp, "w") as archive:
            for mid, workspace, uri, sha in rows:
                row = SimpleNamespace(id=mid, workspace_id=workspace, media_path=uri, media_sha256=sha)
                with materialize(row) as path:
                    archive.add(path, arcname=key_for(row))
        temp.replace(destination)
    finally:
        temp.unlink(missing_ok=True)


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as folder:
        snapshot = Path(folder) / "snapshot.db"
        archive = Path(folder) / "objects.tar"
        with snapshot.open("wb") as out:
            shutil.copyfileobj(sys.stdin.buffer, out)
        backup(snapshot, archive)
        if archive.exists():
            with archive.open("rb") as src:
                shutil.copyfileobj(src, sys.stdout.buffer)
