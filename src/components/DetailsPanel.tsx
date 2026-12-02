import { useEffect, useState } from 'react';
import { useCurrentMap, useStore } from '../store';
import { innerCount, useNodeLabel, useVerse } from '../hooks';
import { neighbourKeys } from '../quran/data';
import type { AyahKey, Edge, MapNode } from '../types';
import { Icon } from './Icon';
import { NoteEditor } from './NoteEditor';

export const LABEL_SUGGESTIONS = ['explains', 'leads to', 'contrasts', 'example of', 'condition for', 'result of', 'same theme'];

export function DetailsPanel() {
  const selection = useStore((s) => s.selection);
  const viewing = useStore((s) => s.viewing);
  const map = useCurrentMap();
  if (viewing) return <AyahView ayahKey={viewing} node={map.nodes.find((n) => n.kind === 'ayah' && n.ref === viewing) ?? null} />;
  if (selection?.type === 'edge') {
    const e = map.edges.find((x) => x.id === selection.id);
    return e ? <EdgeView edge={e} /> : null;
  }
  if (selection?.type === 'node') {
    const n = map.nodes.find((x) => x.id === selection.id);
    if (!n) return null;
    return n.kind === 'ayah' ? <AyahView ayahKey={n.ref} node={n} /> : <TopicView node={n} />;
  }
  return null;
}

function AyahView({ ayahKey, node }: { ayahKey: AyahKey; node: MapNode | null }) {
  const v = useVerse(ayahKey);
  const lang = useStore((s) => s.settings.lang);
  const quran = useStore((s) => s.quran);
  const selection = useStore((s) => s.selection);
  const addAyah = useStore((s) => s.addAyah);
  const view = useStore((s) => s.view);
  if (!v || !quran) return <p className="muted pad">Ayah not found.</p>;
  const { prev, next } = neighbourKeys(quran, ayahKey);
  const selectedNode = selection?.type === 'node' ? selection.id : null;

  return (
    <div className="details" data-testid="ayah-details">
      <header className="details-head">
        <div className="ref-chip">{v.key}</div>
        <div className="details-title">
          <h2>{v.chapter.name} <span className="muted">· {lang === 'bn' ? v.chapter.bn : v.chapter.en}</span></h2>
          <div className="surah-ar" lang="ar" dir="rtl">{v.chapter.ar}</div>
        </div>
      </header>
      <p className="arabic big" lang="ar" dir="rtl">{v.ar}</p>
      <p className={`translation ${lang === 'bn' ? 'bn' : ''}`} lang={lang}>{v.tr}</p>

      {node ? (
        <NodeActions node={node} />
      ) : (
        <div className="action-row">
          <button type="button" className="btn primary" onClick={() => { const id = addAyah(ayahKey); if (id) useStore.getState().select({ type: 'node', id }, { focusCamera: true }); }}>
            <Icon name="plus" size={18} /> Add to map
          </button>
          {selectedNode && (
            <button type="button" className="btn" onClick={() => addAyah(ayahKey, { linkFrom: selectedNode })}>
              <Icon name="connect" size={18} /> Add &amp; link from selected
            </button>
          )}
        </div>
      )}

      <section className="section">
        <h3>My notes</h3>
        <NoteEditor entity={`ayah:${ayahKey}`} placeholder="Write your reflections on this ayah…" />
        <p className="hint">Notes belong to the ayah, so they appear on every map where it is.</p>
      </section>

      {node && <Connections node={node} />}

      <section className="section">
        <h3>Around this ayah</h3>
        <div className="neighbours">
          {[prev, next].map((k, i) => k && <Neighbour key={k} k={k} dir={i === 0 ? 'Previous' : 'Next'} anchor={node?.id ?? null} onOpen={() => view(k)} />)}
        </div>
      </section>
    </div>
  );
}

function Neighbour({ k, dir, anchor, onOpen }: { k: AyahKey; dir: string; anchor: string | null; onOpen: () => void }) {
  const v = useVerse(k);
  const onMap = useCurrentMap().nodes.some((n) => n.kind === 'ayah' && n.ref === k);
  const addAyah = useStore((s) => s.addAyah);
  if (!v) return null;
  return (
    <div className="neighbour">
      <div className="neighbour-head">
        <span className="muted small">{dir}</span> <strong>{k}</strong>
        {onMap && <span className="tag">on map</span>}
      </div>
      <p className="arabic small-ar" lang="ar" dir="rtl">{v.ar}</p>
      <p className="translation clamp3">{v.tr}</p>
      <div className="action-row tight">
        {!onMap && <button type="button" className="btn small" onClick={() => addAyah(k, { near: anchor })}><Icon name="plus" size={16} /> Add</button>}
        {!onMap && anchor && <button type="button" className="btn small" onClick={() => addAyah(k, { linkFrom: anchor })}><Icon name="connect" size={16} /> Add &amp; link</button>}
        <button type="button" className="btn small ghost" onClick={onOpen}><Icon name="eye" size={16} /> Open</button>
      </div>
    </div>
  );
}

