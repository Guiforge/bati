/** @jest-environment node */

import * as content from "@/content/village/generated/index.node";
import { type Cell, cellKey, forEachCell, getCell } from "@/src/engine/core/grid";
import { rngFromKey } from "@/src/engine/core/rng";
import { hearthBack, walkerCosts } from "@/src/engine/roads/costs";
import { trafficOf, usedStreets } from "@/src/engine/roads/network";
import { drawnStage } from "@/src/engine/scene/buildings";
import { standingAt } from "@/src/engine/scene/ground";
import { islandAt } from "@/src/engine/scene/island";
import type { BuildingId } from "@/src/engine/scene/types";

const ids = Object.keys(content.mapAt(12).layout.steps) as BuildingId[];

function trial(i: number, animals: readonly Cell[] = []) {
  const rng = rngFromKey(`road-costs-${i}`);
  const level = 1 + Math.floor(rng() * 12);
  const { layout } = content.mapAt(level);
  const standing = ids.filter((id) => (layout.steps[id] ?? 99) <= level && rng() < 0.6);
  const island = islandAt(content, level, standing);
  return { level, layout, island, costs: walkerCosts(content, level, island, animals) };
}

/** Plot cells, the `passable` ones (a bridge carrying the road) apart: `passable` true lists those instead. */
const plotCells = (passable = false): Set<string> => {
  const { layout } = content.mapAt(12);
  const out = new Set<string>();
  // every building of the content: the monument and the keep have a plot and no layout step (G8L-48, G8L-68)
  for (const id of content.buildingIds) {
    const p = layout.plots[id];
    const fp = content.footprints[id];
    if (!p || !fp) continue;
    const open = new Set(
      (content.passable[id] ?? []).map(([i, j]) => cellKey([p[0] + i, p[1] + j])),
    );
    for (let x = p[0]; x < p[0] + fp[0]; x++)
      for (let y = p[1]; y < p[1] + fp[1]; y++)
        if (open.has(cellKey([x, y])) === passable) out.add(cellKey([x, y]));
  }
  return out;
};

/** The street cells drawn at a level: its default village's, as the roads draw them (G8L-10c). */
const drawnAt = (level: number) => {
  const { layout, places, roads } = content.mapAt(level);
  const withDoor = standingAt(content, level).filter((id) =>
    drawnStage(content.buildingOf(id), level, 0, "day"),
  );
  return usedStreets(layout, withDoor, trafficOf(layout, places, roads));
};

const kindOf = (g: string | undefined, shown: boolean) =>
  g === "path" && !shown ? "undrawn path" : (g ?? "none");

/** The grass price: 12 since G8L-19c (3 before), so walkers keep to the roads when they come back (roads.json). */
const GRASS = 12;
/** A path cell the level does not draw is walked at the grass price (G8L-10c). */
const groundCost = (g: string | undefined, drawn = true): number => {
  if (g === "bridge" || (g === "path" && drawn)) return 1;
  return g === "grass" || g === "path" ? GRASS : Number.POSITIVE_INFINITY;
};

