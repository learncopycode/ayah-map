// End-to-end test of Ayah Map in a real browser (Playwright + Chromium).
//
//   npm run build && npm run e2e
//
// It starts `vite preview`, emulates a phone with touch (tap, drag, pinch via
// CDP touch events) and a desktop with a mouse, and checks: search, adding
// nodes, arrows, labels, 3D rotation/zoom/pan, node dragging + pinning,
// remove/undo/redo, nesting, notes, focus/filter, 2D view, export/import and
// persistence across reloads.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
let playwright;
try { playwright = require('playwright'); } catch { playwright = require(join(process.env.PLAYWRIGHT_PATH ?? '/usr/local/lib/node_modules', 'playwright')); }
const { chromium, devices } = playwright;

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 4179;
const URL = `http://localhost:${PORT}/`;
const SHOTS = process.env.SHOTS_DIR;

let failures = 0, passes = 0;
function check(cond, msg) {
  if (cond) { passes++; console.log('  ✓ ' + msg); }
  else { failures++; console.log('  ✗ ' + msg); }
}

// ---------------------------------------------------------------- helpers
const state = (p) => p.evaluate(() => {
  const s = window.__store.getState();
  const m = s.maps[s.path[s.path.length - 1]];
  return { path: s.path, nodes: m.nodes, edges: m.edges, selection: s.selection, panel: s.panel, settings: s.settings, notes: s.notes, mapsCount: Object.keys(s.maps).length };
});
const screen = (p) => p.evaluate(() => window.__scene.debugScreenPositions());
const cam = (p) => p.evaluate(() => window.__scene.debugCamera());
const settle = async (p) => {
  await p.waitForFunction(() => window.__scene && window.__scene.debugCamera().alpha === 0, null, { timeout: 15000 });
  await p.waitForTimeout(400); // camera animation
};
async function nodeAt(p, label) {
  const all = await screen(p);
  const n = all.find((x) => x.label === label && x.visible);
  if (!n) throw new Error('node not on screen: ' + label);
  return n;
}
/** Make sure a node is comfortably on screen (centre the camera on it). */
async function focus(p, label) {
  await p.evaluate((l) => {
    const s = window.__store.getState();
    const n = s.currentMap().nodes.find((x) => (x.kind === 'ayah' ? x.ref : s.topics[x.ref]?.name) === l);
    window.__scene.focusNode(n.id);
  }, label);
  await p.waitForTimeout(900);
}

const cdps = new WeakMap();
async function touch(p, type, points) {
  let cdp = cdps.get(p);
  if (!cdp) { cdp = await p.context().newCDPSession(p); cdps.set(p, cdp); }
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], i) => ({ x, y, id: i })) });
}
async function tapAt(p, x, y) {
  await touch(p, 'touchStart', [[x, y]]);
  await touch(p, 'touchEnd', []);
}
async function tapNode(p, label) {
  const n = await nodeAt(p, label);
  await tapAt(p, n.x, n.y);
  await p.waitForTimeout(400); // single taps wait out the double-tap window
}
async function doubleTapNode(p, label) {
  const n = await nodeAt(p, label);
  await tapAt(p, n.x, n.y);
  await p.waitForTimeout(80);
  await tapAt(p, n.x, n.y);
  await p.waitForTimeout(300);
}
async function dragTouch(p, from, to, steps = 12) {
  await touch(p, 'touchStart', [from]);
  for (let i = 1; i <= steps; i++) {
    await touch(p, 'touchMove', [[from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps]]);
    await p.waitForTimeout(16);
  }
  await touch(p, 'touchEnd', []);
}
async function pinch(p, cx, cy, d0, d1) {
  const steps = 10;
  await touch(p, 'touchStart', [[cx - d0, cy], [cx + d0, cy]]);
  for (let i = 1; i <= steps; i++) {
    const d = d0 + ((d1 - d0) * i) / steps;
    await touch(p, 'touchMove', [[cx - d, cy], [cx + d, cy]]);
    await p.waitForTimeout(16);
  }
  await touch(p, 'touchEnd', []);
}
async function emptySpot(p) {
  const all = await screen(p);
  const vp = p.viewportSize();
  for (let y = 0.35; y < 0.75; y += 0.05) {
    for (let x = 0.15; x < 0.85; x += 0.05) {
      const X = vp.width * x, Y = vp.height * y;
      if (all.every((n) => Math.hypot(n.x - X, n.y - Y) > 60)) return [X, Y];
    }
  }
  return [vp.width * 0.2, vp.height * 0.6];
}
async function search(p, q) {
  if (!(await p.locator('[data-testid=search-panel]').count())) {
    if (await p.locator('[data-testid=btn-find-link]').count()) await p.tap('[data-testid=btn-find-link]');
    else {
      if (await p.locator('.sheet').count()) await p.tap('[data-testid=sheet-close]');
      await p.tap('[data-testid=open-search]');
    }
  }
  await p.fill('[data-testid=search-input]', q);
  await p.waitForTimeout(250);
}
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: join(SHOTS, name + '.png') }); };

