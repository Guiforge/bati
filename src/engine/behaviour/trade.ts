import { type Cell, cellKey, type Grid, getCell, setCell } from "../core/grid";
import { type Point, project } from "../core/projection";
import { rngFromKey } from "../core/rng";
import { astar, type CostGrid } from "../nav/astar";
import { hearthBack, walkerCosts } from "../roads/costs";
import { islandAt } from "../scene/island";
import type { BuildingId, Content, DayBand, QualityLevel } from "../scene/types";
import { type ByBand, inBand, unequal, weightOf } from "./band";

export type TradeSegment = {
  state: "walk" | "act";
  from: Cell;
  to: Cell;
  t0: number;
  durationMs: number;
  work?: true;
};
export type TradeMover = {
  role: string;
  style: string;
  legs: readonly (readonly Cell[])[];
  segments: readonly TradeSegment[];
};
export type TradeInput = {
  villageLevel: number;
  standing: readonly BuildingId[];
  /** Previous wave's ends; a shown role missing here is placed by the day seed. */
  start: Readonly<Record<string, Cell>>;
  day: number;
  wave: number;
  quality: QualityLevel;
  /** The part of the day; absent weighs nothing. */
  band?: DayBand;
  /** An actor id. */
  favoured: string | null;
  inhabitants: readonly Cell[];
  animals: readonly Cell[];
  /** scene.veil: a cell a painting in front covers (1, 2 or 3) is never a standing spot where an open one remains; a coin's (VEIL_COIN) never one. */
  veil?: Grid<Uint8Array>;
};
/** scene.veil on a cell a rank coin is drawn over (placements veilCoins): no trader stops there, a walker still crosses. */
export const VEIL_COIN = 4;
/** scene.veil at `c`: 0 where a standing figure shows whole. */
const veilAt = (veil: Grid<Uint8Array> | undefined, c: Cell) =>
  veil ? (getCell(veil, c) ?? 0) : 0;
export type TradeWave = {
  wave: number;
  movers: readonly TradeMover[];
  ends: Readonly<Record<string, Cell>>;
};

type Actor = {
  home: string;
  places: readonly string[];
  styles: readonly string[];
  practice?: string | null;
  byBand?: ByBand<{ places?: Record<string, number> }>;
};
type TradeCfg = { byBand?: ByBand<{ movers?: number }>; offVeilPlaces?: readonly string[] };
type Style = { speed: number; pause: readonly number[]; stop: number };
type PlaceTable = Record<string, { cells: number[][]; from: number; walkTarget: boolean }>;
type Route = readonly Cell[];

const actorsOf = (content: Content): Record<string, Actor> => content.actorsConfig();

// shortcut: one remembered grid, callers ask for many places of one village in a row; a plain
// map keyed by village if two villages ever alternate.
let last: { key: string; costs: Grid } | null = null;
function walkable(content: Content, level: number, standing: readonly BuildingId[]): Grid {
  const key = `${level}:${standing.join(",")}`;
  if (last?.key !== key)
    last = { key, costs: walkerCosts(content, level, islandAt(content, level, standing), []) };
  return last.costs;
}

export function tradesShown(content: Content, standing: readonly BuildingId[]): string[] {
  const up = new Set(standing.map((id) => `building:${id}`));
  return Object.entries(actorsOf(content))
    .filter(([, a]) => up.has(a.home))
    .map(([id]) => id)
    .sort();
}

export function favouredTrade(content: Content, practice: string | null): string | null {
  const found = Object.entries(actorsOf(content)).find(
    ([, a]) => practice !== null && a.practice === practice,
  );
  return found?.[0] ?? null;
}

