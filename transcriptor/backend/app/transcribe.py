import os
from pathlib import Path

import httpx

API_URL = "https://api.openai.com/v1/audio/transcriptions"

# Hint that helps with Egyptian dialect and mixed Arabic/English meetings.
DEFAULT_PROMPT = (
    "اجتماع بالعربية باللهجة المصرية، وفيه مصطلحات إنجليزية تقنية "
    "زي meeting و deadline و API. اكتب الكلام زي ما اتقال."
)


def transcribe_file(path: Path, languages: list[str] | None = None,
                    keywords: list[str] | None = None) -> dict:
    key = os.environ.get("OPENAI_API_KEY")
    if not key:
        raise RuntimeError("OPENAI_API_KEY مش موجود في ملف .env")
    model = os.environ.get("TRANSCRIBE_MODEL", "gpt-transcribe")
    data: list[tuple[str, str]] = [("model", model), ("prompt", DEFAULT_PROMPT)]
    for lang in languages or ["ar", "en"]:
        data.append(("languages[]", lang))
    for kw in keywords or []:
        data.append(("keywords[]", kw))
    with path.open("rb") as f:
        r = httpx.post(
            API_URL,
            headers={"Authorization": f"Bearer {key}"},
            data=data,
            files={"file": (path.name, f)},
            timeout=600,
        )
    if r.status_code != 200:
        raise RuntimeError(f"OpenAI error {r.status_code}: {r.text[:300]}")
    return r.json()


def merge_parts(results: list[dict]) -> dict:
    text = "\n".join(r.get("text", "").strip() for r in results).strip()
    return {"text": text, "parts": len(results)}
