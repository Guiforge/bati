// G8L-41: one light for everything. Every standing thing's cast shadow, made at content time from its painting's own
// alpha (so a repainted or resized sprite casts its new shape on the next bake), and the warm heart / darker rim grade
// of the ground from level 6. The ground raster takes the shadows of what stands whatever the hero's ranks (decor,
// forest, walls, hedges, the statue) and the grade; each building's skirt takes its own stage's shadow.

import * as content from "@/content/village/generated/index.node";
import { type Point, project, tileAt } from "@/src/engine/core/projection";
import { islandOn } from "@/src/engine/scene/fields";
import { SUN } from "@/src/engine/scene/shadows";
import type { Entity, Rect, Scene } from "@/src/engine/scene/types";
import { at0 } from "./at0";
import { fileDigest } from "./bake-cache";
import { DAY_LOOK } from "./day-look";
import { colour, contain, fillMask, type Raster } from "./png/draw";
import { decodeArt } from "./png/index";
import { bodyKey, bodySheet } from "./png/resolve";
import { litJobs } from "./trophy-light";

type Light = "day" | "night";
/** One caster: its painting (one cell when a sheet), the box it is drawn in, and for a building its contact
 * polygons, whose middle line per column is the ground a roof's height counts from (the spike's rule). */
export type Caster = {
  art: Raster;
  box: Rect;
  foot?: readonly (readonly Point[])[];
  /** G8L-69: a wall's foot, the lowest opaque px of each column, is a contact seam (it has no contact polygons). */
  seam?: boolean;
};
/** A shadow's coverage, 0 to 1, over `rect` (whole map dp) at one px per dp: it is blurred, so no finer is needed. */
export type CastMap = { rect: Rect; w: number; h: number; a: Float32Array };

/** The kinds the ground raster bakes a shadow for: what stands at a level whatever the ranks (checked on 2026-11-26). */
const GROUND_CASTERS = new Set(["decor", "forest", "wall", "hedge", "statue", "skirtPiece"]);
/** The shadow's core is darkest at the foot and fades by this much at the top's end (bible: a near-black heart at the foot). */
// G8L-56 pass 4: 0.35 -> 0.6, the long shadow's far end soft
const FADE = 0.6;
/** A thin thing's shadow (a trunk, a post) is at most this many dp across the ground. */
const THIN = 9;
/** A row's shadow reaches at most this many dp in front of (below) its centre: the lit side gets none. */
const FRONT = 3;
/** G8L-56: the contact shadow, a building's foot polygons blurred `r` dp and added at `add` on top of the cast, so
 * every building sits on a dark seam where it meets the ground. */
export const CONTACT = { r: 2, add: 0.45 } as const;
/** G8L-69: a rampart piece's foot as a dark seam on the ground: each column's lowest opaque px and `up` dp above it
 * cast at `core`, then into CONTACT's blur (the rampart had no foot and its long shadow read as a detached patch). */
// G8L-79: `down`, the seam goes on that many dp in front of (below) the foot, fading from full to nothing, laid at `add`
// on top of the cast as its own contact term (not through the sun's wide blurs, which thinned it to nothing): the up
// band lay under the wall's own painting, so by day at 6 to 9 the rampart showed no foot on the grass and floated
// G8L-79 second pass: down 12 -> 16 and its own feather `soft` (dp, was CONTACT.r 2): a band of constant thickness
export const WALL_SEAM = { up: 2, core: 0.95, down: 16, add: 1, soft: 4 } as const;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
const lum = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;

/** One box-blur pass along rows (`along` 1) or columns (`along` w), edges clamped. */
function boxPass(a: Float32Array, w: number, h: number, r: number, rows: boolean): Float32Array {
  const o = new Float32Array(w * h);
  const [lines, len] = rows ? [h, w] : [w, h];
  const at = (line: number, i: number) => {
    const k = Math.min(len - 1, Math.max(0, i));
    return at0(a, rows ? line * w + k : k * w + line);
  };
  for (let line = 0; line < lines; line++) {
    let sum = 0;
    for (let i = -r; i <= r; i++) sum += at(line, i);
    for (let i = 0; i < len; i++) {
      o[rows ? line * w + i : i * w + line] = sum / (2 * r + 1);
      sum += at(line, i + r + 1) - at(line, i - r);
    }
  }
  return o;
}

