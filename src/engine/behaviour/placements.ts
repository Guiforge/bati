// Inhabitants placed in composeScene: count by village level, trade of the nearest building, ground places, rest poses, pairs, stories, the party.
import { behind, type Footprint } from "../core/footprint";
import { type Cell, cellKey, type Grid, makeGrid } from "../core/grid";
import { ART_CELL_PX, CELL_DP, project, type Rect } from "../core/projection";
import { rngFromKey } from "../core/rng";
import { blocksAt, type OccupancyGrid } from "../nav/occupancy";
import type { StageMask } from "../pick/pick";
import { hearthBack } from "../roads/costs";
import { FIGURE_SCALE, footShadow } from "../scene/art";
import { islandOn } from "../scene/fields";
import { standingAt } from "../scene/ground";
import { entityId } from "../scene/ids";
import { KINDS } from "../scene/kinds";
import { hostOf, oneResidentPerBuilding, restingHosts } from "../scene/parked";
import type { BuildingId, Content, Entity, SceneInput } from "../scene/types";
import { type ByBand, inBand, unequal, type Weights, weightOf } from "./band";
import { mirroredFor, sideOfInterest, twinsAt } from "./facing";
import { isGuardian } from "./life";
import { placeCells, tradesShown, VEIL_COIN } from "./trade";

/** The square: the first shared place of trade.json, the one content names first. */
export const squarePlace = (content: Content): string =>
  content.tradeConfig().sharedPlaces[0] as string;

/** The stage masks of a building, keyed by stage key, injected into composeScene like `shadows`. */
export type MasksOf = (buildingId: string) => Readonly<Record<string, StageMask>>;

type Config = {
  readonly byBand?: ByBand<{ groups?: Weights; poses?: Weights }>;
  readonly countByLevel: readonly number[];
  readonly groups: readonly string[];
  readonly tradeOfBuilding: Readonly<Record<string, string>>;
  readonly cover: {
    readonly max: number;
    readonly box: { readonly w: number; readonly h: number };
    readonly samples: readonly [number, number];
  };
  readonly poses: readonly {
    readonly id: string;
    readonly at: readonly string[];
    readonly from: number;
    readonly needs: string | null;
    /** facing.ts mirroredFor: false keeps the painting as drawn; `faces`, the side it looks at (right unless said). */
    readonly mirror?: boolean;
    readonly faces?: "left" | "right";
  }[];
  readonly stories: readonly {
    readonly when: string | null;
    readonly at: string;
    readonly pose: string;
    readonly figures: number;
    readonly seats: readonly Cell[];
    /** An easter egg: it plays one drawn day of every this many, first on that day (eggOf); absent, any day the shuffle picks it. */
    readonly oneDayIn?: number;
  }[];
  /** The most of the day's count stories take (floor of count x share); absent, no cap. */
  readonly storyShare?: number;
  /** The most story scenes a day shows (the day's shuffle picks which); absent, no cap. */
  readonly storyMax?: number;
};
type Places = Readonly<
  Record<
    string,
    { readonly cells: Cell[]; readonly from: number; readonly until?: number } | undefined
  >
>;
type Fig = { cell: Cell; pose: string; tags: string[]; footprint: Footprint };

const idOf = (ref: string) => ref.slice(ref.indexOf(":") + 1);
const cell1 = (cell: Cell): Footprint => ({ corner: cell, size: [1, 1] });
const cellsOf = ({ corner, size }: Footprint): Cell[] =>
  Array.from({ length: size[0] * size[1] }, (_, i) => [
    corner[0] + (i % size[0]),
    corner[1] + Math.floor(i / size[0]),
  ]);
const apart = (a: Cell, b: Cell) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
const pairFootprint = (a: Cell, b: Cell): Footprint => ({
  corner: [Math.min(a[0], b[0]), Math.min(a[1], b[1])],
  size: [Math.abs(a[0] - b[0]) + 1, Math.abs(a[1] - b[1]) + 1],
});
/** Lot I: how far (cells, the larger axis) a resting figure keeps from another resting figure in the same painting
 * (`TWIN_REACH`) and from a place where a trader in it works (`TRADER_REACH`): at one cell, the well's porter and a
 * farmer idle three cells off read as one woman painted twice. The trader's reach stays short: at 6 every trade's
 * places cover the centre and the rule gives way everywhere. */
