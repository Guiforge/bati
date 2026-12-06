// G8L-06: the night is a palette, not a veil. G8L-60: the night ground is the day ground seen under the moon, one
// function of each day pixel: its value kept (darkened a little more in the wild), its hue moved to moonlit blue-green,
// a little of its own colour kept. Grass blades, ruts, cobbles and furrows stay, the roads stay the palest ground. The
// same function grades the ground raster (island and countryside), the yards (generate-skirts.ts) and the night terrain
// tiles and forest masses (regradeNightArt), so nothing reads as a slab or a cut-out. The light the village owns is
// laid over it by night-light.ts.
import fs from "node:fs";
import path from "node:path";
import * as content from "@/content/village/generated/index.node";
import { type Point, unproject } from "@/src/engine/core/projection";
import { islandOn } from "@/src/engine/scene/fields";
import type { Rect } from "@/src/engine/scene/types";
import { bakeJobs, bakeKey, cached, codecInChildren, fileDigest } from "./bake-cache";
import { boxBlur, CALM, calm } from "./decor-recede";
import { ROOT } from "./format";
import type { Raster } from "./png/draw";
import { provenanceText } from "./provenance";

/**
 * G8L-60, the moonlight: a pixel's night value is its day value times `value` (the night targets, rounds/g8l-56/targets,
 * hold the same value spread as the raw day land), the lights past `shoulder.from` compressed by `shoulder.keep` (a
 * yard or a road is a paler band, not a lamp); its colour is that value in the moon's `tilt` plus `keep` of its own day
 * colour. The island (`village`) and the wild are reached by a smooth ramp `reach` cells past the island's edge, so the
 * island has no outline. The stream (`water`) is darkened, then takes a cool sheen and its brightest strokes as glints.
 */
export const NIGHT_GRADE = {
  // G8L-79: village 1.0 -> 0.9, the grass round the town a step darker so the buildings part from it
  value: { village: 0.9, wild: 0.62 },
  // G8L-79: from 70 -> 60, keep 0.45 -> 0.15: G8L-76's pale gravel and flagstones read as light ribbons by night, paler
  // than anything outside the pools; now they sit about 10 % over the grass and the firelight lifts them. `desat`: their
  // own colour fades out over `desat` levels past `from`, so they go to the moon's blue, not to a pale beige
  // G8L-83: `wild` the countryside's own start (lerped by wildness): at 60 the market's pale earth and its awnings
  // went to one value, only the stalls' ink lines left, a pencil sketch on blue
  shoulder: { from: 60, wild: 72, keep: 0.15, desat: 50 },
  tilt: { village: [0.66, 1.06, 1.34], wild: [0.6, 1, 1.4] },
  keep: { village: 0.12, wild: 0.08 },
  reach: 2.5,
  // G8L-83: value 0.85 -> 0.72, sheen and glints x0.8 from 70 (was 60): level 1's brook was the brightest cool thing on
  // screen, a blue-white ribbon against the fire; about 20 % darker on its bright strokes, a few glints
  water: { value: 0.72, sheen: [18, 28, 43], glint: { from: 70, span: 30, add: [34, 46, 66] } },
  /** A yard's extra darkening: lighter earth than the grass round it, never a slab. */
  yard: 0.78,
} as const;

const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** One straight-alpha pixel at `i` under the moon, in place; `wild` 0 on the island, 1 in the wild; `water` 0 to 1. */
function moonPixel(d: Uint8Array, i: number, wild: number, water = 0, dim = 1): void {
  const G = NIGHT_GRADE;
  const c = [d[i] ?? 0, d[i + 1] ?? 0, d[i + 2] ?? 0];
  const y = 0.299 * (c[0] ?? 0) + 0.587 * (c[1] ?? 0) + 0.114 * (c[2] ?? 0);
  let v = y * lerp(G.value.village, G.value.wild, wild);
  const from = lerp(G.shoulder.from, G.shoulder.wild, wild);
  if (v > from) v = from + (v - from) * G.shoulder.keep;
  v *= dim * (1 - water * (1 - G.water.value));
  const keep =
    lerp(G.keep.village, G.keep.wild, wild) *
    (1 - Math.max(0, Math.min(1, (y - G.shoulder.from) / G.shoulder.desat)));
  const s = y > 0 ? v / y : 0;
  const glint = water * Math.max(0, Math.min(1, (y - G.water.glint.from) / G.water.glint.span));
  for (let k = 0; k < 3; k++) {
    const tilt = lerp(G.tilt.village[k] ?? 1, G.tilt.wild[k] ?? 1, wild);
    const out = v * tilt + keep * ((c[k] ?? 0) - y) * s;
    d[i + k] = clamp(out + water * (G.water.sheen[k] ?? 0) + glint * (G.water.glint.add[k] ?? 0));
  }
}

