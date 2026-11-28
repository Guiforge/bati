/** @jest-environment node */
import type { Entity, Scene } from "@/src/engine/scene/types";
import {
  cornersClosed,
  distance,
  largestFlat,
  nearBlack,
  type Rgba,
  TARGETS,
  TOLERANCE,
  valueRange,
  villageWidth,
  warmAccent,
  worse,
} from "@/tools/engine/look";

// TARGETS is per light: { day, night }.
const bands = TARGETS;

const image = (w: number, h: number, at: (i: number) => [number, number, number, number]): Rgba => {
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set(at(i), i * 4);
  return { w, h, data };
};
const flat = (r: number, g: number, b: number, a = 255) => image(10, 10, () => [r, g, b, a]);
/** 10x10 dark grey with a 5x2 patch of `patch` in the first two rows. */
const patched = (patch: [number, number, number]) =>
  image(10, 10, (i) => (i < 20 && i % 10 < 5 ? [...patch, 255] : [20, 20, 20, 255]));

describe("look rows over RGBA", () => {
  test("a flat mid grey has no value range and is all one flat", () => {
    const img = flat(128, 128, 128);
    expect({
      range: valueRange(img),
      black: nearBlack(img),
      warm: warmAccent(img),
      flat: largestFlat(img),
    }).toEqual({ range: 0, black: 0, warm: 0, flat: 1 });
  });

  test("flat black is all near black", () => {
    expect(nearBlack(flat(0, 0, 0))).toBe(1);
  });

  test("a 0..255 grey ramp has the nearest-rank p90 minus p10 as its value range", () => {
    const ramp = image(256, 1, (i) => [i, i, i, 255]);
    // sorted luma i/255; nearest rank ceil(0.9*256)=231 -> 230, ceil(0.1*256)=26 -> 25
    expect(valueRange(ramp)).toBe(Math.round(((230 - 25) / 255) * 1000) / 1000);
  });

  test("a 5x2 orange patch on 100 pixels is 0.1 warm accent, a blue one is 0", () => {
    expect(warmAccent(patched([255, 128, 0]))).toBe(0.1);
    expect(warmAccent(patched([0, 0, 255]))).toBe(0);
  });

  test("transparent pixels are ignored, and an image with none opaque gives 0", () => {
    const half = image(10, 10, (i) => (i < 50 ? [0, 0, 0, 255] : [255, 128, 0, 0]));
    expect({ black: nearBlack(half), flat: largestFlat(half), warm: warmAccent(half) }).toEqual({
      black: 1,
      flat: 1,
      warm: 0,
    });
    const none = flat(0, 0, 0, 0);
    expect([valueRange(none), nearBlack(none), warmAccent(none), largestFlat(none)]).toEqual([
      0, 0, 0, 0,
    ]);
  });

  test("the day targets are the section 13 bands", () => {
    expect(bands.day).toEqual({
      valueRange: [0.25, 1],
      nearBlack: [0.12, 0.2],
      warmAccent: [0.05, 0.15],
      largestFlat: [0, 0.1],
      villageWidth: [0.6, 1],
      cornersClosed: [2, 4],
      skirt: true,
      floating: 0,
    });
    expect(TOLERANCE).toBe(0.01);
  });
});

describe("worse", () => {
  test("a numeric row is worse only by more than its tolerance outside the band", () => {
    expect([
      worse("valueRange", 0.15, 0.15, "day"),
      worse("valueRange", 0.13, 0.15, "day"),
      worse("valueRange", 0.145, 0.15, "day"),
      worse("valueRange", 0.3, 0.15, "day"),
      worse("nearBlack", 0.25, 0.3, "day"),
    ]).toEqual([false, true, false, false, false]);
  });

  test("floating worsens when it grows, skirt when it is lost", () => {
    expect([
      worse("floating", 1, 0, "day"),
      worse("floating", 0, 1, "day"),
      worse("skirt", false, true, "day"),
      worse("skirt", true, false, "day"),
      worse("skirt", false, false, "day"),
    ]).toEqual([true, false, true, false, false]);
  });
});

describe("the night light", () => {
  test("night keeps at least 3 % warm, and distance is read against the light's band", () => {
    expect(bands.night).toEqual({ ...bands.day, warmAccent: [0.03, 0.15] });
    expect(worse("warmAccent", 0.04, 0.04, "night")).toBe(false);
    expect(distance("warmAccent", 0.04, "night")).toBe(0);
    expect(distance("warmAccent", 0.04, "day")).toBeCloseTo(0.01, 10);
  });
});

