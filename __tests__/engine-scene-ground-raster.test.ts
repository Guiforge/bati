/** @jest-environment node */

// G7-05: the ground layer names the baked tiles (src/engine/scene/ground.ts GROUND_RASTER), art.ts sizes them,
// and bled gives the box both renderers draw one by.
import assert from "node:assert/strict";
import * as content from "@/content/village/generated/index.node";
import { artEntryOf, artOf } from "@/src/engine/scene/art";
import { bled, GROUND_BLEED, GROUND_RASTER } from "@/src/engine/scene/ground";
import { KINDS } from "@/src/engine/scene/kinds";
import type { Entity, Scene } from "@/src/engine/scene/types";
import { sceneOf } from "@/tools/engine/scene-cmd";

type Light = "day" | "night";
const LEVELS = [1, 12];
const LIGHTS: readonly Light[] = ["day", "night"];
const sceneAt = (n: number, light: Light) => sceneOf({ n, light, quality: "standard", day: 1 });
const rasterAt = (n: number, light: Light) => content.groundRasterAt(n, light);
const tileEntities = (scene: Scene) =>
  scene.layers.ground.filter((e) => e.configId === GROUND_RASTER);

describe("composeScene, the ground layer's baked tiles", () => {
  test("GROUND_RASTER is the configId ground.raster", () => {
    expect(GROUND_RASTER).toBe("ground.raster");
  });

  test.each(LEVELS.flatMap((n) => LIGHTS.map((light) => [n, light] as const)))(
    "level %i %s: the ground layer starts with one entity per baked tile, in tile order",
    (n, light) => {
      const { tiles } = rasterAt(n, light);
      expect(tiles.length).toBe(15);
      expect(tileEntities(sceneAt(n, light)).length).toBe(tiles.length);
      expect(sceneAt(n, light).layers.ground.slice(0, tiles.length)).toEqual(
        tiles.map(
          (t, i): Entity => ({
            id: `ground:ground.raster@${i},0`,
            kind: "ground",
            layer: "ground",
            configId: GROUND_RASTER,
            pose: t.rect,
            slot: [{ part: "body", visual: t.key }],
            footprint: { corner: [0, 0], size: [0, 0] },
            rankRule: KINDS.ground.rankRule,
            blocks: KINDS.ground.blocks,
            traits: {},
          }),
        ),
      );
    },
  );

  test("the night scene names the night keys, the day scene the day keys", () => {
    const visuals = (light: Light) =>
      tileEntities(sceneAt(12, light)).map((e) => e.slot[0]?.visual);
    expect(visuals("night")).toEqual(rasterAt(12, "night").tiles.map((t) => t.key));
    expect(visuals("day")).toEqual(rasterAt(12, "day").tiles.map((t) => t.key));
    expect(visuals("night")).not.toEqual(visuals("day"));
  });

  test("the ids are the same at levels 1 and 12, by day and by night: only the source swaps", () => {
    const ids = (n: number, light: Light) => tileEntities(sceneAt(n, light)).map((e) => e.id);
    const want = Array.from({ length: 15 }, (_, i) => `ground:ground.raster@${i},0`);
    expect([ids(1, "day"), ids(12, "day"), ids(1, "night"), ids(12, "night")]).toEqual([
      want,
      want,
      want,
      want,
    ]);
  });

  test("a tile entity is the same entity composed twice, and every scene id stays unique", () => {
    const scene = sceneAt(12, "night");
    expect(tileEntities(scene).length).toBe(15);
    expect(tileEntities(scene)).toEqual(tileEntities(sceneAt(12, "night")));
    const ids = Object.values(scene.layers)
      .flat()
      .map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test("no ground entity but the tiles carries a path string the renderers draw as ground", () => {
    for (const e of tileEntities(sceneAt(12, "day"))) expect(JSON.stringify(e)).not.toMatch(/"d":/);
  });
});

describe("artOf, a tile entity", () => {
  test.each(LEVELS.flatMap((n) => LIGHTS.map((light) => [n, light] as const)))(
    "level %i %s: resolves to its key at the bled rect times groundPxPerDp",
    (n, light) => {
      const scale = content.mapMeta.zoom.groundPxPerDp;
      expect(scale).toBe(4);
      const tiles = tileEntities(sceneAt(n, light));
      expect(tiles.length).toBe(15);
      for (const e of tiles) {
        const key = e.slot[0]?.visual ?? "";
        expect(artOf(e, key, content, light)).toEqual({
          key,
          w: bled(e.pose).w * scale,
          h: bled(e.pose).h * scale,
        });
      }
    },
  );

  test("both lights of the entry resolve a tile entity to the same key and size", () => {
    const [e] = tileEntities(sceneAt(12, "night"));
    assert(e);
    const key = e.slot[0]?.visual ?? "";
    const want = { key, w: bled(e.pose).w * 4, h: bled(e.pose).h * 4 };
    expect(artEntryOf(e, key, content)).toEqual({ day: want, night: want });
  });

  test("the baked size of the webp is what art.ts reports, so decode.ts gives each tile its real source", () => {
    const { tiles } = rasterAt(12, "day");
    const entities = tileEntities(sceneAt(12, "day"));
    expect(entities.map((e) => artOf(e, e.slot[0]?.visual ?? "", content, "day"))).toEqual(
      tiles.map((t) => ({ key: t.key, w: t.size[0], h: t.size[1] })),
    );
  });
});

// ---- the bleed (G7-05, Answer 3): a fixed margin, never a rescale

describe("bled", () => {
  test("GROUND_BLEED is half a dp, and bled grows a rect by it on every side", () => {
    expect(GROUND_BLEED).toBe(0.5);
    expect(bled({ x: 10, y: 20, w: 255, h: 100 })).toEqual({ x: 9.5, y: 19.5, w: 256, h: 101 });
    expect(bled({ x: -638, y: -230, w: 136, h: 255 })).toEqual({
      x: -638.5,
      y: -230.5,
      w: 137,
      h: 256,
    });
  });

  test("a tile's drawn scale does not depend on its shape: a 4 x 400 rect keeps a 1 dp margin", () => {
    expect(bled({ x: 0, y: 0, w: 4, h: 400 })).toEqual({ x: -0.5, y: -0.5, w: 5, h: 401 });
  });
});

describe("the shipped baked tiles", () => {
  test.each([1, 6, 12].flatMap((n) => LIGHTS.map((light) => [n, light] as const)))(
    "level %i %s: every tile's size is its bled rect times the scale, and at most 1024 px",
    (n, light) => {
      const { pxPerDp, tiles } = rasterAt(n, light);
      expect(pxPerDp).toBe(4);
      expect(tiles.map((t) => ({ rect: t.rect, size: t.size }))).toEqual(
        tiles.map((t) => ({
          rect: t.rect,
          size: [bled(t.rect).w * pxPerDp, bled(t.rect).h * pxPerDp],
        })),
      );
      for (const t of tiles) expect(Math.max(...t.size)).toBeLessThanOrEqual(1024);
    },
  );

  test("the plan's side at 4 px per dp is 255: the first tile of level 12 is 255 x 255 dp, 1024 x 1024 px", () => {
    const [t] = rasterAt(12, "day").tiles;
    assert(t);
    expect([t.rect.w, t.rect.h]).toEqual([255, 255]);
    expect(t.size).toEqual([1024, 1024]);
  });
});
