// `film --ritual <building>:<from>-<to> | level`: the change ritual (G8L-24) drawn over png's frames, so an agent sees
// the moment without a device. The old and the new village are each drawn by png, blended at the reveal, and the
// ritual's painted art (scaffold, dust, light) is laid over them with the poses the app reads (src/engine/behaviour/ritual.ts).

import * as content from "@/content/village/generated/index.node";
import {
  CAPTION_TOP,
  cameraAt,
  canvasAt,
  DUST_SHAPES,
  glintAt,
  glintPeak,
  lightAt,
  lightScaleAt,
  litAt,
  PEAK_WINDOW,
  piecePuffs,
  polesAt,
  puffAt,
  puffLook,
  type RitualKind,
  revealAt,
  ritualBoxes,
  type Shot,
  windowAt,
} from "@/src/engine/behaviour/ritual";
import type { Camera } from "@/src/engine/core/camera";
import type { Point } from "@/src/engine/core/projection";
import type { Entity, Scene } from "@/src/engine/scene/types";
import { at0 } from "./at0";
import { drawLight, type Raster } from "./png/draw";
import { decodeArt } from "./png/index";
import { bodyKey } from "./png/resolve";

/** The ritual's painted art, the same files the app requires (components/village/engine/kinds/Ritual.tsx). */
const DIR = "assets/images/village/iso/rituel";
type DustLight = "day" | "night" | "lit-day" | "lit-night";
export const RITUAL_ART = {
  scaffold: (cls: string, light: "day" | "night") => `${DIR}/scaffold_${cls}.${light}.webp`,
  poles: (cls: string, light: "day" | "night") => `${DIR}/scaffold_${cls}_poles.${light}.webp`,
  dust: (v: number, k: number, light: DustLight) => `${DIR}/dust_${v}_${k}.${light}.webp`,
  spill: `${DIR}/spill.webp`,
};

export type RitualSpec = { kind: "rank"; id: string; from: number; to: number } | { kind: "level" };

/** `forge:4-5` or `level`; null when neither. */
export function parseRitual(raw: string): RitualSpec | null {
  if (raw === "level") return { kind: "level" };
  const m = /^([a-z_]+):(\d+)-(\d+)$/.exec(raw);
  return m?.[1] && Number(m[3]) > Number(m[2])
    ? { kind: "rank", id: m[1], from: Number(m[2]), to: Number(m[3]) }
    : null;
}

type Box = { x: number; y: number; w: number; h: number };

/** `src` drawn into `box` (px) with `alpha`, bilinear; `add` screens (the light, as the app's mixBlendMode) instead of covering; `flip` mirrors it. */
function blit(
  dst: Raster,
  art: Raster,
  box: Box,
  alpha: number,
  add = false,
  shown = 1,
  flip = false,
): void {
  if (alpha <= 0.002 || box.w < 1 || box.h < 1 || shown <= 0) return;
  // a painting drawn much smaller than it is: sample a box-averaged copy, as the app's mipmaps do, not every nth pixel
  const m = Math.floor(Math.min(art.w / box.w, art.h / box.h));
  const src = m >= 2 ? mipOf(art, m) : art;
  const x0 = Math.max(0, Math.floor(box.x));
  // `shown`: only the bottom part of the painting is uncovered (the frame rising from the ground)
  const y0 = Math.max(0, Math.floor(box.y + box.h * (1 - shown)));
  const x1 = Math.min(dst.w, Math.ceil(box.x + box.w));
  const y1 = Math.min(dst.h, Math.ceil(box.y + box.h));
  for (let y = y0; y < y1; y++) {
    const v = ((y + 0.5 - box.y) / box.h) * src.h - 0.5;
    for (let x = x0; x < x1; x++) {
      const f = (x + 0.5 - box.x) / box.w;
      const u = (flip ? 1 - f : f) * src.w - 0.5;
      const px = sample(src, u, v);
      over(dst, (y * dst.w + x) * 4, px, (px[3] / 255) * alpha, add);
    }
  }
}

const MIPS = new WeakMap<Raster, Map<number, Raster>>();

/** `src` averaged over m x m blocks (alpha-weighted colour), memoised. */
function mipOf(src: Raster, m: number): Raster {
  const held = MIPS.get(src) ?? new Map<number, Raster>();
  MIPS.set(src, held);
  const hit = held.get(m);
  if (hit) return hit;
  const [w, h] = [Math.floor(src.w / m), Math.floor(src.h / m)];
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) block(src, x, y, m, data, (y * w + x) * 4);
  const r = { w, h, data };
  held.set(m, r);
  return r;
}

