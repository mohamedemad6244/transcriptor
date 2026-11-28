from pathlib import Path

import httpx

from app.core.config import settings
from app.services.observability_service import observability

API_URL = "https://api.openai.com/v1/audio/transcriptions"

BASE_PROMPT = (
    "اجتماع بالعربية باللهجة المصرية، وفيه مصطلحات إنجليزية تقنية "
    "زي meeting و deadline و API و requirements. اكتب الكلام زي ما اتقال."
)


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

        with observability.generation("transcribe", settings.TRANSCRIBE_MODEL,
                                      {"file": path.name, "context": context}) as generation:
            with path.open("rb") as f:
                response = httpx.post(
                    API_URL,
                    headers={"Authorization": f"Bearer {key}"},
                    data=data,
                    files={"file": (path.name, f)},
                    timeout=600,
                )
            if response.status_code != 200:
                raise RuntimeError(f"OpenAI transcription error {response.status_code}: {response.text[:300]}")
            text = (response.json().get("text") or "").strip()
            try:
                generation.update(output=text[:20000])
            except Exception:
                pass
        observability.flush()
        return text