/** Separable box blur, two passes each way (close to a Gaussian). */
function blur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  let a = src;
  for (let pass = 0; pass < 2; pass++) a = boxPass(boxPass(a, w, h, r, true), w, h, r, false);
  return a;
}

/** The caster's alpha at one px per dp over its box (snapped out to whole dp): true where it is opaque. */
function silhouette(c: Caster): { x0: number; y0: number; w: number; h: number; on: Uint8Array } {
  const s = c.art.sheet;
  const [fw, fh] = s ? s.frame : [c.art.w, c.art.h];
  const f = s ? (s.rest ?? 0) : 0;
  const [cx, cy] = s ? [(f % s.columns) * fw, Math.floor(f / s.columns) * fh] : [0, 0];
  const b = contain(c.box, fw, fh);
  const [x0, y0] = [Math.floor(b.x), Math.floor(b.y)];
  const [w, h] = [Math.ceil(b.x + b.w) - x0, Math.ceil(b.y + b.h) - y0];
  const on = new Uint8Array(Math.max(0, w * h));
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = Math.floor(((x0 + x + 0.5 - b.x) / b.w) * fw);
      const v = Math.floor(((y0 + y + 0.5 - b.y) / b.h) * fh);
      if (u < 0 || v < 0 || u >= fw || v >= fh) continue;
      if (at0(c.art.data, ((cy + v) * c.art.w + cx + u) * 4 + 3) > 100) on[y * w + x] = 1;
    }
  return { x0, y0, w, h, on };
}

/** The middle of the foot polygons' span at map x, or null past them. */
function footMiddle(foot: readonly (readonly Point[])[], x: number): number | null {
  const ys: number[] = [];
  for (const poly of foot)
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length] ?? a;
      if (a[0] <= x !== b[0] <= x) ys.push(a[1] + ((x - a[0]) / (b[0] - a[0])) * (b[1] - a[1]));
    });
  return ys.length >= 2 ? (Math.min(...ys) + Math.max(...ys)) / 2 : null;
}

type Put = (cx: number, cy: number, rx: number, ry: number, v: number) => void;
type Shape = ReturnType<typeof silhouette>;

/** Each column's foot: its lowest opaque px, or for a building the middle of its contact polygons when higher. */
function feetOf(s: Shape, c: Caster): Int32Array {
  const feet = new Int32Array(s.w).fill(-1);
  for (let x = 0; x < s.w; x++) {
    let y = s.h - 1;
    while (y >= 0 && !s.on[y * s.w + x]) y--;
    const mid = c.foot?.length ? footMiddle(c.foot, s.x0 + x + 0.5) : null;
    feet[x] = y >= 0 && mid !== null ? Math.min(y, Math.round(mid - s.y0)) : y;
  }
  return feet;
}

/** Each opaque run of a row, as [left, right) columns. */
function runsOf(s: Shape, y: number): [number, number][] {
  const runs: [number, number][] = [];
  let x = 0;
  while (x < s.w) {
    while (x < s.w && !s.on[y * s.w + x]) x++;
    const xl = x;
    while (x < s.w && s.on[y * s.w + x]) x++;
    if (x > xl) runs.push([xl, x]);
  }
  return runs;
}

