// One wave: the trades' segments and the animals' loops from the previous ends, with reservations and a depth rank per segment.
import { type Footprint, overlaps } from "../core/footprint";
import { type Cell, cellIndex, cellKey, type Grid, getCell } from "../core/grid";
import { type Point, project, tileAt, unproject } from "../core/projection";
import { rngFromKey } from "../core/rng";
import { cycleMs, waveTarget } from "../core/time";
import type { EffectKind } from "../effects/registry";
import { seatEffects } from "../effects/seats";
import { astar } from "../nav/astar";
import { hearthBack, walkerCosts } from "../roads/costs";
import { drawnStage } from "../scene/buildings";
import { islandOn } from "../scene/fields";
import { islandAt } from "../scene/island";
import { mergeRanks, slotFits } from "../scene/merge";
import { hostOf, PARKED, restingHosts } from "../scene/parked";
import type {
  BuildingId,
  Content,
  Crest,
  DayBand,
  Entity,
  EntityId,
  QualityLevel,
  Scene,
  SceneInput,
} from "../scene/types";
import { mirroredFor, sideOfInterest, twinsAt } from "./facing";
import {
  type AnimalPlan,
  type AnimalSpot,
  isGuardian,
  type LifeStep,
  type Opened,
  planLife,
  type VisualStage,
} from "./life";
import { crossesThisWave } from "./mood";
import { squarePlace } from "./placements";
import {
  onOwnPlace,
  placeCells,
  planTrades,
  type TradeSegment,
  tradesShown,
  VEIL_COIN,
} from "./trade";

export type ActorKind = "trader" | "animal" | "air";
export type WaveSegment = {
  state: "walk" | "act";
  from: Point;
  to: Point;
  t0: number;
  durationMs: number;
  /** Rank in the static order (mergeRanks), null for air (its own layer). */
  rank: number | null;
  /** When the rank applies: t0 - rankLeadMs (trade.json, 120) for a walk segment, clamped at 0. */
  rankFrom: number;
  work?: true;
  /** The side drawn: -1 left, 1 right. On a stop, -1 looks left at what it stands by or turns from a twin (facing.ts);
   * on a walk, a short run keeps the side of the run before it (strides). Absent: a walk faces where it goes, a stop right. */
  face?: -1 | 1;
  /** A walk's whole leg, from stop to stop, wave ms: its steps are counted over it, so none is cut at a turn or a rank change. */
  legT0?: number;
  legMs?: number;
  /** Night only: the building whose door this trader act stands at, drawn in front of that building. */
  door?: BuildingId;
};
export type WaveActor = {
  id: EntityId;
  kind: ActorKind;
  configId: string;
  segments: readonly WaveSegment[];
  steps: readonly LifeStep[];
  /** dp from the cell centre to where the feet are drawn: a cat on its wall top, a bird on its roof point. Absent: [0, 0]. */
  offset?: readonly [number, number];
  /** [from, to) wave ms where the feet stand on the scene's veil: the figure is hidden there (veilAlpha). */
  veils?: readonly (readonly [number, number])[];
  /** A silent extra (an actor with `lines: null`, G8L-27): drawn and placed, never picked, no line. */
  extra?: true;
  /** A quality level without animals and birds (lite) keeps the guardian alone, on its first frame, with no breath. */
  still?: true;
};
export type WaveInput = {
  scene: Scene;
  content: Content;
  day: number;
  waveNumber: number;
  waveSinceMount: number;
  start: Readonly<Record<EntityId, Cell>>;
  party: boolean;
  favoured: EntityId | null;
  startMs: number;
  villageLevel: number;
  light: "day" | "night";
  // shortcut: optional only because tools/engine/profile-cmd.ts builds a WaveInput by hand; make it required (and TradeInput/LifeInput.band) when a task may edit profile-cmd
  /** The scene's band, which waveInputFor always fills; absent weighs nothing (a hand-built input, as profile's). */
  band?: DayBand;
  quality: QualityLevel;
  /** Standing buildings -> drawn stage. */
  stages: Readonly<Record<string, VisualStage>>;
  /** The hero's crest: a life entry with a `crest` shows only on its match ("bear.adult"), "none" only with no crest; absent, none. */
  crest?: Crest | null;
  /** The day and band the map was opened at (useWave, once per mount): the guardian's spot and pose; absent, the wave's own. */
  opened?: Opened;
};
export type WavePlan = {
  wave: number;
  startMs: number;
  party: boolean;
  actors: readonly WaveActor[];
  /** Ids of the trader actors that walk this wave. */
  walkers: readonly EntityId[];
  ends: Readonly<Record<EntityId, Cell>>;
  /** The building effects seated this wave (seatEffects); `id` and `use` name the candidate, absent only in a hand-built plan. */
  effectsOn: readonly {
    owner: EntityId;
    kind: EffectKind;
    family: string;
    id?: EntityId;
    use?: string;
  }[];
};

type PlaceTable = Record<
  string,
  { cells: number[][]; from: number; until?: number; walkTarget: boolean }
>;
type Order = readonly Pick<Entity, "id" | "footprint" | "kind" | "configId">[];
type Spot = AnimalSpot & {
  kind: "animal" | "air";
  /** dp from the cell centre to the feet: a wall animal's wall top. */
  offset?: readonly [number, number];
};

const cellOfPoint = (p: Point): Cell => tileAt(p);
/** The map point of the centre of a cell, `c` fractional along a run. */
const centre = (c: readonly [number, number]): Point => project([c[0] + 0.5, c[1] + 0.5]);
const one = (c: Cell): Footprint => ({ corner: c, size: [1, 1] });
const boxOf = (a: Point, b: Point): Footprint => {
  const [ca, cb] = [cellOfPoint(a), cellOfPoint(b)];
  const [x, y] = [Math.min(ca[0], cb[0]), Math.min(ca[1], cb[1])];
  return { corner: [x, y], size: [Math.abs(ca[0] - cb[0]) + 1, Math.abs(ca[1] - cb[1]) + 1] };
};
const rankOf = (order: Order, box: Footprint): number =>
  mergeRanks(order, [{ id: "w", rankRule: "perSegment", footprint: box }])[0]?.rank ?? 0;

/**
 * [a, b] cut at its middle until `fits`. A half-cell step is the end of the cutting: it keeps the rank
 * of its own box, which fits by construction (a step through a footprint is a cell-level misfit only).
 */
