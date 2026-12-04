// Road geometry: jittered meandering bands and the paved square, as path strings in map dp (G6-15).
import type { RoadPiece } from "../../../content/village/generated/index.node";
import type { Cell } from "../core/grid";
import { type Point, project, type Rect } from "../core/projection";
import { rngFromKey } from "../core/rng";
import { KINDS } from "./kinds";
import { round3 } from "./round";
import type { Entity, EntityId } from "./types";

/** Every roads.json look starts with this; engine-scene-roads checks it. */
export const ROAD_LOOK_PREFIX = "road_";

export type Wander = { nodeJitter: number; sway: number; period: number; seed: number };
export type SquareConfig = { knots: number; radius: number; salt: number; seed: number };

// Same cell hash as ground.ts's, kept here because ground.ts does not export it.
const hash = (seed: number, a: number, b: number, sel: number) =>
  rngFromKey(`${seed}:${a},${b}:${sel}`)();
const r1 = (n: number) => Math.round(n * 10) / 10 + 0;
const dp = (p: Point) => project(p).map(r1).join(",");

/** A slow wave along a row or column, its phase a hash of that row or column. */
const sway = (w: Wander, t: number, line: number, sel: number) =>
  w.sway * Math.sin((2 * Math.PI * t) / w.period + 2 * Math.PI * hash(w.seed, line, sel, 68));

/** A street node in grid units: the cell centre moved by up to nodeJitter either way, plus the sway. */
export function jitteredNode([gx, gy]: Cell, w: Wander): Point {
  return [
    gx + 0.5 + (hash(w.seed, gx, gy, 60) - 0.5) * 2 * w.nodeJitter + sway(w, gy, gx, 1),
    gy + 0.5 + (hash(w.seed, gx, gy, 61) - 0.5) * 2 * w.nodeJitter + sway(w, gx, gy, 2),
  ];
}

const halfWidth = ([gx, gy]: Cell, width: number, w: Wander) =>
  (width / 2) * (0.92 + 0.16 * hash(w.seed, gx, gy, 65));

const disc = (c: Point, r: number): Point[] =>
  Array.from(
    { length: 10 },
    (_, k): Point => [
      c[0] + r * Math.cos((2 * Math.PI * k) / 10),
      c[1] + r * Math.sin((2 * Math.PI * k) / 10),
    ],
  );

const cellKey = (c: Cell) => `${c[0]},${c[1]}`;
const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
const smoothstep = (t: number) => t * t * (3 - 2 * t);

/** A band edge: two 4-neighbour cells and the band's width in cells. */
export type BandEdge = { from: Cell; to: Cell; width: number };
/** Each edge's band keyed `gx,gy>gx,gy`, and where the bands put each street node (grid units). */
export type Bands = { d: Map<string, string>; node: (c: Cell) => Point | undefined };

/** How far the smoothing may take a node from its cell centre, per axis, in cells: the walkers stay on the cells. */
const DRIFT = 0.4;
/** Passes of the smoothing: three take a staircase's corners most of the way to its diagonal. */
const SMOOTH = 3;
/** Samples along an edge and the share of the half width its edge noise moves. */
const STEPS = 16;
const RAG = 0.26;
/** How far a node may sit from its cell centre, as a share of its half width (G8L-04b). */
const WALKER_MARGIN = 0.7;

type Links = Map<string, Cell[]>;

/** Each cell's neighbours over a list of edges. */
function linked(list: readonly { from: Cell; to: Cell }[]): Links {
  const out: Links = new Map();
  for (const e of list)
    for (const [a, b] of [
      [e.from, e.to],
      [e.to, e.from],
    ] as const)
      out.set(cellKey(a), [...(out.get(cellKey(a)) ?? []), b]);
  return out;
}

/**
 * The jittered nodes, a run node (two neighbours) pulled SMOOTH times toward its neighbours' mean, within DRIFT of its
 * cell centre; then every node is held within `reach(cell)` of that centre, where walkers walk, so the band drawn
 * around it covers them (G8L-04b).
 */
