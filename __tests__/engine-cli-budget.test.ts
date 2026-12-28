/** @jest-environment node */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import * as content from "@/content/village/generated/index.node";
import { maskOf } from "@/content/village/generated/masks";
import { staticOrder } from "@/content/village/generated/order";
import { roadsAt } from "@/content/village/generated/roads";
import { shadowsOf } from "@/content/village/generated/shadows";
import type { VisualStage } from "@/src/engine/behaviour/life";
import { planWave } from "@/src/engine/behaviour/plan";
import * as budgetModule from "@/src/engine/scene/budget";
import { type BudgetReport, budget } from "@/src/engine/scene/budget";
import { drawnStage } from "@/src/engine/scene/buildings";
import { composeScene } from "@/src/engine/scene/compose";
import { standingAt } from "@/src/engine/scene/ground";
import type { QualityLevel } from "@/src/engine/scene/types";
import { shippedBytes } from "@/tools/engine/budget-cmd";
import { run } from "@/tools/engine/run";
import { villageInput } from "@/tools/engine/scene-cmd";

const ROOT = path.resolve(__dirname, "..");
const APP_INDEX = "content/village/generated/index.app.ts";
const QUALITIES: readonly QualityLevel[] = ["rich", "standard", "lite"];
const LIGHTS = ["day", "night"] as const;
const VIEWPORT = { w: 425, h: 946 };

type Light = (typeof LIGHTS)[number];

type Line = { value: number; ceiling: number; ok: boolean };
const QUALITY_JSON = JSON.parse(
  fs.readFileSync(path.join(__dirname, "../content/village/map/quality.json"), "utf8"),
) as Record<QualityLevel, { decodedMb?: number[] }>;
const LEVELS = [1, 3, 6, 9, 12];
const ENV = { density: 3, viewport: VIEWPORT };

// Scene and first-wave plan (wave 0, day 1) of a village level, as wave-cmd plans it at that quality and light.
// Pure, and only read: composed once per case (expectedEntry asks for each case up to nine times).
const planned = new Map<string, ReturnType<typeof composeAndPlan>>();
const sceneAndPlan = (n: number, light: Light, quality: QualityLevel) => {
  const k = `${n} ${light} ${quality}`;
  const done = planned.get(k) ?? composeAndPlan(n, light, quality);
  planned.set(k, done);
  return done;
};
const composeAndPlan = (n: number, light: Light, quality: QualityLevel) => {
  const scene = composeScene(villageInput(n, light, null, quality, 1), content, {
    roads: roadsAt,
    shadows: shadowsOf,
    order: staticOrder(),
    masks: maskOf,
  });
  const stages: Record<string, VisualStage> = Object.fromEntries(
    standingAt(content, n).flatMap((id) => {
      const found = drawnStage(content.buildingOf(id), n, 0, light);
      return found ? [[id, found.stage as VisualStage]] : [];
    }),
  );
  const plan = planWave({
    scene,
    content,
    day: 1,
    waveNumber: 0,
    waveSinceMount: 0,
    start: {},
    party: false,
    favoured: null,
    startMs: 0,
    villageLevel: n,
    light,
    band: light === "night" ? "night" : "day",
    quality,
    stages,
  });
  return { scene, plan };
};

