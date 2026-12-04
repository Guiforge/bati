import type { MapContent } from "../../../content/village/generated/index.node";
import { finite } from "../core/finite";
import type { Cell } from "../core/grid";
import { type Point, project, type Rect, tiles } from "../core/projection";
import { rngFromKey } from "../core/rng";
import { islandAt } from "./island";
import { buildStream, type Stream } from "./stream";
import type { BuildingId, Content, Entity } from "./types";

export const GROUND_RATIO = 3;
export const RIM_REACH = 32;
export const ISLAND_SHADOW_DY = 6;

export type GroundPaint = {
  d: string;
  fill: string;
  opacity: number;
  clip: boolean;
  stroke: { colour: string; width: number } | null;
};
export type GroundTile = {
  id: string;
  rect: Rect;
  island: string;
  /** The stream runs through this tile: its paths are drawn in it. */
  streamed: boolean;
  world: readonly GroundPaint[];
  paints: readonly GroundPaint[];
};
export type GroundLevel = {
  villageLevel: number;
  area: Rect;
  stream: Stream;
  tiles: readonly GroundTile[];
};
export type GroundDecal = { kind: string; a: number; b: number; rot: number };
export type GroundCell = {
  cell: Cell;
  kind: string;
  patch: string | null;
  rim: 0 | 1 | 2 | 3;
  decal: GroundDecal | null;
  pebbles: readonly (readonly [u: number, v: number, size: number])[];
};

// Ports the ideas of the legacy vector ground (solVarie, solOrganique, bord): a colour variant per
// cell from smooth noise, decals and pebbles by hashes of the cell, organic lawn patches and rim
// dusk, and an island edge of smooth bulges. Everything is a hash of the cell and the biome seed.

type Src = Pick<Content, "mapAt" | "footprints">;
type Layout = MapContent["layout"];
type Variants = MapContent["ambiances"]["biomes"]["default"]["variants"];
/** What the engine draws for a decal kind: polygons in dp about its foot, and whether it lies at any angle. */
export type DecalShapes = Record<
  string,
  { polygons: readonly (readonly Point[])[]; rotates: boolean }
>;
type DecalDef = Variants["decals"][keyof Variants["decals"]];
type OnIsland = (x: number, y: number) => boolean;
type Ctx = {
  layout: Layout;
  v: Variants;
  ground: MapContent["ambiances"]["biomes"]["default"]["ground"];
  on: OnIsland;
  footprints: ReadonlySet<string>;
  shapes: DecalShapes;
};
type Art = {
  cell: GroundCell;
  own: Rect;
  box: Rect;
  rimmed: boolean;
  outline: Point[][];
  patchD: string;
  duskD: string;
  pebbleD: string;
  decalD: string;
};

const LAND = ["grass", "path", "tree", "rocks", "grove"];
const PATH_KINDS = ["path", "bridge"];
const RIM_RINGS = [1, 2, 3] as const;
const SIDES = [
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
] as const;
const RIM_SEED = 31;
const BULGE_MIN = 10;
const BULGE_MAX = 24;
const BULGE_STEPS = 5;
const PATCH_KNOTS = 5;
const DUSK_KNOTS = 5;
const GROW = 16;

const r1 = (n: number) => finite(Math.round(n * 10) / 10, "ground.r1");
const hash = (seed: number, gx: number, gy: number, sel: number) =>
  rngFromKey(`${seed}:${gx},${gy}:${sel}`)();
const key = (x: number, y: number) => `${x},${y}`;
const kindAt = (l: Layout, x: number, y: number): string | undefined =>
  l.ground[y - l.origin]?.[x - l.origin];
const levelAt = (l: Layout, x: number, y: number): number | null =>
  l.levels[y - l.origin]?.[x - l.origin] ?? null;
const subpath = (pts: readonly Point[], dy = 0) =>
  `${pts.map((p, i) => `${i ? "L" : "M"}${r1(p[0])},${r1(p[1] + dy)}`).join("")}Z`;
const corners = (gx: number, gy: number): Point[] => {
  const square: Point[] = [
    [gx, gy],
    [gx + 1, gy],
    [gx + 1, gy + 1],
    [gx, gy + 1],
  ];
  return square.map((c) => project(c));
};

function pick<T extends { weight: number }>(list: readonly T[], u: number): T {
  const target = u * list.reduce((s, e) => s + e.weight, 0);
  let acc = 0;
  const hit = list.find((e) => {
    acc += e.weight;
    return target < acc;
  });
  return hit ?? (list[list.length - 1] as T);
}

