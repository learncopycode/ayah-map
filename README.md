# Ayah Map

A visual, interactive map of Quran ayahs that **you build yourself**, by topic.
Start with a topic, find ayahs, add them to a 3D space, and connect them with
arrows into your own web of meaning. It is made for phones first (tap, drag,
pinch), and also works on desktop. Nothing is generated for you unless you ask.

## Features

- **Quran data, offline.** The Uthmani Arabic text and translations come from
  Quran.com (API v4). They are downloaded once at build time and bundled, so
  the installed app works without a connection.
  - English: Saheeh International
  - Bengali: Taisirul Quran
- **Search**
  - English or Bengali words: all words must match, case-insensitive, matches highlighted.
  - Arabic text, ignoring diacritics and alef forms (ٱ أ إ آ → ا).
  - References: `2:255`, ranges `2:255-257`, whole surahs (`2`, `Baqarah`, `البقرة`).
  - Each result has three buttons:
    - **Add to map**
    - **Add & link from selected**
    - **Open**: view without adding
  - Results show when an ayah is already on the map.
- **The map**
  - Topic nodes (gold) and ayah nodes (one per ayah per map).
  - Directed arrows between any two nodes. A→B and B→A curve apart, so both stay visible.
  - Each arrow can have an optional label that you can edit or delete.
  - **Connect** mode: select a node, tap Connect, then tap another node.
  - Remove nodes and arrows with a confirm step, plus Undo/Redo.
- **3D view** (three.js)
  - Drag to rotate; pinch or scroll to zoom; two fingers or right-drag to pan.
  - Buttons for zoom, reset and auto-rotate, and a flat **2D** toggle.
  - Drag a node to place it anywhere; it gets **pinned** (pin icon). Unpin it from its panel.
  - Depth cues: farther nodes are smaller and dimmer, and labels stay readable.
- **Keeping it untangled**
  - Force-directed layout (d3-force-3d): linked nodes attract, all nodes repel, topics anchor their clusters.
  - **Arrange** re-runs the layout; pinned nodes stay put. **Unpin all & arrange** starts fresh.
  - **Focus** mode: 1 or 2 hops around the selected node; everything else fades.
  - **Filter**: show only what a topic reaches.
  - Ayahs are coloured by the topic they're reachable from, with a legend.
  - Arrow labels show only for the selected node or arrow, unless **Labels** is on.
  - **Collapse** a branch into its node (shows `+N`). **Path to…** highlights the shortest path between two nodes.
- **Maps inside maps**
  - Any node can have its own inner map: tap *Open inside* or double-tap the node.
  - An inner map starts with that node pinned at the centre.
  - An ayah's inner map belongs to the ayah, so `2:255` opens the same inner map everywhere.
  - Nodes with an inner map show a badge with its node count.
  - A breadcrumb (Home › Knowledge › 2:255) takes you back out. Nesting can go any number of levels deep.
- **Notes**
  - Every ayah and topic has autosaving notes with bold, italic and lists.
  - Notes belong to the ayah or topic, so they show on every map and stay after you remove the node.
  - **My Notes** lists them newest first and is searchable; tapping one jumps to it.
  - The details panel also has:
    - connections ("leads to →" / "← comes from", with editable labels)
    - the previous and next ayahs, with quick Add buttons
    - topic rename
- **Saving**
  - Everything is saved on the device in IndexedDB.
  - **Export / Import** a JSON backup. Import can *merge* (newest wins) or *replace all*.
- **Installable PWA**: light/dark panels, 44px touch targets, keyboard shortcuts on desktop, and reduced-motion support.

## Research features

- **Two map styles** (Settings → Map style):
  - **Building** (default): every map is a flat 2D *floor*. Home is the ground floor, and a node's inner map is the floor above it. The **Building** button shows every floor stacked in 3D, with **gold threads** joining the same ayah or topic across floors. Tap a floor or a node to step into it.
  - **Free 3D**: every floor is a 3D space you can rotate, with a flat 2D toggle.
- **Word study:** tap any word of an ayah to see its English meaning, lemma and **root**. From a root you can open every ayah that uses it, with the root's words highlighted and broken down by form (e.g. ع ل م: 854 words in 728 ayahs).
- **Root search:**
  - Type root letters with spaces (`ع ل م`) or `root:علم`.
  - A single Arabic word also offers its root as a suggestion.
