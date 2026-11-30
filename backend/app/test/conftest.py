import os
import tempfile

# Point the app at a throwaway database and upload folder BEFORE the app is imported.
_tmp = tempfile.mkdtemp(prefix="transcriptor_test_")
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp}/test.db"
os.environ["UPLOAD_DIR"] = f"{_tmp}/uploads"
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
