/** @jest-environment node */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { rawColors } from "@/constants/rawColors";
import * as content from "@/content/village/generated/index.node";
import { composeScene } from "@/src/engine/scene/compose";
import { LAYERS } from "@/src/engine/scene/kinds";
import { COIN_ARTS } from "@/src/engine/scene/overlay";
import { maxLevel } from "@/src/engine/scene/square";
import type { Content, Entity, Scene, SceneInput } from "@/src/engine/scene/types";
import { drawScene, type PngInput, type Raster } from "@/tools/engine/png/draw";
import { png, renderInstalled } from "@/tools/engine/png/index";
import { bodyKey, bodySheet, partRefs } from "@/tools/engine/png/resolve";
import { run } from "@/tools/engine/run";
import { allProduction } from "./fixtures/engine/production";

type Rgba = [number, number, number, number];
const CLEAR: Rgba = [0, 0, 0, 0];
const FIX = path.join(__dirname, "fixtures/engine/png");
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "engine-png-"));

const solid = (w: number, h: number, c: Rgba): Raster => ({
  w,
  h,
  data: Uint8Array.from({ length: w * h * 4 }, (_, i) => c[i % 4] ?? 0),
});
const ent = (
  id: string,
  layer: (typeof LAYERS)[number],
  x: number,
  y: number,
  w: number,
  h: number,
) => ({ id, layer, pose: { x, y, w, h } }) as unknown as Entity;
const sceneOf = (by: Partial<Record<(typeof LAYERS)[number], Entity[]>>, size = 20): Scene =>
  ({
    layers: Object.fromEntries(LAYERS.map((l) => [l, by[l] ?? []])),
    occupancy: { origin: [0, 0], size: [0, 0], data: new Uint8Array(0) },
    bounds: { x: 0, y: 0, w: size, h: size },
  }) as unknown as Scene;
// each entity draws the raster registered under its id
const drawEnts = (
  by: Partial<Record<(typeof LAYERS)[number], Entity[]>>,
  rasters: Record<string, Raster | null>,
) => drawScene({ light: "day", ground: [], scene: sceneOf(by) }, (e) => rasters[e.id] ?? null);
const px = (r: Raster, x: number, y: number): Rgba => {
  const i = (y * r.w + x) * 4;
  return [r.data[i] ?? -1, r.data[i + 1] ?? -1, r.data[i + 2] ?? -1, r.data[i + 3] ?? -1];
};
const close = (got: Rgba, want: Rgba, tol = 1) =>
  got.map((v, i) => Math.abs(v - (want[i] ?? 0)) <= tol);
const hex = (h: string): Rgba => [
  Number.parseInt(h.slice(1, 3), 16),
  Number.parseInt(h.slice(3, 5), 16),
  Number.parseInt(h.slice(5, 7), 16),
  255,
];
// CI does not run `npm run render:setup`: these run wherever the renderer is installed (the harness, a dev machine) and show as skipped elsewhere.
const withRender = renderInstalled() ? test : test.skip;
const RED: Rgba = [255, 0, 0, 255];
const BLUE: Rgba = [0, 0, 255, 255];

