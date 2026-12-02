import { useEffect, useMemo, useRef } from 'react';
import { useStore } from '../store';
import { BuildingScene } from '../graph/BuildingScene';
import { buildFloors } from '../graph/building';
import { useReducedMotion } from '../hooks';
import { useFloorName } from './Chrome';

/** 3D stack of all floors, with threads where the same ayah appears on several. */
export function BuildingView() {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<BuildingScene | null>(null);
  const maps = useStore((s) => s.maps);
  const topics = useStore((s) => s.topics);
  const current = useStore((s) => s.path[s.path.length - 1]);
  const cameraCmd = useStore((s) => s.cameraCmd);
  const reducedMotion = useReducedMotion();
  const nameOf = useFloorName();
  const { floors, threads } = useMemo(() => buildFloors(maps), [maps]);

  useEffect(() => {
    const s = new BuildingScene(host.current!, {
      onEnterFloor: (id, entity) => useStore.getState().goToMap(id, entity),
    });
    scene.current = s;
    (window as unknown as { __building: BuildingScene }).__building = s;
    return () => { s.dispose(); scene.current = null; };
  }, []);

  useEffect(() => {
    const names: Record<string, string> = {};
    for (const f of floors) names[f.id] = nameOf(f.id);
    const labels: Record<string, string> = {};
    for (const f of floors) for (const n of f.nodes) labels[n.entity] = n.kind === 'ayah' ? n.ref : topics[n.ref]?.name ?? n.ref;
    scene.current?.setModel({ floors, threads, names, labels, current, reducedMotion });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [floors, threads, topics, current, reducedMotion]);

  const lastCam = useRef(cameraCmd?.n ?? 0);
  useEffect(() => {
    if (!cameraCmd || cameraCmd.n === lastCam.current) return;
    lastCam.current = cameraCmd.n;
    if (cameraCmd.type === 'zoomIn') scene.current?.zoom(0.75);
    else if (cameraCmd.type === 'zoomOut') scene.current?.zoom(1.33);
    else if (cameraCmd.type === 'reset') scene.current?.resetView();
  }, [cameraCmd]);

  const shared = threads.length;
  return (
    <>
      <div ref={host} className="map-canvas building" data-testid="building-canvas" />
      <div className="building-info" role="status">
        <strong>{floors.length} floor{floors.length === 1 ? '' : 's'}</strong>
        <span>{shared ? `${shared} ayah${shared === 1 ? '' : 's'} or topics on more than one floor (gold threads)` : 'Open a node’s inner map to add a floor'}</span>
        <span className="muted">Tap a floor to step into it</span>
      </div>
    </>
  );
}
