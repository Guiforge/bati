/** @jest-environment node */
import { rawColors } from "@/constants/rawColors";
import { groundAt } from "@/content/village/generated/ground";
import { DOOR_GLOW, FIREFLY_DOT } from "@/src/engine/lighting/lights";
import { LAYERS } from "@/src/engine/scene/kinds";
import type { Scene } from "@/src/engine/scene/types";
import { drawScene, type PngInput } from "@/tools/engine/png/draw";
import { appWave, levelOfGround, lightsAt } from "@/tools/engine/png/lights";
import { maxBases, sceneOf } from "@/tools/engine/scene-cmd";

// 50b1e1f2d: appWave plans on a max hero's bases, so the scene its lights are read on does too
const night = (n: number) =>
  sceneOf({ n, light: "night", quality: "standard", day: 1, bases: maxBases(n) });
const LUEUR = [0xf0, 0xa8, 0x48];
const pixel = (r: { w: number; data: Uint8Array }, x: number, y: number) => {
  const i = (Math.floor(y) * r.w + Math.floor(x)) * 4;
  return [0, 1, 2, 3].map((k) => r.data[i + k] ?? -1);
};
const isLueur = (p: number[]) =>
  p[3] === 255 && LUEUR.every((c, k) => Math.abs((p[k] ?? 0) - c) <= 24);

// The door stops move with each walker, layout and trader lot (bisected 2026-12-04 from 50b1e1f2d: first
// 3c4251db2, walkers off the campfire's back, then most lots after it), so they are pinned as measured on 2026-12-04
// and the pixel test below reads its centres from the plan. Before: 6 windmill (-168, -48), grove (96, -36), forge
// (144, 276); 12 windmill (-168, -48), grove (96, -36). A stop's point is its feet, the lantern sits DOOR_GLOW.at from it
const DOORS: Record<number, [string, number, number][]> = {
  6: [
    ["building:windmill/door", -144, -36],
    ["building:druid_grove/door", 120, -48],
  ],
  // G8L-49: walkers are capped by quality.json walkersPerWave (standard 3)
  12: [
    ["building:champion_arena/door", 24, -120],
    // 2026-12-28: farm (-216, 72) before, the shared places of the movement lot (trade.json sharedPlaces)
    ["building:well/door", 0, 228],
    ["building:armory/door", 192, 300],
  ],
};
// wave 6: none since G8L-19c (WOW rule 2: a flier with no painting was a code-drawn dot); the grove's two before, at
// (144, -84) and (168, -96)
const FIREFLIES: [string, number, number][] = [];

