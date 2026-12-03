/** @jest-environment node */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import * as content from "@/content/village/generated/index.node";
import { composeScene, worldLayer } from "@/src/engine/scene/compose";
import { KIND_COSTS, partCost } from "@/src/engine/scene/costs";
import { imageHosts } from "@/src/engine/scene/decode";
import { bled, GROUND_RASTER } from "@/src/engine/scene/ground";
import { LAYERS } from "@/src/engine/scene/kinds";
import { PARKED } from "@/src/engine/scene/parked";
import type { Content, Entity, Scene } from "@/src/engine/scene/types";
import { ROOT } from "@/tools/engine/format";
import { checkTerrain } from "@/tools/engine/generate";
import { contain } from "@/tools/engine/png/draw";
import { pngFrames, renderInstalled } from "@/tools/engine/png/index";
import { villageInput } from "@/tools/engine/scene-cmd";

// Bakes and decodes PNGs, which CI runs once the render libraries are installed.
jest.setTimeout(60_000);

type Art = { key: string; w: number; h: number };
type Table = Record<string, { day: Art; night: Art; production?: boolean }>;

/** The content once the world art group is production: true. */
const worldOn = (c: Content): Content =>
  ({
    ...c,
    worldConfig: () =>
      Object.fromEntries(
        Object.entries(c.worldConfig() as unknown as Table).map(([k, v]) => [
          k,
          { ...v, production: true },
        ]),
      ),
  }) as unknown as Content;
const on = worldOn(content);
/** The content with the world art group flagged production: false, the state before G8-04. */
const worldOff: Content = {
  ...content,
  worldConfig: () =>
    Object.fromEntries(
      Object.entries(content.worldConfig() as unknown as Table).map(([k, v]) => [
        k,
        { ...v, production: false },
      ]),
    ),
} as unknown as Content;
const table = content.worldConfig() as unknown as Table;
const input = (n: number, light: "day" | "night" = "day") =>
  villageInput(n, light, null, "standard", 1);

// 3 columns x 4 rows, row-major: terrain_<r><c> at tile [c, r]
const PLACES = [0, 1, 2, 3].flatMap((r) =>
  [0, 1, 2].map((c) => ({
    id: `terrain:terrain_${r}${c}@${c},${r}`,
    art: `terrain_${r}${c}`,
    rc: `${r}${c}`,
    pose: { x: -930 + 590 * c, y: -1850 + 998 * r, w: 591, h: 999 },
  })),
);
/** The stage variants a place wears (G8L-60 to 76: .t3, .t4, .t5, .v8 to .v11 beside .t4-8 and .t7-12), the highest
 * fromLevel at or under the level wins; the yards of the parked pieces (parked.ts) never show. */
const TERRAIN = content.mapAt(12).layout.terrain as unknown as {
  art: string;
  variants?: { art: string; fromLevel: number }[];
}[];
const visualAt = (rc: string, level: number): string => {
  const place = TERRAIN.find((t) => t.art === `terrain_${rc}`);
  assert(place);
  let best = { art: place.art, from: 0 };
  for (const v of place.variants ?? [])
    if (v.fromLevel <= level && v.fromLevel > best.from && !PARKED.terrain.has(v.art))
      best = { art: v.art, from: v.fromLevel };
  return best.art;
};
const summary = (es: readonly Entity[]) =>
  es.map((e) => ({
    id: e.id,
    kind: e.kind as string,
    layer: e.layer,
    configId: e.configId,
    pose: e.pose,
    slot: e.slot,
  }));
const expected = (level: number) =>
  PLACES.map((p) => ({
    id: p.id,
    kind: "terrain",
    layer: "world",
    configId: p.art,
    pose: p.pose,
    slot: [{ part: "body", visual: visualAt(p.rc, level) }],
  }));

