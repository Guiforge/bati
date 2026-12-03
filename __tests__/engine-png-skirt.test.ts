/** @jest-environment node */

// G7-15: png draws each building's skirt patch from its baked image, at the entity's pose, in the ground layer.
import assert from "node:assert/strict";
import type { Raster } from "@/tools/engine/png/draw";
import { png, renderInstalled } from "@/tools/engine/png/index";
import { sceneOf } from "@/tools/engine/scene-cmd";

// Bakes and decodes PNGs, which CI runs once the render libraries are installed.
jest.setTimeout(60_000);

// CI does not run `npm run render:setup`: these run wherever the renderer is installed and show as skipped elsewhere.
const withRender = renderInstalled() ? test : test.skip;

const draw = (scene: ReturnType<typeof sceneOf>): Raster => {
  let out: Raster | undefined;
  png(
    { light: "day", ground: [], scene, ambiance: null, t: 0, level: 12, plan: null },
    { after: (r) => (out = r) },
  );
  assert(out, "png drew nothing");
  return out;
};

describe("png of a scene with skirts", () => {
  withRender("the patch changes the pixels inside its pose box and no pixel outside it", () => {
    const scene = sceneOf({ n: 12, light: "day", quality: "standard", day: 1 });
    const skirt = scene.layers.ground.find((e) => e.kind === "skirt");
    assert(skirt);
    const without = {
      ...scene,
      layers: { ...scene.layers, ground: scene.layers.ground.filter((e) => e.id !== skirt.id) },
    };
    const [a, b] = [draw(scene), draw(without)];
    expect([a.w, a.h]).toEqual([b.w, b.h]);
    const box = {
      x0: Math.floor(skirt.pose.x - scene.bounds.x),
      y0: Math.floor(skirt.pose.y - scene.bounds.y),
      x1: Math.ceil(skirt.pose.x - scene.bounds.x + skirt.pose.w),
      y1: Math.ceil(skirt.pose.y - scene.bounds.y + skirt.pose.h),
    };
    const changed: [number, number][] = [];
    for (let i = 0; i < a.w * a.h; i++)
      if ([0, 1, 2, 3].some((k) => a.data[i * 4 + k] !== b.data[i * 4 + k]))
        changed.push([i % a.w, Math.floor(i / a.w)]);
    expect(changed.length).toBeGreaterThan(0);
    const outside = changed.filter(
      ([x, y]) => x < box.x0 || x >= box.x1 || y < box.y0 || y >= box.y1,
    );
    expect(outside).toEqual([]);
  });
});