/** Grades a whole day image as wild (`wild` 1) or as the island (0): the terrain tiles and forest masses. */
function gradeImage(r: Raster, wild: number): void {
  for (let i = 0; i < r.data.length; i += 4) moonPixel(r.data, i, wild);
}

const PAD = 8;

/** The level's island as grid cells: the field is sampled at cell corners, PAD cells past the layout. */
function islandCells(level: number): { origin: number; size: number; cells: Point[] } {
  const on = islandOn(content, level);
  const { origin, size } = content.mapAt(level).layout;
  const cells: Point[] = [];
  for (let y = origin; y < origin + size; y++)
    for (let x = origin; x < origin + size; x++) if (on(x, y)) cells.push([x, y]);
  return { origin, size, cells };
}

const smooth = (t: number) => {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
};

const wildness = new Map<number, (x: number, y: number) => number>();

/** How wild a map point (dp) is: 0 on the island, 1 from `reach` cells past its edge, bilinear between cell corners; one field per level and process. */
export function wildnessOf(level: number): (x: number, y: number) => number {
  const held = wildness.get(level);
  if (held) return held;
  const made = wildField(level);
  wildness.set(level, made);
  return made;
}

function wildField(level: number): (x: number, y: number) => number {
  const { origin, size, cells } = islandCells(level);
  const lo = origin - PAD;
  const n = size + 2 * PAD + 1;
  const field = new Float32Array(n * n);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const [gx, gy] = [lo + i, lo + j];
      let best = Number.POSITIVE_INFINITY;
      for (const [cx, cy] of cells) {
        const dx = Math.max(cx - gx, 0, gx - (cx + 1));
        const dy = Math.max(cy - gy, 0, gy - (cy + 1));
        best = Math.min(best, dx * dx + dy * dy);
      }
      field[j * n + i] = smooth(Math.sqrt(best) / NIGHT_GRADE.reach);
    }
  return (x, y) => {
    const [gx, gy] = unproject([x, y]);
    const u = gx - lo;
    const v = gy - lo;
    if (!(u >= 0 && v >= 0 && u < n - 1 && v < n - 1)) return 1;
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [fu, fv] = [u - i, v - j];
    const at = (a: number, b: number) => field[b * n + a] ?? 1;
    return (
      (at(i, j) * (1 - fu) + at(i + 1, j) * fu) * (1 - fv) +
      (at(i, j + 1) * (1 - fu) + at(i + 1, j + 1) * fu) * fv
    );
  };
}

/** A day yard raster under the moon, in place (alpha untouched): the island's function, NIGHT_GRADE.yard darker. */
export function nightLand(r: Raster): void {
  for (let i = 0; i < r.data.length; i += 4)
    if (r.data[i + 3]) moonPixel(r.data, i, 0, 0, NIGHT_GRADE.yard);
}

/** A day ground raster of `bounds` (map dp) at `k` px per dp, under the moon in place; `stream` marks the water's
 * pixels (ground-paint.ts streamMaskOf), softened 2 px so the banks do not step. */
export function gradeNightGround(
  r: Raster,
  bounds: Rect,
  k: number,
  level: number,
  stream?: Uint8Array,
): void {
  const wild = wildnessOf(level);
  const water = stream ? softened(stream, r.w, r.h, 2) : null;
  for (let py = 0; py < r.h; py++) {
    const y = bounds.y + (py + 0.5) / k;
    for (let px = 0; px < r.w; px++) {
      const n = py * r.w + px;
      if (!r.data[n * 4 + 3]) continue;
      moonPixel(r.data, n * 4, wild(bounds.x + (px + 0.5) / k, y), water?.[n] ?? 0);
    }
  }
}

