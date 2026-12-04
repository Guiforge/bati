// The stream as one smoothed band with its banks and core, in map dp (G5-35). Computed once per level by the ground generator.

import { finite } from "../core/finite";
import type { Cell } from "../core/grid";
import { type Point, project } from "../core/projection";
import { rngFromKey } from "../core/rng";
import type { Content } from "./types";

export type Stream = {
  band: string;
  banks: string[];
  core: string;
  /** The paints in drawing order, the banks outer to inner, the band, the core; one source for the app and the png. */
  paints: Record<
    "day" | "night",
    { d: string; fill: string; opacity: number; clip: boolean; stroke: null }[]
  >;
};

/** Water, bridge and waterfall cells as one chain, end to end (4-neighbours); throws on a gap or a branch. */
export function waterChain(
  water: Pick<ReturnType<Content["waterConfig"]>, "water" | "bridges" | "waterfalls">,
): Cell[] {
  const cells = [...water.water, ...water.bridges, ...water.waterfalls];
  const has = new Set(cells.map(([x, y]) => `${x},${y}`));
  const nbrs = ([x, y]: Cell): Cell[] =>
    (
      [
        [x + 1, y],
        [x - 1, y],
        [x, y + 1],
        [x, y - 1],
      ] as const
    ).filter(([a, b]) => has.has(`${a},${b}`));
  const chain: Cell[] = [];
  const seen = new Set<string>();
  for (let c: Cell | undefined = cells.find((k) => nbrs(k).length <= 1); c; ) {
    seen.add(`${c[0]},${c[1]}`);
    chain.push(c);
    c = nbrs(c).find(([a, b]) => !seen.has(`${a},${b}`));
  }
  const seenAll = new Set(chain.map(([x, y]) => `${x},${y}`));
  const bad =
    cells.find((k) => nbrs(k).length > 2) ?? cells.find(([x, y]) => !seenAll.has(`${x},${y}`));
  if (bad) throw new Error(`waterChain: cell ${bad.join(",")} is a branch or past a gap`);
  return chain;
}

const r1 = (n: number) => finite(Math.round(n * 10) / 10, "stream.r1");

/** `n` points per span of a Catmull-Rom spline through `pts`, the last point included. */
function smooth(pts: readonly Point[], n: number): Point[] {
  const at = (i: number) => pts[Math.max(0, Math.min(pts.length - 1, i))] as Point;
  const out: Point[] = [];
  for (let i = 0; i < pts.length - 1; i++)
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)] as [
        Point,
        Point,
        Point,
        Point,
      ];
      const f = (j: 0 | 1) =>
        0.5 *
        (2 * p1[j] +
          (p2[j] - p0[j]) * t +
          (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t +
          (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t * t * t);
      out.push([f(0), f(1)]);
    }
  return [...out, pts[pts.length - 1] as Point];
}

/** The outline of a band along `line`, `half[i]` its half-width at point i, in grid units. */
function outline(line: readonly Point[], half: readonly number[]): Point[] {
  const sides = line.map((p, i): [Point, Point] => {
    const a = line[Math.max(0, i - 1)] as Point;
    const b = line[Math.min(line.length - 1, i + 1)] as Point;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [nx, ny, h] = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len, Math.max(0, half[i] ?? 0)];
    return [
      [p[0] + nx * h, p[1] + ny * h],
      [p[0] - nx * h, p[1] - ny * h],
    ];
  });
  return [...sides.map(([l]) => l), ...sides.map(([, r]) => r).reverse()];
}

/** The stream's centre line, one point per chain cell in grid units, with each cell's direction along the chain (the
 * water's flow, chain order) and which cells are painted pieces (bridges, waterfalls). */
