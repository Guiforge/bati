import { type Cell, cellIndex, forEachCell, type Grid, makeGrid, setCell } from "../core/grid";
import type { BuildingId, Content } from "./types";

/** Cells beside each access-path cell that come with it (docs/architecture/engine/questions/G4-02.md). */
export const PATH_MARGIN = 1;

/** The island at `villageLevel` with `standing` buildings up: 1 on, 0 off, over the layout grid. */
export function islandAt(
  content: Pick<Content, "mapAt" | "footprints">,
  villageLevel: number,
  standing: readonly BuildingId[],
): Grid<Uint8Array> {
  const { layout } = content.mapAt(villageLevel);
  const { origin, size } = layout;
  const grid = makeGrid(Uint8Array, [origin, origin], [size, size]);
  const levelAt = (c: Cell): number | null => layout.levels[c[1] - origin]?.[c[0] - origin] ?? null;
  const bring = (x0: number, y0: number, x1: number, y1: number, m: number) => {
    for (let x = x0 - m; x <= x1 + m; x++)
      for (let y = y0 - m; y <= y1 + m; y++) if (levelAt([x, y]) !== null) setCell(grid, [x, y], 1);
  };
  forEachCell(grid, (c) => {
    const l = levelAt(c);
    if (l !== null && l <= villageLevel) setCell(grid, c, 1);
  });
  for (const id of standing) {
    const corner = layout.plots[id];
    const fp = content.footprints[id];
    if (corner && fp)
      bring(
        corner[0],
        corner[1],
        corner[0] + fp[0] - 1,
        corner[1] + fp[1] - 1,
        layout.island.aheadMargin,
      );
    for (const a of layout.island.access[id] ?? []) bring(a[0], a[1], a[0], a[1], PATH_MARGIN);
  }
  // Off cells the edge reaches through off cells stay off; the rest are holes.
  const outside = new Set<number>();
  const stack: Cell[] = [];
  const visit = (c: Cell) => {
    const i = cellIndex(grid, c);
    if (i < 0 || grid.data[i] === 1 || outside.has(i)) return;
    outside.add(i);
    stack.push(c);
  };
  forEachCell(grid, (c) => {
    if (
      c[0] === origin ||
      c[1] === origin ||
      c[0] === origin + size - 1 ||
      c[1] === origin + size - 1
    )
      visit(c);
  });
  for (let c = stack.pop(); c; c = stack.pop()) {
    visit([c[0] + 1, c[1]]);
    visit([c[0] - 1, c[1]]);
    visit([c[0], c[1] + 1]);
    visit([c[0], c[1] - 1]);
  }
  forEachCell(grid, (c) => {
    if (!outside.has(cellIndex(grid, c)) && levelAt(c) !== null) setCell(grid, c, 1);
  });
  return grid;
}
