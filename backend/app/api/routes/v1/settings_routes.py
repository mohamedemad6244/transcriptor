from fastapi import APIRouter, Depends, HTTPException, status

from app.core.config import settings
from app.core.deps import get_current_user, get_db, require_instance_admin, require_roles
from app.schemas.meeting_schema import GlossarySchema, GlossaryTermSchema
from app.services import glossary_service
from app.services.transcript_cleanup import parse_glossary
from app.schemas.response_docs import AppSettingsDoc, CostSettingsDoc, GlossaryDoc, docs

router = APIRouter(prefix="/settings", tags=["Settings"])


def _glossary_response(db):
    return {
        "terms": glossary_service.stored_terms(db),
        "env_terms": parse_glossary(settings.TRANSCRIBE_GLOSSARY),  # read-only defaults from .env
    }


@router.get("/glossary", responses=docs(GlossaryDoc))
def get_glossary(db=Depends(get_db), _user=Depends(get_current_user)):
    return _glossary_response(db)


@router.put("/glossary", responses=docs(GlossaryDoc))
def put_glossary(body: GlossarySchema, db=Depends(get_db), _user=Depends(require_instance_admin)):
    glossary_service.save_terms(db, body.terms)
    return _glossary_response(db)


@router.post("/glossary/terms", responses=docs(GlossaryDoc))
def add_glossary_term(body: GlossaryTermSchema, db=Depends(get_db), _user=Depends(get_current_user)):
    """Anyone correcting a transcript can teach the glossary a new term."""
    term = body.term.strip()
    if not term:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Empty term")
    glossary_service.add_term(db, term)
    return _glossary_response(db)


@router.get("/costs", responses=docs(CostSettingsDoc))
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

@router.get("/app", responses=docs(AppSettingsDoc))
def get_app_settings(db=Depends(get_db), _admin=Depends(require_instance_admin)):
    from app.services import runtime_settings
    return runtime_settings.view(db)


@router.put("/app", responses=docs(AppSettingsDoc))
def put_app_settings(body: dict, db=Depends(get_db), _admin=Depends(require_instance_admin)):
    """Body: {NAME: "value"}. "" resets a normal field to .env; secrets keep their value
    when "" and are removed with {"clear_NAME": true}."""
    from app.services import runtime_settings
    try:
        runtime_settings.save(db, body)
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(error))
    return runtime_settings.view(db)
