import type { AyahKey, Lang } from '../types';
import { alefSkeleton, hasArabic, normalizeArabic } from './arabic';
import { indexOfKey, isValidKey, keyOfIndex, type QuranData } from './data';

export type SearchKind = 'reference' | 'surah' | 'arabic' | 'words' | 'empty';

export interface SearchResult {
  kind: SearchKind;
  keys: AyahKey[];
  /** Words to highlight in the translation (lowercase, folded). */
  terms: string[];
  /** Human message, e.g. "Al-Baqarah · 286 ayahs". */
  note?: string;
  error?: string;
}

/** Fold a string to lowercase without diacritics, keeping its length so
 * match positions map 1:1 back to the original text (Allāh → allah). */
export function foldKeepLength(s: string): string {
  let out = '';
  for (const ch of s) {
    const base = ch.normalize('NFD')[0] ?? ch;
    const lower = base.toLowerCase();
    // Keep a single UTF-16 unit per original unit.
    if (lower.length === ch.length) out += lower;
    else out += ch.length === 1 ? (lower[0] ?? ch) : ch;
  }
  return out;
}

const simplifyName = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/^(al|an|ar|as|at|ad|az|ash|ath|adh)[-\s]/, '').replace(/[^a-z0-9]/g, '');

export function findSurah(q: QuranData, text: string): number | null {
  const t = text.trim();
  if (/^\d{1,3}$/.test(t)) {
    const n = Number(t);
    return n >= 1 && n <= q.chapters.length ? n : null;
  }
  if (hasArabic(t)) {
    const nt = alefSkeleton(normalizeArabic(t)).replace(/^ال/, '');
    const c = q.chapters.find((c) => alefSkeleton(normalizeArabic(c.ar)).replace(/^ال/, '') === nt);
    return c ? c.id : null;
  }
  const st = simplifyName(t);
  if (st.length < 3) return null;
  const exact = q.chapters.find((c) => simplifyName(c.name) === st || simplifyName(c.en) === st);
  if (exact) return exact.id;
  const prefix = q.chapters.find((c) => simplifyName(c.name).startsWith(st));
  return prefix ? prefix.id : null;
}

const REF = /^\s*(\d{1,3})\s*[:.\s]\s*(\d{1,3})(?:\s*[-–]\s*(?:(\d{1,3})\s*[:.]\s*)?(\d{1,3}))?\s*$/;

/** Cached normalised texts per QuranData instance. */
const arCache = new WeakMap<QuranData, { norm: string[]; skel: string[] }>();
const trCache = new WeakMap<string[], string[]>();

function arIndex(q: QuranData) {
  let c = arCache.get(q);
  if (!c) {
    const norm = q.ar.map(normalizeArabic);
    c = { norm, skel: norm.map(alefSkeleton) };
    arCache.set(q, c);
  }
  return c;
}

function trIndex(tr: string[]) {
  let c = trCache.get(tr);
  if (!c) {
    c = tr.map(foldKeepLength);
    trCache.set(tr, c);
  }
  return c;
}

export function search(q: QuranData, query: string, lang: Lang): SearchResult {
  const text = query.trim();
  if (!text) return { kind: 'empty', keys: [], terms: [] };

  // 1) Reference: 2:255, 2:255-257, 2:255-3:5
  const m = REF.exec(text);
  if (m) {
    const s = Number(m[1]), a = Number(m[2]);
    const start = `${s}:${a}`;
    if (!isValidKey(q, start)) return { kind: 'reference', keys: [], terms: [], error: `${start} is not a valid reference` };
    if (!m[4]) return { kind: 'reference', keys: [start], terms: [] };
    const s2 = m[3] ? Number(m[3]) : s;
    let end = `${s2}:${Number(m[4])}`;
    if (!isValidKey(q, end)) {
      // clamp to end of surah
      const c = q.chapters[s2 - 1];
      if (!c) return { kind: 'reference', keys: [], terms: [], error: `${end} is not a valid reference` };
      end = `${s2}:${c.count}`;
    }
    const i0 = indexOfKey(q, start), i1 = indexOfKey(q, end);
    if (i1 < i0) return { kind: 'reference', keys: [], terms: [], error: 'The range ends before it starts' };
    const keys: AyahKey[] = [];
    for (let i = i0; i <= Math.min(i1, i0 + 999); i++) keys.push(keyOfIndex(q, i));
    return { kind: 'reference', keys, terms: [] };
  }

  // 2) Whole surah: "2", "Baqarah", "البقرة"
  const surah = findSurah(q, text);
  if (surah) {
    const c = q.chapters[surah - 1];
    const keys = Array.from({ length: c.count }, (_, i) => `${surah}:${i + 1}`);
    return { kind: 'surah', keys, terms: [], note: `${c.id}. ${c.name} · ${c.ar} · ${c.count} ayahs` };
  }

  // 3) Arabic text, ignoring diacritics and alef variants
  if (hasArabic(text)) {
    const nq = normalizeArabic(text);
    const sq = alefSkeleton(nq);
    if (!sq) return { kind: 'arabic', keys: [], terms: [] };
    const idx = arIndex(q);
    const keys: AyahKey[] = [];
    for (let i = 0; i < idx.norm.length; i++) {
      if (idx.norm[i].includes(nq) || idx.skel[i].includes(sq)) keys.push(keyOfIndex(q, i));
    }
    return { kind: 'arabic', keys, terms: [] };
  }

  // 4) Words in the translation: all must match, case-insensitive
  const tr = q.tr[lang] ?? q.tr.en;
  if (!tr) return { kind: 'words', keys: [], terms: [], error: 'Translation not loaded' };
  const terms = foldKeepLength(text).split(/\s+/).filter(Boolean);
  const folded = trIndex(tr);
  const keys: AyahKey[] = [];
  for (let i = 0; i < folded.length; i++) {
    const t = folded[i];
    if (terms.every((w) => t.includes(w))) keys.push(keyOfIndex(q, i));
  }
  return { kind: 'words', keys, terms };
}

export interface Segment { text: string; hit: boolean }

/** Split text into highlighted / plain segments for the given terms. */
export function highlight(text: string, terms: string[]): Segment[] {
  if (!terms.length) return [{ text, hit: false }];
  const folded = foldKeepLength(text);
  const marks = new Uint8Array(text.length);
  for (const t of terms) {
    if (!t) continue;
    let from = 0;
    for (;;) {
      const i = folded.indexOf(t, from);
      if (i < 0) break;
      marks.fill(1, i, i + t.length);
      from = i + t.length;
    }
  }
  const out: Segment[] = [];
  let cur = '', hit = marks[0] === 1;
  for (let i = 0; i < text.length; i++) {
    const h = marks[i] === 1;
    if (h !== hit) { if (cur) out.push({ text: cur, hit }); cur = ''; hit = h; }
    cur += text[i];
  }
  if (cur) out.push({ text: cur, hit });
  return out;
}
