import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { findRoot, looksLikeRootQuery, rootOccurrences } from './quran/words';
import { parseLinks, resolveLink, backlinks, floorsWith } from './links';
import { buildFloors } from './graph/building';
import { migrateEdgeTypes } from './store';
import { edgeVisible, orderKey } from './graph/model';
import { buildOffsets, type QuranData } from './quran/data';
import { DEFAULT_FILTER, DEFAULT_RELATION_TYPES, type MapDoc, type Topic } from './types';

const load = (f: string) => JSON.parse(readFileSync(new URL(`../public/data/${f}`, import.meta.url), 'utf8'));
const roots: Record<string, string> = load('roots.json');
const chapters = load('chapters.json');
const q: QuranData = { chapters, ar: [], tr: {}, offsets: buildOffsets(chapters) };

describe('roots', () => {
  it('finds roots however they are typed', () => {
    expect(findRoot(roots, 'علم')).toBe('علم');
    expect(findRoot(roots, 'ع ل م')).toBe('علم');
    expect(findRoot(roots, 'root:علم')).toBe('علم');
    expect(findRoot(roots, 'اله')).toBe('أله'); // hamza ignored
    expect(findRoot(roots, 'ققق')).toBeNull();
  });
  it('detects root queries', () => {
    expect(looksLikeRootQuery('ع ل م')).toBe(true);
    expect(looksLikeRootQuery('root: علم')).toBe(true);
    expect(looksLikeRootQuery('علم')).toBe(false);
  });
  it('lists ayahs with word positions, including 96:4 and 96:5', () => {
    const occ = rootOccurrences(roots, 'علم');
    expect(occ.reduce((a, o) => a + o.words.length, 0)).toBe(854);
    expect(occ.find((o) => o.key === '96:4')!.words).toEqual([2]);
    expect(occ.find((o) => o.key === '96:5')!.words).toEqual([1, 5]);
  });
  it('word files line up with the morphology', () => {
    const w = load('words/96.json');
    expect(w[3][1][1]).toBe('taught');
    expect(w[3][1][2]).toBe('علم');
    expect(w[3][1][0].length).toBeGreaterThan(2);
  });
});

describe('note links', () => {
  const topics: Record<string, Topic> = { t1: { id: 't1', name: 'Knowledge', createdAt: 0, updatedAt: 0 }, q1: { id: 'q1', name: 'Why?', kind: 'question', createdAt: 0, updatedAt: 0 } };
  it('parses ayah refs and names', () => {
    expect(parseLinks('See [[2:255]] and [[knowledge]] and [[nope]]', topics)).toEqual([
      { text: '2:255', entity: 'ayah:2:255' }, { text: 'knowledge', entity: 'topic:t1' }, { text: 'nope', entity: null },
    ]);
    expect(resolveLink('Why?', topics)).toBe('question:q1');
  });
  it('finds backlinks and floors', () => {
    const notes = { 'ayah:96:1': { key: 'ayah:96:1', html: '', text: 'compare [[2:255]]', updatedAt: 1 } };
    expect(backlinks('ayah:2:255', notes, topics).map((n) => n.key)).toEqual(['ayah:96:1']);
    const maps = { root: { id: 'root', owner: null, updatedAt: 0, edges: [], nodes: [{ id: 'a', kind: 'ayah' as const, ref: '2:255', x: 0, y: 0, z: 0, pinned: false }] } };
    expect(floorsWith('ayah:2:255', maps).map((m) => m.id)).toEqual(['root']);
  });
});

describe('building floors', () => {
  const node = (id: string, ref: string, kind: 'ayah' | 'topic' = 'ayah') => ({ id, kind, ref, x: Math.random() * 100, y: Math.random() * 100, z: 0, pinned: false });
  const maps: Record<string, MapDoc> = {
    root: { id: 'root', owner: null, updatedAt: 0, nodes: [node('t', 'T', 'topic'), node('a', '2:255')], edges: [{ id: 'e', from: 't', to: 'a' }] },
    'inner:ayah:2:255': { id: 'inner:ayah:2:255', owner: 'ayah:2:255', updatedAt: 0, nodes: [node('c', '2:255'), node('d', '3:2')], edges: [] },
    'inner:ayah:3:2': { id: 'inner:ayah:3:2', owner: 'ayah:3:2', updatedAt: 0, nodes: [node('x', '3:2'), node('y', '2:255')], edges: [] },
    'inner:ayah:9:9': { id: 'inner:ayah:9:9', owner: 'ayah:9:9', updatedAt: 0, nodes: [node('o', '9:9'), node('p', '1:1')], edges: [] },
    'inner:topic:T': { id: 'inner:topic:T', owner: 'topic:T', updatedAt: 0, nodes: [node('tt', 'T', 'topic')], edges: [] },
  };
  it('stacks floors by depth and threads shared ayahs', () => {
    const { floors, threads } = buildFloors(maps);
    const lv = Object.fromEntries(floors.map((f) => [f.id, f.level]));
    expect(lv).toEqual({ root: 0, 'inner:ayah:2:255': 1, 'inner:ayah:3:2': 2, 'inner:ayah:9:9': 3 });
    expect(floors.find((f) => f.id === 'inner:ayah:9:9')!.orphan).toBe(true);
    expect(threads.find((t) => t.entity === 'ayah:2:255')!.floors).toEqual(['root', 'inner:ayah:2:255', 'inner:ayah:3:2']);
    for (const f of floors) for (const n of f.nodes) { expect(Math.abs(n.u)).toBeLessThanOrEqual(0.5); expect(Math.abs(n.v)).toBeLessThanOrEqual(0.5); }
  });
});

describe('arrow types and views', () => {
  it('turns labels matching a type into that type', () => {
    const m: MapDoc = { id: 'root', owner: null, updatedAt: 0, nodes: [], edges: [{ id: '1', from: 'a', to: 'b', label: 'Explains' }, { id: '2', from: 'a', to: 'b', label: 'brings awe' }] };
    const [out] = migrateEdgeTypes([m], DEFAULT_RELATION_TYPES);
    expect(out.edges[0]).toEqual({ id: '1', from: 'a', to: 'b', type: 'explains' });
    expect(out.edges[1].label).toBe('brings awe');
  });
  it('filters arrows by type', () => {
    expect(edgeVisible('explains', DEFAULT_FILTER)).toBe(true);
    expect(edgeVisible('explains', { ...DEFAULT_FILTER, types: ['contrasts'] })).toBe(false);
    expect(edgeVisible(undefined, { ...DEFAULT_FILTER, types: ['untyped'] })).toBe(true);
  });
  it('orders ayahs by surah or revelation', () => {
    expect(orderKey(q, '2:1', 'surah')! < orderKey(q, '96:1', 'surah')!).toBe(true);
    expect(orderKey(q, '96:1', 'revelation')! < orderKey(q, '2:1', 'revelation')!).toBe(true);
    expect(orderKey(q, '2:1', 'free')).toBeNull();
  });
});
