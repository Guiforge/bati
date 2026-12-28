/** @jest-environment node */
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { rawColors } from "@/constants/rawColors";
import { mapMeta } from "@/content/village/generated/config";
import { roadsAt } from "@/content/village/generated/roads";
import type { RoadPaint } from "@/src/engine/scene/art";
import type { GroundTile } from "@/src/engine/scene/ground";
import { LAYERS } from "@/src/engine/scene/kinds";
import type { Entity, Scene } from "@/src/engine/scene/types";
import { drawScene, type PngInput, type Raster } from "@/tools/engine/png/draw";
import { png, renderInstalled } from "@/tools/engine/png/index";
import { roadPiecesOf } from "@/tools/engine/png/resolve";
import { sceneOf } from "@/tools/engine/scene-cmd";

// Bakes and decodes PNGs, which CI runs once the render libraries are installed.
jest.setTimeout(60_000);

type Rgba = [number, number, number, number];
const CLEAR: Rgba = [0, 0, 0, 0];
const colours = rawColors as Record<string, string>;
const hex = (name: string): Rgba => {
  const h = colours[name] ?? "";
  return [
    Number.parseInt(h.slice(1, 3), 16),
    Number.parseInt(h.slice(3, 5), 16),
    Number.parseInt(h.slice(5, 7), 16),
    255,
  ];
};
const rect = (x0: number, y0: number, x1: number, y1: number) =>
  `M${x0},${y0}L${x1},${y0}L${x1},${y1}L${x0},${y1}Z`;

const emptyScene = {
  layers: Object.fromEntries(LAYERS.map((l) => [l, []])),
  occupancy: { origin: [0, 0], size: [0, 0], data: new Uint8Array(0) },
  bounds: { x: 0, y: 0, w: 30, h: 30 },
} as unknown as Scene;
// one tile covering (5,5)-(15,15), its island the whole canvas
const tile: GroundTile = {
  id: "t",
  rect: { x: 5, y: 5, w: 10, h: 10 },
  island: rect(0, 0, 30, 30),
  streamed: false,
  world: [],
  paints: [],
};
const draw = (roads: RoadPaint[]) =>
  drawScene({ light: "day", ground: [tile], scene: emptyScene, roads }, () => null);
const px = (r: { w: number; data: Uint8Array }, x: number, y: number): Rgba => {
  const i = (y * r.w + x) * 4;
  return [r.data[i] ?? -1, r.data[i + 1] ?? -1, r.data[i + 2] ?? -1, r.data[i + 3] ?? -1];
};
const near = (got: Rgba, want: Rgba, tol = 2) =>
  got.map((v, i) => Math.abs(v - (want[i] ?? 0)) <= tol);
const ok = [true, true, true, true];

