// Building shadows: the contact shadow of a painted stage, the sweep of its sails, and their SVG path.
import type { StageShadow } from "../../../content/village/generated/index.node";
import { ART_CELL_PX, CELL_DP, type Point, project } from "../core/projection";
import { round3 } from "./round";
import type { Polygon } from "./types";

export type { StageShadow };
export type ShadowsOf = (id: string) => Readonly<Record<string, StageShadow>>;

/**
 * G8L-41, one light for everything (style bible §2, one length rule, never lengthened): every standing thing casts its
 * silhouette `len` x its height toward screen right, leaning `dir` a little back, in isoOmbrePeinte's colour mixed into
 * the ground at `mix` (day, night), its edge softened by two blurs of `soft` dp weighed `weights`. Baked at content
 * time (tools/engine/cast-shadows.ts); a figure's is its contact shadow stretched along the same line (art.ts footShadow).
 */
export const SUN = {
  // G8L-56 pass 4: 0.7 -> 1.25, the long late-afternoon shadows of the target give the sun's direction at a glance
  len: 1.25,
  dir: [1, -0.08],
  // G8L-56: day 0.72 -> 0.85, shadows as dense as the target's (rounds/g8l-56/targets/gold-*)
  mix: { day: 0.85, night: 0.5 },
  soft: [1.5, 7],
  weights: [0.35, 0.65],
} as const;

/** Map dp the two box blurs of SUN.soft reach past a shape (two passes each, so twice the wider radius), and a margin. */
export const CAST_PAD = 2 * SUN.soft[1] + 2;

/** The box a caster drawn in `pose` may darken: its pose stretched right by its cast and padded by the blur. A skirt holds it. */
export function castBox(pose: { x: number; y: number; w: number; h: number }) {
  const x = pose.x - CAST_PAD;
  const y = pose.y + 0.35 * pose.h - CAST_PAD;
  return {
    x: round3(x),
    y: round3(y),
    w: round3(pose.x + pose.w + SUN.len * pose.h + CAST_PAD - x),
    h: round3(pose.y + pose.h + CAST_PAD - y),
  };
}

/** components/village/iso/masque.ts:8 opaque(), re-read: that file is components/, never imported here. */
export function opaque(
  m: { pas: number; w: number; h: number; bits: string },
  u: number,
  v: number,
): boolean {
  const c = Math.floor(u / m.pas);
  const r = Math.floor(v / m.pas);
  if (u < 0 || v < 0 || c >= m.w || r >= m.h) return false;
  const car = m.bits.charAt(r * Math.ceil(m.w / 4) + (c >> 2));
  return ((Number.parseInt(car, 16) >> (3 - (c & 3))) & 1) === 1;
}

/** Samples per cell along the footprint, as the legacy contact shadow. */
const STEP = 6;
const PUSH = 0.08;

const area2 = (p: readonly Point[]) =>
  p.reduce((s, a, i) => {
    const b = p[(i + 1) % p.length] ?? a;
    return s + a[0] * b[1] - b[0] * a[1];
  }, 0);
/** Counter-clockwise on screen (y down) is a negative shoelace sum. */
const ccw = (p: Point[]): Point[] => (area2(p) > 0 ? p.reverse() : p);

/** Convex hull (monotone chain), collinear points dropped. */
function hull(points: Point[]): Point[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: Point, a: Point, b: Point) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (pts: Point[]) => {
    const h: Point[] = [];
    for (const q of pts) {
      while (h.length >= 2 && cross(h[h.length - 2] ?? q, h[h.length - 1] ?? q, q) <= 0) h.pop();
      h.push(q);
    }
    h.pop();
    return h;
  };
  return [...half(p), ...half([...p].reverse())];
}

