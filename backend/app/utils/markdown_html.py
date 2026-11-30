"""A small Markdown -> HTML converter for Odoo task descriptions (Odoo stores HTML).

Supports what task drafts use: # headings, - / * / 1. lists, > quotes, **bold**,
*italic*, `code`, [links](url), and paragraphs. Everything is HTML-escaped first, so
text from transcripts can never inject markup. Each block gets dir="auto" so Arabic
lines read right to left inside Odoo.
"""

import html
import re

_LINK = re.compile(r"\[([^\]]+)\]\((https?://[^)\s]+)\)")
_BOLD = re.compile(r"\*\*(.+?)\*\*")
_ITALIC = re.compile(r"(?<!\*)\*(?!\s)(.+?)(?<!\s)\*(?!\*)")
_CODE = re.compile(r"`([^`]+)`")


def _inline(text: str) -> str:
    text = html.escape(text, quote=False)
    text = _CODE.sub(r"<code>\1</code>", text)
    text = _LINK.sub(lambda m: f'<a href="{html.escape(m.group(2))}">{m.group(1)}</a>', text)
    text = _BOLD.sub(r"<strong>\1</strong>", text)
    text = _ITALIC.sub(r"<em>\1</em>", text)
    return text


def to_html(markdown: str) -> str:
    out: list[str] = []
    list_tag: str | None = None
    paragraph: list[str] = []

    def flush_paragraph():
        if paragraph:
            out.append(f'<p dir="auto">{"<br/>".join(_inline(line) for line in paragraph)}</p>')
            paragraph.clear()

    def close_list():
        nonlocal list_tag
        if list_tag:
            out.append(f"</{list_tag}>")
            list_tag = None

    for raw in (markdown or "").splitlines():
        line = raw.rstrip()
        stripped = line.strip()
        heading = re.match(r"^(#{1,4})\s+(.*)$", stripped)
        bullet = re.match(r"^[-*]\s+(.*)$", stripped)
        number = re.match(r"^\d+[.)]\s+(.*)$", stripped)
        checkbox = re.match(r"^[-*]\s+\[( |x|X)\]\s+(.*)$", stripped)

        if not stripped:
            flush_paragraph()
            close_list()
        elif heading:
            flush_paragraph()
            close_list()
            level = min(len(heading.group(1)) + 1, 5)  # h2..h5: Odoo's own title stays the h1
            out.append(f'<h{level} dir="auto">{_inline(heading.group(2))}</h{level}>')
        elif checkbox or bullet or number:
            flush_paragraph()
            tag = "ol" if number and not bullet else "ul"
            if list_tag != tag:
                close_list()
                out.append(f"<{tag}>")
                list_tag = tag
            if checkbox:
                mark = "☑" if checkbox.group(1).lower() == "x" else "☐"
                out.append(f'<li dir="auto">{mark} {_inline(checkbox.group(2))}</li>')
            else:
                out.append(f'<li dir="auto">{_inline((bullet or number).group(1))}</li>')
        elif stripped.startswith(">"):
            flush_paragraph()
            close_list()
            out.append(f'<blockquote dir="auto">{_inline(stripped.lstrip("> ").strip())}</blockquote>')
        else:
            close_list()
            paragraph.append(stripped)

    flush_paragraph()
    close_list()
    return "\n".join(out)
