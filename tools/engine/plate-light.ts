// G8L-79: the ground plate a building's night painting carries (the farm's garden, the training ring's floor, the tent's
// and the quarry's earth) takes the ground's firelight, so it is never darker than the lit land round it. Run by
// bake-ground-main.ts after the land is baked, on the lit night paintings trophy-light.ts wrote: a pixel is ground where
// it lies on the land in front of the footprint's front faces (its two lower sides on screen, carried flat past its
// corners), feathered `feather` dp across that line; walls and roofs stand above it and keep their own light.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { mapMeta } from "@/content/village/generated/config";
import { project } from "@/src/engine/core/projection";
import { bodyVisualOf } from "@/src/engine/scene/art";
import type { Entity } from "@/src/engine/scene/types";
import { bakeKey, fileDigest, keep, lookup } from "./bake-cache";
import { boxBlur } from "./decor-recede";
import { ROOT } from "./format";
import { type Emitter, emittersOf, firelightInput, frontEdgeY, layFirelight } from "./night-light";
import type { Raster } from "./png/draw";
import { sceneOf } from "./scene-cmd";
import { LIT_DIR, MOON_RIM, unrimGround } from "./trophy-light";

/** `fade`: G8L-88, the plate's own outline faded out over that many dp (alpha, plate pixels only), so the land under it,
 * graded and lit as the grass round it, shows through: the painted edge stones and the moon's rim on them stood as a
 * pale lilac cut-out round every plate by night (the quarry, the windmill, the tent). */
// `back`: how far behind the footprint's back sides the plate's own outline still counts as ground (its painted yard
// runs past the footprint). 0: at 16 it reached the roof of a low building (the archery range at 2, the first halls),
// whose ridge faded and left white specks in the air
// R3 night: `edgeTone`, the night ground's own colour (measured on the atelier's t11 night ground ring), which a faded edge pixel's
// RGB is pulled to as its alpha falls: partly transparent, it never reads lighter than the ground under it (the pale ragged
// fringe the moon rim and the lit stones left in the RGB of the pixels the fade only made transparent)
export const PLATE = { feather: 6, fade: 5, back: 0, edgeTone: [30, 38, 46] } as const;

const CODEC = path.join(ROOT, "tools/render/codec.mjs");

type Plate = { e: Entity; lights: Emitter[] };

/** Each building stage's entity and the lights that reach its plate: the max night scene of the median level that draws
 * it, as the yards (generate-skirts.ts neighbourLights) and the ground under it are lit. */
