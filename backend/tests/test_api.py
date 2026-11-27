import io

from fastapi.testclient import TestClient

import app.main as m
from app.transcribe import merge_parts

client = TestClient(m.app)


def test_rejects_bad_extension():
    r = client.post("/api/meetings", files={"file": ("a.txt", io.BytesIO(b"x"))})
    assert r.status_code == 400


def test_upload_and_fetch(tmp_path, monkeypatch):
    monkeypatch.setattr(m, "DATA", tmp_path)
    monkeypatch.setattr(m, "transcribe_file", lambda p: {"text": "أهلا بيكم في الاجتماع"})
    r = client.post("/api/meetings", files={"file": ("a.mp3", io.BytesIO(b"abc"))})
    assert r.status_code == 200 and r.json()["text"] == "أهلا بيكم في الاجتماع"
    mid = r.json()["id"]
    assert client.get(f"/api/meetings/{mid}").json()["status"] == "done"
    assert client.get(f"/api/meetings/{mid}/transcript.txt").text.startswith("أهلا")


def test_merge():
    assert merge_parts([{"text": "a"}, {"text": "b"}])["text"] == "a\nb"
