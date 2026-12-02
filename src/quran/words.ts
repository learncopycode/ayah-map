import { normalizeArabic } from './arabic';

/** One word of an ayah: [arabic, english meaning, root, lemma]. */
export type Word = [string, string, string, string];

const base = () => (import.meta.env?.BASE_URL ?? '/') + 'data/';
const surahCache = new Map<number, Promise<Word[][]>>();
let rootsPromise: Promise<Record<string, string>> | null = null;

/** Word-by-word data for a surah (array per ayah). */
export function loadSurahWords(surah: number): Promise<Word[][]> {
  let p = surahCache.get(surah);
  if (!p) {
    p = fetch(`${base()}words/${surah}.json`).then((r) => {
      if (!r.ok) throw new Error('Word data unavailable');
      return r.json();
    });
    p.catch(() => surahCache.delete(surah));
    surahCache.set(surah, p);
  }
  return p;
}

export async function loadAyahWords(key: string): Promise<Word[]> {
  const [s, a] = key.split(':').map(Number);
  return (await loadSurahWords(s))[a - 1] ?? [];
}

/** root → "s:a:w s:a:w …" */
export function loadRoots(): Promise<Record<string, string>> {
  if (!rootsPromise) {
    rootsPromise = fetch(`${base()}roots.json`).then((r) => {
      if (!r.ok) throw new Error('Root data unavailable');
      return r.json();
    });
    rootsPromise.catch(() => { rootsPromise = null; });
  }
  return rootsPromise;
}

export interface RootOccurrence { key: string; words: number[] }

/** Ayahs containing a root, in mushaf order, with the word positions. */
export function rootOccurrences(roots: Record<string, string>, root: string): RootOccurrence[] {
  const raw = roots[root];
  if (!raw) return [];
  const out: RootOccurrence[] = [];
  for (const loc of raw.split(' ')) {
    const [s, a, w] = loc.split(':');
    const key = `${s}:${a}`;
    const last = out[out.length - 1];
    if (last?.key === key) last.words.push(Number(w));
    else out.push({ key, words: [Number(w)] });
  }
  return out;
}

const rootKey = (r: string) => normalizeArabic(r).replace(/\s+/g, '').replace(/[ؤ]/g, 'و').replace(/[ئ]/g, 'ي').replace(/ء/g, 'ا');

/**
 * Find a root from what someone typed: "علم", "ع ل م", "root:علم".
 * Hamza and alef forms are ignored, so "اله" finds "أله".
 */
export function findRoot(roots: Record<string, string>, input: string): string | null {
  const q = rootKey(input.replace(/^root\s*:\s*/i, ''));
  if (q.length < 2 || q.length > 5) return null;
  if (roots[q]) return q;
  for (const r of Object.keys(roots)) if (rootKey(r) === q) return r;
  return null;
}

/** "root:علم" or letters separated by spaces ("ع ل م") ask for a root search. */
export function looksLikeRootQuery(q: string): boolean {
  const t = q.trim();
  return /^root\s*:/i.test(t) || /^[\u0621-\u064A](\s+[\u0621-\u064A]){1,4}$/.test(t);
}

export const spacedRoot = (r: string) => [...r].join(' ');