function plates(): Map<string, Plate> {
  const seen = new Map<string, number[]>();
  const scenes = new Map<number, ReturnType<typeof sceneOf>>();
  for (let n = 1; n <= mapMeta.levels; n++) {
    const s = sceneOf({ n, light: "night", quality: "standard", day: 1, state: "max" });
    scenes.set(n, s);
    for (const e of s.layers.objects)
      if (e.kind === "building") {
        const key = `${e.configId}/${bodyVisualOf(e)}`;
        seen.set(key, [...(seen.get(key) ?? []), n]);
      }
  }
  const out = new Map<string, Plate>();
  for (const [key, levels] of seen) {
    const n = levels[Math.floor((levels.length - 1) / 2)] ?? 1;
    const objs = Object.values(scenes.get(n)?.layers ?? {}).flat();
    const e = objs.find((o) => o.kind === "building" && `${o.configId}/${bodyVisualOf(o)}` === key);
    if (e) out.set(key, { e, lights: emittersOf(objs, n) });
  }
  return out;
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The ground line under map x: the footprint's front edge, flat past its left and right corners. */
export function groundLine(fp: Entity["footprint"], x: number): number {
  const front = frontEdgeY(fp, x);
  if (front !== null) return front;
  const [cx, cy] = fp.corner;
  const [sx, sy] = fp.size;
  const [lx = 0, ly = 0] = project([cx, cy + sy]);
  const [, ry = 0] = project([cx + sx, cy]);
  return x < lx ? ly : ry;
}

/** G8L-88: the footprint's back edge (its two upper sides on screen) at map x, flat past its left and right corners. */
export function backLine(fp: Entity["footprint"], x: number): number {
  const [cx, cy] = fp.corner;
  const [sx, sy] = fp.size;
  const [lx = 0, ly = 0] = project([cx, cy + sy]);
  const [tx = 0, ty = 0] = project([cx, cy]);
  const [rx = 0, ry = 0] = project([cx + sx, cy]);
  if (x <= lx) return ly;
  if (x >= rx) return ry;
  return x < tx
    ? ly + ((x - lx) / (tx - lx || 1)) * (ty - ly)
    : ty + ((x - tx) / (rx - tx || 1)) * (ry - ty);
}

/** One night painting with its plate lit, from its day painting (same size) and the plate's entity and lights. */
function lightPlate(night: Raster, day: Uint8Array, plate: Plate): void {
  const { pose, footprint } = plate.e;
  const k = night.w / pose.w;
  // R2-GLI-03: no moon rim on the plate's ground-level pixels, the fade below only lowers their alpha
  unrimGround(night.data, night.w, (p) => {
    const y = pose.y + (Math.floor(p / night.w) + 0.5) / k;
    const x = pose.x + ((p % night.w) + 0.5) / k;
    return smooth(-PLATE.feather, PLATE.feather, y - groundLine(footprint, x));
  });
  const lit: Raster = { w: night.w, h: night.h, data: new Uint8Array(night.data) };
  layFirelight(lit, day, pose, k, plate.lights);
  const edge = edgeFade(night, k);
  for (let py = 0; py < night.h; py++) {
    const y = pose.y + (py + 0.5) / k;
    for (let px = 0; px < night.w; px++) {
      const x = pose.x + (px + 0.5) / k;
      const g = smooth(-PLATE.feather, PLATE.feather, y - groundLine(footprint, x));
      const i = (py * night.w + px) * 4;
      // G8L-88: the outline fades on the plate, and on its back edges beside the building (an outline lit from above
      // only there: a banner's or a post's sides keep theirs)
      const z = smooth(-PLATE.feather, PLATE.feather, y - backLine(footprint, x) + PLATE.back);
      const n = i / 4;
      const keep = 1 - g * (1 - (edge.all[n] ?? 1)) - (1 - g) * z * (1 - (edge.up[n] ?? 1));
      night.data[i + 3] = Math.round((night.data[i + 3] ?? 0) * keep);
      for (let c = 0; c < 3; c++) {
        const lightened = (night.data[i + c] ?? 0) * (1 - g) + (lit.data[i + c] ?? 0) * g;
        night.data[i + c] = Math.round(lightened * keep + (PLATE.edgeTone[c] ?? 0) * (1 - keep));
      }
    }
  }
}

/** The opaque mask of alpha `a` opened (eroded then dilated) by a box of 2 rad + 1 px: over 0 on the body. */
function bodyOf(a: Float32Array, w: number, h: number, rad: number): Float32Array {
  const body = new Float32Array(a.length);
  for (let i = 0; i < a.length; i++) body[i] = (a[i] ?? 0) > 0.5 ? 1 : 0;
  boxBlur(body, w, h, rad);
  for (let i = 0; i < a.length; i++) body[i] = (body[i] ?? 0) > 0.999 ? 1 : 0;
  boxBlur(body, w, h, rad);
  return body;
}

/** Per pixel, 0 at the painting's outline to 1 PLATE.fade dp inside it (its alpha box-blurred twice, half the fade
 * each), only on the plate's body: a part thinner than the fade (a brazier's stand, a post) keeps its alpha. `all` on
 * every outline, `up` only where the outline faces up (the empty side above: a plate's back edge, not a wall's side). */
function edgeFade(r: Raster, k: number): { all: Float32Array; up: Float32Array } {
  const n = r.w * r.h;
  const rad = Math.max(1, Math.round((PLATE.fade * k) / 2));
  const a = new Float32Array(n);
  for (let i = 0; i < n; i++) a[i] = (r.data[i * 4 + 3] ?? 0) / 255;
  const body = bodyOf(a, r.w, r.h, rad);
  boxBlur(a, r.w, r.h, rad);
  boxBlur(a, r.w, r.h, rad);
  const all = new Float32Array(n);
  const up = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const f = (body[i] ?? 0) > 0.001 ? smooth(0.5, 1, a[i] ?? 0) : 1;
    const gx = (a[i + 1] ?? 0) - (a[i - 1] ?? 0);
    const gy = (a[i + r.w] ?? 0) - (a[i - r.w] ?? 0);
    const facing = smooth(0.4, 0.8, gy / Math.max(1e-6, Math.hypot(gx, gy)));
    all[i] = f;
    up[i] = 1 - facing * (1 - f);
  }
  return { all, up };
}