function cut(fits: (a: number, b: number) => boolean, a: number, b: number): [number, number][] {
  if (fits(a, b) || b - a <= 0.5) return [[a, b]];
  const m = b - a > 1 ? a + Math.floor((b - a) / 2) : (a + b) / 2;
  return [...cut(fits, a, m), ...cut(fits, m, b)];
}

/** A trade segment as wave segments: a walk is ranked alone, cut at its middle until a rank fits. */
function toWave(
  order: Order,
  s: TradeSegment,
  lead: number,
  doorAt: (c: Cell, rank: number) => BuildingId | undefined,
): WaveSegment[] {
  if (s.state === "act") {
    const p = centre(s.from);
    const rank = rankOf(order, one(s.from));
    const door = doorAt(s.from, rank);
    return [
      {
        state: "act",
        from: p,
        to: p,
        t0: s.t0,
        durationMs: s.durationMs,
        rank,
        rankFrom: s.t0,
        ...(s.work ? { work: true as const } : {}),
        ...(door ? { door } : {}),
      },
    ];
  }
  const n = Math.abs(span(s, 0)) + Math.abs(span(s, 1));
  const at = (u: number): Point =>
    centre([s.from[0] + (span(s, 0) * u) / n, s.from[1] + (span(s, 1) * u) / n]);
  // A run fits when its rank also fits every single cell it crosses.
  const fits = (a: number, b: number) => {
    const box = boxOf(at(a), at(b));
    const rank = rankOf(order, box);
    const us = [
      a,
      ...Array.from(
        { length: Math.max(0, Math.ceil(b) - Math.floor(a) - 1) },
        (_, i) => Math.floor(a) + 1 + i,
      ),
      b,
    ];
    return [box, ...us.map((u) => one(cellOfPoint(at(u))))].every((f) => slotFits(order, rank, f));
  };
  return cut(fits, 0, n).map(([a, b]) => {
    const t0 = s.t0 + (s.durationMs * a) / n;
    const rank = rankOf(order, boxOf(at(a), at(b)));
    // the lead switches the rank while the walker is still in the cell before: only when that cell fits it too
    const before = one(cellOfPoint(at(Math.max(0, a - 0.5))));
    return {
      state: "walk",
      from: at(a),
      to: at(b),
      t0,
      durationMs: (s.durationMs * (b - a)) / n,
      rank,
      rankFrom: slotFits(order, rank, before) ? Math.max(0, t0 - lead) : t0,
    };
  });
}

/** A run shorter than this keeps the side of the run before it, ms: a staircase would mirror the walker at every cell. One
 * cell at the slowest style's pace (actors/styles.json) is under it, two at the quickest's over it. */
const TURN_RUN_MS = 1700;

/** What each segment's drawn pieces inherit from the route: a walk its leg, and the side a short run keeps. */
export function strides(
  segments: readonly TradeSegment[],
): Pick<WaveSegment, "face" | "legT0" | "legMs">[] {
  let side: -1 | 1 = 1;
  let leg = { legT0: 0, legMs: 0 };
  return segments.map((s, i) => {
    if (s.state !== "walk") return {};
    const first = segments[i - 1]?.state !== "walk";
    if (first) {
      const stop = segments.findIndex((x, j) => j > i && x.state !== "walk");
      const last = segments.at(stop < 0 ? -1 : stop - 1) as TradeSegment;
      leg = { legT0: s.t0, legMs: last.t0 + last.durationMs - s.t0 };
    }
    // screen x grows with the column and falls with the row
    const own = span(s, 0) < span(s, 1) ? -1 : 1;
    if (first || s.durationMs >= TURN_RUN_MS) side = own;
    return side === own ? leg : { ...leg, face: side };
  });
}

/** Straight runs of a route as walk segments from `t0` at `pace` ms a cell. */
function runs(route: readonly Cell[], t0: number, pace: number): TradeSegment[] {
  const out: TradeSegment[] = [];
  const dir = (i: number) => {
    const [a, b] = [route[i] as Cell, route[i + 1] as Cell];
    return `${b[0] - a[0]},${b[1] - a[1]}`;
  };
  for (let i = 0, j = 1; i < route.length - 1; i = j, j = i + 1) {
    while (j < route.length - 1 && dir(j) === dir(i)) j++;
    out.push({
      state: "walk",
      from: route[i] as Cell,
      to: route[j] as Cell,
      t0: t0 + i * pace,
      durationMs: (j - i) * pace,
    });
  }
  return out;
}

/** Every cell a straight segment crosses (an act: its own). */
const runCells = (s: TradeSegment): Cell[] => {
  const [dx, dy] = [span(s, 0), span(s, 1)];
  return Array.from(
    { length: Math.abs(dx) + Math.abs(dy) + 1 },
    (_, i): Cell => [s.from[0] + Math.sign(dx) * i, s.from[1] + Math.sign(dy) * i],
  );
};

type World = {
  input: WaveInput;
  order: Order;
  standing: BuildingId[];
  inhabitants: Cell[];
  /** Cells no actor may take: inhabitants, trader starts, animal homes. */
  forbidden: Set<string>;
  spots: Spot[];
  /** The perches a flier may land on, by life config: its cells and the offset of each. */
  landings: Map<string, Home>;
};
type Mover = { segments: readonly TradeSegment[]; end: Cell };

/** How long a trader's last act lasts from the wave's start: one gust past the next wave's. */
const holdMs = (startMs: number) => waveTarget(startMs) - startMs + cycleMs();

/** Whether a trader standing on a cell is drawn mirrored (facing.ts): it looks at its point of interest, or, looking at
 * nothing, turns the other way from an inhabitant in the same painting within twinsAt. Stable for the whole stop. */
function traderLooks(
  content: Content,
  level: number,
  standing: readonly BuildingId[],
  objects: readonly Entity[],
): (role: string, cell: Cell) => boolean {
  type Sheet = { day: { key: string } };
  const sheets = content.actorSheetsConfig() as Record<string, Record<string, Sheet | undefined>>;
  const figures = objects.flatMap((e) => {
    const [role = "", pose = "idle"] =
      e.slot.find((p) => p.part === "body")?.visual.split(".") ?? [];
    const key = sheets[role]?.[pose]?.day.key;
    return e.kind === "inhabitant" && key
      ? [{ cell: e.footprint.corner, key, mirror: e.traits.mirror === true }]
      : [];
  });
  const cells = figures.map((f) => f.cell);
  return (role, cell) => {
    const side = sideOfInterest(content, level, standing, cell, cells);
    if (side !== 0) return mirroredFor(side, {});
    const key = sheets[role]?.idle?.day.key;
    return figures.some((f) => f.key === key && !f.mirror && twinsAt(f.cell, cell));
  };
}