describe("drawScene, entity images", () => {
  test("an opaque image lands exactly on an integer pose box", () => {
    const r = drawEnts({ objects: [ent("a", "objects", 3, 4, 4, 4)] }, { a: solid(4, 4, RED) });
    expect([r.w, r.h]).toEqual([20, 20]);
    expect([px(r, 3, 4), px(r, 6, 7)]).toEqual([RED, RED]);
    expect([px(r, 2, 4), px(r, 7, 4), px(r, 3, 3), px(r, 3, 8)]).toEqual([
      CLEAR,
      CLEAR,
      CLEAR,
      CLEAR,
    ]);
  });

  test("a fractional pose touches the pixels whose centre is inside, x0 <= cx < x1", () => {
    const r = drawEnts({ objects: [ent("a", "objects", 1.5, 1.5, 2, 2)] }, { a: solid(4, 4, RED) });
    expect([px(r, 1, 1), px(r, 2, 2)]).toEqual([RED, RED]);
    expect([px(r, 0, 1), px(r, 3, 1), px(r, 1, 0), px(r, 1, 3)]).toEqual([
      CLEAR,
      CLEAR,
      CLEAR,
      CLEAR,
    ]);
  });

  test("a later entity of the same layer wins the overlap", () => {
    const r = drawEnts(
      { objects: [ent("a", "objects", 0, 0, 6, 6), ent("b", "objects", 3, 3, 6, 6)] },
      { a: solid(2, 2, RED), b: solid(2, 2, BLUE) },
    );
    expect([px(r, 1, 1), px(r, 4, 4), px(r, 8, 8)]).toEqual([RED, BLUE, BLUE]);
  });

  test("an entity of objects beats one of ground whatever the array position", () => {
    const r = drawEnts(
      { ground: [ent("g", "ground", 0, 0, 6, 6)], objects: [ent("o", "objects", 2, 2, 6, 6)] },
      { g: solid(2, 2, RED), o: solid(2, 2, BLUE) },
    );
    expect([px(r, 1, 1), px(r, 4, 4)]).toEqual([RED, BLUE]);
    const swapped = drawEnts(
      { objects: [ent("o", "objects", 2, 2, 6, 6)], ground: [ent("g", "ground", 0, 0, 6, 6)] },
      { g: solid(2, 2, RED), o: solid(2, 2, BLUE) },
    );
    expect(px(swapped, 4, 4)).toEqual(BLUE);
  });

  test("an entity with no image draws nothing", () => {
    const r = drawEnts({ objects: [ent("a", "objects", 0, 0, 6, 6)] }, { a: null });
    expect(r.data.every((v) => v === 0)).toBe(true);
  });

  test("the canvas is ceil(bounds) px with pixel 0,0 at bounds.x, bounds.y", () => {
    const scene = sceneOf({ objects: [ent("a", "objects", -3, -2, 2, 2)] });
    const s = { ...scene, bounds: { x: -4, y: -3, w: 10.2, h: 5.5 } };
    const r = drawScene({ light: "day", ground: [], scene: s }, () => solid(1, 1, RED));
    expect([r.w, r.h, px(r, 1, 1), px(r, 0, 0)]).toEqual([11, 6, RED, CLEAR]);
  });

  test("50 % alpha blends source-over on an opaque colour, within 1", () => {
    const r = drawEnts(
      { ground: [ent("g", "ground", 0, 0, 4, 4)], objects: [ent("o", "objects", 0, 0, 4, 4)] },
      { g: solid(1, 1, BLUE), o: solid(1, 1, [255, 0, 0, 128]) },
    );
    expect(close(px(r, 1, 1), [128, 0, 127, 255])).toEqual([true, true, true, true]);
  });

  test("downscaling a 2x2 checkerboard into one pixel gives the average, within 1", () => {
    const k: Rgba = [0, 0, 0, 255];
    const w: Rgba = [255, 255, 255, 255];
    const board: Raster = { w: 2, h: 2, data: Uint8Array.from([...k, ...w, ...w, ...k]) };
    const r = drawEnts({ objects: [ent("a", "objects", 0, 0, 1, 1)] }, { a: board });
    expect(close(px(r, 0, 0), [128, 128, 128, 255])).toEqual([true, true, true, true]);
  });
});

