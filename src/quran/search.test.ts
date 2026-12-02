import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildOffsets, getVerse, keyOfIndex, indexOfKey, neighbourKeys, type QuranData } from './data';
import { highlight, search, foldKeepLength } from './search';
import { normalizeArabic } from './arabic';

const load = (f: string) => JSON.parse(readFileSync(new URL(`../../public/data/${f}`, import.meta.url), 'utf8'));
const chapters = load('chapters.json');
const q: QuranData = { chapters, ar: load('quran-ar.json'), tr: { en: load('tr-en.json'), bn: load('tr-bn.json') }, offsets: buildOffsets(chapters) };

describe('quran data', () => {
  it('maps keys and indexes', () => {
    expect(indexOfKey(q, '1:1')).toBe(0);
    expect(indexOfKey(q, '2:255')).toBe(261);
    expect(keyOfIndex(q, 261)).toBe('2:255');
    expect(keyOfIndex(q, 6235)).toBe('114:6');
    expect(neighbourKeys(q, '2:1')).toEqual({ prev: '1:7', next: '2:2' });
    expect(getVerse(q, '96:1', 'en')!.tr).toMatch(/Recite/);
  });
});

describe('search', () => {
  it('finds references and ranges', () => {
    expect(search(q, '2:255', 'en').keys).toEqual(['2:255']);
    expect(search(q, '2:255-257', 'en').keys).toEqual(['2:255', '2:256', '2:257']);
    expect(search(q, '2:999', 'en').error).toBeTruthy();
  });
  it('finds whole surahs by number and name', () => {
    expect(search(q, '2', 'en').keys.length).toBe(286);
    expect(search(q, 'Baqarah', 'en').keys.length).toBe(286);
    expect(search(q, 'al-baqarah', 'en').kind).toBe('surah');
    expect(search(q, 'Yasin', 'en').keys[0]).toBe('36:1');
  });
  it('matches all English words, case-insensitive, diacritic-folded', () => {
    const r = search(q, 'KNOWLEDGE fear', 'en');
    expect(r.kind).toBe('words');
    expect(r.keys).toContain('35:28');
    for (const k of r.keys) {
      const t = foldKeepLength(getVerse(q, k, 'en')!.tr);
      expect(t).toContain('knowledge');
      expect(t).toContain('fear');
    }
    expect(search(q, 'allah ever-living', 'en').keys).toContain('2:255');
  });
  it('matches Arabic ignoring diacritics and alef variants', () => {
    expect(search(q, 'اقرأ باسم ربك', 'en').keys).toContain('96:1');
    expect(search(q, 'الله لا اله الا هو الحي القيوم', 'en').keys).toContain('2:255');
    expect(search(q, 'رب زدني علما', 'en').keys).toContain('20:114');
    expect(search(q, 'الرحمن الرحيم', 'en').keys).toContain('1:1');
    expect(search(q, 'السماوات', 'en').keys.length).toBeGreaterThan(50);
    expect(normalizeArabic('ٱلْعِلْمَ')).toBe('العلم');
  });
  it('searches Bengali translation', () => {
    expect(search(q, 'আল্লাহ', 'bn').keys.length).toBeGreaterThan(1000);
  });
  it('highlights matches in original text', () => {
    const segs = highlight('Allāh - there is no deity', ['allah', 'deity']);
    expect(segs.filter((s) => s.hit).map((s) => s.text)).toEqual(['Allāh', 'deity']);
  });
});
