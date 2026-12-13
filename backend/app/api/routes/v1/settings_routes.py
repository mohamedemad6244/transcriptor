from fastapi import APIRouter, Depends, HTTPException, status

from app.core.config import settings
from app.core.deps import get_current_user, get_db, require_instance_admin, require_roles
from app.schemas.meeting_schema import GlossarySchema, GlossaryTermSchema
from app.services import glossary_service
from app.services.transcript_cleanup import parse_glossary
from pydantic import BaseModel, SecretStr

router = APIRouter(prefix="/settings", tags=["Settings"])


class ProviderApp(BaseModel):
    client_id: str
    client_secret: SecretStr


@router.get("/integrations")
def integration_state(db=Depends(get_db), _admin=Depends(require_instance_admin)):
    from app.services import platforms
    from app.models.integration_model import Connection
    from app.repositories.settings_repository import SettingsRepository
    providers = {}
    for name in ("google", "microsoft", "zoom"):
        providers[name] = {
            "configured": all(platforms.config(name)),
            "override": bool(SettingsRepository.get(db, "oauth_app:" + name)),
            "in_use": db.query(Connection.id).filter(
                Connection.provider.in_([name, name + "-calendar"])).first() is not None,
        }
    return {"providers": providers, "callback": platforms.callback(),
            "encryption": bool(settings.INTEGRATION_KEY), "storage": settings.MEDIA_STORAGE,
            "bucket": settings.S3_BUCKET if settings.MEDIA_STORAGE == "s3" else None}


@router.put("/integrations/{name}")
def configure_app(name: str, body: ProviderApp | None = None, db=Depends(get_db),
                  _admin=Depends(require_instance_admin)):
    from app.services import platforms
    from app.repositories.settings_repository import SettingsRepository
    state = integration_state(db, _admin)
    if name not in state["providers"]:
        raise HTTPException(404)
    if state["providers"][name]["in_use"]:
        raise HTTPException(409, "Disconnect existing accounts before changing the application.")
    value = ""
    if body:
        if not settings.INTEGRATION_KEY:
            raise HTTPException(409, "Configure INTEGRATION_KEY first.")
        credentials = [body.client_id.strip(), body.client_secret.get_secret_value().strip()]
        if not all(0 < len(v) <= 4096 for v in credentials):
            raise HTTPException(422, "Both OAuth fields are required.")
        value = platforms.seal(credentials)
    SettingsRepository.set(db, "oauth_app:" + name, value)
    platforms.load_apps(db)
    return integration_state(db, _admin)


@router.post("/integrations/check-storage")
def check_storage(_admin=Depends(require_instance_admin)):
    from app.services.media_store import probe_storage
    try:
        probe_storage()
    except Exception:
        raise HTTPException(503, "Storage test failed") from None
    return {"ok": True, "storage": settings.MEDIA_STORAGE}


def _glossary_response(db):
    return {
        "terms": glossary_service.stored_terms(db),
        "env_terms": parse_glossary(settings.TRANSCRIBE_GLOSSARY),  # read-only defaults from .env
    }


@router.get("/glossary")
def get_glossary(db=Depends(get_db), _user=Depends(get_current_user)):
    return _glossary_response(db)


@router.put("/glossary")
def put_glossary(body: GlossarySchema, db=Depends(get_db), _user=Depends(require_instance_admin)):
    glossary_service.save_terms(db, body.terms)
    return _glossary_response(db)


@router.post("/glossary/terms")
def add_glossary_term(body: GlossaryTermSchema, db=Depends(get_db), _user=Depends(get_current_user)):
    """Anyone correcting a transcript can teach the glossary a new term."""
    term = body.term.strip()
    if not term:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Empty term")
    glossary_service.add_term(db, term)
    return _glossary_response(db)


@router.get("/costs")
def get_cost_settings(_user=Depends(get_current_user)):
    """Which prices are set (they live in backend/app/.env)."""
    return {
        "transcribe_price_per_minute": settings.TRANSCRIBE_PRICE_PER_MINUTE,
        "llm_price_input_per_1m": settings.LLM_PRICE_INPUT_PER_1M,
        "llm_price_output_per_1m": settings.LLM_PRICE_OUTPUT_PER_1M,
        "transcribe_model": settings.TRANSCRIBE_MODEL,
        "llm_model": settings.LLM_MODEL,
    }


# ---------- app settings editable from the Settings page ----------

@router.get("/app")
def get_app_settings(db=Depends(get_db), _admin=Depends(require_instance_admin)):
    from app.services import runtime_settings
    return runtime_settings.view(db)


@router.put("/app")
def put_app_settings(body: dict, db=Depends(get_db), _admin=Depends(require_instance_admin)):
    """Body: {NAME: "value"}. "" resets a normal field to .env; secrets keep their value
    when "" and are removed with {"clear_NAME": true}."""
    from app.services import runtime_settings
    try:
        runtime_settings.save(db, body)
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(error))
    return runtime_settings.view(db)