const TWIN_REACH = 6;
const TRADER_REACH = 3;
const REACH: Cell[] = Array.from(
  { length: (2 * TRADER_REACH + 1) ** 2 },
  (_, i): Cell => [
    (i % (2 * TRADER_REACH + 1)) - TRADER_REACH,
    Math.floor(i / (2 * TRADER_REACH + 1)) - TRADER_REACH,
  ],
);
const NEIGHBOURS: Cell[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** The mask column of each sample column and the offset of the mask row of each sample row (-1 outside), read like pick's opaqueAt. */
function lookups(m: StageMask, pose: Rect, xs: readonly number[], ys: readonly number[]) {
  const k = (m.w * m.pas) / pose.w;
  const cols = xs.map((x) => {
    const col = Math.floor(((x - pose.x) * k) / m.pas);
    return col >= 0 && col < m.w ? col : -1;
  });
  const rowAt = ys.map((y) => {
    const r = Math.floor(((y - pose.y) * k) / m.pas);
    return r >= 0 && r < m.h ? r * m.w : -1;
  });
  return {
    opaque: (i: number, j: number) =>
      cols[i] !== -1 && rowAt[j] !== -1 && m.bits[(rowAt[j] as number) + (cols[i] as number)] === 1,
  };
}

/** Whether a figure on `cell`, drawn where its footprint puts it in the depth order, is hidden no more than the rule allows by what is drawn after it. */
function coverRule(cfg: Config, objects: readonly Entity[], masks: MasksOf) {
  const base = objects.filter((e) => e.onTop === undefined);
  // A building's masks are asked for the first time a figure box meets its pose box; one without a mask for its drawn stage hides nothing.
  const read = new Map<number, StageMask | undefined>();
  const maskAt = (i: number): StageMask | undefined => {
    if (!read.has(i)) {
      const e = base[i] as Entity;
      read.set(i, masks(e.configId)[e.slot.find((s) => s.part === "body")?.visual ?? ""]);
    }
    return read.get(i);
  };
  const boxW = CELL_DP * cfg.cover.box.w;
  const boxH = CELL_DP * cfg.cover.box.h;
  const [nx, ny] = cfg.cover.samples;
  const frontsOf = (lo: number, x0: number, y0: number, fy: number) => {
    // the content's sample grid, each point centred in its share of the box
    const xs = Array.from({ length: nx }, (_, i) => x0 + ((i + 0.5) * boxW) / nx);
    const ys = Array.from({ length: ny }, (_, j) => y0 + ((j + 0.5) * boxH) / ny);
    const out: ReturnType<typeof lookups>[] = [];
    for (let i = lo; i < base.length; i++) {
      const { pose, kind } = base[i] as Entity;
      const meets =
        kind === "building" &&
        pose.x < x0 + boxW &&
        pose.x + pose.w > x0 &&
        pose.y < fy &&
        pose.y + pose.h > y0;
      const m = meets ? maskAt(i) : undefined;
      if (m) out.push(lookups(m, pose, xs, ys));
    }
    return out;
  };
  return (cell: Cell, footprint: Footprint): boolean => {
    // Inserted after the last static behind its footprint.
    const lo = base.reduce((k, o, i) => (behind(o.footprint, footprint) ? i + 1 : k), 0);
    const [fx, fy] = project([cell[0] + 0.5, cell[1] + 0.5]);
    const fronts = frontsOf(lo, fx - boxW / 2, fy - boxH, fy);
    let hit = 0;
    for (let i = 0; fronts.length > 0 && i < nx; i++)
      for (let j = 0; j < ny; j++) if (fronts.some((f) => f.opaque(i, j))) hit++;
    return hit / (nx * ny) <= cfg.cover.max;
  };
}

/** Two reads of the buildings drawn behind a cell: `on` is whether its feet point lies on an opaque pixel (the figure would stand on the painting), `leans` whether the point at mid-body height does (there is masonry to lean on), both just above the feet and at mid-body, so the wall rises from the figure's own ground. One drawn in front is the cover rule's. */
function paintingRule(cfg: Config, objects: readonly Entity[], masks: MasksOf) {
  const buildings = objects.filter((e) => e.kind === "building");
  const probe = (cell: Cell, up: number): boolean => {
    const [fx, fy0] = project([cell[0] + 0.5, cell[1] + 0.5]);
    const fy = fy0 - up;
    return buildings.some(({ pose, configId, slot, footprint }) => {
      if (!behind(footprint, cell1(cell))) return false;
      if (fx < pose.x || fx >= pose.x + pose.w || fy < pose.y || fy >= pose.y + pose.h)
        return false;
      const m = masks(configId)[slot.find((s) => s.part === "body")?.visual ?? ""];
      return m ? lookups(m, pose, [fx], [fy]).opaque(0, 0) : false;
    });
  };
  // free() asks again for the same cells while it shuffles: once each
  const once = (up: number) => {
    const known = new Map<string, boolean>();
    return (cell: Cell): boolean => {
      const key = cellKey(cell);
      const hit = known.get(key) ?? probe(cell, up);
      known.set(key, hit);
      return hit;
    };
  };
  // Drawn in front: the feet point on an opaque pixel, or on the top edge of one (opaque just below, clear just above).
  const base = objects.filter((e) => e.onTop === undefined);
  const quarter = (CELL_DP * cfg.cover.box.w) / 4;
  const resting = (cell: Cell): boolean => {
    const lo = base.reduce((k, o, i) => (behind(o.footprint, cell1(cell)) ? i + 1 : k), 0);
    const [fx, fy] = project([cell[0] + 0.5, cell[1] + 0.5]);
    return base.slice(lo).some(({ pose, configId, slot, kind }) => {
      if (kind !== "building" || fx < pose.x || fx >= pose.x + pose.w) return false;
      if (fy < pose.y || fy >= pose.y + pose.h) return false;
      const m = masks(configId)[slot.find((s) => s.part === "body")?.visual ?? ""];
      if (!m) return false;
      const at = (x: number, y: number) => lookups(m, pose, [x], [y]).opaque(0, 0);
      return (
        at(fx, fy) || [fx - quarter, fx, fx + quarter].some((x) => at(x, fy + 2) && !at(x, fy - 2))
      );
    });
  };
  const front = new Map<string, boolean>();
  const inFront = (cell: Cell): boolean => {
    const key = cellKey(cell);
    const hit = front.get(key) ?? resting(cell);
    front.set(key, hit);
    return hit;
  };
  const low = once(CELL_DP * cfg.cover.box.h * 0.15);
  const mid = once((CELL_DP * cfg.cover.box.h) / 2);
  return { on: once(0), inFront, leans: (cell: Cell) => low(cell) && mid(cell) };
}

type Day = {
  n: number;
  day: number;
  cfg: Config;
  content: Content;
  occupancy: OccupancyGrid;
  standing: string[];
  figs: Fig[];
  count: number;
  rng: () => number;
  /** The band's weights of groups and poses, absent when the config has none for it. */
  weights: { groups?: Weights; poses?: Weights } | undefined;
  fits: (c: Cell, footprint: Footprint) => boolean;
  /** Whether masonry drawn behind a cell reaches the height of a figure's body: a pose that needs a wall has one to lean on. */
  leans: (c: Cell) => boolean;
  /** A cell a figure may stand on: on the island, nothing blocks it, nobody there, covered no more than the rule allows. */
  free: (c: Cell, footprint?: Footprint) => boolean;
  cells: (ref: string) => Cell[];
  shuffle: <T>(list: readonly T[]) => T[];
  paired: boolean;
  /** The building a figure on this cell rests by (parked.ts), none in the open. */
  host: (c: Cell) => ReturnType<typeof hostOf>;
};

const room = (d: Day) => d.count - d.figs.length;
const add = (d: Day, cell: Cell, pose = "", tags: string[] = [], footprint = cell1(cell)) =>
  d.figs.push({ cell, pose, tags, footprint });

/** A free cell of `list` and a free cell beside it (anywhere), both passing the cover rule on the pair's footprint. */
function pairIn(d: Day, list: readonly Cell[]): [Cell, Cell] | null {
  for (const a of list)
    for (const [dx = 0, dy = 0] of NEIGHBOURS) {
      const b: Cell = [a[0] + dx, a[1] + dy];
      const fp = pairFootprint(a, b);
      if (d.free(a, fp) && d.free(b, fp)) return [a, b];
    }
  return null;
}

/** The cells a story plays on: its seats, the newest building's places, or its own place. */
function homeOf(d: Day, s: Config["stories"][number]): readonly Cell[] {
  if (s.seats.length > 0) return s.seats;
  if (s.at !== "newestBuilding") return d.cells(s.at);
  const steps = d.content.mapAt(d.n).layout.steps as Record<string, number>;
  const newest = Math.max(...d.standing.map((id) => steps[id] ?? 0));
  return d.standing.filter((id) => steps[id] === newest).flatMap(d.cells);
}

/** Which run of days an easter egg plays in today (0, 1, 2...), null on the other days of the run and for a plain story. */
function eggOf({ day }: Day, { oneDayIn, pose }: Config["stories"][number]): number | null {
  if (!oneDayIn) return null;
  const run = Math.floor(day / oneDayIn);
  return day % oneDayIn === Math.floor(rngFromKey(`egg:${pose}:${run}`)() * oneDayIn) ? run : null;
}

function playStory(d: Day, s: Config["stories"][number]) {
  // a pose that leans on a wall plays only where there is masonry to lean on (sentry_asleep at 18,10 slept on air at 10 to 12)
  const wall = d.cfg.poses.find((p) => p.id === s.pose)?.needs === "wall";
  const open = homeOf(d, s).filter((c) => d.free(c) && (!wall || d.leans(c)));
  // an egg takes the next seat each time, so it never shows twice running at one place
  const egg = eggOf(d, s);
  const spot = egg === null ? d.shuffle(open) : open.slice(egg % (open.length || 1));
  const two = s.figures > 1 ? pairIn(d, spot) : null;
  if (two) {
    d.paired = true;
    for (const c of two) add(d, c, s.pose, [], pairFootprint(...two));
  } else if (s.figures === 1 && spot[0]) add(d, spot[0], s.pose);
}

function playStories(d: Day) {
  const open = d.cfg.poses.filter((p) => p.from <= d.n).map((p) => p.id);
  // the day's shuffle decides which stories fit under the cap, so the gags change from one day to the next
  const cap = Math.floor(d.count * (d.cfg.storyShare ?? 1));
  let scenes = 0;
  const dealt = d.shuffle(d.cfg.stories);
  const eggs = dealt.filter((s) => eggOf(d, s) !== null);
  for (const s of [...eggs, ...dealt.filter((x) => !x.oneDayIn)]) {
    if (scenes >= (d.cfg.storyMax ?? Number.POSITIVE_INFINITY)) break;
    const built = !s.when || d.standing.includes(idOf(s.when));
    const fits = s.figures <= room(d) && d.figs.length + s.figures <= cap;
    if (!built || !open.includes(s.pose) || !fits || (s.figures > 1 && d.paired)) continue;
    const before = d.figs.length;
    playStory(d, s);
    if (d.figs.length > before) scenes++;
  }
}

/** With group weights, the order is a seeded draw without replacement, each group first in proportion to its weight (key u^(1/w), largest first). */
function groupOrder(d: Day): readonly string[] {
  const groups = d.weights?.groups;
  // equal weights keep today's order and draw nothing, so the shuffles after them see the same rng;
  // the step is sharp on purpose: {a: 2, b: 2} is the configured order, {a: 2, b: 2.0001} a weighted draw
  if (!groups || !unequal(d.cfg.groups, groups)) return d.cfg.groups;
  return d.cfg.groups
    .map((g) => ({ g, k: d.rng() ** (1 / weightOf(groups, g)) }))
    .sort((a, b) => b.k - a.k)
    .map((x) => x.g);
}

/** The pose of a weighted draw `u` in [0, 1) over a weighted pool: idle weighs 1, as the uniform pick's extra slot does. */
function weightedPose(pool: readonly { id: string }[], w: Weights, u: number): string {
  let r = u * (pool.reduce((n, x) => n + weightOf(w, x.id), 0) + 1);
  for (const x of pool) {
    r -= weightOf(w, x.id);
    if (r < 0) return x.id;
  }
  return "idle";
}

/** Fill the count: the groups in order (each place's free cells, or one cell per building per round), then any free cell. */
function dealGroups(d: Day, island: readonly Cell[]) {
  const deal = (list: readonly Cell[], tags: string[]) => {
    for (const c of list) if (room(d) > 0 && d.free(c)) add(d, c, "", tags);
  };
  for (const ref of groupOrder(d)) {
    if (ref !== "anyBuilding") {
      deal(d.shuffle(d.cells(ref)), [ref]);
      continue;
    }
    const lists = d.shuffle(d.standing).map((id) => ({ id, left: d.shuffle(d.cells(id)) }));
    for (let moved = true; moved && room(d) > 0; ) {
      moved = false;
      for (const l of lists) {
        const at = l.left.findIndex((c) => d.free(c));
        const c = l.left[at];
        if (!c || room(d) <= 0) continue;
        add(d, c, "", ["anyBuilding", `building:${l.id}`]);
        l.left.splice(0, at + 1);
        moved = true;
      }
    }
  }
  deal(d.shuffle(island), []);
}

/** The figures dealt by a building where one already rests: they are moved, idle (relocate below), so the pose such a
 * figure draws stays free (a heavy pose went to one and nobody was seen wearing it). */
function movedOn(d: Day): ReadonlySet<Fig> {
  const hosts = new Set<ReturnType<typeof hostOf>>();
  const seen = (host: ReturnType<typeof hostOf>) => hosts.size === hosts.add(host).size;
  return new Set(d.figs.filter((f) => seen(d.host(f.cell))));
}

/** Whether a figure may rest alone in a pose where it stands. */
function suits(d: Day, f: Fig, p: Config["poses"][number]): boolean {
  if (p.needs === "neighbour" || !p.at.some((t) => f.tags.includes(t))) return false;
  const walled = (c: Cell) =>
    NEIGHBOURS.some(([dx = 0, dy = 0]) => blocksAt(d.occupancy, [c[0] + dx, c[1] + dy]) !== "none");
  return p.needs !== "wall" || (walled(f.cell) && d.leans(f.cell));
}

/** At most one talking pair a day (story or neighbours), then a rest pose for everyone left. */
function givePoses(d: Day) {
  const open = d.cfg.poses.filter((p) => p.from <= d.n);
  const talking = open.find((p) => p.needs === "neighbour");
  const loose = d.figs.filter((f) => f.pose === "");
  const near = (f: Fig) => f.tags.some((t) => talking?.at.includes(t));
  for (const a of loose) {
    const b = loose.find((o) => a.pose === "" && o.pose === "" && apart(o.cell, a.cell) === 1);
    if (!talking || !b || d.paired || !near(a) || !near(b) || d.rng() < 0.5) continue;
    // the pair sorts by its own two-cell footprint: both cells must pass the cover rule there
    const fp = pairFootprint(a.cell, b.cell);
    if (!(d.fits(a.cell, fp) && d.fits(b.cell, fp))) continue;
    d.paired = true;
    for (const f of [a, b]) Object.assign(f, { pose: talking.id, footprint: fp });
  }
  // A rest pose is one painting for every trade: worn twice in a day it draws twins, so each is worn once.
  const moves = movedOn(d);
  const worn = (pose: string) => d.figs.some((f) => f.pose === pose && !moves.has(f));
  for (const f of d.figs.filter((x) => x.pose === "")) {
    const pool = open.filter((p) => !worn(p.id) && suits(d, f, p));
    const w = d.weights?.poses;
    // idle always weighs 1, so pose weights read against it: only weights of 1 (or none) are today's uniform pick
    if (!w || pool.every((p) => weightOf(w, p.id) === 1)) {
      f.pose = pool[Math.floor(d.rng() * (pool.length + 1))]?.id ?? "idle";
    } else f.pose = weightedPose(pool, w, d.rng());
  }
}

/** The party: the square's free cells nearest its centre first, then the free cells nearest to it. */
function gather(d: Day, island: readonly Cell[]) {
  const square = d.cells(squarePlace(d.content));
  const keys = new Set(square.map(cellKey));
  const mean = (a: 0 | 1) => square.reduce((s, c) => s + c[a] + 0.5, 0) / square.length;
  const mid = [mean(0), mean(1)];
  const rank = (c: Cell) =>
    (keys.has(cellKey(c)) ? 0 : 1e6) +
    Math.hypot(c[0] + 0.5 - (mid[0] ?? 0), c[1] + 0.5 - (mid[1] ?? 0));
  for (const c of [...island].sort((a, b) => rank(a) - rank(b)))
    if (room(d) > 0 && d.free(c)) add(d, c);
}

/** How many of the nearest trade buildings a figure's trade is drawn from (G8L-19c: a crowd of one trade read as clones). */
const NEAR_TRADES = 3;

/** The trades of the nearest built trade buildings whose actor has a sheet, nearest first, for a cell; [] when none does. */
function rolesNear(d: Day, drawn: (role: string) => boolean) {
  const { plots } = d.content.mapAt(d.n).layout;
  const footprints = d.content.footprints as Record<string, readonly number[] | undefined>;
  const traded = d.standing.filter((id) => drawn(d.cfg.tradeOfBuilding[`building:${id}`] ?? ""));
  return (c: Cell): string[] => {
    const dist = (id: string) => {
      const corner = plots[id as keyof typeof plots] as Cell;
      const [w = 1, h = 1] = footprints[id] ?? [];
      return Math.hypot(
        Math.max(corner[0] - (c[0] + 0.5), 0, c[0] + 0.5 - (corner[0] + w)),
        Math.max(corner[1] - (c[1] + 0.5), 0, c[1] + 0.5 - (corner[1] + h)),
      );
    };
    const roles = [...traded]
      .sort((a, b) => dist(a) - dist(b) || (a < b ? -1 : 1))
      .map((id) => d.cfg.tradeOfBuilding[`building:${id}`] ?? "");
    return [...new Set(roles)];
  };
}

/** Each figure's trade: the nearest building's, unless a figure already dealt a cell or less away wears it, or `twin`
 * says a trader in the same painting works within TRADER_REACH, then the next nearest's (G8L-19c, R3-GPC-05: no two
 * identical figures side by side, the fire's crowd mixed). */
function rolesOf(
  d: Day,
  figs: readonly { cell: Cell }[],
  drawn: (role: string) => boolean,
  twin: (role: string, i: number) => boolean,
): string[] {
  const near = rolesNear(d, drawn);
  const out: string[] = [];
  figs.forEach((f, i) => {
    const all = near(f.cell);
    const options = all.slice(0, NEAR_TRADES);
    const dealt = (reach: number) =>
      new Set(
        figs
          .slice(0, i)
          .flatMap((g, j) =>
            Math.max(Math.abs(g.cell[0] - f.cell[0]), Math.abs(g.cell[1] - f.cell[1])) <= reach
              ? [out[j]]
              : [],
          ),
      );
    const [beside, around] = [dealt(1), dealt(TWIN_REACH)];
    out.push(
      // past the nearest few when they all would clone a figure in sight (lot I), before any clone
      all.find((r) => !around.has(r) && !twin(r, i)) ??
        all.find((r) => !beside.has(r) && !twin(r, i)) ??
        options.find((r) => !beside.has(r)) ??
        options[0] ??
        "",
    );
  });
  return out;
}

/** R3-GPC-05: whether figure `i` resting idle in trade `r` would stand TRADER_REACH or less from a place a shown trader
 * works whose idle painting is the same (`keyOf`): the two read as twins. Pose paintings are no trader's. */
function traderTwin(d: Day, keyOf: (role: string) => string | undefined) {
  const near = new Map<string, Set<string>>();
  const actors = d.content.actorsConfig() as Record<string, { places: readonly string[] }>;
  const standing = d.standing as BuildingId[];
  const around = (p: string) =>
    placeCells(d.content, d.n, standing, p).flatMap(([x, y]) =>
      REACH.map(([dx, dy]) => cellKey([x + dx, y + dy])),
    );
  for (const a of tradesShown(d.content, standing)) {
    const key = keyOf(a) ?? "";
    near.set(
      key,
      new Set([...(near.get(key) ?? []), ...(actors[a]?.places ?? []).flatMap(around)]),
    );
  }
  return (r: string, i: number): boolean => {
    const f = d.figs[i];
    const key = keyOf(r);
    return !!f && !!key && (f.pose || "idle") === "idle" && !!near.get(key)?.has(cellKey(f.cell));
  };
}

/** Each figure mirrored or not (facing.ts): it looks at its point of interest; one that looks at nothing turns the
 * other way from an earlier figure in the same painting (`keyOf`) standing within twinsAt, so the two are no twins. */
function mirrorsOf(d: Day, keyOf: (i: number) => string | undefined): boolean[] {
  const standing = d.standing as BuildingId[];
  const others = d.figs.map((f) => f.cell);
  const out: boolean[] = [];
  d.figs.forEach((f, i) => {
    const sheet: { mirror?: boolean; faces?: "left" | "right" } =
      d.cfg.poses.find((p) => p.id === f.pose) ?? {};
    const side = sideOfInterest(d.content, d.n, standing, f.cell, others);
    const twin = d.figs
      .slice(0, i)
      .some((g, j) => keyOf(j) === keyOf(i) && !out[j] && twinsAt(g.cell, f.cell));
    out.push(mirroredFor(side, sheet) || (side === 0 && twin && sheet.mirror !== false));
  });
  return out;
}

/** How far above its footprint's back edge a building must cover a figure's feet to veil it, map dp: one cell row, a roof, not a low wall. */
export const VEIL_RISE_DP = CELL_DP / 2;

/** The map y of a footprint's back edges (the upper sides of its diamond) at map x, flat past its side corners. */
function backEdgeY(f: Footprint, x: number): number {
  const [top, right, left] = [
    project(f.corner),
    project([f.corner[0] + f.size[0], f.corner[1]]),
    project([f.corner[0], f.corner[1] + f.size[1]]),
  ];
  const side = x <= top[0] ? left : right;
  return Math.abs(x - top[0]) >= Math.abs(side[0] - top[0])
    ? side[1]
    : top[1] + Math.abs(x - top[0]) / 2;
}

/** A quarter of a figure's 0.5-cell cover box (inhabitants.json `cover.box.w`), map dp: the span its feet take either side. */
const FEET_SPAN_DP = CELL_DP / 8;

/**
 * The veil (A2): 1 on a cell whose feet point a building it lies behind paints over, VEIL_RISE_DP or more above that
 * building's back edge. A figure there is drawn under the building, yet its body shows above the roofline and reads as
 * walking on the roof, so the plan hides it. Lower (a fence, a well's rim) the figure reads as standing behind it.
 * 2 on a cell whose feet a building it lies behind paints over lower than that: on the feet point, or a painting's top
 * edge within 2 dp of the feet a feet span either side. A walker reads as standing behind it, but a small animal that
 * keeps the cell all wave would stand on that edge or hidden, so it never takes such a cell (G8L-29: the hall's cat on
 * the well and the campfire).
 * 3 on a cell whose feet show but whose standing body a building it lies behind paints over for HIDDEN_SHARE or more
 * (a banner, a pillar, a tree): a walker passes behind it, but a trader never waits there (people pass: hidden behind
 * the campfire's banners).
 */
export function veilOf(
  objects: readonly Entity[],
  over: Pick<Grid, "origin" | "size">,
  masks: MasksOf,
): Grid<Uint8Array> {
  const grid = makeGrid(Uint8Array, over.origin, over.size);
  const fronts = objects.flatMap((e) => {
    const m =
      e.kind === "building"
        ? masks(e.configId)[e.slot.find((s) => s.part === "body")?.visual ?? ""]
        : undefined;
    return m ? [{ e, m, k: (m.w * m.pas) / e.pose.w }] : [];
  });
  type Front = (typeof fronts)[number];
  const paints = ({ e, m, k }: Front, px: number, py: number) => {
    const c = Math.floor(((px - e.pose.x) * k) / m.pas);
    const r = Math.floor(((py - e.pose.y) * k) / m.pas);
    return c >= 0 && r >= 0 && c < m.w && r < m.h && m.bits[r * m.w + c] === 1;
  };
  for (let y = 0; y < grid.size[1]; y++)
    for (let x = 0; x < grid.size[0]; x++) {
      const cell: Cell = [grid.origin[0] + x, grid.origin[1] + y];
      const one = { corner: cell, size: [1, 1] as const };
      const ahead = fronts.filter((f) => behind(one, f.e.footprint));
      const [px, py] = project([cell[0] + 0.5, cell[1] + 0.5]);
      grid.data[y * grid.size[0] + x] = veilLevel(ahead, paints, px, py);
    }
  return grid;
}

/** veilOf's value for feet at (px, py), from the buildings drawn in front of that cell (`ahead`) and what each paints. */
function veilLevel<F extends { e: Entity }>(
  ahead: readonly F[],
  paints: (f: F, x: number, y: number) => boolean,
  px: number,
  py: number,
): number {
  const roof = (f: F) => backEdgeY(f.e.footprint, px) - py >= VEIL_RISE_DP;
  if (ahead.some((f) => paints(f, px, py) && roof(f))) return 1;
  const edge = (f: F) =>
    [px - FEET_SPAN_DP, px, px + FEET_SPAN_DP].some(
      (fx) => paints(f, fx, py + 2) && !paints(f, fx, py - 2),
    );
  if (ahead.some((f) => paints(f, px, py) || edge(f))) return 2;
  const covers = (x: number, y: number) => ahead.some((f) => paints(f, x, y));
  return ahead.length > 0 && bodyShare(covers, px, py) >= HIDDEN_SHARE ? 3 : 0;
}

/** A standing figure's box at the map's one human scale (G8L-36), dp: as wide as its body, as tall as its head. */
const STANDING = { w: 12, h: 22 } as const;

/** The share of a standing figure's box, feet at (fx, fy), that `covers` says is painted over: 3 x 5 samples. */
function bodyShare(covers: (x: number, y: number) => boolean, fx: number, fy: number): number {
  let hit = 0;
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 5; j++)
      if (
        covers(
          fx - STANDING.w / 2 + ((i + 0.5) * STANDING.w) / 3,
          fy - ((j + 0.5) * STANDING.h) / 5,
        )
      )
        hit++;
  return hit / 15;
}
/** Veil 3 from this share of a standing body covered: more than the inhabitants' 30 % cover rule (a low fence passes), under half. */
const HIDDEN_SHARE = 0.4;

