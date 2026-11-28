/**
 * @jest-environment node
 */
import { type Cell, gridFromRows, makeGrid } from "@/src/engine/core/grid";
import { rngFromKey } from "@/src/engine/core/rng";
import { astar } from "@/src/engine/nav/astar";

const costs = (rows: string[], origin: [number, number] = [0, 0]) =>
  gridFromRows(Float32Array, origin, rows, (ch) =>
    ch === "#" ? Number.POSITIVE_INFINITY : Number(ch),
  );

describe("engine astar", () => {
  test("a straight run returns every cell, start and goal included", () => {
    expect(astar(costs(["1111"]), [0, 0], [3, 0])).toEqual([
      [0, 0],
      [1, 0],
      [2, 0],
      [3, 0],
    ]);
  });

  test("it detours round a closed cell and prefers the cheap row to dear grass", () => {
    const g = costs(["1#1", "191", "111"]);
    expect(astar(g, [0, 0], [2, 0])).toEqual([
      [0, 0],
      [0, 1],
      [0, 2],
      [1, 2],
      [2, 2],
      [2, 1],
      [2, 0],
    ]);
  });

  test("a tie between two equal routes goes to the lower row-major index", () => {
    // Open 2x2: (0,0) to (1,1) via (1,0) or (0,1); the lower index (1,0) = 1 beats (0,1) = 2.
    expect(astar(costs(["11", "11"]), [0, 0], [1, 1])).toEqual([
      [0, 0],
      [1, 0],
      [1, 1],
    ]);
  });

  test("a closed goal or start, or an unreachable goal, gives null", () => {
    expect([
      astar(costs(["1#"]), [0, 0], [1, 0]),
      astar(costs(["#1"]), [0, 0], [1, 0]),
      astar(costs(["1#1"]), [0, 0], [2, 0]),
    ]).toEqual([null, null, null]);
  });

  test("start equal to goal gives the single cell, and negative origins work", () => {
    expect(astar(costs(["11", "11"], [-1, -1]), [-1, -1], [-1, -1])).toEqual([[-1, -1]]);
    expect(astar(costs(["11", "11"], [-1, -1]), [-1, -1], [0, 0])).toEqual([
      [-1, -1],
      [0, -1],
      [0, 0],
    ]);
  });

  test("a goal outside the grid gives null", () => {
    expect(astar(costs(["11"]), [0, 0], [5, 0])).toBeNull();
  });
});

const INF = Number.POSITIVE_INFINITY;
const SIZES: [number, number, number, number][] = [
  [5, 4, 0, 0],
  [9, 9, -3, -4],
  [12, 7, 5, -2],
  [16, 16, -8, -8],
];

function randomGrid(rng: () => number, w: number, h: number, ox: number, oy: number) {
  const g = makeGrid(Float32Array, [ox, oy], [w, h]);
  for (let i = 0; i < w * h; i++) {
    const r = rng();
    g.data[i] = r < 0.2 ? INF : r < 0.6 ? 1 : 3;
  }
  return g;
}

type G = ReturnType<typeof randomGrid>;

function nextToVisit(dist: number[], done: boolean[]): number {
  let u = -1;
  dist.forEach((d, i) => {
    if (!done[i] && d < INF && (u < 0 || d < (dist[u] ?? INF))) u = i;
  });
  return u;
}

function relaxAll(g: G, dist: number[], u: number): void {
  const w = g.size[0];
  const x = u % w;
  const y = Math.floor(u / w);
  for (const [dx, dy] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const) {
    if (x + dx < 0 || y + dy < 0 || x + dx >= w || y + dy >= g.size[1]) continue;
    const n = (y + dy) * w + x + dx;
    dist[n] = Math.min(dist[n] ?? INF, (dist[u] ?? INF) + (g.data[n] ?? INF));
  }
}

/** Plain O(n^2) Dijkstra: cost of entering each cell after the start, Infinity when unreachable. */
function dijkstra(g: G, s: number, t: number): number {
  const dist = new Array<number>(g.data.length).fill(INF);
  const done = new Array<boolean>(g.data.length).fill(false);
  dist[s] = (g.data[s] ?? INF) === INF ? INF : 0;
  for (let u = nextToVisit(dist, done); u >= 0; u = nextToVisit(dist, done)) {
    done[u] = true;
    relaxAll(g, dist, u);
  }
  return dist[t] ?? INF;
}

/** What is wrong with a route, as readable strings; empty when it is a valid shortest route. */
function routeFaults(g: G, route: Cell[], s: Cell, t: Cell, best: number) {
  const [w, h] = g.size;
  const [ox, oy] = g.origin;
  const faults: string[] = [];
  const seen = new Set<string>();
  let total = 0;
  if (route[0]?.join() !== s.join()) faults.push("start");
  if (route[route.length - 1]?.join() !== t.join()) faults.push("goal");
  route.forEach(([x, y], j) => {
    const idx = (y - oy) * w + (x - ox);
    const cost = x >= ox && x < ox + w && y >= oy && y < oy + h ? (g.data[idx] ?? INF) : INF;
    if (cost === INF) faults.push(`closed ${x},${y}`);
    if (seen.has(`${x},${y}`)) faults.push(`repeat ${x},${y}`);
    seen.add(`${x},${y}`);
    const prev = route[j - 1];
    if (prev) total += cost;
    if (prev && Math.abs(prev[0] - x) + Math.abs(prev[1] - y) !== 1) faults.push(`jump ${x},${y}`);
  });
  if (total !== best) faults.push(`cost ${total} vs ${best}`);
  return faults;
}

function pairFaults(g: G, rng: () => number): { faults: string[]; real: boolean } {
  const [w, h] = g.size;
  const si = Math.floor(rng() * w * h);
  const ti = Math.floor(rng() * w * h);
  const start: Cell = [g.origin[0] + (si % w), g.origin[1] + Math.floor(si / w)];
  const goal: Cell = [g.origin[0] + (ti % w), g.origin[1] + Math.floor(ti / w)];
  const best = dijkstra(g, si, ti);
  const route = astar(g, start, goal);
  const fresh = { ...g, data: new Float32Array(g.data) };
  const faults: string[] = [];
  if (JSON.stringify(astar(fresh, start, goal)) !== JSON.stringify(route))
    faults.push("nondeterministic");
  if ((route === null) !== (best === INF)) faults.push(`null mismatch ${start} ${goal}`);
  if (route) faults.push(...routeFaults(g, route, start, goal, best));
  return { faults, real: route !== null && si !== ti };
}

describe("engine astar properties on seeded grids", () => {
  test.each(SIZES)("agrees with Dijkstra on a %ix%i grid at origin (%i, %i)", (w, h, ox, oy) => {
    const rng = rngFromKey(`astar-${w}-${h}-${ox}-${oy}`);
    const faults: string[] = [];
    let real = 0;
    for (let n = 0; n < 12; n++) {
      const g = randomGrid(rng, w, h, ox, oy);
      for (let k = 0; k < 15; k++) {
        const r = pairFaults(g, rng);
        faults.push(...r.faults);
        if (r.real) real++;
      }
    }
    expect(faults).toEqual([]);
    expect(real).toBeGreaterThanOrEqual(50);
  });
});
