import time
from pathlib import Path

import httpx

from app.core.config import settings
from app.services.observability_service import observability

API_URL = "https://api.openai.com/v1/audio/transcriptions"

BASE_PROMPT = (
    "اجتماع بالعربية باللهجة المصرية، وفيه مصطلحات إنجليزية تقنية "
    "زي meeting و deadline و API و requirements. اكتب الكلام زي ما اتقال."
)

# Uploads fail sometimes on flaky networks (connection resets, timeouts). Retry with backoff.
MAX_ATTEMPTS = 5


class TranscriptionService:
    """Arabic speech to text with the OpenAI transcription API."""

    def transcribe_file(self, path: Path, context: str = "") -> str:
        key = settings.OPENAI_API_KEY
        if not key or key.startswith("put-your"):
            raise RuntimeError("OPENAI_API_KEY مش موجود في ملف backend/app/.env")

        prompt = BASE_PROMPT + (f" موضوع الاجتماع: {context}." if context else "")
        data = {
            "model": settings.TRANSCRIBE_MODEL,
            "prompt": prompt,
            "languages[]": ["ar", "en"],
        }
        audio = path.read_bytes()

        with observability.generation("transcribe", settings.TRANSCRIBE_MODEL,
                                      {"file": path.name, "context": context}) as generation:
            text = self._post_with_retry(key, data, path.name, audio)
            try:
                generation.update(output=text[:20000])
            except Exception:
                pass
        observability.flush()
        return text

    @staticmethod
    def _post_with_retry(key: str, data: dict, filename: str, audio: bytes) -> str:
        last_error: Exception | None = None
        for attempt in range(1, MAX_ATTEMPTS + 1):
            try:
                response = httpx.post(
                    API_URL,
                    headers={"Authorization": f"Bearer {key}"},
                    data=data,
                    files={"file": (filename, audio)},
                    timeout=600,
                )
                if response.status_code == 200:
                    return (response.json().get("text") or "").strip()
                if response.status_code == 429 or response.status_code >= 500:
                    last_error = RuntimeError(f"OpenAI transcription error {response.status_code}: {response.text[:300]}")
                else:
                    # 4xx (bad key, bad audio) will fail every retry - raise at once
                    raise RuntimeError(f"OpenAI transcription error {response.status_code}: {response.text[:300]}")
            except (httpx.TimeoutException, httpx.TransportError) as error:
                last_error = error
            if attempt < MAX_ATTEMPTS:
                time.sleep(min(2 ** attempt, 30))
        raise RuntimeError(f"رفع الصوت فشل بعد {MAX_ATTEMPTS} محاولات: {last_error}")
