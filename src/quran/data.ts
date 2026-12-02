import type { AyahKey, Lang } from '../types';

export interface Chapter {
  id: number;
  ar: string;
  name: string; // transliterated, e.g. "Al-Baqarah"
  en: string;
  bn: string;
  count: number;
  place: string;
  /** Revelation order (1 = Al-'Alaq). */
  order?: number;
}

export interface QuranData {
  chapters: Chapter[];
  ar: string[];
  tr: Partial<Record<Lang, string[]>>;
  /** offsets[s] = global index of ayah s:1 (s is 1-based). */
  offsets: number[];
}

export function buildOffsets(chapters: Chapter[]): number[] {
  const offsets = [0, 0];
  let acc = 0;
  for (const c of chapters) {
    offsets[c.id] = acc;
    acc += c.count;
  }
  return offsets;
}

export function parseKey(key: AyahKey): [number, number] {
  const [s, a] = key.split(':').map(Number);
  return [s, a];
}

export function isValidKey(q: QuranData, key: AyahKey): boolean {
  const [s, a] = parseKey(key);
  const c = q.chapters[s - 1];
  return !!c && Number.isInteger(a) && a >= 1 && a <= c.count;
}

export function indexOfKey(q: QuranData, key: AyahKey): number {
  const [s, a] = parseKey(key);
  return q.offsets[s] + a - 1;
}

export function keyOfIndex(q: QuranData, i: number): AyahKey {
  let s = 1;
  // binary search over offsets
  let lo = 1, hi = q.chapters.length;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (q.offsets[mid] <= i) { s = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return `${s}:${i - q.offsets[s] + 1}`;
}

export interface Verse {
  key: AyahKey;
  surah: number;
  ayah: number;
  chapter: Chapter;
  ar: string;
  tr: string;
}

export function getVerse(q: QuranData, key: AyahKey, lang: Lang): Verse | null {
  if (!isValidKey(q, key)) return null;
  const [s, a] = parseKey(key);
  const i = indexOfKey(q, key);
  return {
    key, surah: s, ayah: a, chapter: q.chapters[s - 1],
    ar: q.ar[i], tr: q.tr[lang]?.[i] ?? q.tr.en?.[i] ?? '',
  };
}

export function neighbourKeys(q: QuranData, key: AyahKey): { prev: AyahKey | null; next: AyahKey | null } {
  const i = indexOfKey(q, key);
  return {
    prev: i > 0 ? keyOfIndex(q, i - 1) : null,
    next: i < q.ar.length - 1 ? keyOfIndex(q, i + 1) : null,
  };
}

// ---------------------------------------------------------------------------
// Loading (browser)
// ---------------------------------------------------------------------------
const base = () => (import.meta.env?.BASE_URL ?? '/') + 'data/';

async function getJson<T>(file: string): Promise<T> {
  const res = await fetch(base() + file);
  if (!res.ok) throw new Error(`Could not load ${file} (${res.status})`);
  return res.json();
}

export async function loadQuran(lang: Lang): Promise<QuranData> {
  const [chapters, ar, tr] = await Promise.all([
    getJson<Chapter[]>('chapters.json'),
    getJson<string[]>('quran-ar.json'),
    getJson<string[]>(`tr-${lang}.json`),
  ]);
  return { chapters, ar, tr: { [lang]: tr }, offsets: buildOffsets(chapters) };
}

export async function loadTranslation(lang: Lang): Promise<string[]> {
  return getJson<string[]>(`tr-${lang}.json`);
}
