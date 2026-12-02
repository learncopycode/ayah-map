import { memo, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useCurrentMap, useStore } from '../store';
import { search, highlight } from '../quran/search';
import { getVerse } from '../quran/data';
import { useNodeLabel } from '../hooks';
import type { AyahKey } from '../types';
import { Icon } from './Icon';

const PAGE = 25;
const EXAMPLES = ['knowledge', '2:255', '2:255-257', 'Baqarah', 'رب زدني علما', 'mercy forgive'];

export function SearchPanel() {
  const [q, setQ] = useState(() => sessionStorageGet('ayahmap.search') ?? '');
  const dq = useDeferredValue(q);
  const [limit, setLimit] = useState(PAGE);
  const quran = useStore((s) => s.quran);
  const lang = useStore((s) => s.settings.lang);
  const selection = useStore((s) => s.selection);
  const map = useCurrentMap();
  const label = useNodeLabel();
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => { input.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => { setLimit(PAGE); sessionStorageSet('ayahmap.search', q); }, [q]);

  const result = useMemo(() => (quran ? search(quran, dq, lang) : null), [quran, dq, lang]);
  const onMap = useMemo(() => new Set(map.nodes.filter((n) => n.kind === 'ayah').map((n) => n.ref)), [map]);
  const selNode = selection?.type === 'node' ? map.nodes.find((n) => n.id === selection.id) : undefined;

  return (
    <div className="search" data-testid="search-panel">
      <div className="search-box">
        <Icon name="search" size={20} />
        <input ref={input} className="search-input" type="search" value={q} onChange={(e) => setQ(e.target.value)}
          placeholder={lang === 'bn' ? 'Words, Arabic, 2:255, Baqarah…' : 'Words, Arabic, 2:255, Baqarah…'}
          aria-label="Search ayahs" enterKeyHint="search" autoComplete="off" spellCheck={false} data-testid="search-input" />
        {q && <button type="button" className="icon-btn small" onClick={() => { setQ(''); input.current?.focus(); }} aria-label="Clear search"><Icon name="close" size={18} /></button>}
      </div>
      {selNode && (
        <p className="link-from">Linking from <strong className={selNode.kind === 'topic' ? 'topic-name' : 'ref'}>{label(selNode)}</strong> — use “Add &amp; link”.</p>
      )}

      {!result || result.kind === 'empty' ? (
        <div className="search-help">
          <p className="muted">Search the {lang === 'bn' ? 'Bengali' : 'English'} translation (all words must match), Arabic text (diacritics ignored), or a reference.</p>
          <div className="chips">
            {EXAMPLES.map((e) => <button type="button" key={e} className="chip" onClick={() => setQ(e)} lang={/[؀-ۿ]/.test(e) ? 'ar' : undefined}>{e}</button>)}
          </div>
        </div>
      ) : (
        <>
          <p className="result-count" aria-live="polite" data-testid="result-count">
            {result.error ?? `${result.keys.length.toLocaleString()} ayah${result.keys.length === 1 ? '' : 's'}`}
            {result.note && <> · {result.note}</>}
          </p>
          <ul className="results">
            {result.keys.slice(0, limit).map((k) => (
              <ResultCard key={k} k={k} terms={result.terms} onMap={onMap.has(k)} linkFrom={selNode?.id ?? null} linkFromLabel={selNode ? label(selNode) : ''} />
            ))}
          </ul>
          {result.keys.length > limit && (
            <button type="button" className="btn wide" onClick={() => setLimit((l) => l + PAGE * 2)}>Show more ({result.keys.length - limit} left)</button>
          )}
        </>
      )}
    </div>
  );
}

const ResultCard = memo(function ResultCard({ k, terms, onMap, linkFrom, linkFromLabel }: { k: AyahKey; terms: string[]; onMap: boolean; linkFrom: string | null; linkFromLabel: string }) {
  const quran = useStore((s) => s.quran)!;
  const lang = useStore((s) => s.settings.lang);
  const addAyah = useStore((s) => s.addAyah);
  const view = useStore((s) => s.view);
  const v = getVerse(quran, k, lang)!;
  const segs = highlight(v.tr, terms);
  return (
    <li className={`result ${onMap ? 'on-map' : ''}`} data-testid={`result-${k}`}>
      <div className="result-head">
        <strong className="ref">{k}</strong>
        <span className="muted small">{v.chapter.name}</span>
        <span className="surah-ar small" lang="ar" dir="rtl">{v.chapter.ar}</span>
        {onMap && <span className="tag" data-testid="on-map">✓ on map</span>}
      </div>
      <p className="arabic" lang="ar" dir="rtl">{v.ar}</p>
      <p className={`translation ${lang === 'bn' ? 'bn' : ''}`} lang={lang}>
        {segs.map((s, i) => (s.hit ? <mark key={i}>{s.text}</mark> : <span key={i}>{s.text}</span>))}
      </p>
      <div className="action-row tight">
        <button type="button" className="btn small primary" onClick={() => addAyah(k)} disabled={onMap} data-testid="add-to-map">
          <Icon name="plus" size={16} /> {onMap ? 'Added' : 'Add to map'}
        </button>
        <button type="button" className="btn small" onClick={() => addAyah(k, { linkFrom })} disabled={!linkFrom}
          title={linkFrom ? `Add and draw an arrow from ${linkFromLabel}` : 'Select a node on the map first'} data-testid="add-link">
          <Icon name="connect" size={16} /> Add &amp; link from selected
        </button>
        <button type="button" className="btn small ghost" onClick={() => view(k)} data-testid="open-ayah">
          <Icon name="eye" size={16} /> Open
        </button>
      </div>
    </li>
  );
});

function sessionStorageGet(k: string) {
  try { return sessionStorage.getItem(k); } catch { return null; }
}
function sessionStorageSet(k: string, v: string) {
  try { sessionStorage.setItem(k, v); } catch { /* ignore */ }
}
