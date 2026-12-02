// Downloads the Quran text and translations from the Quran.com API (v4)
// once, and writes compact JSON files to public/data/ so they are bundled
// with the app and work offline.
//
//   node scripts/fetch-quran.mjs             # (re)download everything
//   node scripts/fetch-quran.mjs --if-missing  # only when files are missing
import { mkdir, writeFile, access, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const API = 'https://api.quran.com/api/v4';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'data');

// Quran.com translation resource ids. Change these to use other translations
// (list them at https://api.quran.com/api/v4/resources/translations).
export const TRANSLATIONS = {
  en: { id: 20, name: 'Saheeh International' },
  bn: { id: 161, name: 'Taisirul Quran (Tawheed Publication)' },
};

// Word roots and lemmas: Quranic Arabic Corpus v0.4 (GPL), Arabic-script
// edition with fixes by mustafa0x. Lines: "s:a:w:seg<TAB>form<TAB>pos<TAB>features".
const MORPHOLOGY_URL = 'https://raw.githubusercontent.com/mustafa0x/quran-morphology/master/quran-morphology.txt';

const BASE_FILES = ['quran-ar.json', 'chapters.json', 'meta.json', ...Object.keys(TRANSLATIONS).map((l) => `tr-${l}.json`)];
const WORD_FILES = ['roots.json', 'words/1.json', 'words/114.json'];

async function exists(p) {
  try { await access(p); return true; } catch { return false; }
}

async function get(path) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(API + path, { headers: { accept: 'application/json' } });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${path}`);
      return await res.json();
    } catch (e) {
      if (attempt >= 4) throw e;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
    }
  }
}

// Footnote markers like <sup foot_note=123>1</sup> and any other markup.
export function cleanTranslation(s) {
  return s
    .replace(/<sup[^>]*>.*?<\/sup>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .trim();
}

async function allExist(files) {
  return (await Promise.all(files.map((f) => exists(join(OUT, f))))).every(Boolean);
}

async function chaptersHaveOrder() {
  try {
    const c = JSON.parse(await readFile(join(OUT, 'chapters.json'), 'utf8'));
    return typeof c[0].order === 'number';
  } catch { return false; }
}

async function main() {
  const ifMissing = process.argv.includes('--if-missing');
  const needBase = !ifMissing || !(await allExist(BASE_FILES)) || !(await chaptersHaveOrder());
  const needWords = !ifMissing || !(await allExist(WORD_FILES));
  if (!needBase && !needWords) return;
  await mkdir(OUT, { recursive: true });
  if (needBase) await fetchBase();
  if (needWords) await fetchWords();
  console.log('Done →', OUT);
}

async function fetchBase() {
  console.log('Downloading Quran data from api.quran.com …');

  const { verses } = await get('/quran/verses/uthmani');
  if (verses.length !== 6236) throw new Error('Unexpected verse count ' + verses.length);
  await writeFile(join(OUT, 'quran-ar.json'), JSON.stringify(verses.map((v) => v.text_uthmani)));

  const [en, bn] = await Promise.all([get('/chapters?language=en'), get('/chapters?language=bn')]);
  const chapters = en.chapters.map((c, i) => ({
    id: c.id,
    ar: c.name_arabic,
    name: c.name_simple,
    en: c.translated_name.name,
    bn: bn.chapters[i].translated_name.name,
    count: c.verses_count,
    place: c.revelation_place,
    order: c.revelation_order,
  }));
  await writeFile(join(OUT, 'chapters.json'), JSON.stringify(chapters));

  for (const [lang, t] of Object.entries(TRANSLATIONS)) {
    const data = await get(`/quran/translations/${t.id}`);
    if (data.translations.length !== 6236) throw new Error(`Translation ${lang} has ${data.translations.length} verses`);
    await writeFile(join(OUT, `tr-${lang}.json`), JSON.stringify(data.translations.map((x) => cleanTranslation(x.text))));
    console.log(`  ✓ ${lang}: ${t.name}`);
  }

  await writeFile(
    join(OUT, 'meta.json'),
    JSON.stringify({ source: 'Quran.com API v4', fetchedAt: new Date().toISOString(), translations: TRANSLATIONS, morphology: MORPHOLOGY_URL }, null, 2),
  );
}

/** Parse the morphology file into word → { root, lemma } ("s:a:w" keys). */
export function parseMorphology(text) {
  const words = new Map();
  for (const line of text.split('\n')) {
    if (!line || line.startsWith('#')) continue;
    const [loc, , , feats = ''] = line.split('\t');
    const [s, a, w] = loc.split(':');
    const key = `${s}:${a}:${w}`;
    const f = feats.split('|');
    const root = f.find((x) => x.startsWith('ROOT:'))?.slice(5);
    const lemma = f.find((x) => x.startsWith('LEM:'))?.slice(4);
    const affix = f.includes('PREF') || f.includes('SUFF');
    const cur = words.get(key) ?? {};
    if (root && !cur.root) { cur.root = root; if (lemma) cur.lemma = lemma; }
    else if (lemma && !affix && !cur.lemma) cur.lemma = lemma;
    words.set(key, cur);
  }
  return words;
}

// Quran.com word text sometimes carries a trailing pause mark ("رَبِّهِمْ ۖ").
const stripMarks = (t) => t.replace(/\s+[\u06D6-\u06ED\u0600-\u0605]+$/u, '').trim();

async function fetchWords() {
  console.log('Downloading word-by-word data and roots …');
  const res = await fetch(MORPHOLOGY_URL);
  if (!res.ok) throw new Error(`Morphology download failed: HTTP ${res.status}`);
  const morph = parseMorphology(await res.text());
  await mkdir(join(OUT, 'words'), { recursive: true });

  const roots = {};
  let mismatched = 0;
  const surahs = Array.from({ length: 114 }, (_, i) => i + 1);
  // a few chapters at a time, to be gentle with the API
  for (let i = 0; i < surahs.length; i += 6) {
    await Promise.all(surahs.slice(i, i + 6).map(async (s) => {
      const data = await get(`/verses/by_chapter/${s}?words=true&per_page=300&fields=&word_fields=text_uthmani&word_translation_language=en`);
      const ayahs = data.verses.map((v) => {
        const words = v.words.filter((w) => w.char_type_name === 'word');
        const a = v.verse_number;
        return words.map((w) => {
          const m = morph.get(`${s}:${a}:${w.position}`);
          if (!m) mismatched++;
          if (m?.root) (roots[m.root] ??= []).push(`${s}:${a}:${w.position}`);
          // [arabic, english meaning, root, lemma]
          return [stripMarks(w.text_uthmani), w.translation?.text ?? '', m?.root ?? '', m?.lemma ?? ''];
        });
      });
      await writeFile(join(OUT, 'words', `${s}.json`), JSON.stringify(ayahs));
    }));
    process.stdout.write(`  words ${Math.min(i + 6, 114)}/114\r`);
  }
  // root → "s:a:w s:a:w …", sorted in mushaf order
  const out = {};
  for (const [r, occ] of Object.entries(roots)) out[r] = occ.join(' ');
  await writeFile(join(OUT, 'roots.json'), JSON.stringify(out));
  console.log(`\n  ✓ words and ${Object.keys(out).length} roots${mismatched ? ` (${mismatched} words without morphology)` : ''}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error('Could not download Quran data:', e.message);
    process.exit(1);
  });
}
