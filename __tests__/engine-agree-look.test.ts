/** @jest-environment node */
import { rawColors } from "@/constants/rawColors";
import * as content from "@/content/village/generated/index.node";
import { ambiance } from "@/src/engine/lighting/ambiance";
import { LAYERS } from "@/src/engine/scene/kinds";
import type { Entity, Scene } from "@/src/engine/scene/types";
import { cropTo } from "@/tools/engine/png/crop";
import { drawScene, type PngInput, type Raster } from "@/tools/engine/png/draw";
import { sceneOf } from "@/tools/engine/scene-cmd";

// The app's day is Ambiance.tsx: veil, wash, vignette (the rays went, DECISIONS 2026-11-17 ruling 3). png must draw the same over the same ground.
const SIZE = 200;
const BASE: Rgb = [128, 128, 128];
type Rgb = [number, number, number];
const view = ambiance(content.mapAt(6).ambiances, "day", "default", "day");

const rgba = (name: string): { c: Rgb; a: number } => {
  const raw = (rawColors as Record<string, string>)[name];
  if (raw === undefined) throw new Error(name);
  if (raw.startsWith("#")) {
    return { c: [1, 3, 5].map((i) => Number.parseInt(raw.slice(i, i + 2), 16)) as Rgb, a: 1 };
  }
  const [r = 0, g = 0, b = 0, a = 1] = Array.from(raw.matchAll(/[\d.]+/g), (m) => Number(m[0]));
  return { c: [r, g, b], a };
};
/** Straight-alpha source-over of a colour on an opaque pixel, rounded as draw.ts blend rounds. */
const over = (d: Rgb, name: string, k = 1): Rgb => {
  const { c, a } = rgba(name);
  return d.map((v, i) => Math.round((c[i] ?? 0) * a * k + v * (1 - a * k))) as Rgb;
};

const raysAt = (x: number): Entity =>
  ({
    id: "ambiance:rays",
    kind: "ambiance",
    layer: "ambiance",
    configId: "rays",
    pose: { x, y: 0, w: SIZE, h: SIZE },
    slot: [],
    traits: {},
  }) as unknown as Entity;

const draw = (o: { rays?: Entity; light?: "day" | "night"; ambiance?: boolean }): Raster => {
  const scene = {
    bounds: { x: 0, y: 0, w: SIZE, h: SIZE },
    layers: Object.fromEntries(LAYERS.map((l) => [l, l === "ambiance" && o.rays ? [o.rays] : []])),
  } as unknown as Scene;
  const input: PngInput = {
    light: o.light ?? "day",
    ground: [],
    floor: {
      area: { x: 0, y: 0, w: SIZE, h: SIZE },
      colour: `#${BASE.map((v) => v.toString(16).padStart(2, "0")).join("")}`,
    },
    scene,
    ...(o.ambiance === false ? {} : { ambiance: view }),
  };
  return drawScene(input, () => null);
};
const nightInput = (): PngInput => ({
  light: "night",
  ground: [],
  floor: {
    area: { x: 0, y: 0, w: SIZE, h: SIZE },
    colour: `#${BASE.map((v) => v.toString(16).padStart(2, "0")).join("")}`,
  },
  scene: {
    bounds: { x: 0, y: 0, w: SIZE, h: SIZE },
    layers: Object.fromEntries(LAYERS.map((l) => [l, []])),
  } as unknown as Scene,
});
const at = (r: Raster, x: number, y: number): number[] =>
  Array.from(r.data.subarray((y * r.w + x) * 4, (y * r.w + x) * 4 + 4));
/** The largest channel gap (alpha against opaque too) between a pixel and the colour it should be; rounding may cost 1. */
const gap = (got: number[], want: Rgb): number =>
  Math.max(255 - (got[3] ?? 0), ...want.map((v, i) => Math.abs((got[i] ?? 0) - v)));

