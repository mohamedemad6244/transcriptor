import uuid
from datetime import datetime, timezone

import httpx

from app.core.config import settings


class _NullGeneration:
    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def update(self, **kwargs):
        pass


class _LangfuseGeneration:
    """One generation event, sent to Langfuse's ingestion API when the block exits."""

    def __init__(self, service, name: str, model: str, input_data: dict):
        self._service = service
        self._name = name
        self._model = model
        self._input = input_data
        self._output = None
        self._start = None

    def __enter__(self):
        self._start = datetime.now(timezone.utc)
        return self

    def update(self, **kwargs):
        self._output = kwargs.get("output", self._output)

    def __exit__(self, exc_type, exc, tb):
        self._service.record_generation(
            name=self._name,
            model=self._model,
            input_data=self._input,
            output=self._output,
            start=self._start,
            end=datetime.now(timezone.utc),
            error=str(exc) if exc else None,
        )
        return False


class ObservabilityService:
    """Langfuse tracing for every LLM and transcription call.

    Talks to Langfuse's ingestion REST API directly (no SDK, so nothing extra to
    install). No-op until LANGFUSE_PUBLIC_KEY and LANGFUSE_SECRET_KEY are set in
    .env, so the app works exactly the same without Langfuse.
    """

    @property
    def configured(self) -> bool:
        return bool(settings.LANGFUSE_PUBLIC_KEY and settings.LANGFUSE_SECRET_KEY)

    def generation(self, name: str, model: str, input_data: dict):
        """Context manager recording one model call; silently no-ops when disabled."""
        if not self.configured:
            return _NullGeneration()
        return _LangfuseGeneration(self, name, model, input_data)

    def record_generation(self, name: str, model: str, input_data: dict,
                          output, start, end, error: str | None = None):
        trace_id = uuid.uuid4().hex
        now = datetime.now(timezone.utc).isoformat()
        generation = {
            "id": uuid.uuid4().hex,
            "traceId": trace_id,
            "name": name,
            "model": model,
            "input": input_data,
            "output": output,
            "startTime": start.isoformat(),
            "endTime": end.isoformat(),
        }
        if error:
            generation["level"] = "ERROR"
            generation["statusMessage"] = error[:500]
        batch = [
            {"id": uuid.uuid4().hex, "type": "trace-create", "timestamp": now,
             "body": {"id": trace_id, "name": name, "metadata": {"source": "transcriptor"}}},
            {"id": uuid.uuid4().hex, "type": "generation-create", "timestamp": now, "body": generation},
        ]
        try:
            httpx.post(
                f"{settings.LANGFUSE_HOST.rstrip('/')}/api/public/ingestion",
                auth=(settings.LANGFUSE_PUBLIC_KEY, settings.LANGFUSE_SECRET_KEY),
                json={"batch": batch},
                timeout=10,
            )
        except Exception:
            pass  # observability must never break the app

    def flush(self):
        pass  # events are sent immediately


observability = ObservabilityService()