/** Block (x, y) of m x m source pixels, averaged into `out` at `o`. */
function block(src: Raster, x: number, y: number, m: number, out: Uint8Array, o: number): void {
  let [r, g, b, a] = [0, 0, 0, 0];
  for (let dy = 0; dy < m; dy++)
    for (let dx = 0; dx < m; dx++) {
      const i = ((y * m + dy) * src.w + x * m + dx) * 4;
      const al = at0(src.data, i + 3);
      r += at0(src.data, i) * al;
      g += at0(src.data, i + 1) * al;
      b += at0(src.data, i + 2) * al;
      a += al;
    }
  const k = a > 0 ? 1 / a : 0;
  out.set([Math.round(r * k), Math.round(g * k), Math.round(b * k), Math.round(a / (m * m))], o);
}

/** One source pixel over destination pixel `i`: covering, or screened for the light. */
function over(dst: Raster, i: number, px: readonly number[], a: number, add: boolean): void {
  if (a <= 0) return;
  for (let k = 0; k < 3; k++) {
    const d = at0(dst.data, i + k);
    const s = at0(px, k);
    const screen = 255 - ((255 - d) * (255 - s)) / 255;
    dst.data[i + k] = Math.round((add ? screen : s) * a + d * (1 - a));
  }
}

function sample(src: Raster, u: number, v: number): [number, number, number, number] {
  const cu = Math.min(src.w - 1, Math.max(0, u));
  const cv = Math.min(src.h - 1, Math.max(0, v));
  const [ix, iy] = [Math.floor(cu), Math.floor(cv)];
  const [fx, fy] = [cu - ix, cv - iy];
  const out: [number, number, number, number] = [0, 0, 0, 0];
  const at = (x: number, y: number) =>
    (Math.min(src.h - 1, y) * src.w + Math.min(src.w - 1, x)) * 4;
  const [a, b, c, d] = [at(ix, iy), at(ix + 1, iy), at(ix, iy + 1), at(ix + 1, iy + 1)];
  for (let k = 0; k < 4; k++) {
    const top = at0(src.data, a + k) * (1 - fx) + at0(src.data, b + k) * fx;
    const bot = at0(src.data, c + k) * (1 - fx) + at0(src.data, d + k) * fx;
    out[k] = top * (1 - fy) + bot * fy;
  }
  // outside the source, transparent (u, v past the edge by more than half a pixel)
  if (u < -0.5 || v < -0.5 || u > src.w - 0.5 || v > src.h - 0.5) out[3] = 0;
  return out;
}

/** The frame seen through camera `c`: the raster is the opening frame's view, `c` a view of the same map. */
function camera(r: Raster, c: Camera, opening: Camera, scale: number): Raster {
  if (
    Math.abs(c.zoom - opening.zoom) < 1e-3 &&
    Math.abs(c.x - opening.x) + Math.abs(c.y - opening.y) < 0.5
  )
    return r;
  const k = opening.zoom / c.zoom;
  const [cw, ch] = [r.w * k, r.h * k];
  const cx = r.w / 2 + (c.x - opening.x) * scale;
  const cy = r.h / 2 + (c.y - opening.y) * scale;
  const x0 = Math.min(r.w - cw, Math.max(0, cx - cw / 2));
  const y0 = Math.min(r.h - ch, Math.max(0, cy - ch / 2));
  const data = new Uint8Array(r.data.length);
  for (let y = 0; y < r.h; y++)
    for (let x = 0; x < r.w; x++) {
      const px = sample(r, x0 + ((x + 0.5) / r.w) * cw - 0.5, y0 + ((y + 0.5) / r.h) * ch - 0.5);
      data.set([px[0], px[1], px[2], 255], (y * r.w + x) * 4);
    }
  return { w: r.w, h: r.h, data };
}

/** The glint: a soft slanted band of warm light crossing the new painting once, inside its painted silhouette only. */
function glint(out: Raster, body: Raster | undefined, box: Box, k: number, peak: number): void {
  if (k < 0 || !body) return;
  const band = box.w * 0.3;
  const centre = box.x - band + k * (box.w + 2 * band);
  const a = peak * Math.sin(Math.PI * k);
  for (let y = Math.max(0, Math.floor(box.y)); y < Math.min(out.h, box.y + box.h); y++) {
    const mid = centre - (y - box.y) * 0.35;
    const v = ((y + 0.5 - box.y) / box.h) * body.h - 0.5;
    for (let x = Math.max(0, Math.floor(mid - band)); x < Math.min(out.w, mid + band); x++) {
      const inside = sample(body, ((x + 0.5 - box.x) / box.w) * body.w - 0.5, v)[3] / 255;
      if (inside <= 0.01) continue;
      const d = (x - mid) / band;
      lighten(out, (y * out.w + x) * 4, a * inside * Math.max(0, 1 - d * d));
    }
  }
}

