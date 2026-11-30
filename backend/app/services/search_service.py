"""Search every transcript line of every meeting.

Uses SQLite FTS5 (built into Python's sqlite3). Both the indexed text and the query go
through the same Arabic normalisation, so a search finds a word whatever its
diacritics, alef form (أ إ آ ا), alef maqsura (ى/ي) or tatweel.
"""

import re
import unicodedata

from sqlalchemy import text

from app.utils.logger import logger

_DIACRITICS = re.compile("[ً-ْٰ]")
_CHAR_MAP = str.maketrans({
    "آ": "ا", "أ": "ا", "إ": "ا", "ٱ": "ا",  # alef forms -> ا
    "ى": "ي",  # ى -> ي
    "ـ": None,      # tatweel
})


# Article and one-letter prefixes glued to Arabic words: "والاوردر" -> "اوردر".
_PREFIXES = ("وال", "بال", "كال", "فال", "لل", "ال")


def _strip_prefix(word: str) -> str:
    for prefix in _PREFIXES:
        if word.startswith(prefix) and len(word) - len(prefix) >= 2:
            return word[len(prefix):]
    return word


def normalise(value: str) -> str:
    value = _DIACRITICS.sub("", value or "").translate(_CHAR_MAP).lower()
    value = "".join(" " if unicodedata.category(ch)[0] in "PS" else ch for ch in value)
    return " ".join(_strip_prefix(w) for w in value.split())


def _ensure_table(conn) -> None:
    conn.exec_driver_sql(
        "CREATE VIRTUAL TABLE IF NOT EXISTS segments_fts USING fts5("
        "meeting_id UNINDEXED, idx UNINDEXED, start UNINDEXED, body, tokenize='unicode61')"
    )


def index_meeting(engine, meeting) -> None:
    """(Re)index one meeting's lines. Never raises: search must not break transcription."""
    try:
        with engine.begin() as conn:
            _ensure_table(conn)
            conn.execute(text("DELETE FROM segments_fts WHERE meeting_id = :m"), {"m": meeting.id})
            rows = [
                {"m": meeting.id, "i": i, "s": float(seg.get("start", 0)), "b": normalise(seg.get("text", ""))}
                for i, seg in enumerate(meeting.segments or [])
                if (seg.get("text") or "").strip()
            ]
            if rows:
                conn.execute(text("INSERT INTO segments_fts (meeting_id, idx, start, body) VALUES (:m, :i, :s, :b)"), rows)
    except Exception as error:
        logger.warning("search index update failed for %s: %s", meeting.id, error)


def remove_meeting(engine, meeting_id: str) -> None:
    try:
        with engine.begin() as conn:
            _ensure_table(conn)
            conn.execute(text("DELETE FROM segments_fts WHERE meeting_id = :m"), {"m": meeting_id})
    except Exception as error:
        logger.warning("search index delete failed for %s: %s", meeting_id, error)


INDEX_VERSION = "2"  # bump when normalise() changes, so old indexes are rebuilt


def backfill(engine, session_factory) -> int:
    """Index existing meetings when the index is empty or built by an older normalise()."""
    from app.models.meeting_model import MeetingModel
    with engine.begin() as conn:
        _ensure_table(conn)
        conn.exec_driver_sql("CREATE TABLE IF NOT EXISTS search_meta (key TEXT PRIMARY KEY, value TEXT)")
        version = conn.exec_driver_sql("SELECT value FROM search_meta WHERE key = 'version'").scalar()
        count = conn.exec_driver_sql("SELECT count(*) FROM segments_fts").scalar()
        if count and version == INDEX_VERSION:
            return 0
        conn.exec_driver_sql("DELETE FROM segments_fts")
        conn.exec_driver_sql("INSERT OR REPLACE INTO search_meta (key, value) VALUES ('version', ?)", (INDEX_VERSION,))
    db = session_factory()
    try:
        meetings = db.query(MeetingModel).filter(MeetingModel.status == "transcribed").all()
        for meeting in meetings:
            index_meeting(engine, meeting)
        return len(meetings)
    finally:
        db.close()


def build_match(query: str) -> str | None:
    """User text -> FTS5 MATCH expression: every word must appear, as a prefix."""
    words = [w for w in normalise(query).split() if w]
    if not words:
        return None
    # quote each word so FTS5 operators typed by the user (AND, *, ") are treated as text
    return " AND ".join('"' + w.replace('"', '') + '"*' for w in words[:8])


def search(db, engine, query: str, project_id: int | None = None, limit: int = 50) -> list[dict]:
    from app.models.meeting_model import MeetingModel
    match = build_match(query)
    if not match:
        return []
    with engine.begin() as conn:
        _ensure_table(conn)
        hits = conn.execute(
            text("SELECT meeting_id, idx, start FROM segments_fts WHERE segments_fts MATCH :q ORDER BY rank LIMIT :n"),
            {"q": match, "n": limit * 3},
        ).fetchall()

    meetings: dict[str, MeetingModel] = {}
    results = []
    for meeting_id, idx, start in hits:
        meeting = meetings.get(meeting_id) or db.get(MeetingModel, meeting_id)
        if meeting is None:
            continue
        meetings[meeting_id] = meeting
        if project_id is not None and meeting.project_id != project_id:
            continue
        segments = meeting.segments or []
        idx = int(idx)
        if idx >= len(segments):
            continue
        results.append({
            "meeting_id": meeting.id,
            "meeting_title": meeting.title,
            "meeting_date": meeting.created_at.isoformat() if meeting.created_at else None,
            "project_id": meeting.project_id,
            "index": idx,
            "start": float(start),
            "text": segments[idx].get("text", ""),
        })
        if len(results) >= limit:
            break
    return results
