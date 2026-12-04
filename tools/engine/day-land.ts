// G8L-56: the day's land grade, matched on the chosen target (docs/architecture/engine/g8-look/rounds/g8l-56/targets,
// gold-*): the khaki pulled toward green, cool shadows and warm lights, a touch more contrast, and the countryside
// quieter and cooler than the village so the village reads first. Laid on the day ground raster (weighted by the island
// share), the day yards (island) and the world tiles' day files (countryside), before any shadow or heart grade. The
// night never sees it: the night grades start from the ungraded day.

import type { Rect } from "@/src/engine/scene/types";
import { at0 } from "./at0";
import { DAY_LOOK } from "./day-look";
import type { Raster } from "./png/draw";

/** The day land grade's knobs, from the chosen day look (day-look.ts, LIGHT-KNOBS.md). */
export const DAY_LAND = DAY_LOOK.land;

const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

/** One straight-alpha pixel at `i`, `s` its island share (0 to 1). */
export function dayLandPixel(d: Uint8Array, i: number, s: number): void {
  const D = DAY_LAND;
  const rg = at0(d, i) - at0(d, i + 1);
  const g = 1 - Math.max(0, Math.min(1, (rg - D.grass[0]) / (D.grass[1] - D.grass[0])));
  const c = [0, 1, 2].map((k) => at0(d, i + k) * (1 + g * ((D.tilt[k] ?? 1) - 1)));
  const l = 0.299 * at0(c, 0) + 0.587 * at0(c, 1) + 0.114 * at0(c, 2);
  const sat = D.sat.wild + (D.sat.island - D.sat.wild) * s;
  const value = D.value.wild + (D.value.island - D.value.wild) * s;
  const lg = 255 * (Math.max(0, l) / 255) ** (1 + (D.gamma - 1) * s);
  const lc = (D.mid + (lg - D.mid) * D.contrast) * value;
  const t = (l - D.mid) / (l < D.mid ? D.mid : 255 - D.mid);
  const split = t < 0 ? D.cool.map((v) => v * g) : D.warm;
  const haze = D.haze.a * (1 - s);
  for (let k = 0; k < 3; k++) {
    const v = lc + (at0(c, k) - l) * sat + at0(split, k) * Math.abs(t);
    d[i + k] = clamp(v + (at0(D.haze.c, k) - v) * haze);
  }
}

/** The grade on a raster of `bounds` at `k` px per dp; `share(x, y)` is the island share at map dp. */
export function gradeDayLand(
  r: Raster,
  bounds: Rect,
  k: number,
  share: (x: number, y: number) => number,
): void {
  for (let y = 0; y < r.h; y++)
    for (let x = 0; x < r.w; x++) {
      const i = (y * r.w + x) * 4;
      if (r.data[i + 3])
        dayLandPixel(r.data, i, share(bounds.x + (x + 0.5) / k, bounds.y + (y + 0.5) / k));
    }
}

/** A day yard: the land grade as island, then its earth toned (DAY_LAND.yard) and its saturation (DAY_LAND.yardSat):
 * beaten earth near the paths' value, not straw (G8L-63). */
export function gradeDayYard(r: Raster, bounds: Rect, k: number): void {
  gradeDayLand(r, bounds, k, () => 1);
  for (let i = 0; i < r.data.length; i += 4) {
    const c = [0, 1, 2].map((n) => at0(r.data, i + n) * (DAY_LAND.yard[n] ?? 1));
    const l = 0.299 * at0(c, 0) + 0.587 * at0(c, 1) + 0.114 * at0(c, 2);
    for (let n = 0; n < 3; n++) r.data[i + n] = clamp(l + (at0(c, n) - l) * DAY_LAND.yardSat);
  }
}
