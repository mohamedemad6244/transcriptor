"""Numbers for the Overview page and the meeting cards."""

from datetime import date, datetime, timedelta

from app.models.meeting_model import MeetingModel
from app.models.usage_model import UsageLogModel
from app.services.task_service import finder
from app.services.usage_service import cost_of

IN_PROGRESS = ("uploaded", "transcribing")


def _action_items(meeting) -> list[dict]:
    return (meeting.summary or {}).get("action_items") or []


def _open_count(meeting) -> int:
    from app.services.task_service import finder
    find = finder(meeting.assignments)
    return sum(1 for a in _action_items(meeting) if isinstance(a, dict) and not find(a))


def excerpt(meeting, limit: int = 160) -> str:
    text = ((meeting.summary or {}).get("summary") or "").strip()
    if not text and meeting.segments:
        text = " ".join(s.get("text", "") for s in meeting.segments[:3]).strip()
    return text if len(text) <= limit else text[:limit].rsplit(" ", 1)[0] + "..."


def list_item(meeting) -> dict:
    """A meeting row for the list/cards, with the extra fields the cards show."""
    actions = _action_items(meeting)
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
        "open_action_items": _open_count(meeting),
        "has_summary": bool((meeting.summary or {}).get("summary")),
        "decisions": len((meeting.summary or {}).get("decisions") or []),
        "requirements": len((meeting.analysis or {}).get("requirements") or []),
        "unclear": len((meeting.analysis or {}).get("unclear") or []) + len((meeting.analysis or {}).get("missing") or []),
        "speakers": len({s.get("speaker") for s in (meeting.segments or []) if s.get("speaker")}),
        "has_notes": bool((meeting.notes or "").strip()),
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


def weekly_digest(db, user, today: date | None = None) -> dict:
    from app.services.visibility import visible

    today = today or datetime.utcnow().date()
    start = today - timedelta(days=today.weekday())
    end = start + timedelta(days=7)
    rows = db.query(MeetingModel).filter(
        MeetingModel.created_at >= datetime.combine(start, datetime.min.time()),
        MeetingModel.created_at < datetime.combine(end, datetime.min.time()),
    ).order_by(MeetingModel.created_at.desc()).all()
    outcomes = []
    for meeting in visible(user, rows):
        summary = meeting.summary or {}
        source = {"meeting_id": meeting.id, "meeting_title": meeting.title, "project_id": meeting.project_id}
        for kind, field in (("decision", "decisions"), ("task", "action_items"), ("question", "open_questions")):
            for item in summary.get(field) or []:
                if isinstance(item, str) and item.strip():
                    outcomes.append({**source, "kind": kind, "text": item})
                elif kind == "task" and isinstance(item, dict) and item.get("task"):
                    outcomes.append({**source, "kind": kind, "text": item["task"], "time": item.get("time"),
                                     "owner": item.get("owner"), "due": item.get("due")})
    return {"start": start.isoformat(), "end": (end - timedelta(days=1)).isoformat(), "outcomes": outcomes}


