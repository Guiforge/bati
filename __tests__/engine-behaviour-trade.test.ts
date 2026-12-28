/** @jest-environment node */

import assert from "node:assert/strict";
import * as content from "@/content/village/generated/index.node";
import {
  favouredTrade,
  placeCells,
  planTrades,
  TRIP_CELLS,
  type TradeInput,
  type TradeMover,
  type TradeSegment,
  type TradeWave,
  tradesShown,
} from "@/src/engine/behaviour/trade";
import { type Cell, cellKey, forEachCell, getCell, setCell } from "@/src/engine/core/grid";
import { type Point, project } from "@/src/engine/core/projection";
import { rngFromKey } from "@/src/engine/core/rng";
import { astar } from "@/src/engine/nav/astar";
import { hearthBack, walkerCosts } from "@/src/engine/roads/costs";
import { islandAt } from "@/src/engine/scene/island";
import type { BuildingId, QualityLevel } from "@/src/engine/scene/types";
import { walkingContent } from "./helpers/walkingContent";

const trade = content.tradeConfig();
const styles = content.stylesConfig().styles as unknown as Record<
  string,
  { speed: number; pause: readonly number[]; stop: number }
>;
const actors = content.actorsConfig() as unknown as Record<
  string,
  { places: readonly string[]; styles: readonly string[] }
>;
const ids = Object.keys(content.mapAt(12).layout.steps) as BuildingId[];
// G8L-19c: the planner's rules on the content with G8L-19b's walker counts (the shipped one walks nobody)
const walking = walkingContent(content);
const qualities: QualityLevel[] = ["lite", "standard", "rich"];
const cap = (q: QualityLevel) =>
  Math.min(trade.maxMovers, walking.mapAt(1).quality[q].walkersPerWave);

type Trial = { input: TradeInput; wave: TradeWave; costs: ReturnType<typeof walkerCosts> };

function build(i: number): Trial {
  const rng = rngFromKey(`trade-${i}`);
  const level = 1 + Math.floor(rng() * 12);
  const { layout } = content.mapAt(level);
  const standing = ids.filter((id) => (layout.steps[id] ?? 99) <= level && rng() < 0.7);
  const island = islandAt(content, level, standing);
  const open: Cell[] = [];
  forEachCell(walkerCosts(content, level, island, []), (c, v) => {
    if (Number.isFinite(v)) open.push(c);
  });
  const pick = (n: number) =>
    Array.from({ length: n }, () => open[Math.floor(rng() * open.length)] as Cell);
  const shown = tradesShown(content, standing);
  const base: TradeInput = {
    villageLevel: level,
    standing,
    start: {},
    day: Math.floor(rng() * 400),
    wave: 1 + Math.floor(rng() * 5),
    quality: qualities[Math.floor(rng() * 3)] ?? "rich",
    favoured: rng() < 0.5 ? (shown[Math.floor(rng() * shown.length)] ?? null) : null,
    inhabitants: pick(3),
    animals: pick(2),
  };
  const prev = planTrades(walking, { ...base, wave: base.wave - 1 });
  const input = rng() < 0.5 ? base : { ...base, start: prev.ends };
  return {
    input,
    wave: planTrades(walking, input),
    // planTrades closes a resting villager's cell as an animal's (a walker crossed the seated man, round 7)
    costs: walkerCosts(content, level, island, [...input.inhabitants, ...input.animals]),
  };
}

let memo: Trial[] | null = null;
const trials = (): Trial[] => {
  memo ??= Array.from({ length: 1000 }, (_, i) => build(i));
  return memo;
};

const places = (t: Trial, role: string): Cell[] => {
  const a = actors[role];
  assert(a);
  return [...a.places, ...trade.sharedPlaces].flatMap((p) =>
    placeCells(content, t.input.villageLevel, t.input.standing, p),
  );
};