/** One caster's rows, each a disc seen from above: an ellipse SUN.len x its height away along SUN.dir. */
function castRows(c: Caster, put: Put): void {
  const s = silhouette(c);
  const feet = feetOf(s, c);
  const top = Math.max(1, ...Array.from(feet).filter((f) => f >= 0));
  for (let y = 0; y < s.h; y++)
    for (const [xl, xr] of runsOf(s, y)) {
      const cx = Math.floor((xl + xr - 1) / 2);
      const foot = feet[cx] ?? -1;
      const hh = foot - y;
      if (foot < 0 || hh < 0) continue;
      const rx = Math.max(0.8, (xr - xl) / 2);
      const ry = (c.foot?.length ? rx * 0.5 : Math.min(rx * 0.5, THIN)) + 0.5;
      put(
        s.x0 + cx + 0.5 + SUN.len * hh * SUN.dir[0],
        s.y0 + foot + 0.5 + SUN.len * hh * SUN.dir[1],
        rx,
        ry,
        1 - FADE * Math.min(1, hh / top),
      );
    }
}

/**
 * The shadow of every caster over `rect`: its rows cast (castRows), a building's contact polygons filled under them,
 * then the two blurs.
 */
export function castMap(casters: readonly Caster[], rect: Rect): CastMap {
  const x0 = Math.floor(rect.x);
  const y0 = Math.floor(rect.y);
  const w = Math.ceil(rect.x + rect.w) - x0;
  const h = Math.ceil(rect.y + rect.h) - y0;
  const A = new Float32Array(w * h);
  const F = new Float32Array(w * h);
  const S = new Float32Array(w * h);
  const raise = (i: number, v: number) => {
    if (at0(A, i) < v) A[i] = v;
  };
  const put: Put = (cx, cy, rx, ry, v) => {
    const [ya, yb] = [
      Math.max(0, Math.floor(cy - ry - y0)),
      Math.min(h - 1, Math.ceil(cy + ry - y0)),
    ];
    const [xa, xb] = [
      Math.max(0, Math.floor(cx - rx - x0)),
      Math.min(w - 1, Math.ceil(cx + rx - x0)),
    ];
    for (let y = ya; y <= yb; y++) {
      const dy = y + y0 + 0.5 - cy;
      // the sun is behind on the left: nothing falls in front of a row's foot, past a sliver for the contact
      const fy = (dy / (dy > 0 ? Math.min(ry, FRONT) : ry)) ** 2;
      for (let x = xa; x <= xb; x++)
        if (((x + x0 + 0.5 - cx) / rx) ** 2 + fy <= 1) raise(y * w + x, v);
    }
  };
  for (const c of casters) {
    const local = (c.foot ?? []).map((p) => p.map(([x, y]): [number, number] => [x - x0, y - y0]));
    if (local.length)
      fillMask(w, h, local).forEach((m, i) => {
        if (m) {
          raise(i, 0.95);
          F[i] = 1;
        }
      });
    if (c.seam)
      seamOf(c, (x, y, v) => {
        const [i, j] = [Math.floor(x - x0), Math.floor(y - y0)];
        if (i < 0 || j < 0 || i >= w || j >= h) return;
        if (v >= 1) {
          raise(j * w + i, WALL_SEAM.core);
          F[j * w + i] = 1;
        }
        S[j * w + i] = Math.max(at0(S, j * w + i), v);
      });
    castRows(c, put);
  }
  const [a1, a2] = SUN.soft.map((r) => blur(A, w, h, Math.max(1, Math.round(r))));
  const foot = blur(F, w, h, CONTACT.r);
  const seam = blur(S, w, h, WALL_SEAM.soft);
  const a = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++)
    a[i] = Math.min(
      1,
      SUN.weights[0] * (a1?.[i] ?? 0) +
        SUN.weights[1] * (a2?.[i] ?? 0) +
        CONTACT.add * at0(foot, i) +
        WALL_SEAM.add * at0(seam, i),
    );
  return { rect: { x: x0, y: y0, w, h }, w, h, a };
}

/** Each column's foot and the WALL_SEAM.up dp over it at full strength, then WALL_SEAM.down dp under it fading out,
 * in map dp, given to `mark` with that strength. */
function seamOf(c: Caster, mark: (x: number, y: number, v: number) => void): void {
  const s = silhouette(c);
  const feet = feetOf(s, c);
  feet.forEach((f, x) => {
    if (f < 0) return;
    for (let u = -WALL_SEAM.down; u <= WALL_SEAM.up; u++)
      mark(s.x0 + x + 0.5, s.y0 + f - u + 0.5, u >= 0 ? 1 : (1 + u / (WALL_SEAM.down + 1)) ** 1.5);
  });
}

