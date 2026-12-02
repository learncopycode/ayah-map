declare module 'd3-force-3d' {
  // Minimal typings for the parts of d3-force-3d used by Ayah Map.
  /* eslint-disable @typescript-eslint/no-explicit-any */
  export interface SimNode {
    index?: number;
    x?: number; y?: number; z?: number;
    vx?: number; vy?: number; vz?: number;
    fx?: number | null; fy?: number | null; fz?: number | null;
  }
  export interface Simulation<N extends SimNode> {
    nodes(): N[];
    nodes(n: N[]): this;
    alpha(): number;
    alpha(a: number): this;
    alphaMin(a: number): this;
    alphaDecay(a: number): this;
    alphaTarget(a: number): this;
    velocityDecay(a: number): this;
    numDimensions(n: 1 | 2 | 3): this;
    force(name: string): any;
    force(name: string, f: any): this;
    tick(n?: number): this;
    restart(): this;
    stop(): this;
    on(type: string, cb: (() => void) | null): this;
  }
  export function forceSimulation<N extends SimNode>(nodes?: N[], numDimensions?: number): Simulation<N>;
  export function forceManyBody(): any;
  export function forceLink(links?: any[]): any;
  export function forceCenter(x?: number, y?: number, z?: number): any;
  export function forceCollide(radius?: number | ((n: any) => number)): any;
  export function forceX(x?: number): any;
  export function forceY(y?: number): any;
  export function forceZ(z?: number): any;
  export function forceRadial(r: number, x?: number, y?: number, z?: number): any;
}
