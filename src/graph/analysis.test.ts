import { describe, expect, it } from 'vitest';
import { adjacency, hiddenByCollapse, neighbourhood, reachableFrom, shortestPath, topicOwnership } from './analysis';
import type { MapDoc, MapNode } from '../types';

const n = (id: string, kind: 'topic' | 'ayah' = 'ayah', extra: Partial<MapNode> = {}): MapNode => ({ id, kind, ref: id, x: 0, y: 0, z: 0, pinned: false, ...extra });
const e = (from: string, to: string) => ({ id: `${from}>${to}`, from, to });

// T1 → a → b → c ; T2 → d → b ; e (isolated)
const map: Pick<MapDoc, 'nodes' | 'edges'> = {
  nodes: [n('T1', 'topic'), n('a'), n('b'), n('c'), n('T2', 'topic'), n('d'), n('e')],
  edges: [e('T1', 'a'), e('a', 'b'), e('b', 'c'), e('T2', 'd'), e('d', 'b')],
};

describe('graph analysis', () => {
  const adj = adjacency(map);
  it('reachability follows arrows', () => {
    expect([...reachableFrom(adj, 'T2')].sort()).toEqual(['T2', 'b', 'c', 'd']);
  });
  it('assigns nodes to their nearest topic', () => {
    const o = topicOwnership(map, adj);
    expect(o.get('a')).toBe('T1');
    expect(o.get('d')).toBe('T2');
    expect(o.get('b')).toBe('T1'); // tie → first topic
    expect(o.has('e')).toBe(false);
  });
  it('neighbourhood ignores direction', () => {
    expect([...neighbourhood(adj, 'b', 1)].sort()).toEqual(['a', 'b', 'c', 'd']);
    expect(neighbourhood(adj, 'b', 2).has('T1')).toBe(true);
  });
  it('shortest path', () => {
    expect(shortestPath(adj, 'T1', 'T2')!.nodes).toEqual(['T1', 'a', 'b', 'd', 'T2']);
    expect(shortestPath(adj, 'T1', 'e')).toBeNull();
  });
  it('collapse hides a branch but keeps nodes fed from elsewhere', () => {
    const m2 = { ...map, nodes: map.nodes.map((x) => (x.id === 'a' ? { ...x, collapsed: true } : x)) };
    const { hidden } = hiddenByCollapse(m2);
    // b is also fed by d (visible), so b and c stay visible.
    expect(hidden.size).toBe(0);
    const m3 = { ...m2, nodes: m2.nodes.map((x) => (x.id === 'T2' ? { ...x, collapsed: true } : x)) };
    const r = hiddenByCollapse(m3);
    expect([...r.hidden].sort()).toEqual(['b', 'c', 'd']);
    expect(r.counts.get('a')).toBe(2);
  });
});
