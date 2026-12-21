/** @jest-environment node */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as content from "@/content/village/generated/index.node";
import { project } from "@/src/engine/core/projection";
import * as ambianceModule from "@/src/engine/lighting/ambiance";
import { poolOf } from "@/src/engine/lighting/lights";
import { composeScene } from "@/src/engine/scene/compose";
import type { BuildingId, SceneInput } from "@/src/engine/scene/types";

const maxed: SceneInput = JSON.parse(
  readFileSync(join(__dirname, "fixtures/engine/scene/every-building-max.json"), "utf8"),
);
const at = (
  over: Partial<SceneInput>,
  options: { bases?: Partial<Record<BuildingId, number>> } = {},
) => composeScene({ ...maxed, quality: "rich", ...over }, content, { index: "dev", ...options });
const { origin, size } = content.mapAt(12).layout;
const clean = (r: Record<string, number>) =>
  Object.values(r).every((v) => Math.round(v * 1e3) / 1e3 === v && !Object.is(v, -0));

describe("the ambiance layer", () => {
  test("the scene asks the ambiance for the input's band, never the day's by default", () => {
    const view = jest.spyOn(ambianceModule, "ambiance");
    at({ light: "day", band: "dusk" });
    expect(view.mock.calls.map((c) => c[3])).toEqual(["dusk"]);
    view.mockRestore();
  });

  test("by day it is the veil over the bounds, and nothing else: no rays, no pool", () => {
    const scene = at({ light: "day" });
    expect(scene.layers.ambiance.map((e) => e.id)).toEqual(["ambiance:veil"]);
    const veil = scene.layers.ambiance[0];
    assert(veil);
    expect(veil.kind).toBe("ambiance");
    expect(veil.configId).toBe("veil");
    expect(veil.pose).toEqual(scene.bounds);
    expect(veil.footprint).toEqual({ corner: [origin, origin], size: [size, size] });
    expect(veil.slot).toEqual([{ part: "body", visual: "isoJourVoile" }]);
  });

  // G8L-06: the night is a baked palette, its light baked into the buildings' skirts
  test("by night it is empty: no veil, no code pool", () => {
    expect(at({ light: "night" }).layers.ambiance).toEqual([]);
    expect(
      at({ light: "night" }, { bases: { watchtower: 10, armory: 10 } }).layers.ambiance,
    ).toEqual([]);
  });

  test("no building carries code window lights: the night sprites paint their own", () => {
    for (const light of ["day", "night"] as const)
      expect(at({ light }).layers.objects.filter((e) => e.traits.lights)).toEqual([]);
  });
});

describe("the night pools", () => {
  test("every building's skirt holds its pool, which follows its footprint, and no decor has one", () => {
    const scene = at({ light: "night" });
    const buildings = scene.layers.objects.filter((e) => e.kind === "building");
    const skirts = scene.layers.ground.filter((e) => e.kind === "skirt");
    expect(skirts.map((e) => e.owner).sort()).toEqual(buildings.map((e) => e.id).sort());
    for (const skirt of skirts) {
      const p = poolOf(skirt.footprint, skirt.id);
      const { x, y, w, h } = skirt.pose;
      expect(p.box.x).toBeGreaterThanOrEqual(x - 1e-3);
      expect(p.box.x + p.box.w).toBeLessThanOrEqual(x + w + 1e-3);
      expect(p.box.y).toBeGreaterThanOrEqual(y - 1e-3);
      expect(p.box.y + p.box.h).toBeLessThanOrEqual(y + h + 1e-3);
      // the footprint's front corner is lit, and nothing past the box is
      const [fx, fy] = project([
        skirt.footprint.corner[0] + skirt.footprint.size[0],
        skirt.footprint.corner[1] + skirt.footprint.size[1],
      ]);
      expect(p.weight(fx, fy)).toBeGreaterThan(0.5);
      expect(p.weight(p.box.x - 1, p.box.y - 1)).toBe(0);
      expect(clean(skirt.pose)).toBe(true);
    }
  });

  test("decor gets no night ground pool: no skirt belongs to a decor entity", () => {
    const scene = at({ light: "night" });
    const decor = new Set(scene.layers.objects.filter((e) => e.kind === "decor").map((e) => e.id));
    expect(decor.size).toBeGreaterThan(0);
    const owners = scene.layers.ground.filter((e) => e.kind === "skirt").map((e) => e.owner);
    expect(owners.filter((o) => o !== undefined && decor.has(o))).toEqual([]);
  });

  test("a bigger footprint makes a bigger, stronger pool, and the edge is broken per building", () => {
    const small = poolOf({ corner: [12, 7], size: [1, 1] }, "a");
    const big = poolOf({ corner: [12, 7], size: [3, 3] }, "a");
    expect(big.box.w).toBeGreaterThan(small.box.w);
    expect(big.strength).toBeGreaterThan(small.strength);
    // the forge, plot [12,7] 2x2: centre project([13.25, 8.25]) = [120, 258]
    const forge = poolOf({ corner: [12, 7], size: [2, 2] }, "skirt:forge@12,7");
    expect(forge.centre.map((v) => Math.round(v * 1e3) / 1e3)).toEqual([120, 258]);
    expect(forge.strength).toBe(1);
    // the same distance out along another direction lands on another weight: the edge is not one oval
    const other = poolOf({ corner: [12, 7], size: [2, 2] }, "skirt:other@12,7");
    const [ex, ey] = project([13.25 + 1.6, 8.25]);
    expect(forge.weight(ex, ey)).not.toBeCloseTo(other.weight(ex, ey), 3);
  });
});

describe("cloud shadows", () => {
  test("by day in rich quality two clouds start off the left edge of the bounds", () => {
    // bounds {x:-638, y:-230, w:1156, h:748}: x = -638 - 2rx, y = -230 + 748 * frac - ry.
    const scene = at({ light: "day", quality: "rich" });
    expect(scene.bounds).toEqual({ x: -638, y: -230, w: 1156, h: 748 });
    const shadows = scene.layers.cloudShadows;
    expect(shadows.map((e) => e.id)).toEqual(["cloudShadow:cloud_0", "cloudShadow:cloud_1"]);
    expect(shadows.map((e) => e.kind)).toEqual(["cloudShadow", "cloudShadow"]);
    expect(shadows.map((e) => e.pose)).toEqual([
      { x: -1238, y: -80.72, w: 600, h: 240 },
      { x: -1098, y: 138.76, w: 460, h: 190 },
    ]);
    expect(shadows.every((e) => clean(e.pose))).toBe(true);
  });

  test("the quality table is what gates them, and the day has two", () => {
    expect(content.mapMeta.quality.rich.cloudShadows).toBe(true);
    expect(content.mapMeta.quality.standard.cloudShadows).toBe(false);
    expect(content.mapMeta.quality.lite.cloudShadows).toBe(false);
    expect(at({ light: "day", quality: "rich" }).layers.cloudShadows).toHaveLength(2);
  });

  test.each([
    ["standard quality", { light: "day", quality: "standard" }],
    ["lite quality", { light: "day", quality: "lite" }],
    ["night", { light: "night", quality: "rich" }],
    ["still mode", { light: "day", quality: "rich", mode: "still" }],
  ] as const)("none in %s", (_name, over) => {
    expect(at(over).layers.cloudShadows).toEqual([]);
  });
});
