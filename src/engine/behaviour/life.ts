import type { Footprint } from "../core/footprint";
import type { Cell } from "../core/grid";
import type { Point } from "../core/projection";
import { rngFromKey } from "../core/rng";
import { slotFits } from "../scene/merge";
import type { Content, DayBand, Entity, EntityId } from "../scene/types";
import { type ByBand, inBand, unequal, type Weights, weightOf } from "./band";

export type LifeConfig = ReturnType<Content["lifeConfig"]>[keyof ReturnType<Content["lifeConfig"]>];
export type VisualStage = "rough" | "solid" | "grand" | "legendary" | "mythic";
export type AnimalSpot = { id: EntityId; configId: string; cell: Cell; rank: number };
export type LifeInput = {
  life: Readonly<Record<string, LifeConfig>>;
  animals: readonly AnimalSpot[];
  staticOrder: readonly Pick<Entity, "id" | "footprint">[];
  light: "day" | "night";
  /** The part of the day; absent weighs nothing. */
  band?: DayBand;
  stages: Readonly<Record<string, VisualStage>>;
  open: (cell: Cell, configId: string) => boolean;
  /** Landing cells of a flier: when it returns some for a config, the walk goes to one of them (any distance the visit's time allows, straight across the air) instead of along a direction. */
  lands?: (configId: string) => readonly Cell[] | undefined;
  day: number;
  wave: number;
  sinceMount: number;
  horizonMs: number;
  /** The day and band the map was opened at: the guardian's pose is drawn from them, so it never changes on screen; absent, the wave's. */
  opened?: Opened;
};
/** The day and band the village map was opened at (useWave, once per mount). */
export type Opened = { day: number; band?: DayBand };
/** A guardian: a life entry on a hero crest (`crest: "<animal>.<stage>"`; "none" is the hall's cat, no guardian), or
 * one marked `pinned` (the two eyes watching before it arrives, on "none"). */
export const isGuardian = (c: object): boolean => {
  const { crest, pinned } = c as { crest?: string; pinned?: boolean };
  return pinned === true || (crest !== undefined && crest !== "none");
};
export type LifeStep = {
  pose: string;
  t0: number;
  duration: number;
  frames: readonly number[];
  rare: boolean;
  walk: boolean;
};
// ponytail: the cat's tail pose holds one sitting frame; its sheet frames 0 and 1 are walking bodies, so [2,1,2] popped lying/sitting. Trigger: a painted tail-only cycle on the sitting body.
/** The sheet frame an animal shows `local` ms into the wave: its step's frames cycled at `fps`, the first step's first frame before any. */
export function frameAt(steps: readonly LifeStep[], local: number, fps: number): number {
  "worklet";
  let at: LifeStep | undefined = steps[0];
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    if (s && s.t0 <= local) at = s;
  }
  if (!at || at.frames.length === 0) return 0;
  const k = Math.floor(((local - at.t0) * fps) / 1000);
  return at.frames[Math.max(k, 0) % at.frames.length] ?? 0;
}

/** The one sheet frame `steps` ever show through frameAt, or null when they show more than one: a sheet that never
 * changes frame needs no animated host (Actor.tsx HeldSheet, budget.ts actorCost). */
export function stillFrame(steps: readonly Pick<LifeStep, "frames">[]): number | null {
  const frames = new Set(steps.flatMap((s) => (s.frames.length > 0 ? s.frames : [0])));
  return frames.size <= 1 ? ([...frames][0] ?? 0) : null;
}

export type LifeSegment = {
  state: "act" | "walk";
  from: Point;
  to: Point;
  t0: number;
  duration: number;
};
export type AnimalPlan = {
  id: EntityId;
  configId: string;
  rest: number;
  steps: readonly LifeStep[];
  segments: readonly LifeSegment[];
  loop: Footprint | null;
  cells: readonly Cell[];
};
type Pose = {
  id: string;
  weight: number;
  duration: readonly [number, number];
  frames: readonly number[];
  next: readonly string[];
  opens: boolean;
  rare: boolean;
  walk: boolean;
};
const STAGE_ORDER: readonly VisualStage[] = ["rough", "solid", "grand", "legendary", "mythic"];
const DIRS: readonly Cell[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];
// A pose ends this long before the rest pose that closes the plan.
const REST_MARGIN_MS = 500;
const bound = (input: LifeInput) => input.horizonMs - REST_MARGIN_MS;
const minOf = (total: number) => (p: Pose) =>
  p.walk ? Math.max(p.duration[0], total) : p.duration[0];
