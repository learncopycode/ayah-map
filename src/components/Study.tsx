import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { loadAyahWords, loadRoots, rootOccurrences, spacedRoot, type Word } from '../quran/words';
import { getTafsir, TAFSIRS, tafsirName } from '../quran/tafsir';
import { backlinks, floorsWith } from '../links';
import { useFloorName } from './Chrome';
import { Icon } from './Icon';
import { getVerse } from '../quran/data';
import type { Lang } from '../types';

/** The ayah's Arabic as tappable words: meaning, root and lemma for each. */
export function WordStudy({ ayahKey, fallback }: { ayahKey: string; fallback: string }) {
  const [words, setWords] = useState<Word[] | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [rootCount, setRootCount] = useState<number | null>(null);
  const openRoot = useStore((s) => s.openRoot);

  useEffect(() => {
    let live = true;
    setWords(null); setSel(null);
    loadAyahWords(ayahKey).then((w) => live && setWords(w)).catch(() => live && setWords([]));
    return () => { live = false; };
  }, [ayahKey]);

  const w = sel !== null && words ? words[sel] : null;
  useEffect(() => {
    setRootCount(null);
    if (!w?.[2]) return;
    let live = true;
    loadRoots().then((r) => live && setRootCount(rootOccurrences(r, w[2]).length)).catch(() => {});
    return () => { live = false; };
  }, [w]);

  if (!words || !words.length) return <p className="arabic big" lang="ar" dir="rtl">{fallback}</p>;
  return (
    <div className="word-study">
      <p className="arabic big words" lang="ar" dir="rtl" data-testid="ayah-words">
        {words.map((wd, i) => (
          <button type="button" key={i} className={`word ${sel === i ? 'on' : ''}`} onClick={() => setSel(sel === i ? null : i)}
            aria-label={`Word ${i + 1}: ${wd[1]}`} aria-pressed={sel === i}>{wd[0]}</button>
        ))}
      </p>
      {w ? (
        <div className="word-card" data-testid="word-card">
          <div className="word-card-head">
            <span className="arabic word-big" lang="ar" dir="rtl">{w[0]}</span>
            <span className="word-meaning">{w[1]}</span>
          </div>
          <dl className="word-facts">
            {w[3] && <><dt>Lemma</dt><dd lang="ar" dir="rtl" className="ar-inline">{w[3]}</dd></>}
            <dt>Root</dt>
            <dd>{w[2] ? <span lang="ar" dir="rtl" className="ar-inline">{spacedRoot(w[2])}</span> : <span className="muted">none (particle or name)</span>}</dd>
          </dl>
          {w[2] && (
            <button type="button" className="btn small primary" onClick={() => openRoot(w[2])} data-testid="open-root">
              <Icon name="root" size={16} /> All ayahs with this root{rootCount !== null ? ` (${rootCount})` : ''}
            </button>
          )}
        </div>
      ) : (
        <p className="hint">Tap a word for its meaning and root.</p>
      )}
    </div>
  );
}

