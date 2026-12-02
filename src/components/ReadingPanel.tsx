import { useMemo } from 'react';
import { useCurrentMap, useStore } from '../store';
import { getVerse } from '../quran/data';
import { entityKey, KIND_LABEL, type Edge, type MapNode } from '../types';
import { Icon } from './Icon';

interface Item { node: MapNode; depth: number; via: Edge | null; viaReversed: boolean }

/** Turn a branch (from a node) or a highlighted path into an ordered study. */
export function ReadingPanel() {
  const reading = useStore((s) => s.reading);
  const map = useCurrentMap();
  const topics = useStore((s) => s.topics);
  const notes = useStore((s) => s.notes);
  const quran = useStore((s) => s.quran);
  const lang = useStore((s) => s.settings.lang);
  const types = useStore((s) => s.settings.relationTypes);
  const select = useStore((s) => s.select);
  const toast = useStore((s) => s.showToast);

  const items = useMemo<Item[]>(() => {
    if (!reading) return [];
    const byId = new Map(map.nodes.map((n) => [n.id, n]));
    if ('path' in reading) {
      return reading.path.map((id, i) => {
        const prev = reading.path[i - 1];
        const e = prev ? map.edges.find((x) => (x.from === prev && x.to === id) || (x.from === id && x.to === prev)) ?? null : null;
        return { node: byId.get(id)!, depth: 0, via: e, viaReversed: !!e && e.from === id };
      }).filter((x) => x.node);
    }
    // Depth-first along arrows, in the order you drew them.
    const out: Item[] = [];
    const seen = new Set<string>();
    const walk = (id: string, depth: number, via: Edge | null) => {
      const n = byId.get(id);
      if (!n || seen.has(id)) return;
      seen.add(id);
      out.push({ node: n, depth, via, viaReversed: false });
      for (const e of map.edges.filter((x) => x.from === id)) walk(e.to, Math.min(depth + 1, 6), e);
    };
    walk(reading.from, 0, null);
    return out;
  }, [reading, map]);

  if (!reading || !items.length) return <p className="muted pad">Nothing to read yet. Open a node and tap Read, or highlight a path.</p>;

  const nameOf = (n: MapNode) => (n.kind === 'ayah' ? n.ref : topics[n.ref]?.name ?? KIND_LABEL[n.kind]);
  const relation = (e: Edge | null) => {
    if (!e) return '';
    const t = types.find((x) => x.id === e.type);
    return [t?.name, e.label].filter(Boolean).join(' · ') || 'leads to';
  };
  const title = 'path' in reading ? `Path: ${nameOf(items[0].node)} → ${nameOf(items[items.length - 1].node)}` : nameOf(items[0].node);

  const markdown = () => {
    const lines = [`# ${title}`, ''];
    for (const it of items) {
      const n = it.node;
      const ind = '#'.repeat(Math.min(2 + it.depth, 6));
      if (it.via) lines.push(`*${it.viaReversed ? '← ' : '→ '}${relation(it.via)}*`, '');
      if (n.kind === 'ayah' && quran) {
        const v = getVerse(quran, n.ref, lang)!;
        lines.push(`${ind} ${n.ref} · ${v.chapter.name}`, '', `> ${v.ar}`, '>', `> ${v.tr}`, '');
      } else {
        const t = topics[n.ref];
        lines.push(`${ind} ${KIND_LABEL[n.kind]}: ${t?.name ?? ''}`, '');
        if (t?.reference) lines.push(`Reference: ${t.reference}${t.url ? ` (${t.url})` : ''}`, '');
      }
      const note = notes[entityKey(n)];
      if (note?.text) lines.push(note.text, '');
    }
    lines.push('---', 'Made with Ayah Map. Quran text and translation: Quran.com.');
    return lines.join('\n');
  };

  const copy = async () => {
    try { await navigator.clipboard.writeText(markdown()); toast('Copied as Markdown'); }
    catch { toast('Copying is blocked here; use Download instead'); }
  };
  const download = () => {
    const blob = new Blob([markdown()], { type: 'text/markdown' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'reading'}.md`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  return (
    <article className="reading" data-testid="reading-panel">
      <div className="reading-actions no-print">
        <button type="button" className="btn small" onClick={copy}><Icon name="copy" size={16} /> Copy Markdown</button>
        <button type="button" className="btn small" onClick={download} data-testid="reading-download"><Icon name="download" size={16} /> Download .md</button>
        <button type="button" className="btn small" onClick={() => window.print()}><Icon name="print" size={16} /> Print / PDF</button>
      </div>
      <h2 className="reading-title">{title}</h2>
      <p className="muted small no-print">{items.length} item{items.length > 1 ? 's' : ''}, in the order your arrows lead.</p>
      <ol className="reading-list">
        {items.map((it, i) => {
          const n = it.node;
          const v = n.kind === 'ayah' && quran ? getVerse(quran, n.ref, lang) : null;
          const t = n.kind !== 'ayah' ? topics[n.ref] : null;
          const note = notes[entityKey(n)];
          return (
            <li key={n.id + i} className={`reading-item kind-${n.kind}`} style={{ marginInlineStart: `${it.depth * 14}px` }}>
              {it.via && <div className="reading-via">{it.viaReversed ? '← ' : '↳ '}{relation(it.via)}</div>}
              <button type="button" className="reading-head" onClick={() => select({ type: 'node', id: n.id }, { focusCamera: true })}>
                <span className={n.kind === 'ayah' ? 'ref' : 'topic-name'}>{nameOf(n)}</span>
                <span className="muted small">{v ? v.chapter.name : KIND_LABEL[n.kind]}</span>
              </button>
              {v && <p className="arabic" lang="ar" dir="rtl">{v.ar}</p>}
              {v && <p className={`translation ${lang === 'bn' ? 'bn' : ''}`}>{v.tr}</p>}
              {t?.reference && <p className="small">Reference: {t.reference}</p>}
              {note?.text && <div className="reading-note" dangerouslySetInnerHTML={{ __html: note.html }} />}
            </li>
          );
        })}
      </ol>
    </article>
  );
}
