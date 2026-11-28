// The only conversions between grid, map and art coordinates.

import type { Cell } from "./grid";

/** A 2D point: grid (gx, gy), map dp (x, y) or art px, depending on the function. */
export type Point = readonly [number, number];

/** Map dp per cell width at zoom 1 (diamond 2:1). */
export const CELL_DP = 48;

/** Art px per cell width in the painted canvases. */
export const ART_CELL_PX = 384;

/** A sprite's placement: the map dp of its art origin, and map dp per art px. */
export type SpritePlacement = { readonly origin: Point; readonly scale: number };

/** Grid to map dp; `offsetX` shifts x (the legacy x shift is half the map width). */
export function project(cell: Point, offsetX = 0, cellDp = CELL_DP): Point {
  return [((cell[0] - cell[1]) * cellDp) / 2 + offsetX, ((cell[0] + cell[1]) * cellDp) / 4];
}

/** Map dp to fractional grid coordinates, the inverse of `project`. */
export function unproject(point: Point, offsetX = 0, cellDp = CELL_DP): Point {
  const u = (point[0] - offsetX) / cellDp;
  const v = (2 * point[1]) / cellDp;
  return [v + u, v - u];
}

/** The integer tile under a map point; a corner belongs to the tile behind it (legacy `tuileDe`). */
export function tileAt(point: Point, offsetX = 0, cellDp = CELL_DP): Cell {
  const [gx, gy] = unproject(point, offsetX, cellDp);
  // Rounding first absorbs float noise on a corner, then the epsilon sends it to the tile behind.
  const floor = (n: number) => Math.floor(Math.round(n * 1e6) / 1e6 - 1e-6);
  return [floor(gx), floor(gy)];
}

/** Art px of a sprite to map dp. */
export function artToMap(px: Point, sprite: SpritePlacement): Point {
  return [sprite.origin[0] + px[0] * sprite.scale, sprite.origin[1] + px[1] * sprite.scale];
}

/** An axis-aligned rectangle in map dp. */
export type Rect = {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
};

const round3 = (n: number) => Math.round(n * 1e3) / 1e3;

/**
 * Closed SVG path through the four corners of a cell, in the order cell, [gx+1,gy],
 * [gx+1,gy+1], [gx,gy+1], each through `project` and rounded to 1e-3 (serialised floats):
 * `M0,0L24,12L0,24L-24,12Z` for [0,0].
 */
export function diamondPath(cell: Cell, offsetX = 0, cellDp = CELL_DP): string {
  const [gx, gy] = cell;
  const corners = [cell, [gx + 1, gy], [gx + 1, gy + 1], [gx, gy + 1]] as const;
  return `${corners.map((c, i) => `${i ? "L" : "M"}${project(c, offsetX, cellDp).map(round3).join(",")}`).join("")}Z`;
}

/**
 * Row-major (y outer, x inner) tiles covering `area` (map dp) so that each is at most 1024 px a
 * side at `ratio` px per dp. Step is `floor(1024 / ratio) - 1` dp; a tile is `step + 1` wide/high
 * (1 dp overlap into its right and lower neighbour), clipped to the area. A new column/row starts
 * while `x < area.x + area.w - 1`. Throws RangeError on a ratio <= 0, not finite or > 512, or an
 * area with w or h <= 0 or any of x, y, w, h not finite. The first column and row always exist.
 * Tiles are clipped to `area` exactly, so the caller includes the bank below the map's lowest vertex.
 */
export function tiles(ratio: number, area: Rect): Rect[] {
  if (!(ratio > 0 && ratio <= 512)) throw new RangeError(`tiles: bad ratio ${ratio}`);
  if (!(area.w > 0 && area.h > 0 && [area.x, area.y, area.w, area.h].every(Number.isFinite))) {
    throw new RangeError("tiles: bad area");
  }
  const step = Math.floor(1024 / ratio) - 1;
  const right = area.x + area.w;
  const bottom = area.y + area.h;
  const out: Rect[] = [];
  for (let y = area.y; y === area.y || y < bottom - 1; y += step) {
    for (let x = area.x; x === area.x || x < right - 1; x += step) {
      out.push({ x, y, w: Math.min(step + 1, right - x), h: Math.min(step + 1, bottom - y) });
    }
  }
  return out;
}