/** The coverage at map dp (x, y), bilinear, 0 outside. */
export function coverAt(m: CastMap, x: number, y: number): number {
  const u = x - m.rect.x - 0.5;
  const v = y - m.rect.y - 0.5;
  const [i, j] = [Math.floor(u), Math.floor(v)];
  const [fu, fv] = [u - i, v - j];
  const at = (p: number, q: number) =>
    p < 0 || q < 0 || p >= m.w || q >= m.h ? 0 : at0(m.a, q * m.w + p);
  return (
    (at(i, j) * (1 - fu) + at(i + 1, j) * fu) * (1 - fv) +
    (at(i, j + 1) * (1 - fu) + at(i + 1, j + 1) * fu) * fv
  );
}

const SHADOW = colour("isoOmbrePeinte").c;

/** G8L-63: by day the shadow multiplies the ground by DAY_LOOK.shadow.mul at full cover (always the ground darker and
 * bluer, never a near-black fill over a dark ground); by night it mixes toward isoOmbrePeinte as before. */
const SHADE_DAY = DAY_LOOK.shadow.mul;

/** The ground under a shadow: darker and bluer, its own grain kept (a mix, never a flat fill). */
export function shadeRgb(rgb: number[], a: number, light: Light): void {
  for (let c = 0; c < 3; c++) {
    const g = at0(rgb, c);
    rgb[c] =
      light === "day"
        ? g * (1 - a * (1 - (SHADE_DAY[c] ?? 1)))
        : g * (1 - a) + at0(SHADOW, c) * a * (g / 255 + 0.35);
  }
}

/** The map's shadows laid on a raster of `bounds` at `k` px per dp, mixed at the light's SUN.mix; where the raster thins
 * (G8L-69: past the land's outline, over the countryside tiles) `outside`'s shadows show as themselves, as a skirt's do
 * (shadeSkirtPixel): a rampart's shadow no longer stops at the island's edge. */
export function shadeGround(
  r: Raster,
  m: CastMap,
  bounds: Rect,
  k: number,
  light: Light,
  outside?: CastMap,
): void {
  const mix = SUN.mix[light];
  for (let y = 0; y < r.h; y++)
    for (let x = 0; x < r.w; x++) {
      const i = (y * r.w + x) * 4;
      const [mx, my] = [bounds.x + (x + 0.5) / k, bounds.y + (y + 0.5) / k];
      const a = coverAt(m, mx, my) * mix;
      if (outside && at0(r.data, i + 3) < 255)
        shadeThin(r.data, i, a, coverAt(outside, mx, my) * mix, light);
      else if (a > 0.003) shadeOpaque(r.data, i, a, light);
    }
}

/** A thinning ground pixel: its own shade `a`, the outside shadow `o` laid as itself. */
function shadeThin(d: Uint8Array, i: number, a: number, o: number, light: Light): void {
  if (a > 0.003 || o > 0.003) shadeSkirtPixel(d, i, a, light, o);
}

/** One opaque ground pixel under a shadow of cover `a`. */
function shadeOpaque(d: Uint8Array, i: number, a: number, light: Light): void {
  const px = [at0(d, i), at0(d, i + 1), at0(d, i + 2)];
  shadeRgb(px, a, light);
  for (let c = 0; c < 3; c++) d[i + c] = clamp(at0(px, c));
}

/** A ground value under a skirt's transparent pixels: the shadow there is laid as a colour over the unknown ground. */
const GROUND_GUESS = 110;
/** The shadow's colour over that ground at full cover, and its opacity per unit of cover: by night a fill at the cover
 * (G8L-41); by day (G8L-63) the multiply as a dark violet at the opacity of its darkest channel, exact on that channel
 * over any ground and on the others over GROUND_GUESS. */