describe("drawScene, ground paints", () => {
  const paint = (d: string, extra: Record<string, unknown> = {}) => ({
    d,
    fill: "isoPre",
    opacity: 1,
    clip: false,
    stroke: null,
    ...extra,
  });
  const draw = (paints: unknown[], island = "M0,0L30,0L30,30L0,30Z") =>
    drawScene(
      {
        light: "day",
        ground: [
          { id: "t", rect: { x: 0, y: 0, w: 30, h: 30 }, island, world: [], paints },
        ] as unknown as PngInput["ground"],
        scene: sceneOf({}, 30),
      },
      () => null,
    );
  const SQUARE = "M0,0L10,0L10,10L0,10Z";

  test("a paint fills its polygon with the raw colour and leaves the rest clear", () => {
    const r = draw([paint(SQUARE)]);
    expect([px(r, 5, 5), px(r, 15, 5)]).toEqual([hex(rawColors.isoPre), CLEAR]);
  });

  test("a world paint draws before the tile's paints", () => {
    const r = drawScene(
      {
        light: "day",
        ground: [
          {
            id: "t",
            rect: { x: 0, y: 0, w: 30, h: 30 },
            island: SQUARE,
            world: [paint(SQUARE, { fill: "primary" })],
            paints: [paint(SQUARE)],
          },
        ] as unknown as PngInput["ground"],
        scene: sceneOf({}, 30),
      },
      () => null,
    );
    expect(px(r, 5, 5)).toEqual(hex(rawColors.isoPre));
  });

  test("an rgba() rawColors fill gives its rgb at its alpha, within 1; an unknown fill name throws", () => {
    const r = draw([paint(SQUARE, { fill: "isoSocleShadow" })]);
    expect(close(px(r, 5, 5), [8, 12, 22, Math.round(0.22 * 255)])).toEqual([
      true,
      true,
      true,
      true,
    ]);
    expect(() => draw([paint(SQUARE, { fill: "noSuchColour" })])).toThrow();
  });

  const tile = (
    id: string,
    rect: [number, number, number, number],
    p: { world?: unknown[]; paints?: unknown[] },
  ) => ({
    id,
    rect: { x: rect[0], y: rect[1], w: rect[2], h: rect[3] },
    island: "M0,0L30,0L30,30L0,30Z",
    world: p.world ?? [],
    paints: p.paints ?? [],
  });
  const drawTiles = (tiles: unknown[]) =>
    drawScene(
      { light: "day", ground: tiles as unknown as PngInput["ground"], scene: sceneOf({}, 30) },
      () => null,
    );
  const WIDE = "M0,0L20,0L20,10L0,10Z";

  test("a tile's paints are clipped to its own rect", () => {
    const r = drawTiles([tile("a", [0, 0, 10, 10], { paints: [paint(WIDE)] })]);
    expect([px(r, 5, 5), px(r, 15, 5)]).toEqual([hex(rawColors.isoPre), CLEAR]);
  });

  test("two tiles sharing a translucent paint give single alpha in each, not double", () => {
    const shared = [paint(WIDE, { opacity: 0.5 })];
    const r = drawTiles([
      tile("a", [0, 0, 10, 10], { paints: shared }),
      tile("b", [10, 0, 10, 10], { paints: shared }),
    ]);
    expect([px(r, 5, 5)[3], px(r, 15, 5)[3]].map((a) => Math.abs((a ?? 0) - 128) <= 1)).toEqual([
      true,
      true,
    ]);
  });

  test("every tile's world paints draw before any tile's paints", () => {
    const r = drawTiles([
      tile("a", [0, 0, 30, 30], { paints: [paint(SQUARE)] }),
      tile("b", [0, 0, 30, 30], { world: [paint(SQUARE, { fill: "primary" })] }),
    ]);
    expect(px(r, 5, 5)).toEqual(hex(rawColors.isoPre));
  });

  test("opacity 0.5 halves the alpha, within 1", () => {
    const [cr, cg, cb] = hex(rawColors.isoPre);
    expect(
      close(px(draw([paint(SQUARE, { opacity: 0.5 })]), 5, 5), [cr ?? 0, cg ?? 0, cb ?? 0, 128]),
    ).toEqual([true, true, true, true]);
  });

  test("clip limits a paint to the island", () => {
    const r = draw([paint("M0,0L20,0L20,10L0,10Z", { clip: true })], "M0,0L5,0L5,10L0,10Z");
    expect([px(r, 2, 5), px(r, 8, 5)]).toEqual([hex(rawColors.isoPre), CLEAR]);
  });

  test("a Q curve and a T continuation are filled inside the bulge", () => {
    const r = draw([paint("M0,10Q5,0 10,10T20,10Z")]);
    expect([px(r, 5, 7), px(r, 15, 12)]).toEqual([hex(rawColors.isoPre), hex(rawColors.isoPre)]);
    expect([px(r, 5, 2), px(r, 15, 7)]).toEqual([CLEAR, CLEAR]);
  });

  test("a stroke colours the outline in its own colour, not the fill", () => {
    const r = draw([
      paint("M10,10L20,10L20,20L10,20Z", { opacity: 0, stroke: { colour: "primary", width: 2 } }),
    ]);
    expect([px(r, 10, 15), px(r, 15, 15)]).toEqual([hex(rawColors.primary), CLEAR]);
  });
});