- **Tafsir** in the ayah panel:
  - English: Ibn Kathir (abridged), Ma'arif al-Qur'an, Tazkirul Quran.
  - Bengali: Ahsanul Bayaan, Abu Bakr Zakaria, Fathul Majid, Ibn Kathir.
  - Loaded from Quran.com the first time you open it, then kept on the device.
  - **Quote into notes** adds your selection with its source.
- **Arrow types:** explains, leads to, example of, contrasts, condition for, result of, same root, same story, supports, challenges and cites. Each has its own colour and line style, and you can edit the list in Settings. A free-text label can still be added next to the type.
- **Views:**
  - Filter by topics, arrow types, Meccan/Medinan, a range of revelation order, or "only nodes with notes".
  - Save any combination as a named view.
  - Ordered layouts (surah order or revelation order) line ayahs up left to right without changing your own arrangement.
- **Links:**
  - Write `[[2:255]]` or `[[Topic name]]` in any note to create a link.
  - Each ayah and topic shows **Appears in**: every floor that has it, and every note that links to it.
- **Reading view:** turns a branch (from any node) or a highlighted path into an ordered study of ayah, your note, then the next ayah. Copy it as Markdown, download a `.md` file, or print/save it as a PDF.
- **Question and Source nodes:**
  - A question gathers evidence **for** and **against** (arrows typed "supports" and "challenges").
  - A source holds a citation and an optional link.
- **Coverage:** a grid of the 114 surahs (in mushaf or revelation order), shaded by how much of each is on your maps, plus counts and Meccan/Medinan totals.

- **Seerah** (the boat button, top right): the Prophet’s ﷺ life as a sea chart of 11 islands (eras), from before the revelation to the Farewell Hajj.
  - The chart is chronological. Each island shows dots for the events you have filled in, and how many of your ayahs fall in that era.
  - Open an island to see its events in order. Each has a short summary, its occasion of revelation (shan-e-nuzul), and links to the ayahs, Ibn Kathir's tafsir and the hadith on sunnah.com.
  - **Your ayahs from this era:** every ayah on any of your maps, or with a note, that belongs to the era is listed here. They are placed by revelation order, never by where you dragged them.
  - **Write a note** on any event. Event notes appear in My Notes, and tapping one returns to its island.
  - **Add to my map** puts the event on the current floor as a topic, with its ayahs linked to it ("revealed about"). That topic's panel has **Open in Seerah** to go back.
  - Eras use the traditional order of revelation (the same as the coverage grid), so placement is an estimate. Individual ayahs inside a surah may have come down at another time.


## Run it

Requires Node 18+.

```bash
npm install
npm run dev          # http://localhost:5173
```

The first `dev` or `build` downloads the data into `public/data/` (about 9 MB). It only does this once. Run `npm run fetch-quran` to download it again.

- Arabic text, translations, chapter info and word-by-word meanings come from `api.quran.com`.
- Roots and lemmas come from the Quranic Arabic Corpus morphology.

To use different translations, change the resource ids in
`scripts/fetch-quran.mjs` (`TRANSLATIONS`). The list of available ids is at
`https://api.quran.com/api/v4/resources/translations`.

## Test

```bash
npm test             # unit tests: search, Arabic normalisation, graph logic, import/export
npm run build
npm run e2e          # browser test (Playwright + Chromium): 111 checks on a touch phone and a desktop (needs network for the tafsir check)
```

The end-to-end test drives the real app with touch events (tap, double-tap,
one-finger rotate, node drag, two-finger pinch and pan) and with a mouse
(wheel zoom, right-drag pan). It covers search, adding nodes, arrows and
labels, pinning, undo/redo, nesting, notes, focus/filter, the 2D view,
export/import and persistence across reloads. It needs Playwright: either
`npm i -D playwright && npx playwright install chromium`, or an existing
global install (set `PLAYWRIGHT_PATH` to the global `node_modules`).

## Build

```bash
npm run build        # → dist/  (static files + service worker)
npm run preview      # serve dist/ locally
```

## Deploy for free

The app is static files, so any static host works. When it's served from a
sub-path, set `BASE`, for example `BASE=/my-repo/ npm run build`.

