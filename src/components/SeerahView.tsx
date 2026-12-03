import { useMemo, useState, type KeyboardEvent } from 'react';
import { useStore } from '../store';
import { Icon } from './Icon';
import { NoteEditor } from './NoteEditor';
import { ERAS, ayahsInEra, eraById, eraProgress, eventAyahs, expandRef, seerahKey, surahsInEra, type Era, type EraAyah, type SeerahEvent } from '../seerah/seerah';

/** Islands set in an oasis (Madinah years); the rest are desert. */
const OASIS = new Set(['madinah', 'trials', 'community']);

/** Events whose topic is on any map. */
function useEventsOnMaps() {
  const maps = useStore((s) => s.maps);
  const topics = useStore((s) => s.topics);
  return useMemo(() => {
    const byTopic = new Map<string, string>();
    for (const t of Object.values(topics)) if (t.seerah && !t.deleted) byTopic.set(t.id, t.seerah);
    const out = new Set<string>();
    for (const m of Object.values(maps)) {
      if (m.deleted) continue;
      for (const n of m.nodes) if (n.kind === 'topic' && byTopic.has(n.ref)) out.add(byTopic.get(n.ref)!);
    }
    return out;
  }, [maps, topics]);
}

/** The Seerah section: a sea chart of eras, or one era as a chronological island. */
export function SeerahView() {
  const era = useStore((s) => s.seerah?.era ?? null);
  const e = eraById(era);
  return (
    <div className="seerah" data-testid="seerah-view">
      {e ? <Island era={e} key={e.id} /> : <Chart />}
    </div>
  );
}

/* ------------------------------------------------------------------ chart */
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function blob(cx: number, cy: number, r: number, seed: number) {
  const R = rng(seed), n = 12, pts: [number, number][] = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2, rr = r * (0.78 + R() * 0.38);
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.8]);
  }
  const mid = (p: [number, number], q: [number, number]) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2].map((v) => v.toFixed(1)).join(',');
  let d = `M${mid(pts[n - 1], pts[0])}`;
  for (let k = 0; k < n; k++) d += `Q${pts[k][0].toFixed(1)},${pts[k][1].toFixed(1)} ${mid(pts[k], pts[(k + 1) % n])}`;
  return d + 'Z';
}
const isleXY = (i: number) => ({ x: 300 + 150 * Math.sin(i * 1.3 + 0.3), y: 120 + i * 235 });
function splitName(s: string): string[] {
  if (s.length <= 20) return [s];
  const words = s.split(' ');
  let a = '', b = '';
  for (const w of words) {
    if (!b && (a + ' ' + w).trim().length <= Math.ceil(s.length / 2) + 3) a = (a + ' ' + w).trim();
    else b = (b + ' ' + w).trim();
  }
  return [a, b];
}

