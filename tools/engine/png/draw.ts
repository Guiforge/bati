// Scene to PNG: the pure compositor (SPEC.md, Scene to PNG). RGBA, straight alpha, row-major.
import { rawColors } from "@/constants/rawColors";
import type { WavePlan } from "@/src/engine/behaviour/plan";
import { HALO_STEP, haloTable } from "@/src/engine/effects/halo";
import {
  FLAME_LIFT,
  POLE_LOOK,
  SAIL_SKEW_DEG,
  SAIL_SQUASH,
  sailTurn,
} from "@/src/engine/effects/motion";
import type { AmbianceView } from "@/src/engine/lighting/ambiance";
import { isMist, MIST } from "@/src/engine/lighting/entities";
import { LIGHT_TOKEN } from "@/src/engine/lighting/lights";
import {
  BIRD_SHADOW,
  FIGURE_SHADOW,
  figureShadowAlpha,
  NIGHT_FIGURE_BRIGHTNESS,
  nightBrightness,
  nightFigure,
  type RoadPaint,
  SOFT_CONTACT,
} from "@/src/engine/scene/art";
import { bled, GROUND_RASTER, type GroundPaint, type GroundTile } from "@/src/engine/scene/ground";
import { LAYERS } from "@/src/engine/scene/kinds";
import type { Selection } from "@/src/engine/scene/overlay";
import {
  COIN_RIM,
  COLUMN,
  COLUMN_BASE_STOPS,
  COLUMN_STOPS,
  coinFigure,
  coinLook,
  coinRim,
  coinTickPaths,
  columnShape,
  FOCUS,
  GLOW_BREATH,
  glowAlpha,
  liftLook,
  MARKER_ASPECT,
  MARKER_DP,
  MARKER_GAP_DP,
  MEDAL,
  medalFade,
  PIN_INK,
  PLAQUE,
  pinShape,
  plaqueFade,
  READY_BRIGHTNESS,
  RING,
  ringStrokes,
  SELECT,
  SELECTED_RIM,
  stopsAt,
  ticksReach,
  ticksShown,
  underTitle,
} from "@/src/engine/scene/overlay";
import type { Entity, Scene } from "@/src/engine/scene/types";
import { type ActorDraw, actorsAt } from "./actors";
import { lightsAt, type NightLight } from "./lights";

/** A sheet's grid: the raster is the whole sheet, `frame` the size of one cell, cells row-major. */
export type SheetInfo = {
  columns: number;
  rows: number;
  frame: readonly [number, number];
  frames: number;
  fps: number;
  /** When set, this frame is drawn whatever `t` is (an effect at rest). */
  rest?: number;
};
/** `sheet` present: the raster is a sheet, and one cell is drawn (frame `rest`, else floor(t * fps / 1000) mod frames). */
export type Raster = { w: number; h: number; data: Uint8Array; sheet?: SheetInfo };
export type PngInput = {
  light: "day" | "night";
  ground: readonly GroundTile[];
  /** The village level, for the plan; when absent `levelOfGround(ground)` names it. */
  level?: number;
  /** The stream's paints (`stream.paints[light]`), drawn in every tile that has `streamed`. */
  stream?: readonly GroundPaint[];
  /** Road paints, drawn in every ground tile after its paints and before the stream, clipped to the tile rect. */
  roads?: readonly RoadPaint[];
  /** The world floor the app paints under every tile: `colour` is a `#RRGGBB` or `rgba()` value, `area` in map dp. */
  floor?: { area: { x: number; y: number; w: number; h: number }; colour: string };
  scene: Scene;
  /** The light's ambiance tokens, drawn in the ambiance layer (after the day's veil) as wash and vignette. `null`: no look; `png()` fills `undefined`. */
  ambiance?: AmbianceView | null;
  /** The wave whose night lights (door glows, fireflies) are drawn at `t`; none: no lights. `png()` fills `undefined`. */
  plan?: WavePlan | null;
  /** Milliseconds into the animation, default 0. */
  t?: number;
  /** Output pixels per map dp, default 1. */
  scale?: number;
  /** The camera's zoom (screen dp per map dp), for the ready marker's constant screen size; default 1. */
  zoom?: number;
  /** G8L-81: the level's opening zoom, which the coins' and medals' fade is relative to; absent, `zoom` (the opening). */
  opening?: number;
  /** G8L-90: the folded title's scrim at the frame's foot, screen dp: the coins fade out under it (overlay.ts underTitle); absent, none. */
  scrim?: number;
  /** G8L-53: the selected building (overlay.ts selectionOf): G8L-61, the map in shade (FOCUS), its halo, then it again over them, brightened and rimmed (SELECTED_RIM); none: no selection. */
  selected?: Selection | null;
  /** An effect sheet's raster in this light by preset id (`fx.smoke.wood`): the painted cells of smoke and flames. */
  fxArt?: (id: string) => Raster | null;
  /** G8L-64: a mark's painting by its file name under assets/images/village/marks (`laurel`, `icon-legs`). */
  markArt?: (name: string) => Raster | null;
  /** G8L-74: draws a rank coin's `text` in overlay.ts NUMERAL_FONT, `size` px, centred across on x, its figures' middle on y, in `token` (index.ts: ttf.ts, which imports this module). */
  numeral?: (r: Raster, text: string, x: number, y: number, size: number, token: string) => void;
  /** G8L-70: the selected building's painting and parts in the light its lifted copy is drawn in (liftLook); absent: the scene's. */
  liftArt?: {
    image: (e: Entity) => Raster | null;
    parts: (e: Entity) => PartImage[];
  };
};
/** One slot part (not `body`) or effect rest sheet: its raster and its box in map dp (same space as `pose`). */
export type PartImage = {
  raster: Raster;
  box: { x: number; y: number; w: number; h: number };
  /** Drawn under the body (a part before it in slot order). */
  under?: true;
  /** Turned about its box's centre by sailTurn(t) (a windmill's sails). */
  turns?: true;
};

export type Pt = [number, number];
type Rgb = [number, number, number];

/** Source-over of one straight-alpha colour (alpha 0..1) on pixel i. */
export function blend(r: Raster, i: number, c: Rgb, a: number): void {
  if (a <= 0) return;
  const d = r.data;
  const da = (d[i + 3] ?? 0) / 255;
  const oa = a + da * (1 - a);
  for (let k = 0; k < 3; k++) {
    d[i + k] = Math.round(((c[k] ?? 0) * a + (d[i + k] ?? 0) * da * (1 - a)) / oa);
  }
  d[i + 3] = Math.round(oa * 255);
}

type Area = { x0: number; x1: number; y0: number; y1: number };

/** The box filter of the source area: its mean colour (alpha weighted) and mean alpha (0..1). */
function sample(img: Raster, area: Area): { c: Rgb; a: number } {
  let sw = 0;
  let sa = 0;
  const sc: Rgb = [0, 0, 0];
  for (let sy = Math.floor(area.y0); sy < area.y1; sy++) {
    const wy = Math.min(sy + 1, area.y1) - Math.max(sy, area.y0);
    for (let sx = Math.floor(area.x0); sx < area.x1; sx++) {
      const wt = wy * (Math.min(sx + 1, area.x1) - Math.max(sx, area.x0));
      const i = (sy * img.w + sx) * 4;
      const a = ((img.data[i + 3] ?? 0) / 255) * wt;
      sw += wt;
      sa += a;
      for (let k = 0; k < 3; k++) sc[k] = (sc[k] ?? 0) + (img.data[i + k] ?? 0) * a;
    }
  }
  return { c: [sc[0] / sa, sc[1] / sa, sc[2] / sa], a: sa / sw };
}

/** The box-filtered pixels of one image drawn at one box, kept across the frames of a film: [px, py, a, r, g, b] per painted pixel. */
const sampled = new WeakMap<Uint8Array, Map<string, Float64Array>>();

/** Draws an image into the box: the pixels whose centre is inside, each the box filter of the source area under it. */
export function drawImage(
  r: Raster,
  img: Raster,
  box: { x: number; y: number; w: number; h: number },
): void {
  const key = `${r.w},${r.h},${img.w},${img.h},${box.x},${box.y},${box.w},${box.h}`;
  const byBox = sampled.get(img.data) ?? new Map<string, Float64Array>();
  sampled.set(img.data, byBox);
  let px6 = byBox.get(key);
  if (!px6) {
    const kx = img.w / box.w;
    const ky = img.h / box.h;
    const from = (o: number) => Math.max(0, Math.ceil(o - 0.5));
    const to = (o: number, len: number, max: number) =>
      Math.min(max - 1, Math.ceil(o + len - 0.5) - 1);
    const out: number[] = [];
    for (let py = from(box.y); py <= to(box.y, box.h, r.h); py++) {
      for (let px = from(box.x); px <= to(box.x, box.w, r.w); px++) {
        const s = sample(img, {
          x0: Math.max(0, (px - box.x) * kx),
          x1: Math.min(img.w, (px + 1 - box.x) * kx),
          y0: Math.max(0, (py - box.y) * ky),
          y1: Math.min(img.h, (py + 1 - box.y) * ky),
        });
        out.push((py * r.w + px) * 4, s.a, ...s.c);
      }
    }
    px6 = Float64Array.from(out);
    byBox.set(key, px6);
  }
  for (let i = 0; i < px6.length; i += 5)
    blend(r, px6[i] ?? 0, [px6[i + 2] ?? 0, px6[i + 3] ?? 0, px6[i + 4] ?? 0], px6[i + 1] ?? 0);
}

