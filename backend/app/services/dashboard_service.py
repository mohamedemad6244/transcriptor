"""Numbers for the Overview page and the meeting cards."""

from datetime import date, datetime, timedelta

from app.models.meeting_model import MeetingModel
from app.models.usage_model import UsageLogModel
from app.services.usage_service import cost_of

IN_PROGRESS = ("uploaded", "transcribing")


def _action_items(meeting) -> list[dict]:
    return (meeting.summary or {}).get("action_items") or []


def _assigned_tasks(meeting) -> set[str]:
    return {a.get("task") for a in (meeting.assignments or [])}


def excerpt(meeting, limit: int = 160) -> str:
    text = ((meeting.summary or {}).get("summary") or "").strip()
    if not text and meeting.segments:
        text = " ".join(s.get("text", "") for s in meeting.segments[:3]).strip()
    return text if len(text) <= limit else text[:limit].rsplit(" ", 1)[0] + "..."


def list_item(meeting) -> dict:
    """A meeting row for the list/cards, with the extra fields the cards show."""
    actions = _action_items(meeting)
    assigned = _assigned_tasks(meeting)
    return {
        "id": meeting.id,
        "title": meeting.title,
        "filename": meeting.filename,
        "status": meeting.status,
        "error": meeting.error,
        "progress_done": meeting.progress_done or 0,
        "progress_total": meeting.progress_total or 0,
        "duration": meeting.duration,
        "has_video": bool(meeting.has_video),
        "created_at": meeting.created_at,
        "summary_excerpt": excerpt(meeting),
        "action_items": len(actions),
        "open_action_items": sum(1 for a in actions if a.get("task") not in assigned),
        "project_id": getattr(meeting, "project_id", None),
        "tags": getattr(meeting, "tags", None) or [],
        "owner_id": getattr(meeting, "owner_id", None),
        "owner_name": getattr(meeting, "owner_name", "") or "",
    }


def _parse_day(value) -> date | None:
    """Only real ISO dates count. LLM 'due' text like 'next week' is ignored on purpose."""
    if not value or not isinstance(value, str):
        return None
    try:
        return date.fromisoformat(value[:10])
    except ValueError:
        return None


def overview(db, today: date | None = None, weeks: int = 12, user=None) -> dict:
    today = today or datetime.utcnow().date()
    from app.services.visibility import visible
    meetings = visible(user, db.query(MeetingModel).order_by(MeetingModel.created_at.desc()).all())

    # --- counters --------------------------------------------------------------
    total_seconds = sum(m.duration or 0 for m in meetings if m.status == "transcribed")
    open_tasks, overdue, due_soon = [], 0, 0
    for m in meetings:
        assigned = {a.get("task"): a for a in (m.assignments or [])}
        for action in _action_items(m):
            record = assigned.get(action.get("task"))
            deadline = _parse_day((record or {}).get("deadline")) or _parse_day(action.get("due"))
            if deadline and record:
                if deadline < today:
                    overdue += 1
                elif deadline <= today + timedelta(days=7):
                    due_soon += 1
            if not record:
                open_tasks.append({
                    "meeting_id": m.id,
                    "meeting_title": m.title,
                    "task": action.get("task", ""),
                    "owner": action.get("owner"),
                    "due": action.get("due"),
                    "time": action.get("time"),
                })

    # --- weekly series (Monday-based weeks, oldest first) -------------------------
    this_monday = today - timedelta(days=today.weekday())
    starts = [this_monday - timedelta(weeks=i) for i in range(weeks - 1, -1, -1)]
    series = {s: {"week": s.isoformat(), "meetings": 0, "minutes": 0.0} for s in starts}
    for m in meetings:
        if not m.created_at:
            continue
        day = m.created_at.date()
        monday = day - timedelta(days=day.weekday())
        if monday in series:
            series[monday]["meetings"] += 1
            series[monday]["minutes"] += round((m.duration or 0) / 60, 1)

    # --- cost: this calendar month ---------------------------------------------------
    month_start = datetime(today.year, today.month, 1)
    usage_rows = db.query(UsageLogModel).filter(UsageLogModel.created_at >= month_start).all()

    return {
        "totals": {
            "meetings": len(meetings),
            "transcribed": sum(1 for m in meetings if m.status == "transcribed"),
            "in_progress": sum(1 for m in meetings if m.status in IN_PROGRESS),
            "failed": sum(1 for m in meetings if m.status == "failed"),
            "hours": round(total_seconds / 3600, 1),
            "open_tasks": len(open_tasks),
            "overdue_tasks": overdue,
            "due_this_week": due_soon,
        },
        "weekly": [{**v, "minutes": round(v["minutes"], 1)} for v in series.values()],
        "cost_this_month": cost_of(usage_rows),
        "recent_meetings": [list_item(m) for m in meetings[:6]],
        "open_tasks": open_tasks[:8],
    }