/** t.costs as `m` is planned on them: every other trader's cell shut, whoever stands on its own start aside. */
function costsFor(t: Trial, m: TradeMover): ReturnType<typeof walkerCosts> {
  const costs = { ...t.costs, data: t.costs.data.slice() };
  const k = t.wave.movers.indexOf(m);
  const startOf = new Map(t.wave.movers.slice(k + 1).map((o) => [o.role, o.legs[0]?.[0] as Cell]));
  const start = cellKey(m.legs[0]?.[0] as Cell);
  for (const [role, c] of Object.entries(t.wave.ends)) {
    const at = startOf.get(role) ?? c;
    if (role !== m.role && cellKey(at) !== start) setCell(costs, at, Number.POSITIVE_INFINITY);
  }
  return costs;
}
/** A leg that ends on the road: nobody works there. */
function isWay(m: TradeMover, leg: readonly Cell[]): boolean {
  // the stops at the legs' ends, in order: a chat is on the way, never at its end
  const goals = m.legs.map((l) => cellKey(l.at(-1) as Cell));
  const stops = m.segments.filter((s, i) => {
    if (s.state !== "act" || i === 0 || cellKey(s.from) !== goals[0]) return false;
    goals.shift();
    return true;
  });
  return !stops[m.legs.indexOf(leg)]?.work;
}

const costOf = (t: Trial, r: readonly Cell[]) =>
  r.slice(1).reduce((n, c) => n + (getCell(t.costs, c) ?? 0), 0);

const placeKeys = (t: Trial, ps: readonly string[]) =>
  ps.flatMap((p) => placeCells(content, t.input.villageLevel, t.input.standing, p));

/** The keys of the cells of the actor's own place that contains `cell`. */
const placeAt = (t: Trial, role: string, cell: Cell): Set<string> =>
  new Set(
    (actors[role]?.places ?? []).flatMap((p) => {
      const cs = placeKeys(t, [p]);
      return cs.some((c) => cellKey(c) === cellKey(cell)) ? cs.map(cellKey) : [];
    }),
  );

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one flat list of rules
function legProblems(i: number, t: Trial, m: TradeMover): unknown[] {
  const bad: unknown[] = [];
  const s0 = t.input.start[m.role];
  if (m.legs.length < 1 || m.legs.length > trade.maxLegs)
    bad.push([i, m.role, "legs", m.legs.length]);
  if (s0 && cellKey(m.legs[0]?.[0] ?? [NaN, NaN]) !== cellKey(s0)) bad.push([i, m.role, "start"]);
  const costs = costsFor(t, m);
  for (const leg of m.legs) {
    if (isWay(m, leg)) continue;
    const r = astar(costs, leg[0] as Cell, leg.at(-1) as Cell);
    if (JSON.stringify(r) !== JSON.stringify(leg)) bad.push([i, m.role, "route"]);
  }
  let clock = 0;
  for (const s of m.segments) {
    if (s.t0 !== clock) bad.push([i, m.role, "gap", s.t0, clock]);
    clock += s.durationMs;
    if (s.state === "act" && cellKey(s.from) !== cellKey(s.to)) bad.push([i, m.role, "act moves"]);
  }
  if (clock > trade.horizonMs) bad.push([i, m.role, "horizon", clock]);
  return bad;
}

/** Where somebody who does `segments` is at `at`, dp. */
function bodyAt(segments: readonly TradeSegment[], at: number): Point {
  const s = segments.findLast((x) => x.t0 <= at) ?? (segments[0] as TradeSegment);
  const u = Math.max(0, Math.min(1, (at - s.t0) / s.durationMs));
  return project([s.from[0] + (s.to[0] - s.from[0]) * u, s.from[1] + (s.to[1] - s.from[1]) * u]);
}
/** Whether two of them come closer than `dp` in the wave. */
const meet = (a: readonly TradeSegment[], b: readonly TradeSegment[], dp: number, from = 0) => {
  for (let at = from; at <= 15000; at += 100) {
    const [p, q] = [bodyAt(a, at), bodyAt(b, at)];
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) < dp) return true;
  }
  return false;
};

