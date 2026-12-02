import type { ExportFile, MapDoc, Note, Settings, Topic } from './types';

export function buildExport(topics: Topic[], maps: MapDoc[], notes: Note[], settings: Settings): ExportFile {
  return {
    app: 'ayah-map',
    version: 1,
    exportedAt: new Date().toISOString(),
    topics, maps, notes,
    settings: {
      lang: settings.lang, theme: settings.theme, showAllLabels: settings.showAllLabels, focusHops: settings.focusHops, view: settings.view,
      mapStyle: settings.mapStyle, relationTypes: settings.relationTypes, views: settings.views, tafsir: settings.tafsir,
    },
  };
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Validate an imported file; throws a readable error when it's not ours. */
export function parseExport(text: string): ExportFile {
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new Error('This file is not valid JSON.'); }
  if (!isObj(data) || data.app !== 'ayah-map') throw new Error('This is not an Ayah Map backup file.');
  if (data.version !== 1) throw new Error(`Unsupported backup version: ${String(data.version)}`);
  const { topics, maps, notes } = data;
  if (!Array.isArray(topics) || !Array.isArray(maps) || !Array.isArray(notes)) throw new Error('The backup file is incomplete.');
  for (const m of maps) {
    if (!isObj(m) || typeof m.id !== 'string' || !Array.isArray(m.nodes) || !Array.isArray(m.edges)) throw new Error('A map in the backup is malformed.');
    for (const n of m.nodes as unknown[]) {
      if (!isObj(n) || typeof n.id !== 'string' || !['topic', 'ayah', 'question', 'source'].includes(n.kind as string) || typeof n.ref !== 'string') throw new Error('A node in the backup is malformed.');
    }
    for (const e of m.edges as unknown[]) {
      if (!isObj(e) || typeof e.from !== 'string' || typeof e.to !== 'string') throw new Error('An arrow in the backup is malformed.');
    }
  }
  for (const t of topics) if (!isObj(t) || typeof t.id !== 'string' || typeof t.name !== 'string') throw new Error('A topic in the backup is malformed.');
  for (const n of notes) if (!isObj(n) || typeof n.key !== 'string' || typeof n.html !== 'string') throw new Error('A note in the backup is malformed.');
  // Fill in defaults for older / hand-edited files.
  const fixMap = (m: MapDoc): MapDoc => ({
    ...m,
    owner: m.owner ?? null,
    updatedAt: m.updatedAt ?? 0,
    nodes: m.nodes.map((n) => ({ ...n, x: Number(n.x) || 0, y: Number(n.y) || 0, z: Number(n.z) || 0, pinned: !!n.pinned })),
    edges: m.edges.map((e, i) => ({ ...e, id: e.id ?? `imp${i}` })),
  });
  return {
    app: 'ayah-map', version: 1, exportedAt: String(data.exportedAt ?? ''),
    topics: (topics as Topic[]).map((t) => ({ ...t, updatedAt: t.updatedAt ?? 0, createdAt: t.createdAt ?? 0 })),
    maps: (maps as MapDoc[]).map(fixMap),
    notes: (notes as Note[]).map((n) => ({ ...n, text: n.text ?? '', updatedAt: n.updatedAt ?? 0 })),
    settings: isObj(data.settings) ? (data.settings as Partial<Settings>) : undefined,
  };
}

/** Last-writer-wins merge by id — the same rule a sync layer would use. */
export function mergeRecords<T extends { updatedAt: number }>(a: T[], b: T[], key: (t: T) => string): T[] {
  const out = new Map<string, T>();
  for (const r of a) out.set(key(r), r);
  for (const r of b) {
    const cur = out.get(key(r));
    if (!cur || r.updatedAt >= cur.updatedAt) out.set(key(r), r);
  }
  return [...out.values()];
}
