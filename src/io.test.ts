import { describe, expect, it } from 'vitest';
import { buildExport, mergeRecords, parseExport } from './io';
import type { Settings } from './types';

const settings: Settings = { lang: 'en', theme: 'system', onboarded: true, showAllLabels: false, focusHops: 0, view: '3d' };

describe('export / import', () => {
  it('round-trips', () => {
    const file = buildExport(
      [{ id: 't1', name: 'Knowledge', createdAt: 1, updatedAt: 1 }],
      [{ id: 'root', owner: null, updatedAt: 2, nodes: [{ id: 'n1', kind: 'topic', ref: 't1', x: 1, y: 2, z: 3, pinned: true }], edges: [] }],
      [{ key: 'ayah:2:255', html: '<b>hi</b>', text: 'hi', updatedAt: 3 }],
      settings,
    );
    const back = parseExport(JSON.stringify(file));
    expect(back.maps[0].nodes[0]).toMatchObject({ x: 1, y: 2, z: 3, pinned: true });
    expect(back.notes[0].html).toBe('<b>hi</b>');
  });
  it('rejects foreign files', () => {
    expect(() => parseExport('{"foo":1}')).toThrow(/not an Ayah Map/);
    expect(() => parseExport('nope')).toThrow(/JSON/);
  });
  it('merges newest-wins', () => {
    const r = mergeRecords([{ id: 'a', v: 1, updatedAt: 5 }], [{ id: 'a', v: 2, updatedAt: 3 }, { id: 'b', v: 3, updatedAt: 1 }], (x) => x.id);
    expect(r.find((x) => x.id === 'a')!.v).toBe(1);
    expect(r.length).toBe(2);
  });
});