/** Grid units: the stage's silhouette-clipped footprint hull pushed +0.08 gx and -0.08 gy. Counter-clockwise on screen. */
export function contactShadow(input: {
  plot: Point;
  footprint: Point;
  scale: number;
  anchor: Point;
  solid: (u: number, v: number) => boolean;
}): Point[] {
  const { plot, footprint: fp, scale, anchor, solid } = input;
  const k = (scale * CELL_DP) / ART_CELL_PX;
  const front = project([plot[0] + fp[0], plot[1] + fp[1]]);
  const kept: Point[] = [];
  // Hull on the integer sample indices: exact collinearity, then back to cells.
  for (let i = 0; i <= fp[0] * STEP; i++)
    for (let j = 0; j <= fp[1] * STEP; j++) {
      const [x, y] = project([plot[0] + i / STEP, plot[1] + j / STEP]);
      // Two art px above the ground point: on the painting's own edge the mask is a step short.
      if (solid(anchor[0] + (x - front[0]) / k, anchor[1] + (y - front[1]) / k - 2))
        kept.push([i, j]);
    }
  const corners: Point[] = [
    [0, 0],
    [fp[0] * STEP, 0],
    [fp[0] * STEP, fp[1] * STEP],
    [0, fp[1] * STEP],
  ];
  const shell = kept.length >= 3 ? hull(kept) : corners;
  return ccw(shell.map((c): Point => [plot[0] + c[0] / STEP + PUSH, plot[1] + c[1] / STEP - PUSH]));
}

/** Grid units: the band the sails sweep, seen from above. Counter-clockwise on screen. */
export function sailSweep(input: {
  plot: Point;
  footprint: Point;
  scale: number;
  anchor: Point;
  sheet: { w: number; h: number };
  pivot: Point;
}): Point[] {
  const { plot, footprint: fp, scale, anchor, sheet, pivot } = input;
  const k = (scale * CELL_DP) / ART_CELL_PX;
  const centre: Point = [plot[0] + fp[0] / 2, plot[1] + fp[1] / 2];
  // Slide the centre along screen right until it sits under the pivot.
  const front = project([plot[0] + fp[0], plot[1] + fp[1]]);
  const shift = (front[0] + (pivot[0] - anchor[0]) * k - project(centre)[0]) / CELL_DP;
  const half = ((Math.hypot(sheet.w, sheet.h) / 2) * k) / CELL_DP;
  const c: Point = [centre[0] + shift, centre[1] - shift];
  const T = 0.1;
  return ccw([
    [c[0] - half - T, c[1] + half - T],
    [c[0] - half + T, c[1] + half + T],
    [c[0] + half + T, c[1] - half + T],
    [c[0] + half - T, c[1] - half - T],
  ]);
}

/** Area in cell² of a polygon (either winding) inside `[gx, gy, w, h]`. */
export function overlapArea(
  poly: readonly Point[],
  rect: readonly [number, number, number, number],
): number {
  const [x, y, w, h] = rect;
  // Sutherland-Hodgman against the four half-planes of the rect.
  const edges: [number, number, number][] = [
    [1, 0, x],
    [-1, 0, -(x + w)],
    [0, 1, y],
    [0, -1, -(y + h)],
  ];
  let out: Point[] = [...poly];
  for (const [nx, ny, d] of edges) {
    const inp = out;
    out = [];
    const side = (p: Point) => nx * p[0] + ny * p[1] - d;
    inp.forEach((a, i) => {
      const b = inp[(i + 1) % inp.length] ?? a;
      const [sa, sb] = [side(a), side(b)];
      if (sa >= 0) out.push(a);
      if (sa >= 0 !== sb >= 0) {
        const t = sa / (sa - sb);
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    });
  }
  return Math.abs(area2(out)) / 2;
}

/** One closed `M..L..Z` subpath per polygon, numbers rounded to 3 decimals. */
export function shadowPath(polys: readonly Polygon[]): string {
  return polys
    .map((p) => `${p.map((c, i) => `${i ? "L" : "M"}${round3(c[0])},${round3(c[1])}`).join("")}Z`)
    .join("");
}
