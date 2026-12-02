import * as THREE from 'three';
import type { NodeKind } from '../types';
import type { Floor, Thread } from './building';

// ---------------------------------------------------------------------------
// Building view: every floor (map) is a glass plate; floors stack upward by
// nesting depth. Gold threads join the same ayah / topic across floors.
// Drag to rotate, pinch / scroll to zoom, two fingers / right-drag to pan,
// tap a floor (or a node on it) to step into it.
// ---------------------------------------------------------------------------

export interface BuildingModel {
  floors: Floor[];
  threads: Thread[];
  names: Record<string, string>; // floor id → name
  labels: Record<string, string>; // entity → label ("2:255", topic name)
  current: string; // floor you came from
  reducedMotion: boolean;
}

export interface BuildingCallbacks {
  onEnterFloor(floorId: string, entity?: string): void;
}

const PLATE = 260;
const GAP_X = 70;
const LEVEL_H = 150;
const FOV = 50;
const KIND_COLOR: Record<NodeKind, string> = { topic: '#e9c46a', ayah: '#7dd3c0', question: '#ff9f80', source: '#9fb4d9' };
const R: Record<NodeKind, number> = { topic: 6, ayah: 3.6, question: 5, source: 4.6 };

interface PlacedNode { floor: Floor; i: number; pos: THREE.Vector3; sx: number; sy: number; vis: boolean }