export function placeCells(
  content: Content,
  villageLevel: number,
  standing: readonly BuildingId[],
  place: string,
): Cell[] {
  const [kind, name = ""] = place.split(":");
  const p = (content.mapAt(villageLevel).places.cells as PlaceTable)[name];
  const open =
    kind === "building" ? standing.some((id) => id === name) : (p?.from ?? 99) <= villageLevel;
  if (!p?.walkTarget || !open) return [];
  const costs = walkable(content, villageLevel, standing);
  return p.cells
    .map((c): Cell => [c[0] as number, c[1] as number])
    .filter((c) => Number.isFinite(getCell(costs, c) ?? Number.NaN));
}

/** A route as walk segments, one per straight run, from `t0` at `pace` ms a cell. */
function walk(route: Route, t0: number, pace: number): TradeSegment[] {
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

type World = {
  content: Content;
  input: TradeInput;
  costs: CostGrid;
  taken: Set<string>;
  /** When the last planned act on a cell ends: a mover leaving a cell frees it in `taken` at once, long before that. */
  freeAt: Map<string, number>;
  /** Where each role stands as planning goes: its start until it has moved, then its end. */
  ends: Record<string, Cell>;
  /** Where each mover planned so far is, every TRACK_MS. */
  tracks: Point[][];
};

/** Whether `cell` is on one of the role's own places: a trader standing there the whole wave works at it (G8L-19). */
export function onOwnPlace(
  content: Content,
  villageLevel: number,
  standing: readonly BuildingId[],
  role: string,
  cell: Cell,
): boolean {
  return (actorsOf(content)[role]?.places ?? []).some((p) =>
    placeCells(content, villageLevel, standing, p).some(
      (c) => c[0] === cell[0] && c[1] === cell[1],
    ),
  );
}

type Place = { cells: Cell[]; spare: Cell[]; weight: number; named: boolean };

/** The places of a role with cells on this island: its own and, with `shared`, the common ones; `cells` in sight where it has some,
 * `spare` the covered ones too; each with its weight in the band (1 when the actor's `byBand` says nothing). */
function weighted(w: World, role: string, shared: boolean): Place[] {
  const { content, input } = w;
  const actor = actorsOf(content)[role];
  const all = [...(actor?.places ?? []), ...content.tradeConfig().sharedPlaces];
  const offVeil = (content.tradeConfig() as TradeCfg).offVeilPlaces ?? [];
  const names = new Set(shared ? all : (actor?.places ?? []));
  const band = inBand(actor?.byBand, input.band)?.places;
  // equal weights over every place the actor may reach are no weights: today's scores, unrounded
  const table = band && unequal(all, band) ? band : undefined;
  const back = new Set(hearthBack(content.mapAt(input.villageLevel).places.roadRank).map(cellKey));
  return [...names]
    .map((p) => {
      const cells = placeCells(content, input.villageLevel, input.standing, p).filter(
        (c) => veilAt(input.veil, c) !== VEIL_COIN,
      );
      // the campfire's cells behind its bowl put the feet under it: kept only when no open cell remains (offVeilPlaces says which places)
      // nor the cells behind and beside it, where a walker is drawn into its painting (roads/costs.ts hearthBack)
      // and never a cell a roof veils (1) or whose body a painting hides (3): a trader there would spend the wave hidden
      const open = cells.filter((c) => {
        const veiled = veilAt(input.veil, c);
        return (
          !back.has(cellKey(c)) &&
          veiled !== 1 &&
          veiled !== 3 &&
          (!offVeil.includes(p) || veiled === 0)
        );
      });
      // feet painted over (2) is last resort too: a place keeps such cells only when it has no clear one
      const clear = open.filter((c) => veilAt(input.veil, c) === 0);
      return {
        cells: clear.length > 0 ? clear : open.length > 0 ? open : cells,
        spare: open.length > 0 ? open : cells,
        weight: weightOf(table, p),
        named: table?.[p] !== undefined,
      };
    })
    .filter((l) => l.cells.length > 0);
}

/** Whether `cell` is on one of the places the role may go to. */
const onPlace = (w: World, role: string, cell: Cell) =>
  weighted(w, role, true).some((l) => hasCell(l, cell));

/** A role with no start takes the first free cell from a seeded start, in a seeded own place. */
function place(w: World, role: string): Cell | undefined {
  const h = rngFromKey(`${w.input.day}:init:${role}`);
  const own = weighted(w, role, false);
  const pick = own[Math.floor(h() * own.length)];
  const all = weighted(w, role, true);
  // in sight first: a trader nobody sends walking stands there all wave
  const places = [...(pick ? [pick] : []), ...own, ...all].map((l) => l.cells);
  const tries = [...places.map((l) => l.filter((c) => veilAt(w.input.veil, c) === 0)), ...places];
  return tries
    .map((cells) => {
      const begin = Math.floor(h() * cells.length);
      return cells
        .map((_, i) => cells[(begin + i) % cells.length] as Cell)
        .find((x) => !w.taken.has(cellKey(x)));
    })
    .find((c) => c);
}

/** A chatty stop in the middle of a long leg, never on a cell somebody stands on or still works at, nor a covered one. */
function walkLeg(w: World, route: Route, t0: number, pace: number, stop: number) {
  const { longWalkCells } = w.content.tradeConfig();
  const mi = Math.floor((route.length - 1) / 2);
  const mid = route[mi] as Cell;
  const end = t0 + (route.length - 1) * pace;
  const free =
    !w.taken.has(cellKey(mid)) &&
    t0 + mi * pace >= (w.freeAt.get(cellKey(mid)) ?? 0) &&
    veilAt(w.input.veil, mid) === 0;
  if (!(stop > 0 && route.length - 1 > longWalkCells && free))
    return { segments: walk(route, t0, pace), fin: end };
  const tm = t0 + mi * pace;
  const stand: TradeSegment = { state: "act", from: mid, to: mid, t0: tm, durationMs: stop };
  return {
    segments: [
      ...walk(route.slice(0, mi + 1), t0, pace),
      stand,
      ...walk(route.slice(mi), tm + stop, pace),
    ],
    fin: end + stop,
  };
}

/** Each cell's weight; a cell of two places keeps the larger. */
function weightsByCell(places: readonly { spare: Cell[]; weight: number }[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const l of places)
    for (const c of l.spare) out.set(cellKey(c), Math.max(out.get(cellKey(c)) ?? 0, l.weight));
  return out;
}

/** `role` has left `at`: open again unless another role stands there. */
function leave(w: World, role: string, at: Cell) {
  // shortcut: a mid-wave replan can start two traders on one cell (plan.ts cellAhead); they overlap until both
  // leave, but the cell stays shut to everybody else while one is on it
  const held = Object.entries(w.ends).some(([r, c]) => r !== role && cellKey(c) === cellKey(at));
  if (!held) w.taken.delete(cellKey(at));
}

function markBusy(w: World, segments: readonly TradeSegment[]) {
  for (const s of segments) {
    if (s.state !== "act") continue;
    const k = cellKey(s.from);
    w.freeAt.set(k, Math.max(w.freeAt.get(k) ?? 0, s.t0 + s.durationMs));
  }
}

/** How often two bodies are compared, ms, and how close their feet may come, dp: half a body (12 dp) and a margin for the sampling. */
const TRACK_MS = 100;
const BODY_GAP_DP = 8;
/** A wave runs a little past the horizon, everybody standing: tracks go this far, ms. */
const TRACK_SPAN_MS = 15000;

/** Where a mover is every TRACK_MS from the wave's start, dp; at its last cell once its segments are over. */
function trackOf(segments: readonly TradeSegment[]): Point[] {
  const out: Point[] = [];
  let i = 0;
  for (let t = 0; t <= TRACK_SPAN_MS; t += TRACK_MS) {
    while (i < segments.length - 1 && t >= (segments[i + 1] as TradeSegment).t0) i++;
    const s = segments[i] as TradeSegment;
    const u = Math.min(1, (t - s.t0) / s.durationMs);
    out.push(
      project([s.from[0] + (s.to[0] - s.from[0]) * u, s.from[1] + (s.to[1] - s.from[1]) * u]),
    );
  }
  return out;
}

/** Whether a mover with these segments, standing on at the last one's cell, ever walks through one planned before it. */
function meets(w: World, segments: readonly TradeSegment[]): boolean {
  if (w.tracks.length === 0) return false;
  const mine = trackOf(segments);
  return w.tracks.some((other) =>
    mine.some(([x, y], i) => {
      const [ox, oy] = other[i] as Point;
      return Math.hypot(x - ox, y - oy) < BODY_GAP_DP;
    }),
  );
}

/** A trip shorter than this, in cells, reads as a hesitation: last resort. */
export const TRIP_CELLS = 2;

/** `clear`: it stops in sight. `far`: TRIP_CELLS or more. */
type Trip = { route: Route; way: boolean; clear: boolean; far: boolean };
/** Where a trip goes: to a place of the role's (or as good), some way to one it does not reach this wave, or to a shared one. */
type Kind = "own" | "way" | "shared";
type Tier = readonly [Kind, (x: Trip) => boolean];
const seen = (x: Trip) => x.clear && x.far;
const any = () => true;
/** What a mover looks for, best first: a trip that is seen, to its own places before the shared ones. */
const inSight: Tier[] = [
  ["own", seen],
  ["way", any],
  ["shared", seen],
];
/** The favoured goes whatever its trip: a place of its own behind a roof comes before a shared one. */
const anyTrip: Tier[] = [
  ["own", (x) => x.clear && x.far],
  ["own", (x) => x.far],
  ["way", any],
  ["own", any],
  ["shared", any],
];

const hasCell = (l: Place, cell: Cell) => l.spare.some((c) => cellKey(c) === cellKey(cell));

/** What holds for a mover all its wave: how it walks and where it may go. */
type Walker = {
  start: Cell;
  pace: number;
  pause: readonly [number, number];
  stop: number;
  places: Place[];
  isOwn: (goal: Cell) => boolean;
  weightAt: Map<string, number>;
  /** The far places it may set out for, its own first, the heaviest in the band of each. */
  headings: Place[];
  /** Its own places with a cell in sight. */
  lit: Place[];
  costs: CostGrid;
};

const bareAt = (w: World, c: Cell) => veilAt(w.input.veil, c) === 0;
const ms = (w: World, x: Walker, cells: number) =>
  cells * x.pace + (cells > w.content.tradeConfig().longWalkCells ? x.stop : 0);

function walkerOf(w: World, role: string, start: Cell, style: Style, pace: number): Walker {
  // nobody walks through a trader who stands: the others' cells are shut, the mover's own aside
  const costs: CostGrid = { ...w.costs, data: w.costs.data.slice() };
  for (const [r, c] of Object.entries(w.ends))
    if (r !== role && cellKey(c) !== cellKey(start)) setCell(costs, c, Number.POSITIVE_INFINITY);
  const mine = weighted(w, role, false);
  const own = new Set(mine.flatMap((l) => l.spare.map(cellKey)));
  const places = weighted(w, role, true);
  // a shared place the band names above every own place is a goal as good as an own one; an unnamed one stays a last resort
  const ownTop = Math.max(...mine.map((l) => l.weight));
  const namedAt = weightsByCell(places.filter((l) => l.named));
  const lit = mine.filter((l) => l.cells.some((c) => bareAt(w, c)));
  const far = (ls: Place[]) =>
    ls.filter((l) => !hasCell(l, start)).sort((a, b) => b.weight - a.weight);
  return {
    start,
    pace,
    pause: [style.pause[0] as number, style.pause[1] as number],
    stop: style.stop,
    places,
    isOwn: (goal) => {
      const k = cellKey(goal);
      return mine.length < 2 || own.has(k) || (namedAt.get(k) ?? 0) > ownTop;
    },
    weightAt: weightsByCell(places),
    headings: [...new Set([mine, places].flatMap(far))],
    lit,
    costs,
  };
}

function tripOf(w: World, route: Route, way: boolean): Trip {
  const goal = route.at(-1) as Cell;
  return {
    route,
    way,
    clear: bareAt(w, goal),
    far: route.length > TRIP_CELLS,
  };
}

const apart = (a: Cell, b: Cell) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);