function TopicView({ node }: { node: MapNode }) {
  const topic = useStore((s) => s.topics[node.ref]);
  const rename = useStore((s) => s.renameTopic);
  const [name, setName] = useState(topic?.name ?? '');
  useEffect(() => setName(topic?.name ?? ''), [topic?.name, node.id]);
  return (
    <div className="details" data-testid="topic-details">
      <header className="details-head">
        <div className="ref-chip topic"><Icon name="topic" size={16} /></div>
        <div className="details-title grow">
          <label className="sr-only" htmlFor="topic-name">Topic name</label>
          <input id="topic-name" className="input title-input" value={name} onChange={(e) => setName(e.target.value)}
            onBlur={() => name.trim() && name !== topic?.name && rename(node.ref, name)}
            onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} maxLength={80} data-testid="topic-name" />
          <span className="muted small">Topic · tap the name to rename</span>
        </div>
      </header>
      <NodeActions node={node} />
      <section className="section">
        <h3>My notes</h3>
        <NoteEditor entity={`topic:${node.ref}`} placeholder="Notes about this topic…" />
      </section>
      <Connections node={node} />
    </div>
  );
}

function NodeActions({ node }: { node: MapNode }) {
  const s = useStore.getState();
  const maps = useStore((st) => st.maps);
  const focusHops = useStore((st) => st.settings.focusHops);
  const inner = innerCount(maps, node);
  const map = useCurrentMap();
  const hasChildren = map.edges.some((e) => e.from === node.id);
  return (
    <div className="node-actions" role="group" aria-label="Node actions">
      <button type="button" className="tile accent" onClick={() => s.openPanel('search')} data-testid="btn-find-link">
        <Icon name="search" /><span>Find &amp; link</span>
      </button>
      <button type="button" className="tile" onClick={() => s.startConnect(node.id)} data-testid="btn-connect">
        <Icon name="connect" /><span>Connect</span>
      </button>
      <button type="button" className="tile" onClick={() => s.openInside(node.id)} data-testid="btn-open-inside">
        <Icon name="enter" /><span>Open inside{inner ? ` (${inner})` : ''}</span>
      </button>
      <button type="button" className={`tile ${focusHops ? 'on' : ''}`} onClick={() => { s.setSettings({ focusHops: focusHops ? 0 : 1 }); s.camera('focus', node.id); }}>
        <Icon name="focus" /><span>{focusHops ? 'Unfocus' : 'Focus'}</span>
      </button>
      <button type="button" className="tile" onClick={() => s.startPathMode(node.id)}>
        <Icon name="route" /><span>Path to…</span>
      </button>
      <button type="button" className="tile" onClick={() => s.setPinned(node.id, !node.pinned)} data-testid="btn-pin">
        <Icon name={node.pinned ? 'unpin' : 'pin'} /><span>{node.pinned ? 'Unpin' : 'Pin'}</span>
      </button>
      {(hasChildren || node.collapsed) && (
        <button type="button" className={`tile ${node.collapsed ? 'on' : ''}`} onClick={() => s.toggleCollapse(node.id)}>
          <Icon name={node.collapsed ? 'expand' : 'collapse'} /><span>{node.collapsed ? 'Expand' : 'Collapse'}</span>
        </button>
      )}
      <button type="button" className="tile danger" onClick={() => s.removeNode(node.id)} data-testid="btn-remove">
        <Icon name="trash" /><span>Remove</span>
      </button>
    </div>
  );
}

function Connections({ node }: { node: MapNode }) {
  const map = useCurrentMap();
  const out = map.edges.filter((e) => e.from === node.id);
  const inc = map.edges.filter((e) => e.to === node.id);
  return (
    <section className="section" data-testid="connections">
      <h3>Connections</h3>
      <h4 className="conn-h">Leads to →</h4>
      {out.length ? <ul className="conn-list">{out.map((e) => <ConnRow key={e.id} edge={e} other={e.to} dir="out" />)}</ul> : <p className="muted small">No outgoing arrows yet. Use Connect.</p>}
      <h4 className="conn-h">← Comes from</h4>
      {inc.length ? <ul className="conn-list">{inc.map((e) => <ConnRow key={e.id} edge={e} other={e.from} dir="in" />)}</ul> : <p className="muted small">Nothing points here yet.</p>}
    </section>
  );
}

