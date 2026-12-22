"""Detailed Odoo task descriptions, written as Markdown (converted to HTML on send).

Structure of a draft:
  ## Brief                 what to do and why (AI, from the meeting)
  ## Requirements          concrete points (AI)
  ## Acceptance criteria   checkboxes to verify it is done (AI)
  ## Source                meeting link at the exact moment, date, owner, due
  ## What was said         the transcript lines around that moment

The AI part is optional: without it (or if the call fails) the draft still has the
brief from the meeting summary, the source and the quote.
"""

from app.utils.logger import logger
from app.utils.time_utils import format_timestamp

QUOTE_WINDOW_SECONDS = 12
MAX_QUOTE_LINES = 4
MAX_LINE_CHARS = 220      # old meetings can be one huge segment
MAX_QUOTE_CHARS = 600
MAX_REQUIREMENTS = 4
MAX_ACCEPTANCE = 3


def _seconds(label: str | None) -> float | None:
    if not label:
        return None
    try:
        parts = [float(p) for p in str(label).strip("[] ").split(":")]
    except ValueError:
        return None
    total = 0.0
    for part in parts:
        total = total * 60 + part
    return total


def quote(meeting, time_label: str | None) -> list[str]:
    """Transcript lines within QUOTE_WINDOW_SECONDS of the moment the task was mentioned."""
    at = _seconds(time_label)
    if at is None:
        return []
    lines = []
    for seg in meeting.segments or []:
        start = float(seg.get("start", 0))
        if at - QUOTE_WINDOW_SECONDS <= start <= at + QUOTE_WINDOW_SECONDS:
            speaker = f"{seg['speaker']}: " if seg.get("speaker") else ""
            lines.append(f"[{format_timestamp(start)}] {speaker}{_clip(seg.get('text', '').strip(), MAX_LINE_CHARS)}")
    kept, used = [], 0
    for line in lines[:MAX_QUOTE_LINES]:
        if used + len(line) > MAX_QUOTE_CHARS and kept:
            break
        kept.append(line)
        used += len(line)
    return kept


def _clip(text: str, limit: int) -> str:
    """Cut at a word boundary and mark the cut."""
    if len(text) <= limit:
        return text
    return text[:limit].rsplit(" ", 1)[0].rstrip(" ،,.") + " …"


def _first_sentences(text: str, count: int) -> str:
    """The first `count` sentences, so the template brief stays short."""
    import re
    parts = [p.strip() for p in re.split(r"(?<=[.!?؟])\s+", (text or "").strip()) if p.strip()]
    return " ".join(parts[:count])


def build_markdown(meeting, action: dict, ai: dict | None, app_url: str = "") -> str:
    brief = (ai or {}).get("brief") or _first_sentences((meeting.summary or {}).get("summary", ""), 2) or action.get("task", "")
    requirements = [r for r in (ai or {}).get("requirements") or [] if r][:MAX_REQUIREMENTS]
    acceptance = [a for a in (ai or {}).get("acceptance") or [] if a][:MAX_ACCEPTANCE]

    md = ["## Brief", brief.strip(), ""]
    if requirements:
        md += ["## Requirements", *[f"- {r}" for r in requirements], ""]
    if acceptance:
        md += ["## Acceptance criteria", *[f"- [ ] {a}" for a in acceptance], ""]

    at = _seconds(action.get("time"))
    link = ""
    if app_url:
        link = f"{app_url.rstrip('/')}/meetings/{meeting.id}?tab=transcript" + (f"&t={int(at)}" if at is not None else "")
    title = f"[{meeting.title}]({link})" if link else meeting.title
    md += ["## Source", f"- **Meeting:** {title}"]
    if meeting.created_at:
        md.append(f"- **Date:** {meeting.created_at:%Y-%m-%d %H:%M}")
    if action.get("time"):
        md.append(f"- **Mentioned at:** {action['time']}")
    if action.get("owner"):
        md.append(f"- **Owner (from the meeting):** {action['owner']}")
    if action.get("due"):
        md.append(f"- **Due (from the meeting):** {action['due']}")

    said = quote(meeting, action.get("time"))
    if said:
        md += ["", "## What was said", *[f"> {line}" for line in said]]
    return "\n".join(md).strip() + "\n"


def drafts(meeting, tasks: list[str], app_url: str = "", use_ai: bool = True, llm=None,
           task_ids: list[str] | None = None) -> list[dict]:
    """[{task_id, task, markdown, ai}] for action items of one meeting, picked by id (task_ids)
    or, as before, by their text (tasks)."""
    items = [a for a in (meeting.summary or {}).get("action_items") or [] if isinstance(a, dict)]
    by_id = {a.get("id"): a for a in items if a.get("id")}
    actions = {a.get("task"): a for a in items}
    chosen = [by_id[i] for i in (task_ids or []) if i in by_id]
    chosen += [actions.get(task) or {"task": task} for task in tasks]

    ai_by_index: dict[int, dict] = {}
    if use_ai and chosen:
        try:
            from app.services.llm_service import LLMService
            ai_by_index = {item.get("i"): item for item in (llm or LLMService()).task_details(meeting, [a["task"] for a in chosen])}
        except Exception as error:  # the template draft is still useful
            logger.warning("task details by AI failed for %s: %s", meeting.id, error)

    return [
        {"task_id": action.get("id", ""), "task": action["task"], "markdown": build_markdown(meeting, action, ai_by_index.get(i), app_url),
         "ai": i in ai_by_index}
        for i, action in enumerate(chosen)
    ]
