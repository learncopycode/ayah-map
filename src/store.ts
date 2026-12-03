import { create } from 'zustand';
import type { AyahKey, Edge, ExportFile, Lang, MapDoc, MapNode, NamedKind, Note, RelationType, Settings, Topic, ViewFilter } from './types';
import { DEFAULT_FILTER, DEFAULT_RELATION_TYPES, KIND_LABEL, entityKey, innerMapId } from './types';
import { clone, htmlToText, now, sanitizeNoteHtml, uid } from './util';
import { flush, loadAll, queueSave, replaceAll, saveSettings } from './db/storage';
import { isValidKey, loadQuran, loadTranslation, type QuranData } from './quran/data';
import { knowledgeSample } from './sample';
import { adjacency, shortestPath } from './graph/analysis';
import { buildExport, mergeRecords, parseExport } from './io';
import { eraById, eventAyahs, eventById } from './seerah/seerah';

export type Selection = { type: 'node'; id: string } | { type: 'edge'; id: string } | null;
export type Panel = 'none' | 'details' | 'search' | 'notes' | 'menu' | 'views' | 'coverage' | 'reading' | 'root';
export type CameraCmd = { type: 'zoomIn' | 'zoomOut' | 'reset' | 'focus'; nodeId?: string; n: number };

interface ConfirmReq {
  title: string;
  message?: string;
  ok?: string;
  danger?: boolean;
  resolve: (v: boolean) => void;
}

export const DEFAULT_SETTINGS: Settings = {
  lang: 'en', theme: 'system', onboarded: false, showAllLabels: false, focusHops: 0, view: '2d',
  mapStyle: 'building',
  relationTypes: DEFAULT_RELATION_TYPES,
  views: [],
  filter: DEFAULT_FILTER,
  activeViewId: null,
  tafsir: { en: 169, bn: 165 },
};

/** Fill in settings added in later versions. */
function upgradeSettings(stored: Partial<Settings>): Settings {
  const s = { ...DEFAULT_SETTINGS, ...stored };
  s.filter = { ...DEFAULT_FILTER, ...(stored.filter ?? {}) };
  s.tafsir = { ...DEFAULT_SETTINGS.tafsir, ...(stored.tafsir ?? {}) };
  if (!stored.mapStyle) s.mapStyle = 'building';
  return s;
}

/** Arrows labelled with a relation type's name become that type. */
export function migrateEdgeTypes(maps: MapDoc[], types: RelationType[]): MapDoc[] {
  const byName = new Map(types.map((t) => [t.name.toLowerCase(), t.id]));
  return maps.map((m) => {
    if (!m.edges.some((e) => !e.type && e.label && byName.has(e.label.trim().toLowerCase()))) return m;
    return {
      ...m,
      edges: m.edges.map((e) => {
        const t = !e.type && e.label ? byName.get(e.label.trim().toLowerCase()) : undefined;
        if (!t) return e;
        const { label: _drop, ...rest } = e;
        void _drop;
        return { ...rest, type: t };
      }),
    };
  });
}
const UNDO_LIMIT = 60;

export interface State {
  ready: boolean;
  loadError: string | null;
  quran: QuranData | null;

  topics: Record<string, Topic>;
  maps: Record<string, MapDoc>;
  notes: Record<string, Note>;
  settings: Settings;

  /** Stack of map ids: ['root', 'inner:topic:…', 'inner:ayah:2:255'] */
  path: string[];
  selection: Selection;
  /** An ayah opened for viewing without adding it to the map. */
  viewing: AyahKey | null;
  /** Panel to return to when closing a viewed ayah (e.g. search). */
  viewBack: Panel | null;
  panel: Panel;
  panelExpanded: boolean;
  connectFrom: string | null;
  pathFrom: string | null;
  pathHighlight: { nodes: string[]; edges: string[] } | null;
  /** Building view (map style "building") is open. */
  building: boolean;
  /** Seerah section is open: the sea chart (era null) or one island (era id). */
  seerah: { era: string | null } | null;
  /** Root being studied in the root panel. */
  studyRoot: string | null;
  /** What the reading view shows. */
  reading: { from: string } | { path: string[] } | null;
  autoRotate: boolean;
  arrangeTick: { n: number; unpinAll: boolean };
  cameraCmd: CameraCmd | null;
  toast: { text: string; n: number; action?: { label: string; run: () => void } } | null;
  confirmReq: ConfirmReq | null;
  undo: Record<string, MapDoc[]>;
  redo: Record<string, MapDoc[]>;
}

