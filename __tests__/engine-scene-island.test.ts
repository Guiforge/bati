/** @jest-environment node */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as content from "@/content/village/generated/index.node";
import { rngFromKey } from "@/src/engine/core/rng";
import { islandAt } from "@/src/engine/scene/island";
import type { BuildingId } from "@/src/engine/scene/types";

const layout: {
  origin: number;
  size: number;
  levels: (number | null)[][];
  steps: Record<string, number>;
  island: { access: Record<string, [number, number][]> };
  placements: { building: string; at: [number, number] }[];
} = JSON.parse(readFileSync(join(__dirname, "../content/village/map/layout.json"), "utf8"));
const O = layout.origin;
const N = layout.size;
const ids = Object.keys(layout.steps) as BuildingId[];
const level = (x: number, y: number): number | null => layout.levels[y - O]?.[x - O] ?? null;
const standingByStep = (l: number) => ids.filter((id) => (layout.steps[id] ?? 99) <= l);

type Island = ReturnType<typeof islandAt>;
const on = (g: Island, x: number, y: number): number | undefined =>
  g.data[(y - g.origin[1]) * g.size[0] + (x - g.origin[0])];
const keys = (g: Island): string[] => {
  const out: string[] = [];
  for (let y = 0; y < g.size[1]; y++)
    for (let x = 0; x < g.size[0]; x++)
      if (g.data[y * g.size[0] + x] === 1) out.push(`${x + g.origin[0]},${y + g.origin[1]}`);
  return out.sort();
};
const sortedSet = (s: Set<string>) => [...s].sort();

/** Off non-null cells the grid edge cannot reach through off cells (4-neighbour). */
function holes(g: Island): string[] {
  const seen = new Set<string>();
  const stack: [number, number][] = [];
  const visit = (x: number, y: number) => {
    const k = `${x},${y}`;
    if (x < 0 || y < 0 || x >= N || y >= N || seen.has(k)) return;
    if (g.data[y * N + x] === 1) return;
    seen.add(k);
    stack.push([x, y]);
  };
  for (let i = 0; i < N; i++) {
    visit(i, 0);
    visit(i, N - 1);
    visit(0, i);
    visit(N - 1, i);
  }
  for (let c = stack.pop(); c; c = stack.pop()) {
    visit(c[0] + 1, c[1]);
    visit(c[0] - 1, c[1]);
    visit(c[0], c[1] + 1);
    visit(c[0], c[1] - 1);
  }
  const out: string[] = [];
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++)
      if (g.data[y * N + x] === 0 && level(x + O, y + O) !== null && !seen.has(`${x},${y}`))
        out.push(`${x + O},${y + O}`);
  return out;
}

const ARENA = "champion_arena" as BuildingId;
// the arena's 3 x 3 plot at the north tip, read from the placements: G8L-18b put it at [-8,-6] (at [5,17] before),
// 1be511ad0 two cells north at [-8,-8]
const [ax, ay] = layout.placements.find((p) => p.building === ARENA)?.at ?? [
  Number.NaN,
  Number.NaN,
];
const arenaFootprint = [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => [ax + i, ay + j] as const));
const nearCells = (cells: readonly (readonly [number, number])[], m: number): string[] => {
  const out = new Set<string>();
  for (const [cx, cy] of cells)
    for (let x = cx - m; x <= cx + m; x++)
      for (let y = cy - m; y <= cy + m; y++) if (level(x, y) !== null) out.add(`${x},${y}`);
  return sortedSet(out);
};

