/** @jest-environment node */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { baselineArgs, compare, DIFF_LIMIT, decodePng, encodePng } from "@/tools/engine/diff";
import { run } from "@/tools/engine/run";

// Fixtures are 100x50 greys (128..130). patch-de10: first 10 px (0.2 %) lifted by 26, a ΔE76 of about 10.
// patch-de1: first 250 px (5 %) lifted by 3, a ΔE76 of about 1.2.
const FIX = path.resolve("__tests__/fixtures/engine/diff");
const fix = (name: string) => fs.readFileSync(path.join(FIX, `${name}.png`));
const raster = (name: string) => decodePng(fix(name));

let tmp: string;
let baselines: string;
let fake: string;
const saved = { pw: process.env.ATELIER_PLAYWRIGHT, cache: process.env.ENGINE_CACHE };
beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "diff-"));
  const exe = path.join(tmp, "chrome");
  fs.writeFileSync(exe, "");
  fake = path.join(tmp, "pw");
  fs.mkdirSync(fake);
  fs.writeFileSync(
    path.join(fake, "index.js"),
    `module.exports = { chromium: { executablePath: () => ${JSON.stringify(exe)} } };`,
  );
  process.env.ATELIER_PLAYWRIGHT = fake;
  process.env.ENGINE_CACHE = path.join(tmp, "cache");
  baselines = path.join(tmp, "baselines");
  fs.mkdirSync(baselines);
});
afterEach(() => {
  for (const [k, v] of [
    ["ATELIER_PLAYWRIGHT", saved.pw],
    ["ENGINE_CACHE", saved.cache],
  ] as const) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  fs.rmSync(tmp, { recursive: true, force: true });
});

/** The fake atelier writes `capture` (a fixture name) at --file, or returns `status` without writing. */
const call = (argv: string[], capture = "base", status: number | null = 0, dir = baselines) => {
  const atelier = jest.fn((args: readonly string[]) => {
    const file = args[args.indexOf("--file") + 1];
    if (status === 0 && file) fs.writeFileSync(file, fix(capture));
    return status;
  });
  return { result: run(argv, { atelier, baselines: dir }), atelier };
};
const seed = (name = "level-6-night.png", from = "base") =>
  fs.writeFileSync(path.join(baselines, name), fix(from));
type Body = {
  ok: boolean;
  skipped?: string;
  hint?: string;
  images: { file: string; changedShare: number; diffImage: string }[];
  errors?: { path: string; expected: string; found: string }[];
};
const body = (stdout: string) => JSON.parse(stdout) as Body;

describe("engine diff: png codec", () => {
  test("encodePng then decodePng returns the same RGBA raster", () => {
    const r = raster("patch-de10");
    expect(r.w).toBe(100);
    expect(r.h).toBe(50);
    const back = decodePng(encodePng(r));
    expect({ w: back.w, h: back.h }).toEqual({ w: 100, h: 50 });
    expect(Array.from(back.data)).toEqual(Array.from(r.data));
  });

  test("decodePng reads the first pixels of a fixture", () => {
    expect(Array.from(raster("base").data.slice(0, 8))).toEqual([
      128, 128, 128, 255, 129, 129, 129, 255,
    ]);
  });
});

describe("engine diff: compare", () => {
  test("identical images change nothing", () => {
    expect(compare(raster("base"), raster("same")).changedShare).toBe(0);
  });

  test("10 px at ΔE 10 is a share of 0.002, over the limit", () => {
    const { changedShare, diff } = compare(raster("base"), raster("patch-de10"));
    expect(changedShare).toBe(0.002);
    expect(changedShare).toBeGreaterThan(DIFF_LIMIT);
    expect({ w: diff.w, h: diff.h }).toEqual({ w: 100, h: 50 });
  });

  test("250 px at ΔE 1 is below the ΔE 2 threshold and changes nothing", () => {
    expect(compare(raster("base"), raster("patch-de1")).changedShare).toBe(0);
    expect(DIFF_LIMIT).toBe(0.001);
  });

  test("different sizes are a share of 1", () => {
    const small: ReturnType<typeof decodePng> = { w: 10, h: 10, data: new Uint8Array(400) };
    const { changedShare, diff } = compare(raster("base"), small);
    expect(changedShare).toBe(1);
    expect({ w: diff.w, h: diff.h }).toEqual({ w: 100, h: 50 });
  });
});