/** The trips from `at` to its own places, or to the others, that fit in `left` ms, setting out at `t`. */
function tripsTo(w: World, x: Walker, at: Cell, t: number, left: number, own: boolean): Trip[] {
  const open = x.places
    .filter((l) => !hasCell(l, at))
    .flatMap((l) => l.spare.filter((c) => !w.taken.has(cellKey(c)) && x.isOwn(c) === own));
  const goals = new Map(open.map((c) => [cellKey(c), c]));
  return [...goals.values()].flatMap((goal) => {
    if (ms(w, x, apart(at, goal)) > left) return [];
    const r = astar(x.costs, at, goal);
    if (!r || ms(w, x, r.length - 1) > left) return [];
    // no arrival while an earlier mover still acts there
    const free = w.freeAt.get(cellKey(goal));
    return free === undefined || walkLeg(w, r, t, x.pace, x.stop).fin >= free
      ? [tripOf(w, r, false)]
      : [];
  });
}

/** Towards a place too far for this wave, full, or with nowhere in sight to stand: as much of the road as fits, up to a cell in sight. */
function wayTo(w: World, x: Walker, at: Cell, left: number, place: Place): Trip | null {
  const near = place.spare
    .filter((c) => apart(at, c) > 0)
    .sort((a, b) => apart(at, a) - apart(at, b));
  const free = near.filter((c) => !w.taken.has(cellKey(c)));
  const goal = free.find((c) => bareAt(w, c)) ?? free[0] ?? near[0];
  if (!goal) return null;
  // somebody stands on the goal of a full place: its cell is shut
  const shut = getCell(x.costs, goal) as number;
  setCell(x.costs, goal, 1);
  const whole = astar(x.costs, at, goal) ?? [];
  setCell(x.costs, goal, shut);
  // tripsTo has it
  if (free.length > 0 && bareAt(w, goal) && ms(w, x, whole.length - 1) <= left) return null;
  const last = whole.findLastIndex(
    (c, i) => ms(w, x, i) <= left && !w.taken.has(cellKey(c)) && bareAt(w, c),
  );
  const part = last > 0 ? tripOf(w, whole.slice(0, last + 1), true) : null;
  // a road behind the roofs shows nobody walking
  const shown = part?.route
    .slice(1)
    .filter((c) => [0, VEIL_COIN].includes(veilAt(w.input.veil, c)));
  return shown && shown.length >= TRIP_CELLS ? part : null;
}