// ------------------------------------------------------------------ phone
async function phoneTests() {
  console.log('\nPhone (touch)');
  const ctx = await browser.newContext({ ...devices['Pixel 7'], acceptDownloads: true });
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await p.goto(URL);
  await p.waitForSelector('[data-testid=start-sample]');
  await p.evaluate(() => 0);
  check(await p.isVisible('text=Start empty'), 'first launch offers sample or empty start');

  // --- sample
  await p.tap('[data-testid=start-sample]');
  await settle(p);
  check((await state(p)).settings.mapStyle === 'building', 'new maps start in Building style');
  // The 3D checks below use the Free 3D style; switch via Settings.
  await p.tap('[data-testid=open-menu]');
  await p.tap('text=Free 3D');
  await p.tap('[data-testid=sheet-close]');
  check(await p.isVisible('[data-testid=view-toggle]'), 'Settings switches to Free 3D style');
  await p.tap('[data-testid=view-toggle]');
  await settle(p);
  check((await cam(p)).flatten === 1, 'free 3D view');
  let s = await state(p);
  const refs = s.nodes.filter((n) => n.kind === 'ayah').map((n) => n.ref).sort();
  check(refs.join() === ['96:1', '96:4', '96:5', '20:114', '2:31', '2:32', '39:9', '58:11', '35:28'].sort().join(), 'sample has the 9 Knowledge ayahs');
  check(s.nodes.some((n) => n.kind === 'topic') && s.edges.filter((e) => e.label).length >= 4, 'sample has a topic and labelled arrows');
  await shot(p, 'phone-1-sample');

  // --- tap a node opens details
  await focus(p, '96:1');
  await tapNode(p, '96:1');
  check(await p.isVisible('[data-testid=ayah-details]'), 'tapping an ayah opens its details');
  check(await p.locator('.details .arabic').first().getAttribute('dir') === 'rtl', 'Arabic shown right-to-left');
  check((await p.textContent('.details .translation')).includes('Recite'), 'translation shown (Saheeh International)');
  await shot(p, 'phone-2-details');
  await p.tap('[data-testid=sheet-close]');

  // --- search: words
  await search(p, 'KNOWLEDGE fear');
  let count = await p.textContent('[data-testid=result-count]');
  check(/\d+ ayah/.test(count), 'word search returns results: ' + count);
  check(await p.locator('[data-testid=result-35\\:28] [data-testid=on-map]').count() === 1, 'result 35:28 shows it is already on the map');
  check(await p.locator('[data-testid=result-35\\:28] mark').count() >= 2, 'matched words are highlighted');
  await shot(p, 'phone-3-search');

  // --- search: reference, range, surah, Arabic
  await search(p, '2:255-257');
  check((await p.locator('.result').count()) === 3, 'range 2:255-257 gives 3 results');
  await search(p, 'Baqarah');
  check((await p.textContent('[data-testid=result-count]')).includes('286'), 'surah name search gives the whole surah');
  await search(p, 'اقرا باسم ربك');
  check(await p.locator('[data-testid=result-96\\:1]').count() === 1, 'Arabic search ignoring diacritics/alef finds 96:1');

  // --- add to map
  await search(p, '2:255');
  await p.tap('[data-testid=result-2\\:255] [data-testid=add-to-map]');
  s = await state(p);
  check(s.nodes.some((n) => n.ref === '2:255'), 'Add to map adds 2:255');
  check(await p.locator('[data-testid=result-2\\:255] [data-testid=on-map]').count() === 1, 'result now marked on map');

  // --- open without adding
  await search(p, '3:7');
  await p.tap('[data-testid=result-3\\:7] [data-testid=open-ayah]');
  check(await p.isVisible('[data-testid=ayah-details]'), 'Open shows the ayah without adding it');
  s = await state(p);
  check(!s.nodes.some((n) => n.ref === '3:7'), '3:7 is not added by Open');
  await p.tap('.back-link');
  check(await p.isVisible('[data-testid=search-panel]'), 'Back returns to search');
  await p.tap('[data-testid=sheet-close]');

  // --- add & link from selected (Knowledge topic)
  await settle(p);
  await focus(p, 'Knowledge');
  await tapNode(p, 'Knowledge');
  check(await p.isVisible('[data-testid=topic-details]'), 'tapping a topic opens topic details');
  await search(p, '2:269');
  await p.tap('[data-testid=result-2\\:269] [data-testid=add-link]');
  s = await state(p);
  const topicId = s.nodes.find((n) => n.kind === 'topic').id;
  const n269 = s.nodes.find((n) => n.ref === '2:269');
  check(n269 && s.edges.some((e) => e.from === topicId && e.to === n269.id), 'Add & link draws an arrow from the selected node');
  await p.tap('[data-testid=sheet-close]');
  await settle(p);

  // --- connect mode: 96:5 → 20:114, then reverse 20:114 → 96:5
  await focus(p, '96:5');
  await tapNode(p, '96:5');
  await p.tap('[data-testid=btn-connect]');
  check(await p.isVisible('[data-testid=mode-banner]'), 'connect mode banner shown');
  await settle(p);
  await focus(p, '20:114');
  await tapNode(p, '20:114');
  s = await state(p);
  const id = (r) => s.nodes.find((n) => n.ref === r).id;
  check(s.edges.some((e) => e.from === id('96:5') && e.to === id('20:114')), 'Connect creates arrow 96:5 → 20:114');
  await p.tap('[data-testid=btn-connect]');
  await focus(p, '96:5');
  await tapNode(p, '96:5');
  s = await state(p);
  check(s.edges.some((e) => e.from === id('20:114') && e.to === id('96:5')), 'reverse arrow 20:114 → 96:5 also created');
  await p.tap('[data-testid=sheet-close]');
  await settle(p);
  const edges = await p.evaluate(() => window.__scene.debugEdges());
  const ab = s.edges.find((e) => e.from === id('96:5') && e.to === id('20:114'));
  const ba = s.edges.find((e) => e.from === id('20:114') && e.to === id('96:5'));
  const ma = edges.find((e) => e.id === ab.id), mb = edges.find((e) => e.id === ba.id);
  check(ma && mb && Math.hypot(ma.mid[0] - mb.mid[0], ma.mid[1] - mb.mid[1]) > 8, 'A→B and B→A are drawn as separate curves');
  await shot(p, 'phone-4-two-way');

  // --- arrow label: tap the arrow, label it
  await tapAt(p, ma.mid[0], ma.mid[1]);
  await p.waitForTimeout(200);
  check(await p.isVisible('[data-testid=edge-details]'), 'tapping an arrow opens the arrow editor');
  await p.fill('[data-testid=edge-label]', 'answered by');
  await p.press('[data-testid=edge-label]', 'Enter');
  s = await state(p);
  check(s.edges.find((e) => e.id === ab.id).label === 'answered by', 'arrow label saved');
  await p.tap('text=clear label');
  s = await state(p);
  check(!s.edges.find((e) => e.id === ab.id).label, 'arrow label can be deleted');
  await p.tap('[data-testid=sheet-close]');

  // --- rotate (one-finger drag on empty space)
  await settle(p);
  const c0 = await cam(p);
  const [ex, ey] = await emptySpot(p);
  await dragTouch(p, [ex, ey], [ex + 120, ey + 40]);
  await p.waitForTimeout(100);
  const c1 = await cam(p);
  check(Math.abs(c1.yaw - c0.yaw) > 0.3, `drag rotates the 3D view (yaw ${c0.yaw.toFixed(2)} → ${c1.yaw.toFixed(2)})`);
  check(Math.abs(c1.pitch - c0.pitch) > 0.05, 'drag also tilts the view');
  await p.waitForTimeout(800);

  // --- pinch zoom + two-finger pan
  const c2 = await cam(p);
  const vp = p.viewportSize();
  await pinch(p, vp.width / 2, vp.height / 2, 60, 140);
  const c3 = await cam(p);
  check(c3.dist < c2.dist * 0.6, `pinch out zooms in (${c2.dist.toFixed(0)} → ${c3.dist.toFixed(0)})`);
  await touch(p, 'touchStart', [[150, 400], [250, 400]]);
  for (let i = 1; i <= 8; i++) { await touch(p, 'touchMove', [[150 + i * 10, 400 + i * 8], [250 + i * 10, 400 + i * 8]]); await p.waitForTimeout(16); }
  await touch(p, 'touchEnd', []);
  const c4 = await cam(p);
  check(Math.hypot(c4.tx - c3.tx, c4.ty - c3.ty, c4.tz - c3.tz) > 5, 'two-finger drag pans');

  // --- buttons: zoom, reset, auto-rotate
  await p.tap('[data-testid=reset-view]');
  await p.waitForTimeout(900);
  const c5 = await cam(p);
  await p.tap('[data-testid=zoom-in]');
  await p.waitForTimeout(900);
  check((await cam(p)).dist < c5.dist, 'zoom-in button zooms');
  await p.tap('[data-testid=auto-rotate]');
  const y0 = (await cam(p)).yaw;
  await p.waitForTimeout(600);
  check((await cam(p)).yaw > y0 + 0.05, 'auto-rotate turns the view');
  await p.tap('[data-testid=auto-rotate]');
  await p.tap('[data-testid=reset-view]');
  await p.waitForTimeout(900);

  // --- drag a node: it moves and gets pinned
  await focus(p, '2:255');
  const before = await nodeAt(p, '2:255');
  await dragTouch(p, [before.x, before.y], [before.x + 70, before.y - 90], 14);
  await settle(p);
  s = await state(p);
  const n255 = s.nodes.find((n) => n.ref === '2:255');
  check(n255.pinned, 'dragged node is pinned');
  check(Math.hypot(n255.x - before.pos.x, n255.y - before.pos.y, n255.z - before.pos.z) > 20, 'dragged node moved in 3D space');
  await shot(p, 'phone-5-pinned');
  await tapNode(p, '2:255');
  await p.tap('[data-testid=btn-pin]');
  s = await state(p);
  check(!s.nodes.find((n) => n.ref === '2:255').pinned, 'node can be unpinned');
  await p.tap('[data-testid=sheet-close]');
  await settle(p);

  // --- remove with confirm, undo, redo
  await focus(p, '2:32');
  await tapNode(p, '2:32');
  await p.tap('[data-testid=btn-remove]');
  check(await p.isVisible('[data-testid=confirm-ok]'), 'remove asks for confirmation');
  await p.tap('[data-testid=confirm-ok]');
  s = await state(p);
  check(!s.nodes.some((n) => n.ref === '2:32'), 'node removed after confirm');
  await p.tap('[data-testid=undo]');
  s = await state(p);
  check(s.nodes.some((n) => n.ref === '2:32'), 'undo restores the node');
  await p.tap('[data-testid=redo]');
  s = await state(p);
  check(!s.nodes.some((n) => n.ref === '2:32'), 'redo removes it again');
  await p.tap('[data-testid=undo]');
  await settle(p);

  // --- notes
  await focus(p, '2:255');
  await tapNode(p, '2:255');
  await p.tap('[data-testid=note-area]');
  await p.keyboard.type('Ayat al-Kursi: ');
  await p.keyboard.press('Control+b');
  await p.keyboard.type('His knowledge');
  await p.keyboard.press('Control+b');
  await p.keyboard.type(' encompasses all.');
  await p.waitForTimeout(900);
  s = await state(p);
  check(s.notes['ayah:2:255']?.html.includes('<b>His knowledge</b>'), 'note autosaves with bold formatting');
  await p.tap('[data-testid=sheet-close]');

  // --- topic rename + notes
  await settle(p);
  await focus(p, 'Knowledge');
  await tapNode(p, 'Knowledge');
  await p.fill('[data-testid=topic-name]', 'Knowledge (ʿIlm)');
  await p.press('[data-testid=topic-name]', 'Enter');
  await p.tap('[data-testid=note-area]');
  await p.keyboard.type('Seeking knowledge is worship.');
  await p.waitForTimeout(900);
  await p.tap('[data-testid=sheet-close]');
  check((await screen(p)).some((n) => n.label === 'Knowledge (ʿIlm)'), 'topic renamed on the map');

  // --- nesting: double-tap 2:255 to open its inner map
  await settle(p);
  await focus(p, '2:255');
  await doubleTapNode(p, '2:255');
  s = await state(p);
  check(s.path.length === 2 && s.path[1] === 'inner:ayah:2:255', 'double-tap opens the inner map of 2:255');
  check(s.nodes.length === 1 && s.nodes[0].pinned && s.nodes[0].x === 0, 'inner map starts with 2:255 pinned at the centre');
  check((await p.textContent('[data-testid=breadcrumb]')).includes('2:255'), 'breadcrumb shows Home › 2:255');
  await tapNode(p, '2:255');
  await search(p, '20:110');
  await p.tap('[data-testid=result-20\\:110] [data-testid=add-link]');
  await p.tap('[data-testid=sheet-close]');
  await settle(p);
  // third level
  await doubleTapNode(p, '20:110');
  s = await state(p);
  check(s.path.length === 3, 'nesting goes deeper (3 levels)');
  await shot(p, 'phone-6-nested');
  await p.tap('.crumb >> nth=0');
  s = await state(p);
  check(s.path.length === 1, 'breadcrumb Home goes back out');
  await settle(p);
  const badge = (await screen(p)).find((n) => n.label === '2:255');
  const badgeCount = await p.evaluate(() => { const s = window.__store.getState(); return s.maps['inner:ayah:2:255'].nodes.length - 1; });
  check(badgeCount === 1 && badge, 'node with an inner map has a badge count (1)');

  // same ayah elsewhere opens the same inner map: open Knowledge's inner map, add 2:255, go inside
  await focus(p, 'Knowledge (ʿIlm)');
  await tapNode(p, 'Knowledge (ʿIlm)');
  await p.tap('[data-testid=btn-open-inside]');
  await search(p, '2:255');
  await p.tap('[data-testid=result-2\\:255] [data-testid=add-to-map]');
  await p.tap('[data-testid=sheet-close]');
  await settle(p);
  await focus(p, '2:255');
  await doubleTapNode(p, '2:255');
  s = await state(p);
  check(s.path[s.path.length - 1] === 'inner:ayah:2:255' && s.nodes.some((n) => n.ref === '20:110'), '2:255 opens the same inner map wherever it appears');
  await tapNode(p, '2:255');
  check((await p.textContent('[data-testid=note-area]')).includes('His knowledge'), 'ayah notes show on every map');
  await p.tap('[data-testid=sheet-close]');
  await p.tap('.crumb >> nth=0');
  await settle(p);

  // --- focus mode & filter
  await focus(p, '96:4');
  await tapNode(p, '96:4');
  await p.tap('[data-testid=sheet-close]');
  await p.tap('[data-testid=focus]'); // 1 hop
  await p.waitForTimeout(200);
  let model = await p.evaluate(() => window.__scene.debugScreenPositions().length);
  const faded = await p.evaluate(() => {
    const s = window.__store.getState();
    return s.settings.focusHops;
  });
  check(faded === 1, 'focus mode on (1 hop)');
  await p.tap('[data-testid=focus]'); // 2
  await p.tap('[data-testid=focus]'); // off
  await p.tap('[data-testid=open-views]');
  await p.tap('.views-panel .chip >> text=Knowledge (ʿIlm)');
  await p.tap('[data-testid=sheet-close]');
  await p.waitForTimeout(300);
  const visibleCount = (await screen(p)).filter((n) => n.visible).length;
  check(visibleCount < model, `topic filter hides unreachable nodes (${visibleCount}/${model} visible)`);
  await p.tap('[data-testid=filter-banner] >> text=Show all');

  // --- 2D view
  await p.tap('[data-testid=view-toggle]');
  await p.waitForTimeout(1500);
  const c2d = await cam(p);
  check(c2d.flatten === 0 && Math.abs(c2d.pitch) < 0.01, 'flat 2D view');
  await shot(p, 'phone-7-2d');
  await p.tap('[data-testid=view-toggle]');
  await p.waitForTimeout(1200);
  check((await cam(p)).flatten === 1, 'back to 3D');

  // --- language
  await p.tap('[data-testid=open-menu]');
  await p.tap('text=বাংলা Bengali');
  await p.waitForTimeout(500);
  await search(p, 'জ্ঞান');
  check(/\d+ ayah/.test(await p.textContent('[data-testid=result-count]')), 'Bengali translation search works');
  await p.tap('[data-testid=open-menu]');
  check(await p.isVisible('[data-testid=about]') && (await p.textContent('[data-testid=about]')).includes('Quran.com'), 'About shows attribution');
  await p.tap('text=English');

  // --- My Notes screen
  await p.tap('[data-testid=open-notes]');
  const items = await p.locator('.note-item').allTextContents();
  check(items.length === 2 && items[0].includes('Knowledge'), 'My Notes lists notes newest first');
  await p.fill('.notes-screen .search-input', 'kursi');
  check((await p.locator('.note-item').count()) === 1, 'My Notes is searchable');
  await p.tap('.note-item');
  s = await state(p);
  check(s.selection?.type === 'node' && s.nodes.find((n) => n.id === s.selection.id)?.ref === '2:255', 'tapping a note jumps to its node');

  // --- persistence across reload
  await p.waitForTimeout(600);
  const snap = await state(p);
  await p.reload();
  await p.waitForFunction(() => window.__store?.getState().ready);
  await p.waitForTimeout(500);
  s = await state(p);
  check(s.nodes.length === snap.nodes.length && s.edges.length === snap.edges.length, 'maps survive a reload (IndexedDB)');
  const p255 = s.nodes.find((n) => n.ref === '2:255'), q255 = snap.nodes.find((n) => n.ref === '2:255');
  check(Math.abs(p255.x - q255.x) < 1 && Math.abs(p255.z - q255.z) < 1, 'node positions survive a reload' + ` (${JSON.stringify([q255.x, q255.z, p255.x, p255.z])})`);
  check(s.notes['ayah:2:255'] && s.notes[`topic:${s.nodes.find((n) => n.kind === 'topic').ref}`], 'notes survive a reload');

  // --- export / erase / import
  await p.tap('[data-testid=open-menu]');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.tap('[data-testid=export]')]);
  const file = await dl.path();
  const json = JSON.parse(readFileSync(file, 'utf8'));
  check(json.app === 'ayah-map' && json.maps.length >= 3 && json.notes.length === 2, `export contains maps (${json.maps.length}) and notes`);
  await p.tap('text=Erase all data');
  await p.tap('[data-testid=confirm-ok]');
  await p.waitForSelector('[data-testid=start-empty]');
  await p.tap('[data-testid=start-empty]');
  s = await state(p);
  check(s.nodes.length === 0, 'erase clears everything');
  await p.tap('[data-testid=open-menu]');
  await p.tap('text=Replace all');
  await p.setInputFiles('[data-testid=import-file]', file);
  await p.waitForSelector('[data-testid=confirm-ok]');
  await p.tap('[data-testid=confirm-ok]');
  await p.waitForTimeout(800);
  s = await state(p);
  check(s.nodes.length === snap.nodes.length && s.notes['ayah:2:255'], 'import restores maps and notes');
  check(s.mapsCount >= 3, 'import restores nested maps');

  check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
  await ctx.close();
}

