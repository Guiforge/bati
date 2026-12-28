// G7-15: each building's earth patch rasterised at content build time into its own small day and night image,
// named by the hash of its lossless webp bytes and served by content/village/generated/skirts (see skirtsConfig).
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { mapMeta } from "@/content/village/generated/config";
import * as content from "@/content/village/generated/index.node";
import { project, unproject } from "@/src/engine/core/projection";
import { bodyVisualOf } from "@/src/engine/scene/art";
import { castBox, SUN } from "@/src/engine/scene/shadows";
import type { Entity, Rect } from "@/src/engine/scene/types";
import { bakeKey, codecInChildren, fileDigest, keep, lookup } from "./bake-cache";
import { casterArt, casterOf, castMap, shadeSkirt } from "./cast-shadows";
import { DAY_LAND, gradeDayYard } from "./day-land";
import { DAY_LOOK } from "./day-look";
import { CALM, calm } from "./decor-recede";
import { formatWithBiome, ROOT } from "./format";
import { GENERATED_HEADER, sortKeys } from "./generate";
import { NIGHT_GRADE, nightLand } from "./ground-night";
import { type Emitter, emittersOf, firelightInput, layFirelight } from "./night-light";

// G8L-51: the yards' light constants live with the firelight now
export { POOL_LIGHT } from "./night-light";

import { colour, type Raster } from "./png/draw";
import { bodyKey } from "./png/resolve";
import type { Entry } from "./provenance";
import { ranksAt, sceneOf } from "./scene-cmd";

export const SKIRTS_DIR = "content/village/generated/skirts";
const GROUND_K = mapMeta.zoom.groundPxPerDp;
/**
 * A skirt's density (G8L-15): half the ground's. The pool and the plinth are soft gradients and the patch rim is
 * feathered, so they survive it; at the ground's density the 42 images decoded to 45 MB at level 12, at half to a
 * quarter of that. The image is laid out at its pose, so the app scales it up. Must divide GROUND_K.
 */
export const SKIRT_PX_PER_DP = GROUND_K / 2;
/**
 * A trophy's painted yard (G8L-15c): `yards.json` names each building's webp (straight alpha, the yard cut with a
 * feathered irregular edge) and the map dp box it was painted over. The day skirt is the yard resampled into the
 * skirt's pose; the night skirt is the same yard through the night ground's grade, with the trophy's cast light on it.
 */
export const YARDS_DIR = "content/village/paint/yards";
/**
 * How a yard lies (G8L-15c, G8L-16): at `opacity` (quieter than the building that stands on it, level 1 first), fading out
 * toward the footprint's back corner (behind the building, where a small rank 1 sprite would show its straight edge)
 * from `back[1]` to `back[0]` of the footprint's half diagonal, and to nothing over `edge` px before the image's box.
 */
// G8L-63: `paint`, the painted yard's alpha through a smoothstep from `paint[0]` to `paint[1]`: its long feathered
// edge laid brown over grass read as a grey airbrush haze; this keeps its irregular outline with a short, painted fade
export const YARD_LAY = { opacity: 1, back: [-1.05, -0.35], edge: 6, paint: [0.12, 0.6] } as const;
/**
 * G8L-69: the stages drawn only over a paved heart, by configId: their yard is not laid, the cobbles or flagstones show
 * (its cast shadow and, by night, the ground's own firelight stay). The campfire's mythic brazier (rank 10 then, so levels 10
 * to 12) stood on a slab of bare earth that broke the cobbled ring at 10 and 11 and the flagstone ring at 12.
 */
// The high road (option A) stands on the grand route over the stream: a yard of earth would cover the water and the road.
// shortcut: a table read off the stills; derive it from a paving mask of the land paint if one is ever painted.
export const YARD_PAVED: Readonly<Record<string, readonly string[]>> = {
  campfire: ["mythic", "great_fire_10", "great_fire_11", "great_fire_12"],
  high_road: ["rough", "solid", "grand", "legendary", "mythic"],
};
const RENDER_DIR = path.join(ROOT, "tools/render");

