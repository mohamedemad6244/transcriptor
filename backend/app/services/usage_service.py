"""Record model usage and turn it into money using the prices in settings."""

from datetime import datetime

from app.core.config import settings
from app.utils.logger import logger


def record_llm(model: str, usage: dict | None, meeting_id: str | None = None) -> None:
    """Store the tokens of one LLM call. Never raises: accounting must not break the app."""
    if not isinstance(usage, dict):
        return
    _add(kind="llm", model=model, meeting_id=meeting_id,
         input_tokens=int(usage.get("input_tokens") or usage.get("prompt_tokens") or 0),
         output_tokens=int(usage.get("output_tokens") or usage.get("completion_tokens") or 0))


def record_transcription(model: str, seconds: float, meeting_id: str | None = None) -> None:
    if seconds and seconds > 0:
        _add(kind="transcribe", model=model, meeting_id=meeting_id, audio_seconds=float(seconds))


def _add(**fields) -> None:
    from app.database.db import SessionLocal
    from app.models.usage_model import UsageLogModel
    try:
        db = SessionLocal()
        try:
            db.add(UsageLogModel(created_at=datetime.utcnow(), **fields))
            db.commit()
        finally:
            db.close()
    except Exception as error:
        logger.warning("could not record usage: %s", error)


def prices_configured() -> dict:
    return {
        "transcribe": settings.TRANSCRIBE_PRICE_PER_MINUTE > 0,
        "llm": settings.LLM_PRICE_INPUT_PER_1M > 0 or settings.LLM_PRICE_OUTPUT_PER_1M > 0,
    }


def cost_of(rows) -> dict:
    """Sum quantities and price them. A part with no price set is None, never 0."""
    seconds = sum(r.audio_seconds or 0 for r in rows if r.kind == "transcribe")
    tokens_in = sum(r.input_tokens or 0 for r in rows if r.kind == "llm")
    tokens_out = sum(r.output_tokens or 0 for r in rows if r.kind == "llm")
    configured = prices_configured()

    transcribe_cost = seconds / 60 * settings.TRANSCRIBE_PRICE_PER_MINUTE if configured["transcribe"] else None
    llm_cost = (
        tokens_in / 1_000_000 * settings.LLM_PRICE_INPUT_PER_1M
        + tokens_out / 1_000_000 * settings.LLM_PRICE_OUTPUT_PER_1M
    ) if configured["llm"] else None
    parts = [c for c in (transcribe_cost, llm_cost) if c is not None]
    return {
        "audio_minutes": round(seconds / 60, 1),
        "input_tokens": tokens_in,
        "output_tokens": tokens_out,
        "transcribe_cost": None if transcribe_cost is None else round(transcribe_cost, 4),
        "llm_cost": None if llm_cost is None else round(llm_cost, 4),
        "total_cost": round(sum(parts), 4) if parts else None,
        "prices_configured": configured,
    }