function Chart() {
  const notes = useStore((s) => s.notes);
  const maps = useStore((s) => s.maps);
  const quran = useStore((s) => s.quran);
  const open = useStore((s) => s.openSeerah);
  const onMaps = useEventsOnMaps();
  const height = 120 + ERAS.length * 235;
  const pts = ERAS.map((_, i) => isleXY(i));
  let route = `M${pts[0].x},${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    route += ` C${a.x},${a.y + 120} ${b.x},${b.y - 120} ${b.x},${b.y}`;
  }
  const waves = useMemo(() => {
    const R = rng(7), out: string[] = [];
    for (let k = 0; k < 50; k++) out.push(`M${(R() * 600).toFixed(0)},${(R() * height).toFixed(0)} q8,-6 16,0 t16,0`);
    return out;
  }, [height]);

  return (
    <div className="seerah-chart">
      <div className="seerah-intro">
        <h1>Seerah</h1>
        <p>The Prophet’s ﷺ life as a chain of islands, in the order things happened. Open an island to see its events, the ayahs revealed then, and your own ayahs and notes, placed in time for you.</p>
      </div>
      <svg viewBox={`0 0 600 ${height}`} aria-label="Sea chart of the eras of the Prophet’s life" className="seerah-svg">
        {waves.map((d, i) => <path key={i} d={d} className="seerah-wave" />)}
        <path d={route} className="seerah-route" />
        {ERAS.map((era, i) => {
          const p = pts[i];
          const prog = eraProgress(era, notes, onMaps);
          const mine = quran ? ayahsInEra(era, maps, notes, quran.chapters).length : 0;
          const lines = splitName(era.name);
          const go = () => open(era.id);
          const onKey = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
          const ly = p.y + 100;
          return (
            <g key={era.id} className="seerah-isle" role="button" tabIndex={0} onClick={go} onKeyDown={onKey}
              aria-label={`${era.name}, ${era.years}. ${prog.done} of ${prog.total} events filled in, ${mine} of your ayahs`} data-testid={`isle-${era.id}`}>
              <ellipse cx={p.x} cy={p.y} rx={92} ry={76} className="seerah-shallows" />
              <g className="seerah-shape">
                <path d={blob(p.x, p.y, 70, i * 31 + 5)} className={OASIS.has(era.id) ? 'land oasis' : 'land'} />
                {OASIS.has(era.id) ? (
                  <g className="seerah-palms"><circle cx={p.x - 18} cy={p.y - 6} r={9} /><circle cx={p.x + 14} cy={p.y + 10} r={7} /><circle cx={p.x + 2} cy={p.y - 20} r={6} /></g>
                ) : (
                  <g className="seerah-hills"><path d={`M${p.x - 30},${p.y + 4} l14,-24 l14,24Z`} /><path d={`M${p.x - 6},${p.y - 2} l18,-30 l18,30Z`} /></g>
                )}
              </g>
              <circle cx={p.x + 52} cy={p.y - 46} r={17} className="seerah-num" />
              <text x={p.x + 52} y={p.y - 40} textAnchor="middle" className="seerah-num-t">{i}</text>
              {lines.map((l, k) => <text key={k} x={p.x} y={ly + k * 27} textAnchor="middle" className="seerah-name">{l}</text>)}
              <text x={p.x} y={ly + lines.length * 27 - 2} textAnchor="middle" className="seerah-years">{era.years}</text>
              <g transform={`translate(${p.x - ((prog.total - 1) * 16) / 2},${ly + lines.length * 27 + 18})`}>
                {era.stories.map((s, k) => <circle key={s.id} cx={k * 16} cy={0} r={5} className={prog.doneIds.has(s.id) ? 'seerah-dot on' : 'seerah-dot'} />)}
              </g>
              {mine > 0 && <text x={p.x} y={ly + lines.length * 27 + 44} textAnchor="middle" className="seerah-mine">{mine} of your ayahs</text>}
            </g>
          );
        })}
      </svg>
      <p className="seerah-foot">Dots show events you have filled in (a note, or added to a map). Surahs are placed by the traditional order of revelation; this is an estimate, and individual ayahs may differ.</p>
    </div>
  );
}

/* ----------------------------------------------------------------- island */
function Island({ era }: { era: Era }) {
  const i = ERAS.indexOf(era);
  const open = useStore((s) => s.openSeerah);
  const notes = useStore((s) => s.notes);
  const maps = useStore((s) => s.maps);
  const quran = useStore((s) => s.quran);
  const onMaps = useEventsOnMaps();
  const prog = eraProgress(era, notes, onMaps);
  const mine = useMemo(() => (quran ? ayahsInEra(era, maps, notes, quran.chapters) : []), [era, maps, notes, quran]);
  const surahs = useMemo(() => (quran ? surahsInEra(era, quran.chapters) : []), [era, quran]);
  const prev = ERAS[i - 1], next = ERAS[i + 1];

  return (
    <article className="seerah-island" aria-labelledby="isle-title">
      <button type="button" className="back-link" onClick={() => open(null)} data-testid="seerah-back"><Icon name="chevronL" size={18} /> All islands</button>
      <p className="seerah-eyebrow">Island {i} of {ERAS.length - 1} · {prog.done}/{prog.total} filled in</p>
      <h1 id="isle-title">{era.name}</h1>
      <div className="chips">
        <span className="chip">{era.years}</span>
        <span className="chip">Prophet’s ﷺ age: {era.age}</span>
        {era.range && <span className="chip">Revelation order {era.range[0]}–{era.range[1]}</span>}
      </div>
      <p className="seerah-lede">{era.intro}</p>

      <section className="section" aria-label="Events in order">
        <h3>Events, in order</h3>
        <ol className="seerah-lane">
          {era.stories.map((ev) => <EventCard key={ev.id} ev={ev} done={prog.doneIds.has(ev.id)} onMap={onMaps.has(ev.id)} />)}
        </ol>
      </section>

      {era.range && (
        <section className="section" aria-label="Your ayahs from this era">
          <h3>Your ayahs from this era</h3>
          <MyAyahs list={mine} />
        </section>
      )}

      {surahs.length > 0 && (
        <section className="section" aria-label="Surahs revealed in this period">
          <h3>Surahs revealed in this period <span className="muted small">(estimated)</span></h3>
          <div className="chips">
            {surahs.map((c) => (
              <button type="button" key={c.id} className="chip" onClick={() => useStore.getState().view(`${c.id}:1`)} title={`Revelation order ${c.order}`}>
                <span className="muted small">#{c.order}</span> {c.name}
              </button>
            ))}
          </div>
        </section>
      )}

      <nav className="seerah-nav" aria-label="Other islands">
        {prev ? <button type="button" className="btn" onClick={() => open(prev.id)}><Icon name="chevronL" size={18} /> {prev.name}</button> : <span />}
        {next && <button type="button" className="btn" onClick={() => open(next.id)} data-testid="seerah-next">{next.name} <Icon name="chevronR" size={18} /></button>}
      </nav>
    </article>
  );
}

function EventCard({ ev, done, onMap }: { ev: SeerahEvent; done: boolean; onMap: boolean }) {
  const key = seerahKey(ev.id);
  const hasNote = useStore((s) => !!s.notes[key]?.text);
  const [writing, setWriting] = useState(hasNote);
  const view = useStore((s) => s.view);
  const add = useStore((s) => s.addSeerahEvent);
  const count = eventAyahs(ev).length;
  return (
    <li className={`seerah-event ${done ? 'done' : ''}`} data-testid={`event-${ev.id}`}>
      <span className="seerah-pin" aria-hidden="true">{done ? <Icon name="check" size={14} /> : null}</span>
      <div className="seerah-card">
        <p className="muted small">{ev.when}</p>
        <h2>{ev.title}</h2>
        <p>{ev.summary}</p>
        {ev.nuzul && <div className="seerah-nuzul"><b>Shan-e-nuzul · occasion</b>{ev.nuzul}</div>}
        {ev.hnote && <p className="muted small">{ev.hnote}</p>}
        {(ev.ayahs.length > 0 || ev.hadith.length > 0) && (
          <div className="chips">
            {ev.ayahs.map((r) => (
              <button type="button" key={r} className="chip ayah-chip" onClick={() => { const k = expandRef(r)[0]; if (k) view(k); }} title="Open this ayah">
                <Icon name="book" size={14} /> {r}
              </button>
            ))}
            {ev.ayahs.map((r) => (
              <a key={'t' + r} className="chip" href={`https://quran.com/${r.split('-')[0]}/tafsirs/en-tafisr-ibn-kathir`} target="_blank" rel="noreferrer">Tafsir {r.split('-')[0]}</a>
            ))}
            {ev.hadith.map((h) => (
              <a key={h.u} className="chip" href={h.u} target="_blank" rel="noreferrer">{h.search ? 'Search: ' : ''}{h.t}</a>
            ))}
          </div>
        )}
        <div className="seerah-actions">
          {count > 0 && (
            <button type="button" className="btn small" onClick={() => add(ev.id)} data-testid={`add-${ev.id}`}>
              <Icon name="plus" size={18} /> {onMap ? 'Add again to this floor' : 'Add to my map'}
            </button>
          )}
          <button type="button" className={`btn small ${writing ? 'on' : ''}`} onClick={() => setWriting(!writing)} aria-expanded={writing} data-testid={`note-${ev.id}`}>
            <Icon name="notes" size={18} /> {hasNote ? 'My notes' : 'Write a note'}
          </button>
          {onMap && <span className="seerah-badge"><Icon name="check" size={14} /> On your map</span>}
        </div>
        {writing && <NoteEditor entity={key} placeholder={`What you learned from “${ev.title}”…`} />}
      </div>
    </li>
  );
}