/** The trips from `at`, best first: by tier, then the cheapest route; a seeded nudge varies the choice. A kind is worked
 * out when a tier asks for it: most movers go to the first place of their own they are offered. */
function* ranked(
  w: World,
  x: Walker,
  at: Cell,
  t: number,
  left: number,
  tiers: readonly Tier[],
  h: () => number,
): Generator<Trip> {
  const cost = (y: Trip) => y.route.slice(1).reduce((n, c) => n + (getCell(x.costs, c) ?? 0), 0);
  const { nudge } = w.content.tradeConfig();
  const weightOfCell = (c: Cell) => x.weightAt.get(cellKey(c));
  const score = (y: Trip) => (cost(y) + h() * nudge) / (weightOfCell(y.route.at(-1) as Cell) ?? 1);
  // a place n times heavier in the band is left for this one once in n
  const drawn = (weight: number) => h() * (weightOfCell(at) ?? 0) < weight;
  const found = new Map<Kind, Trip[]>();
  const tripsOf = (kind: Kind): Trip[] => {
    const known = found.get(kind);
    if (known) return known;
    const trips =
      kind === "way"
        ? firstWay(
            w,
            x,
            at,
            left,
            x.headings.filter((l) => drawn(l.weight)),
          )
        : tripsTo(w, x, at, t, left, kind === "own").filter((y) =>
            drawn(weightOfCell(y.route.at(-1) as Cell) ?? 1),
          );
    const sorted = trips
      .map((y) => ({ y, k: score(y) }))
      .sort((a, b) => a.k - b.k)
      .map(({ y }) => y);
    found.set(kind, sorted);
    return sorted;
  };
  for (const [kind, good] of tiers) yield* tripsOf(kind).filter(good);
}

