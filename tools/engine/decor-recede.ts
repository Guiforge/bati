// G8L-15, G8L-15b: decor stays pretty but second. `npm run content` re-bakes, before the night regrade (which then grades
// a receded day in turn), two kinds of derived decor image that art.json names:
// - `<name>.recul.webp` from `<name>.webp`: a modest loss of saturation and contrast, hue kept. A stamped terrain tile
//   (`<base>.tN-M.webp` beside its `<base>.webp`) is receded only where the stamp differs from its base, feathered, so
//   the grade never reaches the tile's edges and no seam shows against its neighbours. G8L-33: a terrain tile or a
//   forest mass (all off the island) takes the calm ground's CALM.back instead, whole, as the ground raster's wild edge.
// - `<name>.lueur.webp` from `<name>.webp` (a night file): a small dim window glow at each point of DECOR_WINDOWS, so the
//   hamlet and the farms live by night with no ground pool (those belong to trophies).
// - G8L-63: `<name>.lune.webp` from `<name>.webp` (a night file): the painting moonlit (MOON_CLOTH); and the `.recul`
//   grade is the day look's scenery (DAY_LOOK.scenery), now on every decor prop, a lamp's teal metal turned to iron.
import fs from "node:fs";
import path from "node:path";
import { bakeJobs, bakeKey, cached, codecInChildren, fileDigest } from "./bake-cache";
import { dayLandPixel } from "./day-land";
import { DAY_LOOK } from "./day-look";
import { ROOT } from "./format";
import { colour } from "./png/draw";
import { provenanceText } from "./provenance";

/** `desat` of the colour goes to grey at the same luma, then `contrast` of the value goes to the image's opaque mean. */
// G8L-63: the day look's scenery grade (day-look.ts), was 0.18 / 0.08; the decor props take it too now, not only hamlets
export const RECEDE = DAY_LOOK.scenery;
/** G8L-63: the street lamps' day files: teal metal to dark iron, warm glass dimmed (DAY_LOOK.scenery.lantern). */
// shortcut: a list by file; a new lamp painting joins it here.
const LANTERNS = new Set(["assets/images/village/iso/accessoires/lanterne_2.webp"]);
/** Wave 15: decor props whose warm flame stays out of the scenery grade (G8L-65's roof fire bowl). */
// shortcut: a list by file, like LANTERNS; a new flame painting joins it here.
const FLAMES = new Set(["assets/images/village/iso/accessoires/fanal_1.webp"]);
/** A window glow: a core `core` px wide at `coreGain` of the light, a halo out to `halo` px at `haloGain`, screen blend. */
export const WINDOW_GLOW = {
  token: "isoLueur",
  core: 5,
  coreGain: 0.55,
  halo: 15,
  haloGain: 0.2,
} as const;
/** The windows of each decor night file, in its own px (read on the day painting, where the glass is). */
// shortcut: points kept here, not in content/village/map (whose file list is fixed); move them beside the art when its schema can carry them.
export const DECOR_WINDOWS: Record<string, readonly (readonly [number, number])[]> = {
  "assets/images/village/iso/accessoires/piece_bourg_f_v1.nuit.webp": [
    [470, 108],
    [378, 172],
    [562, 165],
    [228, 265],
    [540, 495],
  ],
  "assets/images/village/iso/accessoires/piece_ferme3_f_v1.nuit.webp": [[348, 103]],
  // G8L-60: the street lamp's glass, warm like the pool it throws (night-light.ts LAMPS), not cold blue
  "assets/images/village/iso/accessoires/lanterne_2.nuit.webp": [
    [116, 158],
    [116, 176],
  ],
  "assets/images/village/iso/accessoires/piece_ferme3_f_v2.nuit.webp": [
    [243, 163],
    [348, 220],
    [430, 213],
  ],
};
/** G8L-63: a decor night painted warm and pale (the gold pennants) under the moon: each pixel `mix` of the way to its
 * value x `value`, in the moon's colour `tilt`, so its cloth stops reading as day among the blue roofs. */
export const MOON_CLOTH = { mix: 0.65, value: 0.85, tilt: [0.8, 0.92, 1.25] } as const;
const RECUL = ".recul.webp";
const LUNE = ".lune.webp";
/** G8L-33: a terrain tile or a forest mass (the world and the painted forest, all off the island) takes CALM.back, the
 * same push as the ground raster's wild edge, not the decor recede. */
