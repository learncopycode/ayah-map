import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { DEFAULT_FILTER, isFilterActive, type LayoutMode, type ViewFilter } from '../types';
import { Icon } from './Icon';

/** Filters, ordered layouts and saved views. */
export function ViewsPanel() {
  const settings = useStore((s) => s.settings);
  const topics = useStore((s) => s.topics);
  const maps = useStore((s) => s.maps);
  const quran = useStore((s) => s.quran);
  const setFilter = useStore((s) => s.setFilter);
  const saveView = useStore((s) => s.saveView);
  const applyView = useStore((s) => s.applyView);
  const deleteView = useStore((s) => s.deleteView);
  const openPanel = useStore((s) => s.openPanel);
  const confirm = useStore((s) => s.confirm);
  const f = settings.filter;
  const [name, setName] = useState('');

  // Topics that are on some floor (others can't filter anything).
  const topicList = useMemo(() => {
    const used = new Set<string>();
    for (const m of Object.values(maps)) for (const n of m.nodes) if (n.kind === 'topic') used.add(n.ref);
    return [...used].map((id) => topics[id]).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name));
  }, [maps, topics]);

  const toggle = <K extends 'topics' | 'types'>(key: K, id: string) => {
    const cur = f[key];
    setFilter({ [key]: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] } as Partial<ViewFilter>);
  };
  const surahAt = (order: number) => quran?.chapters.find((c) => (c.order ?? c.id) === order)?.name ?? '';

  return (
    <div className="views-panel" data-testid="views-panel">
      <h2 className="panel-title">Views</h2>
      <p className="muted small">Show only part of the map. Filters apply on every floor until you clear them.</p>

      <section className="section">
        <h3>Saved views</h3>
        <ul className="view-list">
          <li>
            <button type="button" className={`menu-item ${!settings.activeViewId && !isFilterActive(f) ? 'on' : ''}`} onClick={() => applyView(null)} data-testid="view-all">
              <Icon name="layers" size={18} /> <span><strong>Everything</strong><small>No filters</small></span>
            </button>
          </li>
          {settings.views.map((v) => (
            <li key={v.id} className="view-row">
              <button type="button" className={`menu-item ${settings.activeViewId === v.id ? 'on' : ''}`} onClick={() => applyView(v.id)}>
                <Icon name="filter" size={18} /> <span><strong>{v.name}</strong><small>{describe(v.filter, topics, settings.relationTypes)}</small></span>
              </button>
              <button type="button" className="icon-btn small" aria-label={`Delete view ${v.name}`} title="Delete view"
                onClick={async () => { if (await confirm({ title: `Delete the view “${v.name}”?`, ok: 'Delete', danger: true })) deleteView(v.id); }}>
                <Icon name="trash" size={18} />
              </button>
            </li>
          ))}
        </ul>
        <form className="row-gap" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { saveView(name); setName(''); } }}>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Name this view, e.g. Contrasts in Makkah" maxLength={60} aria-label="View name" data-testid="view-name" />
          <button type="submit" className="btn primary" disabled={!name.trim() || !isFilterActive(f)} data-testid="save-view">Save</button>
        </form>
      </section>

      <section className="section">
        <h3>Layout</h3>
        <div className="segmented" role="radiogroup" aria-label="Layout">
          {([['free', 'My arrangement'], ['surah', 'Surah order'], ['revelation', 'Revelation order']] as [LayoutMode, string][]).map(([v, l]) => (
            <button type="button" key={v} role="radio" aria-checked={f.layout === v} className={f.layout === v ? 'on' : ''} onClick={() => setFilter({ layout: v })} data-testid={`layout-${v}`}>{l}</button>
          ))}
        </div>
        <p className="hint">Ordered layouts line ayahs up left to right. Your own arrangement is kept and comes back when you switch to it.</p>
      </section>

      <section className="section">
        <h3>Topics</h3>
        {topicList.length ? (
          <div className="chips">
            {topicList.map((t) => (
              <button type="button" key={t.id} className={`chip ${f.topics.includes(t.id) ? 'on' : ''}`} onClick={() => toggle('topics', t.id)} aria-pressed={f.topics.includes(t.id)}>{t.name}</button>
            ))}
          </div>
        ) : <p className="muted small">No topics yet.</p>}
        <p className="hint">Shows each chosen topic and everything its arrows reach.</p>
      </section>

      <section className="section">
        <h3>Arrow types</h3>
        <div className="chips" data-testid="filter-types">
          {settings.relationTypes.map((t) => (
            <button type="button" key={t.id} className={`chip type-chip ${f.types.includes(t.id) ? 'on' : ''}`} style={{ '--type': t.color } as React.CSSProperties}
              onClick={() => toggle('types', t.id)} aria-pressed={f.types.includes(t.id)}>
              <span className={`type-swatch ${t.dash}`} /> {t.name}
            </button>
          ))}
          <button type="button" className={`chip ${f.types.includes('untyped') ? 'on' : ''}`} onClick={() => toggle('types', 'untyped')}>no type</button>
        </div>
        <p className="hint">Pick some to show only those arrows. None picked = all arrows.</p>
      </section>

      <section className="section">
        <h3>Ayahs</h3>
        <div className="segmented" role="radiogroup" aria-label="Revelation place">
          {([['all', 'All'], ['makkah', 'Meccan'], ['madinah', 'Medinan']] as const).map(([v, l]) => (
            <button type="button" key={v} role="radio" aria-checked={f.place === v} className={f.place === v ? 'on' : ''} onClick={() => setFilter({ place: v })}>{l}</button>
          ))}
        </div>
        <div className="field-label">Revelation order of the surah</div>
        <div className="range-row">
          <label>From <input type="number" className="input small" min={1} max={114} value={f.revelation[0]}
            onChange={(e) => setFilter({ revelation: [clampN(+e.target.value), f.revelation[1]] })} /></label>
          <label>to <input type="number" className="input small" min={1} max={114} value={f.revelation[1]}
            onChange={(e) => setFilter({ revelation: [f.revelation[0], clampN(+e.target.value)] })} /></label>
        </div>
        <p className="hint">{f.revelation[0]}. {surahAt(f.revelation[0])} → {f.revelation[1]}. {surahAt(f.revelation[1])}</p>
        <label className="switch-row">
          <span>Only nodes with notes</span>
          <input type="checkbox" checked={f.hasNotes} onChange={(e) => setFilter({ hasNotes: e.target.checked })} />
        </label>
      </section>

      <div className="action-row">
        <button type="button" className="btn" onClick={() => setFilter(DEFAULT_FILTER)} disabled={!isFilterActive(f)}>Clear filters</button>
        <button type="button" className="btn" onClick={() => openPanel('coverage')}><Icon name="grid" size={18} /> Coverage</button>
      </div>
    </div>
  );
}

const clampN = (n: number) => Math.max(1, Math.min(114, Math.round(n) || 1));

function describe(f: ViewFilter, topics: Record<string, { name: string }>, types: { id: string; name: string }[]) {
  const parts: string[] = [];
  if (f.topics.length) parts.push(f.topics.map((t) => topics[t]?.name ?? '?').join(', '));
  if (f.types.length) parts.push(f.types.map((t) => (t === 'untyped' ? 'no type' : types.find((x) => x.id === t)?.name ?? t)).join(', '));
  if (f.place !== 'all') parts.push(f.place === 'makkah' ? 'Meccan' : 'Medinan');
  if (f.revelation[0] > 1 || f.revelation[1] < 114) parts.push(`revelation ${f.revelation[0]}–${f.revelation[1]}`);
  if (f.hasNotes) parts.push('with notes');
  if (f.layout !== 'free') parts.push(f.layout === 'surah' ? 'surah order' : 'revelation order');
  return parts.join(' · ') || 'No filters';
}
