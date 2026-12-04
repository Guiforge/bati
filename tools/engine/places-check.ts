// Cross-file place rules (C2 item 6): every place cell is on the island at the place's `from` level,
// every walkTarget place is reachable from the fire over roads.json costs.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import * as content from "../../content/village/generated/index.node";
import { type Cell, cellIndex, forEachCell, type Grid, getCell } from "../../src/engine/core/grid";
import { astar, type CostGrid } from "../../src/engine/nav/astar";
import { walkerCosts } from "../../src/engine/roads/costs";
import { standingAt } from "../../src/engine/scene/ground";
import { islandAt as engineIslandAt } from "../../src/engine/scene/island";
import { maxLevel } from "../../src/engine/scene/square";
import type { BuildingId, Content } from "../../src/engine/scene/types";
import { ROOT } from "./format";
import type { ContentError } from "./validate";

export type LayoutData = {
  origin: number;
  size: number;
  ground: string[][];
  levels: (number | null)[][];
  placements: { building: string; at: Cell }[];
  steps: Record<string, number>;
  rampart: Cell[];
  island: { aheadMargin: number; access: Record<string, Cell[]> };
};
export type PlaceData = { cells: Cell[]; from: number; walkTarget: boolean };

const key = (c: Cell) => `${c[0]},${c[1]}`;
// layout.json holds placements, each building's footprint lives in its committed building.json.
const buildingFile = (code: string) =>
  join(ROOT, `content/village/buildings/${code}/building.json`);
const footprints = new Map<string, Cell>();
const footprintOf = (code: string): Cell => {
  let f = footprints.get(code);
  if (f === undefined) {
    const file = buildingFile(code);
    // footprintCells only: a plot code with no building folder closes one cell rather than crash validate.
    f = existsSync(file)
      ? (JSON.parse(readFileSync(file, "utf8")) as { footprint: Cell }).footprint
      : [1, 1];
    footprints.set(code, f);
  }
  return f;
};

export function footprintCells(l: LayoutData, code: string): Cell[] {
  const corner = plotsOf(l)[code];
  if (corner === undefined) return [];
  const [w, d] = footprintOf(code);
  const out: Cell[] = [];
  for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) out.push([corner[0] + i, corner[1] + j]);
  return out;
}

/** The island at village level `level`, as cell keys: src/engine/scene/island.ts with the plots whose step is reached. */
export function islandAt(l: LayoutData, level: number): Set<string> {
  const standing = Object.keys(l.steps).filter((code) => (l.steps[code] ?? 99) <= level);
  // As in the engine, a plot with no building.json reveals no footprint cell, not footprintOf's [1, 1].
  const buildings: Record<string, { footprint: Cell }> = {};
  for (const code of standing)
    if (existsSync(buildingFile(code))) buildings[code] = { footprint: footprintOf(code) };
  const footprints = Object.fromEntries(
    Object.entries(buildings).map(([c, b]) => [c, b.footprint]),
  );
  const scene = { mapAt: () => ({ layout: { ...l, plots: plotsOf(l) } }), footprints };
  // The engine reads only these fields; Content's literal types are what the raw JSON lacks.
  const grid = engineIslandAt(
    scene as unknown as Pick<Content, "mapAt" | "footprints">,
    level,
    standing as BuildingId[],
  );
  const shown = new Set<string>();
  forEachCell(grid, (c) => {
    if (grid.data[cellIndex(grid, c)] === 1) shown.add(key(c));
  });
  return shown;
}

function offIsland(name: string, place: PlaceData, island: Grid<Uint8Array>): ContentError[] {
  return place.cells.flatMap((c, i) =>
    getCell(island, c) === 1
      ? []
      : [
          {
            path: `places.cells.${name}.cells.${i}`,
            expected: `a cell on the island at village level ${place.from}`,
            found: JSON.stringify(c),
          },
        ],
  );
}

/** The walk target cells no fire cell reaches over the engine's walker costs, at every level from `from`; each cell once, at its first failing level (so in index order per level). */
function unreachable(
  name: string,
  place: PlaceData,
  fire: readonly Cell[],
  at: (level: number) => { island: Grid<Uint8Array>; costs: CostGrid },
): ContentError[] {
  const failing = new Set<number>();
  for (let level = place.from; level <= maxLevel(content); level++) {
    const { island, costs } = at(level);
    place.cells.forEach((c, i) => {
      // A cell off the island is already reported by offIsland.
      if (getCell(island, c) === 1 && !fire.some((start) => astar(costs, start, c) !== null))
        failing.add(i);
    });
  }
  return [...failing].map((i) => ({
    path: `places.cells.${name}.cells.${i}`,
    expected: "a cell reachable from the fire over roads.json costs",
    found: JSON.stringify(place.cells[i]),
  }));
}

/** `places` is the validated file: the generated content with its places replaced, so the statue and the cells it moves are the ones read. Layout and roads stay the generated ones, so after a layout.json or roads.json edit this check trusts `npm run content` to have run (the freshness test guards it). */
export function checkPlaces(places: {
  cells: Record<string, PlaceData>;
  seats?: object;
}): ContentError[] {
  const view = {
    ...content,
    mapAt: (level: number) => {
      const map = content.mapAt(level);
      return { ...map, places: { ...map.places, ...places } };
    },
  } as unknown as Content;
  const levels = new Map<number, { island: Grid<Uint8Array>; costs: CostGrid }>();
  const at = (level: number) => {
    let known = levels.get(level);
    if (known === undefined) {
      const island = engineIslandAt(view, level, standingAt(view, level));
      known = { island, costs: walkerCosts(view, level, island) };
      levels.set(level, known);
    }
    return known;
  };
  const fire = places.cells.fire;
  const errors: ContentError[] = [];
  const stories = (
    JSON.parse(readFileSync(join(ROOT, "content/village/placements/inhabitants.json"), "utf8")) as {
      stories: { id: string }[];
    }
  ).stories;
  for (const k of Object.keys(places.seats ?? {}))
    if (!stories.some((s) => s.id === k))
      errors.push({
        path: `places.seats.${k}`,
        expected: "a story id of placements/inhabitants.json",
        found: JSON.stringify(k),
      });
  for (const [name, place] of Object.entries(places.cells)) {
    errors.push(...offIsland(name, place, at(place.from).island));
    if (place.walkTarget && name !== "fire" && fire !== undefined)
      errors.push(...unreachable(name, place, fire.cells, at));
  }
  return errors;
}

/** The cell of every placed building, by building id (G7-11). */
export function plotsOf(l: { placements: { building: string; at: Cell }[] }): Record<string, Cell> {
  return Object.fromEntries(l.placements.map((p) => [p.building, p.at]));
}