describe("islandAt", () => {
  test("a cell is on from its level and off before it, with nothing standing", () => {
    // (-8,-8) is level 9, (-4,-2) level 5 inside a block that no building reveals at level 4 (G8L-18b: (-3,1) before)
    const l4 = islandAt(content, 4, []);
    const l5 = islandAt(content, 5, []);
    expect(level(-4, -2)).toBe(5);
    expect([on(l4, -4, -2), on(l5, -4, -2)]).toEqual([0, 1]);
    expect(level(-8, -8)).toBe(9);
    expect([on(l5, -8, -8), on(islandAt(content, 9, []), -8, -8)]).toEqual([0, 1]);
  });

  test("the committed content shows this many cells at each village level", () => {
    // Pinned from the output on 2026-11-08, when the validator's copy of the rule still agreed.
    const counts = Array.from(
      { length: 12 },
      (_, i) => keys(islandAt(content, i + 1, standingByStep(i + 1))).length,
    );
    // G8L-10c: 183, 222, 288, 402, 482, 526, 581 at levels 1 to 7 before G8L-10/14 rewrote the tiers with paliers.py;
    // G8L-18b (paliers.py on the portrait plots): 187, 224, 285, 408, 476, 518, 580, 612, 639, 678, 678, 678 before
    // G8L-26: 187, 225, 285, 434, 475, 508, 564, 596 -> 160, 214, 279, 427, 492, 503, 555, 587 at levels 1 to 8, island levels redrawn
    // 2026-12-01/02: the building moves, each counted at its bake: 87c28ec9f (spacing moves), 260a85a47 (quarry), 846e8aab1
    // (armory, watchtower, dragon lair, observatory, arena), 1d1020845 (training dummy and sacred grove, their levels)
    expect(counts).toEqual([166, 219, 295, 436, 500, 511, 568, 595, 619, 670, 675, 678]);
  });

  test("a standing building brings its footprint plus two cells", () => {
    const g = islandAt(content, 1, [ARENA]);
    const want = nearCells(arenaFootprint, 2);
    const got = keys(g);
    expect(want.length).toBeGreaterThan(20);
    expect(want.filter((k) => !got.includes(k))).toEqual([]);
    // gy -8 is two rows past the footprint's back, three and four cells east, off its access path's margin (gy -6)
    expect(level(-3, -8)).toBe(9);
    expect(on(g, -3, -8)).toBe(0);
    expect(level(-2, -8)).toBe(5);
    expect(on(g, -2, -8)).toBe(0);
  });

  test("a standing building brings the cells beside its access path", () => {
    const access = layout.island.access[ARENA];
    assert(access);
    const want = nearCells(access, 1);
    const got = keys(islandAt(content, 1, [ARENA]));
    // G8L-18b: its path leaves the square north up gx 11 (south through 12,12 before)
    expect(want).toContainEqual("11,9");
    expect(want.filter((k) => !got.includes(k))).toEqual([]);
  });

  test("a cell that never joins the island is never on", () => {
    for (const l of [1, 6, 12, 20]) {
      const g = islandAt({ ...content, mapAt: () => content.mapAt(12) }, l, ids);
      const bad: string[] = [];
      for (let y = O; y < O + N; y++)
        for (let x = O; x < O + N; x++)
          if (level(x, y) === null && on(g, x, y) === 1) bad.push(`${x},${y}`);
      expect([l, bad]).toEqual([l, []]);
    }
  });

  test("random level and buildings only grow the island and leave no hole", () => {
    for (let i = 0; i < 200; i++) {
      const seed = `island-${i}`;
      const rng = rngFromKey(seed);
      const l = 1 + Math.floor(rng() * 11);
      const s = ids.filter(() => rng() < 0.3);
      const s2 = [...new Set([...s, ...ids.filter(() => rng() < 0.3)])];
      const a = keys(islandAt(content, l, s));
      const b = new Set(keys(islandAt(content, l + 1, s)));
      const c = new Set(keys(islandAt(content, l, s2)));
      const ok =
        a.every((k) => b.has(k) && c.has(k)) &&
        [s, s2].every((x) => holes(islandAt(content, l, x)).length === 0);
      expect([seed, ok]).toEqual([seed, true]);
    }
  });

  test("is deterministic and covers the layout grid", () => {
    const a = islandAt(content, 5, ids.slice(0, 4));
    const b = islandAt(content, 5, ids.slice(0, 4));
    expect(a).toEqual(b);
    expect([a.origin, a.size]).toEqual([
      [-9, -9],
      [29, 29],
    ]);
  });
});
