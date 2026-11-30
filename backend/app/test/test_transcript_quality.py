from app.core.config import settings
from app.services.llm_service import LLMService
from app.services.meeting_service import MeetingService
from app.services.transcript_cleanup import build_prompt, clean_text, parse_glossary


# --- prompt -----------------------------------------------------------------------

def test_prompt_has_mixed_example_context_and_company_terms_first():
    prompt = build_prompt("مراجعة متطلبات", ["Samanco", "Odoo"])
    assert "feedback" in prompt and "مراجعة متطلبات" in prompt
    term_list = prompt[prompt.index("مصطلحات وأسماء"):]
    assert term_list.index("Samanco") < term_list.index("software")


def test_prompt_is_trimmed_to_the_limit():
    prompt = build_prompt("", [f"term{i}" for i in range(500)], max_chars=600)
    assert len(prompt) <= 600 and "term0" in prompt


def test_glossary_parsing():
    assert parse_glossary("Odoo, Samanco،VAT\nOdoo, ") == ["Odoo", "Samanco", "VAT"]


# --- filter -----------------------------------------------------------------------

def test_spanish_hallucinations_dropped_arabic_and_english_kept():
    assert clean_text("Sí.") == ""
    assert clean_text("También está apresa.") == ""
    text = "تمام كده. También está apresa. الـ feedback وصل."
    assert clean_text(text) == "تمام كده. الـ feedback وصل."
    assert clean_text("We need the API today.") == "We need the API today."


def test_repetition_loops_collapsed():
    assert clean_text("انا انا انا انا انا") == "انا"
    assert clean_text("مش عايزة تقول ايش مش عايزة تقول ايش مش عايزة تقول ايش خلاص") == "مش عايزة تقول ايش خلاص"
    assert clean_text("تمام تمام") == "تمام تمام"  # two repeats are normal speech


# --- LLM correction ---------------------------------------------------------------

def _service(monkeypatch, reply):
    monkeypatch.setattr(settings, "TRANSCRIPT_FILTER", True)
    monkeypatch.setattr(settings, "TRANSCRIPT_LLM_CORRECTION", True)
    monkeypatch.setattr(LLMService, "correct_terms", lambda self, items, glossary: reply(items))
    return MeetingService()


def test_correction_applied_and_raw_kept(monkeypatch):
    service = _service(monkeypatch, lambda items: [{"i": 0, "text": "الـ feedback بتاع الـ software"}])
    out = service.improve_segments([{"start": 0.0, "end": 60.0, "text": "الفيدباك بتاع الصفتوير"}])
    assert out[0]["text"] == "الـ feedback بتاع الـ software"
    assert out[0]["raw"] == "الفيدباك بتاع الصفتوير"


def test_correction_that_rewrites_too_much_is_rejected(monkeypatch):
    original = "احنا عايزين نعرف دلوقتي ايه اللي احنا عاملينه غلط"
    service = _service(monkeypatch, lambda items: [{"i": 0, "text": "ملخص"}])
    out = service.improve_segments([{"start": 0.0, "end": 60.0, "text": original}])
    assert out[0]["text"] == original


def test_llm_failure_keeps_filtered_text(monkeypatch):
    def boom(items):
        raise RuntimeError("API down")
    service = _service(monkeypatch, boom)
    out = service.improve_segments([{"start": 0.0, "end": 60.0, "text": "Sí. تمام كده"}])
    assert out[0]["text"] == "تمام كده"


def test_segment_that_becomes_empty_is_removed(monkeypatch):
    service = _service(monkeypatch, lambda items: [])
    out = service.improve_segments([{"start": 0.0, "end": 60.0, "text": "Gracias."},
                                    {"start": 60.0, "end": 120.0, "text": "تمام"}])
    assert [s["text"] for s in out] == ["تمام"]
