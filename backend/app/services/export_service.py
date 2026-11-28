from app.utils.time_utils import format_timestamp


class ExportService:
    """Markdown and plain-text exports of a meeting."""

    def to_markdown(self, meeting) -> str:
        lines = [f"# {meeting.title}", "", f"Date: {meeting.created_at:%Y-%m-%d %H:%M}"]
        if meeting.context:
            lines += [f"Context: {meeting.context}"]

        summary = meeting.summary or {}
        if summary:
            lines += ["", "## Summary", summary.get("summary", "")]
            lines += ["", "## Decisions"] + self._bullets(summary.get("decisions"))
            lines += ["", "## Action items"]
            for a in summary.get("action_items") or []:
                owner = a.get("owner") or "Unassigned"
                due = a.get("due") or "No date"
                lines.append(f"- {a.get('task', '')} (Owner: {owner}, Due: {due})")
            if not summary.get("action_items"):
                lines.append("- None")
            lines += ["", "## Risks"] + self._bullets(summary.get("risks"))
            lines += ["", "## Open questions"] + self._bullets(summary.get("open_questions"))
            lines += ["", "## Next steps"] + self._bullets(summary.get("next_steps"))

        analysis = meeting.analysis or {}
        if analysis:
            lines += ["", "## Requirements"]
            for r in analysis.get("requirements") or []:
                lines.append(f"- {r.get('id', '')}: {r.get('text', '')} ({r.get('type', '')}, Priority: {r.get('priority', '')})")
            lines += ["", "## Missing requirements"]
            lines += self._bullets([f"{m.get('area', '')}: {m.get('why', '')}" for m in analysis.get("missing") or []])
            lines += ["", "## Unclear"]
            lines += self._bullets([f"{u.get('item', '')} (Ask: {u.get('question', '')})" for u in analysis.get("unclear") or []])
            lines += ["", "## Conflicts"]
            lines += self._bullets([f"{c.get('a', '')} <> {c.get('b', '')}" for c in analysis.get("conflicts") or []])
            lines += ["", "## Questions to ask"] + self._bullets(analysis.get("questions_to_ask"))

        assignments = meeting.assignments or []
        if assignments:
            lines += ["", "## Assigned in Odoo"]
            for a in assignments:
                assignee = a.get("assignee_name") or "Unassigned"
                lines.append(f"- {a.get('task', '')} ({assignee}) {a.get('odoo_task_url', '')}")

        if (meeting.notes or "").strip():
            lines += ["", "## My notes", meeting.notes]

        lines += ["", "## Full transcript"]
        for s in meeting.segments or []:
            lines.append(self._line(s))

        if meeting.segments_en:
            lines += ["", "## English transcript"]
            for s in meeting.segments_en:
                lines.append(self._line(s))

        return "\n".join(lines) + "\n"

    def to_text(self, meeting) -> str:
        return "\n".join(self._line(s) for s in (meeting.segments or [])) + "\n"

    @staticmethod
    def _line(segment) -> str:
        speaker = f"{segment['speaker']}: " if segment.get("speaker") else ""
        return f"[{format_timestamp(segment['start'])}] {speaker}{segment['text']}"

    @staticmethod
    def _bullets(items) -> list[str]:
        items = items or []
        return [f"- {item}" for item in items] or ["- None"]