describe("bodyKey", () => {
  const body = (kind: string, configId: string, visual: string) =>
    ({ kind, configId, slot: [{ part: "body", visual }] }) as unknown as Entity;
  const b = Object.entries(content.buildings)[0];
  assert(b);
  const [bid, bdef] = b;
  const bvisual = Object.keys(bdef.images)[0];
  assert(bvisual);
  const decorVisual = Object.keys(content.decorConfig())[0];
  assert(decorVisual);
  const forestVisual = Object.keys(content.forestConfig())[0];
  assert(forestVisual);

  test.each(["day", "night"] as const)(
    "building, decor, forest and bridge resolve their %s key",
    (light) => {
      const images = bdef.images as unknown as Record<string, Record<string, { key: string }>>;
      const decor = content.decorConfig() as unknown as Record<
        string,
        Record<string, { key: string }>
      >;
      const forest = content.forestConfig() as unknown as Record<
        string,
        Record<string, { key: string }>
      >;
      const bridge = content.waterConfig().pieces.bridge as unknown as Record<
        string,
        { key: string }
      >;
      expect([
        bodyKey(body("building", bid, bvisual), light, content),
        bodyKey(body("decor", "x", decorVisual), light, content),
        bodyKey(body("forest", "x", forestVisual), light, content),
        bodyKey(body("bridge", "x", "x"), light, content),
      ]).toEqual([
        images[bvisual]?.[light]?.key,
        decor[decorVisual]?.[light]?.key,
        forest[forestVisual]?.[light]?.key,
        bridge[light]?.key,
      ]);
    },
  );

  test.each(["day", "night"] as const)(
    "a wall piece and a camp prop resolve their %s key",
    (light) => {
      const [pname, piece] = Object.entries(content.rampartConfig().pieces.solid)[0] ?? [];
      assert(pname && piece);
      const [cname, camp] = Object.entries(content.campConfig())[0] ?? [];
      assert(cname && camp);
      expect([
        bodyKey(body("wall", "x", `solid_${pname}`), light, content),
        bodyKey(body("decor", "x", cname), light, content),
      ]).toEqual([
        piece[light].key,
        (camp as unknown as Record<string, { key: string }>)[light]?.key,
      ]);
    },
  );

  test("every body of a live level-6 scene has an image, bar the kinds drawn as vectors or in G4-20", () => {
    const standing = Object.fromEntries(
      Object.keys(content.buildings).map((id) => [id, 6]),
    ) as SceneInput["drawn"];
    const scene = composeScene(
      {
        village: {
          schemaVersion: 1,
          villageLevel: 6,
          buildings: standing,
          crest: null,
          vocation: null,
          seed: 1,
          earned: [],
          residents: [],
        },
        drawn: standing,
        growth: null,
        light: "night",
        band: "night",
        season: null,
        event: null,
        biome: "default",
        layers: { paintedGround: true, paintedForest: true, paintedDecor: true },
        mode: "map",
        quality: "standard",
        day: 1,
        partyGathering: false,
      },
      content,
    );
    // vectors or G4-20: fields, hedges, ground ribbons, ambiance, district pieces, the empty statue
    const exempt = new Set(["field", "hedge", "ground", "ambiance", "district", "statue"]);
    const missing = Object.values(scene.layers)
      .flat()
      .filter((e) => e.slot.some((s) => s.part === "body") && !exempt.has(e.kind))
      .filter((e) => !e.id.startsWith("decor:district.")) // district pieces are G4-20
      .filter((e) => bodyKey(e, "night", content) === null)
      .map((e) => `${e.kind}:${e.id}`);
    expect(missing).toEqual([]);
    expect(
      Object.values(scene.layers)
        .flat()
        .some((e) => e.kind === "wall" && bodyKey(e, "night", content) !== null),
    ).toBe(true);
  });

  test("every body of a live level-6 scene with decor and forest art in production has an image, and decor and forest are seen", () => {
    const data = allProduction(content as Content);
    const standing = Object.fromEntries(
      Object.keys(content.buildings).map((id) => [id, 6]),
    ) as SceneInput["drawn"];
    const scene = composeScene(
      {
        village: {
          schemaVersion: 1,
          villageLevel: 6,
          buildings: standing,
          crest: null,
          vocation: null,
          seed: 1,
          earned: [],
          residents: [],
        },
        drawn: standing,
        growth: null,
        light: "night",
        band: "night",
        season: null,
        event: null,
        biome: "default",
        layers: { paintedGround: true, paintedForest: true, paintedDecor: true },
        mode: "map",
        quality: "standard",
        day: 1,
        partyGathering: false,
      },
      data,
    );
    // vectors or G4-20: fields, hedges, ground ribbons, ambiance, district pieces, the empty statue
    const exempt = new Set(["field", "hedge", "ground", "ambiance", "district", "statue"]);
    const missing = Object.values(scene.layers)
      .flat()
      .filter((e) => e.slot.some((s) => s.part === "body") && !exempt.has(e.kind))
      .filter((e) => !e.id.startsWith("decor:district.")) // district pieces are G4-20
      .filter((e) => bodyKey(e, "night", data) === null)
      .map((e) => `${e.kind}:${e.id}`);
    expect(missing).toEqual([]);
    const seen = new Set(
      Object.values(scene.layers)
        .flat()
        .map((e) => e.kind),
    );
    // the stamped forest is off at every level (FOREST_FROM 13, README 2): decor is seen, forest is not
    expect([seen.has("decor"), seen.has("forest")]).toEqual([true, false]);
    expect(
      Object.values(scene.layers)
        .flat()
        .some((e) => e.kind === "wall" && bodyKey(e, "night", data) !== null),
    ).toBe(true);
  });

  test("a statue, a field, an entity with no body part and an unknown visual give null", () => {
    const nobody = { kind: "building", configId: bid, slot: [] } as unknown as Entity;
    expect([
      bodyKey(body("statue", "x", "x"), "day", content),
      bodyKey(body("field", "x", "x"), "day", content),
      bodyKey(nobody, "day", content),
      bodyKey(body("building", bid, "no-such-visual"), "day", content),
      bodyKey(body("decor", "x", "no-such-visual"), "night", content),
    ]).toEqual([null, null, null, null, null]);
  });
});