describe("png's look: wash and vignette over the ground, as the app's ambiance layer", () => {
  test("the day tokens are the wash isoJourLavis at 0.04 and the vignette isoJourVignette fading from isoJourVignetteNul", () => {
    expect(view.wash).toEqual({ colour: "isoJourLavis", opacity: 0.04 });
    expect(view.vignette).toEqual({ edge: "isoJourVignette", none: "isoJourVignetteNul" });
  });

  test("the canvas centre is the base under the wash alone: vignette 0 there, no rays entity", () => {
    expect(gap(at(draw({}), 100, 100), over(BASE, "isoJourLavis", 0.04))).toBeLessThanOrEqual(1);
  });

  test("a corner is the base under the wash and the vignette's edge colour", () => {
    const want = over(over(BASE, "isoJourLavis", 0.04), "isoJourVignette");
    expect(gap(at(draw({}), 0, 0), want)).toBeLessThanOrEqual(1);
    expect(gap(at(draw({}), SIZE - 1, SIZE - 1), want)).toBeLessThanOrEqual(1);
  });

  test("a stray rays entity on the centre draws nothing: wash only (DECISIONS 2026-11-17, ruling 3)", () => {
    // the old band 1 was centred here (pose.x + 0.48 * 200 = 100); no band is drawn any more
    expect(
      gap(at(draw({ rays: raysAt(4) }), 100, 100), over(BASE, "isoJourLavis", 0.04)),
    ).toBeLessThanOrEqual(1);
  });

  test("with the rays entity far to the side, no band crosses the centre: wash only", () => {
    expect(
      gap(at(draw({ rays: raysAt(-400) }), 100, 100), over(BASE, "isoJourLavis", 0.04)),
    ).toBeLessThanOrEqual(1);
  });

  // G8L-06: the night has its own look, a near-black vignette and no wash, as the app's Ambiance draws it
  test("night draws its own vignette and no wash; a stray rays entity draws nothing", () => {
    const night = ambiance(content.mapAt(6).ambiances, "night", "default", "night");
    expect(night.wash).toBeNull();
    const at0 = (x: number, y: number) =>
      at(
        drawScene({ ...nightInput(), ambiance: night }, () => null),
        x,
        y,
      );
    expect(gap(at0(100, 100), BASE)).toBeLessThanOrEqual(1);
    expect(gap(at0(0, 0), over(BASE, night.vignette.edge))).toBeLessThanOrEqual(1);
    expect(
      gap(at(draw({ light: "night", rays: raysAt(4), ambiance: false }), 100, 100), BASE),
    ).toBeLessThanOrEqual(1);
  });

  test("without an ambiance the day is the bare ground, as before", () => {
    expect(gap(at(draw({ ambiance: false }), 100, 100), BASE)).toBeLessThanOrEqual(1);
    expect(gap(at(draw({ ambiance: false }), 0, 0), BASE)).toBeLessThanOrEqual(1);
  });
});