def overview(db, today: date | None = None, weeks: int = 12, user=None) -> dict:
    today = today or datetime.utcnow().date()
    from app.services.visibility import visible
    meetings = visible(user, db.query(MeetingModel).order_by(MeetingModel.created_at.desc()).all())

    # --- counters --------------------------------------------------------------
    total_seconds = sum(m.duration or 0 for m in meetings if m.status == "transcribed")
    open_tasks, overdue, due_soon = [], 0, 0
    questions = []
    for m in meetings:
        questions.extend({"meeting_id": m.id, "meeting_title": m.title, "text": question}
                         for question in (m.summary or {}).get("open_questions") or [] if isinstance(question, str) and question.strip())
        find = finder(m.assignments)
        for action in _action_items(m):
            record = find(action)
            deadline = _parse_day((record or {}).get("deadline")) or _parse_day(action.get("due"))
            if deadline and record:
                if deadline < today:
                    overdue += 1
                elif deadline <= today + timedelta(days=7):
                    due_soon += 1
            if not record:
                open_tasks.append({
                    "task_id": action.get("id", ""),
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
    current_projects = set()
    for m in meetings:
        if not m.created_at:
            continue
        day = m.created_at.date()
        monday = day - timedelta(days=day.weekday())
        if monday == this_monday and m.project_id is not None:
            current_projects.add(m.project_id)
        if monday in series:
            series[monday]["meetings"] += 1
            series[monday]["minutes"] += round((m.duration or 0) / 60, 1)

    # --- cost: this calendar month ---------------------------------------------------
    month_start = datetime(today.year, today.month, 1)
    usage_rows = db.query(UsageLogModel).filter(UsageLogModel.created_at >= month_start).all()

    return {
        "totals": {
            "meetings": len(meetings),
            "projects_this_week": len(current_projects),
            "transcribed": sum(1 for m in meetings if m.status == "transcribed"),
            "in_progress": sum(1 for m in meetings if m.status in IN_PROGRESS),
            "failed": sum(1 for m in meetings if m.status == "failed"),
            "hours": round(total_seconds / 3600, 1),
            "open_tasks": len(open_tasks),
            "open_questions": len(questions),
            "overdue_tasks": overdue,
            "due_this_week": due_soon,
        },
        "weekly": [{**v, "minutes": round(v["minutes"], 1)} for v in series.values()],
        "cost_this_month": cost_of(usage_rows),
        "recent_meetings": [list_item(m) for m in meetings[:6]],
        "open_tasks": open_tasks[:8],
        "open_questions": questions,
        "insights": insights(db, meetings),
    }


def insights(db, meetings) -> dict:
    """Small facts for the Overview page, all from data already stored (no Odoo call)."""
    from collections import Counter
    from app.models.project_model import ProjectModel

    ready = [m for m in meetings if m.status == "transcribed"]
    actions = [(m, a) for m in ready for a in _action_items(m)]
    sent = [a for m in ready for a in (m.assignments or []) if a.get("odoo_task_id")]

    owners = Counter((a.get("owner") or "").strip() for _, a in actions if (a.get("owner") or "").strip())
    no_owner = sum(1 for _, a in actions if not (a.get("owner") or "").strip())
    no_due = sum(1 for _, a in actions if not (a.get("due") or "").strip())

    unclear = sum(len((m.analysis or {}).get("unclear") or []) + len((m.analysis or {}).get("missing") or []) for m in ready)
    conflicts = sum(len((m.analysis or {}).get("conflicts") or []) for m in ready)
    risks = sum(len((m.summary or {}).get("risks") or []) for m in ready)

    minutes_by_project = Counter()
    for m in ready:
        if getattr(m, "project_id", None):
            minutes_by_project[m.project_id] += (m.duration or 0) / 60
    top_project = None
    if minutes_by_project:
        pid, minutes = minutes_by_project.most_common(1)[0]
        project = db.query(ProjectModel).filter(ProjectModel.id == pid).first()
        if project:
            top_project = {"id": pid, "name": project.name, "minutes": round(minutes)}

    durations = [m.duration for m in ready if m.duration]
    return {
        "avg_minutes": round(sum(durations) / len(durations) / 60, 1) if durations else 0,
        "no_summary": sum(1 for m in ready if not (m.summary or {}).get("summary")),
        "no_analysis": sum(1 for m in ready if not m.analysis),
        "no_project": sum(1 for m in ready if not getattr(m, "project_id", None)),
        "action_items": len(actions),
        "tasks_no_owner": no_owner,
        "tasks_no_due": no_due,
        "sent_to_odoo": len(sent),
        "done_in_odoo": sum(1 for a in sent if a.get("odoo_closed")),
        "unclear": unclear,
        "conflicts": conflicts,
        "risks": risks,
        "top_owners": [{"name": n, "tasks": c} for n, c in owners.most_common(5)],
        "top_project": top_project,
    }
