// Scene to PNG: decode the art, draw, encode. The codecs live in tools/render/codec.mjs, run as a child so this stays synchronous.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import * as content from "@/content/village/generated/index.node";
import { ambiance } from "@/src/engine/lighting/ambiance";
import { roadPaints } from "@/src/engine/scene/art";
import { COIN_ARTS, liftLook } from "@/src/engine/scene/overlay";
import { ROOT } from "../format";
import { actorsAt } from "./actors";
import { drawScene, mirror, type PngInput, type Raster } from "./draw";
import { appWave, levelOfGround } from "./lights";
import { bodyKey, bodySheet, partRefs, roadPiecesOf } from "./resolve";
import { drawTtf, textWidth } from "./ttf";

const RENDER_DIR = path.join(ROOT, "tools/render");
/** G8L-74: the rank coins' figures, overlay.ts NUMERAL_FONT's file. */
const NUMERAL_FILE = "node_modules/@expo-google-fonts/noto-sans/700Bold/NotoSans_700Bold.ttf";

/** PngInput.numeral: `text` in NUMERAL_FILE, `size` px, centred across on x, its figures' middle on y (a figure stands 0.72 em on the baseline). */
const numeral: NonNullable<PngInput["numeral"]> = (r, text, x, y, size, token) => {
  drawTtf(
    r,
    NUMERAL_FILE,
    text,
    x - textWidth(NUMERAL_FILE, text, size) / 2,
    y + 0.36 * size,
    size,
    token,
  );
};
const BIG = 1 << 30;

export function renderInstalled(renderDir = RENDER_DIR): boolean {
  return ["pngjs", "@jsquash/webp"].every((pkg) =>
    fs.existsSync(path.join(renderDir, "node_modules", pkg, "package.json")),
  );
}

const codec = (renderDir: string, args: string[], input?: Buffer) =>
  execFileSync(process.execPath, [path.join(renderDir, "codec.mjs"), ...args], {
    input,
    maxBuffer: BIG,
  });

function readRgba(file: string): Raster {
  const buf = fs.readFileSync(file);
  return { w: buf.readUInt32BE(0), h: buf.readUInt32BE(4), data: buf.subarray(8) };
}

/** The plan png draws: the one given, else the app's wave 0 of the level the ground names, else none. */
function planOf(input: PngInput) {
  if (input.plan !== undefined) return input.plan;
  const level = input.level ?? levelOfGround(input.ground);
  return level === null ? null : appWave(level, input.light);
}

type Options = { renderDir?: string; cacheDir?: string; after?: (out: Raster) => void };

/** Each repo-relative webp of `keys` decoded, through a cache keyed by the hash of its bytes; every miss decodes in one child. */
export function decodeArt(keys: ReadonlySet<string>, options: Options = {}): Map<string, Raster> {
  const renderDir = options.renderDir ?? RENDER_DIR;
  // ENGINE_CACHE is the worktree's .cache/ under the harness, else node_modules/.cache/
  const cacheDir =
    options.cacheDir ??
    path.join(process.env.ENGINE_CACHE ?? path.join(ROOT, "node_modules/.cache"), "engine-png");
  fs.mkdirSync(cacheDir, { recursive: true });
  const hashes = new Map<string, string>();
  const misses = new Map<string, string>(); // hash -> webp file
  for (const key of keys) {
    const file = path.join(ROOT, key);
    const hash = createHash("sha256").update(fs.readFileSync(file)).digest("hex");
    hashes.set(key, hash);
    if (!fs.existsSync(path.join(cacheDir, `${hash}.rgba`))) misses.set(hash, file);
  }
  if (misses.size > 0) {
    codec(renderDir, ["decode", cacheDir, ...[...misses].flatMap(([hash, file]) => [file, hash])]);
  }
  const rasters = new Map<string, Raster>();
  for (const [key, hash] of hashes) rasters.set(key, readRgba(path.join(cacheDir, `${hash}.rgba`)));
  return rasters;
}

