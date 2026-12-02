import { useEffect, useRef, useState } from 'react';
import { useCurrentMap, useStore } from '../store';
import { useNodeLabel } from '../hooks';
import { IconButton, Popover, PromptDialog } from './ui';
import { Icon } from './Icon';

/** Breadcrumb + global buttons. */
export function TopBar() {
  const path = useStore((s) => s.path);
  const maps = useStore((s) => s.maps);
  const topics = useStore((s) => s.topics);
  const goToDepth = useStore((s) => s.goToDepth);
  const openPanel = useStore((s) => s.openPanel);
  const panel = useStore((s) => s.panel);
  const undo = useStore((s) => s.undo[s.path[s.path.length - 1]]?.length ?? 0);
  const redo = useStore((s) => s.redo[s.path[s.path.length - 1]]?.length ?? 0);
  const doUndo = useStore((s) => s.doUndo);
  const doRedo = useStore((s) => s.doRedo);
  const crumbs = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const el = crumbs.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [path]);

  const nameOf = (id: string) => {
    if (id === 'root') return 'Home';
    const owner = maps[id]?.owner ?? id.replace(/^inner:/, '');
    if (owner.startsWith('topic:')) return topics[owner.slice(6)]?.name ?? 'Topic';
    return owner.replace(/^ayah:/, '');
  };

  return (
    <header className="topbar">
      <nav aria-label="Breadcrumb" className="crumbs-wrap">
        <ol className="crumbs" ref={crumbs} data-testid="breadcrumb">
          {path.map((id, i) => (
            <li key={id}>
              {i > 0 && <span className="crumb-sep" aria-hidden="true">›</span>}
              {i < path.length - 1 ? (
                <button type="button" className="crumb" onClick={() => goToDepth(i)}>
                  {i === 0 && <Icon name="home" size={16} />} {nameOf(id)}
                </button>
              ) : (
                <span className="crumb current" aria-current="page">{i === 0 && <Icon name="home" size={16} />} {nameOf(id)}</span>
              )}
            </li>
          ))}
        </ol>
      </nav>
      <div className="topbar-actions">
        <IconButton icon="undo" label="Undo" onClick={doUndo} disabled={!undo} testid="undo" />
        <IconButton icon="redo" label="Redo" onClick={doRedo} disabled={!redo} testid="redo" />
        <IconButton icon="notes" label="My Notes" onClick={() => openPanel(panel === 'notes' ? 'none' : 'notes')} active={panel === 'notes'} testid="open-notes" />
        <IconButton icon="menu" label="Settings and backup" onClick={() => openPanel(panel === 'menu' ? 'none' : 'menu')} active={panel === 'menu'} testid="open-menu" />
      </div>
    </header>
  );
}

/** Zoom / reset / rotate / 2D-3D. */
export function ViewControls() {
  const camera = useStore((s) => s.camera);
  const autoRotate = useStore((s) => s.autoRotate);
  const view = useStore((s) => s.settings.view);
  const setSettings = useStore((s) => s.setSettings);
  return (
    <div className="view-controls" role="toolbar" aria-label="View">
      <IconButton icon="zoomIn" label="Zoom in" onClick={() => camera('zoomIn')} testid="zoom-in" />
      <IconButton icon="zoomOut" label="Zoom out" onClick={() => camera('zoomOut')} testid="zoom-out" />
      <IconButton icon="reset" label="Reset view" onClick={() => camera('reset')} testid="reset-view" />
      <IconButton icon="rotate" label="Auto-rotate" active={autoRotate} disabled={view === '2d'}
        onClick={() => useStore.setState({ autoRotate: !autoRotate })} testid="auto-rotate" />
      <button type="button" className="icon-btn view-toggle" onClick={() => setSettings({ view: view === '3d' ? '2d' : '3d' })}
        aria-label={view === '3d' ? 'Switch to flat 2D view' : 'Switch to 3D view'} title={view === '3d' ? 'Switch to flat 2D view' : 'Switch to 3D view'} data-testid="view-toggle">
        <span className="view-toggle-text">{view === '3d' ? '3D' : '2D'}</span>
      </button>
    </div>
  );
}