const offIsland = (source: string) => /\/iso\/(sol|foret)\//.test(source);
const LUEUR = ".lueur.webp";
const QUALITY = "90";
/** The world's ground and forest: ~70 % of the APK's images at 90, no visible loss at 70 (1:1 sheet, 06/12/2026). */
const OFF_ISLAND_QUALITY = "70";
const HOW_RECUL = `decor pushed back by tools/engine/decor-recede.ts (G8L-15, G8L-15b), run by npm run content: the source file with ${RECEDE.desat * 100} % of its saturation and ${RECEDE.contrast * 100} % of its contrast taken out (a stamped tile only where its stamp differs from its base, feathered), alpha kept, no model call; the painting is the source's`;
const HOW_LUEUR =
  "the decor night with a small dim glow at each window, by tools/engine/decor-recede.ts (G8L-15b), run by npm run content, alpha kept, no model call; the painting is the source's";

const HOW_LUNE = `the decor night under the moon by tools/engine/decor-recede.ts (G8L-63), run by npm run content: each pixel ${MOON_CLOTH.mix * 100} % of the way to its value in the moon's colour, alpha kept, no model call; the painting is the source's`;

const luma = (d: Uint8Array, i: number) =>
  0.299 * (d[i] ?? 0) + 0.587 * (d[i + 1] ?? 0) + 0.114 * (d[i + 2] ?? 0);

/** The mean luma of an image's opaque pixels. */
export function opaqueMean(d: Uint8Array): number {
  let sum = 0;
  let n = 0;
  for (let i = 0; i < d.length; i += 4)
    if ((d[i + 3] ?? 0) > 0) {
      sum += luma(d, i);
      n++;
    }
  return n ? sum / n : 0;
}

/** Recedes one straight-alpha RGBA image in place, each pixel by `weight` (1 everywhere when absent), its contrast
 * toward `mean` (the image's own when absent; a rampart stretch passes its pieces' pooled mean, so no seam). */
export function recede(d: Uint8Array, weight?: Float32Array, mean = opaqueMean(d)): void {
  for (let i = 0; i < d.length; i += 4) {
    const w = weight ? (weight[i / 4] ?? 0) : 1;
    if (w <= 0) continue;
    const y = luma(d, i);
    for (let c = 0; c < 3; c++) {
      const v = d[i + c] ?? 0;
      const grey = v + (y - v) * RECEDE.desat;
      const out = (grey + (mean - grey) * RECEDE.contrast) * RECEDE.value;
      d[i + c] = Math.max(0, Math.min(255, Math.round(v + (out - v) * w)));
    }
  }
}

/** How much a pixel is warm light (red over blue, bright): a lamp's glass, a fire bowl's flame. */
function warmLight(d: Uint8Array, i: number): number {
  const r = d[i] ?? 0;
  const b = d[i + 2] ?? 0;
  return (
    Math.max(0, Math.min(1, (r - b - 70) / 40)) * Math.max(0, Math.min(1, (luma(d, i) - 140) / 40))
  );
}

/** G8L-63: a lamp by day as dark iron with a warm glass: its teal metal (blue and green over red) to `iron` of its value,
 * grey; its warm glass (red over blue, bright) to `glass` of its value. The wooden post is neither. */
export function ironLantern(d: Uint8Array): void {
  const { iron, glass } = RECEDE.lantern;
  for (let i = 0; i < d.length; i += 4) {
    if (!(d[i + 3] ?? 0)) continue;
    const [r, g, b] = [d[i] ?? 0, d[i + 1] ?? 0, d[i + 2] ?? 0];
    const y = luma(d, i);
    const teal = Math.max(0, Math.min(1, (Math.min(g, b) - r - 4) / 16));
    const warm = warmLight(d, i);
    for (let c = 0; c < 3; c++) {
      const v = d[i + c] ?? 0;
      const metal = y * iron * ([0.96, 1, 1.08][c] ?? 1);
      const out = v + (metal - v) * teal;
      d[i + c] = Math.max(0, Math.min(255, Math.round(out * (1 - warm * (1 - glass)))));
    }
  }
}

