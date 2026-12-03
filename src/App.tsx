import { useCallback, useEffect, useState } from 'react';
import { useStore } from './store';
import { MapView } from './components/MapView';
import { BottomBar, EmptyHint, Legend, ModeBanner, TopBar, ViewControls } from './components/Chrome';
import { DetailsPanel, LabelSuggestions } from './components/DetailsPanel';
import { SearchPanel } from './components/SearchPanel';
import { NotesPanel } from './components/NotesPanel';
import { MenuPanel } from './components/MenuPanel';
import { BuildingView } from './components/BuildingView';
import { ViewsPanel } from './components/ViewsPanel';
import { CoveragePanel } from './components/CoveragePanel';
import { ReadingPanel } from './components/ReadingPanel';
import { RootPanel } from './components/RootPanel';
import { SeerahView } from './components/SeerahView';
import type { LegendData } from './graph/model';
import { ConfirmDialog, Sheet, Toast } from './components/ui';
import { Icon } from './components/Icon';

export default function App() {
  const ready = useStore((s) => s.ready);
  const loadError = useStore((s) => s.loadError);
  const theme = useStore((s) => s.settings.theme);
  const onboarded = useStore((s) => s.settings.onboarded);
  const panel = useStore((s) => s.panel);
  const expanded = useStore((s) => s.panelExpanded);
  const closePanel = useStore((s) => s.closePanel);
  const building = useStore((s) => s.building);
  const seerah = useStore((s) => !!s.seerah);
  const [legend, setLegend] = useState<LegendData>({ topics: [], types: [], topicsMissing: false });
  const onLegend = useCallback((l: typeof legend) => setLegend((prev) => (JSON.stringify(prev) === JSON.stringify(l) ? prev : l)), []);

  useEffect(() => { void useStore.getState().init(); }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'system') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', theme);
  }, [theme]);

  // Keyboard shortcuts (desktop)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
      const s = useStore.getState();
      if (e.key === 'Escape') {
        if (s.confirmReq) return;
        if (s.connectFrom || s.pathFrom) s.cancelModes();
        else if (s.panel !== 'none') s.closePanel();
        else s.select(null);
        return;
      }
      if (typing) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) s.doRedo(); else s.doUndo(); }
      else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); s.doRedo(); }
      else if (e.key === '/' ) { e.preventDefault(); s.openPanel('search'); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && s.selection) {
        e.preventDefault();
        if (s.selection.type === 'node') void s.removeNode(s.selection.id); else void s.removeEdge(s.selection.id);
      } else if (e.key === 'c' && s.selection?.type === 'node') s.startConnect(s.selection.id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (loadError) {
    return (
      <div className="splash">
        <h1>Ayah Map</h1>
        <p>Something went wrong while loading: {loadError}</p>
        <button type="button" className="btn primary" onClick={() => location.reload()}>Try again</button>
      </div>
    );
  }
  if (!ready) {
    return (
      <div className="splash" aria-busy="true">
        <div className="splash-star" aria-hidden="true" />
        <h1>Ayah Map</h1>
        <p className="muted">Loading the Quran…</p>
      </div>
    );
  }

  const panelLabel = { details: 'Details', search: 'Search', notes: 'My Notes', menu: 'Settings', views: 'Views', coverage: 'Coverage', reading: 'Reading view', root: 'Root', none: '' }[panel];

  return (
    <div className={`app ${panel !== 'none' ? 'has-panel' : ''}`}>
      {seerah ? <SeerahView /> : building ? <BuildingView /> : <MapView onLegend={onLegend} />}
      <TopBar />
      {!seerah && (
        <>
          <Legend data={legend} />
          <ModeBanner />
          <EmptyHint />
          <ViewControls />
          {!building && <BottomBar />}
        </>
      )}
      {panel !== 'none' && (
        <Sheet label={panelLabel} onClose={closePanel} expanded={expanded} onToggleExpand={() => useStore.setState({ panelExpanded: !expanded })}>
          <BackToSearch />
          {panel === 'details' && <DetailsPanel />}
          {panel === 'search' && <SearchPanel />}
          {panel === 'notes' && <NotesPanel />}
          {panel === 'menu' && <MenuPanel />}
          {panel === 'views' && <ViewsPanel />}
          {panel === 'coverage' && <CoveragePanel />}
          {panel === 'reading' && <ReadingPanel />}
          {panel === 'root' && <RootPanel />}
        </Sheet>
      )}
      {!onboarded && <Welcome />}
      <LabelSuggestions />
      <ConfirmDialog />
      <Toast />
    </div>
  );
}

function BackToSearch() {
  const viewing = useStore((s) => s.viewing);
  const back = useStore((s) => s.viewBack);
  const panel = useStore((s) => s.panel);
  if (!viewing || !back || back === 'none' || panel !== 'details') return null;
  return (
    <button type="button" className="back-link" onClick={() => useStore.getState().closePanel()}>
      <Icon name="chevronL" size={18} /> Back to {back === 'root' ? 'root' : back === 'coverage' ? 'coverage' : back === 'reading' ? 'reading view' : back}
    </button>
  );
}

function Welcome() {
  const startSample = useStore((s) => s.startSample);
  const startEmpty = useStore((s) => s.startEmpty);
  return (
    <div className="modal-backdrop welcome-backdrop">
      <div className="modal welcome" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
        <div className="welcome-mark" aria-hidden="true">
          <svg viewBox="0 0 64 64" width="64" height="64"><use href="#ayah-star" /></svg>
        </div>
        <h1 id="welcome-title">Ayah Map</h1>
        <p className="arabic welcome-ar" lang="ar" dir="rtl">رَّبِّ زِدْنِى عِلْمًا</p>
        <p className="muted">Build your own map of Quran ayahs. Start with a topic, add ayahs, and connect them with arrows in a 3D space you can rotate, zoom and arrange.</p>
        <div className="welcome-actions">
          <button type="button" className="btn primary big" onClick={startSample} data-testid="start-sample">
            <Icon name="sample" size={20} /> Start with a sample: Knowledge
          </button>
          <button type="button" className="btn big" onClick={startEmpty} data-testid="start-empty">Start empty</button>
        </div>
        <p className="muted small">Tip: drag to rotate · pinch to zoom · two fingers to pan · tap a node to open it · double-tap to go inside.</p>
      </div>
    </div>
  );
}