/** Whether a walk of `r` set out at `t0` meets none of the `earlier` movers. */
function meetsNobody(
  r: Cell[],
  t0: number,
  pace: number,
  chat: number,
  earlier: readonly TradeMover[],
): boolean {
  const stop = (c: Cell, at: number, ms: number): TradeSegment => ({
    state: "act",
    from: c,
    to: c,
    t0: at,
    durationMs: ms,
  });
  const mid = Math.floor((r.length - 1) / 2);
  let at = t0;
  const segments: TradeSegment[] = at > 0 ? [stop(r[0] as Cell, 0, at)] : [];
  for (let k = 0; k < r.length - 1; k++) {
    if (k === mid && chat > 0) {
      segments.push(stop(r[k] as Cell, at, chat));
      at += chat;
    }
    segments.push({
      state: "walk",
      from: r[k] as Cell,
      to: r[k + 1] as Cell,
      t0: at,
      durationMs: pace,
    });
    at += pace;
  }
  segments.push(stop(r.at(-1) as Cell, at, 20000));
  return earlier.every((o) => !meet(o.segments, segments, 8, t0));
}

/** Why a leg that ends on the road is wrong: it must be the start of the route to a place that is too far or full. */
function wayProblem(t: Trial, m: TradeMover, leg: Cell[], at: number, pace: number): string | null {
  if (leg.length <= TRIP_CELLS) return "way too short";
  const costs = costsFor(t, m);
  const style = styles[m.style];
  assert(style);
  const { taken } = heldWhile(t, m);
  const heads = places(t, m.role).some((c) => {
    const open = { ...costs, data: costs.data.slice() };
    setCell(open, c, 1);
    const r = astar(open, leg[0] as Cell, c);
    const n = (r?.length ?? 1) - 1;
    const late = at + n * pace + (style.pause[0] ?? 0) > trade.horizonMs;
    const long = late || (n > trade.longWalkCells && style.stop > 0);
    return (
      r !== null &&
      (long || taken.has(cellKey(c))) &&
      `${r.slice(0, leg.length).join(" ")}` === leg.join(" ")
    );
  });
  return heads ? null : "way to nowhere";
}

/** What planTrades holds shut while it plans `m`, and until when an earlier mover acts on a cell. */
function heldWhile(t: Trial, m: TradeMover) {
  // earlier movers at their ends, later ones at their starts
  const k = t.wave.movers.indexOf(m);
  const startOf = new Map(t.wave.movers.slice(k + 1).map((o) => [o.role, o.legs[0]?.[0] as Cell]));
  const taken = new Set(
    [
      ...t.input.inhabitants,
      ...t.input.animals,
      // the heart's back is nobody's stop, a chat's included
      ...hearthBack(content.mapAt(t.input.villageLevel).places.roadRank),
      ...Object.entries(t.wave.ends).flatMap(([role, c]) =>
        role === m.role ? [] : [startOf.get(role) ?? c],
      ),
    ].map(cellKey),
  );
  const busy = new Map<string, number>();
  for (const s of t.wave.movers.slice(0, k).flatMap((o) => o.segments))
    if (s.state === "act")
      busy.set(cellKey(s.from), Math.max(busy.get(cellKey(s.from)) ?? 0, s.t0 + s.durationMs));
  return { taken, busy };
}