const lerp = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** A quadratic from `at` through `ctl` to `end`, 8 straight steps. */
function quad(at: Pt, ctl: Pt, end: Pt): Pt[] {
  return Array.from({ length: 8 }, (_, i) => {
    const t = (i + 1) / 8;
    return lerp(lerp(at, ctl, t), lerp(ctl, end, t), t);
  });
}

/** The polygons of an SVG path of absolute M L Q T Z, curves flattened, scaled by k then shifted by (-ox, -oy). */
export function flatten(d: string, ox: number, oy: number, k = 1): Pt[][] {
  const polys: Pt[][] = [];
  let cur: Pt[] = [];
  let at: Pt = [0, 0];
  let ctl: Pt = [0, 0];
  for (const [, cmd = "", args = ""] of d.matchAll(/([MLQTZ])([^MLQTZ]*)/g)) {
    const n = Array.from(args.matchAll(/-?[\d.]+(?:e-?\d+)?/g), (m) => Number(m[0]));
    const p = (i: number): Pt => [(n[i] ?? 0) * k - ox, (n[i + 1] ?? 0) * k - oy];
    if (cmd === "M") {
      cur = [p(0)];
      polys.push(cur);
      at = p(0);
    } else if (cmd === "L") {
      at = p(0);
      cur.push(at);
    } else if (cmd === "Z") {
      at = cur[0] ?? at;
    } else {
      // Q: control then end; T: the control is the last one reflected through the current point
      const end = cmd === "Q" ? p(2) : p(0);
      ctl = cmd === "Q" ? p(0) : [2 * at[0] - ctl[0], 2 * at[1] - ctl[1]];
      cur.push(...quad(at, ctl, end));
      at = end;
    }
  }
  return polys;
}

/** Every closed edge of the polygons. */
const edges = (polys: Pt[][]): [Pt, Pt][] =>
  polys.flatMap((poly) => poly.map((a, i): [Pt, Pt] => [a, poly[(i + 1) % poly.length] ?? a]));

/** Pixels whose centre the polygons cover, nonzero winding, set to 1 in `mask` (a new one by default). */
export function fillMask(
  w: number,
  h: number,
  polys: Pt[][],
  mask = new Uint8Array(w * h),
): Uint8Array {
  const all = edges(polys);
  const col = (x: number) => Math.max(0, Math.min(w, Math.ceil(x - 0.5)));
  for (let y = 0; y < h; y++) {
    const cy = y + 0.5;
    const hits = all
      .filter(([a, b]) => a[1] <= cy !== b[1] <= cy)
      .map(([a, b]): [number, number] => [
        a[0] + ((cy - a[1]) / (b[1] - a[1])) * (b[0] - a[0]),
        b[1] > a[1] ? 1 : -1,
      ])
      .sort((p, q) => p[0] - q[0]);
    let wind = 0;
    hits.forEach(([x, dir], i) => {
      wind += dir;
      const next = hits[i + 1];
      if (wind !== 0 && next) mask.fill(1, y * w + col(x), y * w + Math.max(col(x), col(next[0])));
    });
  }
  return mask;
}

/** Pixels covered by any polygon filled alone: the union does not depend on winding. */
function unionMask(w: number, h: number, polys: Pt[][]): Uint8Array {
  const union = new Uint8Array(w * h);
  for (const poly of polys) fillMask(w, h, [poly], union);
  return union;
}

/** Is the point within r of the segment a-b? */
function near([a, b]: [Pt, Pt], x: number, y: number, r: number): boolean {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / len2));
  return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy) <= r;
}

/** Pixels whose centre is within width/2 of an edge, as a 0/1 mask. */
export function strokeMask(w: number, h: number, polys: Pt[][], width: number): Uint8Array {
  const mask = new Uint8Array(w * h);
  const r = width / 2;
  for (const seg of edges(polys)) {
    const [a, b] = seg;
    const x1 = Math.min(w - 1, Math.ceil(Math.max(a[0], b[0]) + r));
    const y1 = Math.min(h - 1, Math.ceil(Math.max(a[1], b[1]) + r));
    for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1]) - r)); y <= y1; y++) {
      for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0]) - r)); x <= x1; x++) {
        if (near(seg, x + 0.5, y + 0.5, r)) mask[y * w + x] = 1;
      }
    }
  }
  return mask;
}

/** A rawColors entry, `#RRGGBB` or `rgba(r, g, b, a)`, as its colour and alpha; an unknown name is a bug in the content. */
export function colour(name: string): { c: Rgb; a: number } {
  const raw = (rawColors as Record<string, string>)[name];
  if (raw === undefined) throw new Error(`unknown colour ${name}`);
  return parseColour(raw);
}

function parseColour(raw: string): { c: Rgb; a: number } {
  if (raw.startsWith("#")) {
    return { c: [1, 3, 5].map((i) => Number.parseInt(raw.slice(i, i + 2), 16)) as Rgb, a: 1 };
  }
  const [r = 0, g = 0, b = 0, a = 1] = Array.from(raw.matchAll(/[\d.]+/g), (m) => Number(m[0]));
  return { c: [r, g, b], a };
}

/** One pixel (x, y) in a rawColors name, blended; off the canvas draws nothing. */
export function stamp(r: Raster, x: number, y: number, name: string): void {
  if (x < 0 || y < 0 || x >= r.w || y >= r.h) return;
  const { c, a } = colour(name);
  blend(r, (y * r.w + x) * 4, c, a);
}

/** A tile's pixels (centre rule) on the canvas, and its island as a mask over them. */
export type Cell = {
  x: number;
  y: number;
  w: number;
  h: number;
  island: Uint8Array;
  tile: GroundTile;
};

export function cellOf(r: Raster, ox: number, oy: number, k: number, tile: GroundTile): Cell {
  const lo = (v: number, max: number) => Math.max(0, Math.min(max, Math.ceil(v - 0.5)));
  const x = lo(tile.rect.x * k - ox, r.w);
  const y = lo(tile.rect.y * k - oy, r.h);
  const w = lo((tile.rect.x + tile.rect.w) * k - ox, r.w) - x;
  const h = lo((tile.rect.y + tile.rect.h) * k - oy, r.h) - y;
  const island = fillMask(w, h, flatten(tile.island, ox + x, oy + y, k));
  return { x, y, w, h, island, tile };
}

/** The stream's paints when it runs through the tile. */
const streamIn = (input: PngInput, cell: Cell) => (cell.tile.streamed ? (input.stream ?? []) : []);

function paintCell(
  r: Raster,
  at: { ox: number; oy: number; k: number },
  cell: Cell,
  paints: readonly GroundPaint[],
) {
  const put = (mask: Uint8Array, clip: boolean, fill: string, opacity: number) => {
    const { c, a } = colour(fill);
    for (let p = 0; p < mask.length; p++) {
      if (!mask[p] || (clip && !cell.island[p])) continue;
      blend(
        r,
        ((cell.y + Math.floor(p / cell.w)) * r.w + cell.x + (p % cell.w)) * 4,
        c,
        a * opacity,
      );
    }
  };
  for (const paint of paints) {
    const polys = flatten(paint.d, at.ox + cell.x, at.oy + cell.y, at.k);
    put(fillMask(cell.w, cell.h, polys), paint.clip, paint.fill, paint.opacity);
    if (paint.stroke) {
      const mask = strokeMask(cell.w, cell.h, polys, paint.stroke.width * at.k);
      put(mask, paint.clip, paint.stroke.colour, 1);
    }
  }
}

