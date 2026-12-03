import type { AyahKey, MapDoc, Note } from '../types';
import type { Chapter } from '../quran/data';
import { ERAS, type Era, type SeerahEvent } from './eras';

export { ERAS };
export type { Era, SeerahEvent };

/** Note / entity key for a Seerah event: "seerah:<eventId>". */
export const seerahKey = (eventId: string) => `seerah:${eventId}`;

const EVENTS = new Map<string, { event: SeerahEvent; era: Era }>();
for (const era of ERAS) for (const event of era.stories) EVENTS.set(event.id, { event, era });

export function eventById(id: string) {
  return EVENTS.get(id);
}

export function eraById(id: string | null | undefined): Era | undefined {
  return ERAS.find((e) => e.id === id);
}

/** The era a surah falls in by its revelation order (1–114). */
export function eraOfOrder(order: number | undefined): Era | undefined {
  if (!order) return undefined;
  return ERAS.find((e) => e.range && order >= e.range[0] && order <= e.range[1]);
}

/** "96:1-5" → ["96:1", …, "96:5"]; "2:144" → ["2:144"]. */
export function expandRef(ref: string): AyahKey[] {
  const m = /^(\d+):(\d+)(?:-(\d+))?$/.exec(ref.trim());
  if (!m) return [];
  const s = +m[1], a = +m[2], b = m[3] ? +m[3] : a;
  const out: AyahKey[] = [];
  for (let i = a; i <= b && out.length < 50; i++) out.push(`${s}:${i}`);
  return out;
}

/** Every ayah key an event refers to, in order, without duplicates. */
export function eventAyahs(event: SeerahEvent): AyahKey[] {
  return [...new Set(event.ayahs.flatMap(expandRef))];
}

export interface EraAyah {
  key: AyahKey;
  surah: number;
  ayah: number;
  order: number;
  onMap: boolean;
  hasNote: boolean;
}

/**
 * The ayahs you have worked with (on any map, or with a note) that fall in an
 * era, sorted chronologically: by the surah's revelation order, then by ayah.
 * Placement comes from the data, never from where a node was dragged.
 */
export function ayahsInEra(era: Era, maps: Record<string, MapDoc>, notes: Record<string, Note>, chapters: Chapter[]): EraAyah[] {
  if (!era.range) return [];
  const [lo, hi] = era.range;
  const found = new Map<AyahKey, EraAyah>();
  const consider = (key: AyahKey, onMap: boolean, hasNote: boolean) => {
    const [s, a] = key.split(':').map(Number);
    const order = chapters[s - 1]?.order;
    if (!order || order < lo || order > hi || !a) return;
    const prev = found.get(key);
    if (prev) { prev.onMap ||= onMap; prev.hasNote ||= hasNote; return; }
    found.set(key, { key, surah: s, ayah: a, order, onMap, hasNote });
  };
  for (const m of Object.values(maps)) {
    if (m.deleted) continue;
    for (const n of m.nodes) if (n.kind === 'ayah') consider(n.ref, true, !!notes[`ayah:${n.ref}`]?.text);
  }
  for (const n of Object.values(notes)) {
    if (!n.deleted && n.text && n.key.startsWith('ayah:')) consider(n.key.slice(5), false, true);
  }
  return [...found.values()].sort((x, y) => x.order - y.order || x.ayah - y.ayah);
}

/** Surah ids revealed in an era, in revelation order. */
export function surahsInEra(era: Era, chapters: Chapter[]): Chapter[] {
  if (!era.range) return [];
  const [lo, hi] = era.range;
  return chapters.filter((c) => c.order && c.order >= lo && c.order <= hi).sort((a, b) => a.order! - b.order!);
}

/** How much of an era you have filled in: events with a note or on a map. */
export function eraProgress(era: Era, notes: Record<string, Note>, onMapEvents: Set<string>) {
  const done = era.stories.filter((e) => !!notes[seerahKey(e.id)]?.text || onMapEvents.has(e.id));
  return { done: done.length, total: era.stories.length, doneIds: new Set(done.map((e) => e.id)) };
}
