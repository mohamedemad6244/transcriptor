"""Where an answer comes from, and questions across every meeting.

The model is told to cite a line as [mm:ss] (one meeting) or [M2 mm:ss] (several meetings).
Those marks are read back here and turned into "sources": the real transcript lines, so the
screen can jump to that moment in the recording. A mark that fits no line is dropped.
"""

import re

from sqlalchemy import text

from app.services import search_service
from app.services.llm_service import SYSTEM, LLMService
from app.utils.time_utils import format_timestamp

_TIME = r"(\d{1,2}(?::\d{2}){1,2})"
_ONE = re.compile(r"\[" + _TIME + r"\]")
_MANY = re.compile(r"\[M(\d+)[\s,،:-]+" + _TIME + r"\]")

MAX_MEETINGS = 8
MAX_LINES = 60
NOTHING_FOUND = "ملقتش كلام عن الموضوع ده في الاجتماعات اللي تقدر تشوفها."


def _seconds(mark: str) -> int:
    total = 0
    for part in mark.split(":"):
        total = total * 60 + int(part)
    return total


def _line_at(segments: list, seconds: int) -> int | None:
    """The line that starts at that second: the last line starting at or before it, as long as
    the mark is not far past that line's end."""
    best = None
    for i, seg in enumerate(segments):
        if int(float(seg.get("start", 0))) <= seconds:
            best = i
        else:
            break
    if best is None:
        return None
    seg = segments[best]
    end = float(seg.get("end", seg.get("start", 0)))
    return best if seconds <= end + 5 else None


def _source(meeting, index: int) -> dict:
    seg = (meeting.segments or [])[index]
    start = float(seg.get("start", 0))
    return {"meeting_id": meeting.id, "meeting_title": meeting.title, "index": index, "start": start,
            "time": format_timestamp(start), "text": seg.get("text", ""), "speaker": seg.get("speaker")}


def sources_in(answer: str, meeting) -> list[dict]:
    """The transcript lines of one meeting that the answer cites, in the order cited."""
    segments = meeting.segments or []
    found, seen = [], set()
    for mark in _ONE.findall(answer or ""):
        index = _line_at(segments, _seconds(mark))
        if index is not None and index not in seen:
            seen.add(index)
            found.append(_source(meeting, index))
    return found


def _match(question: str) -> str | None:
    """Any of the question's words (a question rarely has all its words in one line)."""
    words = [w for w in search_service.normalise(question).split() if len(w) >= 3]
    words = list(dict.fromkeys(words))[:12]
    return " OR ".join('"' + w.replace('"', "") + '"*' for w in words) if words else None


def _candidates(db, engine, question: str, user, project_id: int | None) -> list[tuple]:
    """[(meeting, [line positions])] for the meetings that best match, most relevant first."""
    from app.models.meeting_model import MeetingModel
    from app.services.visibility import can_see
    match = _match(question)
    if not match:
        return []
    with engine.begin() as conn:
        search_service._ensure_table(conn)
        hits = conn.execute(
            text("SELECT meeting_id, idx FROM segments_fts WHERE segments_fts MATCH :q ORDER BY rank LIMIT 300"),
            {"q": match},
        ).fetchall()
    chosen: dict[str, list] = {}
    meetings: dict[str, object] = {}
    lines = 0
    for meeting_id, idx in hits:
        if meeting_id not in meetings:
            meeting = db.get(MeetingModel, meeting_id)
            ok = (meeting is not None and can_see(user, meeting)
                  and (project_id is None or meeting.project_id == project_id))
            meetings[meeting_id] = meeting if ok else None
        meeting = meetings[meeting_id]
        if meeting is None or (meeting_id not in chosen and len(chosen) >= MAX_MEETINGS):
            continue
        size = len(meeting.segments or [])
        for i in (int(idx) - 1, int(idx), int(idx) + 1):   # the line and its neighbours, for context
            if 0 <= i < size and i not in chosen.setdefault(meeting_id, []):
                chosen[meeting_id].append(i)
                lines += 1
        if lines >= MAX_LINES:
            break
    return [(meetings[m], sorted(idxs)) for m, idxs in chosen.items()]


def ask_all(db, engine, question: str, user, project_id: int | None = None, llm: LLMService | None = None) -> dict:
    """Answer a question from every meeting this person may see."""
    found = _candidates(db, engine, question, user, project_id)
    if not found:
        return {"answer": NOTHING_FOUND, "sources": [], "meetings_searched": 0}
    blocks = []
    for number, (meeting, idxs) in enumerate(found, start=1):
        day = meeting.created_at.date().isoformat() if meeting.created_at else ""
        rows = [f"[M{number} {format_timestamp(meeting.segments[i].get('start', 0))}] {meeting.segments[i].get('text', '')}"
                for i in idxs]
        blocks.append(f"اجتماع M{number}: {meeting.title} ({day})\n" + "\n".join(rows))
    instructions = (SYSTEM + "\nقدامك سطور من كذا اجتماع. جاوب من السطور دي بس، ولو الإجابة مش فيها قول إنها مش مذكورة. "
                    "بعد كل معلومة اكتب مصدرها بنفس الشكل اللي في أول السطر، مثلاً [M2 04:12].")
    answer = (llm or LLMService())._call(instructions, "\n\n".join(blocks) + f"\n\nالسؤال: {question}", trace_name="ask_all")
    sources, seen = [], set()
    for number, mark in _MANY.findall(answer or ""):
        position = int(number) - 1
        if not 0 <= position < len(found):
            continue
        meeting = found[position][0]
        index = _line_at(meeting.segments or [], _seconds(mark))
        if index is not None and (meeting.id, index) not in seen:
            seen.add((meeting.id, index))
            sources.append(_source(meeting, index))
    return {"answer": answer, "sources": sources, "meetings_searched": len(found)}
