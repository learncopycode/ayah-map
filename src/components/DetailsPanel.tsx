import { useEffect, useState } from 'react';
import { useCurrentMap, useStore } from '../store';
import { innerCount, useNodeLabel, useVerse } from '../hooks';
import { neighbourKeys } from '../quran/data';
import type { AyahKey, Edge, MapNode, RelationType } from '../types';
import { KIND_LABEL, entityKey } from '../types';
import { Icon } from './Icon';
import { NoteEditor } from './NoteEditor';
import { AppearsIn, TafsirSection, WordStudy } from './Study';
import { eventById, seerahKey } from '../seerah/seerah';

export const LABEL_SUGGESTIONS = ['begins with', 'a prayer for it', 'brings awe', 'raised in rank', 'same theme'];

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
    return n.kind === 'ayah' ? <AyahView ayahKey={n.ref} node={n} /> : <NamedView node={n} />;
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
      <WordStudy ayahKey={ayahKey} fallback={v.ar} />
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
        <p className="hint">Notes belong to the ayah, so they appear on every floor where it is.</p>
      </section>

      <TafsirSection ayahKey={ayahKey} />

      {node && <Connections node={node} />}

      <AppearsIn entity={`ayah:${ayahKey}`} />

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

function NamedView({ node }: { node: MapNode }) {
  const topic = useStore((s) => s.topics[node.ref]);
  const update = useStore((s) => s.updateTopic);
  const [name, setName] = useState(topic?.name ?? '');
  const [reference, setReference] = useState(topic?.reference ?? '');
  const [url, setUrl] = useState(topic?.url ?? '');
  useEffect(() => { setName(topic?.name ?? ''); setReference(topic?.reference ?? ''); setUrl(topic?.url ?? ''); }, [topic?.name, topic?.reference, topic?.url, node.id]);
  const kind = node.kind;
  const icon = kind === 'question' ? 'question' : kind === 'source' ? 'book' : 'topic';
  const entity = entityKey(node);
  const onEnter = (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); (e.target as HTMLElement).blur(); } };
  return (
    <div className="details" data-testid="topic-details" data-kind={kind}>
      <header className="details-head">
        <div className={`ref-chip ${kind}`}><Icon name={icon} size={16} /></div>
        <div className="details-title grow">
          <label className="sr-only" htmlFor="topic-name">{KIND_LABEL[kind]}</label>
          {kind === 'question' ? (
            <textarea id="topic-name" className="input title-input" rows={2} value={name} onChange={(e) => setName(e.target.value)}
              onBlur={() => name.trim() && name !== topic?.name && update(node.ref, { name })} onKeyDown={onEnter} maxLength={200} data-testid="topic-name" />
          ) : (
            <input id="topic-name" className="input title-input" value={name} onChange={(e) => setName(e.target.value)}
              onBlur={() => name.trim() && name !== topic?.name && update(node.ref, { name })} onKeyDown={onEnter} maxLength={120} data-testid="topic-name" />
          )}
          <span className="muted small">{KIND_LABEL[kind]} · tap to edit</span>
        </div>
      </header>
      {kind === 'source' && (
        <section className="section source-fields">
          <label className="field-label" htmlFor="src-ref">Reference</label>
          <input id="src-ref" className="input" value={reference} placeholder="e.g. Sahih Muslim 2699" maxLength={200}
            onChange={(e) => setReference(e.target.value)} onBlur={() => reference !== (topic?.reference ?? '') && update(node.ref, { reference })} onKeyDown={onEnter} />
          <label className="field-label" htmlFor="src-url">Link</label>
          <div className="row-gap">
            <input id="src-url" className="input" type="url" value={url} placeholder="https://…" maxLength={500}
              onChange={(e) => setUrl(e.target.value)} onBlur={() => url !== (topic?.url ?? '') && update(node.ref, { url })} onKeyDown={onEnter} />
            {topic?.url && /^https?:\/\//.test(topic.url) && <a className="btn small" href={topic.url} target="_blank" rel="noreferrer">Open</a>}
          </div>
        </section>
      )}
      {kind === 'question' && <Evidence node={node} />}
      {topic?.seerah && <SeerahLink eventId={topic.seerah} />}
      <NodeActions node={node} />
      <section className="section">
        <h3>My notes</h3>
        <NoteEditor entity={entity} placeholder={kind === 'question' ? 'Your thinking so far…' : kind === 'source' ? 'What this source says, and how it relates…' : 'Notes about this topic…'} />
      </section>
      <Connections node={node} />
      <AppearsIn entity={entity} />
    </div>
  );
}

