"""Settings editable from the Settings page, stored in the database.

A value saved on the page overrides the same name from backend/app/.env; an empty value
falls back to .env. Overrides are applied to the live `settings` object at startup and
right after every save, so no restart is needed.
"""

from app.core.config import Settings, settings

# name -> (kind, secret). Secrets are never sent back to the browser, only "set: yes/no".
EDITABLE: dict[str, tuple[str, bool]] = {
    "OPENAI_API_KEY": ("str", True),
    "TRANSCRIBE_MODEL": ("str", False),
    "DIARIZE_MODEL": ("str", False),
    "LLM_MODEL": ("str", False),
    "TRANSCRIBE_PRICE_PER_MINUTE": ("float", False),
    "LLM_PRICE_INPUT_PER_1M": ("float", False),
    "LLM_PRICE_OUTPUT_PER_1M": ("float", False),
    "LANGFUSE_PUBLIC_KEY": ("str", False),
    "LANGFUSE_SECRET_KEY": ("str", True),
    "LANGFUSE_HOST": ("str", False),
    "MEETING_VISIBILITY": ("choice:all,own", False),
    "TRANSCRIPT_LLM_CORRECTION": ("bool", False),
}

PREFIX = "cfg:"
_env_defaults = {name: getattr(Settings(), name) for name in EDITABLE}  # what .env / code says


def _convert(name: str, raw: str):
    kind = EDITABLE[name][0]
    if kind == "float":
        value = float(raw)
        if value < 0:
            raise ValueError(f"{name} cannot be negative")
        return value
    if kind == "bool":
        return raw.strip().lower() in ("1", "true", "yes", "on")
    if kind.startswith("choice:"):
        allowed = kind.split(":", 1)[1].split(",")
        if raw not in allowed:
            raise ValueError(f"{name} must be one of {allowed}")
    return raw.strip()


def stored(db) -> dict[str, str]:
    from app.models.settings_model import AppSettingModel
    rows = db.query(AppSettingModel).filter(AppSettingModel.key.like(PREFIX + "%")).all()
    return {r.key[len(PREFIX):]: r.value for r in rows if r.key[len(PREFIX):] in EDITABLE and r.value != ""}


def apply(db) -> None:
    """Put stored overrides on the live settings object; restore .env values for cleared ones."""
    overrides = stored(db)
    for name in EDITABLE:
        if name in overrides:
            try:
                setattr(settings, name, _convert(name, overrides[name]))
                continue
            except ValueError:
                pass  # a bad stored value never blocks startup; .env wins
        setattr(settings, name, _env_defaults[name])


def save(db, values: dict[str, str | None]) -> None:
    """values: name -> new text. None or a missing name = unchanged; "" = back to .env.
    Secrets: "" also means unchanged (the page never shows them), use clear_<NAME> to remove."""
    from app.repositories.settings_repository import SettingsRepository
    for name, raw in values.items():
        if name.startswith("clear_") and raw:
            target = name[len("clear_"):]
            if target in EDITABLE:
                SettingsRepository.set(db, PREFIX + target, "")
            continue
        if name not in EDITABLE or raw is None:
            continue
        raw = str(raw).strip()
        secret = EDITABLE[name][1]
        if secret and raw == "":
            continue
        if raw != "":
            _convert(name, raw)  # raises ValueError on bad input, before anything is stored
        SettingsRepository.set(db, PREFIX + name, raw)
    apply(db)


def view(db) -> dict:
    """What the Settings page shows: current values, where they come from, secrets masked."""
    overrides = stored(db)
    out = {}
    for name, (kind, secret) in EDITABLE.items():
        current = getattr(settings, name)
        out[name] = {
            "value": None if secret else current,
            "is_set": bool(current) if secret else None,
            "source": "settings" if name in overrides else ".env",
            "kind": kind,
        }
    return out
