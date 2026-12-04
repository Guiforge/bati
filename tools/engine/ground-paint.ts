// The painted layers of the ground bake (G8L-02): content/village/map/ground-paint.json names images under
// content/village/paint/ground/, each laid over the code fills of a ground tile by a mask the engine owns: the
// level's lawn for an interior, the road bands for a road material, nothing for a rim or a dressing. Every pixel is a
// function of its map position alone, so neighbouring tiles agree in their shared bleed and no seam shows.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { z } from "zod";
import { at0 } from "./at0";
import { ROOT } from "./format";
import { blend, cellOf, fillMask, flatten, type PngInput, type Raster } from "./png/draw";
import type { groundPaint } from "./schema/groundPaint";
import { validateContent } from "./validate";

export const GROUND_PAINT_PATH = "content/village/map/ground-paint.json";
export const GROUND_PAINT_DIR = "content/village/paint/ground";

type Spec = z.infer<typeof groundPaint>;
type PaintEntry = Spec["day"][number];
/** The JSON with the folder its sources are read from. */
export type GroundPaintSpec = Spec & { dir: string };
export type PaintLayer = PaintEntry & { raster: Raster };

const KIND_ORDER: readonly PaintEntry["kind"][] = ["interior", "rim", "road", "stream", "dressing"];

/** The checked JSON; a schema error or a missing source throws, naming it. */
export function loadGroundPaint(
  file = path.join(ROOT, GROUND_PAINT_PATH),
  dir = path.join(ROOT, GROUND_PAINT_DIR),
): GroundPaintSpec {
  const data: unknown = JSON.parse(fs.readFileSync(file, "utf8"));
  const bad = validateContent("ground-paint", data)[0];
  if (bad) throw new Error(`${bad.path}: expected ${bad.expected}, found ${bad.found}`);
  const spec = data as Spec;
  for (const e of [...spec.day, ...spec.night])
    if (!fs.existsSync(path.join(dir, e.source)))
      throw new Error(`ground paint: no source ${path.join(GROUND_PAINT_DIR, e.source)}`);
  return { ...spec, dir };
}

/** A level's layers in a light, in drawing order: by kind, then as listed. */
export function layersFor(
  spec: GroundPaintSpec,
  level: number,
  light: "day" | "night",
): PaintEntry[] {
  const on = spec[light].filter((e) => e.from <= level && level <= e.until);
  return KIND_ORDER.flatMap((k) => on.filter((e) => e.kind === k));
}

const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex").slice(0, 16);

/** What a level's paint adds to the ground input digest: each layer with its source's bytes digest in place of its name. */
export function paintDigestInput(spec: GroundPaintSpec, level: number, light: "day" | "night") {
  return layersFor(spec, level, light).map((e) => ({
    ...e,
    source: sha(fs.readFileSync(path.join(spec.dir, e.source))),
  }));
}

const decoded = new Map<string, Raster>();