function firstWay(w: World, x: Walker, at: Cell, left: number, headings: readonly Place[]): Trip[] {
  // no time left for the shortest trip
  if (ms(w, x, TRIP_CELLS) > left) return [];
  for (const l of headings) {
    const way = wayTo(w, x, at, left, l);
    if (way) return [way];
  }
  return [];
}

/** The segments with one more leg: `wait` longer where it stands, the walk, then `rest` at its end. */
function withLeg(
  w: World,
  x: Walker,
  before: readonly TradeSegment[],
  trip: Trip,
  wait: number,
  rest: number,
): TradeSegment[] {
  const [at, goal] = [trip.route[0] as Cell, trip.route.at(-1) as Cell];
  const last = before.at(-1);
  const t = last ? last.t0 + last.durationMs : 0;
  const walked = walkLeg(w, trip.route, t + wait, x.pace, x.stop);
  const stand: TradeSegment[] = last
    ? [...before.slice(0, -1), { ...last, durationMs: last.durationMs + wait }]
    : [{ state: "act", from: at, to: at, t0: 0, durationMs: wait }];
  return [
    ...stand.filter((s) => s.durationMs > 0),
    ...walked.segments,
    {
      state: "act",
      from: goal,
      to: goal,
      t0: walked.fin,
      durationMs: Math.min(rest, w.content.tradeConfig().horizonMs - walked.fin),
      ...(trip.way ? {} : { work: true as const }),
    },
  ];
}