/** A trader who does not walk this wave: at work when it stands on one of its own places (G8L-19), else idle. */
const stay = (at: Cell, horizon: number, work = false): TradeSegment[] => [
  {
    state: "act",
    from: at,
    to: at,
    t0: 0,
    durationMs: horizon,
    ...(work ? { work: true as const } : {}),
  },
];

type Home = {
  cells: Cell[];
  /** dp from a cell's centre to where the feet stand, by cell key: a wall top, a roof point. */
  raised: Map<string, readonly [number, number]>;
};

/** The roof point of each standing `perch` building at its drawn stage, as the corner cell of its footprint and the offset from that cell's centre (roofFoot's mapping); a building whose drawn stage has no roof point offers none. */
function perches(w: World): Home {
  const { input } = w;
  const roofs = input.content.mapAt(input.villageLevel).layout.roofPoints as Record<
    string,
    readonly [number, number]
  >;
  const home: Home = { cells: [], raised: new Map() };
  for (const e of input.scene.layers.objects) {
    if (e.kind !== "building") continue;
    const def = input.content.buildingOf(e.configId);
    const stage = input.stages[e.configId];
    const side = input.light === "night" ? "night" : "day";
    const img = stage && def.images[def.stages[stage]?.visual ?? ""]?.[side];
    // a perch is a roof point at the drawn stage (`<id>_<stage>`, then `<id>_<stage>_2`): a building without one offers none, as in legacy (`perchoirDe`)
    const points = [roofs[`${e.configId}_${stage}`], roofs[`${e.configId}_${stage}_2`]];
    if (!img || !def.perch) continue;
    const k = e.pose.w / img.w;
    points.forEach((point, i) => {
      if (!point) return;
      // each point keys on its own footprint cell, so two birds never share one
      // shortcut: the second point takes corner + one column, inside every perch building today (2 wide or more); read a cell per point from the layout when a 1-wide perch building appears
      const cell: Cell = [e.footprint.corner[0] + i, e.footprint.corner[1]];
      const [px, py] = [e.pose.x + point[0] * k, e.pose.y + point[1] * k];
      const [cx, cy] = centre(cell);
      home.cells.push(cell);
      home.raised.set(cellKey(cell), [px - cx, py - cy]);
    });
  }
  if (home.cells.length > 0) return home;
  // Before a perch building stands (levels 1-2) the birds start over a standing building; they cross the sky either way (crossing).
  for (const e of input.scene.layers.objects) {
    if (e.kind !== "building") continue;
    home.cells.push(e.footprint.corner);
    home.raised.set(cellKey(e.footprint.corner), [0, -0.4 * e.pose.h]);
  }
  return home;
}

// The open cells of a life config's place, the cells of its wall pieces (the animal sits on top), or the perches.
function homeCells(w: World, home: string): Home {
  const { input } = w;
  const objects = input.scene.layers.objects;
  const [kind, name = ""] = home.split(":");
  const none: Home = { cells: [], raised: new Map() };
  if (name === "") return perches(w);
  const p = (input.content.mapAt(input.villageLevel).places.cells as PlaceTable)[name];
  const open =
    kind === "building"
      ? w.standing.some((id) => id === name)
      : (p?.from ?? Number.POSITIVE_INFINITY) <= input.villageLevel &&
        input.villageLevel <= (p?.until ?? Number.POSITIVE_INFINITY);
  if (!open) return none;
  if (p && p.cells.length > 0)
    return {
      cells: p.cells.map((c): Cell => [c[0] as number, c[1] as number]),
      raised: new Map(),
    };
  const out: Home = { cells: [], raised: new Map() };
  for (const e of objects.filter((x) => x.kind === "wall" && x.configId === name))
    for (let i = 0; i < e.footprint.size[0] * e.footprint.size[1]; i++) {
      const c: Cell = [
        e.footprint.corner[0] + (i % e.footprint.size[0]),
        e.footprint.corner[1] + Math.floor(i / e.footprint.size[0]),
      ];
      if (out.raised.has(cellKey(c))) continue;
      out.cells.push(c);
      out.raised.set(cellKey(c), [0, -WALL_TOP * e.pose.h]);
    }
  return out;
}

/** Feet on a wall top, as a share of the piece's pose height (measured on the solid run pieces of the rampart at the cell centre: 32 to 40 dp of 80). */
// shortcut: an art measurement held in code, because no rampart piece entry has a `top` field yet (schema outside this task); upgrade by reading a piece's `top` from square.json.
const WALL_TOP = 0.45;

/** A life entry with a `crest` shows only on that crest ("none": only with none); without one, always. */
const onCrest = (c: object, crest: string) => ((c as { crest?: string }).crest ?? crest) === crest;
/** The seeded order of an entry's home cells, by day; the guardian's by the day and band the map was opened at, so it
 * can stand elsewhere on the next visit but never moves while the map stays on screen (a cut: it has no painted walk). */
const homeSeed = (input: WaveInput, cfgId: string, c: object) => {
  if (!isGuardian(c)) return rngFromKey(`${input.day}:${cfgId}:home`);
  const o = input.opened ?? { day: input.day, band: input.band };
  return rngFromKey(`${o.day}:${o.band ?? "day"}:${cfgId}:home`);
};
/** The start cells an entry keeps: those still in its pool (home, free, outside the statics); the guardian keeps none, its opening picks. */
function keptCells(input: WaveInput, prefix: string, pool: readonly Cell[], c: object): Cell[] {
  if (isGuardian(c)) return [];
  const open = new Set(pool.map(cellKey));
  return Object.entries(input.start)
    .filter(([id, cell]) => id.startsWith(prefix) && open.has(cellKey(cell)))
    .map(([, cell]) => cell);
}

