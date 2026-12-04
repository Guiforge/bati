// Walker costs over the layout grid (G6-14).

import { type Cell, forEachCell, type Grid, getCell, makeGrid, setCell } from "../core/grid";
import type { CostGrid } from "../nav/astar";
import { drawnStage } from "../scene/buildings";
import { standingAt } from "../scene/ground";
import { rampartBlocks } from "../scene/rampart";
import { squareBlocks } from "../scene/square";
import type { Content } from "../scene/types";
import { trafficOf, usedStreets } from "./network";

// The drawn streets depend on content and level only (the roads are baked for the level's default village), so each is worked out once.
const drawnCache = new WeakMap<Content, Map<number, Set<string>>>();
/** The street cells drawn at this level, as `generate-roads` draws them: its default village's buildings with a door. */
function drawnStreets(content: Content, villageLevel: number): Set<string> {
  const byLevel = drawnCache.get(content) ?? new Map<number, Set<string>>();
  drawnCache.set(content, byLevel);
  let used = byLevel.get(villageLevel);
  if (!used) {
    const { layout, places, roads } = content.mapAt(villageLevel);
    const withDoor = standingAt(content, villageLevel).filter((id) =>
      drawnStage(content.buildingOf(id), villageLevel, 0, "day"),
    );
    used = usedStreets(layout, withDoor, trafficOf(layout, places, roads));
    byLevel.set(villageLevel, used);
  }
  return used;
}

/** The heart's back and sides, as offsets from its cell: its painting is three cells wide, so a walker on them is drawn behind its bowl, hidden or seen through its pillars, or through its log pile ("walks under the fire"). */
const HEARTH_BACK: readonly Cell[] = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
];
/** The cells of HEARTH_BACK round a map's heart. */
export function hearthBack(heart: readonly [number, number]): Cell[] {
  return HEARTH_BACK.map(([dx, dy]) => [Math.floor(heart[0]) + dx, Math.floor(heart[1]) + dy]);
}
function detourHeart(grid: CostGrid, heart: readonly [number, number]): void {
  for (const cell of hearthBack(heart)) {
    const price = getCell(grid, cell);
    if (price !== undefined && Number.isFinite(price)) setCell(grid, cell, price + HEARTH_DETOUR);
  }
}
// shortcut: a price, not a wall, so the plaza stays connected and the square's own cells stay goals; upgrade to a wall if a walker still crosses it.
const HEARTH_DETOUR = 18;

/** Every plot's footprint cells, built or not, but a building's `passable` ones (a bridge carrying the road). */
function closedPlotCells(
  content: Content,
  layout: { plots: Record<string, readonly number[]> },
): Cell[] {
  return content.buildingIds.flatMap((id) => {
    const [x = 0, y = 0] = layout.plots[id] ?? [];
    const [w, d] = content.footprints[id];
    const open = new Set((content.passable[id] ?? []).map(([i, j]) => `${i},${j}`));
    const cells: Cell[] = [];
    for (let i = 0; i < w; i++)
      for (let j = 0; j < d; j++) if (!open.has(`${i},${j}`)) cells.push([x + i, y + j]);
    return cells;
  });
}

/** Walker costs over the layout grid: roads.costs by ground (null = Infinity), a path cell not drawn at this level at the grass price (walkers keep to the roads they are seen on, G8L-10c), Infinity off the island and on plot footprints but their `passable` cells, built or not (legacy grilleCouts), when roads.closed lists "offIsland"/"plots"; rampart cells, the statue cell, the vocation object cells (content.vocationConfig().objects.cells) and `animals` always Infinity. */
export function walkerCosts(
  content: Content,
  villageLevel: number,
  island: Grid<Uint8Array>,
  animals: readonly Cell[] = [],
): CostGrid {
  const { layout, roads, places } = content.mapAt(villageLevel);
  const grid = makeGrid(Float32Array, [layout.origin, layout.origin], [layout.size, layout.size]);
  const closed = (c: Cell) => setCell(grid, c, Number.POSITIVE_INFINITY);
  const drawn = drawnStreets(content, villageLevel);
  forEachCell(grid, (c) => {
    const laid = layout.ground[c[1] - layout.origin]?.[c[0] - layout.origin] ?? "";
    const ground = laid === "path" && !drawn.has(`${c[0]},${c[1]}`) ? "grass" : laid;
    const cost = roads.costs[ground as keyof typeof roads.costs];
    setCell(grid, c, cost ?? Number.POSITIVE_INFINITY);
    if (roads.closed.includes("offIsland") && getCell(island, c) !== 1) closed(c);
  });
  if (roads.closed.includes("plots")) for (const c of closedPlotCells(content, layout)) closed(c);
  for (const { footprint } of [
    ...rampartBlocks(content, villageLevel),
    ...squareBlocks(content, villageLevel),
  ])
    closed(footprint.corner);
  detourHeart(grid, places.roadRank);
  for (const a of animals) closed(a);
  return grid;
}
