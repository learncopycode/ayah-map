import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { Icon } from './Icon';
import { timeAgo } from '../util';

/** Rich-ish note editor (bold, italic, lists) that autosaves. */
export function NoteEditor({ entity, placeholder }: { entity: string; placeholder: string }) {
  const note = useStore((s) => s.notes[entity]);
  const setNote = useStore((s) => s.setNote);
  const ref = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [empty, setEmpty] = useState(!note?.text);

  // Load content when the entity changes (not on every save, to keep the caret).
  useEffect(() => {
    if (ref.current) ref.current.innerHTML = useStore.getState().notes[entity]?.html ?? '';
    setEmpty(!useStore.getState().notes[entity]?.text);
    setStatus('idle');
    return () => {
      // flush pending edit for the previous entity
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
        if (ref.current) setNote(entity, ref.current.innerHTML);
      }
    };
  }, [entity, setNote]);

  const save = () => {
    if (!ref.current) return;
    setEmpty(!ref.current.textContent?.trim());
    setStatus('saving');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      if (ref.current) setNote(entity, ref.current.innerHTML);
      setStatus('saved');
    }, 500);
  };

  const cmd = (c: string) => {
    ref.current?.focus();
    document.execCommand(c);
    save();
  };

  return (
    <div className="note-editor">
      <div className="note-toolbar" role="toolbar" aria-label="Formatting">
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => cmd('bold')} aria-label="Bold" title="Bold"><Icon name="bold" size={18} /></button>
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => cmd('italic')} aria-label="Italic" title="Italic"><Icon name="italic" size={18} /></button>
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => cmd('insertUnorderedList')} aria-label="Bulleted list" title="Bulleted list"><Icon name="list" size={18} /></button>
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => cmd('insertOrderedList')} aria-label="Numbered list" title="Numbered list"><Icon name="olist" size={18} /></button>
        <span className="note-status" aria-live="polite">
          {status === 'saving' ? 'Saving…' : status === 'saved' ? 'Saved' : note ? `Edited ${timeAgo(note.updatedAt)}` : ''}
        </span>
      </div>
      <div
        ref={ref}
        className={`note-area ${empty ? 'empty' : ''}`}
        contentEditable
        role="textbox"
        aria-multiline="true"
        aria-label="My notes"
        data-placeholder={placeholder}
        data-testid="note-area"
        onInput={save}
        onBlur={() => {
          if (timer.current) { clearTimeout(timer.current); timer.current = null; if (ref.current) setNote(entity, ref.current.innerHTML); setStatus('saved'); }
        }}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') { e.preventDefault(); cmd('bold'); }
          if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'i') { e.preventDefault(); cmd('italic'); }
        }}
        suppressContentEditableWarning
      />
    </div>
  );
}