/** One quality's entry the way the spec defines it: every level x light x zoom level, each line at its max. */
function expectedEntry(quality: QualityLevel, tweak?: (r: BudgetReport) => void) {
  const { steps, hysteresis } = content.mapMeta.zoom;
  const top = steps.length - 1;
  const span = (steps[top - 1] ?? 1) * (1 - hysteresis);
  const w = (1.25 * VIEWPORT.w) / span;
  const h = (1.25 * VIEWPORT.h) / span;
  const reports: { zoom: number; r: BudgetReport }[] = [];
  for (const n of LEVELS)
    for (const light of LIGHTS) {
      const { scene, plan } = sceneAndPlan(n, light, quality);
      const zone = {
        x: scene.bounds.x + scene.bounds.w / 2 - w / 2,
        y: scene.bounds.y + scene.bounds.h / 2 - h / 2,
        w,
        h,
      };
      for (let zoomLevel = 0; zoomLevel <= top; zoomLevel++) {
        const r = budget(scene, plan, quality, { light, ...ENV, zoomLevel, zone }, content);
        tweak?.(r);
        reports.push({ zoom: zoomLevel, r });
      }
    }
  const first = reports[0]?.r;
  assert(first);
  const lines: Record<string, Line & { perZoom?: Line[] }> = Object.fromEntries(
    Object.keys(first.lines)
      .filter((key) => key !== "decodedMb")
      .map((key) => {
        const k = key as keyof BudgetReport["lines"];
        const value = Math.max(...reports.map(({ r }) => r.lines[k].value));
        const ceiling = first.lines[k].ceiling;
        return [k, { value, ceiling, ok: value <= ceiling }];
      }),
  );
  const ceilings = QUALITY_JSON[quality].decodedMb;
  assert(ceilings);
  const perZoom: Line[] = ceilings.map((ceiling, z) => {
    const value = Math.max(...reports.filter((x) => x.zoom === z).map(({ r }) => decodedValue(r)));
    return { value, ceiling, ok: value <= ceiling };
  });
  const worst = perZoom.reduce((a, b) => (b.value > a.value ? b : a));
  lines.decodedMb = { ...worst, ok: perZoom.every((z) => z.ok), perZoom };
  return {
    quality,
    ok: Object.values(lines).every((l) => l.ok) && perZoom.every((l) => l.ok),
    lines,
    notCounted: first.notCounted,
  };
}
const decodedValue = (r: BudgetReport) => {
  const line = (r.lines as Record<string, Line | undefined>).decodedMb;
  assert(line);
  return line.value;
};

/** The whole stdout object, Infinity ceilings as JSON prints them. */
function expectedOutput(qualities: readonly QualityLevel[], tweak?: (r: BudgetReport) => void) {
  const budgets = qualities.map((q) => expectedEntry(q, tweak));
  return JSON.parse(
    JSON.stringify({
      ok: budgets.every((b) => b.ok),
      env: ENV,
      plan: { day: 1, wave: 0, levels: LEVELS },
      budgets,
    }),
  ) as {
    ok: boolean;
    budgets: { quality: string; lines: Record<string, unknown> }[];
  };
}

// The command's output for one argv with no spy in place: deterministic, so run once per argv. The spied test
// below calls `run` itself.
const ran = new Map<string, ReturnType<typeof run>>();
const runOnce = (argv: string[]) => {
  const k = argv.join(" ");
  const done = ran.get(k) ?? run(argv);
  ran.set(k, done);
  return done;
};

const parse = (stdout: string) => {
  expect(stdout.endsWith("\n")).toBe(true);
  expect(stdout.trimEnd().split("\n")).toHaveLength(1);
  return JSON.parse(stdout) as Record<string, unknown>;
};
const env = (p: string, exp: string, found: string | null) =>
  `${JSON.stringify({ ok: false, errors: [{ path: p, expected: exp, found }] })}\n`;
const err = (p: string, exp: string, found: string | null) =>
  `${JSON.stringify({ path: p, expected: exp, found })}\n`;

/** The real object `index.app.ts` evaluates to under jest (an image require is `{ testUri }`), walked by key: family, then the nearest `day` / `night` key. */
function countImages() {
  const app = jest.requireActual("@/content/village/generated/index.app") as Record<
    string,
    unknown
  >;
  const sets: Record<string, Record<string, Set<string>>> = {};
  const unique = new Set<string>();
  const walk = (node: unknown, family: string, light: string) => {
    if (typeof node !== "object" || node === null) return;
    const uri = (node as { testUri?: unknown }).testUri;
    if (typeof uri === "string") {
      const file = path.join(ROOT, /(assets|content)\/.*$/.exec(uri)?.[0] ?? uri);
      unique.add(file);
      const byLight = sets[family] ?? {};
      sets[family] = byLight;
      const files = byLight[light] ?? new Set<string>();
      byLight[light] = files.add(file);
      return;
    }
    for (const [key, value] of Object.entries(node))
      walk(value, family, key === "day" || key === "night" ? key : light);
  };
  for (const [family, value] of Object.entries((app as { art: object }).art))
    walk(value, family, "any");
  const sum = (set: Iterable<string>) => [...set].reduce((n, f) => n + fs.statSync(f).size, 0);
  return {
    images: Object.fromEntries(
      Object.entries(sets).map(([fam, byLight]) => [
        fam,
        Object.fromEntries(Object.entries(byLight).map(([l, set]) => [l, sum(set)])),
      ]),
    ),
    imageBytes: sum(unique),
  };
}