function smoothNodes(
  cells: ReadonlyMap<string, Cell>,
  nbrs: Links,
  w: Wander,
  reach: (c: Cell) => number,
): Map<string, Point> {
  const clamp = (v: number, centre: number) =>
    Math.min(Math.max(v, centre - DRIFT), centre + DRIFT);
  let pos = new Map([...cells].map(([k, c]) => [k, jitteredNode(c, w)]));
  for (let pass = 0; pass < SMOOTH; pass++) {
    const next = new Map(pos);
    for (const [k, c] of cells) {
      const [n0, n1, more] = nbrs.get(k) ?? [];
      const [p, a, b] = [pos.get(k), n0 && pos.get(cellKey(n0)), n1 && pos.get(cellKey(n1))];
      if (more || !(p && a && b)) continue;
      next.set(k, [
        clamp(p[0] / 2 + (a[0] + b[0]) / 4, c[0] + 0.5),
        clamp(p[1] / 2 + (a[1] + b[1]) / 4, c[1] + 0.5),
      ]);
    }
    pos = next;
  }
  for (const [k, c] of cells) {
    const p = pos.get(k) as Point;
    const [dx, dy] = [p[0] - c[0] - 0.5, p[1] - c[1] - 0.5];
    const r = Math.hypot(dx, dy);
    const k2 = r > reach(c) ? reach(c) / r : 1;
    pos.set(k, [c[0] + 0.5 + dx * k2, c[1] + 0.5 + dy * k2]);
  }
  return pos;
}

/** A cubic Hermite curve from `a` (tangent `ta`) to `b` (tangent `tb`) at `t`: the point and the unit direction. */
function hermite(a: Point, ta: Point, b: Point, tb: Point, t: number): [Point, Point] {
  const h = [
    2 * t ** 3 - 3 * t ** 2 + 1,
    t ** 3 - 2 * t ** 2 + t,
    -2 * t ** 3 + 3 * t ** 2,
    t ** 3 - t ** 2,
  ];
  const d = [6 * t ** 2 - 6 * t, 3 * t ** 2 - 4 * t + 1, -6 * t ** 2 + 6 * t, 3 * t ** 2 - 2 * t];
  const mix = (k: number[], i: 0 | 1) =>
    (k[0] as number) * a[i] +
    (k[1] as number) * ta[i] +
    (k[2] as number) * b[i] +
    (k[3] as number) * tb[i];
  const v: Point = [mix(d, 0), mix(d, 1)];
  const m = Math.hypot(v[0], v[1]) || 1;
  return [
    [mix(h, 0), mix(h, 1)],
    [v[0] / m, v[1] / m],
  ];
}

/** The closed outline of a curve sampled `steps` times, each side `half(t, side)` away from it. */
function ribbonAlong(
  curve: (t: number) => [Point, Point],
  steps: number,
  half: (t: number, side: 0 | 1) => number,
): Point[] {
  const sides = Array.from({ length: steps + 1 }, (_, i): [Point, Point] => {
    const t = i / steps;
    const [p, [ux, uy]] = curve(t);
    const [hl, hr] = [half(t, 0), half(t, 1)];
    return [
      [p[0] - uy * hl, p[1] + ux * hl],
      [p[0] + uy * hr, p[1] - ux * hr],
    ];
  });
  // Travelling forward on the right then back on the left turns the polygon the discs' way.
  return [...sides.map(([, r]) => r), ...sides.map(([l]) => l).reverse()];
}

const closed = (polys: readonly Point[][]) => polys.map((p) => `M${p.map(dp).join("L")}Z`).join("");