describe("engine diff: baselineArgs", () => {
  test("maps a level and light", () => {
    expect(baselineArgs("level-6-night.png")).toEqual([
      "--map",
      "--level",
      "6",
      "--light",
      "night",
    ]);
  });

  // No --light: the dev route lets ambiance win over the clock, so a timed baseline is day-only at that time.
  test("a timed baseline is day-only at that time, with no --light", () => {
    expect(baselineArgs("level-3-day-2300.png")).toEqual([
      "--map",
      "--level",
      "3",
      "--day-only",
      "--at",
      "23:00",
    ]);
  });

  test("any other name is null", () => {
    expect(
      [
        "forge.png",
        "level-6.png",
        "level-6-dusk.png",
        "level-6-night.jpg",
        "level-6-night-2300.png",
      ].map(baselineArgs),
    ).toEqual([null, null, null, null, null]);
  });
});

describe("engine diff: run", () => {
  test("an identical capture passes with a share of 0 and a decodable diff image", () => {
    seed();
    const { result, atelier } = call(["diff", "--json"], "same");
    expect(result.code).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout.endsWith("\n")).toBe(true);
    const b = body(result.stdout);
    const diffImage = path.join(
      process.env.ENGINE_CACHE ?? "",
      "engine-diff",
      "level-6-night.diff.png",
    );
    expect(b).toEqual({
      ok: true,
      images: [{ file: "level-6-night.png", changedShare: 0, diffImage }],
    });
    const d = decodePng(fs.readFileSync(diffImage));
    expect({ w: d.w, h: d.h }).toEqual({ w: 100, h: 50 });
    expect(atelier).toHaveBeenCalledTimes(1);
  });

  test("the atelier gets the translated render argv of the baseline", () => {
    seed();
    const { atelier } = call(["diff", "--json"], "same");
    const cache = path.join(process.env.ENGINE_CACHE ?? "", "engine-diff");
    expect(atelier.mock.calls).toEqual([
      [
        [
          "render",
          "--tier",
          "6",
          "--light",
          "nuit",
          "--file",
          path.join(cache, "level-6-night.png"),
        ],
      ],
    ]);
  });

  test("10 px at ΔE 10 fails with exit 1 and a share of 0.002", () => {
    seed();
    const { result } = call(["diff", "--json"], "patch-de10");
    expect(result.code).toBe(1);
    const b = body(result.stdout);
    expect(b.ok).toBe(false);
    expect(b.images.map((i) => [i.file, i.changedShare])).toEqual([["level-6-night.png", 0.002]]);
  });

  test("250 px at ΔE 1 passes", () => {
    seed();
    const { result } = call(["diff", "--json"], "patch-de1");
    expect(result.code).toBe(0);
    expect(body(result.stdout).images.map((i) => i.changedShare)).toEqual([0]);
  });

  test("the atelier is called once per baseline, sorted, with --keep passed on", () => {
    seed("level-6-night.png");
    seed("level-3-day-2300.png");
    const { atelier } = call(["diff", "--keep", "--json"]);
    const cache = path.join(process.env.ENGINE_CACHE ?? "", "engine-diff");
    expect(atelier.mock.calls).toEqual([
      [
        [
          "render",
          "--tier",
          "3",
          "--at",
          "23:00",
          "--day-only",
          "--keep",
          "--file",
          path.join(cache, "level-3-day-2300.png"),
        ],
      ],
      [
        [
          "render",
          "--tier",
          "6",
          "--light",
          "nuit",
          "--keep",
          "--file",
          path.join(cache, "level-6-night.png"),
        ],
      ],
    ]);
  });

  test("an empty or missing baselines folder is exit 1, never 0, and says how to make one", () => {
    const empty = call(["diff", "--json"]);
    expect(empty.result.code).toBe(1);
    expect(body(empty.result.stdout)).toMatchObject({ ok: false, images: [] });
    const missing = call(["diff", "--json"], "base", 0, path.join(tmp, "nope"));
    expect(missing.result.code).toBe(1);
    const b = body(missing.result.stdout);
    expect(b).toMatchObject({ ok: false, images: [] });
    expect(b.errors?.[0]?.found).toBe("none");
    expect(b.hint).toContain("render --map");
    expect(missing.atelier).not.toHaveBeenCalled();
  });

  test("no browser is exit 3 with a skipped reason, checked before the baselines", () => {
    process.env.ATELIER_PLAYWRIGHT = "/nonexistent";
    const { result, atelier } = call(["diff", "--json"], "base", 0, path.join(tmp, "nope"));
    expect(result.code).toBe(3);
    const b = body(result.stdout);
    expect(b.ok).toBe(false);
    expect(b.skipped?.startsWith("no browser")).toBe(true);
    expect(atelier).not.toHaveBeenCalled();
  });

  test("an atelier exit 3 is exit 3", () => {
    seed();
    expect(call(["diff", "--json"], "base", 3).result.code).toBe(3);
  });

  test("an atelier exit 1 is exit 1", () => {
    seed();
    expect(call(["diff", "--json"], "base", 1).result.code).toBe(1);
  });

  test("an atelier exit 0 that wrote no capture is exit 1", () => {
    seed();
    expect(run(["diff", "--json"], { atelier: () => 0, baselines }).code).toBe(1);
  });

  test("a baseline name the mapping rejects is exit 1 naming it, and the atelier skips it", () => {
    seed("forge.png");
    const { result, atelier } = call(["diff", "--json"]);
    expect(result.code).toBe(1);
    const b = body(result.stdout);
    expect(b.ok).toBe(false);
    expect(b.errors?.map((e) => e.path)).toEqual(["forge.png"]);
    expect(atelier).not.toHaveBeenCalled();
  });

  test("--update rewrites the baseline with the capture, and without it the baseline is untouched", () => {
    seed();
    const file = path.join(baselines, "level-6-night.png");
    const before = fs.readFileSync(file);
    expect(call(["diff", "--json"], "patch-de10").result.code).toBe(1);
    expect(fs.readFileSync(file).equals(before)).toBe(true);
    const { result } = call(["diff", "--update", "--json"], "patch-de10");
    expect(result.code).toBe(0);
    expect(body(result.stdout).ok).toBe(true);
    expect(fs.readFileSync(file).equals(fix("patch-de10"))).toBe(true);
  });

  test("an unknown flag is exit 2 and the atelier is not called", () => {
    seed();
    const { result, atelier } = call(["diff", "--bogus", "--json"]);
    expect(result.code).toBe(2);
    expect(body(result.stdout).errors).toEqual([
      { path: "flag", expected: "--json | --keep | --update", found: "--bogus" },
    ]);
    assert(atelier.mock.calls.length === 0);
  });
});