describe("walkerCosts", () => {
  test("the cost grid has the layout's origin and size", () => {
    const { layout, costs } = trial(0);
    expect([costs.origin, costs.size]).toEqual([
      [layout.origin, layout.origin],
      [layout.size, layout.size],
    ]);
  });

  test("rampart, statue and vocation object cells are always closed", () => {
    for (let i = 0; i < 20; i++) {
      const { layout, costs } = trial(i);
      const closed = [
        ...layout.rampart,
        content.mapAt(12).places.statue,
        ...content.vocationConfig().objects.cells,
      ];
      // e66cd2852 opened the south wall in front of the fountain: 15 wall cells, the statue and the object cells
      expect(closed.length).toBeGreaterThan(15);
      const bad = closed.filter((c) => getCell(costs, c as Cell) !== Number.POSITIVE_INFINITY);
      expect([i, bad]).toEqual([i, []]);
    }
  });

  test("the animals' cells are closed and only those", () => {
    const base = trial(3);
    const open: Cell[] = [];
    forEachCell(base.costs, (c, v) => {
      if (Number.isFinite(v) && open.length < 3) open.push(c);
    });
    expect(open.length).toBe(3);
    const withAnimals = walkerCosts(content, base.level, base.island, open);
    expect(open.map((c) => getCell(withAnimals, c))).toEqual([
      Number.POSITIVE_INFINITY,
      Number.POSITIVE_INFINITY,
      Number.POSITIVE_INFINITY,
    ]);
    let changed = 0;
    forEachCell(withAnimals, (c, v) => {
      if (v !== getCell(base.costs, c)) changed++;
    });
    expect(changed).toBe(3);
  });

  test("a free island cell costs by its ground: a drawn path and a bridge 1, grass and an undrawn path GRASS, water and tree closed", () => {
    const blocked = new Set([
      ...plotCells(),
      ...content.mapAt(12).layout.rampart.map((c) => cellKey(c as Cell)),
      cellKey(content.mapAt(12).places.statue as Cell),
      ...content.vocationConfig().objects.cells.map((c) => cellKey(c as Cell)),
    ]);
    const seen = new Map<string, number>();
    for (let i = 0; i < 12; i++) {
      const { level, layout, island, costs } = trial(i);
      const drawn = drawnAt(level);
      // 3c4251db2: the heart's back and sides cost their ground plus a detour of 18 (costs.ts HEARTH_DETOUR)
      const back = new Set(hearthBack(content.mapAt(level).places.roadRank).map(cellKey));
      const bad: string[] = [];
      forEachCell(island, (c, v) => {
        if (v !== 1 || blocked.has(cellKey(c))) return;
        const g = layout.ground[c[1] - layout.origin]?.[c[0] - layout.origin];
        const shown = drawn.has(cellKey(c));
        const want = groundCost(g, shown) + (back.has(cellKey(c)) ? 18 : 0);
        const kind = kindOf(g, shown);
        seen.set(kind, (seen.get(kind) ?? 0) + 1);
        if (getCell(costs, c) !== want) bad.push(`${cellKey(c)} ${g} ${getCell(costs, c)}`);
      });
      expect([i, bad]).toEqual([i, []]);
    }
    expect([...seen.keys()].sort()).toEqual(
      expect.arrayContaining(["bridge", "grass", "path", "tree", "undrawn path", "water"]),
    );
  });

  test("cells off the island are closed", () => {
    for (let i = 0; i < 12; i++) {
      const { island, costs } = trial(i);
      const open: string[] = [];
      forEachCell(island, (c, v) => {
        if (v === 0 && getCell(costs, c) !== Number.POSITIVE_INFINITY) open.push(cellKey(c));
      });
      expect([i, open]).toEqual([i, []]);
    }
  });

  test("plot footprint cells are closed", () => {
    const plots = plotCells();
    expect(plots.size).toBeGreaterThan(40);
    for (let i = 0; i < 12; i++) {
      const { costs } = trial(i);
      const open = [...plots].filter((k) => {
        const [x, y] = k.split(",").map(Number);
        return getCell(costs, [x ?? 0, y ?? 0]) !== Number.POSITIVE_INFINITY;
      });
      expect([i, open]).toEqual([i, []]);
    }
  });

  // option A: the high road's bridge stands on the grand route over the stream, and walkers keep crossing it
  test("a building's passable cells keep their ground's price, built or not: the high road carries the grand route", () => {
    const open = [...plotCells(true)];
    expect(open.sort()).toEqual(["1,10", "2,10"]);
    for (let i = 0; i < 12; i++) {
      const { level, layout, costs } = trial(i);
      const drawn = drawnAt(level);
      const got = open.map((k) => {
        const [x = 0, y = 0] = k.split(",").map(Number);
        return getCell(costs, [x, y]);
      });
      const want = open.map((k) => {
        const [x = 0, y = 0] = k.split(",").map(Number);
        return groundCost(layout.ground[y - layout.origin]?.[x - layout.origin], drawn.has(k));
      });
      expect([i, got]).toEqual([i, want]);
      expect(got.every(Number.isFinite)).toBe(true);
    }
  });

  test("with roads.closed empty an off-island path cell costs by whether it is drawn and a plot's ground keeps its cost", () => {
    const open = {
      ...content,
      mapAt: (l: number) => {
        const m = content.mapAt(l);
        return { ...m, roads: { ...m.roads, closed: [] } };
      },
    };
    const { level, layout, island } = trial(0, []);
    const costs = walkerCosts(open, level, island);
    const drawn = drawnAt(level);
    const pathCost = (c: Cell) => (drawn.has(cellKey(c)) ? 1 : GRASS);
    const groundAt = (c: Cell) => layout.ground[c[1] - layout.origin]?.[c[0] - layout.origin];
    const offPath: Cell[] = [];
    forEachCell(island, (c, v) => {
      if (v === 0 && groundAt(c) === "path") offPath.push(c);
    });
    expect(offPath.length).toBeGreaterThan(0);
    expect(offPath.map((c) => getCell(costs, c))).toEqual(offPath.map(pathCost));
    // not vacuous: the main streets run off the island (drawn, 1) and so do undrawn paths (GRASS)
    expect(new Set(offPath.map(pathCost))).toEqual(new Set([1, GRASS]));
    const plots = [...plotCells()].map((k) => k.split(",").map(Number) as unknown as Cell);
    const free = plots.filter((c) => ["grass", "path"].includes(groundAt(c) ?? ""));
    expect(free.length).toBeGreaterThan(0);
    expect(free.map((c) => getCell(costs, c))).toEqual(
      free.map((c) => (groundAt(c) === "path" ? pathCost(c) : GRASS)),
    );
  });

  test("an animal cell outside the grid is ignored, and no animals argument equals an empty list", () => {
    const { level, island } = trial(2);
    const plain = walkerCosts(content, level, island);
    const outside = walkerCosts(content, level, island, [
      [-100, 0],
      [0, 500],
    ]);
    expect(outside).toEqual(plain);
    expect(walkerCosts(content, level, island, [])).toEqual(plain);
  });
});