const UNDER = (() => {
  const px = [GROUND_GUESS, GROUND_GUESS, GROUND_GUESS];
  shadeRgb(px, 1, "night");
  const k = 1 - Math.min(...SHADE_DAY);
  const day = SHADE_DAY.map((m) => GROUND_GUESS * (1 - (1 - m) / k));
  return { night: { c: px, k: 1 }, day: { c: day, k } };
})();

/**
 * A skirt (straight alpha, over the ground) with its building's shadow under it: the yard's own pixels shaded as the
 * ground is, and where the yard thins the shadow shows as itself, the colour a mid ground would take under it.
 */
export function shadeSkirt(r: Raster, m: CastMap, pose: Rect, k: number, light: Light): void {
  const mix = SUN.mix[light];
  for (let y = 0; y < r.h; y++)
    for (let x = 0; x < r.w; x++) {
      const a = coverAt(m, pose.x + (x + 0.5) / k, pose.y + (y + 0.5) / k) * mix;
      if (a > 0.003) shadeSkirtPixel(r.data, (y * r.w + x) * 4, a, light);
    }
}

/** One skirt pixel: the shaded yard over the shadow alone (cover `alone`, `a` when absent), straight alpha out. */
function shadeSkirtPixel(d: Uint8Array, i: number, a: number, light: Light, alone = a): void {
  const ay = at0(d, i + 3) / 255;
  const px = [at0(d, i), at0(d, i + 1), at0(d, i + 2)];
  shadeRgb(px, a, light);
  const under = UNDER[light];
  const as = alone * under.k;
  if (ay + as <= 0) return;
  const out = ay + as * (1 - ay);
  for (let c = 0; c < 3; c++)
    d[i + c] = clamp((at0(px, c) * ay + at0(under.c, c) * as * (1 - ay)) / out);
  d[i + 3] = clamp(out * 255);
}

const decoded = new Map<string, Raster>();
/** Each key's raster, decoded once per process. */
function artOf(keys: readonly string[]): Map<string, Raster> {
  const missing = new Set(keys.filter((k) => !decoded.has(k)));
  if (missing.size) for (const [k, r] of decodeArt(missing)) decoded.set(k, r);
  return decoded;
}

let litSources: Map<string, string> | undefined;
/** The painting a caster's silhouette is read from: its day sheet, else its day painting. A lit copy is read through its
 * source: the relight keeps every alpha, but the plinth bake (plinth.ts) erodes the edge of some lit copies in place
 * after the skirts are baked, so a bake reading the committed lit file (engine-skirt-raster) cast another shadow. */
const casterKey = (e: Entity): string | null => {
  const key = bodySheet(e, "day", content)?.key ?? bodyKey(e, "day", content);
  litSources ??= new Map(litJobs().map((j) => [j.out, j.source]));
  return key && (litSources.get(key) ?? key);
};

/** G8L-73: what a caster's silhouette reads besides its entity, for the bake cache's keys (castInput names the painting
 * only): the painting, the sha256 of its bytes and its sheet's frames. */
export const casterArt = (e: Entity) => {
  const k = casterKey(e);
  return k && [k, fileDigest(k), bodySheet(e, "day", content)?.sheet ?? null];
};

/** casterArt of every ground caster of a scene. */
export const groundCasterArt = (scene: Scene) =>
  [...scene.layers.objects, ...scene.layers.paintedForest]
    .filter((e) => GROUND_CASTERS.has(e.kind))
    .map(casterArt);

/** A scene entity as a caster: its day painting (the silhouette is the same by night), null without one. */
export function casterOf(e: Entity): Caster | null {
  const sheet = bodySheet(e, "day", content);
  const key = casterKey(e);
  if (!key) return null;
  const art = artOf([key]).get(key);
  if (!art) return null;
  return {
    art: sheet ? { ...art, sheet: { ...sheet.sheet, rest: sheet.sheet.rest ?? 0 } } : art,
    box: e.pose,
    ...(e.traits.shadow?.length && { foot: e.traits.shadow }),
    ...(e.kind === "wall" && { seam: true }),
  };
}

