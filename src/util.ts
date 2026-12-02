export function uid(prefix = ''): string {
  const r = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
    : Math.random().toString(36).slice(2, 14);
  return prefix + r;
}

export const now = () => Date.now();

export function clone<T>(v: T): T {
  return typeof structuredClone === 'function' ? structuredClone(v) : JSON.parse(JSON.stringify(v));
}

/** Allow only basic formatting in notes. */
export function sanitizeNoteHtml(html: string): string {
  if (typeof document === 'undefined') return html.replace(/<(?!\/?(b|strong|i|em|u|ul|ol|li|br|p|div|blockquote)\b)[^>]*>/gi, '');
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  const allowed = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'UL', 'OL', 'LI', 'BR', 'P', 'DIV', 'BLOCKQUOTE']);
  const walk = (el: Element | DocumentFragment) => {
    for (const child of [...el.childNodes]) {
      if (child.nodeType === 1) {
        const c = child as Element;
        walk(c);
        if (!allowed.has(c.tagName)) c.replaceWith(...c.childNodes);
        else for (const a of [...c.attributes]) c.removeAttribute(a.name);
      } else if (child.nodeType !== 3) child.remove();
    }
  };
  walk(tpl.content);
  return tpl.innerHTML;
}

export function htmlToText(html: string): string {
  return html
    .replace(/<(br|\/p|\/div|\/li|\/blockquote)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function timeAgo(t: number): string {
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d} d ago`;
  return new Date(t).toLocaleDateString();
}