// Instances keep the cells the previous wave ended on, else take a seeded pick of the open cells.
function placeSpots(w: World, guardiansOnly: boolean): void {
  const { input } = w;
  const { veil } = input.scene;
  const covered = (c: Cell) => veil !== undefined && (getCell(veil, c) ?? 0) > 0;
  // WOW-CHECKLIST rule 2 (G8L-19c): a flier with no painting in this light was a code-drawn dot (fireflies): none.
  // A flier of the other light stays home too (G8L-25: the birds' shadows crossed the night, lighter than its ground)
  const side = input.light === "night" ? "night" : "day";
  // ponytail: hen.json and hen_barn.json are hidden here, not deleted: `light: "night"` with no night painting never passes this filter, so the blockout chevrons spawn nowhere; trigger: the painted hen sheet, then restore `light: "any"` and both sheet paths (the blockout, life/blockout/hen.webp, was deleted as an orphan: `git log --diff-filter=D -- content/village/life/blockout/hen.webp`).
  const crest = input.crest ? `${input.crest.animal}.${input.crest.stage}` : "none";
  const painted = Object.entries(input.content.lifeConfig()).filter(
    ([, c]) =>
      onCrest(c, crest) &&
      (!guardiansOnly || isGuardian(c)) &&
      (c.light === "any" || (c.light === side && c.sheet[side])),
  );
  for (const [cfgId, c] of painted) {
    const kind = c.light === "any" ? "animal" : "air";
    const prefix = `${kind}:${cfgId}@`;
    const h = homeSeed(input, cfgId, c);
    const home = homeCells(w, c.home);
    const wall = home.raised.size > 0 && c.home !== "perches";
    if (c.home === "perches") w.landings.set(cfgId, home);
    const pool = home.cells
      .filter((cell) => !w.forbidden.has(cellKey(cell)))
      // An animal never stands inside a static footprint (its depth rank would be ambiguous there), but on its wall it does.
      .filter(
        (cell) => kind === "air" || wall || !w.order.some((e) => overlaps(e.footprint, one(cell))),
      )
      // nor where a painting in front covers its feet (veilOf's 1 or 2) or a coin a figure (VEIL_COIN): it keeps its spot
      // all wave, and would stand hidden. A guardian's hand-checked pond is wider than the figure box a laurel's corner grazes.
      .filter(
        (cell) =>
          kind === "air" ||
          wall ||
          !covered(cell) ||
          (isGuardian(c) && getCell(veil as Grid<Uint8Array>, cell) === VEIL_COIN),
      )
      // A firefly never rests against a facade: a static orb on a wall reads as a door glow with nobody at it.
      .filter(
        (cell) =>
          kind !== "air" ||
          c.light !== "night" ||
          !w.order.some(
            (e) =>
              e.kind === "building" &&
              overlaps(
                {
                  corner: [e.footprint.corner[0] - 1, e.footprint.corner[1] - 1],
                  size: [e.footprint.size[0] + 2, e.footprint.size[1] + 2],
                },
                one(cell),
              ),
          ),
      )
      .map((cell) => ({ cell, k: h() }))
      .sort((a, b) => a.k - b.k)
      .map((x) => x.cell);
    const kept = keptCells(input, prefix, pool, c);
    const keptKeys = new Set(kept.map(cellKey));
    const fresh = pool.filter((cell) => !keptKeys.has(cellKey(cell)));
    // every perch can hold a bird: one with no free perch left to fly to keeps its act table in place
    for (const cell of [...kept, ...fresh].slice(0, c.count)) {
      w.forbidden.add(cellKey(cell));
      const offset = home.raised.get(cellKey(cell));
      w.spots.push({
        id: `${prefix}${cell[0]},${cell[1]}`,
        configId: cfgId,
        cell,
        rank: 0,
        kind,
        ...(offset ? { offset } : {}),
      });
    }
  }
  const animals = w.spots.filter((s) => s.kind === "animal");
  const ranks = new Map(
    mergeRanks(
      w.order,
      animals.map((s) => ({ id: s.id, rankRule: "fixedSlot", footprint: one(s.cell) })),
    ).map((r) => [r.id, r.rank]),
  );
  for (const s of animals) s.rank = ranks.get(s.id) ?? 0;
}

// The party: every shown trade to a free square cell by the cheapest route, cap lifted.
function party(
  w: World,
  roles: readonly string[],
  startOf: (r: string) => Cell,
  out: Record<string, Mover>,
): void {
  const { input } = w;
  const { content, villageLevel: level } = input;
  const trade = content.tradeConfig();
  const square = placeCells(content, level, w.standing, squarePlace(content));
  const animals = w.spots.map((s) => s.cell);
  const costs = walkerCosts(content, level, islandAt(content, level, w.standing), animals);
  const back = hearthBack(content.mapAt(level).places.roadRank).map(cellKey);
  const taken = new Set([...w.forbidden, ...back, ...roles.map((r) => cellKey(startOf(r)))]);
  const cost = (rt: readonly Cell[]) =>
    rt.slice(1).reduce((n, c) => n + (getCell(costs, c) ?? 0), 0);
  for (const r of roles) {
    const from = startOf(r);
    const h = rngFromKey(`${input.day}:${input.waveNumber}:party:${r}`);
    const styles =
      (content.actorsConfig() as Record<string, { styles: readonly string[] }>)[r]?.styles ?? [];
    const style = (content.stylesConfig().styles as Record<string, { speed: number }>)[
      styles[h() < 0.5 ? 0 : 1] as string
    ];
    const j = trade.speedJitter;
    const pace = Math.floor(1000 / ((style?.speed ?? 1) * (1 - j + h() * 2 * j)));
    const delay = Math.round(h() * trade.partyHeadStartMs);
    const cheer = (at: Cell, t0: number): TradeSegment => ({
      state: "act",
      from: at,
      to: at,
      t0,
      durationMs: trade.horizonMs - t0,
      work: true,
    });
    if (square.some((c) => cellKey(c) === cellKey(from))) {
      out[r] = { segments: [cheer(from, delay)], end: from };
      continue;
    }
    const routes = square
      .filter((c) => !taken.has(cellKey(c)))
      .flatMap((goal) => [astar(costs, from, goal)])
      .flatMap((rt) => (rt ? [rt] : []))
      .map((rt) => ({ rt, k: cost(rt) + h() * trade.nudge }))
      .sort((a, b) => a.k - b.k);
    const route = routes[0]?.rt;
    if (!route) {
      out[r] = { segments: stay(from, trade.horizonMs), end: from };
      continue;
    }
    const goal = route[route.length - 1] as Cell;
    // shortcut: a far trade walks faster than its style to reach the square within the horizon; upgrade when Guillaume answers questions/G6-21.md point 5 (cap, spill over waves or a partyWalkers ceiling).
    const step = Math.min(pace, Math.floor((trade.horizonMs - 1) / (route.length - 1)));
    const walked = (route.length - 1) * step;
    const wait = Math.min(delay, trade.horizonMs - walked - 1);
    taken.add(cellKey(goal));
    taken.delete(cellKey(from));
    out[r] = {
      segments: [
        ...(wait > 0 ? [{ state: "act" as const, from, to: from, t0: 0, durationMs: wait }] : []),
        ...runs(route, Math.max(wait, 0), step),
        cheer(goal, Math.max(wait, 0) + walked),
      ],
      end: goal,
    };
  }
}

