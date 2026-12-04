/** @jest-environment node */
// cast-shadows.ts shadeGround on a small raster, by hand-made coverage maps: an opaque pixel under a shadow goes
// darker with its alpha kept, a pixel with no cover is left alone, and where the raster thins the `outside` map shows.
import { type CastMap, shadeGround } from "@/tools/engine/cast-shadows";

const map = (cover: number): CastMap => ({
  rect: { x: 0, y: 0, w: 4, h: 4 },
  w: 4,
  h: 4,
  a: new Float32Array(16).fill(cover),
});
const grey = (alpha: number) => {
  const data = new Uint8Array(4 * 4 * 4);
  for (let i = 0; i < 16; i++) data.set([200, 200, 200, alpha], i * 4);
  return { w: 4, h: 4, data };
};
const bounds = { x: 0, y: 0, w: 4, h: 4 };

describe("shadeGround", () => {
  test.each(["day", "night"] as const)(
    "%s: an opaque pixel under full cover is darker, its alpha kept",
    (light) => {
      const r = grey(255);
      shadeGround(r, map(1), bounds, 1, light);
      expect(r.data[0]).toBeLessThan(200);
      expect(r.data[3]).toBe(255);
    },
  );

  test("no cover, no change", () => {
    const r = grey(255);
    shadeGround(r, map(0), bounds, 1, "day");
    expect(Array.from(r.data.slice(0, 4))).toEqual([200, 200, 200, 255]);
  });

  test("a thin pixel takes the outside map's shadow, an opaque one the main map's", () => {
    const thin = grey(60);
    shadeGround(thin, map(0), bounds, 1, "day", map(1));
    expect(thin.data[0]).toBeLessThan(200);
    const opaque = grey(255);
    shadeGround(opaque, map(0), bounds, 1, "day", map(1));
    expect(opaque.data[0]).toBe(200);
  });
});