function MyAyahs({ list }: { list: EraAyah[] }) {
  const quran = useStore((s) => s.quran);
  const view = useStore((s) => s.view);
  const jump = useStore((s) => s.jumpToEntity);
  if (!list.length) return <p className="muted small">Ayahs from this period that you add to any map, or write a note on, appear here in the order they were revealed.</p>;
  const groups: { surah: number; order: number; items: EraAyah[] }[] = [];
  for (const a of list) {
    const g = groups[groups.length - 1];
    if (g && g.surah === a.surah) g.items.push(a); else groups.push({ surah: a.surah, order: a.order, items: [a] });
  }
  return (
    <ol className="seerah-mine-list">
      {groups.map((g) => (
        <li key={g.surah}>
          <span className="muted small">#{g.order} · {quran?.chapters[g.surah - 1]?.name}</span>
          <div className="chips">
            {g.items.map((a) => (
              <button type="button" key={a.key} className={`chip ${a.onMap ? 'on' : ''}`} onClick={() => (a.onMap ? jump(`ayah:${a.key}`) : view(a.key))}
                title={a.onMap ? 'Show it on your map' : 'Open (it has a note)'}>
                {a.key}{a.hasNote && <Icon name="notes" size={13} />}
              </button>
            ))}
          </div>
        </li>
      ))}
    </ol>
  );
}