// Animals against the static order, air against none.
function lifeActors(
  w: World,
  used: ReadonlySet<string>,
  ends: Record<EntityId, Cell>,
): WaveActor[] {
  const { input } = w;
  const { content } = input;
  const horizonMs = content.tradeConfig().horizonMs;
  const lead = content.tradeConfig().rankLeadMs;
  const still = !content.mapAt(input.villageLevel).quality[input.quality].animalsAndBirds;
  // An animal's loop stays on ground: the island, and water only under a bridge.
  const onIsland = islandOn(content, input.villageLevel);
  const water = content.waterConfig();
  const wet = new Set([...water.water, ...water.waterfalls].map((c) => cellKey(c as Cell)));
  for (const b of water.bridges) wet.delete(cellKey(b as Cell));
  // shortcut: an animal on a wall or a roof does not walk there (its loop would cross cells with no top to stand on); upgrade with a walk along the wall's cells.
  const raised = new Set(
    w.spots.flatMap((s) => (s.offset && !w.landings.has(s.configId) ? [s.configId] : [])),
  );
  const plansOf = (kind: Spot["kind"], staticOrder: Order): [Spot["kind"], AnimalPlan][] => {
    const mine = w.spots.filter((s) => s.kind === kind && !PARKED.life.has(s.configId));
    return planLife({
      life: Object.fromEntries(
        Object.entries(content.lifeConfig()).filter(([id]) => mine.some((s) => s.configId === id)),
      ),
      animals: mine,
      staticOrder,
      light: input.light,
      band: input.band,
      ...(input.opened && { opened: input.opened }),
      stages: input.stages,
      lands: (id) => w.landings.get(id)?.cells,
      // An animal walks round the static entities: a loop stays a reach away from them, so its box
      // has one rank. An air actor flies over them.
      open: (cell, id) => {
        const r = Math.ceil(
          content.lifeConfig()[id as keyof ReturnType<typeof content.lifeConfig>].walk.reach,
        );
        const ball: Footprint = {
          corner: [cell[0] - r, cell[1] - r],
          size: [2 * r + 1, 2 * r + 1],
        };
        return (
          !raised.has(id) &&
          !used.has(cellKey(cell)) &&
          !w.forbidden.has(cellKey(cell)) &&
          (kind === "air" || (onIsland(cell[0], cell[1]) && !wet.has(cellKey(cell)))) &&
          (kind === "air" || !w.order.some((e) => overlaps(e.footprint, ball)))
        );
      },
      day: input.day,
      wave: input.waveNumber,
      sinceMount: input.waveSinceMount,
      horizonMs,
    }).map((p) => [kind, p]);
  };
  return [...plansOf("animal", w.order), ...plansOf("air", [])].flatMap(
    ([kind, p]): WaveActor[] => {
      const spot = w.spots.find((s) => s.id === p.id) as Spot;
      ends[p.id] = spot.cell;
      const landing = w.landings.get(spot.configId);
      // G8L-19c: a bird never lands on a roof (it sat in the chimney smoke) nor skims the grass: it crosses the sky,
      // a flock (fix5: `flights`) only on some waves
      if (landing) {
        const { flights } = content.lifeConfig()[
          spot.configId as keyof ReturnType<typeof content.lifeConfig>
        ] as {
          flights?: number;
        };
        return crossesThisWave(input.day, input.waveNumber, spot.configId, flights)
          ? [crossing(spot, content, horizonMs, lead)]
          : [];
      }
      // WOW-CHECKLIST rule 5 (G8L-19c): an animal has no painted walk, so it never slides: it keeps its spot all wave
      const at = (c: readonly [number, number]): Point => {
        const [ox, oy] = spot.offset ?? [0, 0];
        const [x, y] = centre(kind === "animal" ? spot.cell : c);
        return [x + ox, y + oy];
      };
      return [
        {
          id: p.id,
          kind,
          configId: p.configId,
          steps: still ? p.steps.map((s) => ({ ...s, frames: s.frames.slice(0, 1) })) : p.steps,
          ...(still && { still: true as const }),
          ...(spot.offset ? { offset: spot.offset } : {}),
          segments: p.segments.map((g) => ({
            state: g.state,
            from: at(g.from),
            to: at(g.to),
            t0: g.t0,
            durationMs: g.duration,
            rank: kind === "air" ? null : spot.rank,
            rankFrom: g.state === "walk" ? Math.max(0, g.t0 - lead) : g.t0,
          })),
        },
      ];
    },
  );
}

/** A crossing bird (G8L-19c, WOW-CHECKLIST rule 5: the cheap good trick): how far either side of its cell it
 * starts and ends, dp, from past one edge of the island to past the other, how much its line slopes, and how high it flies
 * over the ground of its cell: at the ground's own y the flock went through the campfire's flames and its cook. 180 is
 * what clears the fire's painting from the cells in front of it (90 does not, at level 1). The bird is
 * drawn painted and flapping in the air layer (fix7; its shadow alone read as a dark blob), Air.tsx and png's actorPainter. */
export const FLIGHT = { reach: 520, rise: 60, lift: 180 } as const;

/** A bird's crossing (G8L-19c): its one straight flight over the whole wave, from past one side of the island to
 * past the other, its side and slope seeded by the day and its spot. It starts and ends off the island, so
 * the jump back between two waves is never seen. */