/** Road paints in a tile's cell, clipped to the tile rect only; a paint's `clip` is a nonzero mask, its stroke blends at its own opacity. */
function roadCell(
  r: Raster,
  at: { ox: number; oy: number; k: number },
  cell: Cell,
  paints: readonly RoadPaint[] = [],
) {
  const put = (mask: Uint8Array, clip: Uint8Array | null, name: string, opacity: number) => {
    const { c, a } = colour(name);
    for (let p = 0; p < mask.length; p++) {
      if (!mask[p] || (clip && !clip[p])) continue;
      blend(
        r,
        ((cell.y + Math.floor(p / cell.w)) * r.w + cell.x + (p % cell.w)) * 4,
        c,
        a * opacity,
      );
    }
  };
  for (const paint of paints) {
    const polys = flatten(paint.d, at.ox + cell.x, at.oy + cell.y, at.k);
    const clip = paint.clip
      ? fillMask(cell.w, cell.h, flatten(paint.clip, at.ox + cell.x, at.oy + cell.y, at.k))
      : null;
    const { stroke } = paint;
    const jobs = [
      ...(paint.fill === "none"
        ? []
        : [
            { mask: () => fillMask(cell.w, cell.h, polys), name: paint.fill, o: paint.fillOpacity },
          ]),
      ...(stroke
        ? [
            {
              mask: () => strokeMask(cell.w, cell.h, polys, stroke.width * at.k),
              name: stroke.colour,
              o: stroke.opacity,
            },
          ]
        : []),
    ];
    for (const j of jobs) put(j.mask(), clip, j.name, j.o);
  }
}

type Box = { x: number; y: number; w: number; h: number };

/** Fills the mask's pixels with a token colour at an extra alpha factor. */
/** A cloud shadow: a flat ellipse of isoOmbreNuage at 0.13. */
const cloudPaint = (): [string, number] => ["isoOmbreNuage", 0.13];

/** A misty day's patch (fix5), as CloudShadows.tsx draws it: two ellipses, each a radial gradient o, 0.75o at 0.55, 0. */
function mistPatch(r: Raster, b: Box): void {
  const { c } = colour("isoBrume");
  const o = MIST.opacity;
  const blobs = [
    [0.42, 0.55, 0.42, 0.45],
    [0.66, 0.42, 0.32, 0.4],
  ] as const;
  const fall = (d: number) =>
    d >= 1 ? 0 : d < 0.55 ? o * (1 - (0.25 * d) / 0.55) : o * 0.75 * ((1 - d) / 0.45);
  for (let y = Math.max(0, Math.floor(b.y)); y < Math.min(r.h, Math.ceil(b.y + b.h)); y++)
    for (let x = Math.max(0, Math.floor(b.x)); x < Math.min(r.w, Math.ceil(b.x + b.w)); x++)
      for (const [cx, cy, rx, ry] of blobs) {
        const d = Math.hypot(
          (x + 0.5 - b.x - cx * b.w) / (rx * b.w),
          (y + 0.5 - b.y - cy * b.h) / (ry * b.h),
        );
        const a = fall(d);
        if (a > 0) blend(r, (y * r.w + x) * 4, c, a);
      }
}

export function fillToken(r: Raster, mask: Uint8Array, name: string, k = 1): void {
  const { c, a } = colour(name);
  for (let p = 0; p < mask.length; p++) if (mask[p]) blend(r, p * 4, c, a * k);
}

/** A figure's contact ellipse; the app's brightness filter on the host darkens the veil's colour at night, not its alpha. */
function contactShadow(r: Raster, e: Entity, local: (b: Box) => Box, light: "day" | "night") {
  if (e.traits?.contact)
    shade(r, local(e.traits.contact), nightFigure(e, light), figureShadowAlpha(light));
}

/** The contact shadow in `box` (canvas px): a soft disc squashed into it (SOFT_CONTACT), the app's View and box shadow. */
function shade(r: Raster, box: Box, _dim: boolean, alpha = 1) {
  const w = Math.max(1e-6, box.w);
  drawLight(
    r,
    {
      id: "shadow",
      kind: "effect",
      host: null,
      x: box.x + box.w / 2,
      y: box.y + box.h / 2,
      size: w * SOFT_CONTACT.core,
      blur: w * SOFT_CONTACT.blur,
      spread: w * SOFT_CONTACT.spread,
      flat: box.h / w,
      token: FIGURE_SHADOW.token,
      alpha,
    },
    (b) => b,
    1,
  );
}

/** The ellipse inscribed in a box (canvas px) as a polygon. */
const ellipse = (b: Box): Pt[][] => [
  Array.from({ length: 64 }, (_, i): Pt => {
    const t = (i / 64) * 2 * Math.PI;
    return [b.x + b.w / 2 + (Math.cos(t) * b.w) / 2, b.y + b.h / 2 + (Math.sin(t) * b.h) / 2];
  }),
];

const dimmedOf = new WeakMap<Uint8Array, Map<number, Uint8Array>>();
const framesOf = new WeakMap<Uint8Array, Map<number, Uint8Array>>();

/** A copy of the pixels. Never `data.slice()`: a decoded raster's data is a Node Buffer, whose slice is a view, so the
 * fade, dim or fill wrote into the shared painting and every later frame of a film drew it faded again (G8L-25: the
 * painted smoke vanished after a film's first frame, the "pop" the animation judge read). */
const copyOf = (data: Uint8Array): Uint8Array => new Uint8Array(data);

/** A copy of the raster with its colour channels scaled (alpha kept), the sheet grid with it. */
function dimmed(img: Raster, factor: number): Raster {
  const kept = dimmedOf.get(img.data)?.get(factor);
  if (kept) return { ...img, data: kept };
  const data = copyOf(img.data);
  for (let i = 0; i < data.length; i += 4)
    for (let k = 0; k < 3; k++)
      data[i + k] = Math.min(255, Math.round((data[i + k] ?? 0) * factor));
  if (!dimmedOf.has(img.data)) dimmedOf.set(img.data, new Map());
  dimmedOf.get(img.data)?.set(factor, data);
  return { ...img, data };
}

/** A bird's shadow: its painting filled with BIRD_SHADOW's token, its alpha scaled by BIRD_SHADOW's. */
function silhouette(img: Raster): Raster {
  const { c } = colour(BIRD_SHADOW.token);
  const data = copyOf(img.data);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = c[0];
    data[i + 1] = c[1];
    data[i + 2] = c[2];
    data[i + 3] = Math.round((data[i + 3] ?? 0) * BIRD_SHADOW.alpha);
  }
  return { ...img, data };
}

/** A copy of the raster with its alpha scaled: a figure fading at a veil (plan.ts veilAlpha), as the app's host opacity. */
export function faded(img: Raster, alpha: number): Raster {
  const data = copyOf(img.data);
  for (let i = 3; i < data.length; i += 4) data[i] = Math.round((data[i] ?? 0) * alpha);
  return { ...img, data };
}

/** The w x h image fitted inside the box, centred, aspect kept: the one rule png draws by and `partBoxes` reports. */
export function contain(b: Box, w: number, h: number): Box {
  const s = Math.min(b.w / w, b.h / h);
  return { x: b.x + (b.w - w * s) / 2, y: b.y + (b.h - h * s) / 2, w: w * s, h: h * s };
}

/** An image, or the one cell of a sheet, drawn contained in the box. */
function drawArt(r: Raster, img: Raster, outer: Box, t: number): void {
  const s = img.sheet;
  if (!s) {
    drawImage(r, img, contain(outer, img.w, img.h));
    return;
  }
  const box = contain(outer, s.frame[0], s.frame[1]);
  const f = s.rest ?? ((Math.floor((t * s.fps) / 1000) % s.frames) + s.frames) % s.frames;
  const [fw, fh] = s.frame;
  const cx = (f % s.columns) * fw;
  const cy = Math.floor(f / s.columns) * fh;
  let data = framesOf.get(img.data)?.get(f);
  if (!data) {
    data = new Uint8Array(fw * fh * 4);
    for (let y = 0; y < fh; y++) {
      const from = ((cy + y) * img.w + cx) * 4;
      data.set(img.data.subarray(from, from + fw * 4), y * fw * 4);
    }
    if (!framesOf.has(img.data)) framesOf.set(img.data, new Map());
    framesOf.get(img.data)?.set(f, data);
  }
  drawImage(r, { w: fw, h: fh, data }, box);
}

/** The parts under the body, over it, or the turning ones (the sails, drawn last). */
function drawParts(
  r: Raster,
  ps: readonly PartImage[],
  local: (b: Box) => Box,
  t: number,
  which: "under" | "over" | "turns",
): void {
  for (const p of ps) {
    const kind = p.turns ? "turns" : p.under ? "under" : "over";
    if (kind !== which) continue;
    // box-filtered to the canvas first (as leaned): a nearest-pixel turn of the full painting sparkled into a dotted edge
    if (p.turns) {
      const box = contain(local(p.box), p.raster.w, p.raster.h);
      const [w, h] = [Math.ceil(box.w) + 2, Math.ceil(box.h) + 2];
      const small: Raster = { w, h, data: new Uint8Array(w * h * 4) };
      const [ox, oy] = [Math.floor(box.x) - 1, Math.floor(box.y) - 1];
      drawArt(small, p.raster, { ...box, x: box.x - ox, y: box.y - oy }, t);
      drawTurned(r, small, { x: ox, y: oy, w, h }, sailTurn(t));
    } else drawArt(r, p.raster, local(p.box), t);
  }
}