type Light = "day" | "night";
/** One baked image: the raster, its lossless webp bytes and the first 16 hex of their sha256. */
export type BakedImage = { w: number; h: number; raster: Raster; bytes: Buffer; hash: string };
/** A baked image as the bake writes it: the raster is not kept by the cache. */
type SkirtImage = Omit<BakedImage, "raster">;
export type BakedSkirt = { entity: Entity; day: SkirtImage; night: SkirtImage };
type Img = { key: string; w: number; h: number };

const sha = (b: Buffer | string) => createHash("sha256").update(b).digest("hex").slice(0, 16);
const spec = (e: Entity) => JSON.stringify([e.id, e.pose, e.traits]);

/** The building each skirt image casts the shadow of, by skirt visual (filled by skirtsToBake). */
const casterOfSkirt = new Map<string, Entity>();
/** The building a skirt casts the shadow of, once skirtsToBake has run (the plinth bake reads its pose, footprint and painting). */
export const ownerOfSkirt = (skirt: Entity): Entity | undefined =>
  casterOfSkirt.get(bodyVisualOf(skirt) ?? skirt.id);

/** The firelight each skirt image takes by night, by skirt visual (filled by skirtsToBake). */
const lightsOfSkirt = new Map<string, Emitter[]>();

/** The claimed bases the ladders name (rule B), and none: every stage a hero can reach is drawn by one of them. */
function basesNamed(ids: readonly string[]): number[] {
  const named = ids.flatMap((id) =>
    content.buildingOf(id).ladder.map((e) => (e.from as { base?: number }).base ?? 0),
  );
  return [...new Set([0, ...named])].sort((a, b) => a - b);
}

/**
 * The `skirt` ground entities of the map, one per visual: each building at every rank its level allows (1 to n), under
 * every claimed base, by day and by night, so every stage the app can draw has its cast shadow (G8L-41); throws when a
 * visual differs between levels.
 */
export function skirtsToBake(): Entity[] {
  const byVisual = new Map<string, Entity>();
  const levels = new Map<string, { all: Set<number>; max: Set<number> }>();
  const seenAt = (e: Entity, n: number) => {
    const v = bodyVisualOf(e) ?? e.id;
    const seen = levels.get(v) ?? { all: new Set<number>(), max: new Set<number>() };
    seen.all.add(n);
    levels.set(v, seen);
  };
  for (const [scene, , n] of stageScenes())
    for (const e of scene.layers.ground)
      if (e.kind === "skirt") {
        keepSkirt(byVisual, e, scene);
        seenAt(e, n);
      }
  lightYards(byVisual, levels);
  return [...byVisual.values()];
}

/** G8L-79: each yard's lights, every light of the max night scene that lights the ground under it (yardLights). */
function lightYards(
  byVisual: ReadonlyMap<string, Entity>,
  levels: Map<string, { all: Set<number>; max: Set<number> }>,
): void {
  for (let n = 1; n <= mapMeta.levels; n++)
    for (const e of maxNight(n).layers.ground)
      if (e.kind === "skirt") levels.get(bodyVisualOf(e) ?? e.id)?.max.add(n);
  for (const [v, seen] of levels) {
    if (byVisual.has(v)) lightsOfSkirt.set(v, yardLights(seen));
  }
}

/** A level's night scene with every building at its highest rank: the scene the ground raster's firelight is lit by. */
const maxNights = new Map<number, ReturnType<typeof sceneOf>>();
function maxNight(n: number) {
  let held = maxNights.get(n);
  if (!held) {
    held = sceneOf({ n, light: "night", quality: "standard", day: 1, state: "max" });
    maxNights.set(n, held);
  }
  return held;
}

/**
 * G8L-79: every light of the max night scene the ground under a yard is lit by (generate-ground-raster.ts lightsOf), its
 * own building's at that scene's stage included: a yard lit by its own building alone covered the campfire's pool with
 * an unlit patch, so the pool took the yards' outline; and a yard lit by its own stage's windows (a lower one than the
 * ground's) stood as a dark frame in the windows' pool. The level is the median of those that draw this visual at its
 * highest rank, or the first level that can draw it.
 */
