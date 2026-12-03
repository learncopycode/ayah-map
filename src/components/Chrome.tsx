import { useEffect, useRef, useState } from 'react';
import { useCurrentMap, useStore } from '../store';
import { useNodeLabel } from '../hooks';
import { IconButton, Popover } from './ui';
import { Icon } from './Icon';
import { AddNamedDialog } from './AddNamedDialog';
import { isFilterActive, type NamedKind } from '../types';
import type { LegendData } from '../graph/model';
import { eraById } from '../seerah/seerah';

/** Display name of a floor (map). */
export function useFloorName() {
  const maps = useStore((s) => s.maps);
  const topics = useStore((s) => s.topics);
  return (id: string) => {
    if (id === 'root') return 'Home';
    const owner = maps[id]?.owner ?? id.replace(/^inner:/, '');
    if (owner.startsWith('ayah:')) return owner.slice(5);
    return topics[owner.slice(owner.indexOf(':') + 1)]?.name ?? 'Floor';
  };
}

/** Breadcrumb + global buttons. */
export function TopBar() {
  const path = useStore((s) => s.path);
  const building = useStore((s) => s.building);
  const seerah = useStore((s) => s.seerah);
  const openSeerah = useStore((s) => s.openSeerah);
  const goToDepth = useStore((s) => s.goToDepth);
  const openPanel = useStore((s) => s.openPanel);
  const openBuilding = useStore((s) => s.openBuilding);
  const panel = useStore((s) => s.panel);
  const undo = useStore((s) => s.undo[s.path[s.path.length - 1]]?.length ?? 0);
  const redo = useStore((s) => s.redo[s.path[s.path.length - 1]]?.length ?? 0);
  const doUndo = useStore((s) => s.doUndo);
  const doRedo = useStore((s) => s.doRedo);
  const nameOf = useFloorName();
  const crumbs = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const el = crumbs.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [path, building, seerah]);
  const seerahEra = eraById(seerah?.era);

  return (
    <header className="topbar">
      <nav aria-label="Breadcrumb" className="crumbs-wrap">
        <ol className="crumbs" ref={crumbs} data-testid="breadcrumb">
          {seerah ? (
            <>
              <li><button type="button" className="crumb" onClick={() => openSeerah(false)}><Icon name="home" size={16} /> {nameOf(path[path.length - 1])}</button></li>
              <li><span className="crumb-sep" aria-hidden="true">›</span>
                {seerahEra
                  ? <button type="button" className="crumb" onClick={() => openSeerah(null)}><Icon name="boat" size={16} /> Seerah</button>
                  : <span className="crumb current" aria-current="page"><Icon name="boat" size={16} /> Seerah</span>}
              </li>
              {seerahEra && <li><span className="crumb-sep" aria-hidden="true">›</span><span className="crumb current" aria-current="page">{seerahEra.name}</span></li>}
            </>
          ) : building ? (
            <>
              <li><button type="button" className="crumb" onClick={() => openBuilding(false)}><Icon name="home" size={16} /> {nameOf(path[path.length - 1])}</button></li>
              <li><span className="crumb-sep" aria-hidden="true">›</span><span className="crumb current" aria-current="page"><Icon name="layers" size={16} /> Building</span></li>
            </>
          ) : path.map((id, i) => (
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
        {!building && !seerah && <IconButton icon="undo" label="Undo" onClick={doUndo} disabled={!undo} testid="undo" />}
        {!building && !seerah && <IconButton icon="redo" label="Redo" onClick={doRedo} disabled={!redo} testid="redo" />}
        <IconButton icon="boat" label={seerah ? 'Back to my map' : 'Seerah: the Prophet’s ﷺ life in order'} onClick={() => openSeerah(seerah ? false : null)} active={!!seerah} testid="open-seerah" />
        <IconButton icon="notes" label="My Notes" onClick={() => openPanel(panel === 'notes' ? 'none' : 'notes')} active={panel === 'notes'} testid="open-notes" />
        <IconButton icon="menu" label="Settings, coverage and backup" onClick={() => openPanel(panel === 'menu' ? 'none' : 'menu')} active={panel === 'menu'} testid="open-menu" />
      </div>
    </header>
  );
}

/** Zoom / reset, plus Building (building style) or rotate + 3D/2D (free 3D style). */
export function ViewControls() {
  const camera = useStore((s) => s.camera);
  const autoRotate = useStore((s) => s.autoRotate);
  const view = useStore((s) => s.settings.view);
  const mapStyle = useStore((s) => s.settings.mapStyle);
  const building = useStore((s) => s.building);
  const setSettings = useStore((s) => s.setSettings);
  const openBuilding = useStore((s) => s.openBuilding);
  return (
    <div className="view-controls" role="toolbar" aria-label="View">
      <IconButton icon="zoomIn" label="Zoom in" onClick={() => camera('zoomIn')} testid="zoom-in" />
      <IconButton icon="zoomOut" label="Zoom out" onClick={() => camera('zoomOut')} testid="zoom-out" />
      <IconButton icon="reset" label="Reset view" onClick={() => camera('reset')} testid="reset-view" />
      {mapStyle === 'building' ? (
        <IconButton icon="layers" label={building ? 'Back to this floor' : 'Building view: all floors'} active={building}
          onClick={() => openBuilding(!building)} testid="building-toggle" />
      ) : (
        <>
          <IconButton icon="rotate" label="Auto-rotate" active={autoRotate} disabled={view === '2d'}
            onClick={() => useStore.setState({ autoRotate: !autoRotate })} testid="auto-rotate" />
          <button type="button" className="icon-btn view-toggle" onClick={() => setSettings({ view: view === '3d' ? '2d' : '3d' })}
            aria-label={view === '3d' ? 'Switch to flat 2D view' : 'Switch to 3D view'} title={view === '3d' ? 'Switch to flat 2D view' : 'Switch to 3D view'} data-testid="view-toggle">
            <span className="view-toggle-text">{view === '3d' ? '3D' : '2D'}</span>
          </button>
        </>
      )}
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
  const filterOn = useStore((st) => isFilterActive(st.settings.filter));
  const map = useCurrentMap();
  const [pop, setPop] = useState<null | 'arrange' | 'add'>(null);
  const [adding, setAdding] = useState<NamedKind | null>(null);
  const selNode = selection?.type === 'node' ? map.nodes.find((n) => n.id === selection.id) : undefined;

  return (
    <>
      <nav className="bottombar" aria-label="Map actions">
        <IconButton icon="search" label="Search" showLabel active={panel === 'search'} onClick={() => s.openPanel(panel === 'search' ? 'none' : 'search')} testid="open-search" />
        <IconButton icon="plus" label="Add" showLabel onClick={() => setPop(pop === 'add' ? null : 'add')} testid="add-menu" />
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
        <IconButton icon="filter" label="Views" showLabel active={filterOn || panel === 'views'} onClick={() => s.openPanel(panel === 'views' ? 'none' : 'views')} testid="open-views" />
        <IconButton icon="labels" label="Labels" showLabel active={showAllLabels} onClick={() => s.setSettings({ showAllLabels: !showAllLabels })} testid="labels" />
      </nav>

      {pop === 'add' && (
        <Popover onClose={() => setPop(null)} className="pop-add">
          <div className="menu-title">Add to this floor</div>
          <button type="button" className="menu-item" onClick={() => { setPop(null); s.openPanel('search'); }}>
            <Icon name="search" size={18} /> <span><strong>Ayah</strong><small>Search by words, Arabic, root or reference</small></span>
          </button>
          <button type="button" className="menu-item" onClick={() => { setPop(null); setAdding('topic'); }} data-testid="add-topic">
            <Icon name="topic" size={18} /> <span><strong>Topic</strong><small>A theme that groups ayahs</small></span>
          </button>
          <button type="button" className="menu-item" onClick={() => { setPop(null); setAdding('question'); }} data-testid="add-question">
            <Icon name="question" size={18} /> <span><strong>Question</strong><small>Collect evidence for and against</small></span>
          </button>
          <button type="button" className="menu-item" onClick={() => { setPop(null); setAdding('source'); }} data-testid="add-source">
            <Icon name="book" size={18} /> <span><strong>Source</strong><small>A hadith, book or lecture, with a reference</small></span>
          </button>
        </Popover>
      )}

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

      {adding && <AddNamedDialog kind={adding} linkFrom={selNode ?? null} onClose={() => setAdding(null)} />}
    </>
  );
}

export function ModeBanner() {
  const connectFrom = useStore((s) => s.connectFrom);
  const pathFrom = useStore((s) => s.pathFrom);
  const pathHighlight = useStore((s) => s.pathHighlight);
  const filter = useStore((s) => s.settings.filter);
  const views = useStore((s) => s.settings.views);
  const activeViewId = useStore((s) => s.settings.activeViewId);
  const building = useStore((s) => s.building);
  const map = useCurrentMap();
  const label = useNodeLabel();
  const cancel = useStore((s) => s.cancelModes);
  const from = connectFrom ?? pathFrom;
  const n = from ? map.nodes.find((x) => x.id === from) : null;

  if (building) return null;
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
        <span>Path: {pathHighlight.edges.length} step{pathHighlight.edges.length > 1 ? 's' : ''}</span>
        <button type="button" className="btn small" onClick={() => useStore.getState().openReading({ path: pathHighlight.nodes })} data-testid="read-path">Read</button>
        <button type="button" className="btn small" onClick={() => useStore.setState({ pathHighlight: null })}>Clear</button>
      </div>
    );
  }
  if (isFilterActive(filter)) {
    const v = views.find((x) => x.id === activeViewId);
    return (
      <div className="mode-banner" role="status" data-testid="filter-banner">
        <span>View: <strong>{v ? v.name : 'custom filter'}</strong></span>
        <button type="button" className="btn small" onClick={() => useStore.getState().openPanel('views')}>Edit</button>
        <button type="button" className="btn small" onClick={() => useStore.getState().applyView(null)}>Show all</button>
      </div>
    );
  }
  return null;
}

export function Legend({ data }: { data: LegendData }) {
  const [open, setOpen] = useState(true);
  const select = useStore((s) => s.select);
  const building = useStore((s) => s.building);
  if (building || (!data.topics.length && !data.types.length)) return null;
  return (
    <div className={`legend ${open ? 'open' : ''}`}>
      <button type="button" className="legend-toggle" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="dot topic" /> Legend <Icon name={open ? 'chevronU' : 'chevronD'} size={14} />
      </button>
      {open && (
        <ul>
          {data.topics.map((i) => (
            <li key={i.id}>
              <button type="button" onClick={() => select({ type: 'node', id: i.id }, { focusCamera: true })}>
                <span className="dot" style={{ background: i.color }} /> {i.name}
              </button>
            </li>
          ))}
          {data.types.map((t) => (
            <li key={t.id} className="legend-type">
              <svg width="26" height="10" aria-hidden="true"><line x1="1" y1="5" x2="25" y2="5" stroke={t.color} strokeWidth="2.2" strokeLinecap="round"
                strokeDasharray={t.dash === 'dashed' ? '6 4' : t.dash === 'dotted' ? '0.1 5' : undefined} /></svg>
              <span>{t.name}</span>
            </li>
          ))}
          {data.topicsMissing && <li className="legend-note">This view’s topics aren’t on this floor</li>}
        </ul>
      )}
    </div>
  );
}

export function EmptyHint() {
  const map = useCurrentMap();
  const openPanel = useStore((s) => s.openPanel);
  const onboarded = useStore((s) => s.settings.onboarded);
  const building = useStore((s) => s.building);
  if (building || !onboarded || map.nodes.length > 1 || (map.id === 'root' && map.nodes.length === 1)) return null;
  const inner = map.id !== 'root';
  return (
    <div className="empty-hint">
      <p>{inner ? 'This floor belongs to the node in the middle. Build around it the same way.' : 'Your map is empty.'}</p>
      <p className="muted small">Tap <strong>Add</strong> for a topic, question or source, or <button type="button" className="link" onClick={() => openPanel('search')}>search for ayahs</button>.</p>
    </div>
  );
}