export class BuildingScene {
  private host: HTMLElement;
  private cb: BuildingCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 1, 1, 20000);
  private overlay: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private group = new THREE.Group();
  private plates: { floor: Floor; mesh: THREE.Mesh; centre: THREE.Vector3 }[] = [];
  private placed: PlacedNode[] = [];
  private model: BuildingModel | null = null;
  private cam = { yaw: 0.65, pitch: 0.42, dist: 900, tx: 0, ty: 0, tz: 0 };
  private goal: typeof this.cam | null = null;
  private w = 1; private h = 1; private dpr = 1;
  private dirty = true;
  private raf = 0;
  private ro: ResizeObserver;
  private pointers = new Map<number, { x: number; y: number }>();
  private g = { kind: 'none' as 'none' | 'maybe' | 'rotate' | 'pan' | 'pinch', sx: 0, sy: 0, t: 0, pd: 0, mx: 0, my: 0 };
  private hover: string | null = null;
  private disposed = false;

  constructor(host: HTMLElement, cb: BuildingCallbacks) {
    this.host = host;
    this.cb = cb;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setClearColor(0, 0);
    this.overlay = document.createElement('canvas');
    for (const c of [this.renderer.domElement, this.overlay]) {
      Object.assign(c.style, { position: 'absolute', inset: '0', width: '100%', height: '100%' });
      host.appendChild(c);
    }
    this.overlay.style.touchAction = 'none';
    this.overlay.setAttribute('role', 'img');
    this.overlay.setAttribute('aria-label', 'Building view: all floors stacked. Tap a floor to enter it.');
    this.ctx = this.overlay.getContext('2d')!;
    this.scene.fog = new THREE.Fog(0x0b1026, 600, 3000);
    this.scene.add(new THREE.AmbientLight(0xffffff, 1.8));
    const key = new THREE.DirectionalLight(0xffffff, 1.2);
    key.position.set(0.4, 1, 0.6);
    this.scene.add(key);
    this.scene.add(this.group);
    this.bind();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.loop();
  }

  setModel(m: BuildingModel) {
    this.model = m;
    this.build();
    this.fit(true);
  }

  zoom(f: number) { this.goal = { ...(this.goal ?? this.cam), dist: clamp((this.goal ?? this.cam).dist * f, 80, 8000) }; this.snap(); }
  resetView() { this.fit(false); }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.group.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose?.(); });
    this.renderer.dispose();
    this.host.innerHTML = '';
  }

  /** For tests: screen centres of floors. */
  debugFloors() {
    return this.plates.map((p) => { const s = this.project(p.centre); return { id: p.floor.id, level: p.floor.level, x: s.x, y: s.y }; });
  }
  debugThreads() { return this.model?.threads.length ?? 0; }

  // ------------------------------------------------------------------ build

  private floorOrigin(f: Floor, perLevel: Map<number, number>) {
    const n = perLevel.get(f.level) ?? 1;
    const x = (f.slot - (n - 1) / 2) * (PLATE + GAP_X);
    return new THREE.Vector3(x, f.level * LEVEL_H, 0);
  }

  private build() {
    for (const c of [...this.group.children]) {
      this.group.remove(c);
      const m = c as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose?.();
    }
    this.plates = [];
    this.placed = [];
    const m = this.model!;
    const perLevel = new Map<number, number>();
    for (const f of m.floors) perLevel.set(f.level, (perLevel.get(f.level) ?? 0) + 1);

    const sphere = new THREE.SphereGeometry(1, 14, 10);
    const counts = m.floors.reduce((a, f) => a + f.nodes.length, 0);
    const dots = new THREE.InstancedMesh(sphere, new THREE.MeshLambertMaterial({ fog: true }), Math.max(1, counts));
    dots.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, counts) * 3), 3);
    const edgePts: number[] = [];
    let k = 0;
    const mat = new THREE.Matrix4();
    const where = new Map<string, Map<string, THREE.Vector3>>(); // entity → floor → pos

    for (const f of m.floors) {
      const o = this.floorOrigin(f, perLevel);
      const current = f.id === m.current;
      const plate = new THREE.Mesh(
        new THREE.BoxGeometry(PLATE, 2, PLATE),
        new THREE.MeshLambertMaterial({ color: current ? 0x3a3f7a : f.orphan ? 0x2a2a3a : 0x1d2758, transparent: true, opacity: current ? 0.55 : 0.38, depthWrite: false, fog: true }),
      );
      plate.position.copy(o).add(new THREE.Vector3(0, -2, 0));
      plate.userData.floor = f.id;
      this.group.add(plate);
      const frame = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(PLATE, 2, PLATE)),
        new THREE.LineBasicMaterial({ color: current ? 0xf4d58d : 0x8a7a45, transparent: true, opacity: current ? 0.9 : 0.45, fog: true }),
      );
      frame.position.copy(plate.position);
      this.group.add(frame);
      this.plates.push({ floor: f, mesh: plate, centre: o.clone() });

      f.nodes.forEach((n, i) => {
        const pos = new THREE.Vector3(o.x + n.u * PLATE, o.y + R[n.kind] + 1, o.z + n.v * PLATE);
        const r = R[n.kind];
        mat.makeScale(r, r, r).setPosition(pos);
        dots.setMatrixAt(k, mat);
        dots.setColorAt(k, new THREE.Color(KIND_COLOR[n.kind]));
        k++;
        this.placed.push({ floor: f, i, pos, sx: 0, sy: 0, vis: true });
        const byFloor = where.get(n.entity) ?? new Map();
        if (!byFloor.has(f.id)) byFloor.set(f.id, pos);
        where.set(n.entity, byFloor);
      });
      for (const [a, b] of f.edges) {
        const pa = this.placed[this.placed.length - f.nodes.length + a].pos, pb = this.placed[this.placed.length - f.nodes.length + b].pos;
        edgePts.push(pa.x, pa.y, pa.z, pb.x, pb.y, pb.z);
      }
    }
    dots.count = k;
    dots.instanceMatrix.needsUpdate = true;
    this.group.add(dots);

    if (edgePts.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(edgePts, 3));
      this.group.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x9db8ff, transparent: true, opacity: 0.45, fog: true })));
    }

    // Threads: same entity on several floors.
    const threadPts: number[] = [];
    for (const t of m.threads) {
      const byFloor = where.get(t.entity);
      if (!byFloor) continue;
      const pts = t.floors.map((id) => byFloor.get(id)).filter(Boolean) as THREE.Vector3[];
      for (let i = 1; i < pts.length; i++) threadPts.push(pts[i - 1].x, pts[i - 1].y, pts[i - 1].z, pts[i].x, pts[i].y, pts[i].z);
    }
    if (threadPts.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(threadPts, 3));
      this.group.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffd76a, transparent: true, opacity: 0.95 })));
    }
    this.dirty = true;
  }

  private fit(instant: boolean) {
    const box = new THREE.Box3();
    for (const p of this.plates) box.expandByPoint(p.centre.clone().add(new THREE.Vector3(PLATE / 2, 20, PLATE / 2))).expandByPoint(p.centre.clone().sub(new THREE.Vector3(PLATE / 2, 0, PLATE / 2)));
    if (box.isEmpty()) box.set(new THREE.Vector3(-150, 0, -150), new THREE.Vector3(150, 40, 150));
    const c = box.getCenter(new THREE.Vector3());
    const r = box.getSize(new THREE.Vector3()).length() / 2;
    const aspect = this.w / this.h;
    const fovMin = Math.min(FOV, (2 * Math.atan(Math.tan((FOV * Math.PI) / 360) * aspect) * 180) / Math.PI);
    const dist = clamp(r / Math.sin((fovMin * Math.PI) / 360) * 0.95, 200, 8000);
    const g = { yaw: 0.65, pitch: 0.42, dist, tx: c.x, ty: c.y, tz: c.z };
    if (instant || this.model?.reducedMotion) { this.cam = g; this.goal = null; } else this.goal = g;
    this.dirty = true;
  }

  private snap() { if (this.model?.reducedMotion && this.goal) { this.cam = { ...this.goal }; this.goal = null; } this.dirty = true; }

  // ------------------------------------------------------------------ frame

  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    if (this.goal) {
      const c = this.cam, g = this.goal, k = 0.18;
      (Object.keys(c) as (keyof typeof c)[]).forEach((key) => { c[key] += (g[key] - c[key]) * k; });
      if (Math.abs(g.dist - c.dist) < 0.5 && Math.abs(g.yaw - c.yaw) < 0.001 && Math.hypot(g.tx - c.tx, g.ty - c.ty, g.tz - c.tz) < 0.3) { this.cam = { ...g }; this.goal = null; }
      this.dirty = true;
    }
    if (!this.dirty) return;
    this.dirty = false;
    this.render();
  };

  private resize() {
    const r = this.host.getBoundingClientRect();
    this.w = Math.max(1, r.width); this.h = Math.max(1, r.height);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(this.w, this.h, false);
    this.overlay.width = Math.round(this.w * this.dpr);
    this.overlay.height = Math.round(this.h * this.dpr);
    this.camera.aspect = this.w / this.h;
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }

  private project(v: THREE.Vector3) {
    const p = v.clone().project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * this.w, y: (-p.y * 0.5 + 0.5) * this.h, behind: p.z > 1 };
  }

  private render() {
    const c = this.cam;
    const cp = Math.cos(c.pitch);
    this.camera.position.set(c.tx + c.dist * cp * Math.sin(c.yaw), c.ty + c.dist * Math.sin(c.pitch), c.tz + c.dist * cp * Math.cos(c.yaw));
    this.camera.lookAt(c.tx, c.ty, c.tz);
    this.camera.updateMatrixWorld();
    const fog = this.scene.fog as THREE.Fog;
    fog.near = c.dist * 0.6; fog.far = c.dist * 3;
    this.renderer.render(this.scene, this.camera);

    const T = this.ctx, m = this.model;
    T.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    T.clearRect(0, 0, this.w, this.h);
    if (!m) return;
    for (const p of this.placed) { const s = this.project(p.pos); p.sx = s.x; p.sy = s.y; p.vis = !s.behind; }

    // floor names, at each plate's front-left corner
    T.textBaseline = 'middle';
    for (const p of this.plates) {
      const corner = this.project(p.centre.clone().add(new THREE.Vector3(-PLATE / 2, 0, PLATE / 2)));
      if (corner.behind) continue;
      const name = (p.floor.orphan ? '(unlinked) ' : '') + (m.names[p.floor.id] ?? p.floor.id);
      const count = p.floor.nodes.length;
      const text = `${name}  ·  ${count}`;
      T.font = '700 12px Inter, system-ui, sans-serif';
      const tw = T.measureText(text).width;
      const hot = this.hover === p.floor.id || p.floor.id === m.current;
      T.fillStyle = hot ? 'rgba(60,52,20,0.95)' : 'rgba(14,20,44,0.88)';
      T.strokeStyle = hot ? 'rgba(244,213,141,0.95)' : 'rgba(233,196,106,0.4)';
      T.lineWidth = 1;
      roundRect(T, corner.x - 4, corner.y - 11, tw + 16, 22, 11);
      T.fill(); T.stroke();
      T.fillStyle = '#f4d58d';
      T.textAlign = 'left';
      T.fillText(text, corner.x + 4, corner.y + 0.5);
    }

    // labels: threaded entities and named nodes; everything when small
    const threaded = new Set(m.threads.map((t) => t.entity));
    const labelAll = this.placed.length <= 70;
    T.textAlign = 'center';
    T.textBaseline = 'top';
    const used: [number, number, number, number][] = [];
    for (const p of this.placed) {
      if (!p.vis) continue;
      const n = p.floor.nodes[p.i];
      const isThread = threaded.has(n.entity);
      if (!labelAll && !isThread && n.kind === 'ayah') continue;
      const text = m.labels[n.entity] ?? n.ref;
      T.font = `${isThread || n.kind !== 'ayah' ? 700 : 500} 10.5px Inter, system-ui, sans-serif`;
      const tw = T.measureText(text).width;
      const rect: [number, number, number, number] = [p.sx - tw / 2 - 2, p.sy + 5, p.sx + tw / 2 + 2, p.sy + 18];
      if (!isThread && used.some((o) => rect[0] < o[2] && rect[2] > o[0] && rect[1] < o[3] && rect[3] > o[1])) continue;
      used.push(rect);
      T.lineWidth = 3; T.strokeStyle = 'rgba(8,12,30,0.85)';
      T.strokeText(text, p.sx, p.sy + 6);
      T.fillStyle = isThread ? '#ffd76a' : n.kind === 'topic' ? '#f4d58d' : '#dfe5f5';
      T.fillText(text, p.sx, p.sy + 6);
    }
  }

  // ------------------------------------------------------------------ input

  private bind() {
    const el = this.overlay;
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      const p = this.local(e);
      this.pointers.set(e.pointerId, p);
      this.goal = null;
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        Object.assign(this.g, { kind: 'pinch', pd: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 });
      } else Object.assign(this.g, { kind: e.button === 2 || e.button === 1 ? 'pan' : 'maybe', sx: p.x, sy: p.y, t: performance.now() });
    });
    el.addEventListener('pointermove', (e) => {
      const p = this.local(e);
      const prev = this.pointers.get(e.pointerId);
      if (!prev) {
        if (e.pointerType === 'mouse') {
          const f = this.hitFloor(p.x, p.y);
          if (f !== this.hover) { this.hover = f; this.dirty = true; }
          el.style.cursor = f ? 'pointer' : 'grab';
        }
        return;
      }
      this.pointers.set(e.pointerId, p);
      const g = this.g;
      if (g.kind === 'pinch' && this.pointers.size >= 2) {
        const [a, b] = [...this.pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        if (g.pd > 0) this.cam.dist = clamp(this.cam.dist * (g.pd / d), 80, 8000);
        this.pan(mx - g.mx, my - g.my);
        Object.assign(g, { pd: d, mx, my });
        this.dirty = true;
        return;
      }
      if (g.kind === 'maybe' && Math.hypot(p.x - g.sx, p.y - g.sy) > 7) g.kind = e.shiftKey ? 'pan' : 'rotate';
      const dx = p.x - prev.x, dy = p.y - prev.y;
      if (g.kind === 'rotate') { this.cam.yaw -= dx * 0.006; this.cam.pitch = clamp(this.cam.pitch + dy * 0.006, 0.05, 1.45); this.dirty = true; }
      else if (g.kind === 'pan') { this.pan(dx, dy); this.dirty = true; }
    });
    const up = (e: PointerEvent) => {
      const p = this.local(e);
      this.pointers.delete(e.pointerId);
      if (this.g.kind === 'pinch') { if (!this.pointers.size) this.g.kind = 'none'; else this.g.kind = 'pan'; return; }
      if (this.pointers.size) return;
      if (this.g.kind === 'maybe' && e.type === 'pointerup' && performance.now() - this.g.t < 600) this.tap(p.x, p.y);
      this.g.kind = 'none';
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.cam.dist = clamp(this.cam.dist * Math.exp(e.deltaY * 0.0015), 80, 8000);
      this.goal = null;
      this.dirty = true;
    }, { passive: false });
  }

  private local(e: PointerEvent) {
    const r = this.overlay.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private tap(x: number, y: number) {
    // a node first (generous touch radius), then the plate under the finger
    let best: PlacedNode | null = null, bd = 22;
    for (const p of this.placed) {
      if (!p.vis) continue;
      const d = Math.hypot(p.sx - x, p.sy - y);
      if (d < bd) { bd = d; best = p; }
    }
    if (best) { this.cb.onEnterFloor(best.floor.id, best.floor.nodes[best.i].entity); return; }
    const f = this.hitFloor(x, y);
    if (f) this.cb.onEnterFloor(f);
  }

  private hitFloor(x: number, y: number): string | null {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((x / this.w) * 2 - 1, -(y / this.h) * 2 + 1), this.camera);
    const hit = ray.intersectObjects(this.plates.map((p) => p.mesh), false)[0];
    return (hit?.object.userData.floor as string) ?? null;
  }

  private pan(dx: number, dy: number) {
    const k = (2 * Math.tan((FOV * Math.PI) / 360) * this.cam.dist) / this.h;
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    const upV = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
    this.cam.tx += (-dx * right.x + dy * upV.x) * k;
    this.cam.ty += (-dx * right.y + dy * upV.y) * k;
    this.cam.tz += (-dx * right.z + dy * upV.z) * k;
  }
}

function clamp(v: number, a: number, b: number) { return v < a ? a : v > b ? b : v; }

function roundRect(T: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  T.beginPath();
  T.moveTo(x + r, y);
  T.arcTo(x + w, y, x + w, y + h, r);
  T.arcTo(x + w, y + h, x, y + h, r);
  T.arcTo(x, y + h, x, y, r);
  T.arcTo(x, y, x + w, y, r);
  T.closePath();
}
