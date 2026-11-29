import assert from "node:assert/strict";
import * as content from "@/content/village/generated/index.node";
import {
  cameraLimits,
  clampCamera,
  fitZoom,
  frameScene,
  openingBox,
} from "@/src/engine/core/camera";
import { intersects, reachRect, viewRect, visibleSet } from "@/src/engine/core/reach";
import { composeScene } from "@/src/engine/scene/compose";
import type { Scene } from "@/src/engine/scene/types";
import { APP_BAND } from "@/tools/engine/png/resolve";
import { villageInput } from "@/tools/engine/scene-cmd";

// The camera's island clamp: the playable box is the middle half of the island.
const island = { x: -1000, y: -400, w: 2400, h: 1600 };
const viewports = [
  { w: 372, h: 828 },
  { w: 412, h: 915 },
];
const steps = [0.5, 0.75, 1, 1.5, 2.5];

describe("reachRect", () => {
  for (const area of viewports) {
    const limits = cameraLimits(island, area, steps, steps[0] ?? 0, fitZoom(island, area));
    for (const zoom of [limits.zmin, 0.75, 1, 1.5, 2.5]) {
      test(`${area.w}x${area.h} at ${zoom}: every clamped view is inside, the corners touch`, () => {
        const reach = reachRect(limits, area, zoom);
        const inside = (r: ReturnType<typeof viewRect>) =>
          r.x >= reach.x - 1e-6 &&
          r.y >= reach.y - 1e-6 &&
          r.x + r.w <= reach.x + reach.w + 1e-6 &&
          r.y + r.h <= reach.y + reach.h + 1e-6;
        for (let i = 0; i <= 10; i++)
          for (let j = 0; j <= 10; j++) {
            const c = clampCamera(
              { zoom, x: island.x - 2000 + i * 600, y: island.y - 2000 + j * 400 },
              limits,
            );
            assert(inside(viewRect(c, area)));
          }
        const nw = viewRect(clampCamera({ zoom, x: -1e6, y: -1e6 }, limits), area);
        const se = viewRect(clampCamera({ zoom, x: 1e6, y: 1e6 }, limits), area);
        expect(nw.x).toBeCloseTo(reach.x);
        expect(nw.y).toBeCloseTo(reach.y);
        expect(se.x + se.w).toBeCloseTo(reach.x + reach.w);
        expect(se.y + se.h).toBeCloseTo(reach.y + reach.h);
      });
    }
  }
});

describe("intersects", () => {
  const a = { x: 0, y: 0, w: 10, h: 10 };
  test("overlap, touching and apart", () => {
    expect(intersects(a, { x: 5, y: 5, w: 10, h: 10 })).toBe(true);
    expect(intersects(a, { x: 10, y: 0, w: 5, h: 5 })).toBe(false);
    expect(intersects(a, { x: 20, y: 20, w: 5, h: 5 })).toBe(false);
  });
});

describe("visibleSet", () => {
  const at = (id: string, x: number) => ({ id, pose: { x, y: 0, w: 10, h: 10 } });
  // a hand-built scene: only ids and poses are read
  const scene = {
    layers: { world: [at("in", 0), at("far", 1000)], ambiance: [at("edge", 110)] },
  } as unknown as Scene;
  // view: x -50..50, y -50..50 at zoom 1
  const camera = { zoom: 1, x: 0, y: 0 };
  const viewport = { w: 100, h: 100 };

  test("inside is in, outside is out, in any layer", () => {
    const set = visibleSet(scene, camera, viewport, 0);
    expect(set.has("in")).toBe(true);
    expect(set.has("far")).toBe(false);
  });
  test("just outside the view is in under the margin, out at margin 0", () => {
    expect(visibleSet(scene, camera, viewport, 0).has("edge")).toBe(false);
    expect(visibleSet(scene, camera, viewport, 0.25).has("edge")).toBe(false);
    expect(visibleSet(scene, camera, viewport, 1).has("edge")).toBe(true);
  });
  test("level 12 opening on 372 x 828: some, not all", () => {
    const real = composeScene(villageInput(12, "day", null, "standard", 1), content);
    const area = { w: 372, h: 828 };
    const cam = frameScene(openingBox(real), area, content.mapMeta.zoom, APP_BAND);
    const total = Object.values(real.layers).reduce((n, l) => n + l.length, 0);
    const set = visibleSet(real, cam, area, 0.25);
    expect(set.size).toBeGreaterThan(0);
    expect(set.size).toBeLessThan(total);
  });
});