/** Smooth value noise in [0, 1): a lattice hash of period `period` cells, smoothstep-interpolated. */
function noise(seed: number, gx: number, gy: number, period: number): number {
  const x = gx / period;
  const y = gy / period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);
  const h = (a: number, b: number) => hash(seed, a, b, 7);
  const top = h(ix, iy) * (1 - fx) + h(ix + 1, iy) * fx;
  const bottom = h(ix, iy + 1) * (1 - fx) + h(ix + 1, iy + 1) * fx;
  return top * (1 - fy) + bottom * fy;
}

function patchColour(v: Variants, gx: number, gy: number): string {
  const n = noise(v.seed, gx, gy, v.patch);
  const u = 0.5 + (n - 0.5) * 1.7 + (hash(v.seed, gx, gy, 1) - 0.5) * 0.2;
  return pick(v.grass, Math.min(0.999, Math.max(0, u))).colour;
}

const nearPath = (c: Ctx, gx: number, gy: number) =>
  SIDES.some(([dx, dy]) => PATH_KINDS.includes(kindAt(c.layout, gx + dx, gy + dy) ?? ""));

/** 1 at the middle of the layout grid, 0.35 at its rim. */
function density(l: Layout, gx: number, gy: number): number {
  const mid = l.origin + (l.size - 1) / 2;
  const dx = Math.abs(gx - mid);
  const dy = Math.abs(gy - mid);
  return 1 - 0.65 * Math.min(1, (Math.max(dx, dy) + Math.min(dx, dy) / 2) / (l.size * 0.72));
}

function decalAt(c: Ctx, gx: number, gy: number, kind: string): GroundDecal | null {
  const { v } = c;
  const h = (sel: number) => hash(v.seed, gx, gy, sel);
  const edge = kind === "grass" && nearPath(c, gx, gy);
  if (h(2) >= (edge ? v.edgeChance : v.chance) * density(c.layout, gx, gy)) return null;
  const defs: Record<string, DecalDef> = v.decals;
  const names = Object.keys(defs)
    .filter((k) => k in c.shapes && (kind === "grass" || defs[k]?.onPath))
    .sort();
  const chosen = pick(
    names.map((k) => ({ k, weight: defs[k]?.weight ?? 0 })),
    h(3),
  ).k;
  return {
    kind: chosen,
    a: 0.3 + 0.4 * h(4),
    b: 0.3 + 0.4 * h(5),
    // + 0 turns -0 into 0, which a JSON round trip would change.
    rot: c.shapes[chosen]?.rotates ? Math.round(h(6) * 60 - 30) + 0 : 0,
  };
}

/** Pebbles along the sides of a grass cell that touch the path: three slots a side, a third kept. */
function pebblesAt(c: Ctx, gx: number, gy: number): GroundCell["pebbles"] {
  const h = (sel: number) => hash(c.v.seed, gx, gy, 10 + sel);
  return SIDES.flatMap(([dx, dy], side) => {
    if (!PATH_KINDS.includes(kindAt(c.layout, gx + dx, gy + dy) ?? "")) return [];
    return [0, 1, 2].flatMap((k) => {
      const n = (side * 5 + k) * 4;
      if (h(n) >= 0.33) return [];
      const t = (k + 0.1 + 0.8 * h(n + 1)) / 3;
      const depth = 0.04 + 0.16 * h(n + 2);
      const e = dx + dy < 0 ? depth : 1 - depth;
      return [[dx ? e : t, dx ? t : e, 0.6 + 0.7 * h(n + 3)] as const];
    });
  });
}

function ringOff(on: OnIsland, x: number, y: number, r: number): boolean {
  for (let dx = -r; dx <= r; dx++)
    for (let dy = -r; dy <= r; dy++)
      if (Math.max(Math.abs(dx), Math.abs(dy)) === r && !on(x + dx, y + dy)) return true;
  return false;
}

