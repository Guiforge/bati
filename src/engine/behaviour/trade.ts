import { type Cell, cellKey, type Grid, getCell } from "../core/grid";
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
/** Whether a figure standing on `c` would be drawn under a rank coin. */
const underCoin = (veil: Grid<Uint8Array> | undefined, c: Cell) =>
  veil !== undefined && getCell(veil, c) === VEIL_COIN;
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
  occupied: ReadonlySet<string>;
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

/** The places of a role with cells on this island: its own and, with `shared`, the common ones. */
function lieux(w: World, role: string, shared: boolean): Cell[][] {
  return weighted(w, role, shared).map((l) => l.cells);
}

/** `lieux` with each place's weight in the band (1 when the actor's `byBand` says nothing). */
function weighted(
  w: World,
  role: string,
  shared: boolean,
): { cells: Cell[]; weight: number; named: boolean }[] {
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
        (c) => !underCoin(input.veil, c),
      );
      // the campfire's cells behind its bowl put the feet under it: kept only when no open cell remains (offVeilPlaces says which places)
      // nor the cells behind and beside it, where a walker is drawn into its painting (roads/costs.ts hearthBack)
      // and never a cell a roof veils (1) or whose body a painting hides (3): a trader there would spend the wave hidden
      const open = cells.filter((c) => {
        const veiled = input.veil ? (getCell(input.veil, c) ?? 0) : 0;
        return (
          !back.has(cellKey(c)) &&
          veiled !== 1 &&
          veiled !== 3 &&
          (!offVeil.includes(p) || veiled === 0)
        );
      });
      return {
        cells: open.length > 0 ? open : cells,
        weight: weightOf(table, p),
        named: table?.[p] !== undefined,
      };
    })
    .filter((l) => l.cells.length > 0);
}

/** A role with no start takes the first free cell from a seeded start, in a seeded own place. */
function place(w: World, role: string): Cell | undefined {
  const h = rngFromKey(`${w.input.day}:init:${role}`);
  const own = lieux(w, role, false);
  const pick = own[Math.floor(h() * own.length)];
  const tries = pick ? [pick, ...lieux(w, role, true)] : lieux(w, role, true);
  return tries
    .map((cells) => {
      const begin = Math.floor(h() * cells.length);
      return cells
        .map((_, i) => cells[(begin + i) % cells.length] as Cell)
        .find((x) => !w.taken.has(cellKey(x)));
    })
    .find((c) => c);
}

