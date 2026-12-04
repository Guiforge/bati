// Rectangles of cells and the "lies behind" relation between them.

import type { Cell } from "./grid";

/** A rectangle of cells: its corner with the smallest gx and gy, and its width and depth in cells. */
export type Footprint = { readonly corner: Cell; readonly size: readonly [w: number, d: number] };

/**
 * `a` is behind `b` when it ends, along gx or gy, where `b` begins, and `b` is not behind it the
 * same way; footprints separated both ways sit side by side, so neither is behind.
 */
export function behind(a: Footprint, b: Footprint): boolean {
  const beforeX = a.corner[0] + a.size[0] <= b.corner[0];
  const beforeY = a.corner[1] + a.size[1] <= b.corner[1];
  const afterX = b.corner[0] + b.size[0] <= a.corner[0];
  const afterY = b.corner[1] + b.size[1] <= a.corner[1];
  return (beforeX || beforeY) && !(afterX || afterY);
}

/** Whether `a` and `b` share at least one cell. */
export function overlaps(a: Footprint, b: Footprint): boolean {
  return (
    a.corner[0] < b.corner[0] + b.size[0] &&
    b.corner[0] < a.corner[0] + a.size[0] &&
    a.corner[1] < b.corner[1] + b.size[1] &&
    b.corner[1] < a.corner[1] + a.size[1]
  );
}

/** The far corner's gx + gy, an integer for integer footprints: larger is nearer the viewer. */
export function farCorner(f: Footprint): number {
  return f.corner[0] + f.size[0] + f.corner[1] + f.size[1];
}
