// Lot E: a building's painted plinth (the quarry's ochre diamond) ends in a hard cut edge on the grass, and hides the
// skirt's shadow and contact baked into the ground under it. This bake step works on the lit copies the app draws
// (content/village/generated/lit/, never the source paintings), after the skirts are baked, and only for the ids in
// PLINTH.ids. Step 1 (variants A and B): the plinth takes the skirt's cast shadow (same map, same tint, shadeRgb) outside
// the footprint, and a darkened foot along its lower outline (as trophy-light's wallFoot). Step 2 (variant B): its outer
// ring is tinted toward the skirt's yard colour, then its edge is eroded 4 to 8 dp, irregularly, so the yard under it
// takes over. Tap masks (content/village/buildings/<id>/masks.json) come from the source paintings' alpha, written by
// scripts/bld/integrate.py: none of this touches them. "off" leaves every image as trophy-light wrote it.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import * as content from "@/content/village/generated/index.node";
import { type Point, project } from "@/src/engine/core/projection";
import { bodyVisualOf } from "@/src/engine/scene/art";
import { castBox, SUN } from "@/src/engine/scene/shadows";
import { buildStream } from "@/src/engine/scene/stream";
import type { Entity } from "@/src/engine/scene/types";
import { casterOf, castMap, coverAt, shadeRgb } from "./cast-shadows";
import { ROOT } from "./format";
import { bakeSkirt, ownerOfSkirt } from "./generate-skirts";
import { decode, groundLine, PLATE } from "./plate-light";
import type { Raster } from "./png/draw";
import { LIT_DIR } from "./trophy-light";

type Light = "day" | "night";
export type PlinthVariant = "off" | "A" | "B";

export const PLINTH: {
  variant: PlinthVariant;
  ids: readonly string[];
  shade: { gate: number; reach: number; strength: Record<Light, number> };
  foot: { band: number; mul: Record<Light, number> };
  ring: { reach: number; tint: number };
  erode: { min: number; max: number; scale: number; soft: number };
} = {
  /** One switch: "off" nothing, "A" shadow and foot, "B" A plus the yard-tinted ring and the eroded edge. */
  variant: "B",
  /** The buildings it applies to (configId). */
  ids: ["quarry", "archery_range", "castle_wall", "tent", "dragon_lair", "barn", "observatory"],
  /** `gate`: dp past the footprint's outline over which the cast shadow fades in (inside it the body hides it). `reach`: dp
   * deep from the plinth's outline the shadow lies (the skirt's shadow is one wide blob under the whole plinth: laid on
   * all of it, the plinth went dark; the ring alone matches the shaded grass beyond its edge). */
  shade: { gate: 5, reach: 12, strength: { day: 1.3, night: 0.8 } },
  /** `band`: dp over its lowest edge the plinth darkens, to `mul` at the very edge. */
  foot: { band: 18, mul: { day: 0.42, night: 0.6 } },
  /** `reach`: dp deep the ring is tinted, `tint` its share toward the yard colour at the very edge. */
  ring: { reach: 12, tint: 0.85 },
  /** The edge eaten between `min` and `max` dp deep by noise of `scale` dp, over `soft` dp. */
  erode: { min: 4, max: 8, scale: 16, soft: 2 },
};

/**
 * Owner, 1 Dec: the quarry's earth slab still read as a sticker, its 4-8 dp bite too small for a 2x2 pad with thick
 * painted sides. It takes a wide, soft, ragged front edge that its yard shows through, a deeper yard-tinted ring and a
 * lighter foot (the painted side faces are dark already). `lift`: dp above the footprint's front line the edge counts as
 * plinth too, since the slab's top rim lies on the line, not past it. Back edges keep the plate rule: the crane and the
 * block cart stand on them.
 */
const OVERRIDES: Readonly<
  Record<string, Partial<Pick<typeof PLINTH, "foot" | "ring" | "erode">> & { lift?: number }>
> = {
  // Lot E: min 5 -> 9, so the cart ramp and the boulder past the slab's front corner (about 11 dp wide) go with the edge
  quarry: {
    lift: 7,
    foot: { band: 18, mul: { day: 0.72, night: 0.8 } },
    ring: { reach: 22, tint: 0.9 },
    erode: { min: 9, max: 16, scale: 9, soft: 5 },
  },
  // Lot E: the range's sand yard (10 to 12) ended in one long straight edge, the quarry's ragged front fits it too
  archery_range: {
    lift: 5,
    ring: { reach: 20, tint: 0.9 },
    erode: { min: 6, max: 15, scale: 10, soft: 5 },
  },
};

