import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { ExportFile, MapDoc, Note, Settings, Topic } from '../types';

interface AyahMapDB extends DBSchema {
  topics: { key: string; value: Topic };
  maps: { key: string; value: MapDoc };
  notes: { key: string; value: Note };
  kv: { key: string; value: unknown };
  /** Cached tafsir text, key "<resourceId>:<ayahKey>". */
  tafsir: { key: string; value: { html: string; at: number } };
}

let dbp: Promise<IDBPDatabase<AyahMapDB>> | null = null;
let storageOk = true;
export const isStorageOk = () => storageOk;
function db() {
  if (!dbp) {
    dbp = openDB<AyahMapDB>('ayah-map', 2, {
      upgrade(d, oldVersion) {
        if (oldVersion < 1) {
          d.createObjectStore('topics', { keyPath: 'id' });
          d.createObjectStore('maps', { keyPath: 'id' });
          d.createObjectStore('notes', { keyPath: 'key' });
          d.createObjectStore('kv');
        }
        if (oldVersion < 2) d.createObjectStore('tafsir');
      },
    });
  }
  return dbp;
}

export interface Snapshot {
  topics: Topic[];
  maps: MapDoc[];
  notes: Note[];
  settings: Partial<Settings>;
}

export async function loadAll(): Promise<Snapshot> {
  let d: IDBPDatabase<AyahMapDB>;
  try {
    d = await db();
  } catch (e) {
    // Storage blocked (private window, sandboxed frame): run in memory.
    console.warn('IndexedDB unavailable, changes will not be saved', e);
    storageOk = false;
    return { topics: [], maps: [], notes: [], settings: {} };
  }
  const [topics, maps, notes, settings] = await Promise.all([
    d.getAll('topics'), d.getAll('maps'), d.getAll('notes'), d.get('kv', 'settings'),
  ]);
  return { topics, maps, notes, settings: (settings as Partial<Settings>) ?? {} };
}

// Writes are debounced per record so rapid edits (dragging, typing) don't
// hammer IndexedDB.
type StoreName = 'topics' | 'maps' | 'notes';
const pending = new Map<string, { store: StoreName; value: Topic | MapDoc | Note }>();
let timer: ReturnType<typeof setTimeout> | null = null;

export function queueSave(store: StoreName, value: Topic | MapDoc | Note) {
  const key = store + '/' + ('id' in value ? value.id : value.key);
  pending.set(key, { store, value });
  if (timer) clearTimeout(timer);
  timer = setTimeout(flush, 300);
}

export async function flush() {
  if (timer) { clearTimeout(timer); timer = null; }
  if (!pending.size) return;
  const items = [...pending.values()];
  pending.clear();
  if (!storageOk) return;
  const d = await db();
  const tx = d.transaction(['topics', 'maps', 'notes'], 'readwrite');
  for (const { store, value } of items) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    tx.objectStore(store).put(value as any);
  }
  await tx.done;
}

export async function saveSettings(s: Settings) {
  if (!storageOk) return;
  try { const d = await db(); await d.put('kv', s, 'settings'); } catch (e) { console.warn(e); }
}

export async function replaceAll(data: Pick<ExportFile, 'topics' | 'maps' | 'notes'>) {
  pending.clear();
  if (!storageOk) return;
  const d = await db();
  const tx = d.transaction(['topics', 'maps', 'notes'], 'readwrite');
  await Promise.all([tx.objectStore('topics').clear(), tx.objectStore('maps').clear(), tx.objectStore('notes').clear()]);
  for (const t of data.topics) tx.objectStore('topics').put(t);
  for (const m of data.maps) tx.objectStore('maps').put(m);
  for (const n of data.notes) tx.objectStore('notes').put(n);
  await tx.done;
}

if (typeof window !== 'undefined') {
  // Make sure nothing is lost when the tab is hidden or closed.
  document.addEventListener('visibilitychange', () => { if (document.hidden) void flush(); });
  window.addEventListener('pagehide', () => void flush());
}

export async function getCachedTafsir(key: string): Promise<string | null> {
  if (!storageOk) return null;
  try { return (await (await db()).get('tafsir', key))?.html ?? null; } catch { return null; }
}

export async function putCachedTafsir(key: string, html: string) {
  if (!storageOk) return;
  try { await (await db()).put('tafsir', { html, at: Date.now() }, key); } catch { /* cache is optional */ }
}
