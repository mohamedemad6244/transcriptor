from app.core.config import settings
from app.services.observability_service import ObservabilityService


def test_disabled_by_default(monkeypatch):
    monkeypatch.setattr(settings, "LANGFUSE_PUBLIC_KEY", "")
    monkeypatch.setattr(settings, "LANGFUSE_SECRET_KEY", "")
    service = ObservabilityService()
    with service.generation("summarize", "m", {"input": "x"}) as generation:
        generation.update(output="y")
    service.flush()


def test_sends_trace_and_generation(monkeypatch):
    import httpx
    monkeypatch.setattr(settings, "LANGFUSE_PUBLIC_KEY", "pk-lf-x")
    monkeypatch.setattr(settings, "LANGFUSE_SECRET_KEY", "sk-lf-x")
    monkeypatch.setattr(settings, "LANGFUSE_HOST", "https://cloud.langfuse.com")
    sent = {}

    def fake_post(url, **kwargs):
        sent["url"] = url
        sent["json"] = kwargs["json"]
        sent["auth"] = kwargs["auth"]
        return httpx.Response(202)

    monkeypatch.setattr(httpx, "post", fake_post)
    service = ObservabilityService()
    with service.generation("summarize", "gpt-test", {"input": "x"}) as generation:
        generation.update(output="y")

    assert sent["url"] == "https://cloud.langfuse.com/api/public/otel/v1/traces"
    assert sent["auth"] == ("pk-lf-x", "sk-lf-x")
    span = sent["json"]["resourceSpans"][0]["scopeSpans"][0]["spans"][0]
    attrs = {a["key"]: a["value"]["stringValue"] for a in span["attributes"]}
    assert span["name"] == "summarize"
    assert len(span["traceId"]) == 32 and len(span["spanId"]) == 16
    assert attrs["langfuse.observation.type"] == "generation"
    assert attrs["gen_ai.request.model"] == "gpt-test"
    assert attrs["langfuse.observation.output"] == "y"
    assert int(span["endTimeUnixNano"]) >= int(span["startTimeUnixNano"])


def test_network_failure_is_ignored(monkeypatch):
    import httpx
    monkeypatch.setattr(settings, "LANGFUSE_PUBLIC_KEY", "pk-lf-x")
    monkeypatch.setattr(settings, "LANGFUSE_SECRET_KEY", "sk-lf-x")
    monkeypatch.setattr(httpx, "post", lambda *a, **k: (_ for _ in ()).throw(RuntimeError("down")))
    service = ObservabilityService()
    with service.generation("ask", "gpt-test", {}):
        pass


def test_token_usage_is_sent(monkeypatch):
    import httpx
    monkeypatch.setattr(settings, "LANGFUSE_PUBLIC_KEY", "pk-lf-x")
    monkeypatch.setattr(settings, "LANGFUSE_SECRET_KEY", "sk-lf-x")
    sent = {}
    monkeypatch.setattr(httpx, "post", lambda url, **kw: sent.update(kw["json"]) or httpx.Response(200))
    service = ObservabilityService()
    with service.generation("ask", "gpt-test", {}) as generation:
        generation.update(output="y", usage={"input_tokens": 1200, "output_tokens": 300, "total_tokens": 1500})

    span = sent["resourceSpans"][0]["scopeSpans"][0]["spans"][0]
    attrs = {a["key"]: a["value"] for a in span["attributes"]}
    assert attrs["gen_ai.usage.input_tokens"] == {"intValue": "1200"}
    assert attrs["gen_ai.usage.output_tokens"] == {"intValue": "300"}
    assert '"total": 1500' in attrs["langfuse.observation.usage_details"]["stringValue"]


def test_duration_usage_cost_and_metadata_are_sent(monkeypatch):
    import httpx
    monkeypatch.setattr(settings, "LANGFUSE_PUBLIC_KEY", "pk-lf-x")
    monkeypatch.setattr(settings, "LANGFUSE_SECRET_KEY", "sk-lf-x")
    sent = {}
    monkeypatch.setattr(httpx, "post", lambda url, **kw: sent.update(kw["json"]) or httpx.Response(200))
    service = ObservabilityService()
    with service.generation("transcribe", "gpt-transcribe", {}) as generation:
        generation.update(output="نص", usage={"type": "duration", "seconds": 42},
                          cost=0.0042, metadata={"raw_usage": {"type": "duration", "seconds": 42}})

    span = sent["resourceSpans"][0]["scopeSpans"][0]["spans"][0]
    attrs = {a["key"]: a["value"] for a in span["attributes"]}
    assert attrs["langfuse.observation.usage_details"]["stringValue"] == '{"input": 42.0}'
    assert attrs["langfuse.observation.cost_details"]["stringValue"] == '{"total": 0.0042}'
    assert '"seconds": 42' in attrs["langfuse.observation.metadata.raw_usage"]["stringValue"]
    assert "gen_ai.usage.input_tokens" not in attrs  # seconds are not tokens