/** When planTrades says a route from `t0` ends: its chatty stop only on a free middle cell. */
function arrivalAt(
  r: Cell[],
  t0: number,
  pace: number,
  stop: number,
  taken: Set<string>,
  busy: Map<string, number>,
): number {
  const mi = Math.floor((r.length - 1) / 2);
  const mid = cellKey(r[mi] as Cell);
  const chats =
    r.length - 1 > trade.longWalkCells && !taken.has(mid) && t0 + mi * pace >= (busy.get(mid) ?? 0);
  return t0 + (r.length - 1) * pace + (chats ? stop : 0);
}

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one flat list of rules
function targetProblems(i: number, t: Trial, m: TradeMover): unknown[] {
  const bad: unknown[] = [];
  const style = styles[m.style];
  assert(style);
  const own = placeKeys(t, actors[m.role]?.places ?? []);
  const allowed = new Set([...own, ...placeKeys(t, trade.sharedPlaces)].map(cellKey));
  const { taken, busy } = heldWhile(t, m);
  const walks = m.segments.filter((s) => s.state === "walk");
  // G8L-19c: a leg's first walk is the first one from its start cell after the previous leg's: a mover that comes back
  // to its start (forge, armory, forge) read the first leg's clock for its last leg, long before it
  let after = -1;
  for (const [n, leg] of m.legs.entries()) {
    const goal = leg.at(-1) as Cell;
    const first = walks.find((s) => s.t0 > after && cellKey(s.from) === cellKey(leg[0] as Cell));
    after = first ? first.t0 : after;
    if (!first) continue;
    const pace =
      first.durationMs /
      Math.max(1, Math.abs(first.to[0] - first.from[0]) + Math.abs(first.to[1] - first.from[1]));
    if (isWay(m, leg)) {
      const why = wayProblem(t, m, leg as Cell[], n === 0 ? 0 : first.t0, pace);
      if (why) bad.push([i, m.role, why, goal]);
      continue;
    }
    if (!allowed.has(cellKey(goal))) bad.push([i, m.role, "target", goal]);
    if (!own.some((c) => cellKey(c) === cellKey(goal))) continue;
    const here = placeAt(t, m.role, leg[0] as Cell);
    // no arrival while an earlier mover still acts there; a first leg is chosen before its head start is waited
    const at = n === 0 ? 0 : first.t0;
    const arrival = (r: Cell[]) => arrivalAt(r, at, pace, style.stop, taken, busy);
    const chatsOn = (r: Cell[]) => (arrival(r) > at + (r.length - 1) * pace ? style.stop : 0);
    const fits = (r: Cell[]) =>
      arrival(r) >= (busy.get(cellKey(r.at(-1) as Cell)) ?? 0) &&
      first.t0 +
        (r.length - 1) * pace +
        (r.length - 1 > trade.longWalkCells ? style.stop : 0) +
        (style.pause[0] ?? 0) <=
        trade.horizonMs;
    // planTrades keeps the heart's back out of a place's cells while another remains (trade.ts weighted, hearthBack)
    const back = new Set(
      hearthBack(content.mapAt(t.input.villageLevel).places.roadRank).map(cellKey),
    );
    const costs = costsFor(t, m);
    const earlier = t.wave.movers.slice(0, t.wave.movers.indexOf(m));
    const others = own
      .filter(
        (c) =>
          !back.has(cellKey(c)) &&
          !here.has(cellKey(c)) &&
          (!taken.has(cellKey(c)) || cellKey(c) === cellKey(goal)),
      )
      .map((c) => astar(costs, leg[0] as Cell, c))
      .filter((r): r is Cell[] => r !== null && fits(r))
      .filter((r) => meetsNobody(r, first.t0, pace, chatsOn(r), earlier));
    // a trip of one cell is a last resort
    if (leg.length <= TRIP_CELLS && others.some((r) => r.length > TRIP_CELLS))
      bad.push([i, m.role, "short", leg.length]);
    const best = Math.min(
      ...others
        .filter((r) => r.length > TRIP_CELLS || leg.length <= TRIP_CELLS)
        .map((r) => costOf(t, r)),
    );
    if (costOf(t, leg) > best + trade.nudge) bad.push([i, m.role, "cost", costOf(t, leg), best]);
  }
  return bad;
}

function endProblems(i: number, t: Trial): unknown[] {
  const bad: unknown[] = [];
  const shown = tradesShown(content, t.input.standing);
  if (JSON.stringify(Object.keys(t.wave.ends).sort()) !== JSON.stringify(shown))
    bad.push([i, "keys"]);
  const cells = Object.values(t.wave.ends).map(cellKey);
  if (new Set(cells).size !== cells.length) bad.push([i, "shared end"]);
  const nope = new Set([...t.input.inhabitants, ...t.input.animals].map(cellKey));
  const moved = new Set(t.wave.movers.map((m) => m.role));
  // a role that did not move keeps a start the caller chose
  for (const [role, c] of Object.entries(t.wave.ends))
    if ((moved.has(role) || !t.input.start[role]) && nope.has(cellKey(c)))
      bad.push([i, role, "end"]);
  for (const m of t.wave.movers)
    for (const s of m.segments)
      if (s.state === "act" && nope.has(cellKey(s.from))) bad.push([i, m.role, "act"]);
  return bad;
}