/** Whether a standing figure with its feet at (fx, fy) has a sample of its box on an opaque cell of the mask. */
function standsOver(
  { e, m, k }: { e: Entity; m: StageMask; k: number },
  fx: number,
  fy: number,
): boolean {
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 5; j++) {
      const px = fx - STANDING.w / 2 + ((i + 0.5) * STANDING.w) / 3;
      const py = fy - ((j + 0.5) * STANDING.h) / 5;
      const c = Math.floor(((px - e.pose.x) * k) / m.pas);
      const r = Math.floor(((py - e.pose.y) * k) / m.pas);
      if (c >= 0 && r >= 0 && c < m.w && r < m.h && m.bits[r * m.w + c] === 1) return true;
    }
  return false;
}

/**
 * G8L-36: the cells (cellKey) where a standing figure would be drawn over a crowned building's painting, the monument
 * of 10 to 12: drawn after it (its cell not behind the footprint) with its box on an opaque cell of the crown's mask.
 * Nobody rests there, resident or trader; behind it and at its sides they still gather.
 */
export function crownFront(
  objects: readonly Entity[],
  over: Pick<Grid, "origin" | "size">,
  masks: MasksOf,
): string[] {
  const crowns = objects.flatMap((e) => {
    const m =
      e.kind === "building" && e.traits.crown
        ? masks(e.configId)[e.slot.find((s) => s.part === "body")?.visual ?? ""]
        : undefined;
    return m ? [{ e, m, k: (m.w * m.pas) / e.pose.w }] : [];
  });
  const out: string[] = [];
  if (crowns.length === 0) return out;
  for (let y = 0; y < over.size[1]; y++)
    for (let x = 0; x < over.size[0]; x++) {
      const cell: Cell = [over.origin[0] + x, over.origin[1] + y];
      const [fx, fy] = project([cell[0] + 0.5, cell[1] + 0.5]);
      const hit = crowns.some((c) => !behind(cell1(cell), c.e.footprint) && standsOver(c, fx, fy));
      if (hit) out.push(cellKey(cell));
    }
  return out;
}

