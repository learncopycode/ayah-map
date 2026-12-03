import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { getVerse } from '../quran/data';
import { foldKeepLength } from '../quran/search';
import { timeAgo } from '../util';
import { Icon } from './Icon';
import { eventById } from '../seerah/seerah';

export function NotesPanel() {
  const notes = useStore((s) => s.notes);
  const topics = useStore((s) => s.topics);
  const quran = useStore((s) => s.quran);
  const lang = useStore((s) => s.settings.lang);
  const jump = useStore((s) => s.jumpToEntity);
  const [q, setQ] = useState('');

  const items = useMemo(() => {
    const list = Object.values(notes).filter((n) => !n.deleted && n.text.trim()).map((n) => {
      let title = n.key, sub = '', kind: 'ayah' | 'topic' = 'ayah';
      if (n.key.startsWith('ayah:')) {
        const k = n.key.slice(5);
        const v = quran ? getVerse(quran, k, lang) : null;
        title = k;
        sub = v ? v.chapter.name : '';
      } else if (n.key.startsWith('seerah:')) {
        kind = 'topic';
        const ev = eventById(n.key.slice(7));
        title = ev?.event.title ?? 'Seerah event';
        sub = ev ? `Seerah · ${ev.era.name}` : 'Seerah';
      } else {
        kind = 'topic';
        title = topics[n.key.slice(6)]?.name ?? 'Topic';
        sub = 'Topic';
      }
      return { ...n, title, sub, kind };
    });
    const terms = foldKeepLength(q.trim()).split(/\s+/).filter(Boolean);
    const filtered = terms.length
      ? list.filter((n) => { const hay = foldKeepLength(`${n.title} ${n.sub} ${n.text}`); return terms.every((t) => hay.includes(t)); })
      : list;
    return filtered.sort((a, b) => b.updatedAt - a.updatedAt);
  }, [notes, topics, quran, lang, q]);

  return (
    <div className="notes-screen" data-testid="notes-panel">
      <h2 className="panel-title">My Notes</h2>
      <div className="search-box">
        <Icon name="search" size={20} />
        <input className="search-input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your notes" aria-label="Search notes" />
      </div>
      {!items.length && <p className="muted pad">{q ? 'No notes match.' : 'No notes yet. Open an ayah or topic and write in “My notes”.'}</p>}
      <ul className="note-list">
        {items.map((n) => (
          <li key={n.key}>
            <button type="button" className="note-item" onClick={() => jump(n.key)}>
              <div className="note-item-head">
                <strong className={n.kind === 'topic' ? 'topic-name' : 'ref'}>{n.title}</strong>
                <span className="muted small">{n.sub}</span>
                <span className="muted small push">{timeAgo(n.updatedAt)}</span>
              </div>
              <p className="clamp3">{n.text}</p>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