/** The Raster drawn at each clock of `ts` (ms; `input.t` is ignored), the art decoded once for all of them. */
export function pngFrames(input: PngInput, ts: readonly number[], options: Options = {}): Raster[] {
  const sheetOf = (e: Parameters<typeof bodyKey>[0]) => bodySheet(e, input.light, content);
  const keyOf = (e: Parameters<typeof bodyKey>[0]) =>
    sheetOf(e)?.key ?? bodyKey(e, input.light, content);
  const all = Object.values(input.scene.layers).flat();
  const refsOf = (e: Parameters<typeof bodyKey>[0]) => partRefs(e, input.light, content);
  const plan = planOf(input);
  const actorsOf = (t: number) => (plan ? actorsAt(plan, input.light, t) : []);
  const fx = content.effectSheetsConfig() as Record<
    string,
    Partial<Record<"day" | "night", { key: string } | null>>
  >;
  const fxKey = (id: string) => fx[id]?.[input.light]?.key ?? null;
  // G8L-64: the ready badge and the rank plaques, the files Overlay.tsx requires
  const markKey = (name: string) => `assets/images/village/marks/${name}.webp`;
  const marks = [
    // G8L-70: the laurel; G8L-81: the coins' two painted discs (G8L-87: no muscle glyph on the map)
    ...COIN_ARTS,
    "laurel",
  ];
  // G8L-70: the selected building's lifted copy is drawn in liftLook's light, whatever the scene's
  const liftLight = liftLook(input.light).art;
  const chosen = input.selected
    ? all.find((e) => e.id === input.selected?.id && e.kind === "building")
    : undefined;
  const liftKey = (e: Parameters<typeof bodyKey>[0]) =>
    bodySheet(e, liftLight, content)?.key ?? bodyKey(e, liftLight, content);
  const keys = new Set([
    ...marks.map(markKey),
    ...(chosen ? [liftKey(chosen), ...partRefs(chosen, liftLight, content).map((r) => r.key)] : []),
    ...Object.keys(fx).map(fxKey),
    ...all.map(keyOf),
    ...all.flatMap((e) => refsOf(e).map((r) => r.key)),
    ...ts.flatMap((t) => actorsOf(t).map((d) => d.found.art.key)),
  ]);
  keys.delete(null);
  const rasters = decodeArt(keys as Set<string>, options);
  return ts.map((t) => {
    const out = drawScene(
      {
        ...input,
        t,
        plan,
        fxArt: input.fxArt ?? ((id) => rasters.get(fxKey(id) ?? "") ?? null),
        markArt: input.markArt ?? ((name) => rasters.get(markKey(name)) ?? null),
        numeral: input.numeral ?? numeral,
        liftArt: {
          image: (e) => {
            const raster = rasters.get(liftKey(e) ?? "");
            return raster ? { ...raster, sheet: bodySheet(e, liftLight, content)?.sheet } : null;
          },
          parts: (e) =>
            partRefs(e, liftLight, content).flatMap((r) => {
              const raster = rasters.get(r.key);
              return raster
                ? [
                    {
                      raster: { ...raster, sheet: r.sheet },
                      box: r.box,
                      under: r.under,
                      turns: r.turns,
                      squash: r.squash,
                      skewDeg: r.skewDeg,
                    },
                  ]
                : [];
            }),
        },
        // shortcut: PngInput has no level or biome, so the day tokens are the first level's in the default biome (the same at every level today); upgrade when a biome or level changes them
        ambiance:
          input.ambiance === undefined
            ? ambiance(
                content.mapAt(1).ambiances,
                input.light,
                "default",
                input.band ?? (input.light === "night" ? "night" : "day"),
              )
            : input.ambiance,
        roads:
          input.roads ??
          roadPaints(
            roadPiecesOf(input.scene, input.level ?? levelOfGround(input.ground)),
            input.light,
          ),
      },
      (e) => {
        const raster = rasters.get(keyOf(e) ?? "");
        if (!raster) return null;
        // a mirrored figure (traits.mirror): its pose is already flipped across the feet, the painting turns with it.
        // A copy, never `data.slice()` (a Buffer's view, draw.ts copyOf): the flip wrote into the shared painting, so a
        // film's next frame and any other figure of that painting drew it turned the other way
        const body = e.traits.mirror ? { ...raster, data: new Uint8Array(raster.data) } : raster;
        if (e.traits.mirror) mirror(body);
        return { ...body, sheet: sheetOf(e)?.sheet };
      },
      (e) =>
        refsOf(e).flatMap((r) => {
          const raster = rasters.get(r.key);
          return raster
            ? [
                {
                  raster: { ...raster, sheet: r.sheet },
                  box: r.box,
                  under: r.under,
                  turns: r.turns,
                  squash: r.squash,
                  skewDeg: r.skewDeg,
                },
              ]
            : [];
        }),
      (d) => {
        const raster = rasters.get(d.found.art.key);
        if (!raster) return null;
        const { columns, rows, frame, frames, fps } = d.found.sheet;
        // the cell drawActors names (a bird's wing beat, else the first)
        return { ...raster, sheet: { columns, rows, frame, frames, fps, rest: d.frame } };
      },
    );
    options.after?.(out);
    return out;
  });
}

/** The PNG bytes of `raster`. */
export const encodeRaster = (raster: Raster, renderDir = RENDER_DIR): Buffer =>
  codec(renderDir, ["encode", String(raster.w), String(raster.h)], Buffer.from(raster.data));

export function png(input: PngInput, options: Options = {}): Buffer {
  const [out] = pngFrames(input, [input.t ?? 0], options);
  return encodeRaster(out as Raster, options.renderDir);
}