function makeCtx(content: Src, villageLevel: number, shapes: DecalShapes): Ctx {
  const { layout, ambiances } = content.mapAt(villageLevel);
  const grid = islandAt(content, villageLevel, standingAt(content, villageLevel));
  const footprints = new Set<string>();
  for (const [id, corner] of Object.entries(layout.plots)) {
    const fp = content.footprints[id as keyof typeof content.footprints];
    for (let dx = 0; dx < (fp?.[0] ?? 0); dx++)
      for (let dy = 0; dy < (fp?.[1] ?? 0); dy++)
        footprints.add(key(corner[0] + dx, corner[1] + dy));
  }
  const { variants: v, ground } = ambiances.biomes.default;
  const on: OnIsland = (x, y) => {
    const gx = x - grid.origin[0];
    const gy = y - grid.origin[1];
    if (gx < 0 || gy < 0 || gx >= grid.size[0] || gy >= grid.size[1]) return false;
    return grid.data[gy * grid.size[0] + gx] === 1;
  };
  return { layout, v, ground, on, footprints, shapes };
}

function makeCell(c: Ctx, gx: number, gy: number): GroundCell {
  const kind = kindAt(c.layout, gx, gy) ?? "";
  const free = !c.footprints.has(key(gx, gy));
  const rimKind = LAND.includes(kind) || kind === "water";
  return {
    cell: [gx, gy],
    kind,
    patch: LAND.includes(kind) ? patchColour(c.v, gx, gy) : null,
    rim: rimKind ? (RIM_RINGS.find((r) => ringOff(c.on, gx, gy, r)) ?? 0) : 0,
    decal: free && (kind === "grass" || kind === "path") ? decalAt(c, gx, gy, kind) : null,
    pebbles: free && kind === "grass" ? pebblesAt(c, gx, gy) : [],
  };
}

function cellsOf(c: Ctx): GroundCell[] {
  const { origin, size } = c.layout;
  const out: GroundCell[] = [];
  for (let gy = origin; gy < origin + size; gy++)
    for (let gx = origin; gx < origin + size; gx++) if (c.on(gx, gy)) out.push(makeCell(c, gx, gy));
  return out;
}

/** A closed quadratic curve about the centre of a cell, its radius wobbling from knot to knot. */
function blob(seed: number, gx: number, gy: number, r: number, sel: number, n: number): string {
  const h = (k: number) => hash(seed, gx, gy, 40 + sel * 24 + k);
  const pts = Array.from({ length: n }, (_, i): Point => {
    const a = ((i + (h(i) - 0.5) * 0.5) * 2 * Math.PI) / n;
    const rr = r * (0.87 + 0.26 * h(n + i));
    return project([gx + 0.5 + rr * Math.cos(a), gy + 0.5 + rr * Math.sin(a)]);
  });
  const at = (i: number) => pts[i % n] as Point;
  const mid = (i: number) =>
    `${r1((at(i)[0] + at(i + 1)[0]) / 2)},${r1((at(i)[1] + at(i + 1)[1]) / 2)}`;
  // The curve is a quadratic B-spline: each control point mirrors the last through the midpoint, which `T` does alone.
  const q = (i: number) => (i === 1 ? `Q${r1(at(i)[0])},${r1(at(i)[1])} ${mid(i)}` : `T${mid(i)}`);
  return `M${mid(0)}${Array.from({ length: n }, (_, i) => q(i + 1)).join("")}Z`;
}

/** Wide when land lies all around (patches overlap), tight beside water or the rim. */
function patchRadius(c: Ctx, gx: number, gy: number): number {
  for (let dx = -1; dx <= 1; dx++)
    for (let dy = -1; dy <= 1; dy++)
      if (!c.on(gx + dx, gy + dy) || !LAND.includes(kindAt(c.layout, gx + dx, gy + dy) ?? ""))
        return 0.82;
  return 1.1;
}

/** A side as a smooth lobe of BULGE_STEPS+1 points pushed away from `centre`, zero at both ends. */
function smoothSide(
  a: Point,
  b: Point,
  centre: Point,
  [u0, u1]: readonly [number, number],
  height: number,
) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const len = Math.hypot(dx, dy);
  const toward = dy * ((a[0] + b[0]) / 2 - centre[0]) - dx * ((a[1] + b[1]) / 2 - centre[1]);
  const sign = toward >= 0 ? 1 : -1;
  const [nx, ny] = [(sign * dy) / len, (-sign * dx) / len];
  return Array.from({ length: BULGE_STEPS + 1 }, (_, k): Point => {
    const t = k / BULGE_STEPS;
    const h = height * Math.sin(Math.PI * (u0 + (u1 - u0) * t)) ** 0.6;
    return [a[0] + dx * t + nx * h, a[1] + dy * t + ny * h];
  });
}