/** Pixel `i` warmed and lightened by `w`, the more the lighter it already is (a sheen, not a stripe of paint). */
function lighten(out: Raster, i: number, w: number): void {
  const warm = [255, 214, 150];
  for (let c = 0; c < 3; c++) {
    const v = at0(out.data, i + c);
    out.data[i + c] = Math.round(v + (at0(warm, c) - v) * w * (0.35 + (0.65 * v) / 255));
  }
}

/** Copies `after` over `out` with `alpha` inside `box` (px) where the two frames differ: one piece fading in. */
function pieceIn(out: Raster, before: Raster, after: Raster, box: Box, alpha: number): void {
  if (alpha <= 0.002) return;
  const x0 = Math.max(0, Math.floor(box.x));
  const y0 = Math.max(0, Math.floor(box.y));
  const x1 = Math.min(out.w, Math.ceil(box.x + box.w));
  const y1 = Math.min(out.h, Math.ceil(box.y + box.h));
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const i = (y * out.w + x) * 4;
      for (let k = 0; k < 3; k++) {
        const b = at0(after.data, i + k);
        if (b === before.data[i + k]) continue;
        out.data[i + k] = Math.round(b * alpha + at0(out.data, i + k) * (1 - alpha));
      }
    }
}

type Start = {
  delay: number;
  kind: RitualKind;
  top?: number;
  grow?: number;
  windows?: readonly Point[];
};

/**
 * The ritual's frames at ritual times `ts`. A rank: png's frames of the old and the new building, cut at the reveal
 * (under full dust). A level: `before` is the new level without its new pieces, each piece fading in from `after` at
 * its own reveal. Over both, each started entity's frame, canvas, dust, light and glint, back to front; then the
 * camera's shots.
 */
export function ritualFrames(a: {
  scene: Scene;
  starts: ReadonlyMap<string, Start>;
  shots: readonly Shot[];
  opening: Camera;
  light: "day" | "night";
  scale: number;
  ts: readonly number[];
  before: readonly Raster[];
  after: readonly Raster[];
  /** The caption as the app draws it (a pre-drawn line, px at scale 1), and its opacity at each ritual time. */
  caption?: { art: Raster; at: (t: number) => number; area: number };
}): Raster[] {
  const keys = new Set([RITUAL_ART.spill]);
  for (const c of ["s", "m", "l"]) {
    keys.add(RITUAL_ART.scaffold(c, a.light));
    keys.add(RITUAL_ART.poles(c, a.light));
  }
  const lit = a.light === "day" ? "lit-day" : "lit-night";
  for (let v = 0; v < DUST_SHAPES; v++)
    for (let k = 0; k < 3; k++) {
      keys.add(RITUAL_ART.dust(v, k, a.light));
      keys.add(RITUAL_ART.dust(v, k, lit));
    }
  // the glint crosses each played body's own painting (the app tints that painting): its sprite, for its alpha
  const bodies = new Map(
    a.scene.layers.objects
      .filter((e) => a.starts.has(e.id) && a.starts.get(e.id)?.kind !== "piece")
      .flatMap((e) => {
        const key = bodyKey(e, a.light, content);
        return key ? [[e.id, key] as const] : [];
      }),
  );
  for (const key of bodies.values()) keys.add(key);
  const art = decodeArt(keys);
  const body = (id: string) => {
    const key = bodies.get(id);
    return key ? art.get(key) : undefined;
  };
  const get = (k: string) => art.get(k) as Raster;
  const { bounds } = a.scene;
  const px = (b: Box): Box => ({
    x: (b.x - bounds.x) * a.scale,
    y: (b.y - bounds.y) * a.scale,
    w: b.w * a.scale,
    h: b.h * a.scale,
  });
  const played = a.scene.layers.objects
    .filter((e): e is Entity => a.starts.has(e.id))
    .sort((p, q) => p.pose.y + p.pose.h - (q.pose.y + q.pose.h));
  const rank = played.some((e) => a.starts.get(e.id)?.kind === "rank");
  return a.ts.map((t, k) => {
    const before = a.before[k] as Raster;
    const after = a.after[k] as Raster;
    const out = rank
      ? revealAt(t, "rank") >= 1
        ? { ...after, data: after.data.slice() }
        : { ...before, data: before.data.slice() }
      : { ...before, data: before.data.slice() };
    if (!rank)
      for (const e of played) {
        const s = a.starts.get(e.id) as Start;
        pieceIn(out, before, after, px(e.pose), revealAt(t - s.delay, s.kind));
      }
    const o = { px, scale: a.scale, get, light: a.light, body };
    for (const e of played) beats(out, e, a.starts.get(e.id) as Start, t, o);
    const framed = camera(out, cameraAt(t, a.opening, a.shots), a.opening, a.scale);
    if (a.caption) drawCaption(framed, a.caption, t);
    return framed;
  });
}