export interface Actions {
  init(): Promise<void>;
  setLang(l: Lang): Promise<void>;
  setSettings(p: Partial<Settings>): void;
  startSample(): void;
  startEmpty(): void;

  currentMap(): MapDoc;
  nodeById(id: string): MapNode | undefined;
  nodeForEntity(entity: string): MapNode | undefined;

  addAyah(key: AyahKey, opts?: { linkFrom?: string | null; near?: string | null; select?: boolean }): string | null;
  addTopic(name: string, opts?: { linkFrom?: string | null }): string;
  addNamed(kind: NamedKind, name: string, opts?: { linkFrom?: string | null; reference?: string; url?: string; type?: string }): string;
  updateTopic(id: string, patch: Partial<Pick<Topic, 'name' | 'reference' | 'url'>>): void;
  addEdge(from: string, to: string, label?: string, type?: string): string | null;
  setEdgeType(id: string, type: string | null): void;
  reverseEdge(id: string): void;
  setFilter(patch: Partial<ViewFilter>): void;
  saveView(name: string): void;
  applyView(id: string | null): void;
  deleteView(id: string): void;
  setRelationTypes(types: RelationType[]): void;
  openBuilding(open: boolean): void;
  /** Open the Seerah chart (era undefined/null), one island (era id), or close it (false). */
  openSeerah(era?: string | null | false): void;
  /** Put a Seerah event on the current floor as a topic, with its ayahs linked to it. */
  addSeerahEvent(eventId: string): string | null;
  openRoot(root: string): void;
  openReading(r: State['reading']): void;
  goToMap(mapId: string, nodeEntity?: string): void;
  removeNode(id: string): Promise<void>;
  removeEdge(id: string): Promise<void>;
  setEdgeLabel(id: string, label: string): void;
  renameTopic(topicId: string, name: string): void;
  setNote(key: string, html: string): void;
  moveNode(id: string, pos: { x: number; y: number; z: number }): void;
  commitPositions(mapId: string, pos: Map<string, { x: number; y: number; z: number }>): void;
  setPinned(id: string, pinned: boolean): void;
  toggleCollapse(id: string): void;
  arrange(unpinAll?: boolean): void;

  select(sel: Selection, opts?: { focusCamera?: boolean }): void;
  view(key: AyahKey | null): void;
  openPanel(p: Panel): void;
  closePanel(): void;
  startConnect(fromId: string): void;
  cancelModes(): void;
  tapNode(id: string): void;
  startPathMode(fromId: string): void;

  openInside(nodeId: string): void;
  goToDepth(i: number): void;
  jumpToEntity(entity: string): void;

  doUndo(): void;
  doRedo(): void;

  camera(type: CameraCmd['type'], nodeId?: string): void;
  showToast(text: string, action?: { label: string; run: () => void }): void;
  confirm(req: Omit<ConfirmReq, 'resolve'>): Promise<boolean>;
  resolveConfirm(v: boolean): void;

  exportData(): ExportFile;
  importData(text: string, mode: 'replace' | 'merge'): Promise<void>;
  resetAll(): Promise<void>;
}

export type Store = State & Actions;

const emptyRoot = (): MapDoc => ({ id: 'root', owner: null, nodes: [], edges: [], updatedAt: now() });

