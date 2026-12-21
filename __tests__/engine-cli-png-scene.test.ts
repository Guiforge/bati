/** @jest-environment node */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import * as content from "@/content/village/generated/index.node";
import * as planModule from "@/src/engine/behaviour/plan";
import { coverOf, frameScene, openingBox } from "@/src/engine/core/camera";
import * as composeModule from "@/src/engine/scene/compose";
import * as pngModule from "@/tools/engine/png";
import { cropTo } from "@/tools/engine/png/crop";
import { APP_BAND, PHONE_AREA } from "@/tools/engine/png/resolve";
import { run } from "@/tools/engine/run";
import { sceneOf } from "@/tools/engine/scene-cmd";

type Ent = { id: string; traits?: { shadow?: unknown[] } };
type PngArg = { scene: { layers: { objects: Ent[] } }; t?: number };

// a zeroed header: run() reads width and height (here 0x0) at byte 16 and 20
const FAKE_PNG = Buffer.alloc(24);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "engine-png-scene-"));
let calls: PngArg[] = [];

beforeEach(() => {
  calls = [];
  jest.spyOn(pngModule, "renderInstalled").mockReturnValue(true);
  jest.spyOn(pngModule, "png").mockImplementation((input) => {
    calls.push(input as unknown as PngArg);
    return FAKE_PNG;
  });
});
afterEach(() => jest.restoreAllMocks());
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

function drawn(...flags: string[]): PngArg {
  const r = run(["png", ...flags, "--out", path.join(tmp, "a.png")]);
  expect(r.code).toBe(0);
  const first = calls[0];
  assert(first);
  return first;
}
const building = (a: PngArg, id: string) => a.scene.layers.objects.find((e) => e.id === id);

describe("png hands the renderer the same scene as the scene command", () => {
  test("the png scene deep-equals the scene command's JSON", () => {
    const sent = drawn("--level", "6", "--light", "night");
    const expected = JSON.parse(run(["scene", "--level", "6", "--light", "night"]).stdout) as {
      bounds: unknown;
      layers: { ambiance: { configId: string; pose: unknown }[] };
    };
    // a map png is the framed cover of the app's map box under its scrims: only the bounds and the veil, sized to that cover as the app sizes it, differ from the scene command
    const scene = sceneOf({ n: 6, light: "night", quality: "standard", day: 1 });
    const c = coverOf(
      frameScene(openingBox(scene), PHONE_AREA, content.mapMeta.zoom, APP_BAND),
      PHONE_AREA,
      scene.bounds,
    );
    // ... snapped outward to whole pixels (scale 1), so the canvas has no unpainted last row or column
    const [x, y] = [Math.floor(c.x), Math.floor(c.y)];
    const bounds = {
      x,
      y,
      w: Math.ceil(c.x + c.w - 1e-6) - x,
      h: Math.ceil(c.y + c.h - 1e-6) - y,
    };
    const ambiance = expected.layers.ambiance.map((e) =>
      e.configId === "veil" ? { ...e, pose: bounds } : e,
    );
    expect(JSON.parse(JSON.stringify(sent.scene))).toEqual({
      ...expected,
      bounds,
      layers: { ...expected.layers, ambiance },
    });
  });

  test("a building of the png scene carries its shadow polygons", () => {
    const forge = building(drawn("--level", "6", "--light", "night"), "building:forge");
    assert(forge);
    expect(forge.traits?.shadow?.length).toBeGreaterThan(0);
  });

  test("the --building path carries the building's shadow polygons too", () => {
    const forge = building(
      drawn("--building", "forge", "--stage", "solid", "--light", "night"),
      "building:forge",
    );
    assert(forge);
    expect(forge.traits?.shadow?.length).toBeGreaterThan(0);
  });

  test("the --building path draws sceneOf's single-building scene, cut to the building", () => {
    const sent = drawn("--building", "forge", "--stage", "solid", "--light", "night");
    const rank = content.buildingOf("forge").ladder.find((l) => l.stage === "solid")?.from.rank;
    assert(rank !== undefined);
    const single = sceneOf({ n: 6, light: "night", quality: "standard", day: 1 }, ["forge", rank]);
    expect(sent.scene).toEqual(cropTo(single, "building:forge", "night", content));
  });
});

describe("png --t", () => {
  test("--t 2500 reaches png() as t: 2500", () => {
    expect(drawn("--level", "6", "--light", "night", "--t", "2500").t).toBe(2500);
  });

  test("without --t png() gets t: 0", () => {
    expect(drawn("--level", "6", "--light", "night").t).toBe(0);
  });
});

describe("png --band", () => {
  // day 9 is nobody else's: appWave caches its plans by key
  test("the scene is composed and the wave planned for the band, as the app does, not for the day's", () => {
    const composed = jest.spyOn(composeModule, "composeScene");
    const planned = jest.spyOn(planModule, "planWave");
    drawn("--level", "6", "--light", "day", "--day", "9", "--band", "dusk");
    expect(new Set(composed.mock.calls.map(([input]) => input.band))).toEqual(new Set(["dusk"]));
    expect(new Set(planned.mock.calls.map(([input]) => input.band))).toEqual(new Set(["dusk"]));
  });
});