describe("budget command output", () => {
  afterEach(() => jest.restoreAllMocks());

  test("the default is standard, one entry, with the envelope at density 3", () => {
    const r = runOnce(["budget", "--json"]);
    const want = expectedOutput(["standard"]);
    expect(r.code).toBe(0);
    expect(r.stderr).toBe("");
    const out = parse(r.stdout);
    expect(out).toMatchObject({
      ok: true,
      env: { density: 3, viewport: { w: 425, h: 946 } },
      plan: { day: 1, wave: 0, levels: [1, 3, 6, 9, 12] },
    });
    expect(out.budgets).toEqual(want.budgets);
    expect(Object.keys(out)).toEqual(["ok", "env", "plan", "budgets", "shipped"]);
    for (const b of out.budgets as object[])
      expect(Object.keys(b)).toEqual(["quality", "ok", "lines", "notCounted"]);
  });

  test("without --json the stdout is the same single JSON line", () => {
    expect(runOnce(["budget"])).toEqual(runOnce(["budget", "--json"]));
  });

  test.each(QUALITIES)("--quality %s reports that quality alone", (q) => {
    const out = parse(runOnce(["budget", "--quality", q]).stdout);
    expect(out.budgets).toEqual(expectedOutput([q]).budgets);
  });

  test("--quality all lists rich, standard and lite, ok on the re-based content", () => {
    const r = runOnce(["budget", "--quality", "all", "--json"]);
    const out = parse(r.stdout);
    expect(r.code).toBe(0);
    expect(out.ok).toBe(true);
    expect(out.budgets).toEqual(expectedOutput(QUALITIES).budgets);
    expect((out.budgets as { quality: string }[]).map((b) => b.quality)).toEqual([...QUALITIES]);
  });

  test("decodedMb carries one perZoom entry per zoom level, its value the largest", () => {
    const out = parse(runOnce(["budget", "--quality", "rich", "--json"]).stdout) as {
      budgets: { lines: Record<string, Line & { perZoom: Line[] }> }[];
    };
    const line = out.budgets[0]?.lines.decodedMb;
    assert(line);
    expect(line.perZoom).toHaveLength(content.mapMeta.zoom.steps.length);
    expect(line.value).toBe(Math.max(...line.perZoom.map((z) => z.value)));
    expect(line.perZoom.map((z) => z.ceiling)).toEqual(QUALITY_JSON.rich.decodedMb);
    expect(line.perZoom.every((z) => z.ok)).toBe(true);
  });

  test("--quality all: the rich entry prints pathViews and svgDrawnScreens, measured, with the re-based ceilings", () => {
    const out = parse(runOnce(["budget", "--quality", "all", "--json"]).stdout) as {
      ok: boolean;
      budgets: { quality: string; ok: boolean; lines: Record<string, Line> }[];
    };
    const entry = out.budgets.find((b) => b.quality === "rich");
    assert(entry);
    const want = expectedEntry("rich").lines;
    const { pathViews, svgDrawnScreens } = entry.lines;
    assert(pathViews && svgDrawnScreens);
    expect(pathViews).toEqual(want.pathViews);
    expect(svgDrawnScreens).toEqual(want.svgDrawnScreens);
    expect(Number.isInteger(pathViews.value)).toBe(true);
    // G7-10: the tile Svgs are in both lines, so the total Svg bitmap is the drawn area
    expect(svgDrawnScreens.value).toBe(entry.lines.totalSvgBitmapScreens?.value);
    expect(out.ok).toBe(true);
  });

  // G7-05: the ground is baked tile images; V01 (2026-12-27): the cast shadows too, in the skirts, so no ground Svg is left
  // G8L-06: the night lost its code pools' paths, so the worst light is now the day's
  test("--quality all: the rich path views are the level 12 night ones, under the shared ceiling", () => {
    const out = parse(runOnce(["budget", "--quality", "all", "--json"]).stdout) as {
      budgets: { quality: string; lines: Record<string, Line> }[];
    };
    const rich = out.budgets.find((b) => b.quality === "rich");
    // G8L-18b portrait layout: 58 before
    // G8L-26: 55 -> 59 on the final layout
    // phase 4: 150, the night: every coin wears its rim there (59 on the tiles and the pins alone, day)
    // the value moves with each art lot (4a575f40a, the campfire's slab gone: 150 -> 148; 145 on 2026-12-04), so it is
    // held by the ceiling, not pinned
    expect(rich?.lines.pathViews?.value).toBeLessThanOrEqual(
      content.mapMeta.quality.rich.pathViews,
    );
    expect(rich?.lines.pathViews?.value).toBe(expectedEntry("rich").lines.pathViews?.value);
  });

  test("a ceiling of Infinity prints as null", () => {
    const out = parse(runOnce(["budget", "--quality", "rich"]).stdout);
    const rich = expectedEntry("rich");
    const infinite = Object.entries(rich.lines).filter(
      ([, l]) => l.ceiling === Number.POSITIVE_INFINITY,
    );
    expect(infinite.length).toBeGreaterThan(0);
    const printed = (
      out.budgets as { quality: string; lines: Record<string, { ceiling: number | null }> }[]
    )[0];
    expect(printed?.quality).toBe("rich");
    expect(printed).not.toHaveProperty("light");
    for (const [key] of infinite) expect(printed?.lines[key]?.ceiling).toBeNull();
  });

  test("a line over its ceiling fails the command with exit 1", () => {
    const tweak = (r: BudgetReport) => {
      r.lines.svgCount = { ...r.lines.svgCount, value: r.lines.svgCount.value + 1000 };
    };
    // the expectation comes from the real budget, before the spy replaces it
    const want = expectedOutput(["lite"], tweak);
    const real = budgetModule.budget;
    jest.spyOn(budgetModule, "budget").mockImplementation((...args) => {
      const r = real(...args);
      return {
        ...r,
        ok: false,
        lines: {
          ...r.lines,
          svgCount: { ...r.lines.svgCount, value: r.lines.svgCount.value + 1000 },
        },
      };
    });
    const r = run(["budget", "--quality", "lite", "--json"]);
    const out = parse(r.stdout);
    expect(r.code).toBe(1);
    expect(out.ok).toBe(false);
    expect(out.budgets).toEqual(want.budgets);
    const first = (out.budgets as { ok: boolean; lines: { svgCount: { ok: boolean } } }[])[0];
    expect(first?.ok).toBe(false);
    expect(first?.lines.svgCount.ok).toBe(false);
  });

  // G8L-06: pathViews tightened to 62 (the shared ceiling under every quality's margin)
  // G8L-26: pathViews 59 -> 63 (measure rich 59 and standard 57 at level 12, the lower x 1.10)
  // wave 5: distinctDecodePairs re-based on the measure x 1.10 (99, 113, 100 measured with G8L-11b's stands and the wave 5 art): 109 lite, 125 rich, 110 standard
  // G8L-18b: re-based on the portrait layout, measure x 1.10: pathViews 59, svgDrawnScreens 2.04 rich and 1.4 standard and lite, totalSvgBitmapScreens 1.4 standard and lite
  // G7-10: the ceilings sit just over the measured values; G8-04 raised distinctDecodePairs
  // (measured 56, 63, 56 with the painted art on) to the margin rule's 62, 70, 62
  // G8L-28 (owner, 2026-11-25, look first): the cost model counts effect and rig hosts, animated hosts re-based on the
  // measure x 1.10: activeAnimatedHosts 113 to 125 rich and standard, 85 to 94 lite; mountedAnimatedHosts 114 to 126,
  // 87 to 96 lite. walkersPerWave 0 (nobody walks, engine-shipped-walkers); familiesAtOnce 4/6/6 since G8L-27
  // phase 4 (securing pass, 2026-11-29): the cost model counts the coin of a plaque and a medal (coinCost: its tick arc, its rim
  // by night, its laurel), so svgCount and pathViews rose to the measure x 1.10 (60 and 150 at 12 night: 66 and 165, the
  // ceiling every quality shares) and lite's mountedAnimatedHosts to 115 (104); the other lines come down to the margin
  // rule on the measure (activeAnimatedHosts 88 / 86 / 79, distinctDecodePairs 59 / 52 / 54, standard mounted 123, decodedMb
  // rich 251.26, 369.61, 427.34 and standard 271.02, 297.35 at zooms 1 to 3). walkersPerWave 4 / 3 / 2 since G8L-49
  // wave 7: G8L-29 keeps ground animals off cells a painting in front covers (barn hens gone), measure 112 / 113 rich
  // and standard, so the ceilings come down to the margin rule: 125 to 124 active, 126 to 125 mounted
  // 2026-12-04: pathViews 165 to 160, the measure 145 x 1.10 (a shrink, lead's call)
  // 2026-12-04, owner: standard mountedAnimatedHosts 123 to 124, twelve villagers at level 12 (phone measure M15)
  // PR4 (2026-12-21, pending the owner's yes): standard mountedAnimatedHosts 124 to 125, the golden mill's sails
  // turn at ranks 9 and 10 (one rotate host at levels 9 to 12; rich measures 125 too). Not measured on a phone.
  // V01 (2026-12-27): the flat shadow Svgs of the ground tiles are deleted (every building's skirt bakes its shadow), so
  // the five Svg lines come down to the margin rule on the measure (12 night: 93 path views, 52 Svgs, drawn 0.592 rich
  // and 0.038 standard and lite, largest 0.002 standard and lite): pathViews 160 to 103, svgCount 66 to 58,
  // svgDrawnScreens and totalSvgBitmapScreens to 0.66 and 0.05, largestSvgScreens 0.18 to 0.01 standard and lite
  const TODAY = {
    lite: {
      activeAnimatedHosts: 79,
      animatedSvgChildren: 0,
      dimmedImageHosts: 55,
      distinctDecodePairs: 54,
      largestSvgScreens: 0.01,
      mountedAnimatedHosts: 115,
      pathViews: 103,
      svgCount: 58,
      svgDrawnScreens: 0.05,
      totalSvgBitmapScreens: 0.05,
      walkersPerWave: 2,
      familiesAtOnce: 4,
    },
    rich: {
      activeAnimatedHosts: 85, // 2026-12-27: 88 before, the campfire stoker rig left (80 -> 77)
      animatedSvgChildren: 4,
      dimmedImageHosts: 55,
      distinctDecodePairs: 59,
      largestSvgScreens: 0.4,
      mountedAnimatedHosts: 125,
      pathViews: 103,
      svgCount: 58,
      svgDrawnScreens: 0.66,
      totalSvgBitmapScreens: 0.66,
      walkersPerWave: 4,
      familiesAtOnce: 6,
    },
    standard: {
      activeAnimatedHosts: 85, // 2026-12-27: 86 before, same rig
      animatedSvgChildren: 2,
      dimmedImageHosts: 55,
      distinctDecodePairs: 52,
      largestSvgScreens: 0.01,
      mountedAnimatedHosts: 125,
      pathViews: 103,
      svgCount: 58,
      svgDrawnScreens: 0.05,
      totalSvgBitmapScreens: 0.05,
      walkersPerWave: 3,
      familiesAtOnce: 6,
    },
  } as const;
  const FIXED: Record<string, number | undefined> = {
    animatedSvgMaxDp: 256,
    commitAnimatedProps: 0,
    dimmedGround: 0,
  };
  type QualityRow = (typeof content.mapMeta.quality)[QualityLevel];
  // M5's PSS on the phone (report.md section 9): no decoded-MB ceiling above the whole process,
  // except rich's two top zooms: with G8-04's painted art on they model 381 and 415 MB (414.47), above it
  // (questions/G8-04.md section 2, answer item 3), so they get the plain rule.
  // ponytail: OVER_PSS holds only until G8-34 measures PSS at level 12 on the phone with the
  // layers on; G8-34 then deletes OVER_PSS and either moves PSS_MB to its measure or caps the decode.
  const PSS_MB = 283;
  // wave 5 (owner, 2026-11-25, look first): standard's top zoom takes the plain rule above M5's PSS too, 283 to
  // 310.62 on a 282.38 measure, until a phone measures PSS with the wave 5 art (the figure to verify on a device)
  const OVER_PSS: Record<string, readonly number[] | undefined> = { rich: [2, 3], standard: [3] };
  const fractionalCap = (v: number) => Math.ceil(v * 110 - 1e-9) / 100;

  const capOf = (v: number) =>
    Number.isInteger(v) ? Math.max(Math.ceil(v * 1.1), v + 2) : fractionalCap(v);
  type Printed = { quality: QualityLevel; lines: Record<string, Line & { perZoom?: Line[] }> };
  const zoomProblems = (quality: QualityLevel, l: Line & { perZoom?: Line[] }) =>
    (l.perZoom ?? []).flatMap((z, i) => {
      const cap = OVER_PSS[quality]?.includes(i)
        ? fractionalCap(z.value)
        : Math.min(fractionalCap(z.value), PSS_MB);
      return z.ceiling >= z.value && z.ceiling <= cap ? [] : [`perZoom ${i} margin`];
    });
  // null when the line follows the margin rule
  const exemptProblems = (quality: QualityLevel, key: string): string[] | null => {
    // a boolean of quality.json (animalsAndBirds, cloudShadows) is a switch, not a ceiling
    if (typeof content.mapMeta.quality[quality][key as keyof QualityRow] === "boolean") return [];
    return null;
  };
  const marginProblems = (
    quality: QualityLevel,
    key: string,
    l: Line & { perZoom?: Line[] },
    today: Record<string, number | undefined>,
  ) => {
    if (key === "decodedMb") return zoomProblems(quality, l);
    const fixed = {
      ...FIXED,
      walkersPerWave: today.walkersPerWave,
      familiesAtOnce: today.familiesAtOnce,
    }[key];
    if (fixed !== undefined)
      return l.ceiling === fixed ? [] : [`ceiling ${l.ceiling} is not ${fixed}`];
    const exempt = exemptProblems(quality, key);
    if (exempt) return exempt;
    const was = today[key] ?? Number.NEGATIVE_INFINITY;
    const cap = capOf(l.value);
    return [
      ...[l.ceiling <= was ? "" : "above today's", l.ceiling <= cap ? "" : `over ${cap}`].filter(
        Boolean,
      ),
    ];
  };
  const problemsOf = (b: Printed) =>
    Object.entries(b.lines)
      .filter(([, l]) => typeof l.ceiling === "number" && typeof l.value === "number")
      .flatMap(([key, l]) =>
        [
          ...(l.ceiling >= l.value ? [] : ["ceiling under value"]),
          ...marginProblems(b.quality, key, l, TODAY[b.quality]),
        ].map((p) => `${b.quality}.${key} ${p}`),
      );

  test("--quality all: every ceiling is the measured value plus a margin, never above today's", () => {
    const out = parse(runOnce(["budget", "--quality", "all", "--json"]).stdout) as {
      budgets: Printed[];
    };
    expect(out.budgets).toHaveLength(3);
    expect(out.budgets.flatMap(problemsOf)).toEqual([]);
    // a vacuous pass would see no decodedMb line at all
    expect(out.budgets.every((b) => b.lines.decodedMb !== undefined)).toBe(true);
  });
});

