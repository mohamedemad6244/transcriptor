import time
from pathlib import Path

import httpx

from app.core.config import settings
from app.services.observability_service import observability
from app.utils.logger import logger

API_URL = "https://api.openai.com/v1/audio/transcriptions"

BASE_PROMPT = (
    "اجتماع بالعربية باللهجة المصرية، وفيه مصطلحات إنجليزية تقنية "
    "زي meeting و deadline و API و requirements. اكتب الكلام زي ما اتقال."
)

MAX_ATTEMPTS = 5


class TranscriptionService:
    """Arabic speech to text with the OpenAI transcription API.

    transcribe_file_diarized: one request for the whole (compressed) file with
    speaker labels, using the diarization model and server-side chunking, so
    speaker labels stay consistent across the full meeting.
    transcribe_file: plain text for one chunk, used as the fallback path.
    """

    def transcribe_file(self, path: Path, context: str = "") -> str:
        key = self._key()
        data = {
            "model": settings.TRANSCRIBE_MODEL,
            "prompt": BASE_PROMPT + (f" موضوع الاجتماع: {context}." if context else ""),
            "languages[]": ["ar", "en"],
        }
        audio = path.read_bytes()

        with observability.generation("transcribe", settings.TRANSCRIBE_MODEL,
                                      {"file": path.name, "context": context}) as generation:
            payload = self._post_with_retry(key, data, path.name, audio)
            text = (payload.get("text") or "").strip()
            try:
                generation.update(output=text[:20000])
            except Exception:
                pass
        observability.flush()
        return text

    def transcribe_file_diarized(self, path: Path, context: str = "",
                                 known_speakers: list[tuple[str, str]] | None = None) -> list[dict]:
        """Return [{"start", "end", "text", "speaker"}] for the whole file in one request.

        chunking_strategy="auto" lets the API split long audio internally (the model
        rejects files longer than ~1400s, so callers split longer audio themselves).
        The diarization model rejects the prompt parameter, so the meeting context
        cannot be passed here. known_speakers: [(name, data_url)] voice references
        (2-10s clips, max 4) that pin speaker labels across chunk requests.
        """
        key = self._key()
        data = {
            "model": settings.DIARIZE_MODEL,
            "language": "ar",
            "response_format": "diarized_json",
            "chunking_strategy": "auto",
        }
        if known_speakers:
            data["known_speaker_names[]"] = [name for name, _ in known_speakers]
            data["known_speaker_references[]"] = [url for _, url in known_speakers]
        audio = path.read_bytes()

        with observability.generation("transcribe_diarize", settings.DIARIZE_MODEL,
                                      {"file": path.name, "context": context}) as generation:
            payload = self._post_with_retry(key, data, path.name, audio)
            raw_segments = payload.get("segments") or []
            segments = [
                {
                    "start": float(seg.get("start") or 0),
                    "end": float(seg.get("end") or 0),
                    "text": str(seg.get("text") or "").strip(),
                    "speaker": str(seg.get("speaker") or "").strip(),
                }
                for seg in raw_segments
                if str(seg.get("text") or "").strip()
            ]
            if not segments and (payload.get("text") or "").strip():
                # The model returned plain text only: keep one unlabeled segment.
                duration = float(raw_segments[-1].get("end")) if raw_segments else 0.0
                segments = [{"start": 0.0, "end": duration, "text": payload["text"].strip(), "speaker": ""}]
            if not segments:
                raise RuntimeError("The diarization model returned no transcript.")
            try:
                generation.update(output=(payload.get("text") or "")[:20000])
            except Exception:
                pass
        observability.flush()
        return segments

    @staticmethod
    def _key() -> str:
        key = settings.OPENAI_API_KEY
        if not key or key.startswith("put-your"):
            raise RuntimeError("OPENAI_API_KEY is missing in backend/app/.env")
        return key

    @staticmethod
    def _post_with_retry(key: str, data: dict, filename: str, audio: bytes) -> dict:
        last_error: Exception | None = None
        for attempt in range(1, MAX_ATTEMPTS + 1):
            try:
                response = httpx.post(
                    API_URL,
                    headers={"Authorization": f"Bearer {key}"},
                    data=data,
                    files={"file": (filename, audio)},
                    timeout=1800,  # a long meeting can take minutes to diarize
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
                wait = min(2 ** attempt, 30)
                logger.warning("transcription attempt %d/%d failed (%s); retrying in %ds",
                               attempt, MAX_ATTEMPTS, str(last_error)[:200], wait)
                time.sleep(wait)
        raise RuntimeError(f"Audio upload failed after {MAX_ATTEMPTS} attempts: {last_error}")