// ---------------------------------------------------------------- desktop
async function desktopTests() {
  console.log('\nDesktop (mouse)');
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(URL);
  await p.click('[data-testid=start-sample]');
  await settle(p);
  await p.evaluate(() => window.__store.getState().setSettings({ mapStyle: 'free3d', view: '3d' }));
  await settle(p);
  const c0 = await cam(p);
  await p.mouse.move(640, 600);
  await p.mouse.wheel(0, 400);
  await p.waitForTimeout(100);
  check((await cam(p)).dist > c0.dist, 'scroll wheel zooms');
  const [ex, ey] = await emptySpot(p);
  const c1 = await cam(p);
  await p.mouse.move(ex, ey);
  await p.mouse.down({ button: 'right' });
  await p.mouse.move(ex + 80, ey + 40, { steps: 8 });
  await p.mouse.up({ button: 'right' });
  const c2 = await cam(p);
  check(Math.hypot(c2.tx - c1.tx, c2.ty - c1.ty, c2.tz - c1.tz) > 5 && Math.abs(c2.yaw - c1.yaw) < 0.01, 'right-drag pans');
  await p.mouse.move(ex, ey);
  await p.mouse.down();
  await p.mouse.move(ex + 100, ey, { steps: 8 });
  await p.mouse.up();
  check(Math.abs((await cam(p)).yaw - c2.yaw) > 0.2, 'left-drag rotates');
  await p.waitForTimeout(800);
  await focus(p, '39:9');
  const n = await nodeAt(p, '39:9');
  await p.mouse.click(n.x, n.y);
  await p.waitForTimeout(250);
  const box = await p.locator('.sheet').boundingBox();
  check(box && box.x > 700 && box.height > 500, 'details open as a sidebar on desktop');
  // Arrange & unpin all
  await p.click('[data-testid=sheet-close]');
  await p.click('[data-testid=arrange]');
  await p.click('[data-testid=arrange-unpin]');
  await p.click('[data-testid=confirm-ok]');
  await settle(p);
  const s = await state(p);
  check(s.nodes.every((x) => !x.pinned), 'Unpin all & arrange unpins every node');
  await p.click('[data-testid=labels]');
  check((await state(p)).settings.showAllLabels, 'Show all labels toggle');
  await shot(p, 'desktop-1');
  check(errors.length === 0, 'no page errors on desktop');
  await ctx.close();
}