/** The first of `trips` on which it meets nobody, after `delay` ms or what the route leaves of it. */
function setOut(
  w: World,
  x: Walker,
  before: readonly TradeSegment[],
  trips: Iterable<Trip>,
  rest: number,
  delay: number,
): { trip: Trip; segments: TradeSegment[] } | null {
  const last = before.at(-1);
  const left =
    w.content.tradeConfig().horizonMs - (last ? last.t0 + last.durationMs : 0) - x.pause[0];
  for (const trip of trips) {
    const wait = Math.min(delay, left - ms(w, x, trip.route.length - 1));
    const segments = withLeg(w, x, before, trip, wait, rest);
    if (!meets(w, segments)) return { trip, segments };
  }
  return null;
}

/** One mover: wait, then walk and work for up to maxLegs legs while one fits. Null when none does. */
function planMover(
  w: World,
  role: string,
  start: Cell,
  first: readonly Tier[],
): { mover: TradeMover; end: Cell } | null {
  const { content, input } = w;
  const cfg = content.tradeConfig();
  const h = rngFromKey(`${input.day}:${input.wave}:${role}`);
  const name = actorsOf(content)[role]?.styles[h() < 0.5 ? 0 : 1] as string;
  const style = (content.stylesConfig().styles as Record<string, Style>)[name] as Style;
  const pace = Math.floor(1000 / (style.speed * (1 - cfg.speedJitter + h() * 2 * cfg.speedJitter)));
  const x = walkerOf(w, role, start, style, pace);
  const [pause0, pause1] = x.pause;
  const delay = Math.round(h() * cfg.headStartMs);
  // no place of its own to be seen at but the one it stands on: a shared one, rather than behind a roof
  const away = x.lit.every((l) => hasCell(l, start));
  let segments: TradeSegment[] = [];
  const legs: Route[] = [];
  let here = start;
  for (let leg = 0; leg < cfg.maxLegs; leg++) {
    const at = here;
    const last = segments.at(-1);
    const t = last ? last.t0 + last.durationMs : 0;
    const left = cfg.horizonMs - t - pause0;
    const rest = Math.round(pause0 + h() * (pause1 - pause0));
    const tiers = leg > 0 ? inSight : [...(away ? inSight : []), ...first];
    // the first wait is a head start
    const next = setOut(
      w,
      x,
      segments,
      ranked(w, x, at, t, left, tiers, h),
      rest,
      leg === 0 ? delay : 0,
    );
    if (!next) break;
    segments = next.segments;
    legs.push(next.trip.route);
    here = next.trip.route.at(-1) as Cell;
    w.taken.add(cellKey(here));
    leave(w, role, at);
  }
  markBusy(w, segments);
  return legs.length === 0 ? null : { mover: { role, style: name, legs, segments }, end: here };
}