/** The cells where a rank coin (overlay's "plaque") is drawn over a figure standing there: its box, `figure` (dp, feet
 * at the bottom centre) wide and tall, meets the coin's drawn box (overlay coinDrawn: the laurel and ticks too; the
 * disc alone left a miller under the windmill's laurel). A zero box tests the feet point alone; that let a seated man
 * sit with his head under the tent's coin (round 7). */
export function coinCells(
  coins: readonly Rect[],
  over: Pick<Grid, "origin" | "size">,
  figure: { w: number; h: number } = { w: 0, h: 0 },
): Set<string> {
  const out = new Set<string>();
  if (coins.length === 0) return out;
  const half = figure.w / 2;
  for (let y = 0; y < over.size[1]; y++)
    for (let x = 0; x < over.size[0]; x++) {
      const cell: Cell = [over.origin[0] + x, over.origin[1] + y];
      const [fx, fy] = project([cell[0] + 0.5, cell[1] + 0.5]);
      const meets = (r: Rect) =>
        fx + half >= r.x && fx - half < r.x + r.w && fy >= r.y && fy - figure.h < r.y + r.h;
      if (coins.some(meets)) out.add(cellKey(cell));
    }
  return out;
}

/** Marks the coins' cells VEIL_COIN over veilOf's 0 and 2 (a hidden figure, 1 and 3, is hidden whatever covers it). */
export function veilCoins(veil: Grid<Uint8Array>, coins: ReadonlySet<string>): void {
  for (let y = 0; y < veil.size[1]; y++)
    for (let x = 0; x < veil.size[0]; x++) {
      const i = y * veil.size[0] + x;
      const v = veil.data[i];
      if ((v === 0 || v === 2) && coins.has(cellKey([veil.origin[0] + x, veil.origin[1] + y])))
        veil.data[i] = VEIL_COIN;
    }
}

