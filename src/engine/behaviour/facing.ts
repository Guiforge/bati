// Which way a standing figure looks: the one rule for inhabitants and traders at a stop (plan.ts, placements.ts).
import { type Cell, cellKey } from "../core/grid";
import { project } from "../core/projection";
import type { BuildingId, Content } from "../scene/types";

/** Under this many dp of screen x between a figure and what it looks at, it looks straight ahead: no side. */
const AHEAD_DP = 6;
/** Two figures in one painting this close (cells, either axis) read as twins. */
const TWIN_CELLS = 3;

type PlaceTable = Readonly<Record<string, { cells: readonly (readonly number[])[]; from: number }>>;

/** Screen x of a map point, dp. */
const screenX = (x: number, y: number) => project([x, y])[0];

/**
 * What a figure standing on `cell` looks at, as a screen side: -1 left, 1 right, 0 nothing or straight ahead.
 * Its point of interest is the nearest of the places that hold the cell: a building's place looks at the building
 * (a fountain, a well, a workshop's bench), the square at the heart (the big campfire). A cell on no place looks at
 * the nearest of `others` within TWIN_CELLS - 1 cells (a chat stop's partner), if any.
 */
export function sideOfInterest(
  content: Content,
  villageLevel: number,
  standing: readonly BuildingId[],
  cell: Cell,
  others: readonly Cell[] = [],
): -1 | 0 | 1 {
  const { places, layout } = content.mapAt(villageLevel);
  const plots = layout.plots as Readonly<Record<string, readonly number[] | undefined>>;
  const sizes = content.footprints as Readonly<Record<string, readonly number[] | undefined>>;
  const heart: readonly number[] = places.roadRank;
  const here = cellKey(cell);
  const targets = Object.entries(places.cells as PlaceTable).flatMap(([name, p]) => {
    if (p.from > villageLevel || !p.cells.some((c) => cellKey(c as Cell) === here)) return [];
    const at = standing.includes(name as BuildingId) ? plots[name] : undefined;
    if (at) return [{ corner: at, size: sizes[name] ?? [1, 1] }];
    return name === content.tradeConfig().sharedPlaces[0]?.slice("place:".length)
      ? [{ corner: heart, size: [1, 1] }]
      : [];
  });
  const [cx, cy] = [cell[0] + 0.5, cell[1] + 0.5];
  const gap = ({ corner: [x = 0, y = 0], size: [w = 1, h = 1] }: (typeof targets)[number]) =>
    Math.hypot(Math.max(x - cx, 0, cx - x - w), Math.max(y - cy, 0, cy - y - h));
  const best = targets.sort((a, b) => gap(a) - gap(b))[0];
  const near = others
    .filter((o) => Math.max(Math.abs(o[0] - cell[0]), Math.abs(o[1] - cell[1])) < TWIN_CELLS)
    .filter((o) => cellKey(o) !== here)[0];
  const point = best
    ? [
        (best.corner[0] ?? 0) + (best.size[0] ?? 1) / 2,
        (best.corner[1] ?? 0) + (best.size[1] ?? 1) / 2,
      ]
    : near && [near[0] + 0.5, near[1] + 0.5];
  if (!point) return 0;
  const dx = screenX(point[0] ?? 0, point[1] ?? 0) - screenX(cx, cy);
  return Math.abs(dx) < AHEAD_DP ? 0 : dx < 0 ? -1 : 1;
}

/** Whether a sheet painted looking `faces` (right unless said) is drawn mirrored to look toward `side`; never when the sheet may not be mirrored. */
export function mirroredFor(
  side: -1 | 0 | 1,
  sheet: { faces?: "left" | "right"; mirror?: boolean },
): boolean {
  if (sheet.mirror === false || side === 0) return false;
  return side !== (sheet.faces === "left" ? -1 : 1);
}

/** Whether two figures stand close enough to read as twins when they wear one painting the same way round. */
export const twinsAt = (a: Cell, b: Cell): boolean =>
  Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) <= TWIN_CELLS;