/** A figure turned a few degrees (a step's lean): box-filtered down to the canvas first, then turned there, so the
 * nearest-pixel turn never samples the full-size painting. */
function leaned(r: Raster, img: Raster, box: Box, deg: number, t: number): void {
  const [w, h] = [Math.ceil(box.w) + 2, Math.ceil(box.h) + 2];
  const small: Raster = { w, h, data: new Uint8Array(w * h * 4) };
  const ox = Math.floor(box.x) - 1;
  const oy = Math.floor(box.y) - 1;
  drawArt(small, img, { ...box, x: box.x - ox, y: box.y - oy }, t);
  drawTurned(r, small, { x: ox, y: oy, w, h }, deg, 1, 0);
}

/** An image contained in `outer`, turned `deg` clockwise about the box's centre: nearest pixel, as fine as the sails need. */
function drawTurned(
  r: Raster,
  img: Raster,
  outer: Box,
  deg: number,
  squash = SAIL_SQUASH,
  skew = (SAIL_SKEW_DEG * Math.PI) / 180,
): void {
  const b = contain(outer, img.w, img.h);
  const [cx, cy] = [b.x + b.w / 2, b.y + b.h / 2];
  // turned in their own plane, then squashed across into the ellipse the app draws
  const sx = squash;
  const [cos, sin] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
  const reach = Math.hypot(b.w, b.h) / 2;
  const tall = reach * (1 + Math.abs(Math.tan(skew)));
  for (let y = Math.max(0, Math.floor(cy - tall)); y <= Math.min(r.h - 1, cy + tall); y++)
    for (let x = Math.max(0, Math.floor(cx - reach)); x <= Math.min(r.w - 1, cx + reach); x++) {
      // undo the wall's shear (skewY: y grows with x), then the squash
      const [dx, dy] = [(x + 0.5 - cx) / sx, y + 0.5 - cy - Math.tan(skew) * (x + 0.5 - cx)];
      // back into the unturned box
      const u = ((cos * dx + sin * dy + b.w / 2) / b.w) * img.w;
      const v = ((-sin * dx + cos * dy + b.h / 2) / b.h) * img.h;
      if (u < 0 || v < 0 || u >= img.w || v >= img.h) continue;
      const i = (Math.floor(v) * img.w + Math.floor(u)) * 4;
      const a = (img.data[i + 3] ?? 0) / 255;
      if (a > 0)
        blend(
          r,
          (y * r.w + x) * 4,
          [img.data[i] ?? 0, img.data[i + 1] ?? 0, img.data[i + 2] ?? 0],
          a,
        );
    }
}

/** The veil fills its pose with its body token; no body, or any other ambiance entity, draws nothing: the night has none (G8L-06). */
function drawAmbiance(r: Raster, e: Entity, box: Box): void {
  const token = e.slot.find((s) => s.part === "body")?.visual;
  if (e.configId === "veil" && token !== undefined)
    fillToken(r, fillMask(r.w, r.h, [rectPoly(box)]), token);
}

type Stop = { at: number; c: Rgb; a: number };

const scratch: Rgb = [0, 0, 0];

/** A CSS `radial-gradient(closest-side, ...)` at t (0 centre, 1 edge, clamped): its alpha, the colour left in `scratch`, interpolated premultiplied. */
function gradient(stops: Stop[], t: number): number {
  const hi = stops.findIndex((s) => s.at >= t);
  const b = stops[hi < 0 ? stops.length - 1 : hi] as Stop;
  const a = stops[Math.max(0, hi - 1)] as Stop;
  const f = b.at === a.at ? 1 : Math.max(0, Math.min(1, (t - a.at) / (b.at - a.at)));
  const alpha = a.a + (b.a - a.a) * f;
  for (let k = 0; k < 3; k++) {
    const [p, q] = [(a.c[k] ?? 0) * a.a, (b.c[k] ?? 0) * b.a];
    scratch[k] = alpha <= 0 ? 0 : (p + (q - p) * f) / alpha;
  }
  return alpha;
}

/**
 * Paints a closest-side ellipse gradient over the box at `opacity`, as the app's Views do.
 * `reach`: the colour past the ellipse (the vignette) fills the canvas; else only the ellipse's bounding box is visited (a pool fades to nothing).
 */
function drawGradient(r: Raster, box: Box, stops: Stop[], opacity: number, reach = false): void {
  const [cx, cy] = [box.x + box.w / 2, box.y + box.h / 2];
  const [rx, ry] = [box.w / 2, box.h / 2];
  const x0 = reach ? 0 : Math.max(0, Math.floor(cx - rx));
  const x1 = reach ? r.w : Math.min(r.w, Math.ceil(cx + rx));
  const y0 = reach ? 0 : Math.max(0, Math.floor(cy - ry));
  const y1 = reach ? r.h : Math.min(r.h, Math.ceil(cy + ry));
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const [dx, dy] = [x + 0.5 - cx, y + 0.5 - cy];
      const t = Math.hypot(dx / rx, dy / ry);
      if (t >= 1 && !reach) continue;
      blend(r, (y * r.w + x) * 4, scratch, gradient(stops, t) * opacity);
    }
  }
}

/** The wash (day only) and vignette, as components/village/engine/layers/Ambiance.tsx draws them; the cover is the `lookFrame`. */
function drawLook(r: Raster, view: AmbianceView, frame: Box): void {
  if (view.wash) {
    const { c, a } = colour(view.wash.colour);
    for (let p = 0; p < r.w * r.h; p++) blend(r, p * 4, c, a * view.wash.opacity);
  }
  drawGradient(
    r,
    frame,
    [
      { at: 0, ...colour(view.vignette.none) },
      { at: 1, ...colour(view.vignette.edge) },
    ],
    1,
    true,
  );
}

/** One flat layer for every entity's shadow, so overlaps never double. */
function shadowLayer(r: Raster, scene: Scene, bounds: Box, k: number): void {
  const all = Object.values(scene.layers)
    .flat()
    .flatMap((e) =>
      (e.traits?.shadow ?? []).map((p) =>
        p.map(([x, y]): Pt => [(x - bounds.x) * k, (y - bounds.y) * k]),
      ),
    );
  if (all.length) fillToken(r, unionMask(r.w, r.h, all), "isoOmbrePeinte");
}

/** The world floor under every tile. */
function fillFloor(r: Raster, colourValue: string, area: Box): void {
  const { c, a } = parseColour(colourValue);
  fillMask(r.w, r.h, [rectPoly(area)]).forEach((m, p) => {
    if (m) blend(r, p * 4, c, a);
  });
}

/** The box an entity's art is drawn in: a baked ground tile bleeds into its neighbours. */
const poseOf = (e: Entity) => (e.configId === GROUND_RASTER ? bled(e.pose) : e.pose);

/** A figure's raster as drawn: a bird only its shadow on the ground (BIRD_SHADOW, as Air.tsx tints and fades it), a
 * villager darker at night. */
const figureArt = (d: ActorDraw, img: Raster, dim: boolean): Raster =>
  d.kind === "air" ? silhouette(img) : dim ? dimmed(img, NIGHT_FIGURE_BRIGHTNESS) : img;

/** The plan's actors at `t`: the ground ones sit among the objects layer's statics by rank (before the r-th static go those of rank <= r, as Objects.tsx places them), the air ones follow the air layer. */
function actorPainter(
  out: Raster,
  input: PngInput,
  image: (actor: ActorDraw) => Raster | null,
  local: (b: Box) => Box,
  t: number,
) {
  const all = input.plan ? actorsAt(input.plan, input.light, t) : [];
  const ground = all.filter((d) => d.kind !== "air");
  const draw = (d: ActorDraw) => {
    const img = image(d);
    if (!img || d.alpha <= 0) return;
    const dim = nightFigure({ kind: d.kind } as Entity, input.light);
    if (d.shadow) shade(out, local(d.shadow), dim, d.alpha * figureShadowAlpha(input.light));
    const art = figureArt(d, img, dim);
    const seen = d.alpha < 1 ? faded(art, d.alpha) : art;
    if (d.deg !== 0 && d.kind === "trader") leaned(out, seen, local(d.box), d.deg, t);
    else drawArt(out, seen, local(d.box), t);
  };
  let placed = 0;
  let statics = 0;
  let inObjects = false;
  const place = (upTo: number) => {
    for (let d = ground[placed]; d && (d.rank ?? 0) <= upTo; d = ground[++placed]) draw(d);
  };
  return {
    enter: (layer: string) => {
      inObjects = layer === "objects";
    },
    beforeStatic: () => {
      if (inObjects) place(statics++);
    },
    leave: (layer: string) => {
      if (layer === "objects") place(Number.POSITIVE_INFINITY);
      if (layer === "air") for (const d of all) if (d.kind === "air") draw(d);
    },
  };
}

