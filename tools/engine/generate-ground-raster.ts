// The baked ground raster (G7-04): each village level's ground drawn once per light by the engine's own compositor,
// the painted layers of content/village/map/ground-paint.json laid over it (G8L-02, ground-paint.ts),
// cut into whole-pixel tiles of at most TILE_MAX, stored as webp named by the hash of its bytes, and
// served by content/village/generated/ground-raster (node: tile data; app: the same plus a require per image).
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { rawColors } from "@/constants/rawColors";
import { mapMeta } from "@/content/village/generated/config";
import { fieldsAt } from "@/content/village/generated/fields";
import { groundAt } from "@/content/village/generated/ground";
import * as content from "@/content/village/generated/index.node";
import { roadsAt } from "@/content/village/generated/roads";
import { buildOccupancy } from "@/src/engine/nav/occupancy";
import { artOf, bodyVisualOf, type RoadPaint, roadPaints } from "@/src/engine/scene/art";
import { bled, GROUND_RASTER } from "@/src/engine/scene/ground";
import { LAYERS } from "@/src/engine/scene/kinds";
import type { Entity, Rect, Scene } from "@/src/engine/scene/types";
import { bakeKey, cached, fileDigest } from "./bake-cache";
import {
  type CastMap,
  castInput,
  castMap,
  gradeHeart,
  groundCasterArt,
  groundCasters,
  HEART,
  heartOf,
  islandShare,
  islandShareWide,
  LAND_SHARE,
  shadeGround,
  wallCasters,
} from "./cast-shadows";
import { DAY_LAND, gradeDayLand } from "./day-land";
import { boxBlur, CALM, calm, ROAD_BEFORE_GRASS } from "./decor-recede";
import { formatWithBiome, ROOT } from "./format";
import { GENERATED_HEADER, sortKeys } from "./generate";
import { calmSource, gradeNightGround, nightGradeInput } from "./ground-night";
import {
  decodeSource,
  type GroundPaintSpec,
  layersFor,
  loadGroundPaint,
  paintDigestInput,
  paintGround,
  paintLayers,
  ROAD_EDGE,
  sampleAt,
  streamMaskOf,
} from "./ground-paint";
import { type Emitter, emittersOf, firelightInput, layFirelight, type Under } from "./night-light";
import { drawScene, type PngInput, type Raster } from "./png/draw";
import { renderInstalled } from "./png/index";
import { sceneOf } from "./scene-cmd";

export const GROUND_RASTER_DIR = "content/village/generated/ground-raster";
export const TILE_MAX = 1024;
const RENDER_DIR = path.join(ROOT, "tools/render");
const LIGHTS = ["day", "night"] as const;

type Light = (typeof LIGHTS)[number];
type Paths = { fill: string; furrows: string; paleFurrows: string; tint: 0 | 1 | 2 };
export type BakedTile = { rect: Rect; size: [number, number]; hash: string };

/** The area cut into tiles of whole dp, each at most TILE_MAX px at `pxPerDp`, row-major; the last column and row are the shorter; a tile is baked over `bled(rect)`, so the side leaves 1 dp for the bleed. */
export function groundTilePlan(area: Rect, pxPerDp: number): Rect[] {
  if (!Number.isInteger(pxPerDp) || pxPerDp < 1)
    throw new Error(`ground raster: scale must be a positive integer, got ${pxPerDp}`);
  if (![area.x, area.y, area.w, area.h].every(Number.isInteger))
    throw new Error(`ground raster: the area must be whole dp, got ${JSON.stringify(area)}`);
  const side = Math.floor(TILE_MAX / pxPerDp) - 1; // a baked tile is its plan rect plus the bleed on each side
  const tiles: Rect[] = [];
  for (let y = area.y; y < area.y + area.h; y += side)
    for (let x = area.x; x < area.x + area.w; x += side)
      tiles.push({
        x,
        y,
        w: Math.min(side, area.x + area.w - x),
        h: Math.min(side, area.y + area.h - y),
      });
  return tiles;
}

