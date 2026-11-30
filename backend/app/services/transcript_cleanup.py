"""Make Arabic/English meeting transcripts cleaner.

1. build_prompt: a transcription prompt that shows mixed Arabic/English writing and
   lists the company's own terms, so English words come out in English letters.
2. clean_text: drops lines in other languages (the model sometimes invents Spanish
   on silence or laughter) and collapses phrases that repeat in a loop.

Both are plain functions with no network calls, so they are cheap and easy to test.
The LLM correction pass (step 3) lives in LLMService.correct_terms.
"""

import re

# Whisper-style models copy the *style* of the prompt more than they follow orders,
# so the prompt itself is written the way the transcript should look.
BASE_PROMPT = (
    "اجتماع شغل بالعربي باللهجة المصرية، والكلام فيه مصطلحات إنجليزي بتتكتب بالحروف الإنجليزي. "
    "مثال: إحنا عملنا الـ function دي في الـ software، والـ feedback بتاع العميل إن فيه bug "
    "في الـ settlement، فلازم نعمل debug ونظبط الـ configuration في Odoo قبل الـ deadline."
)

DEFAULT_TERMS = [
    "software", "function", "feedback", "debug", "bug", "settlement", "configuration",
    "Odoo", "backend", "frontend", "draft", "invoice", "deadline", "requirements",
    "API", "module", "report", "dashboard", "deploy", "server", "database", "email",
]


def parse_glossary(raw: str) -> list[str]:
    """Comma or newline separated list from settings -> clean unique list."""
    terms = [t.strip() for t in re.split(r"[,\n،]", raw or "") if t.strip()]
    return list(dict.fromkeys(terms))


def build_prompt(context: str = "", glossary: list[str] | None = None, max_chars: int = 1000) -> str:
    """Prompt = style example + topic + term list, trimmed to stay well inside the prompt limit."""
    terms = list(dict.fromkeys((glossary or []) + DEFAULT_TERMS))
    prompt = BASE_PROMPT
    if context:
        prompt += f" موضوع الاجتماع: {context}."
    if terms:
        prompt += " مصطلحات وأسماء بتتقال في الاجتماع: "
        room = max_chars - len(prompt)
        chosen: list[str] = []
        for term in terms:  # the company's own terms come first, so they survive trimming
            if len(", ".join(chosen + [term])) > room:
                break
            chosen.append(term)
        prompt += ", ".join(chosen) + "."
    return prompt[:max_chars]


# --- clean_text -------------------------------------------------------------------

_ARABIC = re.compile(r"[؀-ۿ]")
_LATIN = re.compile(r"[A-Za-z]")
# Letters from scripts that never belong in our meetings (Cyrillic, Hebrew, Indic, CJK, ...).
_FOREIGN_SCRIPT = re.compile(r"[Ѐ-ӿ֐-׿ऀ-෿぀-ヿ一-鿿가-힯]")
# Accented Latin letters: Spanish, French, Portuguese, German ... not English.
_ACCENTED_LATIN = re.compile(r"[À-ÖØ-öø-ÿ¿¡]")
# Very common words of languages Whisper likes to hallucinate, that are not English words.
_NON_ENGLISH_WORDS = {
    "sí", "si", "está", "esta", "también", "tambien", "gracias", "pero", "porque", "muy",
    "bueno", "vale", "hola", "aquí", "eso", "como", "qué", "que", "por", "para", "una",
    "merci", "oui", "très", "c'est", "est", "les", "des", "obrigado", "danke", "ja", "nicht",
}
_SENTENCE_SPLIT = re.compile(r"(?<=[.!?؟])\s+")


def _is_foreign_sentence(sentence: str) -> bool:
    """True for a sentence with no Arabic that is clearly not English."""
    if _FOREIGN_SCRIPT.search(sentence):
        return True
    if _ARABIC.search(sentence) or not _LATIN.search(sentence):
        return False
    if _ACCENTED_LATIN.search(sentence):
        return True
    words = re.findall(r"[a-zà-ÿ']+", sentence.lower())
    hits = sum(1 for w in words if w in _NON_ENGLISH_WORDS)
    return hits >= 1 and hits >= len(words) / 3


def _collapse_repeats(text: str, max_n: int = 6, keep: int = 1) -> str:
    """'انا انا انا انا' -> 'انا'; 'a b a b a b' -> 'a b'. Only 3+ repeats in a row are touched."""
    words = text.split()
    for n in range(1, max_n + 1):
        out: list[str] = []
        i = 0
        while i < len(words):
            chunk = words[i:i + n]
            repeats = 1
            while words[i + repeats * n:i + (repeats + 1) * n] == chunk and len(chunk) == n:
                repeats += 1
            if repeats >= 3:
                out.extend(chunk * keep)
                i += repeats * n
            else:
                out.append(words[i])
                i += 1
        words = out
    return " ".join(words)


def clean_text(text: str) -> str:
    """Remove other-language lines and repetition loops; keep everything else as is."""
    if not text:
        return ""
    sentences = [s for s in _SENTENCE_SPLIT.split(text.strip()) if s.strip()]
    kept = [s for s in sentences if not _is_foreign_sentence(s)]
    return _collapse_repeats(" ".join(kept)).strip()