/** `m` box-blurred `r` px each way in place, edges clamped. */
export function boxBlur(m: Float32Array, w: number, h: number, r: number): void {
  const tmp = new Float32Array(m.length);
  const pass = (
    src: Float32Array,
    dst: Float32Array,
    len: number,
    lines: number,
    at: (l: number, k: number) => number,
  ) => {
    for (let l = 0; l < lines; l++) {
      let acc = 0;
      for (let k = -r; k <= r; k++) acc += src[at(l, Math.max(0, Math.min(len - 1, k)))] ?? 0;
      for (let k = 0; k < len; k++) {
        dst[at(l, k)] = acc / (2 * r + 1);
        acc +=
          (src[at(l, Math.min(len - 1, k + r + 1))] ?? 0) - (src[at(l, Math.max(0, k - r))] ?? 0);
      }
    }
  };
  pass(m, tmp, w, h, (l, k) => l * w + k);
  pass(tmp, m, h, w, (l, k) => k * w + l);
}

/**
 * G8L-33 quiet village: the ground calmed at about half the density spike's P2 strength (its P6b), baked by
 * `npm run content`, never a runtime filter. `detail` is the share of local contrast kept over a box blur of about
 * 1/160 of the image, `sat` the share of saturation kept, `lift` a brightness added (0 to 255). The night of each is
 * graded from its calmed day, so it follows.
 */
export type Tone = { detail: number; sat: number; lift: number };
export const CALM = {
  /** The island's ground raster: grass detail and tufts toned down. */
  grass: { detail: 0.72, sat: 0.92, lift: 2 },
  /** Off the island: the ground raster's wild edge, the terrain tiles and the forest masses, pushed back, no haze. */
  back: { detail: 0.78, sat: 0.72, lift: 0 },
  /** The yards (skirt rasters) under the trophies: a quieter apron. */
  apron: { detail: 0.55, sat: 0.8, lift: 11 },
  /** The roads, the grass pass included (the road paint takes the rest before it is laid). */
  road: { detail: 0.7, sat: 0.85, lift: 3 },
} as const satisfies Record<string, Tone>;

/** Calms a straight-alpha RGBA image in place, each opaque pixel by `toneAt(x, y)` (null leaves it): the blur is
 * weighted by alpha (`radius` px, by default 1/160 of the smaller side), so a soft edge keeps its colour instead of drifting toward the transparent black around it. */
export function calm(
  d: Uint8Array,
  w: number,
  h: number,
  toneAt: (x: number, y: number) => Tone | null,
  radius = Math.max(2, Math.round(Math.min(w, h) / 160)),
): void {
  const [br, bg, bb, ba] = weightedBlur(d, w, h, radius);
  for (let p = 0; p < w * h; p++) {
    const i = p * 4;
    const a = ba[p] ?? 0;
    const t = (d[i + 3] ?? 0) > 0 && a > 0 ? toneAt(p % w, Math.floor(p / w)) : null;
    if (t) tonePixel(d, i, [(br[p] ?? 0) / a, (bg[p] ?? 0) / a, (bb[p] ?? 0) / a], t);
  }
}

/** The colour channels premultiplied by alpha, then alpha, each box-blurred by `r`. */
function weightedBlur(d: Uint8Array, w: number, h: number, r: number) {
  const out = [0, 1, 2, 3].map(() => new Float32Array(w * h));
  for (let p = 0; p < w * h; p++) {
    const a = (d[p * 4 + 3] ?? 0) / 255;
    for (let c = 0; c < 3; c++) (out[c] as Float32Array)[p] = (d[p * 4 + c] ?? 0) * a;
    (out[3] as Float32Array)[p] = a;
  }
  for (const m of out) boxBlur(m, w, h, r);
  return out as [Float32Array, Float32Array, Float32Array, Float32Array];
}

/** One pixel at `i` toned against its blurred colour `base`. */
function tonePixel(d: Uint8Array, i: number, base: readonly number[], t: Tone): void {
  const v = base.map((b, c) => b + ((d[i + c] ?? 0) - b) * t.detail);
  const y = 0.299 * (v[0] ?? 0) + 0.587 * (v[1] ?? 0) + 0.114 * (v[2] ?? 0);
  for (let c = 0; c < 3; c++)
    d[i + c] = Math.max(0, Math.min(255, Math.round(y + ((v[c] ?? 0) - y) * t.sat + t.lift)));
}

/** The tone the road paint takes before it is laid, so that with the grass pass over it the road ends at CALM.road. */
export const ROAD_BEFORE_GRASS: Tone = {
  detail: CALM.road.detail / CALM.grass.detail,
  sat: CALM.road.sat / CALM.grass.sat,
  lift: CALM.road.lift - CALM.grass.lift,
};

