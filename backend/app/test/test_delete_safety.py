"""Deleting a meeting must only remove UPLOAD_DIR/<meeting id>.

Regression: a meeting whose media_path was relative ("a.mp3") made delete run
shutil.rmtree(".") and wiped the working directory.
"""

import os
import tempfile
from pathlib import Path

from app.core.config import settings
from app.database.db import SessionLocal
from app.repositories.meeting_repository import MeetingRepository


def test_delete_never_touches_files_outside_the_meeting_folder(client, admin_headers, monkeypatch):
    sandbox = Path(tempfile.mkdtemp(prefix="delete_safety_"))
    monkeypatch.chdir(sandbox)                      # even if the guard failed, only the sandbox is at risk
    keep = sandbox / "keep.txt"
    keep.write_text("must survive")

    db = SessionLocal()
    MeetingRepository.create_meeting(db, id="safetyrel", title="t", filename="a.mp3", media_path="a.mp3",
                                     status="transcribed", segments=[])
    outside = sandbox / "elsewhere"
    outside.mkdir()
    (outside / "media.mp3").write_text("x")
    MeetingRepository.create_meeting(db, id="safetyabs", title="t", filename="a.mp3",
                                     media_path=str(outside / "media.mp3"), status="transcribed", segments=[])
    db.close()

    assert client.delete("/meetings/safetyrel", headers=admin_headers).status_code == 200
    assert client.delete("/meetings/safetyabs", headers=admin_headers).status_code == 200
    assert keep.exists() and (outside / "media.mp3").exists()


def test_delete_removes_the_meetings_own_upload_folder(client, admin_headers):
    folder = Path(settings.UPLOAD_DIR) / "safetyown"
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "media.mp3").write_text("x")
    db = SessionLocal()
    MeetingRepository.create_meeting(db, id="safetyown", title="t", filename="a.mp3",
                                     media_path=str(folder / "media.mp3"), status="transcribed", segments=[])
    db.close()
    assert client.delete("/meetings/safetyown", headers=admin_headers).status_code == 200
    assert not folder.exists()
    assert Path(settings.UPLOAD_DIR).is_dir()       # the uploads folder itself stays
    assert os.getcwd()                              # sanity: still somewhere valid