/**
 * The bands of a whole network (G8L-04). Each node starts at its jittered point; nodes on a plain run (two
 * neighbours) are pulled toward their neighbours' mean for SMOOTH passes, within DRIFT of the cell centre, so a
 * staircase of cells becomes a slanting curve. Each edge is a Hermite curve whose tangent at a run node is the
 * Catmull-Rom one, so two edges meet without a corner. A node is as wide as its widest edge, and an edge eases from
 * one end's width to the other's, so a lane flares where it meets the main street. Both sides ripple by a noise whose
 * value at a node is the node's, so neighbouring bands share their seam. Junctions and ends, the drawn streets'
 * ends at the island's edge included, get a disc. Curves and widths follow `graph` (by default the edges drawn):
 * given the whole layout's streets, an edge has the same curve at every level it shows at, so one painting of the
 * roads fits them all. No node sits farther from its cell centre than WALKER_MARGIN of its half width, so walkers,
 * who walk cell centres, walk on the band.
 */
export function networkBands(
  edges: readonly BandEdge[],
  w: Wander,
  graph: readonly BandEdge[] = edges,
): Bands {
  const nbrs = linked(graph);
  const shown = linked(edges);
  const wide = new Map<string, number>();
  for (const e of graph)
    for (const c of [e.from, e.to])
      wide.set(cellKey(c), Math.max(wide.get(cellKey(c)) ?? 0, e.width));
  const cells = new Map<string, Cell>();
  for (const e of [...graph, ...edges]) for (const c of [e.from, e.to]) cells.set(cellKey(c), c);
  const halfAt = (c: Cell) => halfWidth(c, wide.get(cellKey(c)) ?? 0, w);
  // A walker on the cell centre stays well inside the band: the ribbon's ripple narrows it to 87 % at most.
  const pos = smoothNodes(cells, nbrs, w, (c) => Math.min(DRIFT, WALKER_MARGIN * halfAt(c)));
  const at = (c: Cell) => pos.get(cellKey(c)) as Point;
  const run = (c: Cell) => (nbrs.get(cellKey(c)) ?? []).length === 2;
  /** The tangent at `c` going toward `toward`: Catmull-Rom on a run, else the chord. */
  const tangent = (c: Cell, toward: Cell): Point => {
    if (!run(c)) return sub(at(toward), at(c));
    const back = (nbrs.get(cellKey(c)) ?? []).find((n) => cellKey(n) !== cellKey(toward)) as Cell;
    return [(at(toward)[0] - at(back)[0]) / 2, (at(toward)[1] - at(back)[1]) / 2];
  };
  const d = new Map<string, string>();
  for (const e of edges) {
    const [ha, hb] = [halfAt(e.from), halfAt(e.to)];
    const flip = e.to[0] > e.from[0] ? 0 : 10;
    // The ripple's knots at eighths; the two ends are the nodes' own, shared by every band meeting there.
    const knot = (side: number, k: number) => {
      const [c, sel] =
        k === 0 ? [e.from, 70] : k === 8 ? [e.to, 70] : [e.from, 72 + flip + side * 20 + k];
      return hash(w.seed, c[0], c[1], sel) - 0.5;
    };
    const rag = (side: number, t: number) => {
      const k = Math.min(7, Math.floor(t * 8));
      return knot(side, k) + (knot(side, k + 1) - knot(side, k)) * smoothstep(t * 8 - k);
    };
    const ribbon = ribbonAlong(
      (t) =>
        hermite(at(e.from), tangent(e.from, e.to), at(e.to), sub([0, 0], tangent(e.to, e.from)), t),
      STEPS,
      (t, side) => (ha + (hb - ha) * smoothstep(t)) * (1 + RAG * rag(side, t)),
    );
    // a run of the layout where the drawn streets stop (the island's edge) is an end too: its walker needs the disc
    const caps = [e.from, e.to]
      .filter((c) => !run(c) || (shown.get(cellKey(c)) ?? []).length !== 2)
      .map((c) => disc(at(c), halfAt(c)));
    d.set(`${cellKey(e.from)}>${cellKey(e.to)}`, closed([ribbon, ...caps]));
  }
  return { d, node: (c) => pos.get(cellKey(c)) };
}

/** The filled band of one edge alone, a closed `M...Z` path: its network of one edge. */
export function bandPath(edge: { from: Cell; to: Cell }, width: number, w: Wander): string {
  return networkBands([{ ...edge, width }], w).d.get(
    `${cellKey(edge.from)}>${cellKey(edge.to)}`,
  ) as string;
}

