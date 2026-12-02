// Downloads the Quran text and translations from the Quran.com API (v4)
// once, and writes compact JSON files to public/data/ so they are bundled
// with the app and work offline.
//
//   node scripts/fetch-quran.mjs             # (re)download everything
//   node scripts/fetch-quran.mjs --if-missing  # only when files are missing
import { mkdir, writeFile, access } from 'node:fs/promises';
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

const FILES = ['quran-ar.json', 'chapters.json', 'meta.json', ...Object.keys(TRANSLATIONS).map((l) => `tr-${l}.json`)];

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

async function main() {
  const ifMissing = process.argv.includes('--if-missing');
  if (ifMissing) {
    const all = await Promise.all(FILES.map((f) => exists(join(OUT, f))));
    if (all.every(Boolean)) return;
  }
  await mkdir(OUT, { recursive: true });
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
    JSON.stringify({ source: 'Quran.com API v4', fetchedAt: new Date().toISOString(), translations: TRANSLATIONS }, null, 2),
  );
  console.log('Done →', OUT);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error('Could not download Quran data:', e.message);
    process.exit(1);
  });
}