/**
 * The scene on a canvas of ceil(bounds) px: the ground tiles, then each layer in LAYERS order, entities in array order.
 * `parts(entity)` lists the entity's non-body slot parts in slot order, then its effects at rest; a part flagged `under`
 * (before the body in slot order) draws beneath the body, every other over it, later over earlier. Without it only bodies draw.
 * Also drawn here: `traits.shadow` polygons of every entity as one flat isoOmbrePeinte layer (after `ground`, before
 * `paintedForest`), cloudShadow ellipses (isoOmbreNuage at 0.13), the day's ambiance veil, then the look.
 */
export function drawScene(
  input: PngInput,
  image: (entity: Entity) => Raster | null,
  parts: (entity: Entity) => PartImage[] = () => [],
  actorImage: (actor: ActorDraw) => Raster | null = () => null,
): Raster {
  const { bounds } = input.scene;
  const k = input.scale ?? 1;
  const w = Math.ceil(bounds.w * k);
  const h = Math.ceil(bounds.h * k);
  const out: Raster = { w, h, data: new Uint8Array(w * h * 4) };
  const t = input.t ?? 0;
  const local = (b: Box): Box => ({
    x: (b.x - bounds.x) * k,
    y: (b.y - bounds.y) * k,
    w: b.w * k,
    h: b.h * k,
  });
  const at = { ox: bounds.x * k, oy: bounds.y * k, k };
  if (input.floor) fillFloor(out, input.floor.colour, local(input.floor.area));
  const lights = lightsOf(input, t);
  const actors = actorPainter(out, input, actorImage, local, t);
  // G8L-57: the buildings under a light column are brightened, as the app's host filter does
  const lit = new Set(
    input.scene.layers.overlay
      .filter((o) => o.slot[0]?.visual === "column")
      .map((o) => `building:${o.configId}`),
  );
  // the building's effects, then its door lantern over them, as Building.tsx mounts BuildingEffects then DoorGlow
  const ownLights = (e: Entity, dst: Raster) => {
    for (const door of [false, true])
      drawLights(
        dst,
        lights,
        (l) => l.host === e.id && (l.kind === "door") === door,
        local,
        k,
        input.fxArt,
        input.light,
      );
  };
  // `dst`: the canvas, or G8L-61's lifted copy of the selected building (drawn again over the focus), `bare`: its painted
  // parts only, as Overlay.tsx's Lifted mounts an EntityView under the rim and its effects and door light apart
  const body = (e: Entity, dst: Raster = out, bare = false) => {
    // G8L-70: the lifted copy (bare) in its own light's painting, liftLook
    const lifted = bare ? input.liftArt : undefined;
    const img = lifted ? lifted.image(e) : image(e);
    const ps = lifted ? lifted.parts(e) : parts(e);
    contactShadow(dst, e, local, input.light);
    drawParts(dst, ps, local, t, "under");
    const bright = img && brighter(img, e.id, lit);
    const dim = nightBrightness(e, input.light);
    const art = bright && dim !== 1 ? dimmed(bright, dim) : bright;
    if (art) drawArt(dst, art, local(poseOf(e)), t);
    // the windmill's sails come last, over the lights and the effects, as the app mounts them (A4)
    drawParts(dst, ps, local, t, "over");
    if (!bare) ownLights(e, dst);
    drawParts(dst, ps, local, t, "turns");
  };
  const flat = (e: Entity) => {
    const box = local(e.pose);
    if (e.kind === "cloudShadow" && isMist(e)) mistPatch(out, box);
    else if (e.kind === "cloudShadow")
      fillToken(out, fillMask(w, h, ellipse(box)), ...cloudPaint());
    else if (e.kind === "ambiance") drawAmbiance(out, e, box);
    else if (e.kind === "overlay") drawClaim(out, e, box, k / (input.zoom ?? 1), input);
    else {
      if (e.rankRule === "static") actors.beforeStatic();
      body(e);
    }
  };
  // the world layer is the floor: it draws before the baked ground tiles, never over them
  entitiesOf(out, input.scene.layers.world, undefined, bounds, local, flat);
  // every tile's world paints first, then every tile's own, each clipped to its tile
  const cells = input.ground.map((tile) => cellOf(out, at.ox, at.oy, k, tile));
  for (const cell of cells) paintCell(out, at, cell, cell.tile.world);
  for (const cell of cells) paintCell(out, at, cell, cell.tile.paints);
  for (const cell of cells) roadCell(out, at, cell, input.roads);
  for (const cell of cells) paintCell(out, at, cell, streamIn(input, cell));
  for (const layer of LAYERS.filter((l) => l !== "world")) {
    const es = input.scene.layers[layer];
    // the night has its vignette too, as the app's Ambiance draws it (G8L-06)
    const look = layer === "ambiance" ? (input.ambiance ?? undefined) : undefined;
    actors.enter(layer);
    entitiesOf(out, es, look, bounds, local, flat);
    actors.leave(layer);
    afterLayer(out, layer, lights, local, k);
    claimsAfter(out, input, local, layer);
    // G8L-61: over the focus and the halo, the selected building again, brightened and rimmed (Overlay.tsx Lifted)
    if (layer === "cloudShadows") liftSelected(out, input, k, body, ownLights);
    if (layer === "ground") afterGround(out, input, bounds, k, t, local);
  }
  return out;
}

/** G8L-61: the selected building drawn again over the focus: its painted parts lifted (`lift`), then its own lights over them. */
function liftSelected(
  out: Raster,
  input: PngInput,
  k: number,
  body: (e: Entity, dst: Raster, bare: boolean) => void,
  ownLights: (e: Entity, dst: Raster) => void,
): void {
  const id = input.selected?.id;
  const chosen = id && input.scene.layers.objects.find((o) => o.id === id);
  if (!chosen) return;
  lift(out, (dst) => body(chosen, dst, true), k, liftLook(input.light).brightness);
  ownLights(chosen, out);
}

/** A building's painting brightened as the app's host filter: READY_BRIGHTNESS under a light column. */
function brighter(img: Raster, id: string, lit: Set<string>): Raster {
  return lit.has(id) ? dimmed(img, READY_BRIGHTNESS) : img;
}

/** One pass of a Gaussian (normalised kernel `kern`, radius R) along a line: `n` samples `step` apart from `at`. */
function blurLine(
  src: Float32Array,
  dst: Float32Array,
  at: number,
  n: number,
  step: number,
  kern: number[],
): void {
  const R = (kern.length - 1) / 2;
  for (let j = 0; j < n; j++) {
    let v = 0;
    for (let i = Math.max(-R, -j); i <= Math.min(R, n - 1 - j); i++)
      v += (src[at + (j + i) * step] ?? 0) * (kern[i + R] ?? 0);
    dst[at + j * step] = v;
  }
}

/** A separable Gaussian blur (sigma px) of `a` (w x h, 0..1), clamped to 3 sigma, in place. */
function gaussian(a: Float32Array, w: number, h: number, sigma: number): void {
  const R = Math.max(1, Math.ceil(sigma * 3));
  const raw = Array.from({ length: 2 * R + 1 }, (_, i) =>
    Math.exp(-((i - R) ** 2) / (2 * sigma * sigma)),
  );
  const sum = raw.reduce((x, y) => x + y, 0);
  const kern = raw.map((v) => v / sum);
  const tmp = new Float32Array(a.length);
  for (let y = 0; y < h; y++) blurLine(a, tmp, y * w, w, 1, kern);
  for (let x = 0; x < w; x++) blurLine(tmp, a, x, h, w, kern);
}

/** The box of `r`'s painted pixels grown by `pad` (clamped to `r`), or null when nothing is painted. */
function paintedBounds(
  r: Raster,
  pad: number,
): { x0: number; y0: number; w: number; h: number } | null {
  let [x0, y0, x1, y1] = [r.w, r.h, -1, -1];
  for (let y = 0; y < r.h; y++)
    for (let x = 0; x < r.w; x++)
      if ((r.data[(y * r.w + x) * 4 + 3] ?? 0) > 0) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
  if (x1 < 0) return null;
  [x0, y0] = [Math.max(0, x0 - pad), Math.max(0, y0 - pad)];
  [x1, y1] = [Math.min(r.w - 1, x1 + pad), Math.min(r.h - 1, y1 + pad)];
  return { x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** A CSS drop shadow (no offset) of `layer` within `b`: its alpha blurred (sigma px), in `token`, laid under it. */
function dropShadow(
  layer: Raster,
  b: { x0: number; y0: number; w: number; h: number },
  sigma: number,
  token: string,
): void {
  const d = layer.data;
  const at = (x: number, y: number) => ((y + b.y0) * layer.w + x + b.x0) * 4;
  const a = new Float32Array(b.w * b.h);
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++) a[y * b.w + x] = (d[at(x, y) + 3] ?? 0) / 255;
  gaussian(a, b.w, b.h, sigma);
  const { c } = colour(token);
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++) {
      const i = at(x, y);
      const top: Rgb = [d[i] ?? 0, d[i + 1] ?? 0, d[i + 2] ?? 0];
      const ta = (d[i + 3] ?? 0) / 255;
      d.fill(0, i, i + 4);
      blend(layer, i, c, a[y * b.w + x] ?? 0);
      blend(layer, i, top, ta);
    }
}

