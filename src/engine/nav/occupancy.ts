// What stands on which cell, on the dense grid: nothing, something to stop on is forbidden, or nothing may cross.

import type { Footprint } from "../core/footprint";
import { type Cell, cellIndex, type Grid, makeGrid } from "../core/grid";

const LEVEL: readonly Blocks[] = ["none", "stop", "cross"];

/** The Entity `blocks` field: "stop" forbids stopping on the cell, "cross" forbids crossing it (and stopping). */
export type Blocks = "none" | "stop" | "cross";

/** One byte per cell: 0 none, 1 stop, 2 cross. */
export type OccupancyGrid = Grid<Uint8Array>;

/** An occupancy grid over `size` cells from `origin`: each footprint writes its `blocks` on its cells, the strongest wins. */
export function buildOccupancy(
  origin: Cell,
  size: readonly [number, number],
  entries: readonly { readonly footprint: Footprint; readonly blocks: Blocks }[],
): OccupancyGrid {
  const grid = makeGrid(Uint8Array, origin, size);
  for (const { footprint: f, blocks } of entries) {
    if (![...f.corner, ...f.size].every(Number.isInteger))
      throw new Error("buildOccupancy: footprints are integer cells");
    const level = LEVEL.indexOf(blocks);
    for (let y = 0; y < f.size[1]; y++)
      for (let x = 0; x < f.size[0]; x++) {
        const i = cellIndex(grid, [f.corner[0] + x, f.corner[1] + y]);
        if (i >= 0 && level > (grid.data[i] ?? 0)) grid.data[i] = level;
      }
  }
  return grid;
}

/** What the cell blocks; a cell outside the grid is "cross". */
export function blocksAt(grid: OccupancyGrid, cell: Cell): Blocks {
  const i = cellIndex(grid, cell);
  return i < 0 ? "cross" : (LEVEL[grid.data[i] ?? 0] ?? "cross");
}

/** Whether a walker may stand on the cell (blocks "none"). */
export function canStop(grid: OccupancyGrid, cell: Cell): boolean {
  return blocksAt(grid, cell) === "none";
}

/** Whether a walker may walk through the cell (blocks "none" or "stop"). */
export function canCross(grid: OccupancyGrid, cell: Cell): boolean {
  return blocksAt(grid, cell) !== "cross";
}