describe("drawScene, roads", () => {
  test("a road paint gives its exact token colour inside the road", () => {
    const r = draw([{ key: "k", d: rect(0, 0, 30, 30), fill: "isoChemin", fillOpacity: 1 }]);
    expect(px(r, 10, 10)).toEqual(hex("isoChemin"));
  });

  test("a road paint is clipped to the tile rect, nothing outside", () => {
    const r = draw([{ key: "k", d: rect(0, 0, 30, 30), fill: "isoChemin", fillOpacity: 1 }]);
    expect([px(r, 2, 2), px(r, 4, 10), px(r, 15, 10), px(r, 10, 4), px(r, 10, 20)]).toEqual([
      CLEAR,
      CLEAR,
      CLEAR,
      CLEAR,
      CLEAR,
    ]);
    expect(px(r, 5, 5)).toEqual(hex("isoChemin"));
    expect(px(r, 14, 14)).toEqual(hex("isoChemin"));
  });

  test("a clipped paint is drawn only inside its clip", () => {
    const r = draw([
      {
        key: "k",
        d: rect(0, 0, 30, 30),
        fill: "isoPaveSombre",
        fillOpacity: 1,
        clip: rect(5, 5, 10, 15),
      },
    ]);
    expect(px(r, 7, 10)).toEqual(hex("isoPaveSombre"));
    expect(px(r, 12, 10)).toEqual(CLEAR);
  });

  test("fillOpacity scales the alpha of the fill", () => {
    const r = draw([{ key: "k", d: rect(0, 0, 30, 30), fill: "isoPaveClair", fillOpacity: 0.26 }]);
    const got = px(r, 10, 10);
    expect(near([got[0], got[1], got[2], 255], hex("isoPaveClair"))).toEqual(ok);
    expect(Math.abs(got[3] - Math.round(0.26 * 255)) <= 2).toBe(true);
  });

  test("a stroke-only paint draws the joint line at its opacity", () => {
    const r = draw([
      {
        key: "k",
        d: "M0,10L30,10",
        fill: "none",
        fillOpacity: 1,
        stroke: { colour: "isoInk", width: 2, opacity: 0.3 },
      },
    ]);
    const got = px(r, 10, 10);
    expect(near([got[0], got[1], got[2], 255], hex("isoInk"))).toEqual(ok);
    expect(Math.abs(got[3] - Math.round(0.3 * 255)) <= 2).toBe(true);
    expect(px(r, 10, 13)).toEqual(CLEAR);
  });

  test("later road paints draw over earlier ones", () => {
    const r = draw([
      { key: "k", d: rect(0, 0, 30, 30), fill: "isoChemin", fillOpacity: 1 },
      { key: "k", d: rect(8, 8, 12, 12), fill: "isoRuePave", fillOpacity: 1 },
    ]);
    expect([px(r, 10, 10), px(r, 6, 6)]).toEqual([hex("isoRuePave"), hex("isoChemin")]);
  });
});

describe("roadPiecesOf", () => {
  const roads = (s: Scene) => s.layers.ground.filter((e) => e.kind === "road");

  test.each(Array.from({ length: mapMeta.levels }, (_, i) => i + 1))(
    "level %i: returns each road entity's piece, d equal to roadsAt(n)[id].d, in layer order",
    (n) => {
      const scene = sceneOf({ n, light: "day", quality: "standard", day: 1 });
      const es = roads(scene);
      const all = roadsAt(n);
      expect(roadPiecesOf(scene, n).map((p) => p.d)).toEqual(es.map((e) => all[e.id]?.d));
    },
  );

  test("level 6 has road entities to resolve", () => {
    expect(
      roads(sceneOf({ n: 6, light: "day", quality: "standard", day: 1 })).length,
    ).toBeGreaterThan(0);
  });

  test("each piece carries its entity's pose and look", () => {
    const scene = sceneOf({ n: 6, light: "day", quality: "standard", day: 1 });
    const es = roads(scene);
    const got = roadPiecesOf(scene, 6);
    expect(got.map((p) => p.pose)).toEqual(es.map((e) => e.pose));
    expect(got.map((p) => p.look)).toEqual(es.map((e) => e.slot[0]?.visual));
  });

  test("throws when a road entity has no piece", () => {
    const scene = sceneOf({ n: 6, light: "day", quality: "standard", day: 1 });
    const first = roads(scene)[0];
    const ghost = { ...first, id: "road:ghost@0,0/east" } as unknown as Entity;
    const bad = {
      ...scene,
      layers: { ...scene.layers, ground: [...scene.layers.ground, ghost] },
    } as Scene;
    expect(() => roadPiecesOf(bad, 6)).toThrow("road:ghost@0,0/east");
  });
});