function ConnRow({ edge, other, dir }: { edge: Edge; other: string; dir: 'in' | 'out' }) {
  const map = useCurrentMap();
  const n = map.nodes.find((x) => x.id === other);
  const label = useNodeLabel();
  const setLabel = useStore((s) => s.setEdgeLabel);
  const removeEdge = useStore((s) => s.removeEdge);
  const select = useStore((s) => s.select);
  const [v, setV] = useState(edge.label ?? '');
  useEffect(() => setV(edge.label ?? ''), [edge.label]);
  if (!n) return null;
  return (
    <li className="conn-row">
      <button type="button" className="conn-jump" onClick={() => select({ type: 'node', id: n.id }, { focusCamera: true })}>
        <span className="muted">{dir === 'out' ? '→' : '←'}</span>
        <span className={n.kind === 'topic' ? 'topic-name' : 'ref'}>{label(n)}</span>
      </button>
      <input className="input small" placeholder="label" value={v} list="label-suggestions" aria-label={`Arrow label for ${label(n)}`}
        onChange={(e) => setV(e.target.value)} onBlur={() => v !== (edge.label ?? '') && setLabel(edge.id, v)}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} maxLength={40} />
      <button type="button" className="icon-btn small" onClick={() => removeEdge(edge.id)} aria-label="Remove arrow" title="Remove arrow"><Icon name="trash" size={18} /></button>
    </li>
  );
}

function EdgeView({ edge }: { edge: Edge }) {
  const map = useCurrentMap();
  const label = useNodeLabel();
  const a = map.nodes.find((n) => n.id === edge.from)!;
  const b = map.nodes.find((n) => n.id === edge.to)!;
  const setLabel = useStore((s) => s.setEdgeLabel);
  const removeEdge = useStore((s) => s.removeEdge);
  const select = useStore((s) => s.select);
  const addEdge = useStore((s) => s.addEdge);
  const [v, setV] = useState(edge.label ?? '');
  useEffect(() => setV(edge.label ?? ''), [edge.id, edge.label]);
  const reverse = map.edges.find((e) => e.from === edge.to && e.to === edge.from);
  if (!a || !b) return null;
  const commit = (val: string) => { setV(val); setLabel(edge.id, val); };
  return (
    <div className="details" data-testid="edge-details">
      <header className="details-head">
        <div className="ref-chip"><Icon name="connect" size={16} /></div>
        <div className="details-title grow">
          <h2 className="edge-title">
            <button type="button" className="link" onClick={() => select({ type: 'node', id: a.id }, { focusCamera: true })}>{label(a)}</button>
            <span className="muted"> → </span>
            <button type="button" className="link" onClick={() => select({ type: 'node', id: b.id }, { focusCamera: true })}>{label(b)}</button>
          </h2>
          <span className="muted small">Arrow</span>
        </div>
      </header>
      <section className="section">
        <label className="field-label" htmlFor="edge-label">Label</label>
        <input id="edge-label" className="input" value={v} placeholder="e.g. explains" maxLength={40} data-testid="edge-label"
          onChange={(e) => setV(e.target.value)} onBlur={() => v !== (edge.label ?? '') && setLabel(edge.id, v)}
          onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
        <div className="chips">
          {LABEL_SUGGESTIONS.map((l) => (
            <button type="button" key={l} className={`chip ${v === l ? 'on' : ''}`} onClick={() => commit(l)}>{l}</button>
          ))}
          {edge.label && <button type="button" className="chip" onClick={() => commit('')}>clear label</button>}
        </div>
      </section>
      <div className="action-row">
        {!reverse && (
          <button type="button" className="btn" onClick={() => addEdge(edge.to, edge.from)}>
            <Icon name="connect" size={18} /> Add reverse arrow
          </button>
        )}
        <button type="button" className="btn danger" onClick={() => removeEdge(edge.id)} data-testid="btn-remove-edge">
          <Icon name="trash" size={18} /> Remove arrow
        </button>
      </div>
    </div>
  );
}

export function LabelSuggestions() {
  return (
    <datalist id="label-suggestions">
      {LABEL_SUGGESTIONS.map((l) => <option key={l} value={l} />)}
    </datalist>
  );
}

