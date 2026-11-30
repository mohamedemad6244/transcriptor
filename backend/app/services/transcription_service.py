import time
from pathlib import Path

import httpx

from app.core.config import settings
from app.services.observability_service import observability
from app.services.glossary_service import all_terms
from app.services.transcript_cleanup import build_prompt

API_URL = "https://api.openai.com/v1/audio/transcriptions"


# Uploads fail sometimes on flaky networks (connection resets, timeouts). Retry with backoff.
MAX_ATTEMPTS = 5


class TranscriptionService:
    """Arabic speech to text with the OpenAI transcription API."""

    def transcribe_file(self, path: Path, context: str = "", seconds: float | None = None) -> str:
        """seconds: length of this audio piece, used for the cost when the API gives no duration."""
        key = settings.OPENAI_API_KEY
        if not key or key.startswith("put-your"):
            raise RuntimeError("OPENAI_API_KEY مش موجود في ملف backend/app/.env")

        prompt = build_prompt(context, all_terms())
        data = {
            "model": settings.TRANSCRIBE_MODEL,
            "prompt": prompt,
            "languages[]": ["ar", "en"],
        }
        audio = path.read_bytes()

        with observability.generation("transcribe", settings.TRANSCRIBE_MODEL,
                                      {"file": path.name, "context": context}) as generation:
            payload = self._post_with_retry(key, data, path.name, audio)
            text = (payload.get("text") or "").strip()
            try:
                usage = payload.get("usage")
                generation.update(output=text[:20000], usage=usage,
                                  metadata={"raw_usage": usage, "audio_seconds": seconds},
                                  cost=self._cost(usage, seconds))
            except Exception:
                pass
        observability.flush()
        return text

    def transcribe_diarized(self, path: Path, known_speakers: list[tuple[str, str]] | None = None,
                            seconds: float | None = None) -> list[dict]:
        """[{start, end, text, speaker}] with the model's raw speaker labels.

        known_speakers: [(name, data_url)] voice samples (max 4) so a later piece of the
        same meeting gives the same voice the same name. No prompt is sent: the
        diarization model rejects it (HTTP 400), so English terms rely on the LLM
        correction pass afterwards.
        """
        key = settings.OPENAI_API_KEY
        if not key or key.startswith("put-your"):
            raise RuntimeError("OPENAI_API_KEY is missing in backend/app/.env")
        data = {
            "model": settings.DIARIZE_MODEL,
            "language": "ar",
            "response_format": "diarized_json",
            "chunking_strategy": "auto",
        }
        if known_speakers:
            data["known_speaker_names[]"] = [name for name, _ in known_speakers]
            data["known_speaker_references[]"] = [url for _, url in known_speakers]

        with observability.generation("transcribe_diarize", settings.DIARIZE_MODEL, {"file": path.name}) as generation:
            payload = self._post_with_retry(key, data, path.name, path.read_bytes())
            raw = payload.get("segments") or []
            segments = [
                {"start": float(seg.get("start") or 0), "end": float(seg.get("end") or 0),
                 "text": str(seg.get("text") or "").strip(), "speaker": str(seg.get("speaker") or "").strip()}
                for seg in raw if str(seg.get("text") or "").strip()
            ]
            if not segments and (payload.get("text") or "").strip():
                segments = [{"start": 0.0, "end": float(seconds or 0), "text": payload["text"].strip(), "speaker": ""}]
            if not segments:
                raise RuntimeError("The speaker model returned no transcript.")
            usage = payload.get("usage")
            try:
                generation.update(output=(payload.get("text") or "")[:20000], usage=usage,
                                  metadata={"raw_usage": usage, "audio_seconds": seconds},
                                  cost=self._cost(usage, seconds))
            except Exception:
                pass
        return segments

    @staticmethod
    def _cost(usage, seconds: float | None) -> float | None:
        """Cost from TRANSCRIBE_PRICE_PER_MINUTE (0 = not set, Langfuse prices it instead).

        Uses the billed duration when the API reports one, else the piece length.
        """
        price = settings.TRANSCRIBE_PRICE_PER_MINUTE
        if price <= 0:
            return None
        if isinstance(usage, dict) and usage.get("type") == "duration" and isinstance(usage.get("seconds"), (int, float)):
            seconds = float(usage["seconds"])
        if not seconds:
            return None
        return seconds / 60 * price

    @staticmethod
    def _post_with_retry(key: str, data: dict, filename: str, audio: bytes) -> dict:
        """POST the audio; returns the JSON response (text and, when the API sends it, usage)."""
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
                    return response.json()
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