const HOW_BACK = `off-island ground pushed back by tools/engine/decor-recede.ts calm (G8L-33), run by npm run content: the source file with ${CALM.back.detail * 100} % of its local contrast and ${CALM.back.sat * 100} % of its saturation kept, then the day land grade of tools/engine/day-land.ts as countryside (G8L-56), alpha kept, no model call; the painting is the source's`;

/** Where a stamped tile differs from its base, 0 to 1, feathered over ~30 px. */
export function stampMask(
  stamped: Uint8Array,
  base: Uint8Array,
  w: number,
  h: number,
): Float32Array {
  const m = new Float32Array(w * h);
  for (let p = 0; p < w * h; p++) {
    const i = p * 4;
    const diff =
      Math.abs((stamped[i] ?? 0) - (base[i] ?? 0)) +
      Math.abs((stamped[i + 1] ?? 0) - (base[i + 1] ?? 0)) +
      Math.abs((stamped[i + 2] ?? 0) - (base[i + 2] ?? 0));
    m[p] = Math.max(0, Math.min(1, (diff - 15) / 45));
  }
  boxBlur(m, w, h, 12);
  boxBlur(m, w, h, 12);
  for (let p = 0; p < m.length; p++) m[p] = Math.min(1, (m[p] ?? 0) * 2.5);
  return m;
}

/** One glow pixel at `r` px from its window: screen-blended light, where the image is opaque. */
function glowPixel(d: Uint8Array, i: number, r: number, light: readonly number[]): void {
  const g = WINDOW_GLOW;
  if ((d[i + 3] ?? 0) === 0 || r > g.halo) return;
  const f = (r <= g.core ? g.coreGain : 0) + g.haloGain * (1 - r / g.halo) ** 2;
  for (let c = 0; c < 3; c++)
    d[i + c] = Math.round(255 - (255 - (d[i + c] ?? 0)) * (1 - (f * (light[c] ?? 0)) / 255));
}

/** Adds the window glows of `points` to a straight-alpha RGBA image in place. */
export function addWindows(
  d: Uint8Array,
  w: number,
  points: readonly (readonly [number, number])[],
): void {
  const R = WINDOW_GLOW.halo;
  const light = colour(WINDOW_GLOW.token).c;
  const h = d.length / 4 / w;
  for (const [x0, y0] of points)
    for (let y = Math.max(0, y0 - R); y <= Math.min(h - 1, y0 + R); y++)
      for (let x = Math.max(0, x0 - R); x <= Math.min(w - 1, x0 + R); x++)
        glowPixel(d, (y * w + x) * 4, Math.hypot(x - x0, y - y0), light);
}

type Job = { out: string; source: string; kind: "recul" | "lueur" | "lune" };

/** G8L-63: one night painting moonlit in place (MOON_CLOTH). */
export function moonCloth(d: Uint8Array): void {
  const { mix, value, tilt } = MOON_CLOTH;
  for (let i = 0; i < d.length; i += 4) {
    if (!(d[i + 3] ?? 0)) continue;
    const y = luma(d, i) * value;
    for (let c = 0; c < 3; c++) {
      const v = d[i + c] ?? 0;
      d[i + c] = Math.max(0, Math.min(255, Math.round(v + (y * (tilt[c] ?? 1) - v) * mix)));
    }
  }
}

type Img = { w: number; h: number; data: Uint8Array };

/** A decor prop's day `.recul`: a lamp's metal to iron, then the scenery grade, masked off its base's stamp. */
function recul(img: Img, source: string, base: Img | undefined): void {
  if (LANTERNS.has(source)) ironLantern(img.data);
  let weight =
    base && base.w === img.w && base.h === img.h
      ? stampMask(img.data, base.data, img.w, img.h)
      : undefined;
  if (FLAMES.has(source)) {
    // wave 15: the bowl takes the scenery grade, its flame keeps its day value
    const w = weight ?? new Float32Array(img.w * img.h).fill(1);
    for (let p = 0; p < w.length; p++) {
      const r = img.data[p * 4] ?? 0;
      const b = img.data[p * 4 + 2] ?? 0;
      // the flame's darker orange tongues too (red far over blue, any value); the gold bowl stays under 120
      const flame = Math.max(
        warmLight(img.data, p * 4),
        Math.max(0, Math.min(1, (r - b - 120) / 40)),
      );
      w[p] = (w[p] ?? 0) * (1 - flame);
    }
    weight = w;
  }
  recede(img.data, weight);
}