// shortcut: one yard image serves every level, so its neighbours' light is one level's; a night skirt per level would be exact.
function yardLights(seen: { all: Set<number>; max: Set<number> }): Emitter[] {
  // a stage no max scene draws (a lower rank kept at a higher level) takes its first level's lights: at a later one the
  // lights of a level it never stands in lit strips of its yard where the ground beside had none (the watchtower at 4)
  const pick = [...(seen.max.size ? seen.max : seen.all)].sort((a, b) => a - b);
  const n = seen.max.size ? pick[Math.floor((pick.length - 1) / 2)] : pick[0];
  if (n === undefined) return [];
  return emittersOf(Object.values(maxNight(n).layers).flat(), n);
}

/** Every level's scene with all its buildings at each rank it allows, under each claimed base, in each light. */
function* stageScenes() {
  for (let n = 1; n <= mapMeta.levels; n++) {
    const ids = Object.keys(ranksAt(n, "max"));
    const all = (v: number) => Object.fromEntries(ids.map((id) => [id, v]));
    for (let r = 1; r <= n; r++)
      for (const b of basesNamed(ids))
        for (const light of ["day", "night"] as const)
          yield [
            sceneOf({ n, light, quality: "standard", day: 1, ranks: all(r), bases: all(b) }),
            light,
            n,
          ] as const;
  }
}

/** A skirt kept once per visual, with the building whose shadow it bakes; throws when a visual differs between levels. */
function keepSkirt(
  byVisual: Map<string, Entity>,
  e: Entity,
  scene: { layers: { objects: readonly Entity[] } },
) {
  const visual = bodyVisualOf(e) ?? e.id;
  const seen = byVisual.get(visual);
  if (seen && spec(seen) !== spec(e)) throw new Error(`skirt ${visual} differs between levels`);
  if (seen) return;
  byVisual.set(visual, e);
  const owner = scene.layers.objects.find((o) => o.id === e.owner);
  if (owner) casterOfSkirt.set(visual, owner);
}

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
/** The map dp point at the centre of a skirt image pixel. */
const dpOf = (entity: Entity, k: number, px: number, py: number): [number, number] => [
  entity.pose.x + (px + 0.5) / k,
  entity.pose.y + (py + 0.5) / k,
];

/** A yard: its webp, the map dp box it was painted over, and the footprint corner of the building it was painted for. */
type Yard = { source: string; box: Rect; corner: readonly [number, number] };

/** yards.json: the painted yard of each building by configId. */
export function yardsOf(): Record<string, Yard> {
  const file = path.join(ROOT, YARDS_DIR, "yards.json");
  return fs.existsSync(file)
    ? (JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, Yard>)
    : {};
}

