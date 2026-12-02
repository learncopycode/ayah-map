import type { Edge, MapDoc, MapNode } from '../types';

export interface Adjacency {
  out: Map<string, Edge[]>;
  inc: Map<string, Edge[]>;
}

export function adjacency(map: Pick<MapDoc, 'nodes' | 'edges'>): Adjacency {
  const out = new Map<string, Edge[]>();
  const inc = new Map<string, Edge[]>();
  for (const n of map.nodes) { out.set(n.id, []); inc.set(n.id, []); }
  for (const e of map.edges) {
    out.get(e.from)?.push(e);
    inc.get(e.to)?.push(e);
  }
  return { out, inc };
}

/** Nodes reachable from `start` following arrow direction (includes start). */
export function reachableFrom(adj: Adjacency, start: string, blocked?: Set<string>): Set<string> {
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length) {
    const id = queue.shift()!;
    if (id !== start && blocked?.has(id)) continue;
    for (const e of adj.out.get(id) ?? []) {
      if (!seen.has(e.to)) { seen.add(e.to); queue.push(e.to); }
    }
  }
  return seen;
}

/**
 * Which topic each node "belongs to": the nearest topic it is reachable from
 * along arrows (multi-source BFS). Ties go to the topic that appears first.
 */
export function topicOwnership(map: Pick<MapDoc, 'nodes' | 'edges'>, adj = adjacency(map)): Map<string, string> {
  const owner = new Map<string, string>();
  const queue: string[] = [];
  for (const n of map.nodes) {
    if (n.kind === 'topic') { owner.set(n.id, n.id); queue.push(n.id); }
  }
  while (queue.length) {
    const id = queue.shift()!;
    const o = owner.get(id)!;
    for (const e of adj.out.get(id) ?? []) {
      if (!owner.has(e.to)) { owner.set(e.to, o); queue.push(e.to); }
    }
  }
  return owner;
}

/** Nodes within `hops` steps, ignoring arrow direction. */
export function neighbourhood(adj: Adjacency, start: string, hops: number): Set<string> {
  const seen = new Set([start]);
  let frontier = [start];
  for (let h = 0; h < hops; h++) {
    const next: string[] = [];
    for (const id of frontier) {
      for (const e of adj.out.get(id) ?? []) if (!seen.has(e.to)) { seen.add(e.to); next.push(e.to); }
      for (const e of adj.inc.get(id) ?? []) if (!seen.has(e.from)) { seen.add(e.from); next.push(e.from); }
    }
    frontier = next;
  }
  return seen;
}

/**
 * Nodes hidden because a branch was collapsed into a node. A descendant of a
 * collapsed node stays visible if it is also reached by an arrow from some
 * visible node outside that branch.
 */
export function hiddenByCollapse(map: Pick<MapDoc, 'nodes' | 'edges'>, adj = adjacency(map)): { hidden: Set<string>; counts: Map<string, number> } {
  const hidden = new Set<string>();
  const counts = new Map<string, number>();
  const collapsed = map.nodes.filter((n) => n.collapsed);
  if (!collapsed.length) return { hidden, counts };
  for (const c of collapsed) {
    const desc = reachableFrom(adj, c.id);
    desc.delete(c.id);
    for (const d of desc) hidden.add(d);
  }
  // Un-hide nodes fed by a visible node; repeat until stable.
  let changed = true;
  while (changed) {
    changed = false;
    for (const id of [...hidden]) {
      const feeders = adj.inc.get(id) ?? [];
      const visibleFeeder = feeders.some((e) => !hidden.has(e.from) && !map.nodes.find((n) => n.id === e.from)?.collapsed);
      if (visibleFeeder) { hidden.delete(id); changed = true; }
    }
  }
  for (const c of collapsed) {
    if (hidden.has(c.id)) continue;
    let k = 0;
    for (const d of reachableFrom(adj, c.id)) if (hidden.has(d)) k++;
    counts.set(c.id, k);
  }
  return { hidden, counts };
}

/** Shortest path ignoring direction. Returns node ids and edge ids, or null. */
export function shortestPath(adj: Adjacency, a: string, b: string): { nodes: string[]; edges: string[] } | null {
  if (a === b) return { nodes: [a], edges: [] };
  const prev = new Map<string, { node: string; edge: string }>();
  const seen = new Set([a]);
  const queue = [a];
  while (queue.length) {
    const id = queue.shift()!;
    const steps = [
      ...(adj.out.get(id) ?? []).map((e) => ({ to: e.to, e })),
      ...(adj.inc.get(id) ?? []).map((e) => ({ to: e.from, e })),
    ];
    for (const { to, e } of steps) {
      if (seen.has(to)) continue;
      seen.add(to);
      prev.set(to, { node: id, edge: e.id });
      if (to === b) {
        const nodes = [b], edges: string[] = [];
        let cur = b;
        while (cur !== a) { const p = prev.get(cur)!; edges.push(p.edge); nodes.push(p.node); cur = p.node; }
        return { nodes: nodes.reverse(), edges: edges.reverse() };
      }
      queue.push(to);
    }
  }
  return null;
}

// Soft, distinguishable colours for ayah clusters (readable on a night sky).
export const CLUSTER_COLORS = ['#7dd3c0', '#9db8ff', '#f4a6c6', '#b5e48c', '#c8a2ff', '#ffb38a', '#88d4f2', '#f7d6a0', '#a0e3b5', '#e8a0a0'];
export const TOPIC_COLOR = '#e9c46a';
export const KIND_COLOR = { topic: TOPIC_COLOR, question: '#ff9f80', source: '#9fb4d9' } as const;
export const UNLINKED_COLOR = '#aab3c5';

export function clusterColors(nodes: MapNode[]): Map<string, string> {
  const m = new Map<string, string>();
  let i = 0;
  for (const n of nodes) if (n.kind === 'topic') m.set(n.id, CLUSTER_COLORS[i++ % CLUSTER_COLORS.length]);
  return m;
}