const homeBuilding = (c: LifeConfig) =>
  c.home.startsWith("building:") ? c.home.slice("building:".length) : undefined;
const cellKey = (c: Cell) => `${c[0]},${c[1]}`;
const plain = (p: Pose) => !p.rare && !p.walk;

function pick<T extends { weight: number }>(list: readonly T[], u: number): T {
  const total = list.reduce((n, p) => n + p.weight, 0);
  const upto = list.map((_, i) => list.slice(0, i + 1).reduce((n, p) => n + p.weight, 0));
  return list[
    Math.max(
      0,
      upto.findIndex((n) => n > u * total),
    )
  ] as T;
}

// Shortest chain of poses after `from` ending on `to`, through plain poses only.
function route(poses: readonly Pose[], from: Pose, to: Pose): Pose[] {
  const queue: Pose[][] = [[from]];
  const seen = new Set([from.id]);
  let hit: Pose[] = [];
  for (const path of queue) {
    if (hit.length > 0) break;
    const last = path[path.length - 1] as Pose;
    for (const q of poses.filter((x) => last.next.includes(x.id) && !seen.has(x.id))) {
      if (q === to) hit = [...path.slice(1), q];
      else if (plain(q)) {
        seen.add(q.id);
        queue.push([...path, q]);
      }
    }
  }
  return hit;
}

// Symmetric for negative offsets: Math.round alone rounds -0.5 up.
const roundAway = (v: number) => Math.sign(v) * Math.round(Math.abs(v));

/** The cells a walk of `reach` cells along `dir` crosses, home first. */
function crossed(home: Cell, dir: Cell, reach: number): Cell[] {
  const stops: number[] = [];
  for (let k = 1; k <= Math.floor(reach); k++) stops.push(k);
  if (reach !== Math.floor(reach)) stops.push(reach);
  const cells = [
    home,
    ...stops.map((k): Cell => [home[0] + roundAway(dir[0] * k), home[1] + roundAway(dir[1] * k)]),
  ];
  return cells.filter((c, i) => cells.findIndex((o) => cellKey(o) === cellKey(c)) === i);
}

function bounds(cells: readonly Cell[]): Footprint {
  const xs = cells.map((x) => x[0]);
  const ys = cells.map((x) => x[1]);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { corner: [x, y], size: [Math.max(...xs) - x + 1, Math.max(...ys) - y + 1] };
}

function isOut(c: LifeConfig, input: LifeInput, kind: string): boolean {
  const id = homeBuilding(c);
  const building = id === undefined ? undefined : input.stages[id];
  const sky = c.light === "any" || c.light === input.light;
  const standing = id === undefined || building !== undefined;
  const grown =
    c.stage === null ||
    (building !== undefined && STAGE_ORDER.indexOf(building) >= STAGE_ORDER.indexOf(c.stage));
  return sky && standing && grown && rngFromKey(`${input.day}:${kind}:presence`)() < c.presence;
}

type Draw = () => number;
/** `v`: the displacement of the walk, in cells. */
type Found = { v: Cell; cells: Cell[] };
type Ctx = {
  input: LifeInput;
  kind: string;
  c: LifeConfig;
  poses: readonly Pose[];
  taken: Set<string>;
};

// The first of the 8 directions, in a seeded order, whose loop fits its slot and crosses only free cells; a flier takes a landing cell instead.
function findLoop(x: Ctx, a: AnimalSpot, rnd: Draw, fits: (v: Cell) => boolean): Found | undefined {
  const reach = x.c.walk.reach;
  // `x.kind` is the life config id; a flier's 2-cell hop needs no rank slot, the air layer has no static order
  const lands = x.input.lands?.(x.kind);
  const vectors: Cell[] = lands
    ? lands
        .map((l): Cell => [l[0] - a.cell[0], l[1] - a.cell[1]])
        .filter((v) => v[0] !== 0 || v[1] !== 0)
    : DIRS.map((d): Cell => [d[0] * reach, d[1] * reach]);
  return vectors
    .map((v) => ({ v, r: rnd() }))
    .sort((p, q) => p.r - q.r)
    .map(({ v }) => ({
      v,
      cells: lands
        ? [a.cell, [a.cell[0] + v[0], a.cell[1] + v[1]] as Cell]
        : crossed(a.cell, [v[0] / reach, v[1] / reach], reach),
    }))
    .find(
      ({ v, cells }) =>
        fits(v) &&
        slotFits(x.input.staticOrder, a.rank, bounds(cells)) &&
        cells.every(
          (k) =>
            cellKey(k) === cellKey(a.cell) || (!x.taken.has(cellKey(k)) && x.input.open(k, x.kind)),
        ),
    );
}