function crossing(spot: Spot, content: Content, horizonMs: number, lead: number): WaveActor {
  const c = content.lifeConfig()[spot.configId as keyof ReturnType<typeof content.lifeConfig>];
  const fly = c.poses.find((p) => p.walk);
  const h = rngFromKey(`flight:${spot.id}`);
  const side = h() < 0.5 ? -1 : 1;
  const [x, ground] = centre(spot.cell);
  const y = ground - FLIGHT.lift;
  const from: Point = [x - side * FLIGHT.reach, y + (h() - 0.5) * FLIGHT.rise];
  const to: Point = [x + side * FLIGHT.reach, y - (h() - 0.5) * FLIGHT.rise];
  return {
    id: spot.id,
    kind: "air",
    configId: spot.configId,
    segments: [
      {
        state: "walk",
        from,
        to,
        t0: 0,
        durationMs: horizonMs,
        rank: null,
        rankFrom: Math.max(0, -lead),
      },
    ],
    steps: fly
      ? [{ pose: fly.id, t0: 0, duration: horizonMs, frames: fly.frames, rare: false, walk: true }]
      : [],
  };
}

/** The building effects a wave seats (seatEffects over the scene's candidates), each with its candidate's id and use. Reduced motion has no wave: the map seats wave 0's from here. */
export function effectSeats(
  scene: Scene,
  content: Content,
  level: number,
  quality: QualityLevel,
  wave: { day: number; wave: number },
): WavePlan["effectsOn"] {
  const candidates = scene.layers.objects.flatMap((e) =>
    e.kind === "building" || e.kind === "decor" ? (e.traits.effects ?? []) : [],
  );
  const useOf = new Map(candidates.map((c) => [c.id, c.use]));
  return seatEffects(
    candidates,
    content.familiesConfig(),
    content.mapAt(level).quality[quality],
    wave,
  ).map((s) => ({ ...s, use: useOf.get(s.id) }));
}

export function planWave(input: WaveInput): WavePlan {
  const { scene, content, villageLevel: level, quality } = input;
  const trade = content.tradeConfig();
  const objects = scene.layers.objects;
  const roleOf = (id: string) => id.slice("trader:".length);
  const traderStart = Object.fromEntries(
    Object.entries(input.start)
      .filter(([id]) => id.startsWith("trader:"))
      .map(([id, c]) => [roleOf(id), c]),
  );
  const inhabitants = objects.flatMap((e) =>
    e.kind === "inhabitant"
      ? Array.from(
          { length: e.footprint.size[0] * e.footprint.size[1] },
          (_, i): Cell => [
            e.footprint.corner[0] + (i % e.footprint.size[0]),
            e.footprint.corner[1] + Math.floor(i / e.footprint.size[0]),
          ],
        )
      : [],
  );
  const w: World = {
    input,
    order: objects.filter((e) => e.rankRule === "static"),
    standing: Object.keys(input.stages) as BuildingId[],
    inhabitants,
    forbidden: new Set([...inhabitants, ...Object.values(traderStart)].map(cellKey)),
    spots: [],
    landings: new Map(),
  };
  placeSpots(w, !content.mapAt(level).quality[quality].animalsAndBirds);

  const tw = planTrades(content, {
    villageLevel: level,
    standing: w.standing,
    start: traderStart,
    day: input.day,
    wave: input.waveNumber,
    quality,
    band: input.band,
    favoured: input.favoured?.startsWith("trader:") ? roleOf(input.favoured) : null,
    inhabitants,
    animals: w.spots.map((s) => s.cell),
    ...(scene.veil && { veil: scene.veil }),
  });
  const movers = new Map(tw.movers.map((m) => [m.role, m]));
  // G8L-33: a trader who rests this wave rests by a building no other figure rests by; walkers and the favoured all stay
  const rested = restingHosts(objects, objects);
  // G8L-36: nor on a cell in front of the monument (scene.crownFront); the favoured one is kept wherever it stands
  const front = new Set(input.scene.crownFront ?? []);
  const rests = (r: string) => {
    if (r === input.favoured?.slice("trader:".length)) return true;
    if (!movers.has(r) && front.has(cellKey(tw.ends[r] as Cell))) return false;
    if (input.party || movers.has(r)) return true;
    const host = hostOf(centre(tw.ends[r] as Cell), objects);
    return !rested.has(host) && Boolean(rested.add(host));
  };
  const roles = tradesShown(content, w.standing).filter((r) => tw.ends[r] && rests(r));
  const startOf = (r: string) => movers.get(r)?.legs[0]?.[0] ?? (tw.ends[r] as Cell);
  const traders: Record<string, Mover> = {};
  for (const r of roles) {
    const end = tw.ends[r] as Cell;
    const idle = stay(end, trade.horizonMs, onOwnPlace(content, level, w.standing, r, end));
    traders[r] = { segments: movers.get(r)?.segments ?? idle, end };
  }
  if (input.party) party(w, roles, startOf, traders);
  // The last act holds past the next wave's start: ended at the horizon, a trader at work froze and one under a roof
  // showed until that wave. Not in planTrades, whose segments fit the horizon.
  const hold = holdMs(input.startMs);
  for (const t of Object.values(traders))
    t.segments = t.segments.map((s, i) =>
      i === t.segments.length - 1 ? { ...s, durationMs: hold - s.t0 } : s,
    );
  // The cells the traders' final segments cross, after the party has decided them.
  const used = new Set(inhabitants.map(cellKey));
  for (const t of Object.values(traders))
    for (const s of t.segments) for (const c of runCells(s)) used.add(cellKey(c));

  const ends: Record<EntityId, Cell> = {};
  const life = lifeActors(w, used, ends);
  const lead = trade.rankLeadMs;
  // Night only: an act on a place cell of a standing building that the static order draws behind the figure lights that door.
  const doorAt = (c: Cell, rank: number): BuildingId | undefined =>
    input.light !== "night"
      ? undefined
      : w.standing.find((id) => {
          const at = w.order.findIndex((e) => e.kind === "building" && e.configId === id);
          return (
            at >= 0 &&
            rank > at &&
            placeCells(content, level, w.standing, `building:${id}`).some(
              (p) => cellKey(p) === cellKey(c),
            )
          );
        });
  const looks = traderLooks(content, level, w.standing, objects);
  const tradeActors = roles.map((r): WaveActor => {
    const t = traders[r] as Mover;
    const stride = strides(t.segments);
    ends[`trader:${r}`] = t.end;
    return {
      id: `trader:${r}`,
      kind: "trader",
      configId: r,
      steps: [],
      segments: t.segments.flatMap((s, i) =>
        toWave(w.order, s, lead, doorAt).map((g) =>
          s.state === "act" && looks(r, s.from)
            ? { ...g, face: -1 as const }
            : { ...g, ...stride[i] },
        ),
      ),
      ...((content.actorsConfig() as Record<string, { lines: string | null } | undefined>)[r]
        ?.lines === null && { extra: true as const }),
    };
  });
  const effectsOn = effectSeats(scene, content, level, quality, {
    day: input.day,
    wave: input.waveNumber,
  });
  return {
    wave: input.waveNumber,
    startMs: input.startMs,
    party: input.party,
    actors: [...life, ...tradeActors].map((a) => withVeils(a, scene.veil, hold)),
    walkers: tradeActors.filter((a) => a.segments.some((s) => s.state === "walk")).map((a) => a.id),
    ends,
    effectsOn,
  };
}