/** G8L-69: the casters whose shadow also falls past the land's outline, over the countryside tiles: the rampart. */
export const wallCasters = (casters: readonly Caster[]) => casters.filter((c) => c.seam);

/** The ground raster's casters in a scene: what stands whatever the ranks (a crown casts into its own skirt since G8L-48). */
export function groundCasters(scene: Scene): Caster[] {
  const all = [...scene.layers.objects, ...scene.layers.paintedForest];
  const keys = all
    .filter((e) => GROUND_CASTERS.has(e.kind))
    .flatMap((e) => {
      const k = casterKey(e);
      return k ? [k] : [];
    });
  artOf(keys);
  return all.flatMap((e) => (GROUND_CASTERS.has(e.kind) ? (casterOf(e) ?? []) : []));
}

/** What the digests hash for the casters: the constants and each caster's painting and box. */
export const castInput = (scene: Scene) => [
  SUN,
  FADE,
  THIN,
  FRONT,
  CONTACT,
  WALL_SEAM,
  colour("isoOmbrePeinte"),
  SHADE_DAY,
  [...scene.layers.objects, ...scene.layers.paintedForest]
    .filter((e) => GROUND_CASTERS.has(e.kind))
    .map((e) => [bodyKey(e, "day", content), e.pose]),
];

/**
 * G8L-41 L2: the heart of the village lifted and warmed, the island's rim and the land beyond darkened, cooled and
 * desaturated (a grade of the ground, never a haze), from HEART.from up: at level 1 nearly the whole frame is off the
 * island. Day values are the spike's; by night the heart lifts more, warmer, and the rim darkens more.
 */
export const HEART = {
  from: 1,
  // G8L-51: by night the heart is lit by its fires (night-light.ts), the grade keeps only the dark rim
  // G8L-56: day 0.14 -> 0.18, night 0 -> 0.06: a golden heart by day, a readable one at 9 to 12 by night
  lift: { day: DAY_LOOK.heart.lift, night: 0.06 },
  /** G8L-51: by day the island's ground in the sun, a touch more contrast and colour, fading out toward the rim. */
  sun: DAY_LOOK.heart.sun,
  /** G8L-56: the day's sun across the island from the upper left: the heart's lift times 1 + slope at the upper left
   * edge of the radius, 1 - slope at the lower right. */
  slope: { amount: 0.6, dir: [-0.6, -0.8] },
  // G8L-56: day [1.04, 1, 0.9] -> [1.08, 1.02, 0.86], the target's golden light
  warm: { day: DAY_LOOK.heart.warm, night: [1.1, 1, 0.8] },
  dark: { day: 0.18, night: 0.22 },
  cool: [-3, 0, 6],
  desat: 0.2,
  /** r' (distance over the radius) under which the heart is fully lifted, and over which the rim is fully dark. */
  inner: 0.45,
  outer: 1.05,
  /** The distance's vertical weight: the ground is foreshortened. */
  squash: 1.6,
  /** The radius is never under this, in dp. */
  minRadius: 160,
} as const;

/** The heart (the campfire's plot, the monument's from level 10) and the radius that reaches the farthest building. */
export function heartOf(scene: Scene): { at: Point; radius: number } | null {
  const buildings = scene.layers.objects.filter((e) => e.kind === "building");
  const fire = buildings.find((e) => e.configId === "campfire");
  if (!fire) return null;
  const [cx, cy] = fire.footprint.corner;
  const [sx, sy] = fire.footprint.size;
  const at = project([cx + sx / 2, cy + sy / 2]);
  const radius = Math.max(
    HEART.minRadius,
    ...buildings.map((e) =>
      Math.hypot(e.pose.x + e.pose.w / 2 - at[0], (e.pose.y + e.pose.h - at[1]) * HEART.squash),
    ),
  );
  return { at, radius };
}