export function planTrades(content: Content, input: TradeInput): TradeWave {
  const { villageLevel: level, standing, day, wave } = input;
  const roles = tradesShown(content, standing);
  // the heart's back and sides are nobody's start, goal or chatty stop (only crossed, at a price: roads/costs.ts)
  const back = hearthBack(content.mapAt(level).places.roadRank);
  const occupied = new Set([...input.inhabitants, ...input.animals, ...back].map(cellKey));
  const ends: Record<string, Cell> = {};
  const w: World = {
    content,
    input,
    // a resting villager's cell is closed as an animal's is: a walker crossing it walked through the seated man (round 7)
    costs: walkerCosts(content, level, islandAt(content, level, standing), [
      ...input.inhabitants,
      ...input.animals,
    ]),
    taken: new Set(occupied),
    freeAt: new Map(),
    tracks: [],
    ends,
  };
  for (const role of roles) {
    const s = input.start[role];
    if (s) {
      ends[role] = s;
      w.taken.add(cellKey(s));
    }
  }
  for (const role of roles) {
    const c = ends[role] ? undefined : place(w, role);
    if (c) {
      ends[role] = c;
      w.taken.add(cellKey(c));
    }
  }

  // The favoured trade first. Then who is on the road, who is drawn, and only then who is not (plan.ts rests): a trader
  // who stops where another figure rests is taken off, in plain sight. A seeded order within each.
  const turnOf = (r: string) => {
    const s = input.start[r];
    if (r === input.favoured) return -1;
    return !s ? 2 : onPlace(w, r, s) ? 1 : 0;
  };
  const hv = rngFromKey(`${day}:${wave}`);
  const order = roles
    .map((r) => ({ r, k: turnOf(r) + hv() }))
    .sort((a, b) => a.k - b.k)
    .map((x) => x.r);
  const cap = Math.min(
    inBand((content.tradeConfig() as TradeCfg).byBand, input.band)?.movers ??
      content.tradeConfig().maxMovers,
    content.mapAt(level).quality[input.quality].walkersPerWave,
  );
  const movers: TradeMover[] = [];
  const send = (role: string, tiers: readonly Tier[]) => {
    const start = ends[role];
    if (!start || movers.length >= cap || movers.some((m) => m.role === role)) return;
    const plan = planMover(w, role, start, tiers);
    if (!plan) return;
    ends[role] = plan.end;
    w.tracks.push(trackOf(plan.mover.segments));
    movers.push(plan.mover);
  };
  if (input.favoured !== null) send(input.favoured, anyTrip);
  for (const role of order) send(role, inSight);
  return { wave, movers, ends };
}
