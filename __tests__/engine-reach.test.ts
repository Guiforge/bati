import assert from "node:assert/strict";
import { cameraLimits, clampCamera, fitZoom } from "@/src/engine/core/camera";
import { intersects, reachRect, viewRect } from "@/src/engine/core/reach";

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