const NAMES = ["level-1-day-cut.json", "level-6-night-cut.json"];
const load = (name: string): PngInput => JSON.parse(fs.readFileSync(path.join(FIX, name), "utf8"));
const HASHES: Record<string, string> = JSON.parse(
  fs.readFileSync(path.join(FIX, "hashes.json"), "utf8"),
);
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");
const SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
// every image png() decodes: the bodies, then the slot parts and effect sheets (G4-20)
const distinctKeys = (input: PngInput) =>
  new Set(
    Object.values(input.scene.layers)
      .flat()
      .flatMap((e) => [
        bodySheet(e, input.light, content)?.key ?? bodyKey(e, input.light, content),
        ...partRefs(e, input.light, content).map((p) => p.key),
      ])
      .filter((k) => k !== null),
  );
// what G4-17 drew: the bodies alone, every other slot part dropped
const bodiesOnly = (input: PngInput): PngInput => ({
  ...input,
  scene: {
    ...input.scene,
    layers: Object.fromEntries(
      Object.entries(input.scene.layers).map(([layer, es]) => [
        layer,
        es.map((e) => ({ ...e, slot: e.slot.filter((s) => s.part === "body") })),
      ]),
    ) as unknown as Scene["layers"],
  },
});

describe("png of the frozen fixtures", () => {
  withRender.each(NAMES)(
    "%s: with every non-body slot part dropped, a PNG of bounds size, its G4-17 sha256 as frozen, identical with a warm cache",
    (name) => {
      const input = bodiesOnly(load(name));
      const cacheDir = tmp();
      const first = png(input, { cacheDir });
      const second = png(input, { cacheDir });
      expect([...first.subarray(0, 8)]).toEqual(SIG);
      expect([first.readUInt32BE(16), first.readUInt32BE(20)]).toEqual([
        Math.ceil(input.scene.bounds.w),
        Math.ceil(input.scene.bounds.h),
      ]);
      expect(sha(second)).toBe(sha(first));
      expect(sha(first)).toBe(HASHES[name]);
    },
  );

  // counts the part images too (G4-20)
  withRender("the cache holds one file per distinct decoded image, parts included", () => {
    const input = load("level-6-night-cut.json");
    const cacheDir = tmp();
    png(input, { cacheDir });
    const keys = distinctKeys(input);
    expect(keys.size).toBeGreaterThan(3);
    // G8L-19c: png decodes every effect sheet of the light up front (the painted smoke, flames and rig parts), drawn or not
    const fx = content.effectSheetsConfig() as Record<
      string,
      Partial<Record<"day" | "night", { key: string } | null>>
    >;
    const sheets = Object.values(fx).flatMap((s) => s[input.light]?.key ?? []);
    expect(sheets.length).toBeGreaterThan(20);
    // the coins' two discs and the laurel are decoded too (the marks Overlay.tsx requires)
    const marks = [...COIN_ARTS, "laurel"].map((n) => `assets/images/village/marks/${n}.webp`);
    expect(fs.readdirSync(cacheDir).length).toBe(new Set([...keys, ...sheets, ...marks]).size);
  });
});

