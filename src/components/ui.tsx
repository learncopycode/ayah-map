import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useStore } from '../store';
import { Icon } from './Icon';

export function IconButton({ icon, label, onClick, active, disabled, className = '', showLabel, badge, testid }: {
  icon: string; label: string; onClick?: () => void; active?: boolean; disabled?: boolean; className?: string;
  showLabel?: boolean | string; badge?: string | number; testid?: string;
}) {
  return (
    <button type="button" className={`icon-btn ${active ? 'active' : ''} ${className}`} onClick={onClick} disabled={disabled}
      aria-label={label} title={label} aria-pressed={active === undefined ? undefined : active} data-testid={testid}>
      <Icon name={icon} />
      {showLabel && <span className="icon-btn-label">{typeof showLabel === 'string' ? showLabel : label}</span>}
      {badge !== undefined && <span className="icon-btn-badge">{badge}</span>}
    </button>
  );
}

export function Toast() {
  const toast = useStore((s) => s.toast);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!toast) return;
    setVisible(true);
    const t = setTimeout(() => setVisible(false), toast.action ? 5000 : 2400);
    return () => clearTimeout(t);
  }, [toast]);
  if (!toast) return null;
  return (
    <div className={`toast ${visible ? 'show' : ''}`} role="status" aria-live="polite">
      <span>{toast.text}</span>
      {toast.action && visible && (
        <button type="button" className="toast-action" onClick={() => { toast.action!.run(); setVisible(false); }}>{toast.action.label}</button>
      )}
    </div>
  );
}

export function ConfirmDialog() {
  const req = useStore((s) => s.confirmReq);
  const resolve = useStore((s) => s.resolveConfirm);
  const okRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (req) okRef.current?.focus(); }, [req]);
  if (!req) return null;
  return (
    <div className="modal-backdrop" onClick={() => resolve(false)}>
      <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === 'Escape') resolve(false); }}>
        <h2 id="confirm-title">{req.title}</h2>
        {req.message && <p className="muted">{req.message}</p>}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={() => resolve(false)}>Cancel</button>
          <button type="button" ref={okRef} className={`btn ${req.danger ? 'danger' : 'primary'}`} onClick={() => resolve(true)} data-testid="confirm-ok">{req.ok ?? 'OK'}</button>
        </div>
      </div>
    </div>
  );
}

export function PromptDialog({ title, placeholder, initial = '', ok = 'Save', children, onSubmit, onCancel }: {
  title: string; placeholder?: string; initial?: string; ok?: string; children?: ReactNode;
  onSubmit: (v: string) => void; onCancel: () => void;
}) {
  const [v, setV] = useState(initial);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.focus(); ref.current?.select(); }, []);
  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <form className="modal" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === 'Escape') onCancel(); }}
        onSubmit={(e) => { e.preventDefault(); if (v.trim()) onSubmit(v.trim()); }}>
        <h2>{title}</h2>
        <input ref={ref} className="input" value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholder} maxLength={80} data-testid="prompt-input" />
        {children}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onCancel}>Cancel</button>
          <button type="submit" className="btn primary" disabled={!v.trim()} data-testid="prompt-ok">{ok}</button>
        </div>
      </form>
    </div>
  );
}

export function Popover({ onClose, children, className = '' }: { onClose: () => void; children: ReactNode; className?: string }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <>
      <div className="popover-backdrop" onClick={onClose} />
      <div className={`popover ${className}`} role="menu">{children}</div>
    </>
  );
}

/** Bottom sheet on phones, right sidebar on desktop (pure CSS switch). */
export function Sheet({ children, onClose, label, expanded, onToggleExpand }: {
  children: ReactNode; onClose: () => void; label: string; expanded: boolean; onToggleExpand: () => void;
}) {
  const [drag, setDrag] = useState(0);
  const start = useRef<number | null>(null);
  return (
    <aside className={`sheet ${expanded ? 'expanded' : ''}`} aria-label={label} style={drag ? { transform: `translateY(${Math.max(drag, -60)}px)`, transition: 'none' } : undefined}>
      <div className="sheet-handle-row"
        onPointerDown={(e) => { if ((e.target as HTMLElement).closest('button')) return; start.current = e.clientY; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); }}
        onPointerMove={(e) => { if (start.current !== null) setDrag(e.clientY - start.current); }}
        onPointerUp={() => {
          if (start.current === null) return;
          const d = drag;
          start.current = null;
          setDrag(0);
          if (d > 90) onClose();
          else if (d < -40 && !expanded) onToggleExpand();
          else if (d > 30 && expanded) onToggleExpand();
          else if (Math.abs(d) < 5) onToggleExpand();
        }}
        onPointerCancel={() => { start.current = null; setDrag(0); }}>
        <span className="sheet-handle" aria-hidden="true" />
        <button type="button" className="sheet-expand" onClick={(e) => { e.stopPropagation(); onToggleExpand(); }} aria-label={expanded ? 'Shrink panel' : 'Expand panel'}>
          <Icon name={expanded ? 'chevronD' : 'chevronU'} size={18} />
        </button>
        <button type="button" className="sheet-close" onClick={(e) => { e.stopPropagation(); onClose(); }} aria-label="Close panel" data-testid="sheet-close">
          <Icon name="close" size={20} />
        </button>
      </div>
      <div className="sheet-body">{children}</div>
    </aside>
  );
}