type Beats = {
  px: (b: Box) => Box;
  scale: number;
  get: (k: string) => Raster;
  light: "day" | "night";
  body: (id: string) => Raster | undefined;
};

/** The caption over the framed view, as the app lays it: centred, near the top of the map box. */
function drawCaption(
  out: Raster,
  c: { art: Raster; at: (t: number) => number; area: number },
  t: number,
): void {
  const k = c.at(t);
  if (k <= 0) return;
  // px per screen dp in the framed view; the art is drawn at 2 px per dp
  const dp = out.w / c.area;
  const [w, h] = [(c.art.w * dp) / 2, (c.art.h * dp) / 2];
  blit(out, c.art, { x: (out.w - w) / 2, y: CAPTION_TOP * dp, w, h }, k);
}

/** One entity's frame, canvas, dust, light, windows and glint at time t. */
function beats(
  out: Raster,
  e: Entity,
  { delay, kind, top, grow, windows }: Start,
  t: number,
  o: Beats,
): void {
  const at = t - delay;
  const box = ritualBoxes(e, top, grow);
  const sc = o.px(box.scaffold);
  blit(out, o.get(RITUAL_ART.poles(box.scaffoldClass, o.light)), sc, 1, false, polesAt(at, kind));
  blit(out, o.get(RITUAL_ART.scaffold(box.scaffoldClass, o.light)), sc, canvasAt(at, kind));
  const puffs = kind === "piece" ? piecePuffs(e, grow) : box.puffs;
  puffs.forEach((p, i) => {
    puff(out, p, at, kind, i, o);
  });
  if (kind === "piece") return;
  const s = lightScaleAt(at, kind);
  const g = o.px(box.light);
  blit(
    out,
    o.get(RITUAL_ART.spill),
    { x: g.x + (g.w * (1 - s)) / 2, y: g.y + (g.h * (1 - s)) / 2, w: g.w * s, h: g.h * s },
    lightAt(at, kind, o.light === "night"),
    true,
  );
  const n = windows?.length ?? 0;
  (windows ?? []).forEach(([x, y], j) => {
    const alpha = windowAt(at, kind, j, n);
    if (alpha > 0.002)
      drawLight(
        out,
        { id: "", kind: "effect", host: null, x, y, ...PEAK_WINDOW, alpha },
        o.px,
        o.scale,
      );
  });
  glint(out, o.body(e.id), o.px(e.pose), glintAt(at, kind), glintPeak(o.light === "night"));
}

/** One puff: its three painted moments, weighted, swelling from its foot, lit from inside as the reveal comes. */
function puff(out: Raster, p: Box, at: number, kind: RitualKind, i: number, o: Beats): void {
  const alpha = puffAt(at, kind, i, "alpha");
  if (alpha <= 0.002) return;
  const sc = puffAt(at, kind, i, "scale");
  const q = o.px({
    x: p.x + (p.w * (1 - sc)) / 2,
    y: p.y + p.h * (1 - sc),
    w: p.w * sc,
    h: p.h * sc,
  });
  const { v, flip } = puffLook(i);
  const lit = litAt(at, kind, o.light === "night");
  const warm = o.light === "day" ? "lit-day" : "lit-night";
  const stages = ["stage0", "stage1", "stage2"] as const;
  stages.forEach((st, k) => {
    const w = alpha * puffAt(at, kind, i, st);
    blit(out, o.get(RITUAL_ART.dust(v, k, o.light)), q, w, false, 1, flip);
    // the lit copy over it, as the app's lit layer fades in over the plain one
    blit(out, o.get(RITUAL_ART.dust(v, k, warm)), q, w * lit, false, 1, flip);
  });
}