/** Main actions at the bottom. */
export function BottomBar() {
  const s = useStore.getState();
  const panel = useStore((st) => st.panel);
  const selection = useStore((st) => st.selection);
  const connectFrom = useStore((st) => st.connectFrom);
  const focusHops = useStore((st) => st.settings.focusHops);
  const showAllLabels = useStore((st) => st.settings.showAllLabels);
  const topicFilter = useStore((st) => st.topicFilter);
  const map = useCurrentMap();
  const label = useNodeLabel();
  const [pop, setPop] = useState<null | 'arrange' | 'filter'>(null);
  const [newTopic, setNewTopic] = useState(false);
  const [linkNew, setLinkNew] = useState(true);
  const selNode = selection?.type === 'node' ? map.nodes.find((n) => n.id === selection.id) : undefined;
  const topicsOnMap = map.nodes.filter((n) => n.kind === 'topic');

  return (
    <>
      <nav className="bottombar" aria-label="Map actions">
        <IconButton icon="search" label="Search" showLabel active={panel === 'search'} onClick={() => s.openPanel(panel === 'search' ? 'none' : 'search')} testid="open-search" />
        <IconButton icon="plus" label="Topic" showLabel onClick={() => setNewTopic(true)} testid="add-topic" />
        <IconButton icon="connect" label="Connect" showLabel active={!!connectFrom} disabled={!selNode && !connectFrom}
          onClick={() => (connectFrom ? s.cancelModes() : selNode && s.startConnect(selNode.id))} testid="connect" />
        <IconButton icon="arrange" label="Arrange" showLabel onClick={() => setPop(pop === 'arrange' ? null : 'arrange')} testid="arrange" />
        <IconButton icon="focus" label="Focus" showLabel={focusHops ? `Focus ${focusHops}` : 'Focus'} active={focusHops > 0}
          onClick={() => {
            const next = ((focusHops + 1) % 3) as 0 | 1 | 2;
            s.setSettings({ focusHops: next });
            if (next && !selNode) s.showToast('Focus is on: select a node to focus on it');
            else if (next) s.showToast(`Showing nodes within ${next} hop${next > 1 ? 's' : ''}`);
          }} testid="focus" />
        <IconButton icon="filter" label="Filter" showLabel active={!!topicFilter} onClick={() => setPop(pop === 'filter' ? null : 'filter')} testid="filter" />
        <IconButton icon="labels" label="Labels" showLabel active={showAllLabels} onClick={() => s.setSettings({ showAllLabels: !showAllLabels })} testid="labels" />
      </nav>

      {pop === 'arrange' && (
        <Popover onClose={() => setPop(null)} className="pop-arrange">
          <button type="button" className="menu-item" onClick={() => { s.arrange(false); setPop(null); }} data-testid="arrange-run">
            <Icon name="arrange" size={18} /> <span><strong>Arrange</strong><small>Re-run the layout, pinned nodes stay put</small></span>
          </button>
          <button type="button" className="menu-item" onClick={async () => {
            setPop(null);
            if (await s.confirm({ title: 'Unpin all and arrange?', message: 'Every node is unpinned and the whole map is laid out again. You can undo this.', ok: 'Unpin all' })) s.arrange(true);
          }} data-testid="arrange-unpin">
            <Icon name="unpin" size={18} /> <span><strong>Unpin all &amp; arrange</strong><small>Start the layout fresh</small></span>
          </button>
        </Popover>
      )}

      {pop === 'filter' && (
        <Popover onClose={() => setPop(null)} className="pop-filter">
          <div className="menu-title">Show only what a topic reaches</div>
          <button type="button" className={`menu-item ${!topicFilter ? 'on' : ''}`} onClick={() => { useStore.setState({ topicFilter: null }); setPop(null); }}>
            <span className="dot all" /> <span>Everything</span>
          </button>
          {topicsOnMap.length === 0 && <p className="muted small pad">No topics on this map yet.</p>}
          {topicsOnMap.map((t) => (
            <button type="button" key={t.id} className={`menu-item ${topicFilter === t.id ? 'on' : ''}`}
              onClick={() => { useStore.setState({ topicFilter: t.id }); setPop(null); s.camera('reset'); }}>
              <span className="dot" style={{ background: '#e9c46a' }} /> <span>{label(t)}</span>
            </button>
          ))}
        </Popover>
      )}

      {newTopic && (
        <PromptDialog title="New topic" placeholder="e.g. Patience, Mercy, Knowledge" ok="Add topic"
          onCancel={() => setNewTopic(false)}
          onSubmit={(name) => {
            const id = s.addTopic(name, { linkFrom: selNode && linkNew ? selNode.id : null });
            setNewTopic(false);
            s.select({ type: 'node', id }, { focusCamera: true });
          }}>
          {selNode && (
            <label className="switch-row">
              <span>Link from <strong>{label(selNode)}</strong></span>
              <input type="checkbox" checked={linkNew} onChange={(e) => setLinkNew(e.target.checked)} />
            </label>
          )}
        </PromptDialog>
      )}
    </>
  );
}