describe("terrain entities in the world layer", () => {
  test("level 3 with the world art on: 12 terrain entities, base art names, exact ids and poses", () => {
    expect(summary(composeScene(input(3), on).layers.world)).toEqual(expected(3));
  });

  test("level 4 keeps the ids and poses and swaps every place to its stage art", () => {
    const at3 = composeScene(input(3), on).layers.world.map((e) => e.id);
    const at4 = composeScene(input(4), on).layers.world;
    expect(at4.map((e) => e.id)).toEqual(at3);
    expect(summary(at4)).toEqual(expected(4));
  });

  test("levels 1 to 12 reach every art name of the world group but the parked yards, 12 entities each", () => {
    const seen = new Set<string>();
    for (let n = 1; n <= 12; n++) {
      const world = composeScene(input(n), on).layers.world;
      expect(world).toHaveLength(12);
      for (const e of world) seen.add(e.slot[0]?.visual ?? "");
    }
    const reachable = Object.keys(table).filter((k) => !PARKED.terrain.has(k));
    expect([...seen].sort()).toEqual(reachable.sort());
    expect(seen.size).toBe(Object.keys(table).length - PARKED.terrain.size);
  });

  test("worldLayer is what composeScene puts in layers.world, night included", () => {
    for (const light of ["day", "night"] as const)
      expect(composeScene(input(5, light), on).layers.world).toEqual(
        worldLayer(input(5, light), on),
      );
  });

  test("with the real content (world art production: true) the world layer is the 12 terrain entities; with the art off it is empty and the rest of the scene is unchanged", () => {
    const real = composeScene(input(4), content);
    expect(summary(real.layers.world)).toEqual(expected(4));
    expect(worldLayer(input(4), content)).toEqual(real.layers.world);
    const off = composeScene(input(4), worldOff);
    expect(off.layers.world).toEqual([]);
    expect(worldLayer(input(4), worldOff)).toEqual([]);
    const { world: _w, ...rest } = real.layers;
    const { world: _o, ...offRest } = off.layers;
    expect(rest).toEqual(offRest);
    expect(real.bounds).toEqual(off.bounds);
  });
});

describe("terrain costs", () => {
  test("a terrain entity is one image host and no View: the kind row is empty, its image is the body part", () => {
    expect(partCost({ part: "body", visual: "terrain_00" }).images).toBe(1);
    expect((KIND_COSTS as Record<string, unknown>).terrain).toEqual({
      hostViews: 0,
      animatedHosts: 0,
      fabricProps: 0,
      svgs: [],
      images: 0,
      paths: 0,
      groups: 0,
    });
  });

  test("imageHosts gives one host per terrain entity at its art size, by light", () => {
    for (const [n, light] of [
      [3, "day"],
      [4, "night"],
    ] as const) {
      const scene = composeScene(input(n, light), on);
      const hosts = imageHosts(scene, on, light).filter((h) => h.entity.startsWith("terrain:"));
      expect(hosts.map((h) => h.entity)).toEqual(scene.layers.world.map((e) => e.id));
      const want = expected(n).map((e) => {
        const art = table[e.slot[0]?.visual ?? ""]?.[light];
        assert(art);
        return { asset: art.key, source: { w: art.w, h: art.h }, layout: { w: 591, h: 999 } };
      });
      expect(hosts.map((h) => ({ asset: h.asset, source: h.source, layout: h.layout }))).toEqual(
        want,
      );
    }
  });

  test("a terrain host is a ground host", () => {
    const scene = composeScene(input(3), on);
    const hosts = imageHosts(scene, on, "day").filter((h) => h.entity.startsWith("terrain:"));
    expect(hosts.map((h) => h.ground)).toEqual(PLACES.map(() => true));
  });
});

