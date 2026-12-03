// ---------------------------------------------------------------------------
// Data model. Every stored record carries `updatedAt` (ms since epoch) and an
// optional `deleted` tombstone, so a sync layer can later merge records by
// id with last-writer-wins without changing the shape of the data.
// ---------------------------------------------------------------------------

export type Lang = 'en' | 'bn';

/** "2:255" */
export type AyahKey = string;

export interface SyncMeta {
  updatedAt: number;
  deleted?: boolean;
}

/** Entity kinds that are not ayahs. They live in the `topics` store. */
export type NamedKind = 'topic' | 'question' | 'source';

/** A topic, question or source exists independently of the maps it is on. */
export interface Topic extends SyncMeta {
  id: string;
  name: string;
  createdAt: number;
  /** Defaults to 'topic'. */
  kind?: NamedKind;
  /** Sources: a citation such as "Sahih al-Bukhari 71" or a book + page. */
  reference?: string;
  /** Sources: an optional web link. */
  url?: string;
  /** Set when the topic was created from a Seerah event (its event id). */
  seerah?: string;
}

export type NodeKind = 'ayah' | NamedKind;

export interface MapNode {
  id: string;
  kind: NodeKind;
  /** AyahKey for ayah nodes, Topic id for topic / question / source nodes. */
  ref: string;
  x: number;
  y: number;
  z: number;
  pinned: boolean;
  /** Branch collapsed into this node. */
  collapsed?: boolean;
}

export interface Edge {
  id: string;
  from: string; // MapNode id
  to: string; // MapNode id
  /** RelationType id, e.g. "explains". */
  type?: string;
  /** Optional free text, shown with the type. */
  label?: string;
}

export interface RelationType {
  id: string;
  name: string;
  color: string;
  dash: 'solid' | 'dashed' | 'dotted';
}

export type LayoutMode = 'free' | 'surah' | 'revelation';

/** What the map shows. A saved view is a named copy of this. */
export interface ViewFilter {
  /** Topic entity ids: show only what these topics reach. Empty = all. */
  topics: string[];
  /** Relation type ids to show; empty = all arrows. "untyped" = arrows without a type. */
  types: string[];
  /** Only show ayahs, questions and sources that have notes. */
  hasNotes: boolean;
  place: 'all' | 'makkah' | 'madinah';
  /** Revelation order of the surah (1–114), inclusive. */
  revelation: [number, number];
  layout: LayoutMode;
}

export interface SavedView {
  id: string;
  name: string;
  filter: ViewFilter;
}

/**
 * A map. The root map has id "root". Inner maps have deterministic ids
 * derived from what owns them, so the same ayah always opens the same map:
 *   inner:ayah:2:255   inner:topic:<topicId>
 */
export interface MapDoc extends SyncMeta {
  id: string;
  /** Entity key of the owner ("ayah:2:255" / "topic:<id>"), null for root. */
  owner: string | null;
  nodes: MapNode[];
  edges: Edge[];
}

/** Notes belong to an entity (an ayah or a topic), never to a map node. */
export interface Note extends SyncMeta {
  key: string; // "ayah:2:255" | "topic:<id>"
  html: string;
  text: string; // plain text, for search
}

export interface Settings {
  lang: Lang;
  theme: 'system' | 'light' | 'dark';
  onboarded: boolean;
  showAllLabels: boolean;
  focusHops: 0 | 1 | 2;
  view: '3d' | '2d';
  /** 'building': flat 2D floors plus a 3D Building view of all floors.
   *  'free3d': every floor is a free 3D space (with a 2D toggle). */
  mapStyle: 'building' | 'free3d';
  relationTypes: RelationType[];
  views: SavedView[];
  filter: ViewFilter;
  activeViewId: string | null;
  /** Tafsir resource id per language (Quran.com). */
  tafsir: Partial<Record<Lang, number>>;
}

export const DEFAULT_FILTER: ViewFilter = { topics: [], types: [], hasNotes: false, place: 'all', revelation: [1, 114], layout: 'free' };

export const DEFAULT_RELATION_TYPES: RelationType[] = [
  { id: 'explains', name: 'explains', color: '#7dd3c0', dash: 'solid' },
  { id: 'leads-to', name: 'leads to', color: '#88d4f2', dash: 'solid' },
  { id: 'example-of', name: 'example of', color: '#9db8ff', dash: 'solid' },
  { id: 'contrasts', name: 'contrasts', color: '#f4a6c6', dash: 'dashed' },
  { id: 'condition-for', name: 'condition for', color: '#ffb38a', dash: 'solid' },
  { id: 'result-of', name: 'result of', color: '#b5e48c', dash: 'solid' },
  { id: 'same-root', name: 'same root', color: '#c8a2ff', dash: 'dotted' },
  { id: 'same-story', name: 'same story', color: '#f7d6a0', dash: 'dashed' },
  { id: 'supports', name: 'supports', color: '#8be28b', dash: 'solid' },
  { id: 'challenges', name: 'challenges', color: '#ff8a80', dash: 'dashed' },
  { id: 'cites', name: 'cites', color: '#a9b8d8', dash: 'dotted' },
];

export function isFilterActive(f: ViewFilter) {
  return f.topics.length > 0 || f.types.length > 0 || f.hasNotes || f.place !== 'all' || f.revelation[0] > 1 || f.revelation[1] < 114 || f.layout !== 'free';
}

export interface ExportFile {
  app: 'ayah-map';
  version: 1;
  exportedAt: string;
  topics: Topic[];
  maps: MapDoc[];
  notes: Note[];
  settings?: Partial<Settings>;
}

export const KIND_LABEL: Record<NodeKind, string> = { ayah: 'Ayah', topic: 'Topic', question: 'Question', source: 'Source' };

export const entityKey = (n: Pick<MapNode, 'kind' | 'ref'>) => `${n.kind}:${n.ref}`;
export const innerMapId = (entity: string) => `inner:${entity}`;
