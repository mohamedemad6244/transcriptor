from datetime import datetime
from types import SimpleNamespace

from app.services import task_draft_service
from app.utils.markdown_html import to_html


def test_markdown_to_html_structure_and_rtl():
    html = to_html("## Brief\nراجع **الـ invoice**\n\n- one\n- [x] done\n\n1. first\n\n> [00:12] كلام")
    assert '<h3 dir="auto">Brief</h3>' in html
    assert "<strong>الـ invoice</strong>" in html
    assert "<ul>" in html and '<li dir="auto">one</li>' in html and "☑ done" in html
    assert "<ol>" in html and '<blockquote dir="auto">[00:12] كلام</blockquote>' in html


def test_markdown_escapes_html_from_transcripts():
    html = to_html('<script>alert(1)</script> [x](javascript:alert(1)) [ok](https://a.b/c)')
    assert "<script>" not in html and "&lt;script&gt;" in html
    assert 'href="javascript' not in html and '<a href="https://a.b/c">ok</a>' in html


def meeting():
    return SimpleNamespace(
        id="m1", title="HR review", context="HR system", created_at=datetime(2026, 11, 30, 10, 0),
        summary={"summary": "We reviewed the HR flows.", "action_items": [{"task": "Send API spec", "owner": "Mona", "due": "Sunday", "time": "01:05"}]},
        analysis={"requirements": [{"id": "R1", "text": "Login with SSO"}]},
        segments=[{"start": 30.0, "text": "early"}, {"start": 60.0, "text": "هنبعت الـ API spec", "speaker": "Speaker 1"},
                  {"start": 200.0, "text": "much later"}],
        notes="",
    )


def test_template_draft_without_ai():
    [draft] = task_draft_service.drafts(meeting(), ["Send API spec"], app_url="http://localhost:3000", use_ai=False)
    md = draft["markdown"]
    assert draft["ai"] is False
    assert md.startswith("## Brief\nWe reviewed the HR flows.")
    assert "[HR review](http://localhost:3000/meetings/m1?tab=transcript&t=65)" in md
    assert "**Owner (from the meeting):** Mona" in md and "**Mentioned at:** 01:05" in md
    assert "> [01:00] Speaker 1: هنبعت الـ API spec" in md      # quote window around 01:05
    assert "early" not in md and "much later" not in md


def test_ai_draft_sections():
    class FakeLLM:
        def task_details(self, m, tasks):
            assert tasks == ["Send API spec"]
            return [{"i": 0, "brief": "Write and share the API spec.", "requirements": ["Endpoints for leave requests"],
                     "acceptance": ["Spec reviewed by the client"]}]
    [draft] = task_draft_service.drafts(meeting(), ["Send API spec"], use_ai=True, llm=FakeLLM())
    md = draft["markdown"]
    assert draft["ai"] is True
    assert "## Brief\nWrite and share the API spec." in md
    assert "## Requirements\n- Endpoints for leave requests" in md
    assert "## Acceptance criteria\n- [ ] Spec reviewed by the client" in md


def test_ai_failure_falls_back_to_template():
    class Broken:
        def task_details(self, m, tasks):
            raise RuntimeError("LLM down")
    [draft] = task_draft_service.drafts(meeting(), ["Send API spec"], use_ai=True, llm=Broken())
    assert draft["ai"] is False and "## Source" in draft["markdown"]


def test_create_task_sends_html_description(monkeypatch):
    from app.services.odoo_service import OdooService
    sent = {}

    class Models:
        def execute_kw(self, db, uid, key, model, method, args, kw=None):
            sent["values"] = args[0]
            return 77

    service = OdooService("https://odoo.example.com", "db", "u@example.com", "k" * 40)
    monkeypatch.setattr(service, "_uid", lambda: 1)
    monkeypatch.setattr(service, "_models", lambda: Models())
    service.create_task(5, "Send API spec", "## Brief\nDo it")
    assert sent["values"]["description"] == '<h3 dir="auto">Brief</h3>\n<p dir="auto">Do it</p>'


def test_descriptions_stay_short():
    class Wordy:
        def task_details(self, m, tasks):
            return [{"i": 0, "brief": "b", "requirements": [f"r{i}" for i in range(9)], "acceptance": [f"a{i}" for i in range(9)]}]
    [draft] = task_draft_service.drafts(meeting(), ["Send API spec"], use_ai=True, llm=Wordy())
    md = draft["markdown"]
    assert md.count("\n- r") == task_draft_service.MAX_REQUIREMENTS
    assert md.count("- [ ] a") == task_draft_service.MAX_ACCEPTANCE
    long_summary = SimpleNamespace(**{**meeting().__dict__, "summary": {"summary": "One. Two. Three. Four.", "action_items": []}})
    [plain] = task_draft_service.drafts(long_summary, ["x"], use_ai=False)
    assert plain["markdown"].startswith("## Brief\nOne. Two.\n")


def test_quote_from_one_huge_segment_is_clipped():
    huge = SimpleNamespace(**{**meeting().__dict__, "segments": [{"start": 0.0, "text": "كلمة " * 1500}]})
    lines = task_draft_service.quote(huge, "00:00")
    assert len(lines) == 1
    assert len(lines[0]) <= task_draft_service.MAX_LINE_CHARS + 20 and lines[0].endswith("…")
