/**
 * Markdown -> HTML for previewing Odoo task descriptions. Same rules as the backend
 * converter (backend/app/utils/markdown_html.py), which produces what Odoo stores.
 * Text is escaped first, so the preview cannot run injected markup.
 */

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function inline(text: string): string {
  return escape(text)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
}

export function markdownToHtml(markdown: string): string {
  const out: string[] = [];
  let list: 'ul' | 'ol' | null = null;
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length) out.push(`<p dir="auto">${paragraph.map(inline).join('<br/>')}</p>`);
    paragraph = [];
  };
  const close = () => {
    if (list) out.push(`</${list}>`);
    list = null;
  };

  for (const raw of markdown.split('\n')) {
    const line = raw.trim();
    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    const check = line.match(/^[-*]\s+\[( |x|X)\]\s+(.*)$/);
    const bullet = line.match(/^[-*]\s+(.*)$/);
    const number = line.match(/^\d+[.)]\s+(.*)$/);
    if (!line) { flush(); close(); }
    else if (heading) { flush(); close(); const lvl = Math.min(heading[1].length + 1, 5); out.push(`<h${lvl} dir="auto">${inline(heading[2])}</h${lvl}>`); }
    else if (check || bullet || number) {
      flush();
      const tag = number && !bullet ? 'ol' : 'ul';
      if (list !== tag) { close(); out.push(`<${tag}>`); list = tag; }
      const body = check ? `${check[1].toLowerCase() === 'x' ? '☑' : '☐'} ${inline(check[2])}` : inline((bullet || number)![1]);
      out.push(`<li dir="auto">${body}</li>`);
    } else if (line.startsWith('>')) { flush(); close(); out.push(`<blockquote dir="auto">${inline(line.replace(/^>\s*/, ''))}</blockquote>`); }
    else { close(); paragraph.push(line); }
  }
  flush();
  close();
  return out.join('\n');
}