/** Pairs of traders acting on one cell at the same time. */
function actClashes(w: TradeWave): unknown[][] {
  const moved = new Set(w.movers.map((m) => m.role));
  const acts = [
    ...w.movers.flatMap((m) =>
      m.segments.filter((s) => s.state === "act").map((s) => ({ role: m.role, ...s })),
    ),
    // a trader who does not move stands on its end the whole wave
    ...Object.entries(w.ends)
      .filter(([role]) => !moved.has(role))
      .map(([role, c]) => ({ role, from: c, t0: 0, durationMs: trade.horizonMs })),
  ];
  return acts.flatMap((a, i) =>
    acts.slice(i + 1).flatMap((b) => {
      const overlap = Math.min(a.t0 + a.durationMs, b.t0 + b.durationMs) - Math.max(a.t0, b.t0);
      return a.role !== b.role && cellKey(a.from) === cellKey(b.from) && overlap > 0
        ? [[a.role, b.role, a.from, overlap]]
        : [];
    }),
  );
}

type Doing = Pick<TradeMover, "role" | "segments">;
/** Every two traders of a wave, each with what it does; one who does not move stands on its end. */
function pairsOf(w: TradeWave): [Doing, Doing][] {
  const bodies = Object.entries(w.ends).map(
    ([role, at]): Doing => ({
      role,
      segments: w.movers.find((m) => m.role === role)?.segments ?? [
        { state: "act", from: at, to: at, t0: 0, durationMs: trade.horizonMs },
      ],
    }),
  );
  return bodies.flatMap((a, k) => bodies.slice(k + 1).map((b): [Doing, Doing] => [a, b]));
}
const fullVillage = (level: number, o: Pick<TradeInput, "start" | "wave">): TradeInput => ({
  villageLevel: level,
  standing: ids.filter((id) => (content.mapAt(level).layout.steps[id] ?? 99) <= level),
  day: 4,
  quality: "rich",
  favoured: o.wave % 2 ? "smith" : null,
  inhabitants: [],
  animals: [],
  ...o,
});

describe("tradesShown, favouredTrade, placeCells", () => {
  test("a trade appears only when its home building stands, sorted by id", () => {
    expect(tradesShown(content, [])).toEqual([]);
    expect(tradesShown(content, ["forge"])).toEqual(["smith"]);
    expect(tradesShown(content, ["watchtower", "forge", "farm", "campfire"])).toEqual([
      "farmer",
      "minstrel",
      "smith",
      "watcher",
    ]);
    expect(tradesShown(content, ids)).toEqual(Object.keys(actors).sort());
  });

  test("the favoured trade is the one whose practice matches, else null", () => {
    expect(favouredTrade(content, "strength")).toBe("smith");
    expect(favouredTrade(content, "yoga")).toBe("herbalist");
    expect(favouredTrade(content, "ride")).toBe("farmer");
    expect(favouredTrade(content, null)).toBeNull();
    expect(favouredTrade(content, "no-such-practice")).toBeNull();
  });

  test("a building place is its walkable cells when it stands, else empty", () => {
    const all = content.mapAt(12).places.cells;
    const costs = walkerCosts(content, 12, islandAt(content, 12, ids), []);
    const want = (all.forge?.cells ?? []).filter((c) =>
      Number.isFinite(getCell(costs, c as Cell) ?? Number.NaN),
    );
    expect(want.length).toBeGreaterThan(0);
    expect(placeCells(content, 12, ids, "building:forge")).toEqual(want);
    expect(placeCells(content, 12, [], "building:forge")).toEqual([]);
    expect(placeCells(content, 12, ids, "building:archery_range")).toEqual([]);
  });

  test("a named place opens at its level", () => {
    const all = content.mapAt(12).places.cells as Record<
      string,
      { cells: number[][]; from: number; walkTarget: boolean }
    >;
    const late = Object.entries(all).find(
      ([k, p]) => p.walkTarget && p.from > 1 && p.cells.length && !k.startsWith("x"),
    );
    assert(late);
    const [name, p] = late;
    expect(placeCells(content, p.from - 1, [], `place:${name}`)).toEqual([]);
    expect(placeCells(content, 12, ids, `place:${name}`).length).toBeGreaterThan(0);
  });
});

