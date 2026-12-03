/** @jest-environment node */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { rawColors } from "@/constants/rawColors";
import { mapMeta } from "@/content/village/generated/config";
import { fieldsAt } from "@/content/village/generated/fields";
import { groundAt } from "@/content/village/generated/ground";
import { groundRasterAt } from "@/content/village/generated/ground-raster/index.node";
import { roadsAt } from "@/content/village/generated/roads";
import { roadPaints } from "@/src/engine/scene/art";
import { bled } from "@/src/engine/scene/ground";
import { ROOT } from "@/tools/engine/format";
import { webpSize } from "@/tools/engine/generate";
import {
  bakeGroundRaster,
  fieldPaints,
  floorColour,
  GROUND_RASTER_DIR,
  generateGroundRasterModules,
  groundInputDigest,
  groundPaints,
  groundPngInput,
  groundRaster,
  groundTilePlan,
  PAINTED_QUALITY,
  renderMissing,
  TILE_MAX,
} from "@/tools/engine/generate-ground-raster";
import {
  GROUND_PAINT_DIR,
  GROUND_PAINT_PATH,
  type GroundPaintSpec,
  layersFor,
  loadGroundPaint,
  type PaintLayer,
  paintGround,
  ROAD_EDGE,
  streamMaskOf,
} from "@/tools/engine/ground-paint";
import { drawScene, type PngInput, type Raster } from "@/tools/engine/png/draw";
import { renderInstalled } from "@/tools/engine/png/index";
import { sceneOf } from "@/tools/engine/scene-cmd";

// Bakes and decodes PNGs, which CI runs once the render libraries are installed.
jest.setTimeout(60_000);

type Rect = { x: number; y: number; w: number; h: number };
const LEVELS = Array.from({ length: 12 }, (_, i) => i + 1);
const LIGHTS = ["day", "night"] as const;
const pxPerDp = (mapMeta as unknown as { zoom: { groundPxPerDp: number } }).zoom.groundPxPerDp;
const dir = path.join(ROOT, GROUND_RASTER_DIR);
const hashOf = (b: Buffer) => createHash("sha256").update(b).digest("hex").slice(0, 16);
const withRender = renderInstalled() ? test : test.skip;
const AREA: Rect = { x: -638, y: -230, w: 1156, h: 748 };

// decode a committed webp to RGBA through the codec's decode mode, as png() does
function decodeWebp(file: string): Uint8Array {
  const out = path.join(ROOT, ".cache", "ground-raster-test");
  fs.mkdirSync(out, { recursive: true });
  execFileSync(
    process.execPath,
    [path.join(ROOT, "tools/render/codec.mjs"), "decode", out, file, "t"],
    { maxBuffer: 1 << 30 },
  );
  return fs.readFileSync(path.join(out, "t.rgba")).subarray(8);
}

describe("groundTilePlan", () => {
  // G7-05 (Answer 3): a baked tile is its plan rect plus a 1 dp margin (GROUND_BLEED each side), so the plan
  // side is floor(TILE_MAX / pxPerDp) - 1 and a baked tile stays at most TILE_MAX px.
  test("tiles the ground area at 3 px per dp into 12 whole-pixel tiles of at most 340 dp, row-major", () => {
    const tiles = groundTilePlan(AREA, 3);
    expect(tiles).toHaveLength(12);
    expect(tiles[0]).toEqual({ x: -638, y: -230, w: 340, h: 340 });
    expect(tiles[11]).toEqual({ x: 382, y: 450, w: 136, h: 68 });
  });

  test("at 4 px per dp the plan side is 255 dp", () => {
    const tiles = groundTilePlan(AREA, 4);
    expect(tiles).toHaveLength(15);
    expect(tiles.slice(0, 5).map((t) => t.w)).toEqual([255, 255, 255, 255, 136]);
    expect([0, 5, 10].map((i) => tiles[i]?.h)).toEqual([255, 255, 238]);
    expect(tiles[0]).toEqual({ x: -638, y: -230, w: 255, h: 255 });
    expect(tiles[1]).toEqual({ x: -383, y: -230, w: 255, h: 255 });
  });

  test("the tiles cover the area with no gap and no overlap, each baked (plan + 1 dp) at most 1024 px", () => {
    const tiles = groundTilePlan(AREA, 3);
    const covered = tiles.reduce((n, t) => n + t.w * t.h, 0);
    expect(covered).toBe(AREA.w * AREA.h);
    for (const [i, a] of tiles.entries())
      for (const b of tiles.slice(i + 1))
        expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(
          true,
        );
    for (const t of tiles) {
      expect([t.x, t.y, t.w, t.h].every(Number.isInteger)).toBe(true);
      expect((t.w + 1) * 3).toBeLessThanOrEqual(TILE_MAX);
      expect((t.h + 1) * 3).toBeLessThanOrEqual(TILE_MAX);
      expect(t.x >= AREA.x && t.x + t.w <= AREA.x + AREA.w).toBe(true);
      expect(t.y >= AREA.y && t.y + t.h <= AREA.y + AREA.h).toBe(true);
    }
  });

  test("a non-integer area, a non-integer scale and a zero scale throw", () => {
    expect(() => groundTilePlan({ ...AREA, w: 10.5 }, 3)).toThrow(/whole dp/);
    expect(() => groundTilePlan(AREA, 2.5)).toThrow(/positive integer/);
    expect(() => groundTilePlan(AREA, 0)).toThrow(/positive integer/);
  });
});