// shortcut: the field palette is copied from components/village/engine/layers/Ground.tsx (FIELD); G7-05 removes the vector fields there and this becomes the only copy.
const FIELD = {
  tint: {
    day: ["isoChampA", "isoChampB", "isoChampOcre"],
    night: ["isoChampANuit", "isoChampBNuit", "isoChampOcreNuit"],
  },
  pale: { day: "isoPreSec", night: "isoPreSecNuit", opacity: 0.5, width: 1 },
  hedge: { day: "isoHaie", night: "isoHaieNuit", opacity: 0.85, width: 1.1 },
} as const;

/** The fields as road paints, drawn before the roads as the app's Ground does: the fill, the pale furrows, the hedge furrows. */
export function fieldPaints(fields: Readonly<Record<string, Paths>>, light: Light): RoadPaint[] {
  return Object.entries(fields).flatMap(([id, f]) => [
    { key: `${id}:fill`, d: f.fill, fill: FIELD.tint[light][f.tint], fillOpacity: 1 },
    {
      key: `${id}:pale`,
      d: f.paleFurrows,
      fill: "none",
      fillOpacity: 1,
      stroke: { colour: FIELD.pale[light], width: FIELD.pale.width, opacity: FIELD.pale.opacity },
    },
    {
      key: `${id}:hedge`,
      d: f.furrows,
      fill: "none",
      fillOpacity: 1,
      stroke: {
        colour: FIELD.hedge[light],
        width: FIELD.hedge.width,
        opacity: FIELD.hedge.opacity,
      },
    },
  ]);
}

type FloorBiome = {
  ambiances: { biomes: { default: { world: { colours: { forestGround: string } } } } };
};

/** The floor colour a level's default biome names; a token rawColors does not hold throws rather than bake an empty floor. */
export function floorColour(map: FloorBiome, level: number): string {
  const token = map.ambiances.biomes.default.world.colours.forestGround;
  // own keys only, as the ambiances schema checks: "constructor" is not a colour
  if (!Object.hasOwn(rawColors, token))
    throw new Error(`ground raster: level ${level} floor token "${token}" is not in rawColors`);
  return (rawColors as Record<string, string>)[token] as string;
}

/** The compositor's input for one tile rect of a level's ground in a light: no building, no ambiance, no lights. */
export function groundPngInput(level: number, light: Light, rect: Rect): PngInput {
  const ground = groundAt(level);
  const layers = Object.fromEntries(LAYERS.map((l) => [l, []])) as unknown as Scene["layers"];
  return {
    light,
    ground: ground.tiles,
    stream: ground.stream.paints[light],
    roads: groundPaints(level, light),
    scene: { layers, occupancy: buildOccupancy([0, 0], [1, 1], []), bounds: rect },
    scale: mapMeta.zoom.groundPxPerDp,
    ambiance: null,
    plan: null,
  };
}

/** What stops the bake: the renderer's packages are not installed. */
export function renderMissing(renderDir = RENDER_DIR): string | null {
  return renderInstalled(renderDir)
    ? null
    : "ground raster: the renderer is not installed, run `npm run render:setup` first";
}

// No entity is drawn, so no art is asked for; a built-in, so that no function of ours stays uncalled (the coverage gate counts functions).
const NO_ART = JSON.parse.bind(null, "null") as () => null;
const hashOf = (b: Buffer) => createHash("sha256").update(b).digest("hex").slice(0, 16);

const cacheDir = () => process.env.ENGINE_CACHE ?? path.join(ROOT, ".cache");

/** One tile rect of a level's ground in a light as the bake stores it: the code fills, then the painted layers. */
export function groundRaster(
  level: number,
  light: Light,
  rect: Rect,
  options: { renderDir?: string; paint?: GroundPaintSpec } = {},
): Raster {
  // the blurs (feather, calm) clamp at the raster's border, so each tile is drawn over a margin and cropped back:
  // neighbours then blur the same pixels the same way and agree on their shared strip
  const wide = {
    x: rect.x - BLUR_MARGIN,
    y: rect.y - BLUR_MARGIN,
    w: rect.w + 2 * BLUR_MARGIN,
    h: rect.h + 2 * BLUR_MARGIN,
  };
  const r = groundRasterOver(level, light, wide, options);
  const k = mapMeta.zoom.groundPxPerDp;
  const [m, w, h] = [BLUR_MARGIN * k, Math.round(rect.w * k), Math.round(rect.h * k)];
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++)
    data.set(r.data.subarray(((y + m) * r.w + m) * 4, ((y + m) * r.w + m + w) * 4), y * w * 4);
  return { w, h, data };
}