/**
 * G8L-61: the selected building lifted over the focus, as Overlay.tsx's Lifted host filters it (overlay.ts liftFilter):
 * drawn alone by `draw`, brightened by `brightness` (liftLook), then each SELECTED_RIM drop shadow in turn under what is
 * there (its blur a radius of two standard deviations, map dp times `k`), then laid over `r`.
 */
function lift(r: Raster, draw: (dst: Raster) => void, k: number, brightness: number): void {
  const layer: Raster = { w: r.w, h: r.h, data: new Uint8Array(r.w * r.h * 4) };
  draw(layer);
  const b = paintedBounds(
    layer,
    Math.ceil(Math.max(...SELECTED_RIM.map(([v]) => v)) * k * 1.6) + 2,
  );
  if (!b) return;
  const d = layer.data;
  for (let i = 0; i < d.length; i++)
    if (i % 4 !== 3) d[i] = Math.min(255, Math.round((d[i] ?? 0) * brightness));
  for (const [blur, token] of SELECTED_RIM) dropShadow(layer, b, (blur * k) / 2, token);
  for (let y = b.y0; y < b.y0 + b.h; y++)
    for (let x = b.x0; x < b.x0 + b.w; x++) {
      const i = (y * r.w + x) * 4;
      blend(r, i, [d[i] ?? 0, d[i + 1] ?? 0, d[i + 2] ?? 0], (d[i + 3] ?? 0) / 255);
    }
}

/** An ellipse of isoLueur in `box` (canvas px) with the glow's radial profile (overlay.ts glowAlpha), scaled k about its centre. */
function glowIn(r: Raster, box: Box, k: number, light: "day" | "night"): void {
  const { c } = colour("isoLueur");
  const [cx, cy] = [box.x + box.w / 2, box.y + box.h / 2];
  const [rx, ry] = [(box.w / 2) * k, (box.h / 2) * k];
  for (let y = Math.max(0, Math.floor(cy - ry)); y < Math.min(r.h, Math.ceil(cy + ry)); y++)
    for (let x = Math.max(0, Math.floor(cx - rx)); x < Math.min(r.w, Math.ceil(cx + rx)); x++) {
      const d = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry);
      if (d < 1) blend(r, (y * r.w + x) * 4, c, glowAlpha(d, light));
    }
}

/** A disc of `name` at `alpha`, centre (cx, cy) and radius rr in canvas px, antialiased over a pixel. */
function mote(r: Raster, cx: number, cy: number, rr: number, name: string, alpha: number): void {
  const { c } = colour(name);
  for (let y = Math.max(0, Math.floor(cy - rr - 1)); y < Math.min(r.h, Math.ceil(cy + rr + 1)); y++)
    for (
      let x = Math.max(0, Math.floor(cx - rr - 1));
      x < Math.min(r.w, Math.ceil(cx + rr + 1));
      x++
    ) {
      const cover = Math.min(1, Math.max(0, rr + 0.5 - Math.hypot(x + 0.5 - cx, y + 0.5 - cy)));
      if (cover > 0) blend(r, (y * r.w + x) * 4, c, alpha * cover);
    }
}

/** G8L-57: the selected halo's bands (overlay.ts selectionOf); G8L-61: whole, over the focus; G8L-64: a soft warm glow. */
function halo(r: Raster, sel: Selection, light: "day" | "night", local: (b: Box) => Box): void {
  const { c } = colour("isoLueur");
  const k = local({ x: 0, y: 0, w: 1, h: 1 }).w;
  for (const b of sel.bands) {
    const o = local({ x: b.cx, y: b.cy, w: 0, h: 0 });
    const [rx, ry] = [b.rx * k, b.ry * k];
    for (let y = Math.max(0, Math.floor(o.y - ry)); y < Math.min(r.h, Math.ceil(o.y + ry)); y++)
      for (let x = Math.max(0, Math.floor(o.x - rx)); x < Math.min(r.w, Math.ceil(o.x + rx)); x++) {
        const d = Math.hypot((x + 0.5 - o.x) / rx, (y + 0.5 - o.y) / ry);
        if (d < 1)
          blend(r, (y * r.w + x) * 4, c, SELECT.alpha[light] * b.share * stopsAt(SELECT.stops, d));
      }
  }
}

/**
 * What the claim overlay draws under every object, as Overlay.tsx's Glows mounts it after the ambiance: the ready glows
 * (at mid breath: a still has no clock for it), G8L-64's columns (at full) and G8L-70's rings.
 */
function drawGlows(r: Raster, input: PngInput, local: (b: Box) => Box): void {
  for (const e of input.scene.layers.overlay) {
    const visual = e.slot[0]?.visual;
    const box = local(e.pose);
    if (visual === "glow") glowIn(r, box, 1 + GLOW_BREATH / 2, input.light);
    if (visual === "column") {
      columnIn(r, box, input.light);
      const scale = box.w / Math.max(1e-6, e.pose.w);
      for (const m of columnShape(box.w, box.h).motes)
        mote(r, box.x + m.x, box.y + m.y, m.r * scale, "gold100", m.a);
    }
    if (visual === "ring") ringIn(r, box, input.light);
  }
}

/** G8L-70: a ready building's ring of light (RING), as Overlay.tsx's Ring at rest; G8L-74: its brush strokes (ringStrokes). */
function ringIn(r: Raster, box: Box, light: "day" | "night"): void {
  for (const s of ringStrokes(box.w, box.h))
    fillPath(r, s.d, box.x, box.y, s.colour, RING.alpha[light] * s.alpha);
}

/** G8L-81: Plaque's drop shadow: an isoInk ellipse as the app's radial gradient (full, 0.6 at 0.55, nothing at the edge). */
function softShadow(
  r: Raster,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  alpha: number,
): void {
  const { c: ink } = colour("isoInk");
  for (let y = Math.max(0, Math.floor(cy - ry)); y < Math.min(r.h, Math.ceil(cy + ry)); y++)
    for (let x = Math.max(0, Math.floor(cx - rx)); x < Math.min(r.w, Math.ceil(cx + rx)); x++) {
      const d = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry);
      const k = d < 0.55 ? 1 - (0.4 * d) / 0.55 : Math.max(0, (0.6 * (1 - d)) / 0.45);
      if (k > 0) blend(r, (y * r.w + x) * 4, ink, alpha * k);
    }
}

/**
 * G8L-87: one coin `d` wide centred on (cx, cy) of `flat`, as Overlay.tsx's Coin: the laurel at its building's last
 * rank, the painted disc (coinLook), the night rim (COIN_RIM), the rank's number engraved. False when its disc is not
 * decoded.
 */
function coinIn(
  flat: Raster,
  mark: { rank: number; gold?: boolean; top?: boolean; of?: number },
  cx: number,
  cy: number,
  d: number,
  input: PngInput,
  screen = Number.POSITIVE_INFINITY,
): boolean {
  const look = coinLook(mark.gold);
  const disc = input.markArt?.(look.art);
  if (!disc) return false;
  const at = (side: number): Box => ({ x: cx - side / 2, y: cy - side / 2, w: side, h: side });
  const laurel = mark.top ? input.markArt?.("laurel") : null;
  if (laurel) drawImage(flat, laurel, contain(at(d * MEDAL.laurel), laurel.w, laurel.h));
  drawImage(flat, disc, contain(at(d), disc.w, disc.h));
  if (input.light === "night")
    fillPath(flat, coinRim(d), cx - d / 2, cy - d / 2, COIN_RIM.colour, COIN_RIM.alpha);
  // the ticks sit under the coin and go when it is drawn too small (ticksShown); `screen` its dp width
  if (mark.of && ticksShown(screen)) {
    const ticks = coinTickPaths(mark, d);
    if (ticks.halo) fillPath(flat, ticks.halo, cx - d / 2, cy - d / 2, "isoInk", 0.7);
    for (const path of [ticks.filled, ticks.hollow])
      if (path) fillPath(flat, path, cx - d / 2, cy - d / 2, "gold100", 1);
  }
  const { text, size } = coinFigure(mark, d);
  for (const [token, off] of [
    [look.edge, look.dy * d],
    [look.ink, 0],
  ] as const)
    input.numeral?.(flat, text, cx, cy + off, size, token);
  return true;
}

/**
 * G8L-74: a rank coin, as Overlay.tsx's Plaque at the frame's zoom (plaqueFade, relative to the level's opening): its
 * soft drop shadow, then the coin (coinIn), composed on a layer of the canvas's size around it.
 */
