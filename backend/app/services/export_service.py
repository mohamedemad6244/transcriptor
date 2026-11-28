from app.utils.time_utils import format_timestamp


class ExportService:
    """Markdown and plain-text exports of a meeting."""

    def to_markdown(self, meeting) -> str:
        lines = [f"# {meeting.title}", "", f"التاريخ: {meeting.created_at:%Y-%m-%d %H:%M}"]
        if meeting.context:
            lines += [f"الموضوع: {meeting.context}"]

        summary = meeting.summary or {}
        if summary:
            lines += ["", "## الملخص", summary.get("summary", "")]
            lines += ["", "## القرارات"] + self._bullets(summary.get("decisions"))
            lines += ["", "## المهام"]
            for a in summary.get("action_items") or []:
                owner = a.get("owner") or "غير محدد"
                due = a.get("due") or "غير محدد"
                lines.append(f"- {a.get('task', '')} (المسؤول: {owner}، الموعد: {due})")
            if not summary.get("action_items"):
                lines.append("- لا يوجد")
            lines += ["", "## المخاطر"] + self._bullets(summary.get("risks"))
            lines += ["", "## أسئلة مفتوحة"] + self._bullets(summary.get("open_questions"))
            lines += ["", "## الخطوات الجاية"] + self._bullets(summary.get("next_steps"))

        analysis = meeting.analysis or {}
        if analysis:
            lines += ["", "## المتطلبات"]
            for r in analysis.get("requirements") or []:
                lines.append(f"- {r.get('id', '')}: {r.get('text', '')} ({r.get('type', '')}، الأولوية: {r.get('priority', '')})")
            lines += ["", "## متطلبات ناقصة"]
            lines += self._bullets([f"{m.get('area', '')}: {m.get('why', '')}" for m in analysis.get("missing") or []])
            lines += ["", "## غير واضح"]
            lines += self._bullets([f"{u.get('item', '')} (سؤال: {u.get('question', '')})" for u in analysis.get("unclear") or []])
            lines += ["", "## تعارضات"]
            lines += self._bullets([f"{c.get('a', '')} <> {c.get('b', '')}" for c in analysis.get("conflicts") or []])
            lines += ["", "## أسئلة تتسأل"] + self._bullets(analysis.get("questions_to_ask"))

        assignments = meeting.assignments or []
        if assignments:
            lines += ["", "## مهام اتسندت في Odoo"]
            for a in assignments:
                assignee = a.get("assignee_name") or "بدون مسؤول"
                lines.append(f"- {a.get('task', '')} ({assignee}) {a.get('odoo_task_url', '')}")

        if (meeting.notes or "").strip():
            lines += ["", "## ملاحظاتي", meeting.notes]

        lines += ["", "## النص الكامل"]
        for s in meeting.segments or []:
            lines.append(f"[{format_timestamp(s['start'])}] {s['text']}")

        if meeting.segments_en:
            lines += ["", "## English Transcript"]
            for s in meeting.segments_en:
                lines.append(f"[{format_timestamp(s['start'])}] {s['text']}")

        return "\n".join(lines) + "\n"

    def to_text(self, meeting) -> str:
        return "\n".join(
            f"[{format_timestamp(s['start'])}] {s['text']}" for s in (meeting.segments or [])
        ) + "\n"

    @staticmethod
    def _bullets(items) -> list[str]:
        items = items or []
        return [f"- {item}" for item in items] or ["- لا يوجد"]
