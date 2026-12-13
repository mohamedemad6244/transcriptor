import io
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from types import SimpleNamespace

import httpx
import pytest
from cryptography.fernet import Fernet

from app.api.routes.v1.platform_routes import poll_one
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
    assert client.post("/settings/integrations/check-storage", headers=admin_headers).status_code == 200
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


def test_admin_integration_settings(client, admin_headers, monkeypatch):
    from app.repositories.settings_repository import SettingsRepository
    monkeypatch.setattr(settings, "INTEGRATION_KEY", Fernet.generate_key().decode())
    url = "/settings/integrations"
    other, _ = create_user(client, admin_headers, "setupmember")
    secret = "private-test-secret"
    data = dict(client_id="my-client", client_secret=secret)
    assert client.get(url, headers=other).status_code == 403
    assert client.put(url+"/zoom", headers=other, json=data).status_code == 403
    assert client.post(url+"/check-storage", headers=other).status_code == 403
    assert client.post(url+"/check-storage", headers=admin_headers).status_code == 200
    response = client.put(url+"/zoom", headers=admin_headers, json=data)
    assert response.status_code == 200 and secret not in response.text
    assert response.json()["providers"]["zoom"]["override"]
    with SessionLocal() as db:
        assert secret not in SettingsRepository.get(db, "oauth_app:zoom")
        platforms.load_apps(db)
        assert platforms.config("zoom") == ("my-client", secret)
    assert client.put(url+"/zoom", headers=admin_headers).status_code == 200
    assert client.get(url, headers=admin_headers).json()["providers"]["zoom"]["override"] is False


def test_oauth_import_and_sync(client, admin_headers, monkeypatch):
    monkeypatch.setattr(settings, "INTEGRATION_KEY", Fernet.generate_key().decode())
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "client")
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_SECRET", "secret")
    other, _ = create_user(client, admin_headers, "cloudmember")
    base = "/platforms/google"
    start = client.post(base+"/connect", headers=admin_headers).json()
    assert "code_challenge=" in start["url"]
    grant = dict(code="abc", state=start["state"])
    monkeypatch.setattr(platforms, "exchange", lambda *a: platforms.seal(
        dict(access="mock-access", refresh="mock-refresh", expires=time.time()+3600)))
    assert client.post(base+"/confirm", headers=other, json=grant).status_code == 400
    assert client.post(base+"/confirm", headers=admin_headers, json=grant).status_code == 200
    assert client.get(base+"/items", headers=other).status_code == 409
    from app.services.job_queue import get_queue
    monkeypatch.setattr(get_queue(), "_handlers", {"transcribe": lambda mid: None})
    files = [dict(id="first", name="demo.mp4", date="2020-01-01T00:00:00Z",
                  url="https://www.googleapis.com/secret", size=20)]
    monkeypatch.setattr(platforms, "recordings", lambda *a: iter(files))
    monkeypatch.setattr(platforms, "download", lambda p,a,i,out: out.write(b"mock recording"))
    response = client.get(base+"/items", headers=admin_headers)
    assert "secret" not in response.text
    def send(**extra):
        return client.post(base+"/import", headers=admin_headers, json=dict(file_id="first", **extra))
    assert send(project_id=999999).status_code == 403
    first = send()
    assert first.status_code == 200, first.text
    assert send().json() == first.json()
    assert client.put(base+"/automatic", headers=admin_headers, json={}).status_code == 200
    files.append(dict(files[0], id="second", date="2099-01-01T00:00:00Z"))
    with SessionLocal() as db:
        conn = db.query(Connection).filter_by(provider="google").one()
        assert "mock-refresh" not in conn.credentials
        poll_one(db, conn)
        poll_one(db, conn)
        assert db.query(MeetingModel).filter_by(title="demo").count() == 2
        assert db.query(JobModel).filter_by(meeting_id=first.json()["id"]).count() == 1
    assert client.delete(base, headers=admin_headers).status_code == 200
    assert client.post(base+"/confirm", headers=admin_headers, json=grant).status_code == 400


def test_provider_lists(monkeypatch):
    def get(url, **kwargs):
        if "zoom" in url:
            data = {"meetings": [{"topic": "Test", "recording_files": [
                dict(id="z", status="completed", file_type="M4A", download_url="https://zoom.us/test",
                     recording_start="2026-01-01")]}]}
        elif "graph" in url:
            data = {"value": [dict(id="t", file={}, name="Meeting.mp4", createdDateTime="2026-01-01")]}
        else:
            data = {"files": [dict(id="g", name="Meet.mp4", createdTime="2026-01-01")]}
        return httpx.Response(200, json=data, request=httpx.Request("GET", url))
    monkeypatch.setattr(httpx, "get", get)
    for provider, expected in zip(("google", "microsoft", "zoom"), "gtz"):
        assert next(platforms.recordings(provider, "token"))["id"] == expected
    event = platforms.event("1", "Meet", "today", "private body https://zoom.us/j/123456789")
    assert event["links"] == ["https://zoom.us/j/123456789"] and "private" not in str(event)


def test_download_strips_bearer_on_redirect(monkeypatch):
    data = b"\x00\x00\x00\x18ftypisom"
    def handler(request):
        if request.url.host == "graph.microsoft.com":
            assert request.headers["Authorization"] == "Bearer test"
            return httpx.Response(302, headers={"Location":"https://example.com/file"})
        assert "Authorization" not in request.headers
        return httpx.Response(200, content=data)
    original = httpx.Client
    monkeypatch.setattr(httpx, "Client", lambda **kw: original(transport=httpx.MockTransport(handler)))
    out = io.BytesIO()
    platforms.download("microsoft", "test", dict(url="https://graph.microsoft.com/item", size=len(data)), out)
    assert out.read() == data