describe("committed ground raster", () => {
  test("every level and light: scale, tiles, sizes (the bled rect at the scale) and files follow the plan", () => {
    expect(pxPerDp).toBe(4);
    for (const level of LEVELS)
      for (const light of LIGHTS) {
        const r = groundRasterAt(level, light);
        const plan = groundTilePlan(groundAt(level).area, pxPerDp);
        expect({ level, light, pxPerDp: r.pxPerDp }).toEqual({ level, light, pxPerDp });
        expect(r.tiles.map((t) => t.rect)).toEqual(plan);
        for (const t of r.tiles) {
          expect(t.size).toEqual([(t.rect.w + 1) * pxPerDp, (t.rect.h + 1) * pxPerDp]);
          expect(Math.max(...t.size)).toBeLessThanOrEqual(TILE_MAX);
          expect(path.dirname(t.key)).toBe(GROUND_RASTER_DIR);
          const bytes = fs.readFileSync(path.join(ROOT, t.key));
          expect(path.basename(t.key)).toBe(`${hashOf(bytes)}.webp`);
          const s = webpSize(t.key, bytes);
          expect([s.w, s.h]).toEqual([...t.size]);
        }
      }
  });

  // neighbours' bled rects share a strip of 1 dp; each tile blurs its own alpha (the island feather, the calm), so a
  // blur clamped at the tile's border makes the two disagree on it: a rectangle edge in the countryside
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one sweep over every pair of neighbouring tiles, kept in one place
  test("every level and light: the strip two neighbouring tiles share agrees in alpha and colour", () => {
    const out = path.join(ROOT, ".cache", "ground-raster-seams");
    fs.mkdirSync(out, { recursive: true });
    const worst = { alpha: 0, colourOff: 0, samples: 0 };
    for (const level of LEVELS)
      for (const light of LIGHTS) {
        const { tiles } = groundRasterAt(level, light);
        const keys = [...new Set(tiles.map((t) => t.key))];
        execFileSync(
          process.execPath,
          [
            path.join(ROOT, "tools/render/codec.mjs"),
            "decode",
            out,
            ...keys.flatMap((k, i) => [k, `t${i}`]),
          ],
          { maxBuffer: 1 << 30 },
        );
        const px = new Map(
          keys.map((k, i) => [k, fs.readFileSync(path.join(out, `t${i}.rgba`)).subarray(8)]),
        );
        for (const [i, a] of tiles.entries())
          for (const b of tiles.slice(i + 1)) {
            const [ra, rb] = [bled(a.rect), bled(b.rect)];
            const [x0, x1] = [Math.max(ra.x, rb.x), Math.min(ra.x + ra.w, rb.x + rb.w)];
            const [y0, y1] = [Math.max(ra.y, rb.y), Math.min(ra.y + ra.h, rb.y + rb.h)];
            const [da, db] = [px.get(a.key), px.get(b.key)];
            if (x1 <= x0 || y1 <= y0 || !da || !db) continue;
            for (let y = 0; y < (y1 - y0) * pxPerDp; y++)
              for (let x = 0; x < (x1 - x0) * pxPerDp; x++) {
                const ia =
                  (((y0 - ra.y) * pxPerDp + y) * a.size[0] + (x0 - ra.x) * pxPerDp + x) * 4;
                const ib =
                  (((y0 - rb.y) * pxPerDp + y) * b.size[0] + (x0 - rb.x) * pxPerDp + x) * 4;
                worst.samples++;
                worst.alpha = Math.max(
                  worst.alpha,
                  Math.abs((da[ia + 3] ?? 0) - (db[ib + 3] ?? 0)),
                );
                const opaque = (da[ia + 3] ?? 0) > 250 && (db[ib + 3] ?? 0) > 250;
                if (
                  opaque &&
                  [0, 1, 2].some((c) => Math.abs((da[ia + c] ?? 0) - (db[ib + c] ?? 0)) > 12)
                )
                  worst.colourOff++;
              }
          }
      }
    process.stdout.write(`seams: ${JSON.stringify(worst)}\n`);
    expect(worst.alpha).toBeLessThanOrEqual(8);
    // sparse single pixels (a stream or road edge sampled either side of a tile border), never a line
    expect(worst.colourOff / worst.samples).toBeLessThan(0.005);
  });

  test("the directory holds one webp per distinct key, none orphan", () => {
    const keys = new Set<string>();
    for (const level of LEVELS)
      for (const light of LIGHTS)
        for (const t of groundRasterAt(level, light).tiles) keys.add(path.basename(t.key));
    const files = fs.readdirSync(dir).filter((f) => f.endsWith(".webp"));
    expect(files.sort()).toEqual([...keys].sort());
  });
});