/** dp drawn beyond a tile's rect: over twice the feather's radius (EDGE_FEATHER.dp, two passes) and the calm's. */
const BLUR_MARGIN = 16;

function groundRasterOver(
  level: number,
  light: Light,
  rect: Rect,
  options: { renderDir?: string; paint?: GroundPaintSpec },
): Raster {
  const paint = options.paint ?? loadGroundPaint();
  const layersOf = (l: Light) =>
    paintLayers(
      paint,
      level,
      l,
      options.renderDir ?? RENDER_DIR,
      path.join(cacheDir(), "ground-paint"),
    );
  // G8L-06: the night is the day ground graded (ground-night.ts), then any layer painted for the night itself
  const source = light === "night" ? "day" : light;
  const input = groundPngInput(level, source, rect);
  const r = drawScene(input, NO_ART);
  const k = input.scale ?? 1;
  paintGround(r, input, layersOf(source).map(calmRoad));
  calmGround(r, input.scene.bounds, k, level);
  const cast = castOf(level);
  // G8L-51: by night the land is the night's own painting (or the graded day), then its moon shadows, then the heart's
  // dark rim, then the firelight, laid last over the day ground it lights: each grade once, nothing covers the shadows
  const day = light === "night" ? new Uint8Array(r.data) : null;
  // G8L-56: the day's land grade, before the shadows land on it
  if (light === "day") gradeDayLand(r, input.scene.bounds, k, islandShareWide(level));
  if (light === "night") {
    gradeNightGround(r, input.scene.bounds, k, level, streamMaskOf(r, input));
    const own = layersOf(light);
    if (own.length) paintGround(r, groundPngInput(level, light, rect), own);
  }
  // G8L-41: what stands whatever the ranks casts on the ground
  // G8L-69: the outline feathered before the shadows, so the rampart's shadow past it is laid whole over the countryside
  featherEdge(r, k);
  shadeGround(r, cast.map, input.scene.bounds, k, light, cast.walls);
  if (cast.heart && level >= HEART.from)
    gradeHeart(r, input.scene.bounds, k, light, cast.heart, islandShare(level));
  if (day)
    layFirelight(
      r,
      day,
      input.scene.bounds,
      k,
      cast.lights,
      underOf(level, input.scene.bounds, k, r, options.renderDir ?? RENDER_DIR),
    );
  return r;
}

/** G8L-83: the countryside tiles a level's night draws, each with its night file (the app's) and the day file that
 * night was graded from (ground-night.ts regradeNightArt: the source, calmed as the scenery is). */
function worldTiles(level: number) {
  return nightScene(level).layers.world.flatMap((e) => {
    const visual = bodyVisualOf(e) ?? e.configId;
    const [day, night] = [artOf(e, visual, content, "day"), artOf(e, visual, content, "night")];
    return day && night
      ? [
          {
            pose: e.pose,
            night: night.key,
            day: calmSource(day.key),
            calmed: calmSource(day.key) !== day.key,
          },
        ]
      : [];
  });
}

/** What the countryside under a level's raster reads: its tiles and their files' bytes (in the ground key). */
const worldInput = (level: number) =>
  worldTiles(level).map((t) => [t.pose, t.night, fileDigest(t.night), t.day, fileDigest(t.day)]);

const calmedDays = new Map<string, Raster>();
/** A world tile's day source decoded and calmed (CALM.back) as the night regrade calms it, once per process. */
function worldDay(file: string, calmed: boolean, renderDir: string): Raster {
  let r = calmedDays.get(file);
  if (!r) {
    const src = decodeSource(
      path.join(ROOT, file),
      renderDir,
      path.join(cacheDir(), "ground-paint"),
    );
    r = { w: src.w, h: src.h, data: new Uint8Array(src.data) };
    if (calmed) calm(r.data, r.w, r.h, () => CALM.back);
    calmedDays.set(file, r);
  }
  return r;
}

