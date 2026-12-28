/** @jest-environment node */

import assert from "node:assert/strict";
import * as content from "@/content/village/generated/index.node";
import { placeCells, planTrades, tradesShown } from "@/src/engine/behaviour/trade";
import { cellIndex, cellKey, getCell } from "@/src/engine/core/grid";
import { hearthBack } from "@/src/engine/roads/costs";
import type { BuildingId } from "@/src/engine/scene/types";
import { maxBases, sceneOf } from "@/tools/engine/scene-cmd";

const scene = sceneOf({
  n: 12,
  light: "night",
  quality: "rich",
  day: 1,
  band: null,
} as never);
const standing = Object.keys(content.mapAt(12).layout.steps) as BuildingId[];
const input = (day: number, veil?: typeof scene.veil) => ({
  villageLevel: 12,
  standing,
  start: {},
  day,
  wave: 0,
  quality: "rich" as const,
  favoured: null,
  inhabitants: [],
  animals: [],
  ...(veil && { veil }),
});

// the campfire's cells behind its bowl (12,10) and (11,11) read as a villager standing under the fire
test("no trader is placed on a cell a painting covers while an open one remains", () => {
  const veil = scene.veil;
  expect(veil).toBeDefined();
  const roles = tradesShown(content, standing);
  expect(roles).toContain("minstrel");
  const behindFire = (c: readonly [number, number]) =>
    (c[0] === 12 && c[1] === 10) || (c[0] === 11 && c[1] === 11);
  const bad = (withVeil: boolean) => {
    let n = 0;
    for (let day = 1; day <= 40; day++) {
      const w = planTrades(content, input(day, withVeil ? veil : undefined));
      for (const c of Object.values(w.ends)) if (behindFire(c)) n++;
    }
    return n;
  };
  // 6ed44e655: those two cells are the heart's back, nobody's goal with or without the veil (roads/costs.ts hearthBack),
  // so the veil-less run no longer places anybody there either; the veil's own rule is the seating suite's
  // (engine-trade-veil-seating)
  expect(bad(false)).toBe(0);
  expect(bad(true)).toBe(0);
});

// a smith spent whole waves behind the armoury: covered cells are now a mover's last resort, and nobody's chat
const moversStops = (level: number, homes: BuildingId[]) => {
  const { veil } = sceneOf({
    n: level,
    light: "day",
    quality: "rich",
    day: 1,
    bases: maxBases(level),
  });
  expect(veil).toBeDefined();
  if (!veil) return [];
  return [1, 2, 3, 4, 5].flatMap((day) =>
    planTrades(content, {
      ...input(day, veil),
      villageLevel: level,
      standing: homes,
    }).movers.flatMap((m) =>
      m.segments
        .filter((s) => s.state === "act" && (s.t0 > 0 || s.work))
        .map((s) => ({ level, day, role: m.role, work: !!s.work, veil: getCell(veil, s.from) })),
    ),
  );
};

test("no chatty stop is on a covered cell, levels 3 to 12", () => {
  const bad = Array.from({ length: 10 }, (_, i) => i + 3).flatMap((level) => {
    const { layout } = content.mapAt(level);
    const up = standing.filter((id) => (layout.steps[id] ?? 99) <= level);
    return moversStops(level, up).filter((s) => !s.work && s.veil !== 0);
  });
  expect(bad).toEqual([]);
});

test("a lone smith with clear places to reach never works on a covered cell", () => {
  const stops = moversStops(6, ["forge"]);
  expect(stops.length).toBeGreaterThan(0);
  expect(stops.filter((s) => s.veil !== 0)).toEqual([]);
});

// the fallback once looked at any clear route, the shared square included, and a trade left its own places for it
test("a clear own cell that is taken does not send a trade off its covered own cells", () => {
  const actors = content.actorsConfig() as unknown as Record<string, { places: string[] }>;
  assert(scene.veil);
  const bare = { ...scene.veil, data: new Uint8Array(scene.veil.data.length) };
  const back = new Set(hearthBack(content.mapAt(12).places.roadRank).map(cellKey));
  const bad = Object.entries(actors).flatMap(([role, actor]) => {
    const places = actor.places.map((p) =>
      placeCells(content, 12, standing, p).filter((c) => !back.has(cellKey(c))),
    );
    // each own place: every cell covered but one, and somebody sits on that one
    const covered = { ...bare, data: bare.data.slice() };
    for (const c of places.flat()) covered.data[cellIndex(covered, c)] = 2;
    const inhabitants = places.flatMap((cells) => cells.slice(0, 1));
    for (const c of inhabitants) covered.data[cellIndex(covered, c)] = 0;
    // the favoured trade is planned first, so from the same starts the two runs choose among the same free cells
    const wave = (day: number, veil: typeof bare, start = {}) =>
      planTrades(content, { ...input(day, veil), start, favoured: role, inhabitants });
    const trip = (day: number, veil: typeof bare, start: object) => {
      const m = wave(day, veil, start).movers.find((x) => x.role === role);
      const working = m?.segments.find((s, i) => i > 0 && s.state === "act" && s.work);
      return { route: m?.legs[0]?.join(" ") ?? "", goal: m?.legs[0]?.at(-1), working: !!working };
    };
    return [1, 2, 3, 4, 5].flatMap((day) => {
      // a trader with no start is placed in sight: without these the two runs would stand on other cells
      const first = wave(day, bare);
      const start = {
        ...first.ends,
        ...Object.fromEntries(first.movers.map((m) => [m.role, m.legs[0]?.[0]])),
      };
      const [want, got] = [trip(day, bare, start), trip(day, covered, start)];
      // a place out of reach this wave: the same road, left a little sooner, since nobody stops there on a covered cell
      const sameRoad =
        !want.working && !got.working && got.route !== "" && want.route.startsWith(got.route);
      return `${got.goal}` === `${want.goal}` || sameRoad
        ? []
        : [{ role, day, want: want.goal, got: got.goal }];
    });
  });
  expect(bad).toEqual([]);
});
