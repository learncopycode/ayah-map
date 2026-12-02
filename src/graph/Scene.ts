import * as THREE from 'three';
import { forceLink, forceManyBody, forceSimulation, forceX, forceY, forceZ, type Simulation } from 'd3-force-3d';
import type { LayoutMode, NodeKind } from '../types';

// ---------------------------------------------------------------------------
// GraphScene: a three.js 3D space for the map.
//
//  layer 1  <canvas 2d>   arrows + soft glows (under the spheres)
//  layer 2  <canvas webgl> stars + node spheres (three.js, depth fog)
//  layer 3  <canvas 2d>   labels, badges, pins, arrow labels (always crisp);
//                         receives all pointer input
//
// The force layout (d3-force-3d) is ticked from our own animation loop, and
// we only render when something changed, to save battery on phones.
// ---------------------------------------------------------------------------

export type NodeState = 'normal' | 'faded' | 'hidden';

export interface SceneNode {
  id: string;
  kind: NodeKind;
  /** Sort key for ordered layouts (surah / revelation order). */
  order?: number;
  x: number;
  y: number;
  z: number;
  pinned: boolean;
  color: string;
  label: string;
  sublabel?: string;
  badge?: number; // nodes inside the inner map
  collapsedCount?: number;
  hasNote?: boolean;
  anchor?: string; // owning topic node id (layout anchoring)
  state: NodeState;
  selected?: boolean;
  highlighted?: boolean;
  connectSource?: boolean;
}

export interface SceneEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
  color: string;
  dash: 'solid' | 'dashed' | 'dotted';
  state: NodeState;
  showLabel: boolean;
  selected?: boolean;
  highlighted?: boolean;
}

export interface SceneModel {
  mapId: string;
  nodes: SceneNode[];
  edges: SceneEdge[];
  view: '3d' | '2d';
  reducedMotion: boolean;
  layout: LayoutMode;
}

export interface SceneCallbacks {
  onNodeTap(id: string): void;
  onNodeDoubleTap(id: string): void;
  onEdgeTap(id: string): void;
  onBackgroundTap(): void;
  onNodeDragEnd(id: string, pos: { x: number; y: number; z: number }): void;
  onLayoutEnd(mapId: string, pos: Map<string, { x: number; y: number; z: number }>): void;
}

interface SimNode {
  id: string;
  x: number; y: number; z: number;
  vx?: number; vy?: number; vz?: number;
  fx?: number | null; fy?: number | null; fz?: number | null;
  index?: number;
  data: SceneNode;
  dataPos: { x: number; y: number; z: number };
  // per-frame projection
  sx: number; sy: number; depth: number; sr: number; visible: boolean;
}

interface EdgeGeom {
  e: SceneEdge;
  pts: [number, number][]; // screen polyline for hit-testing
  mid: [number, number];
  alpha: number;
}

const BG = new THREE.Color('#0b1026');
const RADIUS: Record<NodeKind, number> = { topic: 8.5, ayah: 5, question: 7, source: 6.5 };
const LABEL_COLOR: Record<NodeKind, string> = { topic: '#f4d58d', ayah: '#e8ecf8', question: '#ffc7b5', source: '#cdd9f2' };
const GLYPH: Partial<Record<NodeKind, string>> = { question: '?', source: '“' };
const MIN_DIST = 30, MAX_DIST = 5000;
const FOV = 55;

const colorCache = new Map<string, THREE.Color>();
const toColor = (hex: string) => {
  let c = colorCache.get(hex);
  if (!c) { c = new THREE.Color(hex); colorCache.set(hex, c); }
  return c;
};