describe("planTrades", () => {
  test("the same input plans the same wave", () => {
    for (let i = 0; i < 1000; i += 10) {
      const t = trials()[i];
      assert(t);
      expect(planTrades(walking, t.input)).toEqual(t.wave);
    }
  });

  test("movers stay under the cap, are distinct shown roles, and eight move at rich", () => {
    for (const [i, t] of trials().entries()) {
      const roles = t.wave.movers.map((m) => m.role);
      const shown = tradesShown(content, t.input.standing);
      expect([i, roles.length <= cap(t.input.quality)]).toEqual([i, true]);
      expect(new Set(roles).size).toBe(roles.length);
      expect(roles.every((r) => shown.includes(r))).toBe(true);
    }
    expect(cap("rich")).toBe(8); // G8L-19b: 8 walk a wave at rich (4 before)
    // G8L-49: the walkers are back in the shipped content, 2 on lite, 3 on standard, 4 on rich
    const shipped = { lite: 2, standard: 3, rich: 4 } as const;
    for (const q of qualities) expect(content.mapAt(12).quality[q].walkersPerWave).toBe(shipped[q]);
    const standing = ids;
    let most = 0;
    for (let wave = 0; wave < 200; wave++) {
      const w = planTrades(walking, {
        villageLevel: 12,
        standing,
        start: {},
        day: 3,
        wave,
        quality: "rich",
        favoured: null,
        inhabitants: [],
        animals: [],
      });
      most = Math.max(most, w.movers.length);
    }
    expect(most).toBe(8);
  });

  test("legs are the A* routes, chained under maxLegs, inside the horizon", () => {
    const bad: unknown[] = [];
    let chained = 0;
    for (const [i, t] of trials().entries()) {
      for (const m of t.wave.movers) {
        chained += m.legs.length >= 2 ? 1 : 0;
        bad.push(...legProblems(i, t, m));
      }
    }
    expect(bad).toEqual([]);
    expect(chained).toBeGreaterThan(0);
  });

  test("a leg ends in a place of the actor or a shared place, at the cheapest fit", () => {
    const bad: unknown[] = [];
    for (const [i, t] of trials().entries())
      for (const m of t.wave.movers) bad.push(...targetProblems(i, t, m));
    expect(bad).toEqual([]);
  });

  test("ends cover every shown role on distinct cells, off inhabitants and animals", () => {
    const bad: unknown[] = [];
    for (const [i, t] of trials().entries()) bad.push(...endProblems(i, t));
    expect(bad).toEqual([]);
  });

  test("no two traders act on one cell at the same time, levels 3 to 12 over chained waves", () => {
    const bad: unknown[] = [];
    for (let level = 3; level <= 12; level++) {
      const { layout } = content.mapAt(level);
      const standing = ids.filter((id) => (layout.steps[id] ?? 99) <= level);
      let start: TradeWave["ends"] = {};
      for (let wave = 0; wave < 6; wave++) {
        const w = planTrades(walking, {
          villageLevel: level,
          standing,
          start,
          day: 3,
          wave,
          quality: "rich",
          favoured: null,
          inhabitants: [],
          animals: [],
        });
        start = w.ends;
        bad.push(...actClashes(w).map((c) => [level, wave, ...c]));
      }
    }
    expect(bad).toEqual([]);
  });

  // the audit of 2026-12-27: the man with the hammer walked through the woman with the basket, both ways of his trip
  test("nobody walks through anybody: 6 dp between two traders at any moment, levels 3 to 12 over chained waves", () => {
    const bad: unknown[] = [];
    let compared = 0;
    for (let level = 3; level <= 12; level++) {
      let start: TradeWave["ends"] = {};
      for (let wave = 0; wave < 8; wave++) {
        const w = planTrades(walking, fullVillage(level, { start, wave }));
        start = w.ends;
        const pairs = pairsOf(w);
        compared += pairs.length;
        bad.push(
          ...pairs
            .filter(([a, b]) => meet(a.segments, b.segments, 6))
            .map(([a, b]) => [level, wave, a.role, b.role]),
        );
      }
    }
    expect(bad).toEqual([]);
    expect(compared).toBeGreaterThan(1000);
  });

  // a mid-wave replan can start two traders on one cell (plan.ts cellAhead): the first to leave must not open it
  test("a cell two traders start on stays shut to the others while one is on it", () => {
    const bad: unknown[] = [];
    const base = {
      villageLevel: 12,
      standing: ids,
      quality: "rich" as const,
      favoured: null,
      inhabitants: [],
      animals: [],
    };
    for (let day = 0; day < 200; day++) {
      const { ends } = planTrades(walking, { ...base, start: {}, day, wave: 0 });
      const roles = Object.keys(ends);
      const a = roles[day % roles.length] as string;
      const b = roles[(day + 1) % roles.length] as string;
      const w = planTrades(walking, {
        ...base,
        start: { ...ends, [b]: ends[a] as Cell },
        day,
        wave: 1,
      });
      // the two themselves overlap until they leave: the known limit
      for (const [x, y, ...rest] of actClashes(w))
        if (![x, y].every((r) => r === a || r === b)) bad.push([day, x, y, ...rest]);
    }
    expect(bad).toEqual([]);
  });

  test("the favoured trade moves whenever one free place surely fits", () => {
    let checked = 0;
    for (const t of trials()) {
      const role = t.input.favoured;
      const from = role ? t.input.start[role] : undefined;
      if (!role || !from) continue;
      const a = actors[role];
      assert(a);
      const slow = a.styles.map((s) => styles[s]).filter((s) => s !== undefined);
      const pace = Math.max(...slow.map((s) => 1000 / (s.speed * (1 - trade.speedJitter))));
      const stop = Math.max(...slow.map((s) => s.stop));
      const pause = Math.max(...slow.map((s) => s.pause[0] ?? 0));
      // 6ed44e655: the heart's back and sides are nobody's goal (planTrades holds them occupied); at levels 1 and 2 they
      // are every cell of place:fire, so a minstrel on the square has nowhere to go
      const taken = new Set(
        [
          ...hearthBack(content.mapAt(t.input.villageLevel).places.roadRank),
          ...t.input.inhabitants,
          ...t.input.animals,
          ...Object.entries(t.input.start)
            .filter(([r]) => r !== role)
            .map(([, c]) => c),
        ].map(cellKey),
      );
      const here = new Set(
        a.places.flatMap((p) => {
          const cs = placeCells(content, t.input.villageLevel, t.input.standing, p);
          return cs.some((c) => cellKey(c) === cellKey(from)) ? cs.map(cellKey) : [];
        }),
      );
      const fits = a.places
        .flatMap((p) => placeCells(content, t.input.villageLevel, t.input.standing, p))
        .filter((c) => !here.has(cellKey(c)) && !taken.has(cellKey(c)))
        .some((c) => {
          const r = astar(t.costs, from, c);
          return (
            r !== null &&
            trade.headStartMs + (r.length - 1) * pace + stop + pause <= trade.horizonMs
          );
        });
      if (!fits) continue;
      checked++;
      expect(t.wave.movers.map((m) => m.role)).toContain(role);
    }
    expect(checked).toBeGreaterThan(0);
  });
});