/**
 * Owner round 8: an open brazier on pillars (the campfire's mythic stage) stands on a brown earth slab that read as pasted
 * on the plaza's flagstones. The slab is taken out of its lit painting, so the paving shows under the bowl; what stays
 * (the three pillars, the log pile, the left pole, in art px of the 896 x 1152 painting) gets a soft contact shadow where
 * it meets the stone. Hand-placed from the painting: ponytail: upgrade to a mask file in the building's folder if a
 * second painting needs it.
 */
const OPEN_STAGES: Readonly<Record<string, readonly string[]>> = { campfire: ["mythic"] };
const KEEP: readonly (readonly (readonly [number, number])[])[] = [
  [
    [292, 805],
    [375, 800],
    [378, 900],
    [392, 925],
    [355, 964],
    [276, 932],
    [290, 910],
  ],
  [
    [416, 850],
    [497, 850],
    [500, 970],
    [512, 990],
    [500, 1013],
    [435, 1014],
    [408, 992],
    [418, 970],
  ],
  [
    [540, 800],
    [617, 800],
    [622, 915],
    [630, 930],
    [578, 964],
    [516, 930],
    [532, 910],
  ],
  [
    [606, 762],
    [712, 790],
    [744, 875],
    [740, 912],
    [692, 952],
    [606, 898],
  ],
  [
    [246, 880],
    [264, 880],
    [264, 892],
    [246, 892],
  ],
];
/** Rows above this (art px) are the bowl and its flames: never the slab. */
const SLAB_TOP = 862;
const SHADOW = {
  dx: 8,
  dy: 10,
  blur: 16,
  rgb: [25, 18, 12],
  strength: { day: 0.75, night: 0.6 },
} as const;

/** A polygon set as a 0..1 mask over w x h (even-odd scan). */
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one per-pixel pass over shared rasters
function polyMask(w: number, h: number, polys: typeof KEEP, dx = 0, dy = 0): Float32Array {
  const m = new Float32Array(w * h);
  for (const poly of polys)
    for (let y = 0; y < h; y++) {
      const xs: number[] = [];
      for (let i = 0; i < poly.length; i++) {
        const [a, b] = [
          poly[i] as readonly [number, number],
          poly[(i + 1) % poly.length] as readonly [number, number],
        ];
        const [ay, by] = [a[1] + dy, b[1] + dy];
        if (y + 0.5 >= Math.min(ay, by) && y + 0.5 < Math.max(ay, by))
          xs.push(a[0] + dx + ((y + 0.5 - ay) * (b[0] - a[0])) / (by - ay));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2)
        for (
          let x = Math.max(0, Math.round(xs[k] ?? 0));
          x < Math.min(w, Math.round(xs[k + 1] ?? 0));
          x++
        )
          m[y * w + x] = 1;
    }
  return m;
}

/** Three box blurs of radius r: a close gaussian. */
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one per-pixel pass over shared rasters
function blur(m: Float32Array, w: number, h: number, r: number): Float32Array {
  let a = m;
  for (let pass = 0; pass < 3; pass++) {
    const tmp = new Float32Array(a.length);
    for (let y = 0; y < h; y++) {
      let sum = 0;
      for (let x = -r; x <= r; x++) sum += a[y * w + Math.min(w - 1, Math.max(0, x))] ?? 0;
      for (let x = 0; x < w; x++) {
        tmp[y * w + x] = sum / (2 * r + 1);
        sum += (a[y * w + Math.min(w - 1, x + r + 1)] ?? 0) - (a[y * w + Math.max(0, x - r)] ?? 0);
      }
    }
    const out = new Float32Array(a.length);
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let y = -r; y <= r; y++) sum += tmp[Math.min(h - 1, Math.max(0, y)) * w + x] ?? 0;
      for (let y = 0; y < h; y++) {
        out[y * w + x] = sum / (2 * r + 1);
        sum +=
          (tmp[Math.min(h - 1, y + r + 1) * w + x] ?? 0) - (tmp[Math.max(0, y - r) * w + x] ?? 0);
      }
    }
    a = out;
  }
  return a;
}