describe("night lights", () => {
  test("the glow and firefly geometry is the shared one", () => {
    expect([DOOR_GLOW, FIREFLY_DOT]).toEqual([
      // G8L-19 (A6): a lantern at hand height beside the feet, not a disc under them
      { size: 4, blur: 8, spread: 2, at: [5, -11] },
      // G8L-06: a speck, not the orange orbs the judges saw over the grove
      { size: 3, blur: 4, spread: 1 },
    ]);
  });

  test.each([6, 12])(
    "level %i at t 0: the current door stops' first points, then the fireflies",
    (n) => {
      // the building effects (G8L-19) are their own suites' business: doors and fireflies here
      const got = lightsAt(night(n), appWave(n, "night"), "night", 0).filter(
        (l) => l.kind !== "effect",
      );
      const door = (id: string, x: number, y: number) => ({
        id,
        kind: "door",
        host: id.replace("/door", ""),
        x: x + DOOR_GLOW.at[0],
        y: y + DOOR_GLOW.at[1],
        size: DOOR_GLOW.size,
        blur: DOOR_GLOW.blur,
        spread: DOOR_GLOW.spread,
      });
      expect(got).toEqual([
        ...(DOORS[n] ?? []).map(([id, x, y]) => door(id, x, y)),
        ...FIREFLIES.map(([id, x, y]) => ({
          id,
          kind: "firefly",
          host: null,
          x,
          y,
          ...FIREFLY_DOT,
        })),
      ]);
    },
  );

  test.each([6, 12])(
    "level %i drawn at night with its wave: an isoLueur pixel at every light centre, none without the plan",
    (n) => {
      const scene = night(n);
      const input: PngInput = { light: "night", ground: [], scene, ambiance: null, t: 0 };
      const withPlan = drawScene({ ...input, plan: appWave(n, "night") }, () => null);
      const without = drawScene(input, () => null);
      const centres = lightsAt(scene, appWave(n, "night"), "night", 0)
        .filter((l) => l.kind !== "effect")
        .map(({ id, x, y }) => ({ id, x: x - scene.bounds.x, y: y - scene.bounds.y }));
      expect(centres.length).toBeGreaterThan(0);
      expect(centres.map((c) => [c.id, isLueur(pixel(withPlan, c.x, c.y))])).toEqual(
        centres.map((c) => [c.id, true]),
      );
      expect(centres.map((c) => [c.id, isLueur(pixel(without, c.x, c.y))])).toEqual(
        centres.map((c) => [c.id, false]),
      );
    },
  );

  // The CSS shadow is the spread disc (radius R) convolved with a 2D gaussian (sigma = blur / 2), integrated numerically.
  test("a firefly's box shadow is the blurred spread disc: 0.388 at R - 0.5, 0.137 at R + sigma - 0.5, nothing past R + 3 sigma + 1", () => {
    const plan = {
      wave: 0,
      startMs: 0,
      party: false,
      walkers: [],
      ends: {},
      effectsOn: [],
      actors: [
        {
          id: "air:fireflies@0,0",
          kind: "air",
          configId: "fireflies",
          steps: [],
          segments: [
            {
              state: "walk",
              from: [0.5, 0.5],
              to: [0.5, 0.5],
              t0: 0,
              durationMs: 1000,
              rank: null,
              rankFrom: 0,
            },
          ],
        },
      ],
    } as unknown as PngInput["plan"];
    const scene = {
      layers: Object.fromEntries(LAYERS.map((l) => [l, []])),
      occupancy: { origin: [0, 0], size: [0, 0], data: new Uint8Array(0) },
      bounds: { x: -40, y: -40, w: 80, h: 80 },
    } as unknown as Scene;
    const r = drawScene({ light: "night", ground: [], scene, plan, ambiance: null }, () => null);
    const R = FIREFLY_DOT.size / 2 + FIREFLY_DOT.spread;
    const sigma = FIREFLY_DOT.blur / 2;
    expect(pixel(r, 40, 40)).toEqual([...LUEUR, 255]);
    // R 2.5, sigma 2 (G8L-06): pixel x's centre is x - 40 from the light's, so 42 and 44 sit at d = R - 0.5 and
    // R + sigma - 0.5, where the disc convolved with the Gaussian is 0.388 and 0.137 (numeric integral)
    expect(Math.abs((pixel(r, 42, 40)[3] ?? 0) - 99)).toBeLessThanOrEqual(4);
    expect(Math.abs((pixel(r, 44, 40)[3] ?? 0) - 35)).toBeLessThanOrEqual(4);
    expect(pixel(r, 40 + Math.ceil(R + 3 * sigma + 1), 40)[3]).toBe(0);
    expect(rawColors.isoLueur.toLowerCase()).toBe("#f0a848");
  });

  test("levelOfGround finds the level whose ground this is, else null", () => {
    expect([levelOfGround(groundAt(6).tiles), levelOfGround(groundAt(12).tiles)]).toEqual([6, 12]);
    expect(levelOfGround([])).toBeNull();
  });

  test("by day the app wave has no door glow", () => {
    const day = sceneOf({ n: 12, light: "day", quality: "standard", day: 1, bases: maxBases(12) });
    expect(lightsAt(day, appWave(12, "day"), "day", 0).filter((l) => l.kind === "door")).toEqual(
      [],
    );
  });
});