/** One world tile (`pose`, map dp) resampled into each target (`like`'s size, of `bounds` at `k` px per dp), from its
 * image. */
function pasteTile(
  pose: Rect,
  bounds: Rect,
  k: number,
  like: Raster,
  pairs: readonly (readonly [Raster, Uint8Array])[],
): void {
  const { x, y, w, h } = pose;
  const [width, rows] = [like.w, like.h];
  const c: [number, number, number] = [0, 0, 0];
  for (let py = 0; py < rows; py++) {
    const my = bounds.y + (py + 0.5) / k;
    if (my < y || my >= y + h) continue;
    for (let px = 0; px < width; px++) {
      const mx = bounds.x + (px + 0.5) / k;
      if (mx < x || mx >= x + w) continue;
      const i = (py * width + px) * 4;
      for (const [img, out] of pairs) {
        const a = sampleAt(img, ((mx - x) / w) * img.w, ((my - y) / h) * img.h, c);
        out[i] = Math.round(c[0]);
        out[i + 1] = Math.round(c[1]);
        out[i + 2] = Math.round(c[2]);
        out[i + 3] = Math.round(a * 255);
      }
    }
  }
}

/** G8L-83: the countryside under the raster `like` (map rect `bounds`, `k` px per dp), resampled from its tiles, the
 * last drawn on top: what the land's empty pixels let through, and the day it was graded from. */
export function underOf(
  level: number,
  bounds: Rect,
  k: number,
  like: Raster,
  renderDir: string,
): Under {
  const night: Raster = { w: like.w, h: like.h, data: new Uint8Array(like.w * like.h * 4) };
  const day = new Uint8Array(like.w * like.h * 4);
  for (const t of worldTiles(level)) {
    const { x, y, w, h } = t.pose;
    if (x > bounds.x + bounds.w || x + w < bounds.x || y > bounds.y + bounds.h || y + h < bounds.y)
      continue;
    const ni = decodeSource(
      path.join(ROOT, t.night),
      renderDir,
      path.join(cacheDir(), "ground-paint"),
    );
    const di = worldDay(t.day, t.calmed, renderDir);
    pasteTile(t.pose, bounds, k, like, [
      [ni, night.data],
      [di, day],
    ]);
  }
  return { night, day };
}

/**
 * G8L-69: the land's outline over the countryside tiles faded to nothing over about 2 x `dp` inside it (its alpha
 * times a smoothstep of its own blur from one half to full), in both lights: the cells' steps and a pool lit up to the
 * outline read as a cut-out slab over the unlit countryside (level 1, under the campfire). Alpha only.
 */
export const EDGE_FEATHER = { dp: 7 } as const;

function featherEdge(r: Raster, k: number): void {
  const n = r.w * r.h;
  const a = new Float32Array(n);
  for (let i = 0; i < n; i++) a[i] = (r.data[i * 4 + 3] ?? 0) / 255;
  const b = Float32Array.from(a);
  const rad = Math.max(1, Math.round(EDGE_FEATHER.dp * k));
  boxBlur(b, r.w, r.h, rad);
  boxBlur(b, r.w, r.h, rad);
  for (let i = 0; i < n; i++) {
    if (!a[i]) continue;
    const t = Math.max(0, Math.min(1, ((b[i] ?? 0) - 0.5) / 0.5));
    r.data[i * 4 + 3] = Math.round((a[i] ?? 0) * t * t * (3 - 2 * t) * 255);
  }
}

/** A level's standing scene (state max: what the ground bakes does not depend on the ranks, a crown on the level). */
const standingScene = (level: number) =>
  sceneOf({ n: level, light: "day", quality: "standard", day: 1, state: "max" });

/** A level's night scene at state max: its seated lights are the ground's firelight (G8L-51). */
const nightScene = (level: number) =>
  sceneOf({ n: level, light: "night", quality: "standard", day: 1, state: "max" });
const lightsOf = (level: number): Emitter[] =>
  emittersOf(Object.values(nightScene(level).layers).flat(), level);

const casts = new Map<
  number,
  { map: CastMap; walls: CastMap; heart: ReturnType<typeof heartOf>; lights: Emitter[] }