// --------------------------------------------------------------- research
async function researchTests() {
  console.log('\nResearch features (phone, Building style)');
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  const p = await ctx.newPage();
  p.setDefaultTimeout(10000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await p.goto(URL);
  await p.tap('[data-testid=start-sample]');
  await settle(p);
  check((await cam(p)).flatten === 0, 'floors are flat 2D in Building style');
  const id = async (ref) => p.evaluate((r) => window.__store.getState().currentMap().nodes.find((n) => n.ref === r || window.__store.getState().topics[n.ref]?.name === r)?.id, ref);
  const st = (fn) => p.evaluate(fn);

  // --- word study + root page
  await focus(p, '96:4');
  await tapNode(p, '96:4');
  await p.waitForSelector('[data-testid=ayah-words] button');
  await p.tap('[data-testid=ayah-words] button >> nth=1');
  check((await p.textContent('[data-testid=word-card]')).includes('taught'), 'tapping a word shows its meaning');
  check((await p.textContent('[data-testid=word-card]')).includes('ع ل م'), 'and its root');
  await p.tap('[data-testid=open-root]');
  await p.waitForSelector('[data-testid=root-panel] .result');
  check((await p.textContent('[data-testid=root-panel]')).includes('854 words'), 'root page lists every occurrence (854 words)');
  check(await p.locator('[data-testid=root-panel] .result mark').count() > 0, 'root words are highlighted in each ayah');
  await p.waitForFunction(() => document.querySelectorAll('[data-testid=root-panel] .chips .chip').length > 3, null, { timeout: 15000 }).catch(() => {});
  check(await p.locator('[data-testid=root-panel] .chips .chip').count() > 3, 'root page shows the root’s forms');

  // --- root search
  await p.tap('[data-testid=sheet-close]');
  await search(p, 'ع ل م');
  await p.waitForSelector('[data-testid=result-count]');
  check((await p.textContent('[data-testid=result-count]')).includes('Root ع ل م'), 'search by root letters');
  await search(p, 'علم');
  await p.waitForSelector('[data-testid=root-suggest]');
  check(await p.isVisible('[data-testid=root-suggest]'), 'an Arabic word suggests searching its root');
  await p.tap('[data-testid=sheet-close]');

  // --- tafsir, quoted into notes
  await focus(p, '96:1');
  await tapNode(p, '96:1');
  await p.tap('[data-testid=tafsir-toggle]');
  try {
    await p.waitForSelector('[data-testid=tafsir-text]', { timeout: 15000 });
    check((await p.textContent('[data-testid=tafsir-text]')).length > 200, 'tafsir loads (Ibn Kathir)');
    await p.tap('[data-testid=quote-tafsir]');
    await p.waitForTimeout(300);
    check((await st(() => window.__store.getState().notes['ayah:96:1']?.html ?? '')).includes('<blockquote>'), 'tafsir quoted into notes');
    check((await p.innerHTML('[data-testid=note-area]')).includes('blockquote'), 'note editor shows the quote');
  } catch { check(false, 'tafsir loads (needs api.quran.com)'); }

  // --- [[links]] and Appears in
  await p.tap('[data-testid=note-area]');
  await p.keyboard.press('End');
  await p.keyboard.type(' Compare [[2:31]] and [[Knowledge]].');
  await p.waitForTimeout(900);
  check(await p.locator('.link-chip >> text=2:31').count() === 1 && await p.locator('.link-chip >> text=Knowledge').count() === 1, 'note shows link chips');
  await p.tap('.link-chip >> text=2:31');
  await p.waitForTimeout(500);
  const sel = await st(() => { const s = window.__store.getState(); return s.currentMap().nodes.find((n) => n.id === s.selection?.id)?.ref; });
  check(sel === '2:31', 'tapping a link jumps to the ayah');
  check((await p.textContent('[data-testid=appears-in]')).includes('Linked from notes'), '2:31 shows the note that links to it');

  // --- arrow types
  await p.tap('[data-testid=sheet-close]');
  const e = await st(() => { const m = window.__store.getState().currentMap(); const a = m.nodes.find((n) => n.ref === '2:31').id; return m.edges.find((x) => x.from === a).id; });
  await p.evaluate((eid) => window.__store.getState().select({ type: 'edge', id: eid }), e);
  await p.tap('[data-testid=edge-types] >> text=contrasts');
  check((await st(() => window.__store.getState().currentMap().edges)).find((x) => x.id === e).type === 'contrasts', 'arrow type set');
  await p.tap('[data-testid=sheet-close]');
  await p.waitForTimeout(200);
  check(await p.locator('.legend-type >> text=contrasts').count() === 1, 'legend lists arrow types in use' + ` [${await p.locator('.legend').innerText().catch(() => 'no legend')}]`);
  await p.evaluate((eid) => window.__store.getState().select({ type: 'edge', id: eid }), e);
  await p.tap('[data-testid=sheet-close]');

  // --- question with evidence, and a source
  await focus(p, '39:9');
  await tapNode(p, '39:9');
  await p.tap('[data-testid=sheet-close]');
  await p.tap('[data-testid=add-menu]');
  await p.tap('[data-testid=add-question]');
  await p.fill('[data-testid=prompt-input]', 'Does knowledge raise a person?');
  await p.tap('[data-testid=prompt-ok]');
  await p.waitForTimeout(500);
  const qid = await id('Does knowledge raise a person?');
  check(!!qid, 'question node added');
  const q = await st(() => { const s = window.__store.getState(); return s.currentMap().nodes.find((n) => n.kind === 'question'); });
  // evidence: 58:11 supports the question
  await p.evaluate(({ qid }) => { const s = window.__store.getState(); const a = s.currentMap().nodes.find((n) => n.ref === '58:11').id; s.addEdge(a, qid, undefined, 'supports'); s.select({ type: 'node', id: qid }); }, { qid });
  await p.waitForSelector('[data-testid=evidence]');
  check((await p.textContent('[data-testid=evidence]')).includes('For (1)'), 'question shows supporting evidence');
  check(q.kind === 'question', 'question kind stored');
  await p.tap('[data-testid=sheet-close]');
  await p.tap('[data-testid=add-menu]');
  await p.tap('[data-testid=add-source]');
  await p.fill('[data-testid=prompt-input]', 'Seeking knowledge hadith');
  await p.fill('[data-testid=source-reference]', 'Sunan Ibn Majah 224');
  await p.tap('[data-testid=prompt-ok]');
  await p.waitForTimeout(400);
  const src = await st(() => Object.values(window.__store.getState().topics).find((t) => t.kind === 'source'));
  check(src?.reference === 'Sunan Ibn Majah 224', 'source added with its reference');
  await p.tap('[data-testid=sheet-close]');

  // --- views: filter by type, save, ordered layout
  await settle(p);
  const before = await screen(p);
  await p.tap('[data-testid=open-views]');
  await p.tap('[data-testid=filter-types] >> text=contrasts');
  await p.waitForTimeout(300);
  const edgesShown = await p.evaluate(() => window.__scene.debugEdges().length);
  check(edgesShown === 1, `type filter shows only “contrasts” arrows (${edgesShown})`);
  await p.fill('[data-testid=view-name]', 'Contrasts');
  await p.tap('[data-testid=save-view]');
  check((await st(() => window.__store.getState().settings.views)).some((v) => v.name === 'Contrasts'), 'view saved');
  await p.tap('[data-testid=view-all]');
  await p.tap('[data-testid=layout-revelation]');
  await settle(p);
  const ordered = await screen(p);
  const x = (r) => ordered.find((n) => n.label === r).x;
  check(x('96:1') < x('20:114') && x('20:114') < x('2:31'), 'revelation layout orders ayahs (96 → 20 → 2)');
  await p.tap('[data-testid=layout-free]');
  await p.waitForTimeout(800);
  const saved = await st(() => window.__store.getState().currentMap().nodes.find((n) => n.ref === '96:1'));
  const b96 = before.find((n) => n.label === '96:1').pos;
  check(Math.abs(saved.x - b96.x) < 1 && Math.abs(saved.y - b96.y) < 1, 'your own arrangement is kept');
  await p.tap('[data-testid=sheet-close]');

  // --- reading view
  await focus(p, 'Knowledge');
  await tapNode(p, 'Knowledge');
  await p.tap('[data-testid=btn-read]');
  await p.waitForSelector('[data-testid=reading-panel]');
  const items = await p.locator('.reading-item').count();
  check(items >= 10, `reading view follows the arrows (${items} items)`);
  check((await p.textContent('[data-testid=reading-panel]')).includes('Compare'), 'reading view includes your notes');
  await p.tap('[data-testid=sheet-close]');

  // --- nesting + Building view
  await focus(p, '2:31');
  await doubleTapNode(p, '2:31');
  await p.evaluate(() => { const s = window.__store.getState(); s.addAyah('2:30'); s.addAyah('96:1'); });
  await p.tap('.crumb >> nth=0');
  await settle(p);
  await p.tap('[data-testid=building-toggle]');
  await p.waitForTimeout(1200);
  const floors = await p.evaluate(() => window.__building.debugFloors());
  check(floors.length === 2 && floors.some((f) => f.id === 'inner:ayah:2:31' && f.level === 1), `Building view stacks floors (${floors.length})`);
  check(await p.evaluate(() => window.__building.debugThreads()) === 2, 'threads join 2:31 and 96:1 across floors');
  await shot(p, 'research-building');
  const fl = floors.find((f) => f.id === 'inner:ayah:2:31');
  await tapAt(p, fl.x + 30, fl.y + 30);
  await p.waitForTimeout(500);
  check((await st(() => window.__store.getState().path)).join() === 'root,inner:ayah:2:31', 'tapping a floor steps into it');
  check((await st(() => window.__store.getState().building)) === false, 'and leaves the Building view');

  // --- coverage
  await p.tap('[data-testid=open-menu]');
  await p.tap('[data-testid=open-coverage]');
  await p.waitForSelector('[data-testid=coverage-panel]');
  const uniq = await st(() => new Set(Object.values(window.__store.getState().maps).flatMap((m) => m.nodes.filter((n) => n.kind === 'ayah').map((n) => n.ref))).size);
  check((await p.textContent('[data-testid=coverage-panel] .stat-row')).includes(`${uniq}ayahs on maps`) && uniq === 10, `coverage counts unique ayahs on maps (${uniq})`);
  await p.tap('.surah-grid .cell >> text=96');
  check((await p.textContent('[data-testid=coverage-surah]')).includes('96:1'), 'coverage lists the ayahs of a surah');
  await shot(p, 'research-coverage');

  // --- export keeps types, views and new kinds
  const exp = await st(() => window.__store.getState().exportData());
  check(exp.settings.views.length === 1 && exp.settings.relationTypes.length >= 11, 'export includes arrow types and views');
  check(exp.topics.some((t) => t.kind === 'question') && exp.topics.some((t) => t.kind === 'source'), 'export includes questions and sources');

  check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
  await ctx.close();
}

// ------------------------------------------------------------------ main
const server = spawn(process.execPath, [join(root, 'node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { cwd: root, stdio: 'pipe' });
await new Promise((res, rej) => {
  const t = setTimeout(() => rej(new Error('preview did not start')), 20000);
  server.stdout.on('data', (d) => { if (String(d).includes(String(PORT))) { clearTimeout(t); res(); } });
  server.stderr.on('data', (d) => process.stderr.write(d));
});

const browser = await chromium.launch();
try {
  await phoneTests();
  await researchTests();
  await desktopTests();
} catch (e) {
  failures++;
  console.error(e);
} finally {
  await browser.close();
  server.kill();
}
console.log(`\n${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);

