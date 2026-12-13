import os
import tempfile

# Point the app at a throwaway database and upload folder BEFORE the app is imported.
_tmp = tempfile.mkdtemp(prefix="transcriptor_test_")
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp}/test.db"
os.environ["UPLOAD_DIR"] = f"{_tmp}/uploads"
os.environ["MEDIA_STORAGE"] = "filesystem"
os.environ["INTEGRATION_KEY"] = ""
os.environ["CHUNK_SECONDS"] = "15"
os.environ["ADMIN_USERNAME"] = "admin"
os.environ["ADMIN_PASSWORD"] = "admin123"
# Never talk to real services from tests, whatever is in backend/app/.env
# (env vars win over the .env file in pydantic-settings).
os.environ["LANGFUSE_PUBLIC_KEY"] = ""
os.environ["LANGFUSE_SECRET_KEY"] = ""
os.environ["TRANSCRIPT_LLM_CORRECTION"] = "false"
os.environ["APP_ENV"] = "development"

import pytest
from fastapi.testclient import TestClient

from app.database.db import init_db
from app.main import app
from app.services.llm_service import LLMService
from app.services.transcription_service import TranscriptionService


@pytest.fixture(autouse=True)
def _run_in_sandbox(monkeypatch):
    """Tests never run with the project as the working directory, so a bad relative path can
    only ever touch this throwaway folder."""
    monkeypatch.chdir(_tmp)


@pytest.fixture(scope="module")
def client():
    init_db()
    with TestClient(app) as c:
        yield c


@pytest.fixture(scope="module")
def admin_headers(client):
    r = client.post("/auth/login", json={"username": "admin", "password": "admin123"})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}


@pytest.fixture(autouse=True)
def fake_openai(monkeypatch):
    """No real OpenAI calls in tests."""
    monkeypatch.setattr(TranscriptionService, "transcribe_file",
                        lambda self, path, context="", **kwargs: f"نص تجريبي {path.name}")

    def fake_call(self, instructions, user_input, json_mode=False, trace_name="llm"):
        if "ترجم كل جملة" in instructions:
            return '{"segments": [{"i": 0, "en": "hello"}, {"i": 1, "en": "world"}, {"i": 2, "en": "again"}]}'
        if "action_items" in instructions:
            return '{"summary": "ملخص", "decisions": ["قرار"], "action_items": [{"task": "مهمة", "owner": null, "due": null}], "risks": [], "open_questions": [], "next_steps": [], "topics": []}'
        if "requirements" in instructions:
            return 'نتيجة: {"requirements": [{"id": "R1", "text": "تسجيل دخول", "type": "functional", "priority": "high", "clear": true}], "missing": [{"area": "الأمان", "why": "مش اتذكر"}], "unclear": [], "conflicts": [], "questions_to_ask": ["مين المستخدمين؟"]}'
        return "الإجابة [00:00] من النص"

    monkeypatch.setattr(LLMService, "_call", fake_call)


def activate_user(client, username: str, temporary: str, password: str = "secret1", workspace: str = "") -> dict:
    """First login of a new user: sign in with the temporary password, choose a real one.
    Returns auth headers for the user."""
    token = client.post("/auth/login", json={"username": username, "password": temporary, "workspace": workspace}).json()["token"]
    headers = {"Authorization": f"Bearer {token}"}
    r = client.put("/auth/me/password", headers=headers, json={"old_password": temporary, "new_password": password})
    assert r.status_code == 200, r.text
    return headers


def create_user(client, admin_headers, username: str, role: str = "member", password: str = "secret1"):
    """Create a user as admin and complete the forced first password change. -> (headers, id)"""
    r = client.post("/auth/users", headers=admin_headers, json={"username": username, "display_name": username, "role": role})
    assert r.status_code == 200, r.text
    return activate_user(client, username, r.json()["temporary_password"], password), r.json()["id"]
