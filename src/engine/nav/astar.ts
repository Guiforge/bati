// A* on a cost grid, four directions, Manhattan heuristic.

import { type Cell, cellIndex, type Grid } from "../core/grid";

const STEPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/**
 * Costs per cell; Infinity (or a cell outside the grid) is closed. Open costs are integers, at
 * least 1, or the Manhattan heuristic overestimates and routes stop being optimal. A fraction
 * Float32 cannot hold exactly is refused by gridFromRows, never rounded.
 */
export type CostGrid = Grid<Float32Array>;

type Open = { readonly i: number; readonly f: number };

const INF = Number.POSITIVE_INFINITY;

/** Takes the open node of least f out of the list, the lower index first on a tie. */
function popBest(open: Open[]): Open | undefined {
  let best = 0;
  for (let j = 1; j < open.length; j++) {
    const o = open[j];
    const b = open[best];
    if (o && b && (o.f < b.f || (o.f === b.f && o.i < b.i))) best = j;
  }
  return open.splice(best, 1)[0];
}

/** The in-grid neighbour indices of index `i`, in STEPS order. */
function neighbours(i: number, w: number, h: number): number[] {
  const x = i % w;
  const y = Math.floor(i / w);
  const out: number[] = [];
  for (const [dx, dy] of STEPS) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < w && ny < h) out.push(ny * w + nx);
  }
  return out;
}

function isOpen(costs: CostGrid, i: number): boolean {
  return i >= 0 && (costs.data[i] ?? INF) !== INF;
}

function rebuild(prev: ReadonlyMap<number, number>, t: number, costs: CostGrid): Cell[] {
  const route = [t];
  for (let p = prev.get(t); p !== undefined; p = prev.get(p)) route.unshift(p);
  const w = costs.size[0];
  return route.map((i): Cell => [costs.origin[0] + (i % w), costs.origin[1] + Math.floor(i / w)]);
}

/** Offers every open neighbour of `from` a cheaper route through it. */
function relax(
  from: number,
  costs: CostGrid,
  g: Map<number, number>,
  prev: Map<number, number>,
  closed: ReadonlySet<number>,
  open: Open[],
  dist: (i: number) => number,
): void {
  for (const n of neighbours(from, costs.size[0], costs.size[1])) {
    const gn = (g.get(from) ?? 0) + (costs.data[n] ?? INF);
    if (closed.has(n) || gn >= (g.get(n) ?? INF)) continue;
    g.set(n, gn);
    prev.set(n, from);
    open.push({ i: n, f: gn + dist(n) });
  }
}

/**
 * The cells from `start` to `goal` included, or null when either is closed or the goal is
 * unreachable. Ties on f go to the lower row-major index (gy * width + gx), so a route is stable.
 */
export function astar(costs: CostGrid, start: Cell, goal: Cell): Cell[] | null {
  const w = costs.size[0];
  const s = cellIndex(costs, start);
  const t = cellIndex(costs, goal);
  if (!isOpen(costs, s) || !isOpen(costs, t)) return null;
  const dist = (i: number) =>
    Math.abs((i % w) - (t % w)) + Math.abs(Math.floor(i / w) - Math.floor(t / w));
  const g = new Map<number, number>([[s, 0]]);
  const prev = new Map<number, number>();
  const open: Open[] = [{ i: s, f: dist(s) }];
  const closed = new Set<number>();
  for (let cur = popBest(open); cur; cur = popBest(open)) {
    if (closed.has(cur.i)) continue;
    if (cur.i === t) return rebuild(prev, t, costs);
    closed.add(cur.i);
    relax(cur.i, costs, g, prev, closed, open, dist);
  }
  return null;
}
