/** @jest-environment node */

import assert from "node:assert/strict";
import * as content from "@/content/village/generated/index.node";
import {
  favouredTrade,
  placeCells,
  planTrades,
  type TradeInput,
  type TradeMover,
  type TradeWave,
  tradesShown,
} from "@/src/engine/behaviour/trade";
import { type Cell, cellKey, forEachCell, getCell } from "@/src/engine/core/grid";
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

function legProblems(i: number, t: Trial, m: TradeMover): unknown[] {
  const bad: unknown[] = [];
  const s0 = t.input.start[m.role];
  if (m.legs.length < 1 || m.legs.length > trade.maxLegs)
    bad.push([i, m.role, "legs", m.legs.length]);
  if (s0 && cellKey(m.legs[0]?.[0] ?? [NaN, NaN]) !== cellKey(s0)) bad.push([i, m.role, "start"]);
  for (const leg of m.legs) {
    const r = astar(t.costs, leg[0] as Cell, leg.at(-1) as Cell);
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

function targetProblems(i: number, t: Trial, m: TradeMover): unknown[] {
  const bad: unknown[] = [];
  const style = styles[m.style];
  assert(style);
  const own = placeKeys(t, actors[m.role]?.places ?? []);
  const allowed = new Set([...own, ...placeKeys(t, trade.sharedPlaces)].map(cellKey));
  const taken = new Set(
    [
      ...t.input.inhabitants,
      ...t.input.animals,
      ...Object.values(t.input.start),
      ...Object.values(t.wave.ends),
      // G8L-19c: a role with no start is seated by the planner before anyone moves and holds its seat while the
      // movers planned before it choose; with G8L-19b's sixteen trades the seats cover cells the test thought free
      ...t.wave.movers.flatMap((o) => (o.role === m.role ? [] : [o.segments[0]?.from as Cell])),
    ].map(cellKey),
  );
  const walks = m.segments.filter((s) => s.state === "walk");
  // G8L-19c: a leg's first walk is the first one from its start cell after the previous leg's: a mover that comes back
  // to its start (forge, armory, forge) read the first leg's clock for its last leg, long before it
  let after = -1;
  for (const leg of m.legs) {
    const goal = leg.at(-1) as Cell;
    if (!allowed.has(cellKey(goal))) bad.push([i, m.role, "target", goal]);
    const first = walks.find((s) => s.t0 > after && cellKey(s.from) === cellKey(leg[0] as Cell));
    after = first ? first.t0 : after;
    if (!own.some((c) => cellKey(c) === cellKey(goal)) || !first) continue;
    const pace =
      first.durationMs /
      Math.max(1, Math.abs(first.to[0] - first.from[0]) + Math.abs(first.to[1] - first.from[1]));
    const here = placeAt(t, m.role, leg[0] as Cell);
    const fits = (r: Cell[]) =>
      first.t0 +
        (r.length - 1) * pace +
        (r.length - 1 > trade.longWalkCells ? style.stop : 0) +
        (style.pause[0] ?? 0) <=
      trade.horizonMs;
    // planTrades keeps the heart's back out of a place's cells while another remains (trade.ts weighted, hearthBack)
    const back = new Set(
      hearthBack(content.mapAt(t.input.villageLevel).places.roadRank).map(cellKey),
    );
    const best = Math.min(
      ...own
        .filter(
          (c) =>
            !back.has(cellKey(c)) &&
            !here.has(cellKey(c)) &&
            (!taken.has(cellKey(c)) || cellKey(c) === cellKey(goal)),
        )
        .map((c) => astar(t.costs, leg[0] as Cell, c))
        .filter((r): r is Cell[] => r !== null && fits(r))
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