/** The derived decor files art.json names, each with its source; sorted, once each. */
export function recededArt(): Job[] {
  const art = JSON.parse(fs.readFileSync(path.join(ROOT, "content/village/map/art.json"), "utf8"));
  const found = new Set<string>();
  const walk = (o: unknown): void => {
    if (typeof o === "string" && [RECUL, LUEUR, LUNE].some((s) => o.endsWith(s))) found.add(o);
    else if (o && typeof o === "object") Object.values(o).forEach(walk);
  };
  walk(art);
  return [...found].sort().map((out) => {
    const kind = out.endsWith(RECUL) ? "recul" : out.endsWith(LUNE) ? "lune" : "lueur";
    const suffix = { recul: RECUL, lueur: LUEUR, lune: LUNE }[kind];
    return { out, kind, source: `${out.slice(0, -suffix.length)}.webp` };
  });
}

/** The base tile a stamped tile was painted over, when it exists: `x.t4-6.webp` -> `x.webp`. */
const baseOf = (source: string) => {
  const base = source.replace(/\.t\d+-\d+\.webp$/, ".webp");
  return base !== source && fs.existsSync(path.join(ROOT, base)) ? base : undefined;
};

/** Off-island ground pushed back (CALM.back), then the day's land grade as countryside (G8L-56; its night is graded
 * from the source, ground-night.ts). */
function pushBack(d: Uint8Array, w: number, h: number): void {
  calm(d, w, h, () => CALM.back);
  for (let p = 0; p < d.length; p += 4) if (d[p + 3]) dayLandPixel(d, p, 0);
}

/** Re-bakes every derived decor file from its source and writes its provenance from the source's. */
export function recedeDecorArt(): void {
  const jobs = recededArt();
  if (!jobs.length) return;
  const cache = process.env.ENGINE_CACHE ?? path.join(ROOT, ".cache");
  fs.mkdirSync(cache, { recursive: true });
  const work = fs.mkdtempSync(path.join(cache, "recede-"));
  try {
    // G8L-73: a function of the jobs and the bytes of their sources and bases (and the code)
    const key = bakeKey(
      "recede",
      jobs.map((j) => {
        const base = baseOf(j.source);
        return [j, fileDigest(j.source), base ? [base, fileDigest(base)] : null];
      }),
    );
    const { files: webps } = cached(key, () => {
      const bases = jobs.map((j) =>
        j.kind === "recul" && !offIsland(j.source) ? baseOf(j.source) : undefined,
      );
      codecInChildren(
        ["decode", work],
        [
          ...jobs.flatMap((j, i) => [path.join(ROOT, j.source), String(i)]),
          ...bases.flatMap((b, i) => (b ? [path.join(ROOT, b), `base-${i}`] : [])),
        ],
        bakeJobs(),
        2,
      );
      const read = (name: string) => {
        const b = fs.readFileSync(path.join(work, `${name}.rgba`));
        return {
          head: b.subarray(0, 8),
          w: b.readUInt32BE(0),
          h: b.readUInt32BE(4),
          data: new Uint8Array(b.subarray(8)),
        };
      };
      const files = jobs.map((j, i) => {
        const img = read(String(i));
        if (j.kind === "lueur") addWindows(img.data, img.w, DECOR_WINDOWS[j.source] ?? []);
        else if (j.kind === "lune") moonCloth(img.data);
        else if (offIsland(j.source)) pushBack(img.data, img.w, img.h);
        else recul(img, j.source, bases[i] ? read(`base-${i}`) : undefined);
        const file = path.join(work, `${i}.rgba`);
        fs.writeFileSync(file, Buffer.concat([img.head, Buffer.from(img.data)]));
        return file;
      });
      const off = files.filter((_, i) => offIsland(jobs[i]?.source ?? ""));
      const on = files.filter((_, i) => !offIsland(jobs[i]?.source ?? ""));
      if (on.length) codecInChildren(["webp-lossy", QUALITY, work], on);
      if (off.length) codecInChildren(["webp-lossy", OFF_ISLAND_QUALITY, work], off);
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
    jobs.forEach(({ out, source, kind }, i) => {
      fs.writeFileSync(path.join(ROOT, out), webps[i] as Buffer);
      const entry = ledger[source];
      if (!entry) throw new Error(`no provenance entry for ${source}`);
      ledger[out] = {
        ...entry,
        derived_from: source,
        how: { lueur: HOW_LUEUR, lune: HOW_LUNE, recul: offIsland(source) ? HOW_BACK : HOW_RECUL }[
          kind
        ],
      };
    });
    fs.writeFileSync(ledgerPath, provenanceText(ledger));
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}