// png() resolves the scene's road entities itself: a level-6 cut around the square, drawn without a day look (its ambiance is dropped)
const FIX = path.join(__dirname, "fixtures/engine/png");
const NAME = "level-6-night-roads.json";
// the fixture's ground is a copy, which levelOfGround cannot name: its level is in its name; no plan, as it was captured
const load = (): PngInput => ({
  ...JSON.parse(fs.readFileSync(path.join(FIX, NAME), "utf8")),
  level: 6,
  plan: null,
});
const HASHES: Record<string, string> = JSON.parse(
  fs.readFileSync(path.join(FIX, "hashes.json"), "utf8"),
);
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "engine-png-roads-"));
const withRender = renderInstalled() ? test : test.skip;
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");

describe("png draws the scene's road entities", () => {
  withRender("the road fixture's PNG sha256 is frozen, identical with a warm cache", () => {
    const input = load();
    expect(input.scene.layers.ground.filter((e) => e.kind === "road").length).toBeGreaterThan(20);
    const cacheDir = tmp();
    const first = png(input, { cacheDir });
    expect(sha(png(input, { cacheDir }))).toBe(sha(first));
    // G8L-26: hashes.json 3250cf57... -> 5f4dd7c9..., three road entities left the cut
    // 2026-12-04: 4f316e2f... -> 1ecf7d33..., the bake 9ce5055db (skirt canvases on the 8 dp grid, edges move by under 0.2 dp)
    // 2026-12-20: 1ecf7d33... -> 9a0c0bdd..., the teasers relit for the night; the other lit copies move a little too (p99 8 to 11/255, max 24), as trophy-light.ts measures the family over every painting
    // 2026-12-20: 9a0c0bdd... -> 24443cfb..., the gags relit for the night and the quarry's and forge's teasers calmed
    // 2026-12-20: 24443cfb... -> e3f7ac3b..., the well's night teasers and gags take the fire's amber
    // PR4: e3f7ac3b... -> 64bee2aa..., the night family's median moved with the repainted mill, armory and archery nights
    // PR4 round 4: 64bee2aa... -> 6117e6a7..., the night family's median moved with the archery range's repainted legendary stage
    // 2026-12-27: 6117e6a7... -> 03a03f6b..., PLATE.back 16 -> 0 keeps the low roofs the plate fade ate by night (V14)
    // 2026-12-27: 03a03f6b... -> 9d46d888..., the flat shadow layer is gone (V01) and the lit copies relit in the final bake (great fire, forge, hall, archery, fountain, tent, well)
    expect(sha(first)).toBe(HASHES[NAME]);
    // the roads are in it: drawn without them it is another image
    expect(sha(png({ ...input, roads: [] }, { cacheDir }))).not.toBe(sha(first));
  });

  // a stones road, 5 px clear of any other paint; the buildings are dropped so none can cover it
  const AT = { x: -97, y: 204 };
  withRender.each([
    ["night", "isoRueEmpierreeNuit"],
    ["day", "isoRueEmpierree"],
  ] as const)("%s: a pixel well inside a stones road is its look's %s token", (light, token) => {
    const input = load();
    const inside = input.scene.layers.ground.filter(
      (e) =>
        e.kind === "road" &&
        e.slot[0]?.visual === "road_stones" &&
        e.pose.x <= AT.x - 5 &&
        AT.x + 5 <= e.pose.x + e.pose.w &&
        e.pose.y <= AT.y - 5 &&
        AT.y + 5 <= e.pose.y + e.pose.h,
    );
    expect(inside.length).toBeGreaterThan(0);
    const bare = {
      ...input,
      light,
      ambiance: null, // the day look would tint the pixel
      scene: { ...input.scene, layers: { ...input.scene.layers, objects: [] } },
    } as PngInput;
    let got: Rgba | null = null;
    const after = (r: Raster) => {
      const i = ((AT.y - input.scene.bounds.y) * r.w + (AT.x - input.scene.bounds.x)) * 4;
      got = [r.data[i] ?? -1, r.data[i + 1] ?? -1, r.data[i + 2] ?? -1, r.data[i + 3] ?? -1];
    };
    png(bare, { cacheDir: tmp(), after });
    expect(got).toEqual(hex(token));
  });
});