export const decode = (dir: string, file: string, tag: string): Raster => {
  execFileSync(process.execPath, [CODEC, "decode", dir, file, tag]);
  const b = fs.readFileSync(path.join(dir, `${tag}.rgba`));
  return { w: b.readUInt32BE(0), h: b.readUInt32BE(4), data: new Uint8Array(b.subarray(8)) };
};

type PlateJob = { plate: Plate; night: string; day: string; key: string };

/** Each plate with its lit files (repo paths) and its cache key: the unplated files' bytes, the entity's pose and
 * footprint, the lights that reach it (by value) and PLATE. */
function plateJobs(): PlateJob[] {
  return [...plates()].flatMap(([key, plate]) => {
    const night = `${LIT_DIR}/${key}.nuit.webp`;
    const day = `${LIT_DIR}/${key}.jour.webp`;
    const [n, d] = [fileDigest(night), fileDigest(day)];
    if (!n || !d) return [];
    const { pose, footprint } = plate.e;
    const lights = firelightInput(plate.lights);
    return [
      {
        plate,
        night,
        day,
        key: bakeKey("plate", key, n, d, pose, footprint, lights, PLATE, MOON_RIM),
      },
    ];
  });
}

/** The plates `missed` lit and encoded in `work` (one codec call), each kept under its key; a pair whose sizes differ
 * is kept as no file (left as the relight wrote it). */
function bakePlates(
  work: string,
  missed: readonly PlateJob[],
  out: Map<string, Buffer | null>,
): void {
  const files: string[] = [];
  const lit: PlateJob[] = [];
  for (const j of missed) {
    const tag = String(files.length);
    const im = decode(work, path.join(ROOT, j.night), tag);
    const day = decode(work, path.join(ROOT, j.day), `${tag}d`);
    if (day.w !== im.w || day.h !== im.h) {
      out.set(j.key, keep(j.key, { meta: null, files: [] }).files[0] ?? null);
      continue;
    }
    lightPlate(im, day.data, j.plate);
    const head = Buffer.alloc(8);
    head.writeUInt32BE(im.w, 0);
    head.writeUInt32BE(im.h, 4);
    const file = path.join(work, `${tag}.rgba`);
    fs.writeFileSync(file, Buffer.concat([head, Buffer.from(im.data)]));
    files.push(file);
    lit.push(j);
  }
  if (files.length) execFileSync(process.execPath, [CODEC, "webp-lossy", "90", work, ...files]);
  for (const [i, j] of lit.entries()) {
    const bytes = fs.readFileSync(path.join(work, `${i}.webp`));
    out.set(j.key, keep(j.key, { meta: null, files: [bytes] }).files[0] ?? null);
  }
}

/** Lights the plate of every lit night building painting in place (lossy 90, as trophy-light writes them). G8L-83:
 * each plate through the bake cache (plateJobs' key): a light edit rebakes the plates it reaches, an unchanged tree
 * none (it took 145 s on every bake). */
export function lightPlates(): void {
  const work = fs.mkdtempSync(
    path.join(process.env.ENGINE_CACHE ?? path.join(ROOT, ".cache"), "plates-"),
  );
  try {
    const jobs = plateJobs();
    const out = new Map<string, Buffer | null>();
    for (const j of jobs) {
      const kept = lookup<null>(j.key);
      if (kept) out.set(j.key, kept.files[0] ?? null);
    }
    bakePlates(
      work,
      jobs.filter((j) => !out.has(j.key)),
      out,
    );
    for (const j of jobs) {
      const bytes = out.get(j.key);
      if (bytes) fs.writeFileSync(path.join(ROOT, j.night), bytes);
    }
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}