**GitHub Pages**

The repository includes `.github/workflows/deploy.yml`.

1. In the repository, go to *Settings → Pages → Source* and choose *GitHub Actions*.
2. Push to `main` (or go to *Actions → Deploy Ayah Map to GitHub Pages → Run workflow*).

The site appears at `https://<user>.github.io/<repo>/`.

**Netlify**

Import the repository. The build
command and publish folder come from `netlify.toml`. Or drag the `dist/`
folder onto app.netlify.com/drop.

**Vercel**

Import the repository. The settings
come from `vercel.json`.

Then, on your phone:

- **iPhone:** open the site in Safari, then *Share → Add to Home Screen*.
- **Android:** open it in Chrome, then *Install app*.

## Data model (ready for sync)

```ts
Topic   { id, name, kind?: 'topic'|'question'|'source', reference?, url?, seerah?: eventId, createdAt, updatedAt, deleted? }
MapDoc  { id, owner, nodes[], edges[], updatedAt, deleted? }      // a floor
          // id: "root" | "inner:ayah:2:255" | "inner:topic:<id>" | "inner:question:<id>" …
MapNode { id, kind: 'ayah'|'topic'|'question'|'source', ref, x, y, z, pinned, collapsed? }
          // ref: "2:255" or a Topic id
Edge    { id, from, to, type?, label? }                           // type: a RelationType id
Note    { key: "ayah:2:255" | "topic:<id>" | "seerah:<eventId>" | …, html, text, updatedAt, deleted? }
Settings: mapStyle, relationTypes[], views[] (saved filters), filter, tafsir choice, …
```

- Every record has a stable id, an `updatedAt` time and a `deleted` tombstone.
  A sync layer can merge records by id, newest wins (`mergeRecords` in
  `src/io.ts`, already used by *Import → Merge*).
- Inner-map ids are derived from what owns them, so the same ayah gets the
  same inner map on every device.

## Project layout

```
scripts/fetch-quran.mjs   downloads + cleans Quran.com data into public/data/
src/quran/                data access, Arabic normalisation, search
src/graph/Scene.ts        three.js scene for a floor, force layout, touch/mouse input
src/graph/BuildingScene.ts three.js Building view (stacked floors, threads)
src/quran/words.ts        word-by-word data and roots
src/quran/tafsir.ts       tafsir list, fetch + device cache
src/links.ts              [[links]], backlinks, "appears in"
src/graph/analysis.ts     reachability, topic colours, focus, collapse, paths
src/graph/model.ts        app state → what the scene draws
src/seerah/               Seerah eras, events and sources; chronological placement helpers
src/components/SeerahView.tsx  the Seerah sea chart and island pages
src/store.ts              state, undo/redo, nesting, notes (zustand)
src/db/storage.ts         IndexedDB persistence
src/components/           UI: bars, panels, search, notes, settings
tests/e2e.mjs             browser test
```

## Attribution

- **Quran text and translations:** Arabic Uthmani text and translations from
  [Quran.com](https://quran.com) (Quran Foundation), via the
  [Quran.com API v4](https://api-docs.quran.com).
  - English: *Saheeh International*.
  - Bengali: *Taisirul Quran* (Tawheed Publication).
  - The translations are the work and copyright of their translators and
    publishers. They are used here for personal study. Check the publishers'
    terms before redistributing them.
- **Roots and lemmas:** [Quranic Arabic Corpus](https://corpus.quran.com) morphology v0.4 (Kais Dukes, University of Leeds), Arabic-script edition with corrections from [mustafa0x/quran-morphology](https://github.com/mustafa0x/quran-morphology). Licensed under the GNU GPL.
- **Tafsir and word-by-word meanings:** Quran.com. Tafsir is fetched on demand and cached on the device.
- **Fonts:** Amiri (Khaled Hosny) and Noto Sans Bengali, both SIL Open Font License 1.1.
- **Libraries:** React, three.js, d3-force-3d, zustand, idb, Vite and vite-plugin-pwa.

## Licence

Ayah Map's code is released under the **GNU General Public License v3 or later** (see `LICENSE`). This is because it bundles data from the Quranic Arabic Corpus, which is GPL-licensed. The Quran translations and tafsir remain the property of their publishers, as noted above.