function segmentsOf(
  a: AnimalSpot,
  found: Found,
  w: LifeStep,
  legs: readonly number[],
  horizon: number,
) {
  const [l0, l1] = legs as [number, number];
  const home: Point = [a.cell[0], a.cell[1]];
  const far: Point = [a.cell[0] + found.v[0], a.cell[1] + found.v[1]];
  const act = (at: Point, t0: number, until: number): LifeSegment => ({
    state: "act",
    from: at,
    to: at,
    t0,
    duration: until - t0,
  });
  const end = w.t0 + w.duration;
  return [
    act(home, 0, w.t0),
    { state: "walk", from: home, to: far, t0: w.t0, duration: l0 },
    act(far, w.t0 + l0, end - l1),
    { state: "walk", from: far, to: home, t0: end - l1, duration: l1 },
    act(home, end, horizon),
  ] satisfies LifeSegment[];
}

// Steps for the chain, then plain poses to fill the plan; each duration inside its pose's range and the bound.
function schedule(
  poses: readonly Pose[],
  chain: Pose[],
  min: (p: Pose) => number,
  limit: number,
  rnd: Draw,
): LifeStep[] {
  const steps: LifeStep[] = [];
  let t = 0;
  const add = (p: Pose, ahead: number) => {
    const lo = min(p);
    const hi = Math.max(lo, Math.min(p.duration[1], limit - t - ahead));
    const duration = lo + rnd() * (hi - lo);
    steps.push({ pose: p.id, t0: t, duration, frames: p.frames, rare: p.rare, walk: p.walk });
    t += duration;
  };
  chain.forEach((p, i) => {
    add(
      p,
      chain.slice(i + 1).reduce((n, q) => n + min(q), 0),
    );
  });
  for (let last = chain[chain.length - 1] as Pose; ; ) {
    const options = poses.filter(
      (p) => last.next.includes(p.id) && plain(p) && min(p) <= limit - t,
    );
    if (options.length === 0) break;
    last = pick(options, rnd());
    add(last, 0);
  }
  return steps;
}

function planAnimal(x: Ctx, a: AnimalSpot, walks: boolean, rare: boolean): AnimalPlan {
  const { c, poses, input } = x;
  const limit = bound(input);
  const rnd = rngFromKey(`${input.day}:${input.wave}:${a.id}:plan`);
  const rest = c.rest[Math.floor(rnd() * c.rest.length)] as number;
  const walkPose = poses.filter((p) => p.walk)[0] as Pose;
  // Each leg at 0.9 to 1.1 times the speed over the true distance, both drawn whether the animal walks or not.
  const factors = [0, 1].map(() => 0.9 + 0.2 * rnd());
  const legsOf = (d: Cell) =>
    factors.map((f) => (1000 * Math.hypot(d[0], d[1])) / (c.walk.speed * f));
  const sum = (l: readonly number[]) => l.reduce((n, v) => n + v, 0);
  let loop = walks ? findLoop(x, a, rnd, (d) => sum(legsOf(d)) <= walkPose.duration[1]) : undefined;
  const opener = pick(
    poses.filter((p) => p.opens && plain(p)),
    rnd(),
  );
  const build = (targets: readonly Pose[]) => {
    const chain = [opener];
    for (const t of targets) chain.push(...route(poses, chain[chain.length - 1] as Pose, t));
    return chain;
  };
  const rares = rare ? poses.filter((p) => p.rare) : [];
  let legs = loop ? legsOf(loop.v) : [0, 0];
  let chain = build([...(loop ? [walkPose] : []), ...rares]);
  // The rare act wins: when opener, walk and rare cannot all fit, the animal plays its table without the walk.
  if (loop && sum(chain.map(minOf(sum(legs)))) > limit) {
    loop = undefined;
    legs = [0, 0];
    chain = build(rares);
  }
  const steps = schedule(poses, chain, minOf(sum(legs)), limit, rnd);
  const w = steps.find((s) => s.walk);
  const walked = loop && w ? { loop, w } : null;
  const cells = walked ? walked.loop.cells : [a.cell];
  for (const k of cells) x.taken.add(cellKey(k));
  return {
    id: a.id,
    configId: x.kind,
    rest,
    steps,
    segments: walked
      ? segmentsOf(a, walked.loop, walked.w, legs, input.horizonMs)
      : [{ state: "act", from: a.cell, to: a.cell, t0: 0, duration: input.horizonMs }],
    loop: walked ? bounds(cells) : null,
    cells,
  };
}

