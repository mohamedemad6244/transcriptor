import json
import logging
import uuid
from datetime import datetime, timezone

import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)


def _to_json(value) -> str:
    if isinstance(value, str):
        return value
    return json.dumps(value, ensure_ascii=False, default=str)


def _token_usage(usage) -> dict:
    """OpenAI token usage -> {"input": n, "output": n, "total": n}.

    Handles the Responses API (input_tokens / output_tokens) and the older
    prompt_tokens / completion_tokens names. Duration usage is handled by
    _duration_seconds instead.
    """
    if not isinstance(usage, dict) or usage.get("type") == "duration":
        return {}
    tokens = {
        "input": usage.get("input_tokens", usage.get("prompt_tokens")),
        "output": usage.get("output_tokens", usage.get("completion_tokens")),
        "total": usage.get("total_tokens"),
    }
    tokens = {k: int(v) for k, v in tokens.items() if isinstance(v, (int, float))}
    if "total" not in tokens and {"input", "output"} <= tokens.keys():
        tokens["total"] = tokens["input"] + tokens["output"]
    return tokens


def _duration_seconds(usage) -> float | None:
    """Seconds from duration-based audio usage ({"type": "duration", "seconds": 12.3})."""
    if isinstance(usage, dict) and usage.get("type") == "duration":
        seconds = usage.get("seconds")
        if isinstance(seconds, (int, float)):
            return float(seconds)
    return None


def _unix_nanos(moment: datetime) -> int:
    return int(moment.timestamp() * 1_000_000_000)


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
        self._usage = None
        self._cost = None
        self._metadata: dict = {}
        self._start = None

    def __enter__(self):
        self._start = datetime.now(timezone.utc)
        return self

    def update(self, **kwargs):
        self._output = kwargs.get("output", self._output)
        self._usage = kwargs.get("usage", self._usage)
        self._cost = kwargs.get("cost", self._cost)
        self._metadata.update(kwargs.get("metadata") or {})

    def __exit__(self, exc_type, exc, tb):
        self._service.record_generation(
            name=self._name,
            model=self._model,
            input_data=self._input,
            output=self._output,
            start=self._start,
            end=datetime.now(timezone.utc),
            error=str(exc) if exc else None,
            usage=self._usage,
            cost=self._cost,
            metadata=self._metadata,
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
                          output, start, end, error: str | None = None, usage: dict | None = None,
                          cost: float | None = None, metadata: dict | None = None):
        """Send one generation as an OpenTelemetry span.

        Langfuse v4 servers (LANGFUSE_MIGRATION_V4_WRITE_MODE=events_only) reject
        trace/generation events on /api/public/ingestion; the OTLP endpoint works on
        both old and new servers, so it is the only one used here.
        """
        attributes = {
            "langfuse.trace.name": name,
            "langfuse.observation.type": "generation",
            "langfuse.observation.input": _to_json(input_data),
            "langfuse.observation.output": _to_json(output),
            "langfuse.trace.metadata.source": "meetscribe",
            "gen_ai.request.model": model,
        }
        tokens = _token_usage(usage)
        seconds = _duration_seconds(usage)
        if tokens:
            # Langfuse turns these into cost using the model price set under
            # Settings -> Models in the Langfuse UI.
            attributes["langfuse.observation.usage_details"] = json.dumps(tokens)
        elif seconds is not None:
            # Audio billed by length: the "input" unit is seconds of audio.
            attributes["langfuse.observation.usage_details"] = json.dumps({"input": seconds})
        if cost is not None:
            # Cost computed by the app (e.g. price per audio minute); shown as is.
            attributes["langfuse.observation.cost_details"] = json.dumps({"total": round(cost, 6)})
        for key, value in (metadata or {}).items():
            attributes[f"langfuse.observation.metadata.{key}"] = _to_json(value)
        if error:
            attributes["langfuse.observation.level"] = "ERROR"
            attributes["langfuse.observation.status_message"] = error[:500]

        span = {
            "traceId": uuid.uuid4().hex,          # 32 hex chars
            "spanId": uuid.uuid4().hex[:16],      # 16 hex chars
            "name": name,
            "kind": 1,
            "startTimeUnixNano": str(_unix_nanos(start)),
            "endTimeUnixNano": str(_unix_nanos(end)),
            "attributes": [{"key": k, "value": {"stringValue": v}} for k, v in attributes.items()]
            + [{"key": f"gen_ai.usage.{k}_tokens", "value": {"intValue": str(v)}}
               for k, v in tokens.items() if k in ("input", "output")],
        }
        if error:
            span["status"] = {"code": 2, "message": error[:500]}
        payload = {"resourceSpans": [{
            "resource": {"attributes": [{"key": "service.name", "value": {"stringValue": "meetscribe"}}]},
            "scopeSpans": [{"scope": {"name": "meetscribe"}, "spans": [span]}],
        }]}

        try:
            response = httpx.post(
                f"{settings.LANGFUSE_HOST.rstrip('/')}/api/public/otel/v1/traces",
                auth=(settings.LANGFUSE_PUBLIC_KEY, settings.LANGFUSE_SECRET_KEY),
                json=payload,
                timeout=10,
            )
            if response.status_code >= 300:
                logger.warning("Langfuse rejected trace '%s': HTTP %s %s",
                               name, response.status_code, response.text[:300])
        except Exception as exc:
            # observability must never break the app, but say why it is not working
            logger.warning("Could not send trace '%s' to Langfuse: %s", name, exc)

    def flush(self):
        pass  # events are sent immediately


observability = ObservabilityService()