export const useStore = create<Store>()((set, get) => {
  /** Apply an undoable change to the current map. */
  function mutate(fn: (m: MapDoc) => void, opts: { undoable?: boolean; mapId?: string } = {}) {
    const s = get();
    const mapId = opts.mapId ?? s.path[s.path.length - 1];
    const prev = s.maps[mapId];
    if (!prev) return;
    const next = clone(prev);
    fn(next);
    next.updatedAt = now();
    const patch: Partial<State> = { maps: { ...s.maps, [mapId]: next } };
    if (opts.undoable !== false) {
      patch.undo = { ...s.undo, [mapId]: [...(s.undo[mapId] ?? []).slice(-UNDO_LIMIT + 1), prev] };
      patch.redo = { ...s.redo, [mapId]: [] };
    }
    set(patch);
    queueSave('maps', next);
  }

  function placeNear(m: MapDoc, nearId?: string | null) {
    const near = nearId ? m.nodes.find((n) => n.id === nearId) : undefined;
    const r = near ? 45 : 60 + Math.random() * 60;
    const a = Math.random() * Math.PI * 2, b = (Math.random() - 0.5) * Math.PI;
    const c = near ?? { x: 0, y: 0, z: 0 };
    return { x: c.x + r * Math.cos(a) * Math.cos(b), y: c.y + r * Math.sin(b), z: c.z + r * Math.sin(a) * Math.cos(b) };
  }

  /** Path of map ids from root to the given map, following inner-map owners. */
  function pathToMap(mapId: string, seen = new Set<string>()): string[] {
    if (mapId === 'root') return ['root'];
    seen.add(mapId);
    const { maps } = get();
    const owner = maps[mapId]?.owner ?? mapId.replace(/^inner:/, '');
    const candidates = Object.values(maps).filter((m) => !seen.has(m.id) && m.id !== mapId && m.nodes.some((n) => entityKey(n) === owner));
    candidates.sort((a, b) => (a.id === 'root' ? -1 : b.id === 'root' ? 1 : 0));
    for (const c of candidates) {
      const p = pathToMap(c.id, seen);
      if (p[0] === 'root') return [...p, mapId];
    }
    return ['root', mapId];
  }

  const resetModes = { connectFrom: null, pathFrom: null, pathHighlight: null } as const;

  return {
    ready: false,
    loadError: null,
    quran: null,
    topics: {},
    maps: { root: emptyRoot() },
    notes: {},
    settings: DEFAULT_SETTINGS,
    path: ['root'],
    selection: null,
    viewing: null,
    viewBack: null,
    panel: 'none',
    panelExpanded: false,
    connectFrom: null,
    pathFrom: null,
    pathHighlight: null,
    building: false,
    seerah: null,
    studyRoot: null,
    reading: null,
    autoRotate: false,
    arrangeTick: { n: 0, unpinAll: false },
    cameraCmd: null,
    toast: null,
    confirmReq: null,
    undo: {},
    redo: {},

    async init() {
      try {
        const snap = await loadAll();
        const settings = upgradeSettings(snap.settings);
        const maps: Record<string, MapDoc> = { root: emptyRoot() };
        const migrated = migrateEdgeTypes(snap.maps.filter((m) => !m.deleted), settings.relationTypes);
        for (const m of migrated) {
          maps[m.id] = m;
          if (!snap.maps.includes(m)) queueSave('maps', m);
        }
        const topics: Record<string, Topic> = {};
        for (const t of snap.topics) if (!t.deleted) topics[t.id] = t;
        const notes: Record<string, Note> = {};
        for (const n of snap.notes) if (!n.deleted) notes[n.key] = n;
        set({ maps, topics, notes, settings });
        const quran = await loadQuran(settings.lang);
        set({ quran, ready: true });
      } catch (e) {
        console.error(e);
        set({ loadError: e instanceof Error ? e.message : String(e) });
      }
    },

    async setLang(lang) {
      const q = get().quran;
      if (q && !q.tr[lang]) {
        try {
          const tr = await loadTranslation(lang);
          set({ quran: { ...q, tr: { ...q.tr, [lang]: tr } } });
        } catch {
          get().showToast('Could not load that translation');
          return;
        }
      }
      get().setSettings({ lang });
    },

    setSettings(p) {
      const settings = { ...get().settings, ...p };
      set({ settings });
      void saveSettings(settings);
    },

    startSample() {
      const { topic, map } = knowledgeSample();
      const root = get().maps.root;
      if (root.nodes.length) {
        // Keep what's there; add the sample alongside it.
        mutate((m) => {
          const dx = 260;
          for (const n of map.nodes) m.nodes.push({ ...n, x: n.x + dx, pinned: n.kind !== 'ayah' ? true : n.pinned });
          m.edges.push(...map.edges);
        }, { mapId: 'root' });
      } else {
        set({ maps: { ...get().maps, root: map } });
        queueSave('maps', map);
      }
      set({ topics: { ...get().topics, [topic.id]: topic }, path: ['root'] });
      queueSave('topics', topic);
      get().setSettings({ onboarded: true });
    },

    startEmpty() {
      get().setSettings({ onboarded: true });
    },

    currentMap() {
      const s = get();
      return s.maps[s.path[s.path.length - 1]] ?? s.maps.root;
    },
    nodeById(id) {
      return get().currentMap().nodes.find((n) => n.id === id);
    },
    nodeForEntity(entity) {
      return get().currentMap().nodes.find((n) => entityKey(n) === entity);
    },

    addAyah(key, opts = {}) {
      const q = get().quran;
      if (!q || !isValidKey(q, key)) return null;
      const existing = get().nodeForEntity(`ayah:${key}`);
      let id = existing?.id ?? null;
      if (existing) {
        if (opts.linkFrom && opts.linkFrom !== existing.id) get().addEdge(opts.linkFrom, existing.id);
        else get().showToast(`${key} is already on this map`);
      } else {
        id = uid('n');
        const nid = id;
        mutate((m) => {
          const p = placeNear(m, opts.linkFrom ?? opts.near);
          m.nodes.push({ id: nid, kind: 'ayah', ref: key, ...p, pinned: false });
          if (opts.linkFrom && m.nodes.some((n) => n.id === opts.linkFrom)) m.edges.push({ id: uid('e'), from: opts.linkFrom, to: nid });
        });
        get().showToast(opts.linkFrom ? `Added ${key} and linked it` : `Added ${key}`);
      }
      if (opts.select && id) get().select({ type: 'node', id });
      return id;
    },

    addTopic(name, opts = {}) {
      return get().addNamed('topic', name, opts);
    },

    addNamed(kind, name, opts = {}) {
      const t = now();
      const topic: Topic = {
        id: uid('t'), name: name.trim() || KIND_LABEL[kind], createdAt: t, updatedAt: t,
        ...(kind !== 'topic' ? { kind } : {}),
        ...(opts.reference ? { reference: opts.reference } : {}),
        ...(opts.url ? { url: opts.url } : {}),
      };
      set({ topics: { ...get().topics, [topic.id]: topic } });
      queueSave('topics', topic);
      const id = uid('n');
      mutate((m) => {
        const p = m.nodes.length ? placeNear(m, opts.linkFrom) : { x: 0, y: 0, z: 0 };
        m.nodes.push({ id, kind, ref: topic.id, ...p, pinned: false });
        if (opts.linkFrom) m.edges.push({ id: uid('e'), from: opts.linkFrom, to: id, ...(opts.type ? { type: opts.type } : {}) });
      });
      return id;
    },

    updateTopic(id, patch) {
      const t = get().topics[id];
      if (!t) return;
      const next: Topic = { ...t, updatedAt: now() };
      if (patch.name !== undefined && patch.name.trim()) next.name = patch.name.trim();
      for (const k of ['reference', 'url'] as const) {
        if (patch[k] === undefined) continue;
        const v = patch[k]!.trim();
        if (v) next[k] = v; else delete next[k];
      }
      set({ topics: { ...get().topics, [id]: next } });
      queueSave('topics', next);
    },

    setEdgeType(id, type) {
      mutate((m) => {
        const e = m.edges.find((x) => x.id === id);
        if (!e) return;
        if (type) e.type = type; else delete e.type;
      });
    },

    reverseEdge(id) {
      const m0 = get().currentMap();
      const e0 = m0.edges.find((x) => x.id === id);
      if (!e0) return;
      if (m0.edges.some((x) => x.from === e0.to && x.to === e0.from)) { get().showToast('The reverse arrow already exists'); return; }
      mutate((m) => { const e = m.edges.find((x) => x.id === id)!; [e.from, e.to] = [e.to, e.from]; });
    },

    setFilter(patch) {
      const s = get().settings;
      get().setSettings({ filter: { ...s.filter, ...patch }, activeViewId: null });
    },

    saveView(name) {
      const s = get().settings;
      const v = { id: uid('v'), name: name.trim() || 'View', filter: clone(s.filter) };
      get().setSettings({ views: [...s.views, v], activeViewId: v.id });
      get().showToast(`Saved view “${v.name}”`);
    },

    applyView(id) {
      const s = get().settings;
      if (!id) { get().setSettings({ filter: DEFAULT_FILTER, activeViewId: null }); return; }
      const v = s.views.find((x) => x.id === id);
      if (v) get().setSettings({ filter: { ...DEFAULT_FILTER, ...clone(v.filter) }, activeViewId: id });
    },

    deleteView(id) {
      const s = get().settings;
      get().setSettings({ views: s.views.filter((v) => v.id !== id), activeViewId: s.activeViewId === id ? null : s.activeViewId });
    },

    setRelationTypes(types) {
      get().setSettings({ relationTypes: types });
    },

    openBuilding(open) {
      set({ building: open, seerah: null, panel: open ? 'none' : get().panel, ...resetModes });
    },

    openSeerah(era) {
      if (era === false) { set({ seerah: null }); return; }
      const id = era && eraById(era) ? era : null;
      set({ seerah: { era: id }, building: false, selection: null, ...resetModes });
    },

    addSeerahEvent(eventId) {
      const found = eventById(eventId);
      if (!found) return null;
      const { event } = found;
      const s = get();
      // One topic per event, reused across maps.
      let topic = Object.values(s.topics).find((t) => t.seerah === eventId && !t.deleted);
      if (!topic) {
        const t = now();
        topic = { id: uid('t'), name: event.title.replace(/^"|"$/g, ''), seerah: eventId, createdAt: t, updatedAt: t };
        set({ topics: { ...s.topics, [topic.id]: topic } });
        queueSave('topics', topic);
      }
      const topicRef = topic.id;
      const q = s.quran;
      const keys = eventAyahs(event).filter((k) => !q || isValidKey(q, k));
      const existing = get().nodeForEntity(`topic:${topicRef}`);
      const topicNode = existing?.id ?? uid('n');
      let added = 0;
      mutate((m) => {
        if (!existing) m.nodes.push({ id: topicNode, kind: 'topic', ref: topicRef, ...(m.nodes.length ? placeNear(m) : { x: 0, y: 0, z: 0 }), pinned: false });
        for (const key of keys) {
          let n = m.nodes.find((x) => x.kind === 'ayah' && x.ref === key);
          if (!n) {
            n = { id: uid('n'), kind: 'ayah', ref: key, ...placeNear(m, topicNode), pinned: false };
            m.nodes.push(n);
            added++;
          }
          const to = n.id;
          if (!m.edges.some((e) => e.from === topicNode && e.to === to)) m.edges.push({ id: uid('e'), from: topicNode, to, label: 'revealed about' });
        }
      });
      const msg = existing
        ? (added ? `Added ${added} more ayah${added === 1 ? '' : 's'} to “${topic.name}”` : `“${topic.name}” is already on this map`)
        : `Added “${topic.name}”${keys.length ? ` with ${keys.length} ayah${keys.length === 1 ? '' : 's'}` : ''} to this map`;
      get().showToast(msg, {
        label: 'Show', run: () => { set({ seerah: null }); get().select({ type: 'node', id: topicNode }, { focusCamera: true }); },
      });
      return topicNode;
    },

    openRoot(root) {
      const s = get();
      set({ studyRoot: root, viewBack: s.panel !== 'root' && s.panel !== 'none' ? s.panel : s.viewBack, panel: 'root' });
    },

    openReading(r) {
      set({ reading: r, panel: r ? 'reading' : 'none', panelExpanded: !!r, ...resetModes });
    },

    goToMap(mapId, nodeEntity) {
      const s = get();
      if (!s.maps[mapId]) return;
      set({ path: pathToMap(mapId), building: false, seerah: null, selection: null, viewing: null, panel: 'none', ...resetModes });
      if (nodeEntity) {
        const n = get().currentMap().nodes.find((x) => entityKey(x) === nodeEntity);
        if (n) get().select({ type: 'node', id: n.id }, { focusCamera: true });
      }
    },

    addEdge(from, to, label, type) {
      if (from === to) return null;
      const m = get().currentMap();
      const dup = m.edges.find((e) => e.from === from && e.to === to);
      if (dup) { get().showToast('These are already connected'); return dup.id; }
      const id = uid('e');
      mutate((m) => { m.edges.push({ id, from, to, ...(type ? { type } : {}), ...(label ? { label } : {}) }); });
      return id;
    },

    async removeNode(id) {
      const n = get().nodeById(id);
      if (!n) return;
      const label = n.kind === 'ayah' ? n.ref : get().topics[n.ref]?.name ?? KIND_LABEL[n.kind].toLowerCase();
      const ok = await get().confirm({
        title: `Remove ${label} from this map?`,
        message: 'Its arrows on this map are removed too. Your notes and its inner map are kept.',
        ok: 'Remove', danger: true,
      });
      if (!ok) return;
      mutate((m) => {
        m.nodes = m.nodes.filter((x) => x.id !== id);
        m.edges = m.edges.filter((e) => e.from !== id && e.to !== id);
      });
      const s = get();
      set({ selection: null, panel: s.panel === 'details' ? 'none' : s.panel, ...resetModes });
      get().showToast(`Removed ${label}`, { label: 'Undo', run: () => get().doUndo() });
    },

    async removeEdge(id) {
      const ok = await get().confirm({ title: 'Remove this arrow?', ok: 'Remove', danger: true });
      if (!ok) return;
      mutate((m) => { m.edges = m.edges.filter((e) => e.id !== id); });
      const s = get();
      if (s.selection?.type === 'edge' && s.selection.id === id) set({ selection: null, panel: 'none' });
      get().showToast('Arrow removed', { label: 'Undo', run: () => get().doUndo() });
    },

    setEdgeLabel(id, label) {
      mutate((m) => {
        const e = m.edges.find((x) => x.id === id);
        if (!e) return;
        const l = label.trim();
        if (l) e.label = l; else delete e.label;
      });
    },

    renameTopic(topicId, name) {
      const t = get().topics[topicId];
      if (!t || !name.trim()) return;
      const next = { ...t, name: name.trim(), updatedAt: now() };
      set({ topics: { ...get().topics, [topicId]: next } });
      queueSave('topics', next);
    },

    setNote(key, html) {
      const clean = sanitizeNoteHtml(html);
      const text = htmlToText(clean);
      const prev = get().notes[key];
      const note: Note = { key, html: clean, text, updatedAt: now(), ...(text ? {} : { deleted: true }) };
      if (!prev && !text) return;
      const notes = { ...get().notes };
      if (text) notes[key] = note; else delete notes[key];
      set({ notes });
      queueSave('notes', note);
    },

    moveNode(id, pos) {
      mutate((m) => {
        const n = m.nodes.find((x) => x.id === id);
        if (n) Object.assign(n, pos, { pinned: true });
      });
    },

    commitPositions(mapId, pos) {
      const m = get().maps[mapId];
      if (!m) return;
      let changed = false;
      for (const n of m.nodes) {
        const p = pos.get(n.id);
        if (p && (Math.abs(p.x - n.x) > 0.01 || Math.abs(p.y - n.y) > 0.01 || Math.abs(p.z - n.z) > 0.01)) { changed = true; break; }
      }
      if (!changed) return;
      mutate((mm) => {
        for (const n of mm.nodes) {
          const p = pos.get(n.id);
          if (p) { n.x = p.x; n.y = p.y; n.z = p.z; }
        }
      }, { undoable: false, mapId });
    },

    setPinned(id, pinned) {
      mutate((m) => { const n = m.nodes.find((x) => x.id === id); if (n) n.pinned = pinned; });
      if (!pinned) get().arrange();
    },

    toggleCollapse(id) {
      mutate((m) => { const n = m.nodes.find((x) => x.id === id); if (n) n.collapsed = !n.collapsed; });
    },

    arrange(unpinAll = false) {
      if (unpinAll) {
        mutate((m) => {
          const centre = m.owner ? m.nodes.find((n) => entityKey(n) === m.owner) : null;
          for (const n of m.nodes) n.pinned = n === centre;
          if (centre) { centre.x = 0; centre.y = 0; centre.z = 0; }
        });
      }
      set({ arrangeTick: { n: get().arrangeTick.n + 1, unpinAll } });
    },

    select(sel, opts = {}) {
      const s = get();
      set({
        selection: sel,
        viewing: null,
        viewBack: null,
        panel: sel ? 'details' : s.panel === 'details' ? 'none' : s.panel,
        pathHighlight: sel ? s.pathHighlight : null,
      });
      if (sel?.type === 'node' && opts.focusCamera) get().camera('focus', sel.id);
    },

    view(key) {
      const s = get();
      // Keep the selection so "Add & link from selected" still works.
      set({ viewing: key, viewBack: key && s.panel !== 'details' ? s.panel : s.viewBack, panel: key ? 'details' : s.panel });
    },

    openPanel(p) {
      set({ panel: p, ...(p !== 'details' ? { connectFrom: null } : {}) });
    },
    closePanel() {
      const s = get();
      if (s.viewing && s.viewBack && s.viewBack !== 'none') { set({ viewing: null, panel: s.viewBack, viewBack: null }); return; }
      set({ panel: 'none', viewing: null, viewBack: null, panelExpanded: false });
    },

    startConnect(fromId) {
      set({ connectFrom: fromId, pathFrom: null, panel: 'none' });
    },
    startPathMode(fromId) {
      set({ pathFrom: fromId, connectFrom: null, panel: 'none' });
    },
    cancelModes() {
      set({ connectFrom: null, pathFrom: null });
    },

    tapNode(id) {
      const s = get();
      if (s.connectFrom) {
        if (s.connectFrom !== id) {
          get().addEdge(s.connectFrom, id);
          get().showToast('Arrow added', { label: 'Undo', run: () => get().doUndo() });
        }
        set({ connectFrom: null });
        get().select({ type: 'node', id });
        return;
      }
      if (s.pathFrom) {
        const path = shortestPath(adjacency(get().currentMap()), s.pathFrom, id);
        set({ pathFrom: null });
        get().select({ type: 'node', id });
        if (path) set({ pathHighlight: path });
        get().showToast(path ? `Path: ${path.edges.length} step${path.edges.length === 1 ? '' : 's'}` : 'No path between these nodes');
        return;
      }
      get().select({ type: 'node', id });
    },

    openInside(nodeId) {
      const n = get().nodeById(nodeId);
      if (!n) return;
      const entity = entityKey(n);
      const mapId = innerMapId(entity);
      const s = get();
      if (s.path.includes(mapId)) {
        // Already inside this map higher up the breadcrumb — go back to it.
        get().goToDepth(s.path.indexOf(mapId));
        return;
      }
      if (!s.maps[mapId]) {
        const centre: MapNode = { id: uid('n'), kind: n.kind, ref: n.ref, x: 0, y: 0, z: 0, pinned: true };
        const map: MapDoc = { id: mapId, owner: entity, nodes: [centre], edges: [], updatedAt: now() };
        set({ maps: { ...s.maps, [mapId]: map } });
      }
      const inner = get().maps[mapId];
      const centre = inner.nodes.find((x) => entityKey(x) === entity);
      set({
        path: [...s.path, mapId],
        selection: centre ? { type: 'node', id: centre.id } : null,
        viewing: null,
        panel: 'none',
        ...resetModes,
      });
    },

    goToDepth(i) {
      const s = get();
      if (i < 0 || i >= s.path.length) return;
      set({ path: s.path.slice(0, i + 1), selection: null, viewing: null, panel: s.panel === 'details' ? 'none' : s.panel, ...resetModes });
    },

    jumpToEntity(entity) {
      const s = get();
      if (entity.startsWith('seerah:')) {
        const ev = eventById(entity.slice(7));
        get().openSeerah(ev?.era.id ?? null);
        set({ panel: 'none' });
        return;
      }
      if (s.seerah) set({ seerah: null });
      // 1) on the current map?
      const here = get().nodeForEntity(entity);
      if (here) { get().select({ type: 'node', id: here.id }, { focusCamera: true }); return; }
      // 2) on any other map? prefer shallow ones
      const mapsWith = Object.values(s.maps).filter((m) => m.nodes.some((n) => entityKey(n) === entity));
      mapsWith.sort((a, b) => (a.id === 'root' ? -1 : b.id === 'root' ? 1 : a.id.length - b.id.length));
      if (mapsWith.length) {
        const target = mapsWith[0];
        const path = pathToMap(target.id);
        const node = target.nodes.find((n) => entityKey(n) === entity)!;
        set({ path, ...resetModes });
        get().select({ type: 'node', id: node.id }, { focusCamera: true });
        return;
      }
      // 3) not on any map: view it
      if (entity.startsWith('ayah:')) get().view(entity.slice(5));
      else get().showToast('That is not on any map any more');
    },

    doUndo() {
      const s = get();
      const id = s.path[s.path.length - 1];
      const stack = s.undo[id] ?? [];
      if (!stack.length) return;
      const prev = stack[stack.length - 1];
      const cur = s.maps[id];
      const restored = { ...prev, updatedAt: now() };
      set({
        maps: { ...s.maps, [id]: restored },
        undo: { ...s.undo, [id]: stack.slice(0, -1) },
        redo: { ...s.redo, [id]: [...(s.redo[id] ?? []), cur] },
        selection: s.selection && (s.selection.type === 'node' ? prev.nodes : prev.edges).some((x: MapNode | Edge) => x.id === s.selection!.id) ? s.selection : null,
      });
      queueSave('maps', restored);
    },

    doRedo() {
      const s = get();
      const id = s.path[s.path.length - 1];
      const stack = s.redo[id] ?? [];
      if (!stack.length) return;
      const next = stack[stack.length - 1];
      const cur = s.maps[id];
      const restored = { ...next, updatedAt: now() };
      set({
        maps: { ...s.maps, [id]: restored },
        redo: { ...s.redo, [id]: stack.slice(0, -1) },
        undo: { ...s.undo, [id]: [...(s.undo[id] ?? []), cur] },
      });
      queueSave('maps', restored);
    },

    camera(type, nodeId) {
      set({ cameraCmd: { type, nodeId, n: (get().cameraCmd?.n ?? 0) + 1 } });
    },

    showToast(text, action) {
      set({ toast: { text, action, n: (get().toast?.n ?? 0) + 1 } });
    },

    confirm(req) {
      return new Promise<boolean>((resolve) => {
        get().confirmReq?.resolve(false);
        set({ confirmReq: { ...req, resolve } });
      });
    },
    resolveConfirm(v) {
      const r = get().confirmReq;
      set({ confirmReq: null });
      r?.resolve(v);
    },

    exportData() {
      const s = get();
      // Only maps with real content (inner maps with just their centre aren't worth saving).
      const maps = Object.values(s.maps).filter((m) => m.id === 'root' || m.nodes.length > 1 || m.edges.length);
      return buildExport(Object.values(s.topics), maps, Object.values(s.notes), s.settings);
    },

    async importData(text, mode) {
      const file = parseExport(text);
      const s = get();
      let topics = file.topics, maps = file.maps, notes = file.notes;
      if (mode === 'merge') {
        topics = mergeRecords(Object.values(s.topics), file.topics, (t) => t.id);
        maps = mergeRecords(Object.values(s.maps).filter((m) => m.nodes.length || m.id !== 'root'), file.maps, (m) => m.id);
        notes = mergeRecords(Object.values(s.notes), file.notes, (n) => n.key);
      }
      maps = migrateEdgeTypes(maps, get().settings.relationTypes);
      await flush();
      await replaceAll({ topics, maps, notes });
      const mapRec: Record<string, MapDoc> = { root: emptyRoot() };
      for (const m of maps) mapRec[m.id] = m;
      set({
        topics: Object.fromEntries(topics.map((t) => [t.id, t])),
        maps: mapRec,
        notes: Object.fromEntries(notes.map((n) => [n.key, n])),
        path: ['root'], selection: null, viewing: null, panel: 'none', undo: {}, redo: {}, ...resetModes,
      });
      if (mode === 'replace' && file.settings) {
        const { lang, ...rest } = file.settings;
        const up = upgradeSettings({ ...get().settings, ...rest });
        get().setSettings({ ...up, onboarded: true });
        if (lang) await get().setLang(lang);
      } else {
        // merge: keep my settings, add relation types and views I don't have
        const cur = get().settings;
        const types = [...cur.relationTypes];
        for (const t of file.settings?.relationTypes ?? []) if (!types.some((x) => x.id === t.id)) types.push(t);
        const views = [...cur.views];
        for (const v of file.settings?.views ?? []) if (!views.some((x) => x.id === v.id)) views.push(v);
        get().setSettings({ onboarded: true, relationTypes: types, views });
      }
      get().arrange();
    },

    async resetAll() {
      await flush();
      await replaceAll({ topics: [], maps: [], notes: [] });
      set({ topics: {}, maps: { root: emptyRoot() }, notes: {}, path: ['root'], selection: null, viewing: null, panel: 'none', undo: {}, redo: {}, building: false, seerah: null, ...resetModes });
      get().setSettings({ ...DEFAULT_SETTINGS, lang: get().settings.lang, theme: get().settings.theme, onboarded: false });
    },
  };
});

// Convenience selectors
export const useCurrentMap = () => useStore((s) => s.maps[s.path[s.path.length - 1]] ?? s.maps.root);

// Handy for debugging in the console and for the end-to-end tests.
if (typeof window !== 'undefined') (window as unknown as { __store: typeof useStore }).__store = useStore;
