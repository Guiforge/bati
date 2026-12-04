/** @jest-environment node */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import * as content from "@/content/village/generated/index.node";
import { maxLevel } from "@/src/engine/scene/square";
import { browserMissing, exitOf, playwrightDir, spawnAtelier } from "@/tools/engine/atelier";
import { run } from "@/tools/engine/run";

const ladder = content.buildingOf("forge").ladder as { stage: string; from: { rank: number } }[];
const grandRank = String(ladder.find((l) => l.stage === "grand")?.from.rank);
const allRanks = ladder.map((l) => String(l.from.rank)).join(",");

let tmp: string;
let fake: string; // a Playwright whose Chromium exists
let saved: string | undefined;
beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "render-"));
  const exe = path.join(tmp, "chrome");
  fs.writeFileSync(exe, "");
  fake = path.join(tmp, "pw");
  fs.mkdirSync(fake);
  fs.writeFileSync(
    path.join(fake, "index.js"),
    `module.exports = { chromium: { executablePath: () => ${JSON.stringify(exe)} } };`,
  );
  saved = process.env.ATELIER_PLAYWRIGHT;
  process.env.ATELIER_PLAYWRIGHT = fake;
});
afterEach(() => {
  if (saved === undefined) delete process.env.ATELIER_PLAYWRIGHT;
  else process.env.ATELIER_PLAYWRIGHT = saved;
  fs.rmSync(tmp, { recursive: true, force: true });
});

const call = (argv: string[], status: number | null = 0, write = true) => {
  const atelier = jest.fn((args: readonly string[]) => {
    const file = args[args.indexOf("--file") + 1];
    if (write && status === 0 && file) fs.writeFileSync(file, "png");
    return status;
  });
  return { result: run(argv, { atelier }), atelier };
};
const out = () => path.join(tmp, "x.png");

describe("engine render and sheet: the flag mapping", () => {
  test("render --map maps level, night, t and out to the atelier argv", () => {
    const { result, atelier } = call([
      "render",
      "--map",
      "--level",
      "6",
      "--light",
      "night",
      "--t",
      "2500",
      "--out",
      out(),
    ]);
    expect(atelier.mock.calls).toEqual([
      [["render", "--tier", "6", "--light", "nuit", "--t", "2500", "--file", path.resolve(out())]],
    ]);
    expect(result).toEqual({
      code: 0,
      stdout: `${JSON.stringify({ ok: true, out: out() })}\n`,
      stderr: "",
    });
  });

  test("--light day is jour and no --light passes none", () => {
    expect(
      call(["render", "--map", "--level", "3", "--light", "day", "--out", out()]).atelier.mock
        .calls,
    ).toEqual([[["render", "--tier", "3", "--light", "jour", "--file", path.resolve(out())]]]);
    expect(call(["render", "--map", "--level", "3", "--out", out()]).atelier.mock.calls).toEqual([
      [["render", "--tier", "3", "--file", path.resolve(out())]],
    ]);
  });

  // --day-only with --light is bad input (the light wins over jourseul in the dev route), so the order is pinned in two calls.
  test("the mapped argv is ordered command, target, light, t, at, day-only, keep, file", () => {
    const { atelier } = call([
      "render",
      "--keep",
      "--day-only",
      "--at",
      "23:00",
      "--t",
      "10",
      "--level",
      "2",
      "--map",
      "--out",
      out(),
    ]);
    expect(atelier.mock.calls).toEqual([
      [
        [
          "render",
          "--tier",
          "2",
          "--t",
          "10",
          "--at",
          "23:00",
          "--day-only",
          "--keep",
          "--file",
          path.resolve(out()),
        ],
      ],
    ]);
    const lit = call([
      "render",
      "--keep",
      "--at",
      "23:00",
      "--t",
      "10",
      "--light",
      "night",
      "--level",
      "2",
      "--map",
      "--out",
      out(),
    ]).atelier;
    expect(lit.mock.calls).toEqual([
      [
        [
          "render",
          "--tier",
          "2",
          "--light",
          "nuit",
          "--t",
          "10",
          "--at",
          "23:00",
          "--keep",
          "--file",
          path.resolve(out()),
        ],
      ],
    ]);
  });

  test("render --building maps the rank of the stage", () => {
    const { atelier } = call([
      "render",
      "--building",
      "forge",
      "--stage",
      "grand",
      "--light",
      "night",
      "--t",
      "2500",
      "--out",
      out(),
    ]);
    expect(atelier.mock.calls).toEqual([
      [
        [
          "render",
          "--bld",
          "forge",
          "--rang",
          grandRank,
          "--light",
          "nuit",
          "--t",
          "2500",
          "--file",
          path.resolve(out()),
        ],
      ],
    ]);
  });

  test("sheet maps every rank, day and night", () => {
    expect(call(["sheet", "forge", "--out", out()]).atelier.mock.calls).toEqual([
      [
        [
          "sheet",
          "forge",
          "--light",
          "jour,nuit",
          "--rangs",
          allRanks,
          "--file",
          path.resolve(out()),
        ],
      ],
    ]);
    expect(call(["sheet", "forge", "--keep", "--out", out()]).atelier.mock.calls).toEqual([
      [
        [
          "sheet",
          "forge",
          "--light",
          "jour,nuit",
          "--rangs",
          allRanks,
          "--keep",
          "--file",
          path.resolve(out()),
        ],
      ],
    ]);
  });
});