const decoded = new Map<string, Raster>();
/** A yard webp decoded once per process. */
function decodeYard(source: string): Raster {
  const held = decoded.get(source);
  if (held) return held;
  const cache = process.env.ENGINE_CACHE ?? path.join(ROOT, ".cache");
  fs.mkdirSync(cache, { recursive: true });
  const dir = fs.mkdtempSync(path.join(cache, "yard-"));
  try {
    execFileSync(process.execPath, [
      path.join(RENDER_DIR, "codec.mjs"),
      "decode",
      dir,
      path.join(ROOT, YARDS_DIR, source),
      "0",
    ]);
    const b = fs.readFileSync(path.join(dir, "0.rgba"));
    const r = { w: b.readUInt32BE(0), h: b.readUInt32BE(4), data: new Uint8Array(b.subarray(8)) };
    decoded.set(source, r);
    return r;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** The entity's painted yard, none for a stage YARD_PAVED lays no yard for. */
function yardOf(entity: Entity): Yard | undefined {
  const stage = (bodyVisualOf(entity) ?? "").split("#")[1] ?? "";
  return YARD_PAVED[entity.configId]?.includes(stage) ? undefined : yardsOf()[entity.configId];
}

/** The building's yard resampled (bilinear, premultiplied) into a w x h raster of its pose; empty when it has none. */
export function yardRaster(entity: Entity, w: number, h: number, k: number): Raster {
  const raster: Raster = { w, h, data: new Uint8Array(w * h * 4) };
  const yard = yardOf(entity);
  if (!yard) return raster;
  const src = decodeYard(yard.source);
  // the yard belongs to its building: where the building has moved since it was painted, the yard moves with it
  const [ox, oy] = project(yard.corner);
  const [nx, ny] = project(entity.footprint.corner);
  const box = { ...yard.box, x: yard.box.x + nx - ox, y: yard.box.y + ny - oy };
  const fx = src.w / box.w;
  const fy = src.h / box.h;
  const at = (x: number, y: number, c: number) =>
    src.data[
      (Math.min(src.h - 1, Math.max(0, y)) * src.w + Math.min(src.w - 1, Math.max(0, x))) * 4 + c
    ] ?? 0;
  for (let py = 0; py < h; py++)
    for (let px = 0; px < w; px++) {
      const [x, y] = dpOf(entity, k, px, py);
      const sx = (x - box.x) * fx - 0.5;
      const sy = (y - box.y) * fy - 0.5;
      if (sx < -1 || sy < -1 || sx > src.w || sy > src.h) continue;
      const [x0, y0] = [Math.floor(sx), Math.floor(sy)];
      const [u, v] = [sx - x0, sy - y0];
      const wts = [(1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v];
      const pts = [
        [x0, y0],
        [x0 + 1, y0],
        [x0, y0 + 1],
        [x0 + 1, y0 + 1],
      ] as const;
      let a = 0;
      const rgb = [0, 0, 0];
      pts.forEach(([qx, qy], n) => {
        const inside = qx >= 0 && qy >= 0 && qx < src.w && qy < src.h;
        const al = inside ? at(qx, qy, 3) / 255 : 0;
        a += (wts[n] ?? 0) * al;
        for (let c = 0; c < 3; c++) rgb[c] = (rgb[c] ?? 0) + (wts[n] ?? 0) * al * at(qx, qy, c);
      });
      if (a <= 0) continue;
      const i = (py * w + px) * 4;
      const [gx, gy] = unproject([x, y]);
      const [cx, cy] = entity.footprint.corner;
      const [fw, fh] = entity.footprint.size;
      const t = (gx - cx) / fw + (gy - cy) / fh - 1;
      for (let c = 0; c < 3; c++) raster.data[i + c] = Math.round((rgb[c] ?? 0) / a);
      // G8L-16: faded to nothing before the image's box, so a wide front yard is never cut by it
      const fade = smooth(0, YARD_LAY.edge, Math.min(px, py, w - 1 - px, h - 1 - py));
      raster.data[i + 3] = Math.round(
        smooth(YARD_LAY.paint[0], YARD_LAY.paint[1], a) *
          YARD_LAY.opacity *
          smooth(YARD_LAY.back[0], YARD_LAY.back[1], t) *
          fade *
          255,
      );
    }
  return raster;
}

/** The patch of one skirt entity in a light at `SKIRT_PX_PER_DP`, ceil(pose * k) pixels, unencoded: its painted box, padded transparent right and down. */
function skirtRaster(entity: Entity, light: Light): Raster {
  const k = SKIRT_PX_PER_DP;
  const raster = paintedRaster(entity, light);
  const w = Math.ceil(entity.pose.w * k);
  const h = Math.ceil(entity.pose.h * k);
  if (w === raster.w && h === raster.h) return raster;
  const out: Raster = { w, h, data: new Uint8Array(w * h * 4) };
  for (let y = 0; y < raster.h; y++)
    out.data.set(raster.data.subarray(y * raster.w * 4, (y + 1) * raster.w * 4), y * w * 4);
  return out;
}

/** The painted box of a skirt (`traits.painted`, else its pose) at `SKIRT_PX_PER_DP`, ceil(box * k) pixels. */
function paintedRaster(entity: Entity, light: Light): Raster {
  const k = SKIRT_PX_PER_DP;
  const [pw, ph] = entity.traits.painted ?? [entity.pose.w, entity.pose.h];
  const w = Math.ceil(pw * k);
  const h = Math.ceil(ph * k);
  const raster = yardRaster(entity, w, h, k);
  // G8L-33: a quieter apron, by day and so by night, whose grade starts from it
  calm(raster.data, w, h, () => CALM.apron);
  const day = light === "night" ? new Uint8Array(raster.data) : null;
  // G8L-60: by night the yard is the night land's own function of its day (no slab), by day the land's day grade
  if (light === "night") nightLand(raster);
  else gradeDayYard(raster, entity.pose, k);
  // G8L-41: the building's cast shadow for this stage, under the firelight so it never eats it
  const visual = bodyVisualOf(entity) ?? entity.id;
  const building = casterOfSkirt.get(visual);
  const caster = building && casterOf(building);
  if (caster) shadeSkirt(raster, castMap([caster], castBox(building.pose)), entity.pose, k, light);
  // G8L-51: the same firelight as the ground's, from this building's lights, over the day yard
  if (day) layFirelight(raster, day, entity.pose, k, lightsOfSkirt.get(visual) ?? []);
  return raster;
}

/** Each raster as lossless webp, all through one codec child (G8L-73: one child per image cost a wasm start each). */
function encodeLossless(rasters: readonly Raster[]): Buffer[] {
  if (!rasters.length) return [];
  const cache = process.env.ENGINE_CACHE ?? path.join(ROOT, ".cache");
  fs.mkdirSync(cache, { recursive: true });
  const dir = fs.mkdtempSync(path.join(cache, "skirt-"));
  try {
    const files = rasters.map((r, i) => {
      const head = Buffer.alloc(8);
      head.writeUInt32BE(r.w, 0);
      head.writeUInt32BE(r.h, 4);
      const file = path.join(dir, `${i}.rgba`);
      fs.writeFileSync(file, Buffer.concat([head, Buffer.from(r.data)]));
      return file;
    });
    codecInChildren(["webp", dir], files);
    return rasters.map((_, i) => fs.readFileSync(path.join(dir, `${i}.webp`)));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** The patch of one skirt entity in a light, encoded as webp. */
export function bakeSkirt(entity: Entity, light: Light): BakedImage {
  const raster = skirtRaster(entity, light);
  const [bytes = Buffer.alloc(0)] = encodeLossless([raster]);
  return { w: raster.w, h: raster.h, raster, bytes, hash: sha(bytes) };
}

/** G8L-73: what one skirt image is a function of besides the bake's code: the entity, its caster and the bytes it
 * reads (the caster's painting, the yard), its firelight. */
function skirtKey(entity: Entity, light: Light): string {
  const visual = bodyVisualOf(entity) ?? entity.id;
  const building = casterOfSkirt.get(visual);
  const yard = yardOf(entity);
  return bakeKey(
    "skirt",
    light,
    entity,
    building ?? null,
    building ? casterArt(building) : null,
    yard ? [yard, fileDigest(path.join(YARDS_DIR, yard.source))] : null,
    lightsOfSkirt.get(visual) ?? null,
  );
}

/** Every entity's day and night skirt (skirtsToBake first), each kept by the bake cache, the misses encoded at once. */
export function bakeSkirts(entities: readonly Entity[]): BakedSkirt[] {
  const jobs = entities.flatMap((entity) =>
    (["day", "night"] as const).map((light) => ({ entity, light, key: skirtKey(entity, light) })),
  );
  const held = jobs.map((j) => lookup<{ w: number; h: number }>(j.key));
  const todo = jobs.flatMap((_, i) => (held[i] ? [] : [i]));
  const rasters = todo.map((i) => skirtRaster(jobs[i]?.entity as Entity, jobs[i]?.light as Light));
  const bytes = encodeLossless(rasters);
  todo.forEach((i, n) => {
    const r = rasters[n] as Raster;
    held[i] = keep(jobs[i]?.key as string, {
      meta: { w: r.w, h: r.h },
      files: [bytes[n] as Buffer],
    });
  });
  const image = (i: number): SkirtImage => {
    const b = held[i];
    if (!b?.files[0]) throw new Error(`skirt ${i}: not baked`);
    return { ...b.meta, bytes: b.files[0], hash: sha(b.files[0]) };
  };
  return entities.map((entity, n) => ({ entity, day: image(2 * n), night: image(2 * n + 1) }));
}

/** Each skirt's yard entry and the sha of its bytes, so a repainted yard makes the digest stale. */
function yardsUsed(entities: readonly Entity[]) {
  const yards = yardsOf();
  return entities.map((e) => {
    const y = yards[e.configId];
    return y
      ? [e.configId, y, sha(fs.readFileSync(path.join(ROOT, YARDS_DIR, y.source)))]
      : [e.configId, null];
  });
}

/** The first 16 hex of the sha256 over every skirt's bake input and the scale. */
export function skirtInputDigest(entities: readonly Entity[]): string {
  return sha(
    JSON.stringify([
      SKIRT_PX_PER_DP,
      YARD_LAY,
      YARD_PAVED,
      yardsUsed(entities),
      // the firelight and its emitters (G8L-51), and the night grade the yards take (G8L-15c)
      ...entities.map((e) => firelightInput(lightsOfSkirt.get(bodyVisualOf(e) ?? e.id) ?? [])),
      NIGHT_GRADE,
      DAY_LAND,
      CALM.apron,
      // G8L-41: the cast shadow, from each stage's painting
      SUN,
      colour("isoOmbrePeinte"),
      DAY_LOOK.shadow,
      ...entities.map((e) => {
        const b = casterOfSkirt.get(bodyVisualOf(e) ?? e.id);
        return b ? [bodyKey(b, "day", content), b.pose, b.traits.shadow] : null;
      }),
      ...entities.map((e) => spec(e)),
    ]),
  );
}

const keyOf = (b: SkirtImage) => `${SKIRTS_DIR}/${b.hash}.webp`;

/** The skirt art by entity id, as the content index serves it. */
export function skirtsConfigOf(baked: readonly BakedSkirt[]): Record<string, Record<Light, Img>> {
  const img = (b: SkirtImage): Img => ({ key: keyOf(b), w: b.w, h: b.h });
  return Object.fromEntries(
    baked.map((s) => [
      bodyVisualOf(s.entity) ?? s.entity.id,
      { day: img(s.day), night: img(s.night) },
    ]),
  );
}

/** The TS modules of the directory by repo path: `skirts/index.ts` exporting `skirtsConfig()` (the app graph imports it, so no top-level data) and `skirts/input.ts` exporting `input` (node and tests only). */
export function generateSkirtModules(baked: readonly BakedSkirt[]): Record<string, string> {
  const p = `${SKIRTS_DIR}/index.ts`;
  const q = `${SKIRTS_DIR}/input.ts`;
  const config = JSON.stringify(sortKeys(skirtsConfigOf(baked)));
  return {
    [p]: formatWithBiome(
      p,
      `${GENERATED_HEADER}\n/** @public the skirt art by entity id */\nexport function skirtsConfig() {\n  return ${config} as const;\n}\n`,
    ),
    [q]: formatWithBiome(
      q,
      `${GENERATED_HEADER}\n/** @public read by engine-content-fresh */\nexport const input = "${skirtInputDigest(baked.map((s) => s.entity))}";\n`,
    ),
  };
}

/** The ledger entry of every skirt webp key. */
export function skirtProvenance(baked: readonly BakedSkirt[]): Record<string, Entry> {
  const users = new Map<string, Set<string>>();
  for (const s of baked)
    for (const b of [s.day, s.night])
      users.set(
        keyOf(b),
        (users.get(keyOf(b)) ?? new Set()).add(`content/village/buildings/${s.entity.configId}`),
      );
  return Object.fromEntries(
    [...users]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([key, set]) => [
        key,
        {
          provider: "engine",
          model: "generate-skirts",
          derived_from: ["content/village/map/dressing.json", ...[...set].sort()],
        },
      ]),
  );
}

/** The ledger with every generate-skirts entry replaced by the fresh bake's, keys sorted. */
export function withSkirtProvenance(
  ledger: Record<string, unknown>,
  baked: readonly BakedSkirt[],
): Record<string, unknown> {
  const kept = Object.entries(ledger).filter(
    ([, e]) => (e as { model?: string }).model !== "generate-skirts",
  );
  return Object.fromEntries(
    [...kept, ...Object.entries(skirtProvenance(baked))].sort(([a], [b]) => (a < b ? -1 : 1)),
  );
}