describe("budget command bad input", () => {
  test("an unknown quality exits 2", () => {
    expect(run(["budget", "--quality", "nosuch", "--json"])).toEqual({
      code: 2,
      stdout: env("quality", "rich | standard | lite | all", "nosuch"),
      stderr: "",
    });
    expect(run(["budget", "--quality", "nosuch"])).toEqual({
      code: 2,
      stdout: "",
      stderr: err("quality", "rich | standard | lite | all", "nosuch"),
    });
  });

  test("an unknown flag exits 2 with the flag list", () => {
    expect(run(["budget", "--nosuch"])).toEqual({
      code: 2,
      stdout: env("flag", "--json | --quality", "--nosuch"),
      stderr: "",
    });
  });

  test("an extra argument exits 2", () => {
    expect(run(["budget", "extra", "--json"])).toEqual({
      code: 2,
      stdout: env("argument", "no argument after budget", "extra"),
      stderr: "",
    });
    expect(run(["budget", "extra"])).toEqual({
      code: 2,
      stdout: "",
      stderr: err("argument", "no argument after budget", "extra"),
    });
  });

  test("--quality with no value exits 2", () => {
    expect(run(["budget", "--quality"])).toEqual({
      code: 2,
      stdout: env("quality", "a value", null),
      stderr: "",
    });
    expect(run(["budget", "--quality", "--json"])).toEqual({
      code: 2,
      stdout: env("quality", "a value", "--json"),
      stderr: "",
    });
  });
});

