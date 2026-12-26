import io
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from types import SimpleNamespace

import httpx
import pytest
from cryptography.fernet import Fernet

from app.core.config import settings
from app.database.db import SessionLocal
from app.models.integration_model import Connection
from app.models.job_model import JobModel
from app.models.meeting_model import MeetingModel
from app.services import media_store, platforms
from app.test.conftest import create_user


@pytest.fixture
def s3(monkeypatch):
    objects = {}

    class Handler(BaseHTTPRequestHandler):
        def do_PUT(self):
            objects[self.path] = (self.rfile.read(int(self.headers["Content-Length"])),
                                  self.headers["x-amz-meta-sha256"])
            self.send_response(200)
            self.send_header("ETag", '"stub"')
            self.end_headers()

        def do_HEAD(self):
            self.serve(False)

        def do_GET(self):
            self.serve(True)

        def serve(self, body):
            data, sha = objects[self.path]
            if self.headers.get("Range") == "bytes=1-3":
                self.send_response(206)
                self.send_header("Content-Range", f"bytes 1-3/{len(data)}")
                data = data[1:4]
            else:
                self.send_response(200)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("x-amz-meta-sha256", sha)
            self.end_headers()
            if body:
                self.wfile.write(data)

        def do_DELETE(self):
            del objects[self.path]
            self.send_response(204)
            self.end_headers()

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    for k, v in dict(MEDIA_STORAGE="s3", S3_ACCESS_KEY="test", S3_SECRET_KEY="test",
                     S3_BUCKET="mock", S3_ENDPOINT=f"http://127.0.0.1:{server.server_port}").items():
        monkeypatch.setattr(settings, k, v)
    try:
        yield objects
    finally:
        server.shutdown()
        server.server_close()


def test_s3_lifecycle(s3, client, admin_headers, monkeypatch, tmp_path):
    assert not s3
    from app.services.job_queue import get_queue
    monkeypatch.setattr(get_queue(), "enqueue", lambda *a: None)
    r = client.post("/meetings", files={"file": ("test.mp3", b"abcdef")}, headers=admin_headers)
    assert r.status_code == 200, r.text
    mid = r.json()["id"]
    with SessionLocal() as db:
        row = db.get(MeetingModel, mid)
        assert row.media_path.startswith("s3://mock/workspaces/")
        with media_store.materialize(row) as path:
            assert path.read_bytes() == b"abcdef"
        assert not path.exists()
        with pytest.raises(ValueError):
            media_store.remove(SimpleNamespace(workspace_id=999, id=mid, media_path=row.media_path))
    url = "/meetings/" + mid
    import tarfile
    from pathlib import Path
    from app.database.db import engine
    from app.services.media_backup import backup
    archive = tmp_path / "recordings.tar"
    backup(Path(engine.url.database), archive)
    with tarfile.open(archive) as stored:
        assert stored.extractfile(stored.getmembers()[0]).read() == b"abcdef"
    assert client.get(url+"/media").status_code in (401, 403)
    chunk = client.get(url+"/media", headers={**admin_headers, "Range": "bytes=1-3"})
    assert chunk.status_code == 206 and chunk.content == b"bcd"
    assert client.get(url+"/media", headers={**admin_headers, "Range": "invalid"}).status_code == 416
    assert client.delete(url, headers=admin_headers).status_code == 200
    assert not s3


def test_calendar_event_links():
    event = platforms.event("1", "Meet", "today", "private body https://zoom.us/j/123456789")
    assert event["links"] == ["https://zoom.us/j/123456789"] and "private" not in str(event)