describe("checkTerrain", () => {
  const art = (production = true) => ({ day: {}, night: {}, production });
  const layout = (...art: string[]) => ({ terrain: art.map((a) => ({ art: a })) });
  test("an unknown art name names its path and the name", () => {
    expect(() => checkTerrain(layout("x"), { a: art() })).toThrow(
      'layout.terrain.0.art: expected a key of art.json world, found "x"',
    );
  });
  test("a world key drawn twice is found 2", () => {
    expect(() => checkTerrain(layout("a", "a"), { a: art() })).toThrow(
      "art.json world.a: expected drawn by exactly one terrain place, found 2",
    );
  });
  test("a world key never drawn is found 0", () => {
    expect(() => checkTerrain(layout("a"), { a: art(), b: art() })).toThrow(
      "art.json world.b: expected drawn by exactly one terrain place, found 0",
    );
  });
  test("a variant whose production differs from its base is refused", () => {
    const l = { terrain: [{ art: "a", variants: [{ art: "a.t4-6" }] }] };
    expect(() => checkTerrain(l, { a: art(true), "a.t4-6": art(false) })).toThrow(
      "art.json world.a.t4-6: expected production true like a, found false",
    );
  });
  test("the real layout and art.json pass", () => {
    expect(() =>
      checkTerrain(
        JSON.parse(readFileSync(path.join(ROOT, "content/village/map/layout.json"), "utf8")),
        JSON.parse(readFileSync(path.join(ROOT, "content/village/map/art.json"), "utf8")).world,
      ),
    ).not.toThrow();
  });
});