/** Tafsir for the ayah, loaded from Quran.com when opened and kept on the device. */
export function TafsirSection({ ayahKey }: { ayahKey: string }) {
  const lang = useStore((s) => s.settings.lang);
  const chosen = useStore((s) => s.settings.tafsir);
  const setSettings = useStore((s) => s.setSettings);
  const setNote = useStore((s) => s.setNote);
  const showToast = useStore((s) => s.showToast);
  const [open, setOpen] = useState(false);
  const id = chosen[lang] ?? TAFSIRS.find((t) => t.lang === lang)!.id;
  const [state, setState] = useState<{ html: string } | { error: string } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    let live = true;
    setState(null);
    getTafsir(id, ayahKey)
      .then((html) => live && setState({ html }))
      .catch((e) => live && setState({ error: navigator.onLine ? `Could not load the tafsir (${e instanceof Error ? e.message : 'error'}).` : 'You are offline. Tafsir loads from Quran.com the first time, then stays on this device.' }));
    return () => { live = false; };
  }, [open, id, ayahKey]);

  const quote = () => {
    const selText = window.getSelection()?.toString().trim();
    const inside = selText && box.current && window.getSelection()?.anchorNode && box.current.contains(window.getSelection()!.anchorNode);
    let text = inside ? selText! : (box.current?.innerText ?? '').trim();
    if (!text) return;
    if (!inside && text.length > 600) text = text.slice(0, 600).replace(/\s+\S*$/, '') + ' …';
    const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const key = `ayah:${ayahKey}`;
    const cur = useStore.getState().notes[key]?.html ?? '';
    setNote(key, `${cur}<blockquote>${esc(text)}</blockquote><p>— ${esc(tafsirName(id))}, ${ayahKey}</p>`);
    showToast(inside ? 'Quoted your selection into My notes' : 'Quoted the start of the tafsir into My notes');
  };

  return (
    <section className="section">
      <details className="tafsir" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
        <summary data-testid="tafsir-toggle"><Icon name="book" size={18} /> Tafsir <span className="muted small">· {tafsirName(id)}</span></summary>
        <div className="tafsir-bar">
          <label className="sr-only" htmlFor="tafsir-pick">Tafsir</label>
          <select id="tafsir-pick" className="input small" value={id}
            onChange={(e) => setSettings({ tafsir: { ...chosen, [lang]: Number(e.target.value) } })}>
            {(['en', 'bn'] as Lang[]).map((l) => (
              <optgroup key={l} label={l === 'en' ? 'English' : 'Bengali'}>
                {TAFSIRS.filter((t) => t.lang === l).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </optgroup>
            ))}
          </select>
          <button type="button" className="btn small" onClick={quote} disabled={!state || !('html' in state) || !state.html} data-testid="quote-tafsir">
            <Icon name="quote" size={16} /> Quote into notes
          </button>
        </div>
        {!state && open && <p className="muted small">Loading…</p>}
        {state && 'error' in state && <p className="muted small">{state.error}</p>}
        {state && 'html' in state && (
          state.html
            ? <div ref={box} className={`tafsir-text ${TAFSIRS.find((t) => t.id === id)?.lang === 'bn' ? 'bn' : ''}`} data-testid="tafsir-text" dangerouslySetInnerHTML={{ __html: state.html }} />
            : <p className="muted small">This tafsir has no commentary for this ayah (it may be covered with a neighbouring ayah).</p>
        )}
        <p className="hint">Select part of the text first to quote just that. Source: Quran.com.</p>
      </details>
    </section>
  );
}

/** Every floor and note where an ayah / topic appears. */
export function AppearsIn({ entity }: { entity: string }) {
  const maps = useStore((s) => s.maps);
  const notes = useStore((s) => s.notes);
  const topics = useStore((s) => s.topics);
  const quran = useStore((s) => s.quran);
  const lang = useStore((s) => s.settings.lang);
  const current = useStore((s) => s.path[s.path.length - 1]);
  const goToMap = useStore((s) => s.goToMap);
  const jump = useStore((s) => s.jumpToEntity);
  const nameOf = useFloorName();
  const floors = floorsWith(entity, maps);
  const back = backlinks(entity, notes, topics);
  const ownFloor = maps['inner:' + entity];
  const titleOf = (key: string) => {
    if (key.startsWith('ayah:')) {
      const k = key.slice(5);
      const v = quran ? getVerse(quran, k, lang) : null;
      return v ? `${k} · ${v.chapter.name}` : k;
    }
    return topics[key.slice(key.indexOf(':') + 1)]?.name ?? 'Topic';
  };
  return (
    <section className="section" data-testid="appears-in">
      <h3>Appears in</h3>
      <ul className="appears">
        {floors.map((m) => (
          <li key={m.id}>
            <button type="button" className={`chip ${m.id === current ? 'on' : ''}`} onClick={() => goToMap(m.id, entity)} disabled={m.id === current}>
              <Icon name="layers" size={14} /> {nameOf(m.id)}{m.id === current ? ' (here)' : ''}
            </button>
          </li>
        ))}
        {ownFloor && ownFloor.nodes.length > 1 && (
          <li><button type="button" className="chip" onClick={() => goToMap(ownFloor.id, entity)}><Icon name="enter" size={14} /> its own floor ({ownFloor.nodes.length - 1})</button></li>
        )}
        {!floors.length && <li className="muted small">Not on any floor yet.</li>}
      </ul>
      {back.length > 0 && (
        <>
          <h4 className="conn-h">Linked from notes</h4>
          <ul className="appears">
            {back.map((n) => (
              <li key={n.key}><button type="button" className="chip" onClick={() => jump(n.key)}><Icon name="link" size={14} /> {titleOf(n.key)}</button></li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
