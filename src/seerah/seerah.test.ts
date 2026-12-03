import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ERAS, ayahsInEra, eraOfOrder, eventAyahs, eventById, expandRef, surahsInEra } from './seerah';
import type { Chapter } from '../quran/data';
import type { MapDoc, Note } from '../types';

const chapters: Chapter[] = JSON.parse(readFileSync(new URL('../../public/data/chapters.json', import.meta.url), 'utf8'));

describe('seerah eras', () => {
  it('cover every revelation order 1–114 exactly once, in sequence', () => {
    const ranges = ERAS.filter((e) => e.range).map((e) => e.range!);
    expect(ranges[0][0]).toBe(1);
    expect(ranges[ranges.length - 1][1]).toBe(114);
    for (let i = 1; i < ranges.length; i++) expect(ranges[i][0]).toBe(ranges[i - 1][1] + 1);
    for (let o = 1; o <= 114; o++) expect(eraOfOrder(o)).toBeTruthy();
  });

  it('places known surahs in the right era', () => {
    const era = (surah: number) => eraOfOrder(chapters[surah - 1].order)?.id;
    expect(era(96)).toBe('revelation'); // Al-'Alaq, first revealed
    expect(era(2)).toBe('madinah'); // Al-Baqarah
    expect(era(8)).toBe('madinah'); // Al-Anfal, Badr
    expect(era(48)).toBe('victory'); // Al-Fath, Hudaybiyyah
    expect(era(110)).toBe('farewell'); // An-Nasr
  });

  it('has unique event ids with valid ayah references', () => {
    const ids = ERAS.flatMap((e) => e.stories.map((s) => s.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of ERAS) for (const s of e.stories) {
      expect(eventById(s.id)?.era.id).toBe(e.id);
      for (const k of eventAyahs(s)) {
        const [su, a] = k.split(':').map(Number);
        expect(a).toBeGreaterThanOrEqual(1);
        expect(a).toBeLessThanOrEqual(chapters[su - 1].count);
      }
    }
  });

  it('expands ayah ranges', () => {
    expect(expandRef('96:1-5')).toEqual(['96:1', '96:2', '96:3', '96:4', '96:5']);
    expect(expandRef('2:144')).toEqual(['2:144']);
    expect(expandRef('nonsense')).toEqual([]);
  });

  it('lists surahs of an era in revelation order', () => {
    const rev = ERAS.find((e) => e.id === 'revelation')!;
    expect(surahsInEra(rev, chapters).map((c) => c.id)).toEqual([96, 68, 73, 74, 1]);
  });
});

describe('your ayahs in an era', () => {
  const map = (id: string, refs: string[]): MapDoc => ({
    id, owner: null, updatedAt: 1, edges: [],
    nodes: refs.map((r, i) => ({ id: `n${i}`, kind: 'ayah', ref: r, x: Math.random() * 100, y: 0, z: 0, pinned: false })),
  });
  const note = (key: string): Note => ({ key, html: 'x', text: 'x', updatedAt: 1 });

  it('collects ayahs from all maps and notes, sorted by time not position', () => {
    const madinah = ERAS.find((e) => e.id === 'madinah')!;
    const maps = { root: map('root', ['8:9', '2:187', '96:1', '2:144']), 'inner:topic:x': map('inner:topic:x', ['2:144', '8:1']) };
    const notes = { 'ayah:2:255': note('ayah:2:255'), 'ayah:2:144': note('ayah:2:144') };
    const list = ayahsInEra(madinah, maps, notes, chapters);
    // Al-Baqarah (order 87) before Al-Anfal (88); 96:1 is in another era.
    expect(list.map((a) => a.key)).toEqual(['2:144', '2:187', '2:255', '8:1', '8:9']);
    expect(list.find((a) => a.key === '2:144')).toMatchObject({ onMap: true, hasNote: true });
    expect(list.find((a) => a.key === '2:255')).toMatchObject({ onMap: false, hasNote: true });
  });
});