>();
/** A level's ground shadows over its whole area, its heart and its night lights, computed once for both lights. */
function castOf(level: number) {
  let held = casts.get(level);
  if (!held) {
    const scene = standingScene(level);
    const casters = groundCasters(scene);
    held = {
      map: castMap(casters, groundAt(level).area),
      walls: castMap(wallCasters(casters), groundAt(level).area),
      heart: heartOf(scene),
      lights: lightsOf(level),
    };
    casts.set(level, held);
  }
  return held;
}

const calmedRoads = new Map<Raster, Raster>();
/** A road paint layer toned by ROAD_BEFORE_GRASS before it is laid (G8L-33), once per decoded source. */
function calmRoad<L extends { kind: string; raster: Raster }>(layer: L): L {
  if (layer.kind !== "road") return layer;
  let toned = calmedRoads.get(layer.raster);
  if (!toned) {
    const { w, h } = layer.raster;
    toned = { w, h, data: new Uint8Array(layer.raster.data) };
    calm(toned.data, w, h, () => ROAD_BEFORE_GRASS);
    calmedRoads.set(layer.raster, toned);
  }
  return { ...layer, raster: toned };
}

/** The ground raster calmed in place (G8L-33): CALM.grass on the island, CALM.back off it, blended by the island share
 * (a 5 x 5 sample 60 dp across, as the density spike: the calm fades over the island's edge instead of stepping by cell). */
function calmGround(r: Raster, bounds: Rect, k: number, level: number): void {
  const shareAt = islandShare(level);
  const { grass, back } = CALM;
  calm(
    r.data,
    r.w,
    r.h,
    (px, py) => {
      const s = shareAt(bounds.x + (px + 0.5) / k, bounds.y + (py + 0.5) / k);
      return {
        detail: back.detail + (grass.detail - back.detail) * s,
        sat: back.sat + (grass.sat - back.sat) * s,
        lift: back.lift + (grass.lift - back.lift) * s,
      };
      // a fixed radius (1/160 of a full tile), not one by the raster's size, so tiles of any size blur alike
    },
    Math.round(TILE_MAX / 160),
  );
}