// Synthetic rasters: greys only, so the ΔE76 is the difference of L*. L* of grey 100 is about 42.4;
// 104 is ΔE about 1.6 away (not counted), 105 about 2.04 away (counted).
const grey = (n: number, v: number) => ({
  w: n,
  h: 1,
  data: Uint8Array.from({ length: n * 4 }, (_, i) => (i % 4 === 3 ? 255 : v)),
});
const withPixels = (r: ReturnType<typeof grey>, count: number, v: number) => {
  for (let i = 0; i < count; i++) r.data.set([v, v, v, 255], i * 4);
  return r;
};
/** run diff on one baseline and one capture, both built here with encodePng. */
const runRasters = (base: ReturnType<typeof grey>, next: ReturnType<typeof grey>) => {
  fs.writeFileSync(path.join(baselines, "level-6-night.png"), encodePng(base));
  const atelier = (args: readonly string[]) => {
    fs.writeFileSync(String(args[args.indexOf("--file") + 1]), encodePng(next));
    return 0;
  };
  return run(["diff", "--json"], { atelier, baselines });
};

describe("engine diff: thresholds on synthetic rasters", () => {
  test("a grey pair just over ΔE 2 is counted and a pair just under is not", () => {
    expect(compare(grey(10, 100), grey(10, 105)).changedShare).toBe(1);
    expect(compare(grey(10, 100), grey(10, 104)).changedShare).toBe(0);
  });

  test("exactly 0.1 % of pixels changed at ΔE 23.5 (grey 100 to 160) passes", () => {
    const result = runRasters(grey(1000, 100), withPixels(grey(1000, 100), 1, 160));
    expect(result.code).toBe(0);
    expect(body(result.stdout).images.map((i) => i.changedShare)).toEqual([0.001]);
  });

  test("0.15 % of pixels changed at ΔE 23.5 (grey 100 to 160) fails", () => {
    const result = runRasters(grey(2000, 100), withPixels(grey(2000, 100), 3, 160));
    expect(result.code).toBe(1);
    expect(body(result.stdout).images.map((i) => i.changedShare)).toEqual([0.0015]);
  });
});

