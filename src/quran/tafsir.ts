import type { Lang } from '../types';
import { getCachedTafsir, putCachedTafsir } from '../db/storage';

export interface TafsirInfo { id: number; name: string; lang: Lang }

/** Tafsirs available from Quran.com in the app's languages. */
export const TAFSIRS: TafsirInfo[] = [
  { id: 169, name: 'Ibn Kathir (Abridged)', lang: 'en' },
  { id: 168, name: "Ma'arif al-Qur'an", lang: 'en' },
  { id: 817, name: 'Tazkirul Quran (Wahiduddin Khan)', lang: 'en' },
  { id: 165, name: 'Tafsir Ahsanul Bayaan', lang: 'bn' },
  { id: 166, name: 'Tafsir Abu Bakr Zakaria', lang: 'bn' },
  { id: 381, name: 'Tafsir Fathul Majid', lang: 'bn' },
  { id: 164, name: 'Tafseer ibn Kathir', lang: 'bn' },
];

export const tafsirName = (id: number) => TAFSIRS.find((t) => t.id === id)?.name ?? 'Tafsir';

const ALLOWED = new Set(['P', 'BR', 'B', 'STRONG', 'I', 'EM', 'H2', 'H3', 'H4', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'SPAN', 'DIV', 'SUP']);

/** Keep simple formatting only; drop scripts, styles, links and attributes. */
export function sanitizeTafsir(html: string): string {
  if (typeof document === 'undefined') return html.replace(/<[^>]+>/g, ' ');
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  const walk = (el: Element | DocumentFragment) => {
    for (const child of [...el.childNodes]) {
      if (child.nodeType === 1) {
        const c = child as Element;
        if (['SCRIPT', 'STYLE', 'IFRAME', 'IMG'].includes(c.tagName)) { c.remove(); continue; }
        walk(c);
        if (!ALLOWED.has(c.tagName)) c.replaceWith(...c.childNodes);
        else for (const a of [...c.attributes]) if (!(a.name === 'lang' || a.name === 'dir')) c.removeAttribute(a.name);
      } else if (child.nodeType !== 3) child.remove();
    }
  };
  walk(tpl.content);
  return tpl.innerHTML;
}

/** Tafsir for an ayah: from the device cache, else from Quran.com (then cached). */
export async function getTafsir(id: number, key: string): Promise<string> {
  const ck = `${id}:${key}`;
  const cached = await getCachedTafsir(ck);
  if (cached !== null) return cached;
  const res = await fetch(`https://api.quran.com/api/v4/tafsirs/${id}/by_ayah/${key}`);
  if (!res.ok) throw new Error(`Quran.com answered ${res.status}`);
  const data = await res.json();
  const html = sanitizeTafsir(data?.tafsir?.text ?? '');
  await putCachedTafsir(ck, html);
  return html;
}
