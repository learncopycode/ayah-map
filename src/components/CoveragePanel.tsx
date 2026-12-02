import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { Icon } from './Icon';

/** How much of each surah your maps cover. */
export function CoveragePanel() {
  const maps = useStore((s) => s.maps);
  const notes = useStore((s) => s.notes);
  const topics = useStore((s) => s.topics);
  const quran = useStore((s) => s.quran);
  const view = useStore((s) => s.view);
  const [sel, setSel] = useState<number | null>(null);
  const [order, setOrder] = useState<'mushaf' | 'revelation'>('mushaf');

  const stats = useMemo(() => {
    const ayahs = new Set<string>();
    let arrows = 0;
    for (const m of Object.values(maps)) {
      arrows += m.edges.length;
      for (const n of m.nodes) if (n.kind === 'ayah') ayahs.add(n.ref);
    }
    const noted = new Set(Object.keys(notes).filter((k) => k.startsWith('ayah:')).map((k) => k.slice(5)));
    const perSurah = new Map<number, string[]>();
    for (const k of new Set([...ayahs, ...noted])) {
      const s = Number(k.split(':')[0]);
      perSurah.set(s, [...(perSurah.get(s) ?? []), k]);
    }
    for (const list of perSurah.values()) list.sort((a, b) => Number(a.split(':')[1]) - Number(b.split(':')[1]));
    const kinds = { topic: 0, question: 0, source: 0 };
    for (const t of Object.values(topics)) if (!t.deleted) kinds[t.kind ?? 'topic']++;
    return { ayahs, noted, perSurah, arrows, kinds, floors: Object.values(maps).filter((m) => m.id === 'root' || m.nodes.length > 1).length };
  }, [maps, notes, topics]);

  if (!quran) return null;
  const chapters = [...quran.chapters].sort((a, b) => (order === 'mushaf' ? a.id - b.id : (a.order ?? a.id) - (b.order ?? b.id)));
  const byPlace = { makkah: 0, madinah: 0 };
  for (const k of stats.ayahs) byPlace[quran.chapters[Number(k.split(':')[0]) - 1].place as 'makkah' | 'madinah']++;
  const chosen = sel ? quran.chapters[sel - 1] : null;

  return (
    <div className="coverage" data-testid="coverage-panel">
      <h2 className="panel-title">Coverage</h2>
      <div className="stat-row">
        <div className="stat"><strong>{stats.ayahs.size}</strong><span>ayahs on maps</span></div>
        <div className="stat"><strong>{stats.perSurah.size}</strong><span>of 114 surahs</span></div>
        <div className="stat"><strong>{stats.noted.size}</strong><span>ayahs with notes</span></div>
        <div className="stat"><strong>{stats.floors}</strong><span>floors</span></div>
      </div>
      <p className="muted small">Meccan {byPlace.makkah} · Medinan {byPlace.madinah} · {stats.arrows} arrows · {stats.kinds.topic} topics · {stats.kinds.question} questions · {stats.kinds.source} sources</p>

      <section className="section">
        <div className="grid-head">
          <h3>Surahs</h3>
          <div className="segmented small" role="radiogroup" aria-label="Order">
            <button type="button" role="radio" aria-checked={order === 'mushaf'} className={order === 'mushaf' ? 'on' : ''} onClick={() => setOrder('mushaf')}>Mushaf</button>
            <button type="button" role="radio" aria-checked={order === 'revelation'} className={order === 'revelation' ? 'on' : ''} onClick={() => setOrder('revelation')}>Revelation</button>
          </div>
        </div>
        <div className="surah-grid" role="list">
          {chapters.map((c) => {
            const n = stats.perSurah.get(c.id)?.length ?? 0;
            const frac = n / c.count;
            const level = n === 0 ? 0 : frac < 0.05 ? 1 : frac < 0.15 ? 2 : frac < 0.4 ? 3 : 4;
            return (
              <button type="button" role="listitem" key={c.id} className={`cell l${level} ${c.place} ${sel === c.id ? 'sel' : ''}`}
                onClick={() => setSel(sel === c.id ? null : c.id)} title={`${c.id}. ${c.name}: ${n} of ${c.count} ayahs`} aria-label={`Surah ${c.id} ${c.name}: ${n} of ${c.count} ayahs`}>
                {c.id}
              </button>
            );
          })}
        </div>
        <div className="grid-legend">
          <span><i className="cell l0" /> none</span><span><i className="cell l1" /> a little</span><span><i className="cell l4" /> a lot</span>
          <span><i className="cell l0 madinah" /> Medinan (outlined)</span>
        </div>
      </section>

      {chosen && (
        <section className="section" data-testid="coverage-surah">
          <h3 className="plain">{chosen.id}. {chosen.name} <span className="muted">· {chosen.en} · {chosen.place === 'makkah' ? 'Meccan' : 'Medinan'} · revealed {chosen.order}</span></h3>
          {(stats.perSurah.get(chosen.id) ?? []).length ? (
            <div className="chips">
              {(stats.perSurah.get(chosen.id) ?? []).map((k) => (
                <button type="button" key={k} className={`chip ${stats.ayahs.has(k) ? 'on' : ''}`} onClick={() => view(k)}>
                  {k}{stats.noted.has(k) ? ' ✎' : ''}
                </button>
              ))}
            </div>
          ) : <p className="muted small">Nothing from this surah yet.</p>}
          <button type="button" className="btn small" onClick={() => {
            try { sessionStorage.setItem('ayahmap.search', String(chosen.id)); } catch { /* ignore */ }
            useStore.getState().openPanel('search');
          }}><Icon name="search" size={16} /> Browse this surah</button>
        </section>
      )}
    </div>
  );
}