/** The bulge covering index `w` on `line`: pieces of 1 to 3 cells from `origin` (no cell lies below it), clipped to the run [d, f]. */
function lobe(origin: number, line: number, sel: number, w: number, d: number, f: number) {
  const length = (s: number) => 1 + Math.floor(3 * hash(RIM_SEED, line, s, sel));
  let s = origin;
  while (w >= s + length(s)) s += length(s);
  const height = BULGE_MIN + (BULGE_MAX - BULGE_MIN) * hash(RIM_SEED, line, s, sel + 50);
  return { a: Math.max(s, d), e: Math.min(s + length(s), f + 1), height };
}

/** Shoelace sum: positive for the diamonds' turn. */
const area = (p: readonly Point[]) =>
  p.reduce((s, [x, y], i) => {
    const [u, v] = p[(i + 1) % p.length] as Point;
    return s + x * v - u * y;
  }, 0);

// [neighbour dx, dy, from corner, to corner, selector, along x, grows]
const BULGE_SIDES = [
  [0, -1, 0, 1, 5, true, true],
  [-1, 0, 3, 0, 7, false, false],
  [1, 0, 1, 2, 1, false, true],
  [0, 1, 2, 3, 3, true, false],
] as const;

/** The bulges of one rim cell: one subpath per exposed side, each turned like a diamond. */
function bulgesOf(on: OnIsland, origin: number, gx: number, gy: number): Point[][] {
  const box = corners(gx, gy);
  const centre: Point = [
    ((box[0] as Point)[0] + (box[2] as Point)[0]) / 2,
    ((box[0] as Point)[1] + (box[2] as Point)[1]) / 2,
  ];
  return BULGE_SIDES.filter(([dx, dy]) => !on(gx + dx, gy + dy)).map(
    ([dx, dy, from, to, sel, alongX, grows]) => {
      const at = (k: number): [number, number] => (alongX ? [k, gy] : [gx, k]);
      const expose = (k: number) => on(...at(k)) && !on(at(k)[0] + dx, at(k)[1] + dy);
      const w = alongX ? gx : gy;
      let d = w;
      let f = w;
      while (w - d < 64 && expose(d - 1)) d--;
      while (f - w < 64 && expose(f + 1)) f++;
      const l = lobe(origin, alongX ? gy : gx, sel, w, d, f);
      const u = (x: number) => (x - l.a) / (l.e - l.a);
      const pts = smoothSide(
        box[from] as Point,
        box[to] as Point,
        centre,
        grows ? [u(w), u(w + 1)] : [u(w + 1), u(w)],
        l.height,
      );
      // Through both corners: the lobe may start above one, and Z must not close on a chord.
      const ring = [box[from] as Point, ...pts, box[to] as Point];
      return area(ring) < 0 ? ring.reverse() : ring;
    },
  );
}

function decalPath(shapes: DecalShapes, d: GroundDecal, gx: number, gy: number): string {
  const [x, y] = project([gx + d.a, gy + d.b]);
  const cos = Math.cos((d.rot * Math.PI) / 180);
  const sin = Math.sin((d.rot * Math.PI) / 180);
  return (shapes[d.kind]?.polygons ?? [])
    .map((poly) =>
      subpath(poly.map(([px, py]): Point => [x + px * cos - py * sin, y + px * sin + py * cos])),
    )
    .join("");
}

/** An irregular pebble about (x, y): seven corners, each pushed in or out by a hash of its place. */
function pebblePath(seed: number, x: number, y: number, rx: number, ry: number): string {
  return subpath(
    Array.from({ length: 7 }, (_, i): Point => {
      const a = (i / 7) * 2 * Math.PI;
      const k = 0.75 + 0.5 * hash(seed, Math.round(x), Math.round(y), 90 + i);
      return [x + rx * k * Math.cos(a), y + ry * k * Math.sin(a)];
    }),
  );
}