/** A source decoded through the codec's decode mode, kept by its bytes digest for the rest of the process. */
export function decodeSource(file: string, renderDir: string, cacheDir: string): Raster {
  const hash = sha(fs.readFileSync(file));
  const kept = decoded.get(hash);
  if (kept) return kept;
  fs.mkdirSync(cacheDir, { recursive: true });
  // G8L-73: a folder of its own, the parallel ground children share cacheDir and would read each other's half files
  const dir = fs.mkdtempSync(path.join(cacheDir, "decode-"));
  let b: Buffer;
  try {
    execFileSync(process.execPath, [path.join(renderDir, "codec.mjs"), "decode", dir, file, hash], {
      maxBuffer: 1 << 30,
    });
    b = fs.readFileSync(path.join(dir, `${hash}.rgba`));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  const r = { w: b.readUInt32BE(0), h: b.readUInt32BE(4), data: new Uint8Array(b.subarray(8)) };
  decoded.set(hash, r);
  return r;
}

/** The layers of a level and light with their pixels. */
export function paintLayers(
  spec: GroundPaintSpec,
  level: number,
  light: "day" | "night",
  renderDir: string,
  cacheDir: string,
): PaintLayer[] {
  return layersFor(spec, level, light).map((e) => ({
    ...e,
    raster: decodeSource(path.join(spec.dir, e.source), renderDir, cacheDir),
  }));
}

type Masks = { lawn: Uint8Array; stream: Uint8Array; inCells: Uint8Array };
/** No pixel excluded: a stream layer is cut by the stream itself, not kept off it. */
const NOWHERE = new Uint8Array(0);

/** Per tile cell, as drawScene draws it: the lawn (a tile's first paint, the grass outline), the stream when the tile has it, and the cell itself. */
function masksOf(out: Raster, input: PngInput): Masks {
  const k = input.scale ?? 1;
  const ox = input.scene.bounds.x * k;
  const oy = input.scene.bounds.y * k;
  const m: Masks = {
    lawn: new Uint8Array(out.w * out.h),
    stream: new Uint8Array(out.w * out.h),
    inCells: new Uint8Array(out.w * out.h),
  };
  for (const tile of input.ground) {
    const cell = cellOf(out, ox, oy, k, tile);
    const local = (d: string) => fillMask(cell.w, cell.h, flatten(d, ox + cell.x, oy + cell.y, k));
    const put = (into: Uint8Array, mask: Uint8Array | null) => {
      for (let p = 0; p < cell.w * cell.h; p++)
        if (!mask || mask[p])
          into[(cell.y + Math.floor(p / cell.w)) * out.w + cell.x + (p % cell.w)] = 1;
    };
    put(m.inCells, null);
    const lawn = tile.paints[0];
    if (lawn) put(m.lawn, local(lawn.d));
    if (tile.streamed) for (const s of input.stream ?? []) put(m.stream, local(s.d));
  }
  return m;
}

/**
 * G8L-43: a road band's edge walked, not ruled. The band is box-blurred `blurDp` across (rounding its corners and its
 * dead ends) and cut at 0.5 moved by `wobble` of a three-octave value noise (the widest lets the width breathe) of the map position, so the edge wanders in
 * and out by a couple of dp; where it pulls in, the interior's grass shows. Off the lawn the band is kept whole, since
 * nothing painted lies under it there. Every pixel is a function of its map position (the band is rasterised past the
 * tile by the blur's reach), so tiles still agree in their bleed.
 */
export const ROAD_EDGE = {
  blurDp: 4,
  wobble: 0.3,
  periodsDp: [9, 3.5],
  weights: [0.65, 0.35],
} as const;

const unitHash = (i: number, j: number, seed: number) => {
  let h = (seed ^ Math.imul(i, 374761393) ^ Math.imul(j, 668265263)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};

/** Smooth value noise in [0, 1] on a lattice of 1. */
function valueNoise(x: number, y: number, seed: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const s = (t: number) => t * t * (3 - 2 * t);
  const u = s(x - i);
  const v = s(y - j);
  const top = unitHash(i, j, seed) * (1 - u) + unitHash(i + 1, j, seed) * u;
  const bottom = unitHash(i, j + 1, seed) * (1 - u) + unitHash(i + 1, j + 1, seed) * u;
  return top * (1 - v) + bottom * v;
}

/** A running box sum of radius r along rows (`step` 1) or columns (`step` w), in place on a copy. */
function boxBlur(
  src: Float32Array,
  w: number,
  h: number,
  r: number,
  alongRows: boolean,
): Float32Array {
  const out = new Float32Array(src.length);
  const [lines, len] = alongRows ? [h, w] : [w, h];
  const at = (line: number, t: number) => (alongRows ? line * w + t : t * w + line);
  for (let line = 0; line < lines; line++) {
    let sum = 0;
    for (let t = -r; t <= r; t++) sum += at0(src, at(line, Math.min(len - 1, Math.max(0, t))));
    for (let t = 0; t < len; t++) {
      out[at(line, t)] = sum / (2 * r + 1);
      sum +=
        at0(src, at(line, Math.min(len - 1, t + r + 1))) - at0(src, at(line, Math.max(0, t - r)));
    }
  }
  return out;
}

/** The road bands of these looks, rasterised `pad` px past the canvas on every side. */
function paddedBand(
  out: Raster,
  input: PngInput,
  looks: readonly string[],
  pad: number,
): Uint8Array {
  const k = input.scale ?? 1;
  const [w, h] = [out.w + 2 * pad, out.h + 2 * pad];
  const band = new Uint8Array(w * h);
  for (const p of input.roads ?? [])
    if (looks.includes(p.key) && p.fill !== "none")
      fillMask(
        w,
        h,
        flatten(p.d, input.scene.bounds.x * k - pad, input.scene.bounds.y * k - pad, k),
        band,
      );
  return band;
}

/** The cut of the blurred band at a map point: 0.5 moved by the edge noise. */
function edgeCut(x: number, y: number): number {
  const n = ROAD_EDGE.periodsDp.reduce(
    (sum, p, o) => sum + at0(ROAD_EDGE.weights, o) * valueNoise(x / p, y / p, 43 + o),
    0,
  );
  return 0.5 + ROAD_EDGE.wobble * (2 * n - 1);
}

/** The road bands of these looks over the canvas, inside the tile cells, their edges walked (ROAD_EDGE). */
function roadMask(out: Raster, input: PngInput, looks: readonly string[], m: Masks): Uint8Array {
  const k = input.scale ?? 1;
  const { x: bx, y: by } = input.scene.bounds;
  const pad = Math.ceil(ROAD_EDGE.blurDp * k);
  const w = out.w + 2 * pad;
  const band = paddedBand(out, input, looks, pad);
  const r = Math.max(1, Math.round((ROAD_EDGE.blurDp * k) / 2));
  const soft = boxBlur(
    boxBlur(Float32Array.from(band), w, out.h + 2 * pad, r, true),
    w,
    out.h + 2 * pad,
    r,
    false,
  );
  const mask = new Uint8Array(out.w * out.h);
  for (let i = 0; i < mask.length; i++) {
    const [px, py] = [i % out.w, Math.floor(i / out.w)];
    const j = (py + pad) * w + px + pad;
    const b = at0(soft, j);
    if (!m.inCells[i] || (b <= 0.5 - ROAD_EDGE.wobble && !band[j])) continue;
    const kept = !m.lawn[i] && band[j] === 1;
    mask[i] = kept || b > edgeCut(bx + (px + 0.5) / k, by + (py + 0.5) / k) ? 1 : 0;
  }
  return mask;
}

/** Bilinear sample of a straight-alpha image at (u, v) in its pixels, centres at +0.5: colour weighted by alpha. */
export function sampleAt(img: Raster, u: number, v: number, c: [number, number, number]): number {
  const x = Math.min(Math.max(u - 0.5, 0), img.w - 1);
  const y = Math.min(Math.max(v - 0.5, 0), img.h - 1);
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(x0 + 1, img.w - 1);
  const y1 = Math.min(y0 + 1, img.h - 1);
  const fx = x - x0;
  const fy = y - y0;
  let a = 0;
  c[0] = c[1] = c[2] = 0;
  for (const [sx, sy, wt] of [
    [x0, y0, (1 - fx) * (1 - fy)],
    [x1, y0, fx * (1 - fy)],
    [x0, y1, (1 - fx) * fy],
    [x1, y1, fx * fy],
  ] as const) {
    const i = (sy * img.w + sx) * 4;
    const w = (wt * at0(img.data, i + 3)) / 255;
    a += w;
    c[0] += w * at0(img.data, i);
    c[1] += w * at0(img.data, i + 1);
    c[2] += w * at0(img.data, i + 2);
  }
  if (a > 0) {
    c[0] /= a;
    c[1] /= a;
    c[2] /= a;
  }
  return a;
}

/** One layer over the canvas where `mask` is set (everywhere when null) and `stream` is not, stretched to its box. */
function drawLayer(
  out: Raster,
  input: PngInput,
  layer: PaintLayer,
  mask: Uint8Array | null,
  stream: Uint8Array,
): void {
  const k = input.scale ?? 1;
  const { bounds } = input.scene;
  const { box, raster } = layer;
  const kx = raster.w / box.w;
  const ky = raster.h / box.h;
  const c: [number, number, number] = [0, 0, 0];
  // pixel centres inside the box: [lo, hi) on each axis
  const lo = (o: number, b: number) => Math.max(0, Math.ceil((b - o) * k - 0.5));
  const hi = (o: number, b: number, max: number) => Math.min(max, Math.ceil((b - o) * k - 0.5));
  for (let py = lo(bounds.y, box.y); py < hi(bounds.y, box.y + box.h, out.h); py++) {
    const v = (bounds.y + (py + 0.5) / k - box.y) * ky;
    for (let px = lo(bounds.x, box.x); px < hi(bounds.x, box.x + box.w, out.w); px++) {
      const i = py * out.w + px;
      if ((mask && !mask[i]) || stream[i]) continue;
      const a = sampleAt(raster, (bounds.x + (px + 0.5) / k - box.x) * kx, v, c);
      blend(out, i * 4, c, a);
    }
  }
}

/** The stream's pixels of a drawn ground canvas (G8L-60: the night grade's water). */
export const streamMaskOf = (out: Raster, input: PngInput): Uint8Array =>
  masksOf(out, input).stream;

/** Lays the layers over a drawn ground canvas, in order: an interior over the lawn, a road over its bands, the rest uncut; never over the stream, whose geometry stays the engine's as the roads' does (bridges and banks sit on it), except a stream layer (G8L-36), drawn inside it only: the water painted, the course the engine's. */
export function paintGround(out: Raster, input: PngInput, layers: readonly PaintLayer[]): void {
  if (layers.length === 0) return;
  const m = masksOf(out, input);
  for (const layer of layers) {
    const mask =
      layer.kind === "interior"
        ? m.lawn
        : layer.kind === "road"
          ? roadMask(out, input, layer.looks ?? [], m)
          : layer.kind === "stream"
            ? m.stream
            : null;
    drawLayer(out, input, layer, mask, layer.kind === "stream" ? NOWHERE : m.stream);
  }
}