/** The open brazier's lit painting, in place: the earth slab out, a contact shadow under what stands on the stone. */
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one per-pixel pass over shared rasters
function openBrazier(r: Raster, light: Light): void {
  const { w, h } = r;
  const keep = blur(polyMask(w, h, KEEP), w, h, 2);
  const cast = blur(polyMask(w, h, KEEP.slice(0, 4), SHADOW.dx, SHADOW.dy), w, h, SHADOW.blur);
  for (let py = 0; py < h; py++)
    for (let px = 0; px < w; px++) {
      const p = py * w + px;
      const i = p * 4;
      const a = (r.data[i + 3] ?? 0) / 255;
      const kept = py < SLAB_TOP ? 1 : Math.min(1, (keep[p] ?? 0) * 1.3);
      const left = a * kept;
      const under = (cast[p] ?? 0) * SHADOW.strength[light];
      const out = left + under * (1 - left);
      if (out <= 0) {
        r.data[i + 3] = 0;
        continue;
      }
      for (let c = 0; c < 3; c++)
        r.data[i + c] = Math.round(
          ((r.data[i + c] ?? 0) * left + (SHADOW.rgb[c] ?? 0) * under * (1 - left)) / out,
        );
      r.data[i + 3] = Math.round(out * 255);
    }
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Deterministic value noise in [0, 1] at (x, y) in noise cells, two octaves. */
function noise(x: number, y: number): number {
  const h = (i: number, j: number) => {
    let n = Math.imul(i, 374761393) + Math.imul(j, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const one = (px: number, py: number) => {
    const [i, j] = [Math.floor(px), Math.floor(py)];
    const [u, v] = [smooth(0, 1, px - i), smooth(0, 1, py - j)];
    return (
      (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) +
      (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v
    );
  };
  return (one(x, y) * 2 + one(x * 2.3 + 17, y * 2.3 + 5)) / 3;
}

/** Per pixel, the distance in dp to the nearest pixel under half opacity (0 on those), by a two-pass chamfer. */
function insideDistance(r: Raster, k: number): Float32Array {
  const { w, h } = r;
  const d = new Float32Array(w * h);
  const big = 1e6;
  for (let i = 0; i < d.length; i++) d[i] = (r.data[i * 4 + 3] ?? 0) > 127 ? big : 0;
  const at = (x: number, y: number) =>
    x < 0 || y < 0 || x >= w || y >= h ? 0 : (d[y * w + x] ?? 0);
  const [a, b] = [1, Math.SQRT2];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      d[i] = Math.min(
        d[i] ?? 0,
        at(x - 1, y) + a,
        at(x, y - 1) + a,
        at(x - 1, y - 1) + b,
        at(x + 1, y - 1) + b,
      );
    }
  for (let y = h - 1; y >= 0; y--)
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      d[i] = Math.min(
        d[i] ?? 0,
        at(x + 1, y) + a,
        at(x, y + 1) + a,
        at(x + 1, y + 1) + b,
        at(x - 1, y + 1) + b,
      );
    }
  for (let i = 0; i < d.length; i++) d[i] = (d[i] ?? 0) / k;
  return d;
}

/** How far (dp) a map point lies outside the footprint's diamond, 0 inside. */
function outsideFootprint(fp: Entity["footprint"]): (x: number, y: number) => number {
  const [cx, cy] = fp.corner;
  const [sx, sy] = fp.size;
  const ring = [
    [cx, cy],
    [cx + sx, cy],
    [cx + sx, cy + sy],
    [cx, cy + sy],
  ].map(([a, b]) => project([a ?? 0, b ?? 0]));
  const edges = ring.map((p, i) => {
    const q = ring[(i + 1) % ring.length] ?? p;
    const [ex, ey] = [(q[0] ?? 0) - (p[0] ?? 0), (q[1] ?? 0) - (p[1] ?? 0)];
    const len = Math.hypot(ex, ey) || 1;
    return { p, nx: ey / len, ny: -ex / len };
  });
  // the ring's winding decides which side of each edge is out: the centroid is inside
  const [mx, my] = [0, 1].map((n) => ring.reduce((s, p) => s + (p[n] ?? 0), 0) / ring.length);
  return (x, y) =>
    Math.max(
      0,
      ...edges.map((e) => {
        const side = ((e.p[0] ?? 0) - (mx ?? 0)) * e.nx + ((e.p[1] ?? 0) - (my ?? 0)) * e.ny;
        const s = side >= 0 ? 1 : -1;
        return s * ((x - (e.p[0] ?? 0)) * e.nx + (y - (e.p[1] ?? 0)) * e.ny);
      }),
    );
}

type Job = {
  key: string;
  light: Light;
  building: Entity;
  yard: Raster;
  yardPose: Entity["pose"];
  yardK: number;
};

/**
 * Lot E: a painting's floor never lies on the stream. The tent's painted earth ran west over the water, the archery range's
 * slab bit the bank: what lies within `WATER.foot` dp of its column's foot (the ground the painting stands on, not a wall
 * or a roof seen above the water), inside the stream's widest bank and `WATER.clear` dp past the footprint (a drape on its
 * edge stays) is cut, feathered over `WATER.soft` dp.
 */
const WATER = { foot: 30, soft: 2, clear: [24, 32] } as const;
let streamBank: readonly Point[] | undefined;
/** Per pixel of `r`, how much of it lies on the stream (0..1), or null when the stream misses the painting. */
function waterOver(r: Raster, pose: Entity["pose"], k: number): Float32Array | null {
  streamBank ??= buildStream(content.waterConfig()).points;
  const poly = streamBank.map(([x, y]) => [(x - pose.x) * k, (y - pose.y) * k] as const);
  if (!poly.some(([x, y]) => x >= 0 && y >= 0 && x < r.w && y < r.h)) return null;
  return blur(polyMask(r.w, r.h, [poly]), r.w, r.h, Math.max(1, Math.round((WATER.soft * k) / 2)));
}

/** The plinth of one lit painting, in place (the cast map and the yard are read, never written). */
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one per-pixel bake pass, split would hide the shared rasters
function groundPlinth(r: Raster, job: Job, cast: ReturnType<typeof castMap>): void {
  const P: typeof PLINTH & { lift?: number } = { ...PLINTH, ...OVERRIDES[job.building.configId] };
  const { pose, footprint } = job.building;
  const k = r.w / pose.w;
  const dist = insideDistance(r, k);
  const out = outsideFootprint(footprint);
  const mix = SUN.mix[job.light];
  // each column's lowest opaque row, before anything is eaten
  const feet = new Int32Array(r.w).fill(-1);
  for (let x = 0; x < r.w; x++) {
    let y = r.h - 1;
    while (y >= 0 && (r.data[(y * r.w + x) * 4 + 3] ?? 0) < 100) y--;
    feet[x] = y;
  }
  const band = P.foot.band * k;
  const [pa, pb] = [P.erode.min, P.erode.max];
  const water = waterOver(r, pose, k);
  for (let py = 0; py < r.h; py++) {
    const y = pose.y + (py + 0.5) / k;
    for (let px = 0; px < r.w; px++) {
      const i = (py * r.w + px) * 4;
      if ((r.data[i + 3] ?? 0) === 0) continue;
      const x = pose.x + (px + 0.5) / k;
      const wet = water ? (water[py * r.w + px] ?? 0) : 0;
      if (wet > 0 && ((feet[px] ?? 0) - py) / k < WATER.foot) {
        // a wall or a drape standing on the footprint's edge reads onto the water on screen: only the floor past it goes
        const off = smooth(WATER.clear[0], WATER.clear[1], out(x, y));
        r.data[i + 3] = Math.round((r.data[i + 3] ?? 0) * (1 - wet * off));
      }
      // plate-light's rule: the plinth is what lies on the land in front of the footprint's front faces; the back edges
      // stand behind the body (a crane or a rack there would be eaten with them), so they keep their painted edge
      const pl = smooth(
        -PLATE.feather,
        PLATE.feather,
        y - groundLine(footprint, x) + (P.lift ?? 0),
      );
      if (pl <= 0) continue;
      const rgb = [r.data[i] ?? 0, r.data[i + 1] ?? 0, r.data[i + 2] ?? 0];
      // 1: the skirt's shadow, only outside the footprint; then the foot along the lower edge
      const d = dist[py * r.w + px] ?? 0;
      const a =
        coverAt(cast, x, y) *
        mix *
        P.shade.strength[job.light] *
        smooth(0, P.shade.gate, out(x, y)) *
        pl *
        (1 - smooth(0, P.shade.reach, d));
      if (a > 0.003) shadeRgb(rgb, a, job.light);
      const f = smooth(0, band, (feet[px] ?? 0) - py);
      const m = 1 - pl * (1 - P.foot.mul[job.light]) * (1 - f);
      let keep = 1;
      let tint = 0;
      if (P.variant === "B") {
        // 2: the outer ring toward the yard's colour, then the edge eaten by noise
        const [ux, uy] = [
          Math.floor((x - job.yardPose.x) * job.yardK),
          Math.floor((y - job.yardPose.y) * job.yardK),
        ];
        const inside = ux >= 0 && uy >= 0 && ux < job.yard.w && uy < job.yard.h;
        const yi = (uy * job.yard.w + ux) * 4;
        const ya = inside ? (job.yard.data[yi + 3] ?? 0) / 255 : 0;
        tint = pl * P.ring.tint * (1 - smooth(0, P.ring.reach, d)) * smooth(0.05, 0.5, ya);
        for (let c = 0; c < 3; c++)
          rgb[c] = (rgb[c] ?? 0) * (1 - tint) + (job.yard.data[yi + c] ?? 0) * tint;
        const e = pa + (pb - pa) * noise(x / P.erode.scale, y / P.erode.scale);
        keep = 1 - pl * (1 - smooth(e, e + P.erode.soft, d));
      }
      for (let c = 0; c < 3; c++)
        r.data[i + c] = Math.max(0, Math.min(255, Math.round((rgb[c] ?? 0) * m)));
      r.data[i + 3] = Math.round((r.data[i + 3] ?? 0) * keep);
    }
  }
}

/** The plinths of the buildings PLINTH.ids names, in place on their lit paintings; `skirts` are skirtsToBake()'s. */
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one per-pixel bake pass, split would hide the shared rasters
export function groundPlinths(skirts: readonly Entity[]): void {
  if (PLINTH.variant === "off") return;
  const cache = process.env.ENGINE_CACHE ?? path.join(ROOT, ".cache");
  fs.mkdirSync(cache, { recursive: true });
  const work = fs.mkdtempSync(path.join(cache, "plinth-"));
  try {
    const jobs: (Job & { file: string; cast: ReturnType<typeof castMap>; open: boolean })[] = [];
    for (const skirt of skirts) {
      const owner = ownerOfSkirt(skirt);
      const stage = owner && bodyVisualOf(owner);
      const open = !!stage && !!OPEN_STAGES[skirt.configId]?.includes(stage);
      const building = PLINTH.ids.includes(skirt.configId) || open ? owner : undefined;
      const caster = building && casterOf(building);
      if (!building || !caster) continue;
      const key = `${building.configId}/${bodyVisualOf(building)}`;
      const cast = castMap([caster], castBox(building.pose));
      for (const [light, t] of [
        ["day", "jour"],
        ["night", "nuit"],
      ] as const) {
        const file = `${LIT_DIR}/${key}.${t}.webp`;
        if (!fs.existsSync(path.join(ROOT, file))) continue;
        const yard = bakeSkirt(skirt, light).raster;
        jobs.push({
          key,
          light,
          building,
          yard,
          yardPose: skirt.pose,
          yardK: yard.w / skirt.pose.w,
          file,
          cast,
          open,
        });
      }
    }
    // every shadow and yard is read above, before the first lit file is written
    const files: string[] = [];
    jobs.forEach((j, n) => {
      const im = decode(work, path.join(ROOT, j.file), String(n));
      if (j.open) openBrazier(im, j.light);
      else groundPlinth(im, j, j.cast);
      const head = Buffer.alloc(8);
      head.writeUInt32BE(im.w, 0);
      head.writeUInt32BE(im.h, 4);
      const f = path.join(work, `${n}.rgba`);
      fs.writeFileSync(f, Buffer.concat([head, Buffer.from(im.data)]));
      files.push(f);
    });
    if (files.length)
      execFileSync(process.execPath, [
        path.join(ROOT, "tools/render/codec.mjs"),
        "webp-lossy",
        "90",
        work,
        ...files,
      ]);
    for (const [n, j] of jobs.entries())
      fs.writeFileSync(path.join(ROOT, j.file), fs.readFileSync(path.join(work, `${n}.webp`)));
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}