/**
 * A footpath from a street node to a door, both in grid units: a curve that leaves the street along the chord and
 * comes in toward the building's front when the street lies before it, its width easing from `width` at the street
 * to `taper` of it at the door, where a worn apron of the full width lies.
 */
export function footpathPath(
  from: Point,
  door: Point,
  width: number,
  taper: number,
  w: Wander,
): string {
  const chord = sub(door, from);
  const len = Math.hypot(chord[0], chord[1]) || 1;
  // A door is on its footprint's front corner: coming from the front means travelling toward -gx -gy.
  const front = chord[0] + chord[1] < 0 ? 0.7 : 0;
  const tb: Point = [
    chord[0] * (1 - front) - (front * len) / Math.SQRT2,
    chord[1] * (1 - front) - (front * len) / Math.SQRT2,
  ];
  const [qx, qy] = [Math.round(door[0] * 8), Math.round(door[1] * 8)];
  const ribbon = ribbonAlong(
    (t) => hermite(from, chord, door, tb, t),
    8,
    (t, side) =>
      (width / 2) *
      (1 - (1 - taper) * smoothstep(t)) *
      (1 + RAG * (hash(w.seed, qx, qy, 90 + side * 10 + Math.round(t * 8)) - 0.5)),
  );
  return closed([ribbon, disc(door, width / 2)]);
}

/** The square's blob knots in grid units around the anchor cell. */
export function squareKnots([gx, gy]: Cell, s: SquareConfig): Point[] {
  const h = (k: number) => hash(s.seed, gx, gy, 40 + s.salt * 24 + k);
  return Array.from({ length: s.knots }, (_, i): Point => {
    const a = ((i + (h(i) - 0.5) * 0.5) * 2 * Math.PI) / s.knots;
    const r = s.radius * (0.87 + 0.26 * h(s.knots + i));
    return [gx + 0.5 + r * Math.cos(a), gy + 0.5 + r * Math.sin(a)];
  });
}

/** The square's blob outline in dp around the anchor cell. */
export function squarePath(anchor: Cell, s: SquareConfig): string {
  const pts = squareKnots(anchor, s).map((p) => project(p));
  const at = (i: number) => pts[i % s.knots] as Point;
  const mid = (i: number) =>
    `${r1((at(i)[0] + at(i + 1)[0]) / 2)},${r1((at(i)[1] + at(i + 1)[1]) / 2)}`;
  // A quadratic B-spline: each control point mirrors the last through the midpoint, which `T` does alone.
  const q = (i: number) => (i === 1 ? `Q${r1(at(i)[0])},${r1(at(i)[1])} ${mid(i)}` : `T${mid(i)}`);
  return `M${mid(0)}${Array.from({ length: s.knots }, (_, i) => q(i + 1)).join("")}Z`;
}

/** The map-dp box of a path's points, padded by a pixel for the antialiasing. */
export function poseOf(d: string): Rect {
  const n = Array.from(d.matchAll(/-?\d+(?:\.\d+)?/g), (m) => Number(m[0]));
  const xs = n.filter((_, i) => i % 2 === 0);
  const ys = n.filter((_, i) => i % 2 === 1);
  const [x, y] = [Math.min(...xs) - 1, Math.min(...ys) - 1];
  return {
    x: round3(x),
    y: round3(y),
    w: round3(Math.max(...xs) + 1 - x),
    h: round3(Math.max(...ys) + 1 - y),
  };
}

/** One ground entity per piece, its id the key; the look is the piece's, the geometry stays in the piece. */
export const roadEntities = (pieces: Readonly<Record<string, RoadPiece>>): Entity[] =>
  Object.entries(pieces).map(([id, p]) => ({
    id: id as EntityId,
    kind: "road",
    layer: KINDS.road.layer,
    footprint: p.footprint,
    slot: [{ part: "body", visual: p.look }],
    rankRule: KINDS.road.rankRule,
    blocks: KINDS.road.blocks,
    pose: p.pose,
    configId: "roads",
    traits: {},
  }));