function plaqueIn(r: Raster, e: Entity, box: Box, input: PngInput): void {
  const mark = e.traits.mark;
  // screen dp per canvas px: the canvas is the frame at `scale` px per map dp
  const k = (input.zoom ?? 1) / (input.scale ?? 1);
  const alpha =
    plaqueFade(input.zoom ?? 1, input.opening ?? input.zoom ?? 1) *
    underTitle((box.y + box.h) * k, r.h * k, input.scrim ?? 0);
  if (!mark || alpha <= 0 || input.selected) return;
  const { shadow } = PLAQUE;
  // room for the laurel round a rank 10 coin
  const pad = Math.ceil(box.w * Math.max(shadow.ry + shadow.dy, (MEDAL.laurel - 1) / 2)) + 2;
  // the ticks hang under the coin
  const below = mark.of ? Math.ceil(ticksReach(box.w) - box.w) + 2 : pad;
  const [x0, y0] = [Math.floor(box.x) - pad, Math.floor(box.y) - pad];
  const flat: Raster = {
    w: Math.ceil(box.w) + 2 * pad,
    h: Math.ceil(box.h) + pad + Math.max(pad, below),
    data: new Uint8Array(
      (Math.ceil(box.w) + 2 * pad) * (Math.ceil(box.h) + pad + Math.max(pad, below)) * 4,
    ),
  };
  const [cx, bottom] = [box.x - x0 + box.w / 2, box.y - y0 + box.h + shadow.dy * box.w];
  softShadow(flat, cx, bottom, box.w * shadow.rx, box.w * shadow.ry, shadow.alpha);
  if (!coinIn(flat, mark, cx, box.y - y0 + box.h / 2, box.w, input, box.w * k)) return;
  drawImage(r, alpha < 1 ? faded(flat, alpha) : flat, { x: x0, y: y0, w: flat.w, h: flat.h });
}

/** What the claim overlay draws between layers: the glows after the ambiance; the focus and the halo after the cloud shadows (before the lifted building and the overlay layer). */
function claimsAfter(
  r: Raster,
  input: PngInput,
  local: (b: Box) => Box,
  layer: (typeof LAYERS)[number],
): void {
  if (layer === "ambiance") drawGlows(r, input, local);
  if (layer === "cloudShadows" && input.selected) {
    drawFocus(r, input.light);
    halo(r, input.selected, input.light, local);
  }
}

/**
 * G8L-61: while a panel is open, the whole map in shade (FOCUS), as VillageMap's two focus views: desaturated FOCUS.desat
 * (a saturation blend of black: each pixel toward its luminosity, 0.3 R + 0.59 G + 0.11 B), then isoInk at FOCUS.dim.
 */
function drawFocus(r: Raster, light: "day" | "night"): void {
  const { c } = colour("isoInk");
  const d = r.data;
  for (let i = 0; i < d.length; i += 4) {
    const [R, G, B] = [d[i] ?? 0, d[i + 1] ?? 0, d[i + 2] ?? 0];
    const l = 0.3 * R + 0.59 * G + 0.11 * B;
    d[i] = Math.round(R + (l - R) * FOCUS.desat);
    d[i + 1] = Math.round(G + (l - G) * FOCUS.desat);
    d[i + 2] = Math.round(B + (l - B) * FOCUS.desat);
    blend(r, i, c, FOCUS.dim[light]);
  }
}

/** G8L-57: a light column in `box` (canvas px), as Overlay.tsx's Column draws it at full breath: its layers under COLUMN_STOPS, then its motes. */
function columnIn(r: Raster, box: Box, light: "day" | "night"): void {
  const shape = columnShape(box.w, box.h);
  // G8L-61: the pool at its foot first, the shaft over it
  const { c: lc } = colour("isoLueur");
  const b = shape.base;
  const [bx, by] = [box.x + b.cx, box.y + b.cy];
  for (let y = Math.max(0, Math.floor(by - b.ry)); y < Math.min(r.h, Math.ceil(by + b.ry)); y++)
    for (let x = Math.max(0, Math.floor(bx - b.rx)); x < Math.min(r.w, Math.ceil(bx + b.rx)); x++) {
      const dd = Math.hypot((x + 0.5 - bx) / b.rx, (y + 0.5 - by) / b.ry);
      if (dd < 1)
        blend(
          r,
          (y * r.w + x) * 4,
          lc,
          Math.min(1, COLUMN.alpha[light] * COLUMN.base.share) * stopsAt(COLUMN_BASE_STOPS, dd),
        );
    }
  for (const l of shape.layers) {
    const { c } = colour(l.colour);
    const mask = fillMask(r.w, r.h, flatten(l.d, -box.x, -box.y));
    for (let p = 0; p < mask.length; p++) {
      if (!mask[p]) continue;
      const v = (Math.floor(p / r.w) + 0.5 - box.y) / box.h;
      blend(r, p * 4, c, COLUMN.alpha[light] * l.share * stopsAt(COLUMN_STOPS, v));
    }
  }
}

/**
 * A ready marker in `box` (canvas px), as Overlay.tsx's Marker draws it at rest: G8L-74's braise teardrop (pinShape)
 * MARKER_DP screen dp tall whatever the zoom (`px`: canvas px per screen dp), its tip on the box's bottom centre, lifted
 * MARKER_GAP_DP. Then G8L-74's rank coins (plaqueIn) and G8L-70's medals (medalIn). Glows, columns and rings draw in
 * drawGlows.
 */
function drawClaim(r: Raster, e: Entity, box: Box, px: number, input: PngInput): void {
  const visual = e.slot[0]?.visual;
  if (visual === "glow" || visual === "column" || visual === "ring") return;
  if (visual === "plaque") {
    plaqueIn(r, e, box, input);
    return;
  }
  if (visual === "medal") {
    medalIn(r, e, box, px, input);
    return;
  }
  if (visual !== "hammer") throw new Error(`unknown overlay visual: ${visual}`);
  const [h, w] = [MARKER_DP * px, MARKER_DP * px * MARKER_ASPECT];
  const [x0, y0] = [box.x + box.w / 2 - w / 2, box.y + box.h - MARKER_GAP_DP * px - h];
  const pin = pinShape(w, h);
  fillPath(r, pin.rim, x0, y0, PIN_INK.rim);
  fillPath(r, pin.body, x0, y0, PIN_INK.body);
  for (const d of pin.marks) fillPath(r, d, x0, y0, PIN_INK.mark);
}

/** The share of the ss x ss block at (x, y) a mask `w` wide covers. */
function coverOf(mask: Uint8Array, w: number, x: number, y: number, ss: number): number {
  let n = 0;
  for (let v = 0; v < ss; v++) for (let u = 0; u < ss; u++) n += mask[(y + v) * w + x + u] ?? 0;
  return n / (ss * ss);
}

/** An M/L path (its own coordinates, put at x0, y0) filled in `token` at `alpha`, anti-aliased 4 x 4 as the app's SVG renderer smooths it. */
function fillPath(r: Raster, d: string, x0: number, y0: number, token: string, alpha = 1): void {
  const SS = 4;
  const polys = flatten(d, 0, 0);
  const xs = polys.flat().map((p) => p[0] + x0);
  const ys = polys.flat().map((p) => p[1] + y0);
  const [bx, by] = [Math.floor(Math.min(...xs)), Math.floor(Math.min(...ys))];
  const [w, h] = [Math.ceil(Math.max(...xs)) - bx + 1, Math.ceil(Math.max(...ys)) - by + 1];
  const big = polys.map((p) => p.map(([x, y]): Pt => [(x + x0 - bx) * SS, (y + y0 - by) * SS]));
  const mask = fillMask(w * SS, h * SS, big);
  const { c, a } = colour(token);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const [X, Y] = [bx + i, by + j];
      if (X < 0 || Y < 0 || X >= r.w || Y >= r.h) continue;
      const n = coverOf(mask, w * SS, i * SS, j * SS, SS);
      if (n > 0) blend(r, (Y * r.w + X) * 4, c, a * alpha * n);
    }
}

/**
 * G8L-70: a best building's medal, as Overlay.tsx's Medal at the frame's zoom: G8L-81, MEDAL.dp screen dp over a short
 * stem whose foot is the box's bottom middle (its building's roof ridge); G8L-87, the stem, then the coin (coinIn).
 */