/** The guardian holds one pose, drawn from the day and band the map was opened at (weighted by its byBand), for the whole
 * wave and every wave after it while the map stays on screen: the pose's frames loop in place, it never switches pose. */
function pinnedPlan(input: LifeInput, kind: string, c: LifeConfig, a: AnimalSpot): AnimalPlan {
  const o = input.opened ?? { day: input.day, band: input.band };
  const w = inBand((c as { byBand?: ByBand<{ poses?: Weights }> }).byBand, o.band)?.poses;
  const still = c.poses
    .filter((p) => !p.rare && !p.walk)
    .map((p) => ({ ...p, weight: p.weight * weightOf(w, p.id) }));
  const p = pick(still, rngFromKey(`${o.day}:${o.band ?? "day"}:${kind}:pose`)());
  const step = {
    pose: p.id,
    t0: 0,
    duration: bound(input),
    frames: p.frames,
    rare: false,
    walk: false,
  };
  return {
    id: a.id,
    configId: kind,
    rest: p.frames[0] ?? 0,
    steps: [step],
    segments: [{ state: "act", from: a.cell, to: a.cell, t0: 0, duration: input.horizonMs }],
    loop: null,
    cells: [a.cell],
  };
}

export function planLife(input: LifeInput): AnimalPlan[] {
  const { day, wave } = input;
  const taken = new Set(input.animals.map((a) => cellKey(a.cell)));
  return Object.entries(input.life).flatMap(([kind, c]) => {
    const mine = input.animals.filter((a) => a.configId === kind);
    if (mine.length === 0 || !isOut(c, input, kind)) return [];
    if (isGuardian(c)) return mine.map((a) => pinnedPlan(input, kind, c, a));
    const draw = rngFromKey(`${day}:${wave}:${kind}:walkers`);
    let walkers = 1;
    for (let i = 1; i < c.perWave.max; i++) if (draw() < c.perWave.more) walkers++;
    const rareNow =
      rngFromKey(`${day}:${kind}:rare`)() < c.rare.chance &&
      Math.floor(rngFromKey(`${day}:${kind}:rarewave`)() * c.rare.window) === input.sinceMount;
    const rareId = mine.map((a) => a.id).sort()[0];
    const byBand = inBand(
      (c as { byBand?: ByBand<{ poses?: Weights; movers?: number }> }).byBand,
      input.band,
    );
    const poses =
      byBand?.poses &&
      unequal(
        c.poses.map((p) => p.id),
        byBand.poses,
      )
        ? c.poses.map((p) => ({ ...p, weight: p.weight * weightOf(byBand.poses, p.id) }))
        : c.poses;
    const x: Ctx = { input, kind, c, poses, taken };
    return mine
      .map((a) => ({ a, r: rngFromKey(`${day}:${wave}:${a.id}:order`)() }))
      .sort((p, q) => p.r - q.r)
      .map(({ a }, i) =>
        planAnimal(
          x,
          a,
          i < Math.min(walkers, byBand?.movers ?? walkers),
          rareNow && a.id === rareId,
        ),
      );
  });
}

export type RareReport = {
  id: string;
  days: number;
  wavesPerSession: number;
  sessions: number;
  rareActs: number;
  rareActsPerSession: number;
};
export function rareReport(
  id: string,
  config: LifeConfig,
  days: number,
  wavesPerSession: number,
  horizonMs: number,
): RareReport {
  // A synthetic spot: every cell open, nothing in front, the animal's own light and its stage met.
  const building = homeBuilding(config);
  const stages: Record<string, VisualStage> =
    building === undefined ? {} : { [building]: "mythic" };
  let rareActs = 0;
  for (let day = 0; day < days; day++) {
    for (let wave = 0; wave < wavesPerSession; wave++) {
      const plans = planLife({
        life: { [id]: config },
        animals: [{ id: `${id}#0`, configId: id, cell: [10, 10], rank: 0 }],
        staticOrder: [],
        light: config.light === "night" ? "night" : "day",
        stages,
        open: () => true,
        day,
        wave,
        sinceMount: wave,
        horizonMs,
      });
      if (plans.some((p) => p.steps.some((s) => s.rare))) rareActs++;
    }
  }
  return {
    id,
    days,
    wavesPerSession,
    sessions: days,
    rareActs,
    rareActsPerSession: rareActs / days,
  };
}