describe("baked pixels", () => {
  // a level with painted layers is lossy (PAINTED_QUALITY): alpha stays exact, colour within a small mean error
  const pair = (level: number, light: "day" | "night", which: "first" | "last") => {
    const tiles = groundRasterAt(level, light).tiles;
    const t = which === "first" ? tiles[0] : tiles[tiles.length - 1];
    if (!t) throw new Error("no tile");
    return {
      want: groundRaster(level, light, bled(t.rect)).data,
      got: decodeWebp(path.join(ROOT, t.key)),
    };
  };
  /** Alpha exact, mean colour error under 4 levels over the opaque-ish pixels. */
  const close = (level: number, light: "day" | "night", which: "first" | "last") => {
    // a night tile is the day's paint graded (G8L-06), so it is painted, and lossy, whenever the day is
    expect(layersFor(loadGroundPaint(), level, "day").length).toBeGreaterThan(0);
    const { want, got } = pair(level, light, which);
    let alphaOff = 0;
    let err = 0;
    let n = 0;
    for (let i = 0; i < want.length; i += 4) {
      if (got[i + 3] !== want[i + 3]) alphaOff++;
      const w = (want[i + 3] ?? 0) > 0 ? 1 : 0;
      for (let k = 0; k < 3; k++) err += w * Math.abs((got[i + k] ?? 0) - (want[i + k] ?? 0));
      n += 3 * w;
    }
    expect({ alphaOff, meanUnder4: err / Math.max(1, n) < 4 }).toEqual({
      alphaOff: 0,
      meanUnder4: true,
    });
  };
  withRender(
    "level 12 night first tile, graded from the painted day, decodes close to what the bake draws",
    () => close(12, "night", "first"),
  );
  withRender(
    "level 12 night last tile, graded from the painted day, decodes close to what the bake draws",
    () => close(12, "night", "last"),
  );
  withRender(
    "level 1 day first tile, painted and lossy, decodes close to what the bake draws",
    () => close(1, "day", "first"),
  );
  withRender(
    "level 12 day last tile, painted and lossy, decodes close to what the bake draws",
    () => close(12, "day", "last"),
  );
  test("painted day levels are lossy at a fixed quality", () => {
    expect(PAINTED_QUALITY).toBe(85);
  });

  withRender("two bakes of level 1 day give the same hashes and bytes, the committed ones", () => {
    const a = bakeGroundRaster(1, "day");
    const b = bakeGroundRaster(1, "day");
    expect(a.map((t) => [t.hash, t.bytes.toString("base64")])).toEqual(
      b.map((t) => [t.hash, t.bytes.toString("base64")]),
    );
    expect(a.map((t) => `${GROUND_RASTER_DIR}/${t.hash}.webp`)).toEqual(
      groundRasterAt(1, "day").tiles.map((t) => t.key),
    );
  });
});

