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
import { project } from "@/src/engine/core/projection";
import { bodyVisualOf } from "@/src/engine/scene/art";
import { castBox, SUN } from "@/src/engine/scene/shadows";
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
  ids: ["quarry", "archery_range", "castle_wall", "tent", "dragon_lair", "barn", "campfire"],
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
 * Owner round 8: the campfire's mythic earth pad is a brown slab laid on the plaza's flagstones, with a dark rim at its
 * foot. It takes a wide, soft, ragged edge (the paving shows through it) and no dark foot: its yard is not laid (generate-skirts
 * YARD_PAVED), so the ring takes nothing from it.
 */
const OVERRIDES: Readonly<Record<string, Partial<Pick<typeof PLINTH, "foot" | "ring" | "erode">>>> =
  {
    campfire: {
      foot: { band: 18, mul: { day: 0.9, night: 0.92 } },
      ring: { reach: 12, tint: 0 },
      erode: { min: 12, max: 22, scale: 13, soft: 10 },
    },
  };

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

/** The plinth of one lit painting, in place (the cast map and the yard are read, never written). */
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one per-pixel bake pass, split would hide the shared rasters
function groundPlinth(r: Raster, job: Job, cast: ReturnType<typeof castMap>): void {
  const P = { ...PLINTH, ...OVERRIDES[job.building.configId] };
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
  for (let py = 0; py < r.h; py++) {
    const y = pose.y + (py + 0.5) / k;
    for (let px = 0; px < r.w; px++) {
      const i = (py * r.w + px) * 4;
      if ((r.data[i + 3] ?? 0) === 0) continue;
      const x = pose.x + (px + 0.5) / k;
      // plate-light's rule: the plinth is what lies on the land in front of the footprint's front faces; the back edges
      // stand behind the body (a crane or a rack there would be eaten with them), so they keep their painted edge
      const pl = smooth(-PLATE.feather, PLATE.feather, y - groundLine(footprint, x));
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
    const jobs: (Job & { file: string; cast: ReturnType<typeof castMap> })[] = [];
    for (const skirt of skirts) {
      const building = PLINTH.ids.includes(skirt.configId) ? ownerOfSkirt(skirt) : undefined;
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
        });
      }
    }
    // every shadow and yard is read above, before the first lit file is written
    const files: string[] = [];
    jobs.forEach((j, n) => {
      const im = decode(work, path.join(ROOT, j.file), String(n));
      groundPlinth(im, j, j.cast);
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