/** A question's evidence: arrows typed "supports" or "challenges", either direction. */
/** A topic made from a Seerah event links back to its island and event note. */
function SeerahLink({ eventId }: { eventId: string }) {
  const found = eventById(eventId);
  const hasNote = useStore((s) => !!s.notes[seerahKey(eventId)]?.text);
  if (!found) return null;
  return (
    <section className="section seerah-link">
      <p className="muted small">Seerah event · {found.era.name} · {found.event.when}</p>
      <button type="button" className="btn small" onClick={() => { useStore.getState().closePanel(); useStore.getState().openSeerah(found.era.id); }} data-testid="open-in-seerah">
        <Icon name="boat" size={18} /> Open in Seerah{hasNote ? ' (has your note)' : ''}
      </button>
    </section>
  );
}

function Evidence({ node }: { node: MapNode }) {
  const map = useCurrentMap();
  const label = useNodeLabel();
  const select = useStore((s) => s.select);
  const other = (e: Edge) => map.nodes.find((n) => n.id === (e.from === node.id ? e.to : e.from));
  const touching = map.edges.filter((e) => e.from === node.id || e.to === node.id);
  const groups: [string, Edge[]][] = [
    ['For', touching.filter((e) => e.type === 'supports')],
    ['Against', touching.filter((e) => e.type === 'challenges')],
  ];
  return (
    <section className="section evidence" data-testid="evidence">
      <h3>Evidence</h3>
      <div className="evidence-cols">
        {groups.map(([title, list]) => (
          <div key={title} className={`evidence-col ${title === 'For' ? 'for' : 'against'}`}>
            <h4>{title} <span className="muted">({list.length})</span></h4>
            {list.length ? (
              <ul>
                {list.map((e) => { const n = other(e); return n ? (
                  <li key={e.id}><button type="button" className="chip" onClick={() => select({ type: 'node', id: n.id }, { focusCamera: true })}>{label(n)}</button></li>
                ) : null; })}
              </ul>
            ) : <p className="muted small">Connect an ayah and set the arrow type to “{title === 'For' ? 'supports' : 'challenges'}”.</p>}
          </div>
        ))}
      </div>
    </section>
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
      <button type="button" className="tile" onClick={() => s.openReading({ from: node.id })} data-testid="btn-read">
        <Icon name="read" /><span>Read</span>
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
  const setType = useStore((s) => s.setEdgeType);
  const types = useStore((s) => s.settings.relationTypes);
  const removeEdge = useStore((s) => s.removeEdge);
  const select = useStore((s) => s.select);
  const [v, setV] = useState(edge.label ?? '');
  useEffect(() => setV(edge.label ?? ''), [edge.label]);
  if (!n) return null;
  const t = types.find((x) => x.id === edge.type);
  return (
    <li className="conn-row">
      <button type="button" className="conn-jump" onClick={() => select({ type: 'node', id: n.id }, { focusCamera: true })}>
        <span className="muted">{dir === 'out' ? '→' : '←'}</span>
        <span className={n.kind !== 'ayah' ? 'topic-name' : 'ref'}>{label(n)}</span>
      </button>
      <div className="conn-fields">
        <select className="input small type-select" value={edge.type ?? ''} aria-label={`Arrow type for ${label(n)}`} style={t ? { borderColor: t.color } : undefined}
          onChange={(e) => setType(edge.id, e.target.value || null)}>
          <option value="">no type</option>
          {types.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
        <input className="input small" placeholder="note" value={v} list="label-suggestions" aria-label={`Arrow label for ${label(n)}`}
        onChange={(e) => setV(e.target.value)} onBlur={() => v !== (edge.label ?? '') && setLabel(edge.id, v)}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} maxLength={40} />
      </div>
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
  const setType = useStore((s) => s.setEdgeType);
  const reverseEdge = useStore((s) => s.reverseEdge);
  const types = useStore((s) => s.settings.relationTypes);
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
        <div className="field-label">Type</div>
        <div className="chips" role="radiogroup" aria-label="Arrow type" data-testid="edge-types">
          {types.map((t: RelationType) => (
            <button type="button" key={t.id} role="radio" aria-checked={edge.type === t.id} className={`chip type-chip ${edge.type === t.id ? 'on' : ''}`}
              style={{ '--type': t.color } as React.CSSProperties} onClick={() => setType(edge.id, edge.type === t.id ? null : t.id)}>
              <span className={`type-swatch ${t.dash}`} /> {t.name}
            </button>
          ))}
        </div>
        <p className="hint">Manage arrow types in Settings.</p>
        <label className="field-label" htmlFor="edge-label">Label (optional, shown with the type)</label>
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
        <button type="button" className="btn" onClick={() => reverseEdge(edge.id)}>
          <Icon name="rotate" size={18} /> Flip direction
        </button>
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