export function streamCourse(water: ReturnType<Content["waterConfig"]>): {
  chain: Cell[];
  centres: Point[];
  dirs: Point[];
  fixed: boolean[];
} {
  const chain: Cell[] = waterChain(water);
  const painted = new Set([...water.bridges, ...water.waterfalls].map(([x, y]) => `${x},${y}`));
  const { amplitude, period, seed, fade: FADE } = water.ribbon;
  const fixed = chain.map(([x, y]) => painted.has(`${x},${y}`));
  const [x0, y0] = chain[0] ?? [0, 0];
  const phase = 2 * Math.PI * rngFromKey(`${seed}:${x0},${y0}:70`)();
  const dirs = chain.map((c, i): Point => {
    const a = chain[i - 1] ?? c;
    const b = chain[i + 1] ?? c;
    const n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / n, (b[1] - a[1]) / n];
  });
  const fade = (i: number) =>
    Math.min(1, ...fixed.flatMap((f, j) => (f ? [Math.abs(i - j) / FADE] : [])));
  const centres = chain.map(([x, y], i): Point => {
    const [dx, dy] = dirs[i] as Point;
    const o = amplitude * Math.sin((2 * Math.PI * i) / period + phase) * fade(i);
    return [x + 0.5 - dy * o, y + 0.5 + dx * o];
  });
  return { chain, centres, dirs, fixed };
}

/**
 * The stream along the whole chain. `points` are the vertices of its widest bank, in map dp:
 * the bounds a ground tile must cover.
 */
export function buildStream(water: ReturnType<Content["waterConfig"]>): {
  stream: Stream;
  points: Point[];
} {
  const { chain, centres, dirs, fixed } = streamCourse(water);
  const { half, waver, waverPeriod, seed, paintedHalf } = water.ribbon;
  const [x0, y0] = chain[0] ?? [0, 0];
  const phaseW = 2 * Math.PI * rngFromKey(`${seed}:${x0},${y0}:71`)();
  const halves = chain.map((_, i) =>
    fixed[i] ? paintedHalf : half + waver * Math.sin((2 * Math.PI * i) / waverPeriod + phaseW),
  );
  // Cut square at the two cell edges of the chain's ends.
  const end = (i: number, s: -1 | 1): Point => {
    const [x, y] = centres[i] as Point;
    const [dx, dy] = dirs[i] as Point;
    return [x + s * 0.5 * dx, y + s * 0.5 * dy];
  };
  const last = chain.length - 1;
  const line = smooth([end(0, -1), ...centres, end(last, 1)], water.step);
  // The half-width rides the same spline as the line, as a point on the x axis.
  const widths = smooth(
    [halves[0] ?? half, ...halves, halves[last] ?? half].map((v): Point => [v, 0]),
    water.step,
  ).map(([v]) => v);
  const polygon = (plus: number) =>
    outline(
      line,
      widths.map((w) => w + plus),
    ).map((p): Point => {
      const [x, y] = project(p);
      return [r1(x), r1(y)];
    });
  const d = (poly: readonly Point[]) =>
    chain.length ? `M${poly.map((p) => p.join(",")).join("L")}Z` : "";
  // Outer to inner whatever the content order; the opacity follows its bank.
  const sorted = [...water.bank].sort((a, b) => b.step - a.step);
  const banks = sorted.map((b) => d(polygon(b.step)));
  const widest = polygon(Math.max(0, ...water.bank.map((b) => b.step)));
  const [band, core] = [d(polygon(0)), d(polygon(-water.core))];
  const paint = (path: string, fill: string, opacity: number) => ({
    d: path,
    fill,
    opacity,
    clip: false as const,
    stroke: null,
  });
  const paints = (light: "day" | "night") => [
    ...banks.map((b, i) => paint(b, water.stream.bank[light], sorted[i]?.opacity ?? 1)),
    paint(band, water.stream.band[light], 1),
    paint(core, water.stream.core[light], water.stream.coreOpacity[light]),
  ];
  return {
    stream: {
      band,
      banks,
      core,
      paints: { day: paints("day"), night: paints("night") },
    },
    points: widest,
  };
}
