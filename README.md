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

## Run it

Requires Node 18+.

```bash
npm install
npm run dev          # http://localhost:5173
```

The first `dev` or `build` downloads the Quran data from `api.quran.com` into
`public/data/` (about 4.5 MB). It only does this once. Run
`npm run fetch-quran` to download it again.

To use different translations, change the resource ids in
`scripts/fetch-quran.mjs` (`TRANSLATIONS`). The list of available ids is at
`https://api.quran.com/api/v4/resources/translations`.

## Test

```bash
npm test             # unit tests: search, Arabic normalisation, graph logic, import/export
npm run build
npm run e2e          # browser test (Playwright + Chromium): 73 checks on a touch phone and a desktop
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
Topic   { id, name, createdAt, updatedAt, deleted? }
MapDoc  { id, owner, nodes[], edges[], updatedAt, deleted? }
          // id: "root" | "inner:ayah:2:255" | "inner:topic:<topicId>"
MapNode { id, kind: 'topic'|'ayah', ref, x, y, z, pinned, collapsed? }
          // ref: "2:255" or a topic id
Edge    { id, from, to, label? }
Note    { key: "ayah:2:255" | "topic:<id>", html, text, updatedAt, deleted? }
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
src/graph/Scene.ts        three.js scene, force layout, touch/mouse input
src/graph/analysis.ts     reachability, topic colours, focus, collapse, paths
src/graph/model.ts        app state → what the scene draws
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
- **Fonts:** Amiri (Khaled Hosny) and Noto Sans Bengali, both SIL Open Font License 1.1.
- **Libraries:** React, three.js, d3-force-3d, zustand, idb, Vite and vite-plugin-pwa.
