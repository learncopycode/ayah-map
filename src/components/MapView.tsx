import { useEffect, useMemo, useRef } from 'react';
import { GraphScene } from '../graph/Scene';
import { buildSceneModel, type LegendData } from '../graph/model';
import { useCurrentMap, useStore } from '../store';
import { useIsDesktop, useReducedMotion } from '../hooks';

export function MapView({ onLegend }: { onLegend: (l: LegendData) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<GraphScene | null>(null);
  const map = useCurrentMap();
  const maps = useStore((s) => s.maps);
  const topics = useStore((s) => s.topics);
  const notes = useStore((s) => s.notes);
  const quran = useStore((s) => s.quran);
  const selection = useStore((s) => s.selection);
  const focusHops = useStore((s) => s.settings.focusHops);
  const showAllLabels = useStore((s) => s.settings.showAllLabels);
  const mapStyle = useStore((s) => s.settings.mapStyle);
  const view = useStore((s) => (s.settings.mapStyle === 'building' ? '2d' : s.settings.view));
  const filter = useStore((s) => s.settings.filter);
  const relationTypes = useStore((s) => s.settings.relationTypes);
  const pathHighlight = useStore((s) => s.pathHighlight);
  const connectFrom = useStore((s) => s.connectFrom);
  const arrangeTick = useStore((s) => s.arrangeTick);
  const cameraCmd = useStore((s) => s.cameraCmd);
  const autoRotate = useStore((s) => s.autoRotate);
  const reducedMotion = useReducedMotion();
  const panel = useStore((s) => s.panel);
  const expanded = useStore((s) => s.panelExpanded);
  const pathFrom = useStore((s) => s.pathFrom);
  const isDesktop = useIsDesktop();

  // Keep the selected node out from under the panels.
  useEffect(() => {
    const sc = scene.current;
    if (!sc) return;
    const h = host.current?.clientHeight ?? 800;
    const open = panel !== 'none';
    sc.setInsets({
      top: 64,
      right: open && isDesktop ? (expanded ? Math.min(640, window.innerWidth * 0.52) : 420) + 16 : 0,
      bottom: open && !isDesktop ? (expanded ? h - 64 : h * 0.58) : 80,
    });
    if (selection?.type === 'node' && open && !(expanded && !isDesktop)) {
      const id = selection.id;
      const t = setTimeout(() => sc.ensureVisible(id), 60);
      return () => clearTimeout(t);
    }
  }, [panel, expanded, isDesktop, selection]);

  useEffect(() => { if (scene.current) scene.current.immediateTap = !!connectFrom || !!pathFrom; }, [connectFrom, pathFrom]);

  useEffect(() => {
    const st = useStore.getState;
    const s = new GraphScene(host.current!, {
      onNodeTap: (id) => st().tapNode(id),
      onNodeDoubleTap: (id) => { if (!st().connectFrom && !st().pathFrom) st().openInside(id); },
      onEdgeTap: (id) => { st().cancelModes(); st().select({ type: 'edge', id }); },
      onBackgroundTap: () => {
        const cur = st();
        if (cur.connectFrom || cur.pathFrom) { cur.cancelModes(); return; }
        cur.select(null);
      },
      onNodeDragEnd: (id, pos) => st().moveNode(id, pos),
      onLayoutEnd: (mapId, pos) => st().commitPositions(mapId, pos),
    });
    scene.current = s;
    // exposed for automated tests
    (window as unknown as { __scene: GraphScene }).__scene = s;
    return () => { s.dispose(); scene.current = null; };
  }, []);

  const model = useMemo(
    () => buildSceneModel({ map, maps, topics, notes, quran, selection, focusHops, filter, relationTypes, showAllLabels, pathHighlight, connectFrom, view, reducedMotion }),
    [map, maps, topics, notes, quran, selection, focusHops, filter, relationTypes, showAllLabels, pathHighlight, connectFrom, view, reducedMotion],
  );

  useEffect(() => {
    scene.current?.setModel(model);
    onLegend(model.legend);
  }, [model, onLegend]);

  const lastArrange = useRef(arrangeTick.n);
  useEffect(() => {
    if (arrangeTick.n !== lastArrange.current) {
      lastArrange.current = arrangeTick.n;
      scene.current?.arrange(arrangeTick.unpinAll);
    }
  }, [arrangeTick]);

  const lastCam = useRef(cameraCmd?.n ?? 0);
  useEffect(() => {
    if (!cameraCmd || cameraCmd.n === lastCam.current) return;
    lastCam.current = cameraCmd.n;
    const s = scene.current;
    if (!s) return;
    if (cameraCmd.type === 'zoomIn') s.zoom(0.75);
    else if (cameraCmd.type === 'zoomOut') s.zoom(1.33);
    else if (cameraCmd.type === 'reset') s.resetView();
    else if (cameraCmd.type === 'focus' && cameraCmd.nodeId) {
      const id = cameraCmd.nodeId;
      // wait a frame so a freshly opened map is in the scene
      requestAnimationFrame(() => s.focusNode(id));
    }
  }, [cameraCmd]);

  useEffect(() => { scene.current?.setAutoRotate(autoRotate && mapStyle === 'free3d'); }, [autoRotate, mapStyle]);

  return <div ref={host} className="map-canvas" data-testid="map-canvas" />;
}