describe("shipped bytes", () => {
  const dir = path.join(ROOT, ".cache", `budget-fixture-${process.pid}`);
  const rel = (f: string) => path.relative(ROOT, path.join(dir, f));
  const files: Record<string, string> = {
    "a.bin": "a".repeat(10),
    "b.bin": "b".repeat(20),
    "s.bin": "s".repeat(30),
    "c.bin": "c".repeat(40),
    "deep.ts": "export const deep = 1;\n",
    "lazy.ts": "export const lazy = 2;\n",
    "lazy2.ts": "export const lazy2 = 3;\n",
    "types.ts": "export type T = number;\n",
    "d.png": "d".repeat(5),
    "e.jpg": "e".repeat(7),
    "helper.ts": 'import { z } from "zod";\nexport * from "./deep";\nexport const h = z;\n',
    "index.app.ts": [
      'import { h } from "./helper";',
      'import type { T } from "./types";',
      'export const lazyOne = () => require("./lazy");',
      'export const lazyTwo = () => require("./lazy2.ts");',
      'export const pics = { day: { a: require("./d.png") }, b: require("./e.jpg") };',
      "export const alpha = {",
      '  a: { day: { src: require("./a.bin") }, night: { src: require("./b.bin") } },',
      "  again: {",
      "    day: {",
      '      src: require("./a.bin"),',
      "    },",
      "  },",
      "  shared: {",
      '    day: { src: require("./s.bin") },',
      "    night: {",
      '      src: require("./s.bin"),',
      "    },",
      "  },",
      "} as const;",
      "export const beta = {",
      '  logo: { src: require("./c.bin") },',
      '  small: { day: { src: require("./a.bin") } },',
      "  h,",
      "} as const;",
      "",
    ].join("\n"),
  };

  beforeAll(() => {
    fs.mkdirSync(dir, { recursive: true });
    for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), text);
  });
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

  test("a fixture index is counted by family and light, each file once per pair", () => {
    const size = (f: string) => Buffer.byteLength(files[f] ?? "");
    const ts = {
      [rel("index.app.ts")]: size("index.app.ts"),
      [rel("helper.ts")]: size("helper.ts"),
      [rel("deep.ts")]: size("deep.ts"),
      [rel("lazy.ts")]: size("lazy.ts"),
      [rel("lazy2.ts")]: size("lazy2.ts"),
    };
    const tsBytes = Object.values(ts).reduce((n, b) => n + b, 0);
    expect(shippedBytes(path.join(dir, "index.app.ts"))).toEqual({
      images: {
        alpha: { day: 40, night: 50 },
        beta: { any: 40, day: 10 },
        pics: { any: 7, day: 5 },
      },
      imageBytes: 112,
      ts,
      tsBytes,
      total: 112 + tsBytes,
    });
  });

  test("the real index matches an independent count and is the budget's shipped field", () => {
    const want = countImages();
    // The app index reaches config.ts and every module of the ten lazy accessors' folders.
    const GEN = "content/village/generated";
    const files = [
      APP_INDEX,
      `${GEN}/config.ts`,
      `${GEN}/skirts/index.ts`, // G7-15: its input.ts stays out of the graph
      ...[
        "buildings",
        "fields",
        "ground",
        "ground-raster",
        "kinds",
        "map",
        "masks",
        "order",
        "roads",
        "shadows",
      ].flatMap((d) =>
        fs
          .readdirSync(path.join(ROOT, GEN, d))
          .filter((f) => f.endsWith(".ts"))
          .map((f) => `${GEN}/${d}/${f}`),
      ),
    ].sort();
    const ts = Object.fromEntries(
      files.map((f) => [f, fs.statSync(path.join(ROOT, f)).size] as const),
    );
    const tsBytes = Object.values(ts).reduce((n, b) => n + b, 0);
    const shipped = shippedBytes();
    expect(Object.keys(shipped.ts).sort()).toEqual(files);
    expect(shipped).toEqual({
      ...want,
      ts,
      tsBytes,
      total: want.imageBytes + tsBytes,
    });
    expect(Object.keys(shipped.images).length).toBeGreaterThan(1);
    expect(parse(runOnce(["budget", "--json"]).stdout).shipped).toEqual(shipped);
  });
});