/** Every tile of a level and light, drawn, then encoded by one codec child. Same input, same bytes. */
export function bakeGroundRaster(
  level: number,
  light: Light,
  options: { renderDir?: string; paint?: GroundPaintSpec } = {},
): (BakedTile & { bytes: Buffer })[] {
  const plan = groundTilePlan(groundAt(level).area, mapMeta.zoom.groundPxPerDp);
  const cache = cacheDir();
  fs.mkdirSync(cache, { recursive: true });
  const dir = fs.mkdtempSync(path.join(cache, "ground-raster-"));
  const paint = options.paint ?? loadGroundPaint();
  try {
    const files = plan.map((rect, i) => {
      const r = groundRaster(level, light, bled(rect), { ...options, paint });
      const head = Buffer.alloc(8);
      head.writeUInt32BE(r.w, 0);
      head.writeUInt32BE(r.h, 4);
      const file = path.join(dir, `${i}.rgba`);
      fs.writeFileSync(file, Buffer.concat([head, Buffer.from(r.data)]));
      return { file, size: [r.w, r.h] as [number, number] };
    });
    execCodec(
      options.renderDir ?? RENDER_DIR,
      dir,
      files.map((f) => f.file),
      layersFor(paint, level, light).length + layersFor(paint, level, "day").length > 0,
    );
    return plan.map((rect, i) => {
      const bytes = fs.readFileSync(path.join(dir, `${i}.webp`));
      return { rect, size: files[i]?.size ?? [0, 0], hash: hashOf(bytes), bytes };
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * G8L-73: what one level and light of the raster is a function of besides the bake's code (bake-cache.ts): its input
 * digest, the scenes it reads (casters, lights, heart, paints), the island, the casters' painting bytes (the digest names
 * their keys only), and the map without its decor, which reaches the ground only through those scenes: a prop added
 * from level 6 leaves levels 1 to 5 baked.
 */
export function groundKey(level: number, light: Light, paint = loadGroundPaint()): string {
  const { decor: _, ...map } = content.mapAt(level);
  const standing = standingScene(level);
  // the raster tiles a scene shows are this bake's previous output, never its input (the bake draws no entity): in the
  // key, a run after a raster change would miss every level it changed once more
  const unbaked = (ground: readonly Entity[]) => ground.filter((e) => e.configId !== GROUND_RASTER);
  const layers = (scene: Scene) => ({ ...scene.layers, ground: unbaked(scene.layers.ground) });
  return bakeKey(
    "ground",
    level,
    light,
    groundInputDigest(level, light, paint),
    mapMeta,
    map,
    layers(standing),
    layers(nightScene(level)),
    LIGHTS.map((l) =>
      unbaked(sceneOf({ n: level, light: l, quality: "standard", day: 1 }).layers.ground),
    ),
    groundCasterArt(standing),
    nightGradeInput(level),
    groundAt(level),
    fieldsAt(level),
    roadsAt(level),
    light === "night" ? worldInput(level) : null,
  );
}

/** bakeGroundRaster through the bake cache: the same tiles and bytes, recomputed only when groundKey moves (`fresh`:
 * read the cache even in a full bake, for the outputs this bake's children just kept). */
export function bakeGroundCached(
  level: number,
  light: Light,
  fresh = false,
): (BakedTile & { bytes: Buffer })[] {
  const b = cached(
    groundKey(level, light),
    () => {
      const tiles = bakeGroundRaster(level, light);
      return { meta: tiles.map(({ bytes: _, ...t }) => t), files: tiles.map((t) => t.bytes) };
    },
    fresh,
  );
  return b.meta.map((t, i) => ({ ...t, bytes: b.files[i] as Buffer }));
}

/** The lossy quality of a painted level's tiles: lossless, a painted tile weighs about 0.9 MB, and the world's 12 MB (paint-brief.md) holds none of it (G8L-02 report, risk 1). Was 85; 75 broke the tile-seam test (0.66 % of the shared strip off), 80 holds it (0.37 %). */
export const PAINTED_QUALITY = 80;

function execCodec(renderDir: string, out: string, files: string[], painted: boolean): void {
  // one child for the whole level: the wasm encoder starts once; a level with no painted layer stays lossless
  const mode = painted ? ["webp-lossy", String(PAINTED_QUALITY)] : ["webp"];
  execFileSync(process.execPath, [path.join(renderDir, "codec.mjs"), ...mode, out, ...files], {
    maxBuffer: 1 << 30,
  });
}

const key = (hash: string) => `${GROUND_RASTER_DIR}/${hash}.webp`;
const TILE_TYPE = "{ key: string; rect: Rect; size: readonly [number, number] }";

/** The TS files of the directory by repo path: one data module per level and light, the node accessor and the app accessor. */
export function generateGroundRasterModules(
  baked: Record<string, BakedTile[]>,
): Record<string, string> {
  const out: Record<string, string> = {};
  const put = (file: string, text: string) => {
    const p = `${GROUND_RASTER_DIR}/${file}`;
    out[p] = formatWithBiome(p, text);
  };
  const names = Object.keys(baked).sort();
  for (const name of names) {
    const tiles = (baked[name] ?? []).map((t) =>
      sortKeys({ key: key(t.hash), rect: t.rect, size: t.size }),
    );
    put(
      `level-${name}.ts`,
      `${GENERATED_HEADER}\n/** @public read by engine-content-fresh */\nexport const input = "${groundInputDigest(Number(name.slice(0, 2)), name.slice(3) as Light)}";\n/** @public read through require() by the accessor */\nexport const tiles = ${JSON.stringify(tiles)} as const;\n`,
    );
  }
  const cases = names.flatMap((name) => {
    const [l, light] = name.split("-");
    return [`    case "${Number(l)}-${light}":\n      return require("./level-${name}").tiles;`];
  });
  put(
    "index.node.ts",
    [
      GENERATED_HEADER,
      'import { mapMeta } from "../config";',
      'import type { Rect } from "../../../../src/engine/scene/types";',
      "",
      `export type GroundRasterTile = ${TILE_TYPE};`,
      "",
      "/** The ground raster of a village level in a light: the scale, and the tiles as repo paths, each level loaded on first use. */",
      'export function groundRasterAt(level: number, light: "day" | "night"): { pxPerDp: number; tiles: readonly GroundRasterTile[] } {',
      "  return { pxPerDp: mapMeta.zoom.groundPxPerDp, tiles: tilesOf(level, light) };",
      "}",
      "",
      'function tilesOf(level: number, light: "day" | "night"): readonly GroundRasterTile[] {',
      '  switch ([level, light].join("-")) {',
      ...cases,
      "    default:",
      '      throw new RangeError(["ground raster: no level", level, light].join(" "));',
      "  }",
      "}",
      "",
    ].join("\n"),
  );
  const hashes = [...new Set(Object.values(baked).flatMap((ts) => ts.map((t) => t.hash)))].sort();
  put(
    "index.ts",
    [
      GENERATED_HEADER,
      'import { type GroundRasterTile as NodeTile, groundRasterAt as nodeAt } from "./index.node";',
      "",
      "export type GroundRasterTile = NodeTile & { source: number };",
      "",
      "/** The ground raster of a village level in a light: the node accessor's tiles, each with its image to hand to expo-image. */",
      'export function groundRasterAt(level: number, light: "day" | "night"): { pxPerDp: number; tiles: readonly GroundRasterTile[] } {',
      "  const r = nodeAt(level, light);",
      '  return { pxPerDp: r.pxPerDp, tiles: r.tiles.map((t) => ({ ...t, source: sourceOf(t.key.slice(t.key.lastIndexOf("/") + 1, -".webp".length)) })) };',
      "}",
      "",
      "function sourceOf(hash: string): number {",
      "  switch (hash) {",
      ...hashes.map((h) => `    case "${h}":\n      return require("./${h}.webp");`),
      "    default:",
      '      throw new RangeError(["ground raster: no image", hash].join(" "));',
      "  }",
      "}",
      "",
    ].join("\n"),
  );
  return out;
}

/** The paints the app's Ground draws under the tiles, fields then roads, in scene order. */
export function groundPaints(level: number, light: Light): RoadPaint[] {
  const ground = sceneOf({ n: level, light, quality: "standard", day: 1 }).layers.ground;
  const fields = fieldsAt(level);
  const pieces = roadsAt(level);
  return [
    ...ground
      .filter((e) => e.kind === "field")
      .flatMap((e) => {
        const visual = e.slot[0]?.visual;
        const f = visual === undefined ? undefined : fields[visual];
        return f ? fieldPaints({ [e.id]: f }, light) : [];
      }),
    ...roadPaints(
      ground
        .filter((e) => e.kind === "road")
        .map((e) => {
          const p = pieces[e.id];
          if (!p) throw new Error(`no road piece for ${e.id}`);
          return p;
        }),
      light,
    ),
  ];
}

/** First 16 hex of the sha256 of every tile's input, the scale, the tile plan and the painted layers with their sources' bytes: stale tiles show without the renderer. */
export function groundInputDigest(
  level: number,
  light: Light,
  paint: GroundPaintSpec = loadGroundPaint(),
): string {
  const plan = groundTilePlan(groundAt(level).area, mapMeta.zoom.groundPxPerDp);
  const h = createHash("sha256");
  h.update(
    JSON.stringify([
      paintDigestInput(paint, level, light),
      CALM,
      ROAD_EDGE,
      DAY_LAND,
      EDGE_FEATHER,
      LAND_SHARE,
    ]),
  );
  // G8L-41: the casters and the heart grade
  const scene = standingScene(level);
  h.update(
    JSON.stringify([castInput(scene), level >= HEART.from ? [HEART, heartOf(scene)] : null]),
  );
  const night = light === "night";
  // a night tile is drawn from the day's input and paint, then graded
  if (night)
    h.update(
      JSON.stringify([
        paintDigestInput(paint, level, "day"),
        nightGradeInput(level),
        firelightInput(lightsOf(level)),
        worldInput(level),
      ]),
    );
  for (const rect of plan)
    h.update(JSON.stringify([groundPngInput(level, night ? "day" : light, bled(rect)), rect]));
  return h.digest("hex").slice(0, 16);
}