/** The island share of a 5 x 5 sample 60 dp across, per 8 dp block (G8L-33's calm, generate-ground-raster SHARE). */
export function islandShare(level: number): (x: number, y: number) => number {
  const on = islandOn(content, level);
  const share = new Map<number, number>();
  return (x, y) => {
    const key = Math.floor(x / 8) * 100003 + Math.floor(y / 8);
    let s = share.get(key);
    if (s === undefined) {
      let n = 0;
      for (let i = -2; i <= 2; i++)
        for (let j = -2; j <= 2; j++) {
          const [gx, gy] = tileAt([x + i * 15, y + j * 15]);
          n += on(gx, gy) ? 1 : 0;
        }
      s = n / 25;
      share.set(key, s);
    }
    return s;
  };
}

/** G8L-69: the day land grade's island share, a tent-weighted sample `reach` steps of `step` dp each way, on 8 dp nodes
 * read bilinearly: the island's saturated grade fades into the countryside's over about 2 x reach x step dp, with no
 * block, line or cell-shaped lobe (the lawn's "cut edge and dark scalloped lobes"). */
export const LAND_SHARE = { reach: 4, step: 16 } as const;

export function islandShareWide(level: number): (x: number, y: number) => number {
  const on = islandOn(content, level);
  const nodes = new Map<number, number>();
  const { reach, step } = LAND_SHARE;
  const node = (i: number, j: number) => {
    const key = i * 100003 + j;
    let s = nodes.get(key);
    if (s === undefined) {
      let [n, w] = [0, 0];
      for (let a = -reach; a <= reach; a++)
        for (let b = -reach; b <= reach; b++) {
          const t = (reach + 1 - Math.abs(a)) * (reach + 1 - Math.abs(b));
          const [gx, gy] = tileAt([i * 8 + a * step, j * 8 + b * step]);
          n += on(gx, gy) ? t : 0;
          w += t;
        }
      s = n / w;
      nodes.set(key, s);
    }
    return s;
  };
  return (x, y) => {
    const [u, v] = [x / 8, y / 8];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [fu, fv] = [u - i, v - j];
    return (
      (node(i, j) * (1 - fu) + node(i + 1, j) * fu) * (1 - fv) +
      (node(i, j + 1) * (1 - fu) + node(i + 1, j + 1) * fu) * fv
    );
  };
}

/** The grade laid on a raster of `bounds` at `k` px per dp. */
export function gradeHeart(
  r: Raster,
  bounds: Rect,
  k: number,
  light: Light,
  heart: { at: Point; radius: number },
  share: (x: number, y: number) => number,
): void {
  const H = HEART;
  const [lift0, warm, dark] = [H.lift[light], H.warm[light], H.dark[light]];
  for (let y = 0; y < r.h; y++)
    for (let x = 0; x < r.w; x++) {
      const [wx, wy] = [bounds.x + (x + 0.5) / k, bounds.y + (y + 0.5) / k];
      const rr = Math.hypot(wx - heart.at[0], (wy - heart.at[1]) * H.squash) / heart.radius;
      const along =
        ((wx - heart.at[0]) * H.slope.dir[0] + (wy - heart.at[1]) * H.squash * H.slope.dir[1]) /
        heart.radius;
      const lift =
        lift0 *
        (1 - smooth(0, H.inner, rr) * 0.6 - smooth(H.inner, 0.85, rr) * 0.4) *
        (1 + H.slope.amount * Math.max(-1, Math.min(1, along)));
      const edge = Math.max(smooth(0.7, H.outer, rr), (1 - share(wx, wy)) * 0.85);
      const i = (y * r.w + x) * 4;
      const [R, G, B] = [at0(r.data, i), at0(r.data, i + 1), at0(r.data, i + 2)];
      const l = lum(R, G, B);
      const on = light === "day" ? 1 - edge : 0;
      const lc = l + (l - H.sun.mid) * H.sun.contrast * on;
      [R, G, B].forEach((v0, c) => {
        const v = lc + (v0 - l) * (1 - H.desat * edge + H.sun.sat * on);
        r.data[i + c] = clamp(
          v * (1 + lift * (warm[c] ?? 1)) * (1 - dark * edge) + at0(H.cool, c) * edge,
        );
      });
    }
}