/** A chatty stop in the middle of a long leg, never on a cell somebody stands on nor under a coin. */
function walkLeg(w: World, route: Route, t0: number, pace: number, stop: number) {
  const { longWalkCells } = w.content.tradeConfig();
  const mi = Math.floor((route.length - 1) / 2);
  const mid = route[mi] as Cell;
  const end = t0 + (route.length - 1) * pace;
  const free = !w.occupied.has(cellKey(mid)) && !underCoin(w.input.veil, mid);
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
function weightsByCell(places: readonly { cells: Cell[]; weight: number }[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const l of places)
    for (const c of l.cells) out.set(cellKey(c), Math.max(out.get(cellKey(c)) ?? 0, l.weight));
  return out;
}

/** One mover: wait, then walk and work for up to maxLegs legs while one fits. Null when none does. */
function planMover(w: World, role: string, start: Cell): { mover: TradeMover; end: Cell } | null {
  const { content, input, costs, taken } = w;
  const cfg = content.tradeConfig();
  const h = rngFromKey(`${input.day}:${input.wave}:${role}`);
  const style = actorsOf(content)[role]?.styles[h() < 0.5 ? 0 : 1] as string;
  const { speed, pause, stop } = (content.stylesConfig().styles as Record<string, Style>)[
    style
  ] as Style;
  const pace = Math.floor(1000 / (speed * (1 - cfg.speedJitter + h() * 2 * cfg.speedJitter)));
  const pause0 = pause[0] as number;
  const lasts = (r: Route) => (r.length - 1) * pace + (r.length - 1 > cfg.longWalkCells ? stop : 0);
  const cost = (r: Route) => r.slice(1).reduce((n, c) => n + (getCell(costs, c) ?? 0), 0);
  const delay = Math.round(h() * cfg.headStartMs);
  const ownWeighted = weighted(w, role, false);
  const ownPlaces = ownWeighted.map((l) => l.cells);
  const own = new Set(ownPlaces.flatMap((cells) => cells.map(cellKey)));
  const places = weighted(w, role, true);
  const weightAt = weightsByCell(places);
  // a shared place the band names above every own place is a goal as good as an own one; an unnamed one stays a last resort
  const ownTop = Math.max(...ownWeighted.map((l) => l.weight));
  const namedAt = weightsByCell(places.filter((l) => l.named));
  const ownGoal = (r: Route) => {
    const k = cellKey(r.at(-1) as Cell);
    return ownPlaces.length < 2 || own.has(k) || (namedAt.get(k) ?? 0) > ownTop;
  };
  const segments: TradeSegment[] = [];
  const legs: Route[] = [];
  let here = start;
  let t = 0;
  for (let leg = 0; leg < cfg.maxLegs; leg++) {
    const at = here;
    const routes = places
      .filter(({ cells }) => !cells.some((c) => cellKey(c) === cellKey(at)))
      .flatMap(({ cells }) => cells.filter((c) => !taken.has(cellKey(c))))
      .flatMap((goal) => {
        const r = astar(costs, at, goal);
        return r && t + lasts(r) + pause0 <= cfg.horizonMs ? [r] : [];
      });
    // With two places of its own, the shared ones are a last resort, and only on a first leg.
    const fits = routes.some(ownGoal) || leg > 0 ? routes.filter(ownGoal) : routes;
    // The cheapest route; a seeded nudge varies the choice.
    const scored = fits.map((r) => ({
      r,
      k: (cost(r) + h() * cfg.nudge) / (weightAt.get(cellKey(r.at(-1) as Cell)) ?? 1),
    }));
    const best = scored.reduce((m, x) => (x.k < m.k ? x : m), scored[0] ?? { r: [], k: 0 }).r;
    if (best.length === 0) break;
    const goal = best.at(-1) as Cell;
    // The first wait is a head start that shrinks to what the route leaves.
    const wait = leg === 0 ? Math.min(delay, cfg.horizonMs - t - lasts(best) - pause0) : 0;
    if (wait > 0) segments.push({ state: "act", from: at, to: at, t0: 0, durationMs: wait });
    const walked = walkLeg(w, best, t + wait, pace, stop);
    const rest = Math.min(
      Math.round(pause0 + h() * ((pause[1] as number) - pause0)),
      cfg.horizonMs - walked.fin,
    );
    segments.push(...walked.segments, {
      state: "act",
      from: goal,
      to: goal,
      t0: walked.fin,
      durationMs: rest,
      work: true,
    });
    t = walked.fin + rest;
    here = goal;
    legs.push(best);
    taken.add(cellKey(goal));
    taken.delete(cellKey(at));
  }
  return legs.length === 0 ? null : { mover: { role, style, legs, segments }, end: here };
}

export function planTrades(content: Content, input: TradeInput): TradeWave {
  const { villageLevel: level, standing, day, wave } = input;
  const roles = tradesShown(content, standing);
  // the heart's back and sides are nobody's start, goal or chatty stop (only crossed, at a price: roads/costs.ts)
  const back = hearthBack(content.mapAt(level).places.roadRank);
  const occupied = new Set([...input.inhabitants, ...input.animals, ...back].map(cellKey));
  const w: World = {
    content,
    input,
    // a resting villager's cell is closed as an animal's is: a walker crossing it walked through the seated man (round 7)
    costs: walkerCosts(content, level, islandAt(content, level, standing), [
      ...input.inhabitants,
      ...input.animals,
    ]),
    taken: new Set(occupied),
    occupied,
  };
  const ends: Record<string, Cell> = {};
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

  // The favoured trade first, the others in a plain seeded order.
  const hv = rngFromKey(`${day}:${wave}`);
  const order = roles
    .map((r) => ({ r, k: r === input.favoured ? -1 : hv() }))
    .sort((a, b) => a.k - b.k)
    .map((x) => x.r);
  const cap = Math.min(
    inBand((content.tradeConfig() as TradeCfg).byBand, input.band)?.movers ??
      content.tradeConfig().maxMovers,
    content.mapAt(level).quality[input.quality].walkersPerWave,
  );
  const movers: TradeMover[] = [];
  for (const role of order) {
    const start = ends[role];
    const plan = start && movers.length < cap ? planMover(w, role, start) : null;
    if (plan) {
      ends[role] = plan.end;
      movers.push(plan.mover);
    }
  }
  return { wave, movers, ends };
}