export function ModeBanner() {
  const connectFrom = useStore((s) => s.connectFrom);
  const pathFrom = useStore((s) => s.pathFrom);
  const pathHighlight = useStore((s) => s.pathHighlight);
  const topicFilter = useStore((s) => s.topicFilter);
  const map = useCurrentMap();
  const label = useNodeLabel();
  const cancel = useStore((s) => s.cancelModes);
  const from = connectFrom ?? pathFrom;
  const n = from ? map.nodes.find((x) => x.id === from) : null;
  const filterNode = topicFilter ? map.nodes.find((x) => x.id === topicFilter) : null;

  if (n) {
    return (
      <div className="mode-banner" role="status" data-testid="mode-banner">
        <span>{connectFrom ? 'Tap a node to draw an arrow from ' : 'Tap a node to show the path from '}<strong>{label(n)}</strong></span>
        <button type="button" className="btn small" onClick={cancel}>Cancel</button>
      </div>
    );
  }
  if (pathHighlight && pathHighlight.edges.length) {
    return (
      <div className="mode-banner" role="status">
        <span>Path highlighted: {pathHighlight.edges.length} step{pathHighlight.edges.length > 1 ? 's' : ''}</span>
        <button type="button" className="btn small" onClick={() => useStore.setState({ pathHighlight: null })}>Clear</button>
      </div>
    );
  }
  if (filterNode) {
    return (
      <div className="mode-banner" role="status">
        <span>Showing what <strong>{label(filterNode)}</strong> reaches</span>
        <button type="button" className="btn small" onClick={() => useStore.setState({ topicFilter: null })}>Show all</button>
      </div>
    );
  }
  return null;
}

export function Legend({ items }: { items: { id: string; name: string; color: string }[] }) {
  const [open, setOpen] = useState(true);
  const select = useStore((s) => s.select);
  if (!items.length) return null;
  return (
    <div className={`legend ${open ? 'open' : ''}`}>
      <button type="button" className="legend-toggle" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="dot topic" /> Topics <Icon name={open ? 'chevronU' : 'chevronD'} size={14} />
      </button>
      {open && (
        <ul>
          {items.map((i) => (
            <li key={i.id}>
              <button type="button" onClick={() => select({ type: 'node', id: i.id }, { focusCamera: true })}>
                <span className="dot" style={{ background: i.color }} /> {i.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function EmptyHint() {
  const map = useCurrentMap();
  const openPanel = useStore((s) => s.openPanel);
  const onboarded = useStore((s) => s.settings.onboarded);
  if (!onboarded || map.nodes.length > 1 || (map.id === 'root' && map.nodes.length === 1)) return null;
  const inner = map.id !== 'root';
  return (
    <div className="empty-hint">
      <p>{inner ? 'This is the inner map of this node. Build around it the same way.' : 'Your map is empty.'}</p>
      <p className="muted small">Add a <strong>Topic</strong>, or <button type="button" className="link" onClick={() => openPanel('search')}>search for ayahs</button> to add.</p>
    </div>
  );
}

