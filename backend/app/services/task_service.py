"""Action items ("tasks") of a meeting summary, each with a stable id.

A task used to be recognised by its text, so two tasks with the same words could not be told
apart and renaming one lost its link to Odoo. Now every action item carries an "id", and the
record of a task sent to Odoo (meeting.assignments) carries the same value as "task_id".
Records written before ids existed are still matched by text.
"""

import uuid

from app.utils.logger import logger


def new_id() -> str:
    return "t_" + uuid.uuid4().hex[:10]


def action_items(meeting) -> list[dict]:
    return [a for a in ((meeting.summary or {}).get("action_items") or []) if isinstance(a, dict)]


def finder(assignments):
    """A function: action item -> its Odoo record, or None."""
    by_id = {a["task_id"]: a for a in (assignments or []) if a.get("task_id")}
    by_text = {}
    for a in assignments or []:
        if not a.get("task_id"):
            by_text.setdefault(a.get("task"), a)

    def find(action: dict):
        return by_id.get(action.get("id")) or by_text.get(action.get("task"))

    return find


def with_ids(summary: dict | None, assignments: list | None) -> tuple[dict | None, list, bool]:
    """Give every action item an id and link each Odoo record to its item.

    An item without an id takes the task_id of an Odoo record with the same text when there is
    one (so writing the summary again keeps tasks that were already sent), else a new id.
    Returns (summary, assignments, changed)."""
    assignments = [dict(a) for a in (assignments or [])]
    if not summary or not isinstance(summary.get("action_items"), list):
        return summary, assignments, False
    changed = False
    items = []
    taken = {a.get("id") for a in summary["action_items"] if isinstance(a, dict) and a.get("id")}
    for raw in summary["action_items"]:
        if not isinstance(raw, dict):
            items.append(raw)
            continue
        item = dict(raw)
        if not item.get("id"):
            known = next((a["task_id"] for a in assignments
                          if a.get("task_id") and a["task_id"] not in taken and a.get("task") == item.get("task")), None)
            item["id"] = known or new_id()
            taken.add(item["id"])
            changed = True
        items.append(item)
    linked = set()
    for record in assignments:
        if record.get("task_id"):
            continue
        match = next((i for i in items if isinstance(i, dict) and i.get("task") == record.get("task")
                      and i["id"] not in linked), None)
        if match:
            record["task_id"] = match["id"]
            linked.add(match["id"])
            changed = True
    return ({**summary, "action_items": items} if changed else summary), assignments, changed


def locate(meeting, ref: str) -> int | None:
    """Position of an action item given its id, or its position as text ("0", "1", ...)."""
    items = (meeting.summary or {}).get("action_items") or []
    if ref.isdigit():
        return int(ref) if int(ref) < len(items) else None
    return next((i for i, a in enumerate(items) if isinstance(a, dict) and a.get("id") == ref), None)


def backfill(session_factory) -> int:
    """Add ids to meetings summarised before tasks had ids. Never raises."""
    from app.models.meeting_model import MeetingModel
    db = session_factory()
    done = 0
    try:
        for meeting in db.query(MeetingModel).filter(MeetingModel.summary.isnot(None)).all():
            summary, assignments, changed = with_ids(meeting.summary, meeting.assignments)
            if changed:
                meeting.summary, meeting.assignments = summary, assignments
                done += 1
        if done:
            db.commit()
    except Exception as error:
        db.rollback()
        logger.warning("task id backfill failed: %s", error)
    finally:
        db.close()
    return done
