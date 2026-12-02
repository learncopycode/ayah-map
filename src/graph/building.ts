import type { MapDoc, NodeKind } from '../types';
import { entityKey } from '../types';

// ---------------------------------------------------------------------------
// The "building": every map is a floor. Home is the ground floor; a node's
// inner map is a floor one level above the floor where it was first reached.
// ---------------------------------------------------------------------------

export interface FloorNode {
  entity: string;
  kind: NodeKind;
  ref: string;
  /** Position on the plate, in [-0.5, 0.5]. */
  u: number;
  v: number;
}

export interface Floor {
  id: string; // map id
  level: number;
  slot: number; // index among floors on the same level
  nodes: FloorNode[];
  edges: [number, number][]; // indexes into nodes
  orphan: boolean; // not reachable from Home any more
}

export interface Thread {
  entity: string;
  floors: string[]; // map ids, sorted by level
}

/** Maps worth showing: Home, and inner maps with something in them. */
const hasContent = (m: MapDoc) => m.id === 'root' || m.nodes.length > 1 || m.edges.length > 0;

export function buildFloors(maps: Record<string, MapDoc>): { floors: Floor[]; threads: Thread[] } {
  const level = new Map<string, number>();
  const order: string[] = [];
  const queue = ['root'];
  level.set('root', 0);
  while (queue.length) {
    const id = queue.shift()!;
    order.push(id);
    const m = maps[id];
    if (!m) continue;
    for (const n of m.nodes) {
      const inner = 'inner:' + entityKey(n);
      const im = maps[inner];
      if (im && hasContent(im) && !level.has(inner)) {
        level.set(inner, level.get(id)! + 1);
        queue.push(inner);
      }
    }
  }
  const maxLevel = Math.max(0, ...level.values());
  const orphans = Object.values(maps).filter((m) => hasContent(m) && !level.has(m.id));
  for (const m of orphans) { level.set(m.id, maxLevel + 1); order.push(m.id); }

  const slots = new Map<number, number>();
  const floors: Floor[] = [];
  for (const id of order) {
    const m = maps[id];
    if (!m) continue;
    const L = level.get(id)!;
    const slot = slots.get(L) ?? 0;
    slots.set(L, slot + 1);
    floors.push({ id, level: L, slot, nodes: normalise(m), edges: edgeIndexes(m), orphan: orphans.includes(m) });
  }

  // Threads: the same ayah / topic on several floors.
  const where = new Map<string, string[]>();
  for (const f of floors) for (const n of f.nodes) {
    const list = where.get(n.entity) ?? [];
    if (!list.includes(f.id)) list.push(f.id);
    where.set(n.entity, list);
  }
  const threads: Thread[] = [];
  for (const [entity, ids] of where) {
    if (ids.length > 1) threads.push({ entity, floors: ids.sort((a, b) => level.get(a)! - level.get(b)!) });
  }
  return { floors, threads };
}

function normalise(m: MapDoc): FloorNode[] {
  if (!m.nodes.length) return [];
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const n of m.nodes) { minX = Math.min(minX, n.x); maxX = Math.max(maxX, n.x); minY = Math.min(minY, n.y); maxY = Math.max(maxY, n.y); }
  const span = Math.max(maxX - minX, maxY - minY, 1);
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  return m.nodes.map((n) => ({
    entity: entityKey(n), kind: n.kind, ref: n.ref,
    u: m.nodes.length === 1 ? 0 : ((n.x - cx) / span) * 0.86,
    v: m.nodes.length === 1 ? 0 : (-(n.y - cy) / span) * 0.86,
  }));
}

function edgeIndexes(m: MapDoc): [number, number][] {
  const idx = new Map(m.nodes.map((n, i) => [n.id, i]));
  return m.edges.filter((e) => idx.has(e.from) && idx.has(e.to)).map((e) => [idx.get(e.from)!, idx.get(e.to)!]);
}
