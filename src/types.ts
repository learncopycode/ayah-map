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

/** A topic exists independently of the maps it appears on. */
export interface Topic extends SyncMeta {
  id: string;
  name: string;
  createdAt: number;
}

export type NodeKind = 'topic' | 'ayah';

export interface MapNode {
  id: string;
  kind: NodeKind;
  /** AyahKey for ayah nodes, Topic id for topic nodes. */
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
  label?: string;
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

export const entityKey = (n: Pick<MapNode, 'kind' | 'ref'>) => `${n.kind}:${n.ref}`;
export const innerMapId = (entity: string) => `inner:${entity}`;