describe("terrain in the png", () => {
  const withRender = renderInstalled() ? test : test.skip;
  withRender(
    "a pixel inside a terrain tile, away from the ground raster, is the tile art's pixel",
    () => {
      const tile = composeScene(input(3), on).layers.world[0];
      assert(tile);
      const key = table[tile.slot[0]?.visual ?? ""]?.day.key;
      assert(key);
      const scene = {
        layers: Object.fromEntries(LAYERS.map((l) => [l, l === "world" ? [tile] : []])),
        occupancy: { origin: [0, 0], size: [0, 0], data: new Uint8Array(0) },
        bounds: tile.pose,
      } as unknown as Scene;
      const [out] = pngFrames({ light: "day", ground: [], scene, plan: null, ambiance: null }, [0]);
      assert(out);
      const art = decodedWebp(key);
      const at = (r: { w: number; data: Uint8Array }, x: number, y: number) =>
        Array.from(r.data.subarray((y * r.w + x) * 4, (y * r.w + x) * 4 + 4));
      const got = at(out, Math.floor(out.w / 2), Math.floor(out.h / 2));
      const want = at(art, Math.floor(art.w / 2), Math.floor(art.h / 2));
      expect(got[3]).toBe(255);
      for (const [i, v] of got.entries())
        expect(Math.abs(v - (want[i] ?? 0))).toBeLessThanOrEqual(12);
    },
  );

  withRender(
    "a ground raster tile over a terrain tile hides it where the island is, and the terrain shows where it is clear",
    () => {
      const tile = composeScene(input(3), on).layers.world[0];
      assert(tile);
      const at = (r: { w: number; data: Uint8Array }, x: number, y: number) =>
        Array.from(r.data.subarray((y * r.w + x) * 4, (y * r.w + x) * 4 + 4));
      type R = { w: number; h: number; data: Uint8Array };
      const px = (r: R, [fx, fy]: readonly [number, number]) =>
        at(r, Math.floor(r.w * fx), Math.floor(r.h * fy));
      // G8-04: the raster is opaque on the island only, so the case takes the first tile that is both opaque and clear
      const fr = Array.from({ length: 10 }, (_, i) => 0.05 + i * 0.1);
      const grid = fr.flatMap((fx) => fr.map((fy) => [fx, fy] as const));
      const alphas = (r: R) => new Set(grid.map((f) => px(r, f)[3]));
      const ground = content
        .groundRasterAt(3, "day")
        .tiles.find((t) => [0, 255].every((a) => alphas(decodedWebp(t.key)).has(a)));
      assert(ground);
      const g: Entity = {
        id: "ground:ground.raster@0,0",
        kind: "ground",
        layer: "ground",
        configId: GROUND_RASTER,
        pose: tile.pose,
        slot: [{ part: "body", visual: ground.key }],
        footprint: { corner: [0, 0], size: [0, 0] },
        rankRule: "static",
        blocks: "none",
        traits: {},
      };
      const scene = {
        layers: Object.fromEntries(
          LAYERS.map((l) => [l, l === "world" ? [tile] : l === "ground" ? [g] : []]),
        ),
        occupancy: { origin: [0, 0], size: [0, 0], data: new Uint8Array(0) },
        bounds: tile.pose,
      } as unknown as Scene;
      const [out] = pngFrames({ light: "day", ground: [], scene, plan: null, ambiance: null }, [0]);
      assert(out);
      const gRaster = decodedWebp(ground.key);
      const tRaster = decodedWebp(table[tile.slot[0]?.visual ?? ""]?.day.key ?? "");
      // png draws a raster tile over its bled pose, contained, so a raster fraction lands in the output through that
      // box; the terrain fills the pose (G8L-11 made the pose taller than the raster tile, so the two differ)
      const box = contain(bled({ ...tile.pose, x: 0, y: 0 }), gRaster.w, gRaster.h);
      const outAt = ([fx, fy]: readonly [number, number]) =>
        [
          Math.min(out.w - 1, Math.max(0, Math.floor(box.x + fx * box.w))),
          Math.min(out.h - 1, Math.max(0, Math.floor(box.y + fy * box.h))),
        ] as const;
      const terrainAt = (f: readonly [number, number]) => {
        const [x, y] = outAt(f);
        return at(
          tRaster,
          Math.floor((tRaster.w * x) / out.w),
          Math.floor((tRaster.h * y) / out.h),
        );
      };
      const gap = (f: readonly [number, number]) =>
        Math.max(...px(gRaster, f).map((v, i) => Math.abs(v - (terrainAt(f)[i] ?? 0))));
      // the samples where the two arts differ most, one where the raster is opaque and one where it is clear
      const opaque = grid.filter((f) => px(gRaster, f)[3] === 255);
      const clear = grid.filter((f) => px(gRaster, f)[3] === 0);
      const best = opaque.reduce((m, f) => (gap(f) > gap(m) ? f : m));
      expect(gap(best)).toBeGreaterThan(24);
      const [ox, oy] = outAt(best);
      const got = at(out, ox, oy);
      // the raster's pixels under that output pixel, averaged: a painted tile (G8L-02) varies within the block
      const [kx, ky] = [gRaster.w / box.w, gRaster.h / box.h];
      const span = (o: number, b: number, k: number, max: number) => {
        const lo = Math.max(0, Math.floor((o - b) * k));
        return Array.from({ length: Math.max(1, Math.ceil((o + 1 - b) * k) - lo) }, (_, i) =>
          Math.min(max - 1, lo + i),
        );
      };
      const block = span(oy, box.y, ky, gRaster.h).flatMap((y) =>
        span(ox, box.x, kx, gRaster.w).map((x) => at(gRaster, x, y)),
      );
      const gArt = [0, 1, 2, 3].map(
        (i) => block.reduce((t, p) => t + (p[i] ?? 0), 0) / block.length,
      );
      expect(got[3]).toBe(255);
      for (const [i, v] of got.entries())
        expect(Math.abs(v - (gArt[i] ?? 0))).toBeLessThanOrEqual(12);
      const through = clear[0];
      assert(through);
      const shown = at(out, ...outAt(through));
      const tArt = terrainAt(through);
      for (const [i, v] of shown.entries())
        expect(Math.abs(v - (tArt[i] ?? 0))).toBeLessThanOrEqual(12);
    },
  );
});

/** The art's own pixels, decoded by the render codec, independent of png's cache. */
function decodedWebp(key: string): { w: number; h: number; data: Uint8Array } {
  const dir = mkdtempSync(path.join(tmpdir(), "terrain-"));
  execFileSync(process.execPath, [
    path.join(ROOT, "tools/render/codec.mjs"),
    "decode",
    dir,
    path.join(ROOT, key),
    "t",
  ]);
  const buf = readFileSync(path.join(dir, "t.rgba"));
  return { w: buf.readUInt32BE(0), h: buf.readUInt32BE(4), data: buf.subarray(8) };
}