function artOf(c: Ctx, cell: GroundCell): Art {
  const [gx, gy] = cell.cell;
  const [px, py] = project(cell.cell);
  const rimmed = SIDES.some(([dx, dy]) => !c.on(gx + dx, gy + dy));
  const grow = rimmed ? RIM_REACH + ISLAND_SHADOW_DY : GROW;
  const { rx, ry } = c.v.pebbleRing;
  return {
    cell,
    own: { x: px - 24, y: py, w: 48, h: 24 },
    box: { x: px - 24 - grow, y: py - grow, w: 48 + 2 * grow, h: 24 + 2 * grow },
    rimmed,
    outline: [corners(gx, gy), ...(rimmed ? bulgesOf(c.on, c.layout.origin, gx, gy) : [])],
    // A patch of the base lawn's own colour paints nothing: left out to keep the module small.
    patchD:
      cell.patch && cell.patch !== c.ground.grass
        ? blob(c.v.seed, gx, gy, patchRadius(c, gx, gy), 1, PATCH_KNOTS)
        : "",
    duskD: cell.rim ? blob(c.v.seed, gx, gy, cell.rim === 1 ? 0.82 : 1, 2, DUSK_KNOTS) : "",
    pebbleD: cell.pebbles
      .map(([u, v, k]) => pebblePath(3, ...project([gx + u, gy + v]), rx * k, ry * k))
      .join(""),
    decalD: cell.decal ? decalPath(c.shapes, cell.decal, gx, gy) : "",
  };
}

const touches = (r: Rect, b: Rect) =>
  b.x <= r.x + r.w && b.x + b.w >= r.x && b.y <= r.y + r.h && b.y + b.h >= r.y;

function paint(
  d: string,
  fill: string,
  extra: Partial<Pick<GroundPaint, "opacity" | "clip" | "stroke">> = {},
): GroundPaint[] {
  return d ? [{ d, fill, opacity: 1, clip: false, stroke: null, ...extra }] : [];
}

function tilePaints(c: Ctx, arts: readonly Art[]): GroundPaint[] {
  const { v, ground } = c;
  const dark = v.darkening;
  const stroke = (width: number) => ({ colour: ground.ink, width });
  const join = (f: (a: Art) => string, keep: (a: Art) => boolean = () => true) =>
    arts.filter(keep).map(f).join("");
  const defs: Record<string, DecalDef> = v.decals;
  return [
    ...paint(
      join((a) => a.outline.map((p) => subpath(p)).join("")),
      ground.grass,
    ),
    ...v.grass.flatMap((g) =>
      paint(
        join(
          (a) => a.patchD,
          (a) => a.cell.patch === g.colour,
        ),
        g.colour,
        { clip: true },
      ),
    ),
    ...[3, 2, 1].flatMap((r) =>
      paint(
        join(
          (a) => a.duskD,
          (a) => a.cell.rim === r,
        ),
        dark.colour,
        {
          opacity: dark.opacities[r - 1] ?? 0,
          clip: true,
        },
      ),
    ),
    ...paint(
      join((a) =>
        a.outline
          .slice(1)
          .map((p) => subpath(p))
          .join(""),
      ),
      dark.colour,
      {
        opacity: dark.opacities[0] ?? 0,
      },
    ),
    ...paint(
      join((a) => a.pebbleD),
      v.pathEdge,
      { stroke: stroke(v.pebbleRing.stroke) },
    ),
    ...Object.keys(defs)
      .filter((k) => k in c.shapes)
      .sort()
      .flatMap((k) =>
        paint(
          join(
            (a) => a.decalD,
            (a) => a.cell.decal?.kind === k,
          ),
          defs[k]?.colour ?? "",
          {
            stroke: stroke(defs[k]?.stroke ?? 0),
          },
        ),
      ),
  ];
}

/** The smallest rect holding every rect, grown to whole dp. */
export function hull(rects: readonly Rect[]): Rect {
  const x = Math.floor(Math.min(...rects.map((r) => r.x)));
  const y = Math.floor(Math.min(...rects.map((r) => r.y)));
  return {
    x: finite(x, "ground.hull"),
    y: finite(y, "ground.hull"),
    w: finite(Math.ceil(Math.max(...rects.map((r) => r.x + r.w))) - x, "ground.hull"),
    h: finite(Math.ceil(Math.max(...rects.map((r) => r.y + r.h))) - y, "ground.hull"),
  };
}
const within = (r: Rect, [x, y]: Point) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
export const meet = (a: Rect, b: Rect): Rect => {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  return {
    x: finite(x, "ground.meet"),
    y: finite(y, "ground.meet"),
    w: finite(Math.min(a.x + a.w, b.x + b.w) - x, "ground.meet"),
    h: finite(Math.min(a.y + a.h, b.y + b.h) - y, "ground.meet"),
  };
};