describe("engine diff: decoding", () => {
  // rgb.png is colour type 2, written by pngjs with adaptive filtering: its scanlines use filter types 0 to 4.
  // rgb.rgba is pngjs's own decode of it (64x48 RGBA, 12288 bytes).
  test("decodePng of an RGB PNG with every filter type equals the pngjs decode", () => {
    const r = raster("rgb");
    expect({ w: r.w, h: r.h }).toEqual({ w: 64, h: 48 });
    expect(Array.from(r.data)).toEqual(Array.from(fs.readFileSync(path.join(FIX, "rgb.rgba"))));
  });

  test.each(["bad-16bit", "bad-palette", "bad-interlaced"])("decodePng throws on %s", (name) => {
    expect(() => decodePng(fix(name))).toThrow();
  });

  test("a baseline that fails to decode is exit 1 naming the file", () => {
    seed("level-6-night.png", "bad-16bit");
    const { result } = call(["diff", "--json"], "base");
    expect(result.code).toBe(1);
    const b = body(result.stdout);
    expect(b.ok).toBe(false);
    expect(b.errors?.map((e) => e.path)).toEqual(["level-6-night.png"]);
  });
});

describe("engine diff: failures", () => {
  test("a bad name beside a good one is exit 1 before any render", () => {
    seed("level-6-night.png");
    seed("x.png");
    const { result, atelier } = call(["diff", "--json"]);
    expect(result.code).toBe(1);
    expect(body(result.stdout).errors?.map((e) => e.path)).toEqual(["x.png"]);
    expect(atelier).not.toHaveBeenCalled();
  });

  test("an atelier failure on the second baseline keeps the first one's image", () => {
    seed("level-3-day-2300.png");
    seed("level-6-night.png");
    let n = 0;
    const atelier = (args: readonly string[]) => {
      n++;
      if (n === 2) return 1;
      fs.writeFileSync(String(args[args.indexOf("--file") + 1]), fix("base"));
      return 0;
    };
    const result = run(["diff", "--json"], { atelier, baselines });
    expect(result.code).toBe(1);
    const b = body(result.stdout);
    expect(b.ok).toBe(false);
    expect(b.images.map((i) => [i.file, i.changedShare])).toEqual([["level-3-day-2300.png", 0]]);
    expect(b.errors?.map((e) => e.path)).toEqual(["atelier"]);
  });

  test("a no-browser exit on the second baseline keeps the first one's image", () => {
    seed("level-3-day-2300.png");
    seed("level-6-night.png");
    let n = 0;
    const atelier = (args: readonly string[]) => {
      n++;
      if (n === 2) return 3;
      fs.writeFileSync(String(args[args.indexOf("--file") + 1]), fix("base"));
      return 0;
    };
    const result = run(["diff", "--json"], { atelier, baselines });
    expect(result.code).toBe(3);
    const b = body(result.stdout);
    expect(b.images.map((i) => i.file)).toEqual(["level-3-day-2300.png"]);
    expect(b.skipped?.startsWith("no browser")).toBe(true);
  });
});
