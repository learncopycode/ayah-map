import type { MapDoc, Note, Topic } from './types';
import { entityKey } from './types';

/** [[2:255]] or [[Topic name]] inside a note. */
const LINK = /\[\[([^\]\n]{1,80})\]\]/g;

export interface NoteLink { text: string; entity: string | null }

export function parseLinks(text: string, topics: Record<string, Topic>): NoteLink[] {
  const out: NoteLink[] = [];
  const seen = new Set<string>();
  for (const m of text.matchAll(LINK)) {
    const raw = m[1].trim();
    if (seen.has(raw)) continue;
    seen.add(raw);
    out.push({ text: raw, entity: resolveLink(raw, topics) });
  }
  return out;
}

export function resolveLink(raw: string, topics: Record<string, Topic>): string | null {
  const ref = /^(\d{1,3})\s*:\s*(\d{1,3})$/.exec(raw);
  if (ref) return `ayah:${Number(ref[1])}:${Number(ref[2])}`;
  const name = raw.toLowerCase();
  const t = Object.values(topics).find((x) => !x.deleted && x.name.toLowerCase() === name);
  return t ? `${t.kind ?? 'topic'}:${t.id}` : null;
}

/** Notes that link to an entity, newest first. */
export function backlinks(entity: string, notes: Record<string, Note>, topics: Record<string, Topic>): Note[] {
  return Object.values(notes)
    .filter((n) => !n.deleted && n.key !== entity && n.text.includes('[[') && parseLinks(n.text, topics).some((l) => l.entity === entity))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

/** Maps (floors) that contain an entity. */
export function floorsWith(entity: string, maps: Record<string, MapDoc>): MapDoc[] {
  return Object.values(maps).filter((m) => m.nodes.some((n) => entityKey(n) === entity));
}