type Box = { x: number; y: number; w: number; h: number };
const LAYER_KEYS = [
  "world",
  "ground",
  "paintedForest",
  "ambiance",
  "objects",
  "air",
  "cloudShadows",
  "overlay",
];
const ent = (kind: string, pose: Box) => ({ kind, id: `${kind}:x`, pose }) as unknown as Entity;
const sceneOf = (entities: Entity[], bounds: Box = { x: 0, y: 0, w: 100, h: 100 }) =>
  ({
    bounds,
    layers: Object.fromEntries(LAYER_KEYS.map((k) => [k, k === "objects" ? entities : []])),
  }) as unknown as Scene;
const at = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });

describe("villageWidth", () => {
  test("two overlapping buildings count once, as a union", () => {
    const s = sceneOf([ent("building", at(10, 0, 30, 10)), ent("building", at(30, 20, 30, 10))]);
    expect(villageWidth(s)).toBe(0.5);
  });

  test("a building partly outside the frame is clipped to it", () => {
    expect(villageWidth(sceneOf([ent("building", at(80, 0, 50, 10))]))).toBe(0.2);
  });

  test("a building fully outside the frame is ignored", () => {
    expect(villageWidth(sceneOf([ent("building", at(150, 0, 50, 10))]))).toBe(0);
  });

  test("no building, or only other kinds, is 0", () => {
    expect([
      villageWidth(sceneOf([])),
      villageWidth(sceneOf([ent("decor", at(0, 0, 100, 10))])),
    ]).toEqual([0, 0]);
  });

  test("the width is divided by the frame's width and rounded to 3 decimals", () => {
    const s = sceneOf([ent("building", at(100, 0, 100, 10))], { x: 100, y: 0, w: 300, h: 100 });
    expect(villageWidth(s)).toBe(0.333);
  });
});

describe("villageWidth off frame", () => {
  test("a building entirely above or below the frame covers nothing", () => {
    expect(villageWidth(sceneOf([ent("building", at(0, -50, 100, 50))]))).toBe(0);
    expect(villageWidth(sceneOf([ent("building", at(0, 100, 100, 50))]))).toBe(0);
  });
});

describe("cornersClosed", () => {
  test("one decor in the top-left corner closes 1", () => {
    expect(cornersClosed(sceneOf([ent("decor", at(2, 2, 5, 5))]))).toBe(1);
  });

  test("a world box covering the frame closes all 4", () => {
    expect(cornersClosed(sceneOf([ent("world", at(-10, -10, 120, 120))]))).toBe(4);
  });

  test("forest and building count, in two other corners", () => {
    const s = sceneOf([ent("forest", at(90, 0, 10, 10)), ent("building", at(0, 90, 10, 10))]);
    expect(cornersClosed(s)).toBe(2);
  });

  test("a ground entity in a corner closes nothing", () => {
    expect(
      cornersClosed(sceneOf([ent("ground", at(0, 0, 10, 10)), ent("skirt", at(0, 0, 10, 10))])),
    ).toBe(0);
  });

  test("a box touching a corner square's edge closes nothing", () => {
    expect(
      cornersClosed(sceneOf([ent("decor", at(10, 0, 20, 10)), ent("decor", at(0, 10, 10, 20))])),
    ).toBe(0);
  });

  test("the corner squares are a tenth of the frame's own size, offset by its origin", () => {
    const frame = { x: 1000, y: 500, w: 200, h: 100 };
    expect(cornersClosed(sceneOf([ent("decor", at(1000, 500, 19, 9))], frame))).toBe(1);
    expect(cornersClosed(sceneOf([ent("decor", at(1000, 500, 20, 10))], frame))).toBe(1);
    expect(cornersClosed(sceneOf([ent("decor", at(1020, 500, 20, 10))], frame))).toBe(0);
  });

  test("a decor in the bottom-right corner square closes one, just outside it none", () => {
    const frame = { x: 1000, y: 500, w: 200, h: 100 };
    expect(cornersClosed(sceneOf([ent("decor", at(1180, 590, 20, 10))], frame))).toBe(1);
    expect(cornersClosed(sceneOf([ent("decor", at(1160, 580, 19, 9))], frame))).toBe(0);
  });
});

describe("the map rows' bands", () => {
  test("villageWidth and cornersClosed are read against the light's band", () => {
    expect(distance("villageWidth", 0.5, "day")).toBeCloseTo(0.1, 10);
    expect(distance("cornersClosed", 1, "night")).toBe(1);
    expect(worse("cornersClosed", 1, 2, "night")).toBe(true);
    expect(worse("villageWidth", 0.7, 0.2, "day")).toBe(false);
  });
});