/** The inhabitant entities of the day; `objects` are the sorted static entities, `occupancy` their cells. */
export function placeInhabitants(
  input: SceneInput,
  content: Content,
  objects: readonly Entity[],
  occupancy: OccupancyGrid,
  rawMasks: MasksOf,
  /** coinCells: idle figures keep off them (a coin is drawn over a villager). */
  coins: ReadonlySet<string> = new Set(),
): Entity[] {
  // both rules ask a building's masks: once each, in the order they are first needed
  const seen = new Map<string, ReturnType<MasksOf>>();
  const masks: MasksOf = (id) => seen.get(id) ?? seen.set(id, rawMasks(id)).get(id) ?? {};
  const n = input.village.villageLevel;
  const cfg: Config = content.inhabitantsConfig();
  const map = content.mapAt(n);
  const { origin, size } = map.layout;
  const on = islandOn(content, n);
  const rng = rngFromKey(`inhabitants:${input.day}`);
  const places: Places = map.places.cells;
  const fits = coverRule(cfg, objects, masks);
  const covered = new Map<string, boolean>();
  const { on: onPainting, inFront, leans } = paintingRule(cfg, objects, masks);
  const crowned = new Set(crownFront(objects, occupancy, masks));
  // the heart's back and sides draw a figure into its painting (roads/costs.ts hearthBack): no one rests there
  const back = new Set(hearthBack(map.places.roadRank).map(cellKey));
  // nobody (a story's figure least of all) on the cells the hero's guardian may stand on today, nor beside them
  const crest = input.village.crest
    ? `${input.village.crest.animal}.${input.village.crest.stage}`
    : "none";
  const guarded = new Set(
    Object.values(content.lifeConfig())
      .filter((c) => isGuardian(c) && (c as { crest?: string }).crest === crest)
      .flatMap((c) => {
        const p = places[idOf(c.home)];
        return c.home.startsWith("place:") && p && p.from <= n && n <= (p.until ?? n)
          ? p.cells
          : [];
      })
      .flatMap(([x, y]) =>
        [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => cellKey([x + dx, y + dy]))),
      ),
  );
  const d: Day = {
    n,
    day: input.day,
    cfg,
    content,
    occupancy,
    standing: standingAt(content, n),
    figs: [],
    count: cfg.countByLevel[n - 1] ?? 0,
    rng,
    weights: inBand(cfg.byBand, input.band),
    fits,
    leans,
    free: (c, footprint = cell1(c)) => {
      const key = cellKey(c);
      if (!on(c[0], c[1]) || blocksAt(occupancy, c) !== "none") return false;
      if (onPainting(c) || inFront(c) || coins.has(key) || back.has(key) || guarded.has(key))
        return false;
      if (cellsOf(footprint).some((x) => crowned.has(cellKey(x)))) return false;
      if (d.figs.some((f) => cellKey(f.cell) === key)) return false;
      if (footprint.size[0] * footprint.size[1] > 1) return fits(c, footprint);
      const known = covered.get(key) ?? fits(c, footprint);
      covered.set(key, known);
      return known;
    },
    cells: (ref) => {
      const p = places[idOf(ref)];
      return p && p.from <= n ? p.cells : [];
    },
    shuffle: <T>(list: readonly T[]): T[] => {
      const out = [...list];
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [out[i], out[j]] = [out[j] as T, out[i] as T];
      }
      return out;
    },
    paired: false,
    host: (c) => hostOf(project([c[0] + 0.5, c[1] + 0.5]), objects),
  };
  const island: Cell[] = [];
  for (let x = origin; x < origin + size; x++)
    for (let y = origin; y < origin + size; y++) if (on(x, y)) island.push([x, y]);
  if (input.partyGathering) gather(d, island);
  else {
    playStories(d);
    dealGroups(d, island);
    givePoses(d);
  }

  type Sheet = {
    anchor: readonly [number, number];
    day: { w: number; h: number; key?: string };
    scale?: number;
  };
  const sheets: Record<string, ({ idle: Sheet } & Record<string, Sheet | undefined>) | undefined> =
    content.actorSheetsConfig();
  const drawn = (r: string) => sheets[r] !== undefined;
  const twin = traderTwin(d, (r) => sheets[r]?.idle.day.key);
  const roles = rolesOf(d, d.figs, drawn, twin);
  const mirrors = mirrorsOf(d, (i) => {
    const r = roles[i] ?? "";
    const pose = d.figs[i]?.pose || "idle";
    return sheets[r]?.[pose]?.day.key ?? sheets[r]?.idle.day.key;
  });
  const k = CELL_DP / ART_CELL_PX;
  const painted = new Set<string>();
  const build = (f: Fig, i: number): Entity | null => {
    const r = roles[i] ?? "";
    const sheet = sheets[r];
    // a figure whose trade has no sheet at all is dropped, never thrown on
    if (!sheet) return null;
    const pose = f.pose || "idle";
    const { anchor, day, scale = 1 } = sheet[pose] ?? sheet.idle;
    const ks = k * scale * FIGURE_SCALE;
    const { corner, size } = f.footprint;
    // a pair's painting holds both talkers: the first carries it, the second draws nothing; each box stands on its own cell, so a tap finds each one at its feet
    const pair = `${cellKey(corner)}+${size}`;
    const quiet = size[0] * size[1] > 1 && painted.has(pair);
    painted.add(pair);
    const [fx, fy] = project([f.cell[0] + 0.5, f.cell[1] + 0.5]);
    const x = fx - anchor[0] * ks;
    const w = day.w * ks;
    // mirrored about the feet: the box flips across fx, so the renderer turns it about its own centre
    const mirror = !quiet && mirrors[i] === true;
    return {
      id: entityId("inhabitant", r, f.cell),
      kind: "inhabitant",
      layer: KINDS.inhabitant.layer,
      footprint: f.footprint,
      slot: quiet ? [] : [{ part: "body", visual: `${r}.${pose}` }],
      rankRule: KINDS.inhabitant.rankRule,
      blocks: KINDS.inhabitant.blocks,
      // the sheet's anchor (the feet) stands on the cell centre
      pose: { x: mirror ? 2 * fx - x - w : x, y: fy - anchor[1] * ks, w, h: day.h * ks },
      configId: r,
      // a pair's painting holds both talkers around its drawer's feet: one shadow there, as wide as the figures it holds
      traits: quiet
        ? {}
        : {
            contact: footShadow([fx, fy], w * size[0] * size[1], size[0] * size[1]),
            ...(mirror && { mirror: true as const }),
          },
    };
  };
  const built = d.figs.map(build);
  const out = built.filter((e) => e !== null);
  const keep = new Set(oneResidentPerBuilding(out, objects));
  if (input.partyGathering || keep.size === out.length) return out;
  // G8L-33 keeps one resting figure per building (compose.ts): a figure dealt by a building that already has one moves
  // to the nearest free place of a building that has none, idle, instead of being dropped there, so the crowd never
  // falls while the village grows (4 -> 3 at level 4 with a crest). A dropped pair parts: each talker moves alone.
  const taken = restingHosts([...keep], objects);
  const far = (a: Cell, b: Cell) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
  // one try at cell `c`: the trade is dealt again there, against the figures dealt before it; undone when it fails
  const tryAt = (f: Fig, i: number, c: Cell): Entity | null => {
    const old = { ...f };
    const role = roles[i] ?? "";
    Object.assign(f, { cell: c, pose: "idle", footprint: cell1(c) });
    roles[i] = rolesOf(d, d.figs.slice(0, i + 1), drawn, twin)[i] ?? "";
    const moved = build(f, i);
    const [host] = moved ? restingHosts([moved], objects) : [];
    if (moved && !taken.has(host)) {
      taken.add(host);
      return moved;
    }
    Object.assign(f, old);
    roles[i] = role;
    return null;
  };
  const relocate = (f: Fig, i: number): Entity | null => {
    // the places of the buildings nobody rests by yet, nearest first: where the deal would have put a figure for them
    // then any cell, nearest first
    const near = (list: readonly Cell[]) =>
      [...list].sort((a, b) => far(a, f.cell) - far(b, f.cell));
    const open = d.standing.filter((id) => !taken.has(id)).flatMap(d.cells);
    for (const c of [...near(open), ...near(island)]) {
      const moved = d.free(c) ? tryAt(f, i, c) : null;
      if (moved) return moved;
    }
    return null;
  };
  return built.flatMap((e, i) => {
    const f = d.figs[i];
    if (!e || !f) return [];
    return (keep.has(e) ? e : relocate(f, i)) ?? [];
  });
}