/** How often the veil is sampled along a plan, ms: a walker crosses a cell in 866 at the least. */
const VEIL_STEP_MS = 40;
/** A hidden figure fades out and back in over this many ms at each end of a veil. */
export const VEIL_FADE_MS = 160;

/** The actor with the spans where its feet stand on a veiled cell, in place of any it had; a raised actor (offset) or air never hides. */
function withVeils(a: WaveActor, veil: Grid<Uint8Array> | undefined, horizon: number): WaveActor {
  if (!veil || a.kind === "air" || a.offset) return a;
  const veils: [number, number][] = [];
  const read = (t: number, to: number) => {
    const i = cellIndex(veil, tileAt(pointAt(a, t)));
    if (i < 0 || veil.data[i] !== 1) return;
    const last = veils.at(-1);
    if (last && last[1] === t) last[1] = to;
    else veils.push([t, to]);
  };
  // the last act stands on one cell: one read covers it
  const end = a.segments.at(-1);
  const rest = end?.state === "act" ? end.t0 : horizon;
  for (let t = 0; t < rest; t += VEIL_STEP_MS) read(t, Math.min(t + VEIL_STEP_MS, rest));
  read(rest, horizon + VEIL_STEP_MS);
  const { veils: _old, ...bare } = a;
  return veils.length > 0 ? { ...bare, veils } : bare;
}

/** The figure's opacity at `local`: 0 inside a veil, ramping over VEIL_FADE_MS outside its ends, 1 elsewhere. */
export function veilAlpha(
  veils: readonly (readonly [number, number])[] | undefined,
  local: number,
): number {
  "worklet";
  let a = 1;
  if (!veils) return a;
  for (let i = 0; i < veils.length; i++) {
    const v = veils[i];
    if (!v) continue;
    const d = local < v[0] ? v[0] - local : local >= v[1] ? local - v[1] : 0;
    a = Math.min(a, d / VEIL_FADE_MS);
  }
  return a;
}

/**
 * Where the actor stands `t` ms into its plan: linear along the active segment, at the next segment's `from` before
 * it or in a gap, at the last segment's `to` after the last one.
 */
export function pointAt(actor: WaveActor, t: number): Point {
  return [coordAt(actor.segments, t, 0), coordAt(actor.segments, t, 1)];
}

/** The cell a trader reaches next: its own when it stands, else the next centre at or ahead along the walk. */
function cellAhead(a: WaveActor, local: number): Cell {
  const p = pointAt(a, local);
  const w = activeSegment(a.segments, local);
  if (w?.state !== "walk") return tileAt(p);
  const [x, y] = unproject(p);
  const [fx, fy] = unproject(w.from);
  const [tx, ty] = unproject(w.to);
  // The walk is on the route, so the next centre is walkable; the epsilon absorbs float noise on a centre.
  const ahead = (v: number, d: number) =>
    d > 0 ? Math.ceil(v - 0.5 - 1e-6) : d < 0 ? Math.floor(v - 0.5 + 1e-6) : Math.round(v - 0.5);
  return [ahead(x, Math.sign(tx - fx)), ahead(y, Math.sign(ty - fy))];
}

const walkSpeed = (segs: readonly WaveSegment[]) =>
  segs.reduce(
    (m, s) =>
      s.state === "walk" && s.durationMs > 0
        ? Math.max(m, Math.hypot(span(s, 0), span(s, 1)) / s.durationMs)
        : m,
    0,
  );

/** A bird mid-sky at `local`: the rest of its one flight, from where it is, its wings on the same beat; undefined once it is over. */
function flightLeft(a: WaveActor, local: number): WaveActor | undefined {
  const g = a.kind === "air" ? activeSegment(a.segments, local) : undefined;
  return (
    g && {
      ...a,
      segments: [
        {
          ...g,
          from: pointAt(a, local),
          t0: 0,
          durationMs: g.t0 + g.durationMs - local,
          rankFrom: 0,
        },
      ],
      steps: a.steps.map((st) => ({ ...st, t0: st.t0 - local })),
    }
  );
}

/**
 * A wave planned at clock `input.startMs` while `prev` may still be running: each actor of `prev` starts from where it
 * stands then (`pointAt(actor, input.startMs - prev.startMs)`), never from its planned end. When it must move to reach
 * its new first point the plan opens with one bridging walk from there, at no more than its own walk speed, and the
 * rest shifts later by its duration. A bird in the sky finishes its flight, even when the new wave sends none. At or
 * after prev's end it is `planWave({ ...input, start: prev.ends })`.
 */
