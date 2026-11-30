import re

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


# ---------------------------------------------------------------------------------
# Word (.docx)
# ---------------------------------------------------------------------------------

_ARABIC_LETTER = re.compile(r"[؀-ۿ]")


def _is_rtl(value: str) -> bool:
    return bool(_ARABIC_LETTER.search(value or ""))


def _set_rtl(paragraph, rtl: bool) -> None:
    """Word needs <w:bidi/> on the paragraph and <w:rtl/> on each run for Arabic."""
    from docx.enum.text import WD_ALIGN_PARAGRAPH
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn
    if not rtl:
        return
    p_pr = paragraph._p.get_or_add_pPr()
    if p_pr.find(qn("w:bidi")) is None:
        p_pr.append(OxmlElement("w:bidi"))
    paragraph.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    for run in paragraph.runs:
        r_pr = run._r.get_or_add_rPr()
        if r_pr.find(qn("w:rtl")) is None:
            r_pr.append(OxmlElement("w:rtl"))


def to_docx(meeting) -> bytes:
    """A Word report: summary, decisions, action items, requirements, notes, transcript."""
    import io
    from docx import Document
    from docx.shared import Pt

    doc = Document()
    style = doc.styles["Normal"]
    style.font.name = "Arial"  # has Arabic glyphs on every Windows/Office install
    style.font.size = Pt(11)

    def heading(value: str, level: int = 1):
        _set_rtl(doc.add_heading(value, level=level), _is_rtl(value))

    def para(value: str, bold_prefix: str = ""):
        p = doc.add_paragraph()
        if bold_prefix:
            p.add_run(bold_prefix).bold = True
        p.add_run(value or "")
        _set_rtl(p, _is_rtl(bold_prefix + (value or "")))
        return p

    def bullets(items):
        items = [i for i in (items or []) if i]
        if not items:
            para("-")
        for item in items:
            p = doc.add_paragraph(str(item), style="List Bullet")
            _set_rtl(p, _is_rtl(str(item)))

    heading(meeting.title, 0)
    para(f"{meeting.created_at:%Y-%m-%d %H:%M}")
    if meeting.context:
        para(meeting.context)

    summary = meeting.summary or {}
    if summary:
        heading("الملخص")
        para(summary.get("summary", ""))
        heading("القرارات", 2)
        bullets(summary.get("decisions"))
        heading("المهام", 2)
        actions = summary.get("action_items") or []
        if actions:
            table = doc.add_table(rows=1, cols=3)
            table.style = "Light Grid Accent 1"
            for cell, label in zip(table.rows[0].cells, ("المهمة", "المسؤول", "الموعد")):
                cell.text = label
            for a in actions:
                row = table.add_row().cells
                row[0].text = a.get("task", "")
                row[1].text = a.get("owner") or "-"
                row[2].text = a.get("due") or "-"
            for row in table.rows:
                for cell in row.cells:
                    for p in cell.paragraphs:
                        _set_rtl(p, True)
        else:
            para("-")
        heading("المخاطر", 2)
        bullets(summary.get("risks"))
        heading("أسئلة مفتوحة", 2)
        bullets(summary.get("open_questions"))
        heading("الخطوات الجاية", 2)
        bullets(summary.get("next_steps"))

    analysis = meeting.analysis or {}
    if analysis:
        heading("المتطلبات")
        bullets([f"{r.get('id', '')}: {r.get('text', '')} ({r.get('priority', '')})" for r in analysis.get("requirements") or []])
        heading("متطلبات ناقصة", 2)
        bullets([f"{m.get('area', '')}: {m.get('why', '')}" for m in analysis.get("missing") or []])
        heading("أسئلة تتسأل", 2)
        bullets(analysis.get("questions_to_ask"))

    if (meeting.notes or "").strip():
        heading("ملاحظاتي")
        for line in meeting.notes.splitlines():
            para(line)

    heading("النص الكامل")
    for seg in meeting.segments or []:
        speaker = f"{seg['speaker']}: " if seg.get("speaker") else ""
        para(f"{speaker}{seg.get('text', '')}", bold_prefix=f"[{format_timestamp(seg['start'])}] ")

    out = io.BytesIO()
    doc.save(out)
    return out.getvalue()
