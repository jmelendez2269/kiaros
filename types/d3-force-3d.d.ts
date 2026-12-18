declare module 'd3-force-3d' {
  interface Simulation {
    stop(): Simulation
    force(key: string, force: unknown): Simulation
    tick(count: number): Simulation
  }
  export function forceSimulation(nodes: { x: number; y: number }[]): Simulation
  export function forceCollide(radius: number): unknown
  export function forceLink(links: { source: number; target: number }[]): {
    distance(n: number): { strength(k: number): unknown }
  }
  export function forceX(x: number): { strength(n: number): unknown }
  export function forceY(y: number): { strength(n: number): unknown }
}