function buildTile(
  c: Ctx,
  rect: Rect,
  id: string,
  drawn: readonly Art[],
  streamed: boolean,
): GroundTile {
  // Inner cells' shifted diamonds sit under the lawn: only the rim casts.
  const outline = drawn.filter((a) => a.rimmed).flatMap((a) => a.outline);
  return {
    id,
    rect,
    island: drawn.map((a) => subpath(a.outline[0] as Point[])).join(""),
    streamed,
    // Only the island's plinth shadow: no floor rectangle, so the painted terrain under the raster shows round the island and no frame-wide seam cuts it (style bible §13 row 7).
    world: drawn.length
      ? paint(outline.map((p) => subpath(p, ISLAND_SHADOW_DY)).join(""), c.ground.plinthShadow)
      : [],
    paints: tilePaints(c, drawn),
  };
}

export function standingAt(content: Pick<Content, "mapAt">, villageLevel: number): BuildingId[] {
  const steps: Record<string, number> = content.mapAt(villageLevel).layout.steps;
  return (Object.keys(steps) as BuildingId[])
    .filter((id) => (steps[id] ?? 99) <= villageLevel)
    .sort();
}

export function groundArea(content: Pick<Content, "mapAt">, villageLevel: number): Rect {
  const l = content.mapAt(villageLevel).layout;
  const pts: Point[] = [];
  for (let y = l.origin; y < l.origin + l.size; y++)
    for (let x = l.origin; x < l.origin + l.size; x++)
      if (levelAt(l, x, y) !== null) pts.push(...corners(x, y));
  const g = RIM_REACH + ISLAND_SHADOW_DY;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const x = Math.floor(Math.min(...xs) - g);
  const y = Math.floor(Math.min(...ys) - g);
  return {
    x,
    y,
    w: Math.ceil(Math.max(...xs) + g) - x,
    h: Math.ceil(Math.max(...ys) + g) - y,
  };
}

export function groundCells(content: Src, villageLevel: number, shapes: DecalShapes): GroundCell[] {
  return cellsOf(makeCtx(content, villageLevel, shapes));
}

export function buildGround(
  content: Src & Pick<Content, "waterConfig">,
  villageLevel: number,
  shapes: DecalShapes,
): GroundLevel {
  const c = makeCtx(content, villageLevel, shapes);
  const arts = cellsOf(c).map((cell) => artOf(c, cell));
  const area = groundArea(content, villageLevel);
  const { stream, points } = buildStream(content.waterConfig());
  const out: GroundTile[] = [];
  tiles(GROUND_RATIO, area).forEach((slot, i) => {
    const holds = arts.some((a) => touches(slot, a.own));
    // The bank's vertices in or beside the slot: an edge leaving it still reaches its border.
    const inside = points.map((p) => within(slot, p));
    const bank = points.filter(
      (_, j) =>
        inside[j] ||
        inside[(j + inside.length - 1) % inside.length] ||
        inside[(j + 1) % inside.length],
    );
    if (!holds && !bank.length) return;
    const drawn = holds ? arts.filter((a) => touches(slot, a.box)) : [];
    const spots = bank.map((p): Rect => ({ x: p[0], y: p[1], w: 0, h: 0 }));
    const rect = meet(slot, hull([...drawn.map((a) => a.box), ...spots]) as Rect);
    out.push(buildTile(c, rect, `ground:${i}`, drawn, bank.length > 0));
  });
  return { villageLevel, area, stream, tiles: out };
}

export function groundEntities(ground: GroundLevel): Entity[] {
  return ground.tiles.flatMap((t) =>
    (["ground", "world"] as const)
      .filter((kind) => kind === "ground" || t.world.length > 0)
      .map(
        (kind): Entity => ({
          id: kind === "ground" ? t.id : t.id.replace("ground:", "world:"),
          kind,
          layer: kind,
          pose: t.rect,
          configId: t.id,
          slot: [],
          rankRule: "static",
          blocks: "none",
          footprint: { corner: [0, 0], size: [0, 0] },
          traits: {},
        }),
      ),
  );
}

/** The configId of a ground entity that names a baked tile (G7-05). */
export const GROUND_RASTER = "ground.raster";

/** The margin, in dp, a baked tile carries on every side beyond its pose. */
export const GROUND_BLEED = 0.5;

/** A baked tile's drawn box: its pose grown by GROUND_BLEED on every side, no rescale, so neighbours overlap and no antialiased border shows a seam. Both renderers draw by it. */
export const bled = (r: Rect): Rect => ({
  x: r.x - GROUND_BLEED,
  y: r.y - GROUND_BLEED,
  w: r.w + 2 * GROUND_BLEED,
  h: r.h + 2 * GROUND_BLEED,
});
