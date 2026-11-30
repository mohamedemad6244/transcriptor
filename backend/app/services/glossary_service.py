"""The company glossary: terms and names the transcription should spell correctly.

Two sources, merged: TRANSCRIBE_GLOSSARY in .env (defaults) and the list edited on the
Settings page (stored in the database). Used by the transcription prompt and by the
LLM correction pass.
"""

from app.core.config import settings
from app.services.transcript_cleanup import parse_glossary
from app.utils.logger import logger

SETTINGS_KEY = "glossary"
MAX_TERM_LENGTH = 60


def stored_terms(db) -> list[str]:
    from app.repositories.settings_repository import SettingsRepository
    return parse_glossary(SettingsRepository.get(db, SETTINGS_KEY, ""))


def save_terms(db, terms: list[str]) -> list[str]:
    from app.repositories.settings_repository import SettingsRepository
    clean = parse_glossary("\n".join(t.strip()[:MAX_TERM_LENGTH] for t in terms))
    SettingsRepository.set(db, SETTINGS_KEY, "\n".join(clean))
    return clean


def add_term(db, term: str) -> list[str]:
    return save_terms(db, stored_terms(db) + [term])


def all_terms() -> list[str]:
    """Database terms first (most specific), then the .env defaults. Never raises."""
    terms: list[str] = []
    try:
        from app.database.db import SessionLocal
        db = SessionLocal()
        try:
            terms = stored_terms(db)
        finally:
            db.close()
    except Exception as error:
        logger.warning("could not read the glossary from the database: %s", error)
    return list(dict.fromkeys(terms + parse_glossary(settings.TRANSCRIBE_GLOSSARY)))