describe("png's day look: geometry", () => {
  const frame = { x: 0, y: 0, w: SIZE, h: SIZE };
  const drawIn = (o: Partial<PngInput> & { rays?: Entity }): Raster => {
    const { rays, ...rest } = o;
    const scene = {
      bounds: { x: 0, y: 0, w: SIZE, h: SIZE },
      layers: Object.fromEntries(LAYERS.map((l) => [l, l === "ambiance" && rays ? [rays] : []])),
    } as unknown as Scene;
    return drawScene(
      {
        light: "day",
        ground: [],
        floor: { area: frame, colour: "#808080" },
        scene,
        ambiance: view,
        ...rest,
      },
      () => null,
    );
  };

  test("ambiance null in the day draws no look", () => {
    const r = drawIn({ ambiance: null });
    expect(gap(at(r, 0, 0), BASE)).toBeLessThanOrEqual(1);
    expect(gap(at(r, 100, 100), BASE)).toBeLessThanOrEqual(1);
  });

  test("a wide rays pose lights no pixel: the picture is the bare day's, byte for byte", () => {
    const wide = { ...raysAt(-380), pose: { x: -380, y: 0, w: 1000, h: SIZE } } as Entity;
    expect(Buffer.from(drawIn({ rays: wide }).data).equals(Buffer.from(drawIn({}).data))).toBe(
      true,
    );
  });

  test("the veil is under the look and the look under a pool: a pool is not dimmed", () => {
    const body = (id: string, configId: string, visual: string): Entity =>
      ({
        id,
        kind: "ambiance",
        layer: "ambiance",
        configId,
        pose: { x: 80, y: 80, w: 40, h: 40 },
        slot: [{ part: "body", visual }],
        traits: {},
      }) as unknown as Entity;
    // the veil covers the whole canvas, as the app's does: the look is laid on its pose, and a small veil puts the vignette's edge near the centre
    const veil = { ...body("ambiance:veil", "veil", "isoJourLavis"), pose: frame };
    const pool = body("ambiance:pool", "pool", "isoRaisJour");
    const scene = {
      bounds: { x: 0, y: 0, w: SIZE, h: SIZE },
      layers: Object.fromEntries(LAYERS.map((l) => [l, l === "ambiance" ? [pool, veil] : []])),
    } as unknown as Scene;
    const floor = { area: frame, colour: "#808080" };
    const r = drawScene({ light: "day", ground: [], floor, scene, ambiance: view }, () => null);
    // the pool is listed before the veil, yet drawn last: veil, wash (vignette is 0 at the centre), pool at 0.3
    const want = over(over(over(BASE, "isoJourLavis"), "isoJourLavis", 0.04), "isoRaisJour", 0.3);
    expect(gap(at(r, 100, 100), want)).toBeLessThanOrEqual(1);
  });

  describe("through the real scenes: the look is laid on the veil's frame, the whole map's", () => {
    const whole = sceneOf({ n: 6, light: "day", quality: "standard", day: 1 });
    const floorOf = (scene: Scene) => ({ area: scene.bounds, colour: "#808080" });
    const render = (scene: Scene) =>
      drawScene(
        { light: "day", ground: [], floor: floorOf(scene), scene, ambiance: view },
        () => null,
      );
    /** Each sampled pixel of `cut` is the pixel of the whole render at the same map point. */
    const same = (cut: Scene) => {
      const [a, b] = [render(cut), render({ ...cut, bounds: whole.bounds })];
      const [dx, dy] = [cut.bounds.x - whole.bounds.x, cut.bounds.y - whole.bounds.y];
      const [w, h] = [a.w, a.h];
      // the crop's origin is fractional (107.25): its pixel centres sit a quarter off the whole's, so 1 level of rounding
      for (const [x, y] of [
        [0, 0],
        [w - 1, h - 1],
        [Math.floor(w / 2), Math.floor(h / 2)],
        [3, h - 4],
      ] as const)
        expect(
          Math.max(
            ...at(a, x, y).map((v, i) =>
              Math.abs(v - (at(b, x + Math.round(dx), y + Math.round(dy))[i] ?? 0)),
            ),
          ),
        ).toBeLessThanOrEqual(1);
      return [w, h];
    };

    test("a cropped scene keeps the veil and its pixels are the whole's", () => {
      const cut = cropTo(whole, "building:forge", "day", content);
      expect(cut?.layers.ambiance.map((e) => e.pose)).toEqual(
        whole.layers.ambiance.map((e) => e.pose),
      );
      // a085f6efc draws the forge at 1.15, not 1.25: 140 x 180 -> ceil(140, 180 x 0.92) = 129 x 166
      expect(cut && same(cut)).toEqual([140 * 0.92, 180 * 0.92].map(Math.ceil));
    });

    test("a single-building scene keeps the veil with the map's pose: no vignette rings the building", () => {
      const single = sceneOf({ n: 1, light: "day", quality: "standard", day: 1 }, ["barn", 3]);
      expect(single.layers.ambiance.find((e) => e.configId === "veil")?.pose).not.toEqual(
        single.bounds,
      );
      const veil = single.layers.ambiance.find((e) => e.configId === "veil");
      // the reference is the same scene drawn on the veil's frame
      const [a, b] = [render(single), render({ ...single, bounds: veil?.pose ?? single.bounds })];
      const [dx, dy] = [
        single.bounds.x - (veil?.pose.x ?? 0),
        single.bounds.y - (veil?.pose.y ?? 0),
      ];
      for (const [x, y] of [
        [0, 0],
        [a.w - 1, a.h - 1],
      ] as const)
        expect(at(a, x, y)).toEqual(at(b, x + Math.round(dx), y + Math.round(dy)));
    });
  });
});