describe("renderMissing", () => {
  test("a dir without node_modules names npm run render:setup", () => {
    const empty = fs.mkdtempSync(path.join(os.tmpdir(), "ground-raster-"));
    expect(renderMissing(empty)).toContain("npm run render:setup");
  });
  withRender("is null when the renderer is installed", () => {
    expect(renderMissing()).toBeNull();
  });
});

describe("generateGroundRasterModules", () => {
  const A = "a".repeat(16);
  const B = "b".repeat(16);
  const rect = { x: 0, y: 0, w: 10, h: 10 };
  const tile = (hash: string) => ({ rect, size: [30, 30] as [number, number], hash });
  const baked = { "01-day": [tile(A), tile(B)], "01-night": [tile(A)] };

  test("no top-level require, and one require per distinct hash in the app accessor", () => {
    const out = generateGroundRasterModules(baked);
    const all = Object.values(out).join("\n");
    expect(all).not.toMatch(/^[^\s/].*\brequire\(/m);
    for (const h of [A, B]) expect(all.split(`require("./${h}.webp")`)).toHaveLength(2);
    expect(Object.keys(out)).toEqual(
      expect.arrayContaining([
        `${GROUND_RASTER_DIR}/index.ts`,
        `${GROUND_RASTER_DIR}/index.node.ts`,
        `${GROUND_RASTER_DIR}/level-01-day.ts`,
      ]),
    );
  });
});

describe("fieldPaints", () => {
  test("a tint 2 field at night: ochre fill, pale furrows then hedge furrows", () => {
    const paints = fieldPaints(
      { f: { fill: "M0 0", furrows: "M1 1", paleFurrows: "M2 2", tint: 2 } },
      "night",
    );
    expect(paints).toHaveLength(3);
    expect(paints[0]?.fill).toBe("isoChampOcreNuit");
    expect(paints[0]?.fillOpacity).toBe(1);
    expect(paints[1]?.stroke).toMatchObject({ width: 1, opacity: 0.5 });
    expect(paints[2]?.stroke).toMatchObject({ width: 1.1, opacity: 0.85 });
  });
});

// The colours the vector ground test pinned on the mounted paths (G7-05 moved the ground into the bake): pinned on the
// bake's input, which needs no renderer, so CI keeps them.
describe("the bake's input paints with this light's rawColors", () => {
  test.each([
    [
      "day",
      ["isoChampA", "isoChampB", "isoChampOcre"],
      "isoEauVive",
      "isoEauNuit",
      "",
      "isoEcumeVive",
    ],
    [
      "night",
      ["isoChampANuit", "isoChampBNuit", "isoChampOcreNuit"],
      "isoEauNuit",
      "isoEauVive",
      "Nuit",
      "isoEauNuitCoeur",
    ],
  ] as const)(
    "level 12 %s: field, furrow and stream colours",
    (light, champs, water, other, sfx, core) => {
      const input = groundPngInput(12, light, groundAt(12).area);
      const roads = input.roads ?? [];
      const by = (d: string, pick: (p: (typeof roads)[number]) => unknown) =>
        new Set(roads.filter((p) => p.d === d).map(pick));
      const fields = Object.values(fieldsAt(12));
      expect(fields.length).toBeGreaterThan(0);
      for (const f of fields) {
        expect(by(f.fill, (p) => p.fill)).toEqual(new Set([champs[f.tint]]));
        expect(by(f.paleFurrows, (p) => p.stroke?.colour)).toEqual(new Set([`isoPreSec${sfx}`]));
        expect(by(f.furrows, (p) => p.stroke?.colour)).toEqual(new Set([`isoHaie${sfx}`]));
      }
      const { stream } = groundAt(12);
      const fillsOf = (d: string) =>
        new Set((input.stream ?? []).filter((p) => p.d === d).map((p) => p.fill));
      expect(fillsOf(stream.band)).toEqual(new Set([water]));
      expect(fillsOf(stream.band).has(other)).toBe(false);
      expect(fillsOf(stream.core)).toEqual(new Set([core]));
      expect(stream.banks.length).toBeGreaterThan(0);
      for (const bank of stream.banks)
        expect(fillsOf(bank)).toEqual(new Set([`isoTerreSombre${sfx}`]));
    },
  );
});

describe("floorColour", () => {
  // R-33: a renamed token used to bake every tile with an empty floor and nothing failed
  test("a biome whose forestGround names a missing token throws, naming the token and the level", () => {
    const fixture = {
      ambiances: { biomes: { default: { world: { colours: { forestGround: "noSuchGround" } } } } },
    };
    expect(() => floorColour(fixture, 13)).toThrow(
      'ground raster: level 13 floor token "noSuchGround" is not in rawColors',
    );
  });

  test("a prototype key is not a token", () => {
    const fixture = {
      ambiances: { biomes: { default: { world: { colours: { forestGround: "constructor" } } } } },
    };
    expect(() => floorColour(fixture, 2)).toThrow(
      'ground raster: level 2 floor token "constructor" is not in rawColors',
    );
  });

  test("a token that resolves gives its rawColors value", () => {
    const fixture = {
      ambiances: { biomes: { default: { world: { colours: { forestGround: "isoHaie" } } } } },
    };
    expect(floorColour(fixture, 1)).toBe(rawColors.isoHaie);
  });
});

describe("groundInputDigest", () => {
  test("is 16 hex and changes with the level and the light", () => {
    const a = groundInputDigest(1, "day");
    expect(a).toMatch(/^[0-9a-f]{16}$/);
    expect(groundInputDigest(1, "day")).toBe(a);
    expect(groundInputDigest(12, "day")).not.toBe(a);
    expect(groundInputDigest(1, "night")).not.toBe(a);
  });
});

describe("the bake draws what the app draws", () => {
  const noKey = (ps: readonly object[]) => ps.map(({ key: _k, ...rest }: { key?: string }) => rest);
  test("roads are the fields in scene order then the scene's roads, per level and light", () => {
    for (const level of LEVELS)
      for (const light of LIGHTS) {
        const scene = sceneOf({ n: level, light, quality: "standard", day: 1 });
        const fields = fieldsAt(level);
        const pieces = roadsAt(level);
        const ground = scene.layers.ground;
        const expected = [
          ...ground
            .filter((e) => e.kind === "field")
            .flatMap((e) => {
              const f = fields[e.slot[0]?.visual ?? ""];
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
        const input = groundPngInput(level, light, groundAt(level).area);
        expect({ level, light, roads: noKey(input.roads ?? []) }).toEqual({
          level,
          light,
          roads: noKey(expected),
        });
        expect(input.roads).toEqual(groundPaints(level, light));
        expect(input.ground).toEqual(groundAt(level).tiles);
        expect(input.stream).toEqual(groundAt(level).stream.paints[light]);
      }
  });
});

// G8L-02: the painted layers of content/village/map/ground-paint.json
describe("ground paint", () => {
  const MAGENTA = [255, 0, 255] as const;
  const solid = (c: readonly number[], a = 255): Raster => ({
    w: 2,
    h: 2,
    data: Uint8Array.from({ length: 16 }, (_, i) => (i % 4 === 3 ? a : (c[i % 4] ?? 0))),
  });
  const layer = (
    kind: PaintLayer["kind"],
    box: Rect,
    extra: Partial<PaintLayer> = {},
  ): PaintLayer => ({
    kind,
    source: "x.webp",
    box,
    from: 1,
    until: 12,
    raster: solid(MAGENTA),
    ...extra,
  });
  // a rect across the level 1 camp's island edge
  const RECT: Rect = { x: -120, y: -60, w: 60, h: 60 };
  const isMagenta = (r: Raster, p: number) =>
    r.data[p * 4] === 255 && r.data[p * 4 + 1] === 0 && r.data[p * 4 + 2] === 255;
  /** The lawn as the app's drawer paints it alone: each tile's first paint, nothing else. */
  const lawnOf = (input: PngInput) => {
    const only = input.ground.map((t) => ({ ...t, world: [], paints: t.paints.slice(0, 1) }));
    return drawScene({ ...input, ground: only, roads: [], stream: [] }, () => null);
  };

  /** The stream as the app's drawer paints it alone, in the tiles it runs through. */
  const streamOf = (input: PngInput) => {
    const bare = input.ground.map((t) => ({ ...t, world: [], paints: [] }));
    return drawScene({ ...input, ground: bare, roads: [] }, () => null);
  };

  test("an interior is cut by that level's own lawn, minus the stream: painted there, the code fill kept elsewhere", () => {
    for (const level of [1, 12]) {
      const input = groundPngInput(level, "day", RECT);
      const before = drawScene(input, () => null);
      const out = drawScene(input, () => null);
      paintGround(out, input, [layer("interior", RECT)]);
      const lawn = lawnOf(input);
      const water = streamOf(input);
      const all = Array.from({ length: out.w * out.h }, (_, p) => p);
      const cut = (p: number) => lawn.data[p * 4 + 3] && !water.data[p * 4 + 3];
      const inLawn = all.filter(cut);
      const wrong = all.filter((p) =>
        cut(p)
          ? !isMagenta(out, p)
          : out.data.subarray(p * 4, p * 4 + 4).some((v, i) => v !== before.data[p * 4 + i]),
      );
      expect({ level, wrong }).toEqual({ level, wrong: [] });
      expect(inLawn.length).toBeGreaterThan(0);
    }
  });

  test("the level 1 cut is smaller than level 12's on the same rect, and leaves part of it unpainted", () => {
    const count = (level: number) => {
      const input = groundPngInput(level, "day", RECT);
      const out = drawScene(input, () => null);
      paintGround(out, input, [layer("interior", RECT)]);
      let n = 0;
      for (let p = 0; p < out.w * out.h; p++) if (isMagenta(out, p)) n++;
      return n;
    };
    expect(count(1)).toBeLessThan(count(12));
    expect(count(1)).toBeGreaterThan(0);
  });

  test("an interior paints nothing outside its box", () => {
    const input = groundPngInput(12, "day", RECT);
    const out = drawScene(input, () => null);
    const half = { ...RECT, w: RECT.w / 2 };
    paintGround(out, input, [layer("interior", half)]);
    const k = input.scale ?? 1;
    for (let py = 0; py < out.h; py++)
      for (let px = Math.ceil(half.w * k - 0.5); px < out.w; px++)
        expect(isMagenta(out, py * out.w + px)).toBe(false);
  });

  test("a road material lands only inside the road bands, never on the stream", () => {
    const rect = { x: -100, y: 0, w: 120, h: 120 };
    const tile = groundPngInput(12, "day", rect);
    const looks = ["road_earth", "road_stones", "road_paving"];
    const out = drawScene(tile, () => null);
    paintGround(out, tile, [layer("road", rect, { looks })]);
    const bare = tile.ground.map((t) => ({ ...t, world: [], paints: [] }));
    const bands = drawScene(
      {
        ...tile,
        ground: bare,
        stream: [],
        roads: (tile.roads ?? []).filter((p) => looks.includes(p.key)),
      },
      () => null,
    );
    const painted = Array.from({ length: out.w * out.h }, (_, p) => p).filter((p) =>
      isMagenta(out, p),
    );
    expect(painted.length).toBeGreaterThan(0);
    // G8L-43: the band's edge is blurred ROAD_EDGE.blurDp and cut with a wobble, so a road paint may reach that far past
    // the hard band (and no farther), where the grass shows between
    const reach = Math.ceil(ROAD_EDGE.blurDp * (tile.scale ?? 1));
    const nearBand = (p: number) => {
      const [px, py] = [p % out.w, Math.floor(p / out.w)];
      for (let dy = -reach; dy <= reach; dy++)
        for (let dx = -reach; dx <= reach; dx++) {
          const [qx, qy] = [px + dx, py + dy];
          if (
            qx >= 0 &&
            qy >= 0 &&
            qx < out.w &&
            qy < out.h &&
            bands.data[(qy * out.w + qx) * 4 + 3] === 255
          )
            return true;
        }
      return false;
    };
    expect(painted.filter((p) => !nearBand(p))).toEqual([]);
    // and never on the stream
    const stream = streamMaskOf(out, tile);
    expect(painted.filter((p) => stream[p])).toEqual([]);
  });

  test("a rim or a dressing is drawn as painted, with its alpha, uncut", () => {
    const input = groundPngInput(1, "day", RECT);
    const before = drawScene(input, () => null);
    for (const kind of ["rim", "dressing"] as const) {
      const out = drawScene(input, () => null);
      paintGround(out, input, [layer(kind, RECT, { raster: solid(MAGENTA, 128) })]);
      for (let p = 0; p < out.w * out.h; p += 97) {
        const was = before.data[p * 4] ?? 0;
        const a = (before.data[p * 4 + 3] ?? 0) / 255;
        const oa = 128 / 255 + a * (1 - 128 / 255);
        const want = (255 * (128 / 255) + was * a * (1 - 128 / 255)) / oa;
        expect(Math.abs((out.data[p * 4] ?? 0) - want)).toBeLessThanOrEqual(1);
      }
    }
  });

  test("a layer is drawn only from its from level until its until level", () => {
    const box = { x: 0, y: 0, w: 1, h: 1 };
    const spec: GroundPaintSpec = {
      dir: "",
      day: [
        { kind: "dressing", source: "d.webp", box, from: 3, until: 5 },
        { kind: "interior", source: "i.webp", box, from: 1, until: 12 },
      ],
      night: [],
    };
    const kinds = (level: number) => layersFor(spec, level, "day").map((e) => e.kind);
    expect(kinds(2)).toEqual(["interior"]);
    expect(kinds(3)).toEqual(["interior", "dressing"]);
    expect(kinds(5)).toEqual(["interior", "dressing"]);
    expect(kinds(6)).toEqual(["interior"]);
    expect(layersFor(spec, 4, "night")).toEqual([]);
  });

  test("the committed JSON loads, its sources exist, and night has no layer yet (G8L-06)", () => {
    const spec = loadGroundPaint();
    expect(spec.day.length).toBeGreaterThan(0);
    expect(spec.night).toEqual([]);
    for (const level of LEVELS)
      expect(layersFor(spec, level, "day").some((e) => e.kind === "interior")).toBe(true);
  });

  describe("schema and sources", () => {
    const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "ground-paint-"));
    const write = (dir: string, json: unknown) => {
      const file = path.join(dir, "ground-paint.json");
      fs.writeFileSync(file, JSON.stringify(json));
      return file;
    };
    const entry = {
      kind: "rim",
      source: "a.webp",
      box: { x: 0, y: 0, w: 1, h: 1 },
      from: 2,
      until: 3,
    };

    test("from after until, looks off a road and a road without looks are refused", () => {
      const dir = tmp();
      fs.writeFileSync(path.join(dir, "a.webp"), "x");
      for (const bad of [
        { ...entry, from: 4 },
        { ...entry, looks: ["road_earth"] },
        { ...entry, kind: "road" },
      ])
        expect(() => loadGroundPaint(write(dir, { day: [bad], night: [] }), dir)).toThrow(
          /^ground-paint\.day\.0/,
        );
    });

    test("a missing source throws, naming it", () => {
      const dir = tmp();
      expect(() => loadGroundPaint(write(dir, { day: [entry], night: [] }), dir)).toThrow(
        `ground paint: no source ${GROUND_PAINT_DIR}/a.webp`,
      );
    });

    test("a changed source changes the digest of the levels that draw it, and only theirs", () => {
      const dir = tmp();
      for (const f of fs.readdirSync(path.join(ROOT, GROUND_PAINT_DIR)))
        fs.copyFileSync(path.join(ROOT, GROUND_PAINT_DIR, f), path.join(dir, f));
      const spec = () => loadGroundPaint(path.join(ROOT, GROUND_PAINT_PATH), dir);
      const before = LEVELS.map((l) => groundInputDigest(l, "day", spec()));
      expect(before).toEqual(LEVELS.map((l) => groundInputDigest(l, "day")));
      // G8L-92: each level's land is its own file (land-lNN.webp, from = until = the level), the rim-lNN files are gone
      const rim = path.join(dir, "land-l06.webp");
      const bytes = fs.readFileSync(rim);
      bytes[bytes.length - 1] = (bytes[bytes.length - 1] ?? 0) ^ 1;
      fs.writeFileSync(rim, bytes);
      const after = LEVELS.map((l) => groundInputDigest(l, "day", spec()));
      expect(LEVELS.filter((l) => after[l - 1] !== before[l - 1])).toEqual([6]);
      // G8L-06: a night tile is graded from the day paint, so level 6's night moves with it, and only level 6's
      expect(groundInputDigest(6, "night", spec())).not.toBe(groundInputDigest(6, "night"));
      expect(groundInputDigest(5, "night", spec())).toBe(groundInputDigest(5, "night"));
    });
  });
});
