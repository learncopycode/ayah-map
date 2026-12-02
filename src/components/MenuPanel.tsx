import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { Icon } from './Icon';
import type { Lang, RelationType, Settings } from '../types';

interface BIPEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }
let deferredInstall: BIPEvent | null = null;
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstall = e as BIPEvent; });
}

export function MenuPanel() {
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const setLang = useStore((s) => s.setLang);
  const exportData = useStore((s) => s.exportData);
  const importData = useStore((s) => s.importData);
  const confirm = useStore((s) => s.confirm);
  const toast = useStore((s) => s.showToast);
  const startSample = useStore((s) => s.startSample);
  const resetAll = useStore((s) => s.resetAll);
  const closePanel = useStore((s) => s.closePanel);
  const file = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [showJson, setShowJson] = useState<string | null>(null);
  const [paste, setPaste] = useState('');
  const [canInstall, setCanInstall] = useState(!!deferredInstall);
  useEffect(() => {
    const on = () => setCanInstall(true);
    window.addEventListener('beforeinstallprompt', on);
    return () => window.removeEventListener('beforeinstallprompt', on);
  }, []);

  const doExport = () => {
    const data = exportData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ayah-map-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast('Backup downloaded');
  };

  const copyBackup = async () => {
    const text = JSON.stringify(exportData());
    try {
      await navigator.clipboard.writeText(text);
      toast('Backup copied. Paste it into a .json file to keep it.');
    } catch {
      setShowJson(text);
    }
  };

  const importText = async (text: string) => {
    if (mode === 'replace') {
      const ok = await confirm({ title: 'Replace everything?', message: 'All maps, topics and notes on this device will be replaced by the backup.', ok: 'Replace', danger: true });
      if (!ok) return;
    }
    try {
      await importData(text, mode);
      toast(mode === 'merge' ? 'Backup merged' : 'Backup restored');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Import failed');
    }
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    const text = await f.text();
    if (file.current) file.current.value = '';
    await importText(text);
  };

  const seg = <K extends keyof Settings>(key: K, options: [Settings[K], string][], onPick?: (v: Settings[K]) => void) => (
    <div className="segmented" role="radiogroup">
      {options.map(([v, l]) => (
        <button type="button" key={String(v)} role="radio" aria-checked={settings[key] === v} className={settings[key] === v ? 'on' : ''}
          onClick={() => (onPick ? onPick(v) : setSettings({ [key]: v } as Partial<Settings>))}>{l}</button>
      ))}
    </div>
  );

  return (
    <div className="menu" data-testid="menu-panel">
      <h2 className="panel-title">Settings</h2>

      <section className="section">
        <h3>Translation</h3>
        {seg('lang', [['en', 'English'], ['bn', 'বাংলা Bengali']], (v) => void setLang(v as Lang))}
      </section>
      <section className="section">
        <h3>Panels</h3>
        {seg('theme', [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']])}
      </section>
      <section className="section">
        <h3>Map style</h3>
        {seg('mapStyle', [['building', 'Building'], ['free3d', 'Free 3D']], (v) => { setSettings({ mapStyle: v }); useStore.getState().openBuilding(false); })}
        <p className="hint">{settings.mapStyle === 'building'
          ? 'Each floor is a flat map. The Building button shows all floors stacked in 3D, with gold threads where an ayah is on several floors.'
          : 'Each floor is a free 3D space you can rotate, with a flat 2D toggle.'}</p>
      </section>

      <section className="section">
        <h3>Map</h3>
        <label className="switch-row">
          <span>Show all arrow labels</span>
          <input type="checkbox" checked={settings.showAllLabels} onChange={(e) => setSettings({ showAllLabels: e.target.checked })} />
        </label>
        <div className="field-label">Focus mode</div>
        {seg('focusHops', [[0, 'Off'], [1, '1 hop'], [2, '2 hops']])}
        {settings.mapStyle === 'free3d' && <><div className="field-label">View</div>{seg('view', [['3d', '3D'], ['2d', 'Flat 2D']])}</>}
        <div className="action-row">
          <button type="button" className="btn" onClick={() => useStore.getState().openPanel('coverage')} data-testid="open-coverage"><Icon name="grid" size={18} /> Coverage overview</button>
          <button type="button" className="btn" onClick={() => useStore.getState().openPanel('views')}><Icon name="filter" size={18} /> Views</button>
        </div>
      </section>

      <RelationTypesEditor />

      <section className="section">
        <h3>Backup</h3>
        <p className="muted small">Everything is saved automatically on this device. Export a backup to keep it safe or move it to another device.</p>
        <div className="action-row">
          <button type="button" className="btn primary" onClick={doExport} data-testid="export"><Icon name="download" size={18} /> Export backup</button>
          <button type="button" className="btn" onClick={() => void copyBackup()}><Icon name="notes" size={18} /> Copy backup</button>
          <button type="button" className="btn" onClick={() => file.current?.click()} data-testid="import"><Icon name="upload" size={18} /> Import file…</button>
        </div>
        {showJson && (
          <>
            <label className="field-label" htmlFor="backup-json">Your backup (select all and copy)</label>
            <textarea id="backup-json" className="input mono" readOnly rows={5} value={showJson} onFocus={(e) => e.currentTarget.select()} />
          </>
        )}
        <details className="paste-import">
          <summary>Import by pasting a backup</summary>
          <textarea id="paste-json" className="input mono" rows={4} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder='{"app":"ayah-map", …}' />
          <button type="button" className="btn small" disabled={!paste.trim()} onClick={() => void importText(paste).then(() => setPaste(''))}>Import pasted backup</button>
        </details>
        <div className="segmented small" role="radiogroup" aria-label="Import mode">
          <button type="button" role="radio" aria-checked={mode === 'merge'} className={mode === 'merge' ? 'on' : ''} onClick={() => setMode('merge')}>Merge (newest wins)</button>
          <button type="button" role="radio" aria-checked={mode === 'replace'} className={mode === 'replace' ? 'on' : ''} onClick={() => setMode('replace')}>Replace all</button>
        </div>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => void onFile(e.target.files?.[0])} data-testid="import-file" />
      </section>

      <section className="section">
        <h3>More</h3>
        <div className="action-row">
          {canInstall && (
            <button type="button" className="btn" onClick={async () => { await deferredInstall?.prompt(); deferredInstall = null; setCanInstall(false); }}>
              <Icon name="download" size={18} /> Install app
            </button>
          )}
          <button type="button" className="btn" onClick={() => { startSample(); closePanel(); }}><Icon name="sample" size={18} /> Add “Knowledge” sample</button>
          <button type="button" className="btn danger" onClick={async () => {
            if (await confirm({ title: 'Erase everything?', message: 'All maps, topics and notes on this device will be deleted. Export a backup first if you want to keep them.', ok: 'Erase', danger: true })) await resetAll();
          }}><Icon name="trash" size={18} /> Erase all data</button>
        </div>
      </section>

      <About />
    </div>
  );
}

function About() {
  return (
    <section className="section about" data-testid="about">
      <h3><Icon name="info" size={18} /> About</h3>
      <p><strong>Ayah Map</strong> is a personal space for building your own web of Quran ayahs by topic. Nothing is generated for you: every node and arrow is yours.</p>
      <h4>Quran text and translations</h4>
      <ul>
        <li>Arabic text (Uthmani script) and translations are from <a href="https://quran.com" target="_blank" rel="noreferrer">Quran.com</a>, via the <a href="https://api-docs.quran.com" target="_blank" rel="noreferrer">Quran.com API (v4)</a> by the Quran Foundation. They are bundled with the app so it works offline.</li>
        <li>English: <em>Saheeh International</em> (Umm Muhammad / Dar Abul-Qasim).</li>
        <li>Bengali: <em>Taisirul Quran</em> (Tawheed Publication).</li>
        <li>Word-by-word English meanings and tafsir are from Quran.com. Tafsir is loaded when you open it and then kept on this device.</li>
        <li>Translations and tafsir remain the work and copyright of their translators and publishers. They are included here for personal study, not for redistribution.</li>
      </ul>
      <h4>Roots and word forms</h4>
      <ul>
        <li>Roots and lemmas come from the <a href="https://corpus.quran.com" target="_blank" rel="noreferrer">Quranic Arabic Corpus</a> (morphology v0.4, Kais Dukes, University of Leeds), via the Arabic-script edition with corrections by <a href="https://github.com/mustafa0x/quran-morphology" target="_blank" rel="noreferrer">mustafa0x/quran-morphology</a>. Licensed under the GNU General Public License.</li>
        <li>Because of this, Ayah Map's own code is released under the GNU GPL v3 too.</li>
      </ul>
      <h4>Fonts and code</h4>
      <ul>
        <li>Arabic font: <em>Amiri</em> by Khaled Hosny (SIL Open Font License 1.1). Bengali: <em>Noto Sans Bengali</em> (SIL OFL 1.1).</li>
        <li>Built with React, three.js and d3-force-3d (MIT / ISC licences).</li>
      </ul>
      <h4>Your data</h4>
      <p>Your maps and notes are stored only on this device (IndexedDB). Nothing is sent anywhere.</p>
    </section>
  );
}

const DASHES = ['solid', 'dashed', 'dotted'] as const;

/** Add, rename, recolour or delete arrow types. */
function RelationTypesEditor() {
  const types = useStore((s) => s.settings.relationTypes);
  const setTypes = useStore((s) => s.setRelationTypes);
  const maps = useStore((s) => s.maps);
  const confirm = useStore((s) => s.confirm);
  const [name, setName] = useState('');
  const used = (id: string) => Object.values(maps).reduce((a, m) => a + m.edges.filter((e) => e.type === id).length, 0);
  const update = (id: string, patch: Partial<RelationType>) => setTypes(types.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  return (
    <section className="section" data-testid="relation-types">
      <h3>Arrow types</h3>
      <ul className="type-list">
        {types.map((t) => (
          <li key={t.id} className="type-row">
            <input type="color" value={t.color} onChange={(e) => update(t.id, { color: e.target.value })} aria-label={`Colour of ${t.name}`} />
            <input className="input small" value={t.name} maxLength={30} aria-label="Type name"
              onChange={(e) => update(t.id, { name: e.target.value })} onBlur={(e) => { if (!e.target.value.trim()) update(t.id, { name: t.id }); }} />
            <select className="input small" value={t.dash} onChange={(e) => update(t.id, { dash: e.target.value as RelationType['dash'] })} aria-label={`Line style of ${t.name}`}>
              {DASHES.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            <button type="button" className="icon-btn small" aria-label={`Delete ${t.name}`} title="Delete type" onClick={async () => {
              const n = used(t.id);
              if (await confirm({ title: `Delete the arrow type “${t.name}”?`, message: n ? `${n} arrow${n > 1 ? 's' : ''} use it. They keep their connection but lose the type.` : undefined, ok: 'Delete', danger: true })) {
                setTypes(types.filter((x) => x.id !== t.id));
              }
            }}><Icon name="trash" size={18} /></button>
          </li>
        ))}
      </ul>
      <form className="row-gap" onSubmit={(e) => {
        e.preventDefault();
        const n = name.trim();
        if (!n) return;
        const id = n.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'type';
        const unique = types.some((t) => t.id === id) ? `${id}-${Date.now().toString(36)}` : id;
        const palette = ['#7dd3c0', '#9db8ff', '#f4a6c6', '#ffb38a', '#b5e48c', '#c8a2ff', '#f7d6a0'];
        setTypes([...types, { id: unique, name: n, color: palette[types.length % palette.length], dash: 'solid' }]);
        setName('');
      }}>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="New type, e.g. abrogates" maxLength={30} aria-label="New arrow type" />
        <button type="submit" className="btn" disabled={!name.trim()}>Add</button>
      </form>
    </section>
  );
}