/** A 0/1 mask box-blurred `rad` px each way, twice (close to a gaussian), as 0 to 1. */
function softened(m: Uint8Array, w: number, h: number, rad: number): Float32Array {
  const a = Float32Array.from(m);
  boxBlur(a, w, h, rad);
  boxBlur(a, w, h, rad);
  return a;
}

/** What the night grade of a level reads, for the ground input digest: the grade and the island. */
export function nightGradeInput(level: number) {
  return { grade: NIGHT_GRADE, island: islandCells(level) };
}

const ISO = "assets/images/village/iso";
/** Was 80 (scripts/iso/nuit_alentours.py); 70 like the day's world tiles (decor-recede OFF_ISLAND_QUALITY). */
const QUALITY = "70";
const HOW =
  "the night: the day file graded by tools/engine/ground-night.ts regradeNightArt, run by npm run content, as wild ground (G8L-06: no veil over it in the app), no FLUX call; the painting is the day file's";

type Pair = { day: string; night: string };
/** A receded day file's source (`x.recul.webp` -> `x.webp`), the file itself otherwise. */
export const calmSource = (day: string) => day.replace(/\.recul\.webp$/, ".webp");
const pairs = (o: unknown): Pair[] =>
  o && typeof o === "object"
    ? [
        ...("day" in o && "night" in o && typeof o.day === "string" && typeof o.night === "string"
          ? [{ day: o.day, night: o.night }]
          : []),
        ...Object.values(o).flatMap(pairs),
      ]
    : [];
/**
 * Re-bakes the night terrain tiles and forest masses art.json names from their day files with the night ground's grade,
 * as wild ground (G8L-06), and rewrites their provenance; `npm run content` runs it, so a grade change reaches them.
 */
export function regradeNightArt(): void {
  // the terrain tiles and forest masses the map draws, as content/village/map/art.json names them
  const art = JSON.parse(fs.readFileSync(path.join(ROOT, "content/village/map/art.json"), "utf8"));
  const jobs = [
    ...new Map(
      pairs(art)
        .filter((p) => p.night.startsWith(`${ISO}/sol/`) || p.night.startsWith(`${ISO}/foret/`))
        .map((p) => [p.night, p]),
    ).values(),
  ].sort((a, b) => (a.night < b.night ? -1 : 1));
  const work = fs.mkdtempSync(
    path.join(process.env.ENGINE_CACHE ?? path.join(ROOT, ".cache"), "regrade-"),
  );
  try {
    // G8L-73: a function of the jobs and their sources' bytes (and the code)
    const key = bakeKey(
      "regrade",
      jobs.map((j) => [j, fileDigest(calmSource(j.day))]),
    );
    const { files: webps } = cached(key, () => {
      codecInChildren(
        ["decode", work],
        jobs.flatMap((j, i) => [path.join(ROOT, calmSource(j.day)), String(i)]),
        bakeJobs(),
        2,
      );
      const files = jobs.map((j, i) => {
        const file = path.join(work, `${i}.rgba`);
        const b = fs.readFileSync(file);
        const r = {
          w: b.readUInt32BE(0),
          h: b.readUInt32BE(4),
          data: new Uint8Array(b.subarray(8)),
        };
        // G8L-56: the day file carries the day's land grade now; the night starts from its source calmed as it was
        if (calmSource(j.day) !== j.day) calm(r.data, r.w, r.h, () => CALM.back);
        gradeImage(r, 1);
        fs.writeFileSync(file, Buffer.concat([b.subarray(0, 8), Buffer.from(r.data)]));
        return file;
      });
      codecInChildren(["webp-lossy", QUALITY, work], files);
      return {
        meta: null,
        files: jobs.map((_, i) => fs.readFileSync(path.join(work, `${i}.webp`))),
      };
    });
    const ledgerPath = path.join(ROOT, "scripts/provenance.json");
    const ledger = JSON.parse(fs.readFileSync(ledgerPath, "utf8")) as Record<
      string,
      Record<string, unknown>
    >;
    jobs.forEach(({ day, night }, i) => {
      fs.writeFileSync(path.join(ROOT, night), webps[i] as Buffer);
      const entry = ledger[night];
      if (!entry) throw new Error(`no provenance entry for ${night}`);
      ledger[night] = { ...entry, derived_from: day, how: HOW };
    });
    fs.writeFileSync(ledgerPath, provenanceText(ledger));
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}
