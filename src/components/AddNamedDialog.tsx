import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { useNodeLabel } from '../hooks';
import type { MapNode, NamedKind } from '../types';

const COPY: Record<NamedKind, { title: string; placeholder: string; ok: string; type?: string }> = {
  topic: { title: 'New topic', placeholder: 'e.g. Patience, Mercy, Knowledge', ok: 'Add topic' },
  question: { title: 'New question', placeholder: 'e.g. Is knowledge always paired with awe of Allah?', ok: 'Add question' },
  source: { title: 'New source', placeholder: 'e.g. Hadith: seeking knowledge', ok: 'Add source', type: 'cites' },
};

/** Create a topic, question or source, optionally linked from the selected node. */
export function AddNamedDialog({ kind, linkFrom, onClose }: { kind: NamedKind; linkFrom: MapNode | null; onClose: () => void }) {
  const [name, setName] = useState('');
  const [reference, setReference] = useState('');
  const [url, setUrl] = useState('');
  const [link, setLink] = useState(true);
  const label = useNodeLabel();
  const ref = useRef<HTMLInputElement>(null);
  const c = COPY[kind];
  useEffect(() => { ref.current?.focus(); }, []);

  const submit = () => {
    if (!name.trim()) return;
    const s = useStore.getState();
    const id = s.addNamed(kind, name, {
      linkFrom: linkFrom && link ? linkFrom.id : null,
      reference: kind === 'source' ? reference : undefined,
      url: kind === 'source' ? url : undefined,
      type: c.type,
    });
    onClose();
    s.select({ type: 'node', id }, { focusCamera: true });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal" role="dialog" aria-modal="true" aria-label={c.title} onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
        onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <h2>{c.title}</h2>
        <label className="field-label" htmlFor="named-name">{kind === 'question' ? 'Your question' : kind === 'source' ? 'Title' : 'Name'}</label>
        {kind === 'question' ? (
          <textarea id="named-name" className="input" rows={2} value={name} onChange={(e) => setName(e.target.value)} placeholder={c.placeholder} maxLength={200}
            ref={ref as unknown as React.RefObject<HTMLTextAreaElement>} data-testid="prompt-input"
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }} />
        ) : (
          <input id="named-name" ref={ref} className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={c.placeholder} maxLength={120} data-testid="prompt-input" />
        )}
        {kind === 'source' && (
          <>
            <label className="field-label" htmlFor="named-ref">Reference</label>
            <input id="named-ref" className="input" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="e.g. Sunan Ibn Majah 224, or book + page" maxLength={200} data-testid="source-reference" />
            <label className="field-label" htmlFor="named-url">Link (optional)</label>
            <input id="named-url" className="input" type="url" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" maxLength={500} />
          </>
        )}
        {linkFrom && (
          <label className="switch-row">
            <span>Link from <strong>{label(linkFrom)}</strong></span>
            <input type="checkbox" checked={link} onChange={(e) => setLink(e.target.checked)} />
          </label>
        )}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn primary" disabled={!name.trim()} data-testid="prompt-ok">{c.ok}</button>
        </div>
      </form>
    </div>
  );
}