describe("renderInstalled", () => {
  test("is false for an empty dir, and for a dir with pngjs but not @jsquash/webp", () => {
    const half = tmp();
    fs.mkdirSync(path.join(half, "node_modules/pngjs"), { recursive: true });
    const other = tmp();
    fs.mkdirSync(path.join(other, "node_modules/@jsquash/webp"), { recursive: true });
    expect([renderInstalled(tmp()), renderInstalled(half), renderInstalled(other)]).toEqual([
      false,
      false,
      false,
    ]);
  });

  withRender("is true for tools/render", () => {
    expect(renderInstalled()).toBe(true);
  });
});

describe("engine png command", () => {
  const runWith = run;
  const bad = (path: string, expected: string, found: string | null) =>
    `${JSON.stringify({ ok: false, errors: [{ path, expected, found }] })}\n`;
  const args = (out: string, over: Record<string, string | null> = {}) => {
    const base: Record<string, string | null> = {
      "--level": "6",
      "--light": "night",
      "--t": "2500",
      "--out": out,
      ...over,
    };
    return [
      "png",
      ...Object.entries(base).flatMap(([k, v]) => (v === null ? [] : [k, v])),
      "--json",
    ];
  };

  withRender(
    "composes level 6 at night and writes the PNG",
    () => {
      const out = path.join(tmp(), "map.png");
      const r = runWith(args(out));
      assert(r.code === 0, r.stdout + r.stderr);
      const file = fs.readFileSync(out);
      expect(r.stdout).toBe(
        `${JSON.stringify({ ok: true, out, w: file.readUInt32BE(16), h: file.readUInt32BE(20) })}\n`,
      );
      expect([...file.subarray(0, 8)]).toEqual(SIG);
    },
    120_000,
  );

  test("bad input exits 2 with the envelope of the argument", () => {
    const out = path.join(tmp(), "x.png");
    expect([
      runWith(args(out, { "--out": null })),
      runWith(args(out, { "--level": "13" })),
      runWith(args(out, { "--level": "0" })),
      runWith(args(out, { "--level": "6.5" })),
      runWith(args(out, { "--light": "dusk" })),
      runWith(args(out, { "--band": "noon" })),
      runWith(args(out, { "--light": "night", "--band": "dusk" })),
      runWith(args(out, { "--t": "-1" })),
      runWith(args(out, { "--t": "soon" })),
      runWith(args(out, { "--t": "Infinity" })),
    ]).toEqual([
      { code: 2, stdout: bad("out", "a file path", null), stderr: "" },
      {
        code: 2,
        stdout: bad("level", `an integer from 1 to ${maxLevel(content)}`, "13"),
        stderr: "",
      },
      {
        code: 2,
        stdout: bad("level", `an integer from 1 to ${maxLevel(content)}`, "0"),
        stderr: "",
      },
      {
        code: 2,
        stdout: bad("level", `an integer from 1 to ${maxLevel(content)}`, "6.5"),
        stderr: "",
      },
      { code: 2, stdout: bad("light", "day | night", "dusk"), stderr: "" },
      { code: 2, stdout: bad("band", "dawn | day | dusk, with --light day", "noon"), stderr: "" },
      { code: 2, stdout: bad("band", "dawn | day | dusk, with --light day", "dusk"), stderr: "" },
      { code: 2, stdout: bad("t", "a finite non-negative number", "-1"), stderr: "" },
      { code: 2, stdout: bad("t", "a finite non-negative number", "soon"), stderr: "" },
      { code: 2, stdout: bad("t", "a finite non-negative number", "Infinity"), stderr: "" },
    ]);
  });

  // the accepted flags grew (G4-18): the expected string below is the new one
  // G7-23: --day and --wave join the list
  test("flags: an unknown flag, a flag whose value is a flag, --json in any position", () => {
    const out = path.join(tmp(), "x.png");
    const FLAGS =
      "--json | --level | --light | --out | --t | --building | --stage | --scale | --crop | --overlay | --day | --wave | --view | --ui | --state | --open-zoom | --zoom | --focus | --ready | --title | --selected | --crest | --stage-map | --band";
    expect([
      runWith([...args(out), "--bogus", "ids"]),
      runWith(["png", "--out", "--level", "6", "--light", "night", "--json"]),
      runWith(["--json", "png", "--level", "6", "--light", "dusk", "--out", out]),
    ]).toEqual([
      { code: 2, stdout: bad("flag", FLAGS, "--bogus"), stderr: "" },
      { code: 2, stdout: bad("out", "a file path", "--level"), stderr: "" },
      { code: 2, stdout: bad("light", "day | night", "dusk"), stderr: "" },
    ]);
  });

  test("--level goes up to maxLevel(content) and no further", () => {
    const max = maxLevel(content);
    const out = path.join(tmp(), "x.png");
    // a bad light after a good level proves the level was accepted, without rendering
    expect([
      runWith(args(out, { "--level": String(max), "--light": "dusk" })),
      runWith(args(out, { "--level": String(max + 1) })),
    ]).toEqual([
      { code: 2, stdout: bad("light", "day | night", "dusk"), stderr: "" },
      { code: 2, stdout: bad("level", `an integer from 1 to ${max}`, String(max + 1)), stderr: "" },
    ]);
  });

  test("an extra argument, a single-dash flag, and an out file named png", () => {
    const out = path.join(tmp(), "x.png");
    expect([
      runWith(["png", "forge", ...args(out)]),
      runWith([...args(out), "-o"]),
      runWith(["png", "--out", "png", "--level", "1", "--light", "dusk", "--json"]),
    ]).toEqual([
      { code: 2, stdout: bad("argument", "no argument after png", "forge"), stderr: "" },
      {
        code: 2,
        stdout: bad(
          "flag",
          "--json | --level | --light | --out | --t | --building | --stage | --scale | --crop | --overlay | --day | --wave | --view | --ui | --state | --open-zoom | --zoom | --focus | --ready | --title | --selected | --crest | --stage-map | --band",
          "-o",
        ),
        stderr: "",
      },
      { code: 2, stdout: bad("light", "day | night", "dusk"), stderr: "" },
    ]);
  });

  withRender(
    "an --out that is a folder exits 2 after rendering, without a stack trace",
    () => {
      const out = tmp();
      expect(runWith(args(out, { "--level": "1", "--light": "day" }))).toEqual({
        code: 2,
        stdout: bad("out", "a writable file path", out),
        stderr: "",
      });
    },
    120_000,
  );

  test("an --out in a folder that does not exist exits 2", () => {
    const out = path.join(tmp(), "nope", "x.png");
    expect(runWith(args(out, { "--level": "1", "--light": "day" }))).toEqual({
      code: 2,
      stdout: bad("out", "a writable file path", out),
      stderr: "",
    });
  }, 120_000);

  test("without tools/render installed it exits 3, skipped, and writes nothing", () => {
    const out = path.join(tmp(), "map.png");
    expect(runWith(args(out), { renderDir: tmp() })).toEqual({
      code: 3,
      stdout: `${JSON.stringify({ ok: false, skipped: "tools/render is not installed, run npm run render:setup" })}\n`,
      stderr: "",
    });
    expect(fs.existsSync(out)).toBe(false);
  });
});

describe("drawScene, the world floor", () => {
  test("`floor` fills its area under the tiles, as World.tsx does; outside it stays clear", () => {
    const r = drawScene(
      {
        light: "day",
        ground: [],
        floor: { area: { x: 0, y: 0, w: 10, h: 20 }, colour: "#336699" },
        scene: sceneOf({}),
      },
      () => null,
    );
    expect([px(r, 5, 5), px(r, 15, 5)]).toEqual([[0x33, 0x66, 0x99, 255], CLEAR]);
  });
});