describe("engine render and sheet: results", () => {
  const argv = () => ["render", "--map", "--level", "6", "--out", out()];

  test("atelier exit 3 is 3, 2 is 1, a signal is 1", () => {
    expect(call(argv(), 3).result.code).toBe(3);
    expect(call(argv(), 2).result.code).toBe(1);
    expect(call(argv(), null).result.code).toBe(1);
  });

  test("no Playwright is exit 3 skipped and the atelier is never called", () => {
    process.env.ATELIER_PLAYWRIGHT = "/nonexistent";
    const { result, atelier } = call(argv());
    expect(result).toEqual({
      code: 3,
      stdout: `${JSON.stringify({ ok: false, skipped: "no browser: no Playwright at /nonexistent" })}\n`,
      stderr: "",
    });
    expect(atelier).not.toHaveBeenCalled();
  });

  test("a Playwright with no Chromium on disk is skipped with the path", () => {
    const gone = path.join(tmp, "missing-chrome");
    fs.writeFileSync(
      path.join(fake, "index.js"),
      `module.exports = { chromium: { executablePath: () => ${JSON.stringify(gone)} } };`,
    );
    const { result, atelier } = call(argv());
    expect(result.code).toBe(3);
    expect(result.stdout).toBe(
      `${JSON.stringify({ ok: false, skipped: `no browser: no Chromium at ${gone}` })}\n`,
    );
    expect(atelier).not.toHaveBeenCalled();
  });

  test("the parent folder of --out is created before spawning", () => {
    const deep = path.join(tmp, "a", "b", "x.png");
    let existed = false;
    const atelier = (_a: readonly string[]) => {
      existed = fs.existsSync(path.dirname(deep));
      return 0;
    };
    run(["render", "--map", "--level", "6", "--out", deep], { atelier });
    expect(existed).toBe(true);
  });
});

describe("engine render and sheet: bad input is exit 2 and never reaches the atelier", () => {
  const cases: [string, string[], string][] = [
    ["neither --map nor --building", ["render", "--level", "6"], "map"],
    [
      "both --map and --building",
      ["render", "--map", "--building", "forge", "--stage", "grand", "--level", "6"],
      "map",
    ],
    ["--map without --level", ["render", "--map"], "level"],
    ["level 0", ["render", "--map", "--level", "0"], "level"],
    [
      `level ${maxLevel(content) + 1}`,
      ["render", "--map", "--level", String(maxLevel(content) + 1)],
      "level",
    ],
    ["level x", ["render", "--map", "--level", "x"], "level"],
    ["unknown building", ["render", "--building", "nosuch", "--stage", "grand"], "building"],
    ["unknown stage", ["render", "--building", "forge", "--stage", "nosuch"], "stage"],
    ["light dusk", ["render", "--map", "--level", "6", "--light", "dusk"], "light"],
    ["negative t", ["render", "--map", "--level", "6", "--t", "-1"], "t"],
    ["at 25:00", ["render", "--map", "--level", "6", "--at", "25:00"], "at"],
    ["at 7:00", ["render", "--map", "--level", "6", "--at", "7:00"], "at"],
    ["sheet with no id", ["sheet"], "building"],
    ["sheet of an unknown id", ["sheet", "nosuch"], "building"],
  ];
  test.each(cases)("%s", (_name, argv, field) => {
    const withOut =
      argv[0] === "render" || argv[0] === "sheet" ? [...argv, "--out", out(), "--json"] : argv;
    const { result, atelier } = call(withOut);
    expect(result.code).toBe(2);
    const body = JSON.parse(result.stdout) as { ok: boolean; errors: { path: string }[] };
    expect(body.ok).toBe(false);
    expect(body.errors.map((e) => e.path)).toEqual([field]);
    expect(atelier).not.toHaveBeenCalled();
  });

  test("an unknown flag is a bad flag", () => {
    const { result, atelier } = call([
      "render",
      "--map",
      "--level",
      "6",
      "--bogus",
      "1",
      "--out",
      out(),
    ]);
    expect(result.code).toBe(2);
    expect(JSON.parse(result.stdout).errors[0].path).toBe("flag");
    expect(atelier).not.toHaveBeenCalled();
  });

  test("a missing --out is a bad out", () => {
    const { result, atelier } = call(["render", "--map", "--level", "6", "--json"]);
    expect(result.code).toBe(2);
    expect(JSON.parse(result.stdout).errors.map((e: { path: string }) => e.path)).toEqual(["out"]);
    expect(atelier).not.toHaveBeenCalled();
  });
});

