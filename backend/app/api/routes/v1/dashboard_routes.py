from fastapi import APIRouter, Depends

from app.core.deps import get_current_user, get_db
from app.services import dashboard_service
from app.schemas.response_docs import DigestDoc, OverviewDoc, docs

router = APIRouter(tags=["Dashboard"])


@router.get("/dashboard/digest", responses=docs(DigestDoc))
def weekly_digest(db=Depends(get_db), user=Depends(get_current_user)):
    return dashboard_service.weekly_digest(db, user)


@router.get("/dashboard/overview", responses=docs(OverviewDoc))
def overview(db=Depends(get_db), _user=Depends(get_current_user)):
    """Counters, weekly activity, this month's cost, recent meetings and open tasks."""
    return dashboard_service.overview(db, user=_user)
