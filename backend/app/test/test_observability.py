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

    assert sent["url"] == "https://cloud.langfuse.com/api/public/ingestion"
    assert sent["auth"] == ("pk-lf-x", "sk-lf-x")
    types = [event["type"] for event in sent["json"]["batch"]]
    assert types == ["trace-create", "generation-create"]
    body = sent["json"]["batch"][1]["body"]
    assert body["name"] == "summarize" and body["model"] == "gpt-test" and body["output"] == "y"


def test_network_failure_is_ignored(monkeypatch):
    import httpx
    monkeypatch.setattr(settings, "LANGFUSE_PUBLIC_KEY", "pk-lf-x")
    monkeypatch.setattr(settings, "LANGFUSE_SECRET_KEY", "sk-lf-x")
    monkeypatch.setattr(httpx, "post", lambda *a, **k: (_ for _ in ()).throw(RuntimeError("down")))
    service = ObservabilityService()
    with service.generation("ask", "gpt-test", {}):
        pass