describe("engine atelier bridge", () => {
  test("exitOf keeps 0 and 3 and folds the rest into 1", () => {
    expect([0, 3, 2, 1, null].map(exitOf)).toEqual([0, 3, 1, 1, 1]);
  });

  test("playwrightDir reads ATELIER_PLAYWRIGHT, else the tools/atelier module", () => {
    expect(playwrightDir({ NODE_ENV: "test", ATELIER_PLAYWRIGHT: "/x/y" })).toBe("/x/y");
    expect(playwrightDir({ NODE_ENV: "test" })).toBe(
      path.resolve("tools/atelier/node_modules/playwright-core"),
    );
  });

  test("browserMissing is null for a fake with a Chromium and names the reason otherwise", () => {
    expect(browserMissing(fake)).toBeNull();
    expect(browserMissing("/nonexistent")).toBe("no Playwright at /nonexistent");
  });

  test("spawnAtelier returns the child's exit status", () => {
    const three = path.join(tmp, "three.js");
    const zero = path.join(tmp, "zero.js");
    fs.writeFileSync(three, "process.exit(3)");
    fs.writeFileSync(zero, "process.exit(0)");
    expect([spawnAtelier(["a"], three), spawnAtelier(["a"], zero)]).toEqual([3, 0]);
  });
});

describe("engine render and sheet: audit round 1", () => {
  const map = () => ["render", "--map", "--level", "6", "--out", out(), "--json"];

  test("a failed atelier run reports the exit status under --json", () => {
    expect(call(map(), 2).result).toEqual({
      code: 1,
      stdout: '{"ok":false,"errors":[{"path":"atelier","expected":"exit 0","found":"2"}]}\n',
      stderr: "",
    });
    expect(call(map(), null).result.stdout).toBe(
      '{"ok":false,"errors":[{"path":"atelier","expected":"exit 0","found":"null"}]}\n',
    );
  });

  test("an atelier exit 0 that wrote nothing at --out is code 1", () => {
    expect(call(map(), 0, false).result).toEqual({
      code: 1,
      stdout: `${JSON.stringify({ ok: false, errors: [{ path: "out", expected: "a capture written by the atelier", found: out() }] })}\n`,
      stderr: "",
    });
  });

  test("a capture left at --out by an earlier run is removed before the atelier runs", () => {
    fs.writeFileSync(out(), "old");
    expect(call(map(), 0, false).result.code).toBe(1);
    expect(fs.existsSync(out())).toBe(false);
  });

  test("the atelier's own exit 3 says no browser", () => {
    expect(call(map(), 3).result).toEqual({
      code: 3,
      stdout: `${JSON.stringify({ ok: false, skipped: "no browser: the atelier found none" })}\n`,
      stderr: "",
    });
  });

  test("sheet takes no --day-only and no --map, and names its flags", () => {
    for (const flag of ["--day-only", "--map"]) {
      const { result, atelier } = call(["sheet", "forge", flag, "--out", out(), "--json"]);
      expect(result).toEqual({
        code: 2,
        stdout: `${JSON.stringify({ ok: false, errors: [{ path: "flag", expected: "--json | --keep | --out", found: flag }] })}\n`,
        stderr: "",
      });
      expect(atelier).not.toHaveBeenCalled();
    }
  });

  test("--day-only with --light is a bad day-only", () => {
    const { result, atelier } = call([
      "render",
      "--map",
      "--level",
      "6",
      "--light",
      "night",
      "--day-only",
      "--out",
      out(),
      "--json",
    ]);
    expect(result.code).toBe(2);
    expect(JSON.parse(result.stdout).errors).toEqual([
      { path: "day-only", expected: "absent with --light", found: "--day-only" },
    ]);
    expect(atelier).not.toHaveBeenCalled();
  });

  test("spawnAtelier passes the build folder from ENGINE_CACHE or ATELIER_BUILD", () => {
    const script = path.join(tmp, "env.js");
    const seen = path.join(tmp, "seen");
    fs.writeFileSync(
      script,
      `require("fs").writeFileSync(${JSON.stringify(seen)}, process.env.ATELIER_BUILD ?? "unset")`,
    );
    const keep = { b: process.env.ATELIER_BUILD, c: process.env.ENGINE_CACHE };
    try {
      delete process.env.ATELIER_BUILD;
      process.env.ENGINE_CACHE = "/tmp/x";
      spawnAtelier([], script);
      expect(fs.readFileSync(seen, "utf8")).toBe("/tmp/x/atelier-web");
      process.env.ATELIER_BUILD = "/y";
      spawnAtelier([], script);
      expect(fs.readFileSync(seen, "utf8")).toBe("/y");
    } finally {
      for (const [k, v] of [
        ["ATELIER_BUILD", keep.b],
        ["ENGINE_CACHE", keep.c],
      ] as const) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  });
});