function hexToRgba(hex: string, a: number) {
  const c = toColor(hex);
  return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a.toFixed(3)})`;
}

const glowCache = new Map<string, HTMLCanvasElement>();
function glowImage(hex: string) {
  let g = glowCache.get(hex);
  if (!g) {
    g = document.createElement('canvas');
    g.width = g.height = 64;
    const ctx = g.getContext('2d')!;
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, hexToRgba(hex, 0.55));
    grad.addColorStop(0.35, hexToRgba(hex, 0.18));
    grad.addColorStop(1, hexToRgba(hex, 0));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    glowCache.set(hex, g);
  }
  return g;
}

export class GraphScene {
  private container: HTMLElement;
  private cb: SceneCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private linkCanvas: HTMLCanvasElement;
  private labelCanvas: HTMLCanvasElement;
  private lctx: CanvasRenderingContext2D;
  private tctx: CanvasRenderingContext2D;
  private mesh: THREE.InstancedMesh;
  private capacity = 0;
  private sphere = new THREE.SphereGeometry(1, 20, 14);
  private material = new THREE.MeshLambertMaterial({ fog: true });
  private stars: THREE.Points;

  private w = 1; private h = 1; private dpr = 1;
  private nodes: SimNode[] = [];
  private byId = new Map<string, SimNode>();
  private edges: SceneEdge[] = [];
  private edgeGeoms: EdgeGeom[] = [];
  private sim: Simulation<SimNode>;
  private model: SceneModel | null = null;
  private layoutRunning = false;
  /** Re-fit the camera once the running layout settles. */
  private fitOnSettle = false;

  // camera (current + goal for smooth moves)
  private cam = { yaw: 0.5, pitch: 0.25, dist: 400, tx: 0, ty: 0, tz: 0 };
  private goal: typeof this.cam | null = null;
  private flatten = 1; // 1 = 3D, 0 = flat 2D
  private autoRotate = false;
  private reducedMotion = false;

  private dirty = true;
  private raf = 0;
  private disposed = false;

  // input
  private pointers = new Map<number, { x: number; y: number }>();
  private gesture: {
    kind: 'none' | 'maybe' | 'rotate' | 'pan' | 'drag' | 'pinch';
    startX: number; startY: number; startT: number;
    node: SimNode | null; button: number;
    pinchDist: number; midX: number; midY: number;
  } = { kind: 'none', startX: 0, startY: 0, startT: 0, node: null, button: 0, pinchDist: 0, midX: 0, midY: 0 };
  private lastTap = { id: '', t: 0 };
  private tapTimer: ReturnType<typeof setTimeout> | null = null;
  /** In connect / path modes there is no double-tap, so react at once. */
  immediateTap = false;
  private insets = { top: 60, right: 0, bottom: 0 };
  private inertia = { yaw: 0, pitch: 0 };
  private ro: ResizeObserver;

  constructor(container: HTMLElement, cb: SceneCallbacks) {
    this.container = container;
    this.cb = cb;

    this.linkCanvas = document.createElement('canvas');
    this.labelCanvas = document.createElement('canvas');
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x000000, 0);
    for (const c of [this.linkCanvas, this.renderer.domElement, this.labelCanvas]) {
      c.style.position = 'absolute';
      c.style.inset = '0';
      c.style.width = '100%';
      c.style.height = '100%';
      container.appendChild(c);
    }
    this.labelCanvas.style.touchAction = 'none';
    this.labelCanvas.setAttribute('aria-label', 'Map canvas. Drag to rotate, pinch to zoom, tap a node to open it.');
    this.labelCanvas.setAttribute('role', 'img');
    this.lctx = this.linkCanvas.getContext('2d')!;
    this.tctx = this.labelCanvas.getContext('2d')!;

    this.camera = new THREE.PerspectiveCamera(FOV, 1, 1, 20000);
    this.scene.fog = new THREE.Fog(BG, 100, 1000);
    this.scene.add(new THREE.AmbientLight(0xffffff, 1.6));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(0.5, 1, 0.8);
    this.camera.add(key);
    this.scene.add(this.camera);

    this.mesh = this.makeMesh(64);
    this.scene.add(this.mesh);

    // Star field
    const starGeo = new THREE.BufferGeometry();
    const N = 1400, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const u = Math.random() * 2 - 1, t = Math.random() * Math.PI * 2, r = 6000 + Math.random() * 3000;
      const s = Math.sqrt(1 - u * u);
      pos[i * 3] = r * s * Math.cos(t); pos[i * 3 + 1] = r * u; pos[i * 3 + 2] = r * s * Math.sin(t);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xc9d4ff, size: 1.4, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.7 }));
    this.scene.add(this.stars);

    // Layout
    this.sim = forceSimulation<SimNode>([], 3)
      .alphaDecay(0.028)
      .velocityDecay(0.38)
      .force('link', forceLink([]).id((d: SimNode) => d.id)
        .distance((l: { source: SimNode; target: SimNode }) => (l.source.data.kind !== 'ayah' || l.target.data.kind !== 'ayah' ? 80 : 58)))
      .force('charge', forceManyBody().strength((n: SimNode) => (n.data.kind === 'topic' ? -320 : n.data.kind === 'ayah' ? -110 : -200)).distanceMax(600))
      .force('x', forceX(0).strength(0.012))
      .force('y', forceY(0).strength(0.012))
      .force('z', forceZ(0).strength(0.012))
      .force('anchor', this.anchorForce())
      .force('order', this.orderForce());
    this.sim.stop();
    this.sim.alpha(0);

    this.bindInput();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this.resize();
    this.loop();
  }

  // ---------------------------------------------------------------- public

  setModel(m: SceneModel) {
    const prevMap = this.model?.mapId;
    const prevView = this.model?.view;
    const prevLayout = this.model?.layout ?? 'free';
    this.reducedMotion = m.reducedMotion;
    const mapChanged = prevMap !== m.mapId;
    if (mapChanged) {
      // Save where the previous map's layout got to before switching.
      if (this.layoutRunning && this.model) { this.fitOnSettle = false; this.endLayout(); }
      this.byId.clear();
      this.nodes = [];
    }

    const oldIds = new Set(this.nodes.map((n) => n.id));
    const oldEdgeKey = this.edges.map((e) => e.from + '>' + e.to).sort().join('|');
    const next: SimNode[] = [];
    let missingPos = false;
    for (const d of m.nodes) {
      let s = this.byId.get(d.id);
      if (!s) {
        s = { id: d.id, x: d.x, y: d.y, z: d.z, vx: 0, vy: 0, vz: 0, data: d, dataPos: { x: d.x, y: d.y, z: d.z }, sx: 0, sy: 0, depth: 1, sr: 0, visible: true };
        if (!isFinite(d.x) || !isFinite(d.y)) { missingPos = true; s.x = Math.random() * 50; s.y = Math.random() * 50; s.z = Math.random() * 50; }
        this.byId.set(d.id, s);
      } else {
        // Position changed from outside (undo, import): adopt it.
        const dp = s.dataPos;
        if (Math.abs(dp.x - d.x) > 0.5 || Math.abs(dp.y - d.y) > 0.5 || Math.abs(dp.z - d.z) > 0.5) {
          s.x = d.x; s.y = d.y; s.z = d.z; s.vx = s.vy = s.vz = 0;
        }
        s.dataPos = { x: d.x, y: d.y, z: d.z };
        s.data = d;
      }
      if (d.pinned && m.layout === 'free') { s.fx = s.x; s.fy = s.y; s.fz = s.z; } else if (this.gesture.node !== s) { s.fx = s.fy = s.fz = null; }
      next.push(s);
    }
    for (const id of oldIds) if (!m.nodes.some((n) => n.id === id)) this.byId.delete(id);
    this.nodes = next;
    this.edges = m.edges.filter((e) => this.byId.has(e.from) && this.byId.has(e.to));
    this.model = m;

    const topologyChanged = mapChanged || next.length !== oldIds.size || next.some((n) => !oldIds.has(n.id))
      || this.edges.map((e) => e.from + '>' + e.to).sort().join('|') !== oldEdgeKey;
    if (topologyChanged) {
      this.sim.nodes(this.nodes);
      this.sim.force('link').links(this.edges.map((e) => ({ source: e.from, target: e.to })));
      if (mapChanged || (oldIds.size === 0 && next.length > 0)) {
        if (missingPos) this.reheat(1);
        else if (mapChanged) { this.sim.alpha(0); this.layoutRunning = false; }
        this.fit(true);
        this.fitOnSettle = true;
      } else this.reheat(0.35);
    }

    this.computeOrderTargets();
    if (!mapChanged && prevLayout !== m.layout) {
      if (m.layout === 'free') {
        // Back to your own arrangement: restore saved positions.
        for (const n of this.nodes) { n.x = n.dataPos.x; n.y = n.dataPos.y; n.z = n.dataPos.z; n.vx = n.vy = n.vz = 0; }
        this.sim.alpha(0);
        this.layoutRunning = false;
        this.fit(false);
      } else {
        this.reheat(1);
        this.fitOnSettle = true;
      }
    } else if (m.layout !== 'free' && topologyChanged) this.reheat(0.6);

    if (prevView !== m.view) {
      this.sim.numDimensions(m.view === '2d' ? 2 : 3);
      // 2D ticks leave the depth speed untouched; make sure it's a number.
      for (const n of this.nodes) { if (!Number.isFinite(n.vz)) n.vz = 0; if (!Number.isFinite(n.z)) n.z = 0; }
      if (m.view === '2d') { this.goal = { ...this.cam, yaw: 0, pitch: 0 }; }
      else if (prevView) { this.goal = { ...this.cam, yaw: 0.5, pitch: 0.25 }; }
      if (prevView) this.reheat(0.5);
      if (this.reducedMotion || !prevView) { this.flatten = m.view === '2d' ? 0 : 1; if (this.goal) { this.cam = { ...this.goal }; this.goal = null; } }
    }
    if (this.reducedMotion && this.sim.alpha() > 0.001) this.settleNow();
    this.dirty = true;
  }

  arrange(unpinAll: boolean) {
    if (unpinAll) {
      for (const n of this.nodes) {
        if (!n.data.pinned) {
          n.x += (Math.random() - 0.5) * 120; n.y += (Math.random() - 0.5) * 120;
          if (this.model?.view !== '2d') n.z += (Math.random() - 0.5) * 120;
        }
      }
    }
    this.reheat(1);
    this.fitOnSettle = true;
    if (this.reducedMotion) this.settleNow();
  }

  zoom(factor: number) {
    const g = this.goal ?? { ...this.cam };
    g.dist = clamp(g.dist * factor, MIN_DIST, MAX_DIST);
    this.goal = g;
    if (this.reducedMotion) { this.cam = { ...g }; this.goal = null; }
    this.dirty = true;
  }

  resetView() {
    this.fit(false);
  }

  focusNode(id: string) {
    const n = this.byId.get(id);
    if (!n) return;
    const g = { ...(this.goal ?? this.cam), tx: n.x, ty: n.y, tz: n.z * this.flatten };
    g.dist = Math.min(g.dist, 260);
    // Centre the node in the part of the screen not covered by panels.
    const [ox, oy] = this.visibleCentreOffset();
    const k = (2 * Math.tan((FOV * Math.PI) / 360) * g.dist) / this.h;
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
    g.tx -= (ox * right.x - oy * up.x) * k;
    g.ty -= (ox * right.y - oy * up.y) * k;
    g.tz -= (ox * right.z - oy * up.z) * k;
    this.goal = g;
    if (this.reducedMotion) { this.cam = { ...g }; this.goal = null; }
    this.dirty = true;
  }

  /** Screen space covered by panels / bars, in CSS px. */
  setInsets(i: { top: number; right: number; bottom: number }) {
    this.insets = i;
  }

  /** Gently pan so the node isn't hidden behind a panel. */
  ensureVisible(id: string) {
    const n = this.byId.get(id);
    if (!n) return;
    const { top, right, bottom } = this.insets;
    const m = 50;
    if (n.sx > m && n.sx < this.w - right - m && n.sy > top + m && n.sy < this.h - bottom - m) return;
    const [ox, oy] = this.visibleCentreOffset();
    const dx = n.sx - (this.w / 2 + ox), dy = n.sy - (this.h / 2 + oy);
    const g = { ...(this.goal ?? this.cam) };
    const k = (2 * Math.tan((FOV * Math.PI) / 360) * g.dist) / this.h;
    const rightV = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    const upV = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
    g.tx += (dx * rightV.x - dy * upV.x) * k;
    g.ty += (dx * rightV.y - dy * upV.y) * k;
    g.tz += (dx * rightV.z - dy * upV.z) * k;
    this.goal = g;
    if (this.reducedMotion) { this.cam = { ...g }; this.goal = null; }
    this.dirty = true;
  }

  private visibleCentreOffset(): [number, number] {
    const { top, right, bottom } = this.insets;
    return [-right / 2, (top - bottom) / 2];
  }

  setAutoRotate(on: boolean) {
    this.autoRotate = on;
    this.dirty = true;
  }

  dispose() {
    this.disposed = true;
    if (this.tapTimer) clearTimeout(this.tapTimer);
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.sim.stop();
    this.renderer.dispose();
    this.sphere.dispose();
    this.material.dispose();
    this.container.innerHTML = '';
  }

  /** For tests / debugging: projected screen positions of nodes. */
  debugScreenPositions() {
    return this.nodes.map((n) => ({ id: n.id, x: n.sx, y: n.sy, r: n.sr, visible: n.visible, label: n.data.label, pinned: n.data.pinned, pos: { x: n.x, y: n.y, z: n.z } }));
  }
  debugCamera() {
    return { ...this.cam, flatten: this.flatten, alpha: this.sim.alpha() };
  }
  debugEdges() {
    return this.edgeGeoms.map((g) => ({ id: g.e.id, mid: g.mid, label: g.e.label }));
  }

  // --------------------------------------------------------------- layout

  private anchorForce() {
    let nodes: SimNode[] = [];
    const f = (alpha: number) => {
      const k = 0.04 * alpha;
      const map = new Map(nodes.map((n) => [n.id, n]));
      for (const n of nodes) {
        if (n.data.kind !== 'ayah' || !n.data.anchor) continue;
        const t = map.get(n.data.anchor);
        if (!t) continue;
        n.vx! += (t.x - n.x) * k;
        n.vy! += (t.y - n.y) * k;
        if (n.vz !== undefined) n.vz += (t.z - n.z) * k;
      }
    };
    f.initialize = (ns: SimNode[]) => { nodes = ns; };
    return f;
  }

  /** Ordered layouts: pull ayahs to evenly spaced x positions by their order. */
  private orderTargets = new Map<string, number>();
  private orderForce() {
    let nodes: SimNode[] = [];
    const f = (alpha: number) => {
      if (!this.orderTargets.size) return;
      const k = 0.5 * alpha;
      for (const n of nodes) {
        const t = this.orderTargets.get(n.id);
        if (t === undefined) continue;
        n.vx! += (t - n.x) * k;
        if (n.vz !== undefined) n.vz += (0 - n.z) * k * 0.5;
      }
    };
    f.initialize = (ns: SimNode[]) => { nodes = ns; };
    return f;
  }

  private computeOrderTargets() {
    this.orderTargets.clear();
    if (!this.model || this.model.layout === 'free') return;
    const ayahs = this.nodes.filter((n) => n.data.order !== undefined && n.data.state !== 'hidden')
      .sort((a, b) => a.data.order! - b.data.order!);
    const gap = 46;
    ayahs.forEach((n, i) => this.orderTargets.set(n.id, (i - (ayahs.length - 1) / 2) * gap));
  }

  private reheat(a: number) {
    this.sim.alpha(Math.max(this.sim.alpha(), a));
    this.layoutRunning = true;
    this.dirty = true;
  }

  private settleNow() {
    this.sim.alphaTarget(0);
    let i = 0;
    while (this.sim.alpha() > 0.002 && i++ < 400) this.sim.tick();
    this.sim.alpha(0);
    this.endLayout();
  }

  private endLayout() {
    this.layoutRunning = false;
    if (this.fitOnSettle) { this.fitOnSettle = false; this.fit(false); }
    if (!this.model) return;
    // Ordered layouts are temporary: they never overwrite your positions.
    if (this.model.layout !== 'free') return;
    const pos = new Map<string, { x: number; y: number; z: number }>();
    for (const n of this.nodes) {
      pos.set(n.id, { x: n.x, y: n.y, z: n.z });
      n.dataPos = { x: n.x, y: n.y, z: n.z };
    }
    this.cb.onLayoutEnd(this.model.mapId, pos);
  }

  private fit(instant: boolean) {
    const vis = this.nodes.filter((n) => n.data.state !== 'hidden');
    const ns = vis.length ? vis : this.nodes;
    let cx = 0, cy = 0, cz = 0;
    for (const n of ns) { cx += n.x; cy += n.y; cz += n.z * this.flatten; }
    if (ns.length) { cx /= ns.length; cy /= ns.length; cz /= ns.length; }
    let r = 0;
    for (const n of ns) r = Math.max(r, Math.hypot(n.x - cx, n.y - cy, n.z * this.flatten - cz));
    const aspect = this.w / this.h;
    const fovMin = Math.min(FOV, 2 * Math.atan(Math.tan((FOV * Math.PI) / 360) * aspect) * (180 / Math.PI));
    const dist = clamp((r + 40) / Math.sin((fovMin * Math.PI) / 360) * 1.05, 160, MAX_DIST);
    const is2d = this.model?.view === '2d';
    const g = { yaw: is2d ? 0 : 0.5, pitch: is2d ? 0 : 0.25, dist, tx: cx, ty: cy, tz: cz };
    if (instant || this.reducedMotion) { this.cam = g; this.goal = null; } else this.goal = g;
    this.dirty = true;
  }

  // ---------------------------------------------------------------- loop

  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);

    // layout
    if (this.layoutRunning || this.sim.alpha() > 0.002) {
      this.layoutRunning = true;
      this.sim.tick();
      this.dirty = true;
      if (this.sim.alpha() <= 0.002 && this.gesture.kind !== 'drag') {
        this.sim.alpha(0);
        this.endLayout();
      }
    }

    // flatten transition
    const targetFlat = this.model?.view === '2d' ? 0 : 1;
    if (this.flatten !== targetFlat) {
      this.flatten += (targetFlat - this.flatten) * 0.15;
      if (Math.abs(this.flatten - targetFlat) < 0.01) this.flatten = targetFlat;
      this.dirty = true;
    }

    // camera animation
    if (this.goal) {
      const c = this.cam, g = this.goal, k = 0.18;
      c.yaw += (g.yaw - c.yaw) * k; c.pitch += (g.pitch - c.pitch) * k; c.dist += (g.dist - c.dist) * k;
      c.tx += (g.tx - c.tx) * k; c.ty += (g.ty - c.ty) * k; c.tz += (g.tz - c.tz) * k;
      if (Math.abs(g.dist - c.dist) < 0.5 && Math.abs(g.yaw - c.yaw) < 0.001 && Math.abs(g.pitch - c.pitch) < 0.001
        && Math.hypot(g.tx - c.tx, g.ty - c.ty, g.tz - c.tz) < 0.3) { this.cam = { ...g }; this.goal = null; }
      this.dirty = true;
    }
    if (this.autoRotate && this.model?.view !== '2d' && this.gesture.kind === 'none') {
      this.cam.yaw += 0.0035;
      this.dirty = true;
    }
    if ((Math.abs(this.inertia.yaw) > 0.0002 || Math.abs(this.inertia.pitch) > 0.0002) && this.gesture.kind === 'none') {
      this.cam.yaw += this.inertia.yaw;
      this.cam.pitch = clamp(this.cam.pitch + this.inertia.pitch, -1.45, 1.45);
      this.inertia.yaw *= 0.92; this.inertia.pitch *= 0.92;
      this.dirty = true;
    }

    if (this.dirty) {
      this.dirty = false;
      this.render();
    }
  };

  private resize() {
    const r = this.container.getBoundingClientRect();
    this.w = Math.max(1, r.width);
    this.h = Math.max(1, r.height);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(this.w, this.h, false);
    for (const c of [this.linkCanvas, this.labelCanvas]) {
      c.width = Math.round(this.w * this.dpr);
      c.height = Math.round(this.h * this.dpr);
    }
    this.camera.aspect = this.w / this.h;
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }

  private makeMesh(cap: number) {
    const m = new THREE.InstancedMesh(this.sphere, this.material, cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    m.frustumCulled = false;
    m.count = 0;
    this.capacity = cap;
    return m;
  }

  private updateCamera() {
    const c = this.cam;
    const cp = Math.cos(c.pitch);
    this.camera.position.set(
      c.tx + c.dist * cp * Math.sin(c.yaw),
      c.ty + c.dist * Math.sin(c.pitch),
      c.tz + c.dist * cp * Math.cos(c.yaw),
    );
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(c.tx, c.ty, c.tz);
    this.camera.updateMatrixWorld();
    const fog = this.scene.fog as THREE.Fog;
    fog.near = c.dist * 0.55;
    fog.far = c.dist * 2.8 + 200;
  }

  private tmp = new THREE.Vector3();
  private mat = new THREE.Matrix4();
  private col = new THREE.Color();

  private render() {
    this.updateCamera();
    const { w, h } = this;
    const focal = h / 2 / Math.tan((FOV * Math.PI) / 360);
    const camPos = this.camera.position;
    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);

    // --- project nodes
    let minD = Infinity, maxD = -Infinity;
    for (const n of this.nodes) {
      n.visible = n.data.state !== 'hidden';
      this.tmp.set(n.x, n.y, n.z * this.flatten);
      const depth = this.tmp.clone().sub(camPos).dot(camDir);
      n.depth = depth;
      this.tmp.project(this.camera);
      n.sx = (this.tmp.x * 0.5 + 0.5) * w;
      n.sy = (-this.tmp.y * 0.5 + 0.5) * h;
      const R = RADIUS[n.data.kind] * (n.data.selected ? 1.25 : 1);
      n.sr = depth > 1 ? (R * focal) / depth : 0;
      if (depth <= 1) n.visible = false;
      if (n.visible) { minD = Math.min(minD, depth); maxD = Math.max(maxD, depth); }
    }
    const span = Math.max(1, maxD - minD);
    const depthAlpha = (d: number) => 1 - 0.55 * clamp((d - minD) / span, 0, 1);

    // --- spheres
    if (this.nodes.length > this.capacity) {
      this.scene.remove(this.mesh);
      this.mesh.dispose();
      this.mesh = this.makeMesh(Math.ceil(this.nodes.length * 1.5));
      this.scene.add(this.mesh);
    }
    let i = 0;
    for (const n of this.nodes) {
      const R = n.visible ? RADIUS[n.data.kind] * (n.data.selected ? 1.25 : 1) : 0;
      this.mat.makeScale(R, R, R).setPosition(n.x, n.y, n.z * this.flatten);
      this.mesh.setMatrixAt(i, this.mat);
      this.col.copy(toColor(n.data.color));
      if (n.data.state === 'faded') this.col.lerp(BG, 0.82);
      this.mesh.setColorAt(i, this.col);
      i++;
    }
    this.mesh.count = this.nodes.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);

    // --- arrows + glows (under spheres)
    const L = this.lctx, dpr = this.dpr;
    L.setTransform(dpr, 0, 0, dpr, 0, 0);
    L.clearRect(0, 0, w, h);
    for (const n of this.nodes) {
      if (!n.visible || n.data.state === 'faded') continue;
      const g = n.sr * (n.data.kind !== 'ayah' ? 5 : 4.2);
      L.globalAlpha = depthAlpha(n.depth) * (n.data.selected || n.data.highlighted ? 1 : 0.75);
      L.drawImage(glowImage(n.data.color), n.sx - g / 2, n.sy - g / 2, g, g);
    }
    L.globalAlpha = 1;
    this.edgeGeoms = [];
    for (const e of this.edges) {
      const a = this.byId.get(e.from)!, b = this.byId.get(e.to)!;
      if (!a.visible || !b.visible || e.state === 'hidden') continue;
      const geom = this.drawEdge(L, e, a, b, depthAlpha((a.depth + b.depth) / 2));
      if (geom) this.edgeGeoms.push(geom);
    }

    // --- labels
    this.drawLabels(depthAlpha);
  }

  private drawEdge(L: CanvasRenderingContext2D, e: SceneEdge, a: SimNode, b: SimNode, dAlpha: number): EdgeGeom | null {
    const dx = b.sx - a.sx, dy = b.sy - a.sy;
    const len = Math.hypot(dx, dy);
    if (len < 2) return null;
    // Control point bent to the left of the direction of travel, so A→B and
    // B→A curve to opposite sides and are both visible.
    const bend = Math.min(0.18 * len, 60);
    const px = -dy / len, py = dx / len;
    const P0: [number, number] = [a.sx, a.sy];
    const P1: [number, number] = [(a.sx + b.sx) / 2 + px * bend, (a.sy + b.sy) / 2 + py * bend];
    const P2: [number, number] = [b.sx, b.sy];
    const t0 = clamp((a.sr + 2) / len, 0, 0.45), t1 = clamp(1 - (b.sr + 3) / len, 0.55, 1);
    const B = (t: number): [number, number] => {
      const u = 1 - t;
      return [u * u * P0[0] + 2 * u * t * P1[0] + t * t * P2[0], u * u * P0[1] + 2 * u * t * P1[1] + t * t * P2[1]];
    };
    const S = B(t0), E = B(t1);
    // blossom: control point of the sub-curve [t0, t1]
    const blos = (k: 0 | 1) => (1 - t0) * (1 - t1) * P0[k] + ((1 - t0) * t1 + t0 * (1 - t1)) * P1[k] + t0 * t1 * P2[k];
    const C: [number, number] = [blos(0), blos(1)];

    const faded = e.state === 'faded';
    const alpha = faded ? 0.1 : dAlpha * (e.highlighted || e.selected ? 1 : 0.8);
    const color = e.highlighted ? '#ffd76a' : e.color;
    const width = (e.selected || e.highlighted ? 2.6 : 1.5) * clamp(Math.sqrt(Math.max(a.sr, b.sr) / 6), 0.8, 1.4);

    L.strokeStyle = hexToRgba(color, alpha);
    L.lineWidth = width;
    L.lineCap = 'round';
    L.setLineDash(e.dash === 'dashed' ? [width * 4, width * 3] : e.dash === 'dotted' ? [0.1, width * 2.6] : []);
    L.beginPath();
    L.moveTo(S[0], S[1]);
    L.quadraticCurveTo(C[0], C[1], E[0], E[1]);
    L.stroke();
    L.setLineDash([]);

    // arrowhead, oriented along the tangent at the end
    const tx = E[0] - C[0], ty = E[1] - C[1];
    const tl = Math.hypot(tx, ty) || 1;
    const ux = tx / tl, uy = ty / tl;
    const ah = 6 + width * 2.2, aw = ah * 0.55;
    L.fillStyle = hexToRgba(color, alpha);
    L.beginPath();
    L.moveTo(E[0], E[1]);
    L.lineTo(E[0] - ux * ah - uy * aw, E[1] - uy * ah + ux * aw);
    L.lineTo(E[0] - ux * ah + uy * aw, E[1] - uy * ah - ux * aw);
    L.closePath();
    L.fill();

    const pts: [number, number][] = [];
    for (let k = 0; k <= 10; k++) pts.push(B(t0 + ((t1 - t0) * k) / 10));
    return { e, pts, mid: B(0.5), alpha };
  }

  private drawLabels(depthAlpha: (d: number) => number) {
    const T = this.tctx, dpr = this.dpr;
    T.setTransform(dpr, 0, 0, dpr, 0, 0);
    T.clearRect(0, 0, this.w, this.h);
    T.textAlign = 'center';
    T.textBaseline = 'top';

    const occupied: [number, number, number, number][] = [];
    const overlaps = (r: [number, number, number, number]) =>
      occupied.some((o) => r[0] < o[2] && r[2] > o[0] && r[1] < o[3] && r[3] > o[1]);

    // Priority: selected / highlighted / topics first, then nearest.
    const order = this.nodes.filter((n) => n.visible).sort((a, b) => {
      const pa = (a.data.selected ? 4 : 0) + (a.data.highlighted ? 2 : 0) + (a.data.kind !== 'ayah' ? 1 : 0);
      const pb = (b.data.selected ? 4 : 0) + (b.data.highlighted ? 2 : 0) + (b.data.kind !== 'ayah' ? 1 : 0);
      return pb - pa || a.depth - b.depth;
    });

    const refDepth = this.cam.dist;
    for (const n of order) {
      const d = n.data;
      const faded = d.state === 'faded';
      const s = clamp(Math.sqrt(refDepth / Math.max(n.depth, 1)), 0.82, 1.2);
      const alpha = faded ? 0.18 : clamp(depthAlpha(n.depth) + 0.15, 0, 1);

      // selection ring / connect-source ring
      if (d.selected || d.connectSource) {
        T.strokeStyle = d.connectSource ? 'rgba(125,211,192,0.95)' : 'rgba(255,236,170,0.95)';
        T.lineWidth = 2;
        T.setLineDash(d.connectSource ? [4, 4] : []);
        T.beginPath();
        T.arc(n.sx, n.sy, n.sr + 6, 0, Math.PI * 2);
        T.stroke();
        T.setLineDash([]);
      } else if (d.highlighted) {
        T.strokeStyle = 'rgba(255,215,106,0.8)';
        T.lineWidth = 1.5;
        T.beginPath();
        T.arc(n.sx, n.sy, n.sr + 4, 0, Math.PI * 2);
        T.stroke();
      }

      // label
      const isTopic = d.kind !== 'ayah';
      const glyph = GLYPH[d.kind];
      if (glyph && n.sr > 5) {
        T.font = `800 ${Math.round(n.sr * 1.25)}px Georgia, serif`;
        T.textBaseline = 'middle';
        T.fillStyle = 'rgba(12,16,36,0.85)';
        T.fillText(glyph, n.sx, n.sy + n.sr * 0.08);
        T.textBaseline = 'top';
      }
      const fs = Math.round((isTopic ? 14 : 12) * s);
      T.font = `${isTopic ? 700 : 600} ${fs}px Inter, system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans Bengali", sans-serif`;
      const text = d.label;
      const tw = T.measureText(text).width;
      const ly = n.sy + n.sr + 5;
      const rect: [number, number, number, number] = [n.sx - tw / 2 - 3, ly - 1, n.sx + tw / 2 + 3, ly + fs + 2];
      const must = d.selected || d.highlighted || isTopic;
      if (must || !overlaps(rect)) {
        occupied.push(rect);
        T.globalAlpha = alpha;
        T.lineWidth = 3.5;
        T.strokeStyle = 'rgba(8,12,30,0.85)';
        T.lineJoin = 'round';
        T.strokeText(text, n.sx, ly);
        T.fillStyle = LABEL_COLOR[d.kind];
        T.fillText(text, n.sx, ly);
        if (d.sublabel && (d.selected || s > 1.05)) {
          const fs2 = Math.round(10.5 * s);
          T.font = `500 ${fs2}px Inter, system-ui, sans-serif`;
          T.strokeText(d.sublabel, n.sx, ly + fs + 2);
          T.fillStyle = 'rgba(200,210,235,0.85)';
          T.fillText(d.sublabel, n.sx, ly + fs + 2);
          occupied.push([n.sx - 40, ly + fs + 2, n.sx + 40, ly + fs + 4 + fs2]);
        }
        T.globalAlpha = 1;
      }

      if (faded) continue;
      // inner-map badge (top-right)
      if (d.badge) this.badge(T, n.sx + n.sr * 0.85, n.sy - n.sr * 0.85, String(d.badge), '#7c6cf2', '#fff', alpha, s);
      // collapsed branch count (bottom-right)
      if (d.collapsedCount) this.badge(T, n.sx + n.sr * 0.9, n.sy + n.sr * 0.6, '+' + d.collapsedCount, '#33405f', '#f4d58d', alpha, s);
      // pin (top-left)
      if (d.pinned) this.pin(T, n.sx - n.sr * 0.95, n.sy - n.sr * 0.95, alpha, s);
      // note dot (left)
      if (d.hasNote) {
        T.globalAlpha = alpha;
        T.fillStyle = '#f4d58d';
        T.beginPath();
        T.arc(n.sx - n.sr - 4, n.sy + n.sr * 0.6, 2.6 * s, 0, Math.PI * 2);
        T.fill();
        T.globalAlpha = 1;
      }
    }

    // arrow labels
    T.textBaseline = 'middle';
    for (const g of this.edgeGeoms) {
      const e = g.e;
      if (!e.label || !(e.showLabel || e.selected) || e.state === 'faded') continue;
      T.font = `600 11px Inter, system-ui, sans-serif`;
      const tw = T.measureText(e.label).width;
      const [x, y] = g.mid;
      const pw = tw + 12, ph = 18;
      T.globalAlpha = Math.max(g.alpha, 0.75);
      T.fillStyle = e.selected ? 'rgba(60,52,20,0.95)' : 'rgba(14,20,44,0.88)';
      T.strokeStyle = hexToRgba(e.highlighted ? '#ffd76a' : e.color, 0.9);
      T.lineWidth = 1;
      roundRect(T, x - pw / 2, y - ph / 2, pw, ph, 9);
      T.fill();
      T.stroke();
      T.fillStyle = '#eef1fb';
      T.fillText(e.label, x, y + 0.5);
      T.globalAlpha = 1;
    }
  }

  private badge(T: CanvasRenderingContext2D, x: number, y: number, text: string, bg: string, fg: string, alpha: number, s: number) {
    T.font = `700 ${Math.round(9.5 * s)}px Inter, system-ui, sans-serif`;
    const tw = T.measureText(text).width;
    const h = 14 * s, w = Math.max(h, tw + 8 * s);
    T.globalAlpha = alpha;
    T.fillStyle = bg;
    T.strokeStyle = 'rgba(8,12,30,0.9)';
    T.lineWidth = 1.5;
    roundRect(T, x - w / 2, y - h / 2, w, h, h / 2);
    T.fill();
    T.stroke();
    T.fillStyle = fg;
    T.textBaseline = 'middle';
    T.fillText(text, x, y + 0.5);
    T.textBaseline = 'top';
    T.globalAlpha = 1;
  }

  private pin(T: CanvasRenderingContext2D, x: number, y: number, alpha: number, s: number) {
    T.save();
    T.globalAlpha = alpha;
    T.translate(x, y);
    T.scale(s, s);
    T.rotate(-0.6);
    T.fillStyle = '#ff8a8a';
    T.strokeStyle = 'rgba(8,12,30,0.9)';
    T.lineWidth = 1.2;
    T.beginPath();
    T.arc(0, -3, 3.4, 0, Math.PI * 2);
    T.fill();
    T.stroke();
    T.strokeStyle = '#e6e6e6';
    T.lineWidth = 1.4;
    T.beginPath();
    T.moveTo(0, 0);
    T.lineTo(0, 5);
    T.stroke();
    T.restore();
  }

  // ---------------------------------------------------------------- input

  private hitNode(x: number, y: number): SimNode | null {
    let best: SimNode | null = null, bestScore = Infinity;
    for (const n of this.nodes) {
      if (!n.visible || n.data.state === 'faded') continue;
      const d = Math.hypot(n.sx - x, n.sy - y);
      const tol = Math.max(n.sr + 8, 22); // ≥44px touch target
      if (d <= tol) {
        const score = d - n.sr + n.depth * 0.001;
        if (score < bestScore) { bestScore = score; best = n; }
      }
    }
    return best;
  }

  private hitEdge(x: number, y: number): SceneEdge | null {
    let best: SceneEdge | null = null, bestD = 14;
    for (const g of this.edgeGeoms) {
      if (g.e.state === 'faded') continue;
      for (let i = 1; i < g.pts.length; i++) {
        const d = distToSeg(x, y, g.pts[i - 1], g.pts[i]);
        if (d < bestD) { bestD = d; best = g.e; }
      }
      if (g.e.label && (g.e.showLabel || g.e.selected) && Math.abs(x - g.mid[0]) < 40 && Math.abs(y - g.mid[1]) < 11) return g.e;
    }
    return best;
  }

  private local(ev: PointerEvent | WheelEvent) {
    const r = this.labelCanvas.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
  }

  private bindInput() {
    const el = this.labelCanvas;
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', this.onDown);
    el.addEventListener('pointermove', this.onMove);
    el.addEventListener('pointerup', this.onUp);
    el.addEventListener('pointercancel', this.onUp);
    el.addEventListener('wheel', this.onWheel, { passive: false });
  }

  private onDown = (ev: PointerEvent) => {
    const p = this.local(ev);
    this.labelCanvas.setPointerCapture(ev.pointerId);
    this.pointers.set(ev.pointerId, p);
    this.inertia = { yaw: 0, pitch: 0 };
    if (this.goal) { this.goal = null; }
    const g = this.gesture;
    if (this.pointers.size === 2) {
      // second finger: cancel node drag, start pinch
      if (g.kind === 'drag') this.endDrag(false);
      const [a, b] = [...this.pointers.values()];
      Object.assign(g, { kind: 'pinch', pinchDist: Math.hypot(a.x - b.x, a.y - b.y), midX: (a.x + b.x) / 2, midY: (a.y + b.y) / 2, node: null });
      return;
    }
    if (this.pointers.size > 2) return;
    const node = this.hitNode(p.x, p.y);
    Object.assign(g, { kind: 'maybe', startX: p.x, startY: p.y, startT: performance.now(), node, button: ev.button });
    if (ev.button === 2 || ev.button === 1 || ev.shiftKey) g.node = null;
    if (ev.button === 2 || ev.button === 1) g.kind = 'pan';
  };

  private onMove = (ev: PointerEvent) => {
    const p = this.local(ev);
    const prev = this.pointers.get(ev.pointerId);
    const g = this.gesture;
    if (!prev) {
      // hover (mouse)
      if (ev.pointerType === 'mouse') {
        const over = this.hitNode(p.x, p.y) || this.hitEdge(p.x, p.y);
        this.labelCanvas.style.cursor = over ? 'pointer' : 'grab';
      }
      return;
    }
    this.pointers.set(ev.pointerId, p);

    if (g.kind === 'pinch' && this.pointers.size >= 2) {
      const [a, b] = [...this.pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      if (g.pinchDist > 0) this.cam.dist = clamp(this.cam.dist * (g.pinchDist / dist), MIN_DIST, MAX_DIST);
      this.pan(mx - g.midX, my - g.midY);
      g.pinchDist = dist; g.midX = mx; g.midY = my;
      this.dirty = true;
      return;
    }

    const dx = p.x - prev.x, dy = p.y - prev.y;
    if (g.kind === 'maybe') {
      if (Math.hypot(p.x - g.startX, p.y - g.startY) < 7) return;
      if (g.node) this.startDrag(g.node);
      else g.kind = this.model?.view === '2d' || ev.shiftKey ? 'pan' : 'rotate';
    }
    if (g.kind === 'rotate') {
      const ky = -dx * 0.006, kp = dy * 0.006;
      this.cam.yaw += ky;
      this.cam.pitch = clamp(this.cam.pitch + kp, -1.45, 1.45);
      this.inertia = this.reducedMotion ? { yaw: 0, pitch: 0 } : { yaw: ky, pitch: kp };
      this.dirty = true;
    } else if (g.kind === 'pan') {
      this.pan(dx, dy);
      this.dirty = true;
    } else if (g.kind === 'drag' && g.node) {
      const w = this.pointToWorld(p.x, p.y, g.node);
      if (w) {
        g.node.fx = g.node.x = w.x;
        g.node.fy = g.node.y = w.y;
        if (this.model?.view !== '2d') g.node.fz = g.node.z = w.z;
        else g.node.fz = g.node.z;
        this.layoutRunning = true;
        this.dirty = true;
      }
    }
  };

  private onUp = (ev: PointerEvent) => {
    const p = this.local(ev);
    this.pointers.delete(ev.pointerId);
    const g = this.gesture;
    if (g.kind === 'pinch') {
      if (this.pointers.size === 1) {
        // continue with the remaining finger as a rotate/pan, without jumps
        const [rest] = [...this.pointers.values()];
        Object.assign(g, { kind: 'maybe', startX: rest.x - 100, startY: rest.y - 100, node: null });
      } else if (this.pointers.size === 0) g.kind = 'none';
      return;
    }
    if (this.pointers.size > 0) return;
    if (g.kind === 'maybe' && ev.type === 'pointerup') {
      const quick = performance.now() - g.startT < 600;
      if (quick && Math.hypot(p.x - g.startX, p.y - g.startY) < 10) this.tap(p.x, p.y, g.node);
    } else if (g.kind === 'drag') {
      this.endDrag(true);
    }
    g.kind = 'none';
    g.node = null;
  };

  private onWheel = (ev: WheelEvent) => {
    ev.preventDefault();
    const factor = Math.exp(ev.deltaY * (ev.deltaMode === 1 ? 0.05 : 0.0015));
    this.cam.dist = clamp(this.cam.dist * factor, MIN_DIST, MAX_DIST);
    this.goal = null;
    this.dirty = true;
  };

  private tap(x: number, y: number, node: SimNode | null) {
    const n = node ?? this.hitNode(x, y);
    if (n) {
      const t = performance.now();
      if (this.lastTap.id === n.id && t - this.lastTap.t < 350) {
        this.lastTap = { id: '', t: 0 };
        if (this.tapTimer) { clearTimeout(this.tapTimer); this.tapTimer = null; }
        this.cb.onNodeDoubleTap(n.id);
      } else {
        // Wait briefly so a double-tap isn't swallowed by the panel that a
        // single tap opens.
        this.lastTap = { id: n.id, t };
        if (this.tapTimer) clearTimeout(this.tapTimer);
        const id = n.id;
        this.tapTimer = setTimeout(() => { this.tapTimer = null; this.cb.onNodeTap(id); }, this.immediateTap ? 0 : 260);
      }
      return;
    }
    const e = this.hitEdge(x, y);
    if (e) { this.cb.onEdgeTap(e.id); return; }
    this.cb.onBackgroundTap();
  }

  private startDrag(n: SimNode) {
    this.gesture.kind = 'drag';
    n.fx = n.x; n.fy = n.y; n.fz = n.z;
    this.sim.alphaTarget(0.25);
    this.sim.alpha(Math.max(this.sim.alpha(), 0.25));
    this.layoutRunning = true;
    this.autoRotateWasOn = this.autoRotate;
    this.autoRotate = false;
  }
  private autoRotateWasOn = false;

  private endDrag(commit: boolean) {
    const n = this.gesture.node;
    this.sim.alphaTarget(0);
    this.autoRotate = this.autoRotateWasOn;
    this.gesture.kind = 'none';
    this.gesture.node = null;
    if (n && commit && this.model?.layout === 'free') {
      n.dataPos = { x: n.x, y: n.y, z: n.z };
      this.cb.onNodeDragEnd(n.id, { x: n.x, y: n.y, z: n.z });
    }
  }

  private pan(dx: number, dy: number) {
    const k = (2 * Math.tan((FOV * Math.PI) / 360) * this.cam.dist) / this.h;
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
    this.cam.tx += (-dx * right.x + dy * up.x) * k;
    this.cam.ty += (-dx * right.y + dy * up.y) * k;
    this.cam.tz += (-dx * right.z + dy * up.z) * k;
  }

  /** Screen point → world point on the camera-facing plane through `n`. */
  private pointToWorld(x: number, y: number, n: SimNode) {
    const ndc = new THREE.Vector2((x / this.w) * 2 - 1, -(y / this.h) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const normal = new THREE.Vector3();
    this.camera.getWorldDirection(normal);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, new THREE.Vector3(n.x, n.y, n.z * this.flatten));
    const out = new THREE.Vector3();
    if (!ray.ray.intersectPlane(plane, out)) return null;
    if (this.flatten < 1 && this.flatten > 0) out.z /= this.flatten;
    return out;
  }
}

function clamp(v: number, a: number, b: number) {
  return v < a ? a : v > b ? b : v;
}

function distToSeg(x: number, y: number, a: [number, number], b: [number, number]) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy || 1;
  const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / l2, 0, 1);
  return Math.hypot(x - (a[0] + t * dx), y - (a[1] + t * dy));
}

function roundRect(T: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  T.beginPath();
  T.moveTo(x + r, y);
  T.arcTo(x + w, y, x + w, y + h, r);
  T.arcTo(x + w, y + h, x, y + h, r);
  T.arcTo(x, y + h, x, y, r);
  T.arcTo(x, y, x + w, y, r);
  T.closePath();
}
