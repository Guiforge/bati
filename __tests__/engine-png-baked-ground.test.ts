/** @jest-environment node */

// G7-05: png draws the ground from the scene's baked tile entities. PngInput.level names the village level for the
// wave (no vector ground to name it), and `run png` passes no vector ground.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { GROUND_RASTER } from "@/src/engine/scene/ground";
import type { Raster } from "@/tools/engine/png/draw";
import { png as pngMock, renderInstalled } from "@/tools/engine/png/index";
import { appWave } from "@/tools/engine/png/lights";
import { run } from "@/tools/engine/run";
import { sceneOf } from "@/tools/engine/scene-cmd";

// Bakes and decodes PNGs, which CI runs once the render libraries are installed.
jest.setTimeout(60_000);

jest.mock("@/tools/engine/png/index", () => {
  const actual = jest.requireActual("@/tools/engine/png/index");
  return { ...actual, png: jest.fn(actual.png) };
});
const realPng = (jest.requireActual("@/tools/engine/png/index") as { png: typeof pngMock }).png;

// CI does not run `npm run render:setup`: these run wherever the renderer is installed and show as skipped elsewhere.
const withRender = renderInstalled() ? test : test.skip;
const whereRendered = renderInstalled() ? test : test.skip;

describe("png, the level of a ground with no vector tiles", () => {
  const night = () => sceneOf({ n: 6, light: "night", quality: "standard", day: 1 });
  const drawn = (over: Record<string, unknown>) => {
    const scene = night();
    let out: Raster | undefined;
    realPng(
      { light: "night", ground: [], scene, ambiance: null, t: 0, ...over },
      { after: (r) => (out = r) },
    );
    return { scene, out };
  };
  const bytes = (over: Record<string, unknown>) => {
    const { out } = drawn(over);
    if (!out) throw new Error("png drew nothing");
    return Buffer.from(out.data);
  };

  // The forge door's pixel is under the armory and castle_wall bodies once the art draws (engine-png-lights draws no
  // image), so the wave is read from the whole picture: with the plan it differs from the picture without one.
  withRender(
    "level 6 with no vector ground plans the app wave: its lights change the picture",
    () => {
      expect(night().layers.ground.filter((e) => e.configId === GROUND_RASTER).length).toBe(15);
      expect(bytes({ level: 6 }).equals(bytes({ level: 6, plan: null }))).toBe(false);
    },
  );

  withRender("the level gives the same picture as the wave of that level given by hand", () => {
    expect(bytes({ level: 6 }).equals(bytes({ plan: appWave(6, "night") }))).toBe(true);
  });

  whereRendered("with no level and no vector ground there is no plan, as before", () => {
    expect(bytes({}).equals(bytes({ plan: null }))).toBe(true);
  });
});

describe("run png of a map", () => {
  const tmp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), "png-baked-")), "x.png");
  const call = (args: string[]) => {
    const fake = jest.mocked(pngMock);
    fake.mockClear();
    fake.mockImplementationOnce(() => Buffer.alloc(32));
    const r = run(["png", ...args, "--out", tmp(), "--json"]);
    return { r, input: fake.mock.calls[0]?.[0] };
  };

  withRender("a level passes no vector ground, stream or roads, its level and the floor", () => {
    const { r, input } = call(["--level", "6", "--light", "night"]);
    expect(r.code).toBe(0);
    expect(input).toMatchObject({ light: "night", ground: [], stream: [], roads: [], level: 6 });
    expect(typeof input?.floor?.colour).toBe("string");
    expect(input?.floor?.colour).not.toBe("");
    // the ground it draws is the scene's own: the baked tile entities
    expect(input?.scene.layers.ground.filter((e) => e.configId === GROUND_RASTER).length).toBe(15);
  });

  withRender("a crop of a building keeps the level and passes no vector ground", () => {
    const { r, input } = call(["--level", "12", "--light", "day", "--crop", "building:forge"]);
    expect(r.code).toBe(0);
    expect(input).toMatchObject({ light: "day", ground: [], stream: [], roads: [], level: 12 });
    expect(input?.scene.layers.ground.filter((e) => e.configId === GROUND_RASTER).length).toBe(15);
  });
});