export function replanWave(input: Omit<WaveInput, "start">, prev: WavePlan): WavePlan {
  const local = input.startMs - prev.startMs;
  const start: Record<EntityId, Cell> = { ...prev.ends };
  for (const a of prev.actors) if (a.kind === "trader") start[a.id] = cellAhead(a, local);
  const planned = planWave({ ...input, start });
  const order = input.scene.layers.objects.filter((e) => e.rankRule === "static");
  const lead = input.content.tradeConfig().rankLeadMs;
  const life: Readonly<Record<string, { light: string } | undefined>> = input.content.lifeConfig();
  // a day bird has no painting by night, and a quality without birds draws none
  const birds = input.content.mapAt(input.villageLevel).quality[input.quality].animalsAndBirds;
  const flying = prev.actors.flatMap((a) =>
    birds && life[a.configId]?.light === input.light ? (flightLeft(a, local) ?? []) : [],
  );
  let bridged = false;
  const actors = planned.actors.map((a): WaveActor => {
    // a bird past its flight is off the island, and the next one starts off it too: never bridged back over it
    if (a.kind === "air") return flying.find((x) => x.id === a.id) ?? a;
    const before = prev.actors.find((x) => x.id === a.id);
    const first = a.segments[0];
    if (!before || !first) return a;
    const p = pointAt(before, local);
    const q = first.from;
    const dist = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (dist <= 1e-9) return a;
    const v = Math.max(walkSpeed(before.segments), walkSpeed(a.segments));
    if (v === 0) return a;
    bridged = true;
    const d = Math.ceil(dist / v);
    // The bridge spans under one cell along the route, so its box's rank fits without toWave's cutting.
    const rank = a.kind === "trader" ? rankOf(order, boxOf(p, q)) : first.rank;
    const shifted = a.segments.map((g) => ({
      ...g,
      t0: g.t0 + d,
      rankFrom: g.state === "walk" ? Math.max(0, g.t0 + d - lead) : g.t0 + d,
      ...(g.legT0 !== undefined && { legT0: g.legT0 + d }),
    }));
    const was = activeSegment(before.segments, local);
    const bridge: WaveSegment = {
      state: "walk",
      from: p,
      to: q,
      t0: 0,
      durationMs: d,
      rank,
      rankFrom: 0,
      // on along the same run: a side the walk was keeping stays
      ...(was?.state === "walk" && was.face && { face: was.face }),
    };
    return withVeils(
      {
        ...a,
        // only a trader walks to its spot, and it has no steps to shift
        segments: [bridge, ...shifted],
      },
      input.scene.veil,
      holdMs(input.startMs),
    );
  });
  if (!bridged && flying.length === 0) return planned;
  actors.push(...flying.filter((f) => !planned.actors.some((a) => a.id === f.id)));
  const walkers = actors
    .filter((a) => a.kind === "trader" && a.segments.some((s) => s.state === "walk"))
    .map((a) => a.id);
  return { ...planned, actors, walkers };
}

/** The side a figure is drawn facing on a segment: a walk where it goes unless it keeps a side, a stop right. */
export function faceOf(s: WaveSegment | undefined): -1 | 1 {
  "worklet";
  return s?.face ?? (s?.state === "walk" && s.to[0] < s.from[0] ? -1 : 1);
}

/** A figure's turn to its other side, ms. */
export const TURN_MS = 180;

/** The side drawn at `local`: a figure that turns swings from the side it had over TURN_MS, never in one frame. */
export function sideAt(segments: readonly WaveSegment[], local: number): number {
  "worklet";
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    if (!s || local < s.t0 || local >= s.t0 + s.durationMs) continue;
    const to = faceOf(s);
    const from = i > 0 ? faceOf(segments[i - 1]) : to;
    return from + (to - from) * Math.min(1, (local - s.t0) / TURN_MS);
  }
  return 1;
}

/** The side of a figure whose walk is drawn: a walk that starts, turns or ends cuts straight to it, since the painting
 * changes there too and one squashed flat in mid step reads as paper; only a figure at rest swings to its other side. */
export function walkerSide(segments: readonly WaveSegment[], local: number): number {
  "worklet";
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    if (!s || local < s.t0 || local >= s.t0 + s.durationMs) continue;
    if (s.state === "walk" || segments[i - 1]?.state === "walk") return faceOf(s);
  }
  return sideAt(segments, local);
}

/** How far a segment (cells or map dp) runs along axis `axis`: the one subtraction every walk reads. */
function span(
  s: { readonly from: readonly [number, number]; readonly to: readonly [number, number] },
  axis: 0 | 1,
): number {
  "worklet";
  return s.to[axis] - s.from[axis];
}

/** Axis `axis` (0 x, 1 y) of where the actor stands `local` ms into its segments; the one walk rule, run on the UI thread too. */
export function coordAt(segments: readonly WaveSegment[], local: number, axis: 0 | 1): number {
  "worklet";
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    if (!s) continue;
    if (local < s.t0) return s.from[axis];
    if (local < s.t0 + s.durationMs)
      return s.from[axis] + span(s, axis) * ((local - s.t0) / s.durationMs);
  }
  return segments[segments.length - 1]?.to[axis] ?? 0;
}

/** The segment that holds `local`, none in a gap or after the last one. */
export function activeSegment(
  segments: readonly WaveSegment[],
  local: number,
): WaveSegment | undefined {
  "worklet";
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    if (s && local >= s.t0 && local < s.t0 + s.durationMs) return s;
  }
  return undefined;
}

/** The plan's door segments by the building they light, in plan order (no geometry computed). */
export function doorStops(plan: WavePlan | null): Record<string, WaveSegment[]> {
  const out: Record<string, WaveSegment[]> = {};
  for (const a of plan?.actors ?? [])
    for (const s of a.segments) {
      if (!s.door) continue;
      out[s.door] ??= [];
      out[s.door]?.push(s);
    }
  return out;
}

/** The planner's input from the parts the map holds; pure. Stages come from `input.drawn`, light is "night" only for "night". */
export function waveInputFor(a: {
  content: Content;
  input: SceneInput;
  scene: Scene;
  startMs: number;
  waveSinceMount: number;
  start: WaveInput["start"];
  party: boolean;
  favoured: string | null;
  /** The last planned wave's number, if any. */
  last?: number;
  /** The day and band the map was opened at (useWave keeps them for its mount). */
  opened?: Opened;
}): WaveInput {
  const { input, content } = a;
  const light = input.light === "night" ? "night" : "day";
  const stages = Object.fromEntries(
    Object.entries(input.drawn).flatMap(([id, rank]) => {
      const found = drawnStage(content.buildingOf(id), rank, 0, light);
      return found ? [[id, found.stage as VisualStage]] : [];
    }),
  );
  return {
    scene: a.scene,
    content,
    day: input.day,
    // A remount chain starts at the stored mid-wave t, so the cycle count alone can repeat the last wave's: never below last + 1.
    waveNumber: Math.max(Math.floor(a.startMs / cycleMs()), (a.last ?? -1) + 1),
    waveSinceMount: a.waveSinceMount,
    start: a.start,
    party: a.party,
    favoured: a.favoured,
    startMs: a.startMs,
    villageLevel: input.village.villageLevel,
    light,
    band: input.band,
    quality: input.quality,
    stages,
    crest: input.village.crest,
    ...(a.opened && { opened: a.opened }),
  };
}