function medalIn(r: Raster, e: Entity, box: Box, px: number, input: PngInput): void {
  const mark = e.traits.mark;
  const alpha = medalFade(input.zoom ?? 1, input.opening ?? input.zoom ?? 1);
  if (!mark || alpha <= 0 || input.selected) return;
  const d = MEDAL.dp * px;
  const [cx, foot] = [box.x + box.w / 2, box.y + box.h];
  const cy = foot - MEDAL.stem * px - d / 2;
  // composed flat, then laid at alpha, as the app fades the whole host
  const pad = Math.ceil(d * MEDAL.laurel);
  const [x0, y0] = [Math.floor(cx) - pad, Math.floor(cy) - pad];
  const [fw, fh] = [2 * pad, 2 * pad + Math.ceil(MEDAL.stem * px + d / 2)];
  const flat: Raster = { w: fw, h: fh, data: new Uint8Array(fw * fh * 4) };
  const sw = MEDAL.stemW * px;
  const [sx, top, bot] = [cx - x0, cy - y0, foot - y0];
  fillPath(
    flat,
    `M${sx - sw / 2} ${top} L${sx + sw / 2} ${top} L${sx + sw / 2} ${bot} L${sx - sw / 2} ${bot} Z`,
    0,
    0,
    "isoInk",
  );
  if (!coinIn(flat, mark, cx - x0, cy - y0, d, input)) return;
  drawImage(r, alpha < 1 ? faded(flat, alpha) : flat, { x: x0, y: y0, w: flat.w, h: flat.h });
}

/** A painted cell (G8L-19c): the app's clip of `size` dp round the point, the 4 x 2 sheet behind it at the cell. */
function drawCell(r: Raster, sheet: Raster, l: NightLight, at: Box, k: number): void {
  const alpha = l.alpha ?? 1;
  const cell = {
    columns: 4,
    rows: 2,
    frame: [sheet.w / 4, sheet.h / 2] as const,
    frames: 8,
    fps: 1,
  };
  const size = l.size * k;
  const box = { x: at.x - size / 2, y: at.y - size / 2, w: size, h: size };
  const img = { ...sheet, sheet: { ...cell, rest: l.cell ?? 0 } };
  drawArt(r, alpha < 1 ? faded(img, alpha) : img, box, 0);
}

/** The CSS box-shadow of the app's View: a disc of `size`, and a shadow grown by `spread` and blurred by a 2D Gaussian of sigma blur / 2. */
export function drawLight(r: Raster, l: NightLight, local: (b: Box) => Box, k: number): void {
  const { c, a } = colour(l.token ?? LIGHT_TOKEN);
  // an rgba token's own alpha, as the app's backgroundColor draws it
  const alpha = (l.alpha ?? 1) * a;
  if (alpha <= 0) return;
  const half = ((l.len ?? 0) * k) / 2;
  const flat = l.flat ?? 1;
  const { x: cx, y: cy } = local({ x: l.x, y: l.y, w: 0, h: 0 });
  const R = (l.size / 2 + l.spread) * k;
  const sigma = (l.blur * k) / 2;
  const reach = R + 3 * sigma + 1;
  const table = haloTable(R, sigma, reach);
  for (
    let y = Math.max(0, Math.floor(cy - half - reach * flat));
    y <= Math.min(r.h - 1, Math.ceil(cy + half + reach * flat));
    y++
  )
    for (
      let x = Math.max(0, Math.floor(cx - reach));
      x <= Math.min(r.w - 1, Math.ceil(cx + reach));
      x++
    ) {
      // a capsule's distance is to its vertical segment, a disc's (half 0) to its centre
      const d = Math.hypot(x + 0.5 - cx, Math.max(0, Math.abs(y + 0.5 - cy) - half) / flat);
      const f = d / HALO_STEP;
      const i = Math.floor(f);
      const shadow =
        d >= reach ? 0 : (table[i] ?? 0) + ((table[i + 1] ?? 0) - (table[i] ?? 0)) * (f - i);
      const disc = Math.min(1, Math.max(0, (l.size * k) / 2 - d + 0.5));
      blend(r, (y * r.w + x) * 4, c, alpha * (1 - (1 - shadow) * (1 - disc)));
    }
}

const lightsOf = (input: PngInput, t: number): NightLight[] =>
  input.plan ? lightsAt(input.scene, input.plan, input.light, t) : [];

/** Over the ground layer: the buildings' cast shadows. */
function afterGround(
  r: Raster,
  input: PngInput,
  bounds: Box,
  k: number,
  _t: number,
  _local: (b: Box) => Box,
): void {
  shadowLayer(r, input.scene, bounds, k);
}

/** The fireflies float over the air layer's entities. */
function afterLayer(
  r: Raster,
  layer: string,
  lights: readonly NightLight[],
  local: (b: Box) => Box,
  k: number,
): void {
  if (layer === "air") drawLights(r, lights, (l) => l.kind === "firefly", local, k);
}

/** A standing torch's post: from the flame's foot (its cell's centre lowered by FLAME_LIFT) down `pole` dp. */
function drawPole(r: Raster, l: NightLight, local: (b: Box) => Box, light: "day" | "night"): void {
  const foot = l.y + FLAME_LIFT * l.size;
  const box = local({ x: l.x - POLE_LOOK.width / 2, y: foot, w: POLE_LOOK.width, h: l.pole ?? 0 });
  const { c, a } = colour(POLE_LOOK[light]);
  for (let y = Math.max(0, Math.round(box.y)); y < Math.min(r.h, Math.round(box.y + box.h)); y++)
    for (
      let x = Math.max(0, Math.round(box.x));
      x < Math.min(r.w, Math.round(box.x + Math.max(1, box.w)));
      x++
    )
      blend(r, (y * r.w + x) * 4, c, a);
}

function drawLights(
  r: Raster,
  lights: readonly NightLight[],
  pick: (l: NightLight) => boolean,
  local: (b: Box) => Box,
  k: number,
  fxArt?: PngInput["fxArt"],
  light: "day" | "night" = "day",
): void {
  for (const l of lights) {
    if (!pick(l) || (l.alpha ?? 1) <= 0) continue;
    if (!l.art) drawLight(r, l, local, k);
    else {
      // a painted light (a cell, a rig's part) has no disc look: without its painting it draws nothing, as the app would
      // (drawn as a disc, its missing blur made every pixel it reached NaN, then 0: it erased the door lantern under it)
      const sheet = fxArt?.(l.art);
      if (sheet) drawPainted(r, sheet, l, local, k, light);
    }
  }
}

/** A painted light: a standing torch's post under its cell, a rig's part turned, or an effect sheet's cell. */
function drawPainted(
  r: Raster,
  sheet: Raster,
  l: NightLight,
  local: (b: Box) => Box,
  k: number,
  light: "day" | "night",
): void {
  if (l.pole) drawPole(r, l, local, light);
  if (l.deg !== undefined) drawPart(r, sheet, l, local);
  else drawCell(r, sheet, l, local({ x: l.x, y: l.y, w: 0, h: 0 }), k);
}

/** Mirrors a raster across, in place. */
export function mirror(r: Raster): void {
  for (let y = 0; y < r.h; y++)
    for (let x = 0; x < r.w / 2; x++) {
      const [a, b] = [(y * r.w + x) * 4, (y * r.w + (r.w - 1 - x)) * 4];
      for (let c = 0; c < 4; c++) {
        const v = r.data[a + c] ?? 0;
        r.data[a + c] = r.data[b + c] ?? 0;
        r.data[b + c] = v;
      }
    }
}

/** A rig's part (G8L-25): box-filtered into its square first (as leaned), mirrored if it faces left, then turned about
 * the square's centre, its joint. */
function drawPart(r: Raster, img: Raster, l: NightLight, local: (b: Box) => Box): void {
  const box = local({ x: l.x - l.size / 2, y: l.y - l.size / 2, w: l.size, h: l.size });
  const [w, h] = [Math.ceil(box.w) + 2, Math.ceil(box.h) + 2];
  const small: Raster = { w, h, data: new Uint8Array(w * h * 4) };
  const [ox, oy] = [Math.floor(box.x) - 1, Math.floor(box.y) - 1];
  drawArt(small, img, { ...box, x: box.x - ox, y: box.y - oy }, 0);
  if (l.flip) mirror(small);
  const alpha = l.alpha ?? 1;
  if (alpha <= 0) return;
  drawTurned(r, alpha < 1 ? faded(small, alpha) : small, { x: ox, y: oy, w, h }, l.deg ?? 0, 1, 0);
}

/** A layer's entities in order; with a `view` (the ambiance layer): the veil, then the look, then the rest. */
function entitiesOf(
  r: Raster,
  es: readonly Entity[],
  view: AmbianceView | undefined,
  bounds: Box,
  local: (b: Box) => Box,
  flat: (e: Entity) => void,
): void {
  if (!view) {
    for (const e of es) flat(e);
    return;
  }
  const veil = es.filter((e) => e.configId === "veil");
  for (const e of veil) flat(e);
  // the look is laid on the veil's pose, the whole map's frame even in a cropped or single-building scene; a scene with no veil frames on its bounds
  drawLook(r, view, local(veil[0]?.pose ?? bounds));
  for (const e of es) if (!veil.includes(e)) flat(e);
}

const rectPoly = (b: Box): Pt[] => [
  [b.x, b.y],
  [b.x + b.w, b.y],
  [b.x + b.w, b.y + b.h],
  [b.x, b.y + b.h],
];
