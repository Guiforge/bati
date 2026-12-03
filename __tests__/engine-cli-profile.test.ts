/** @jest-environment node */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fieldsAt } from "@/content/village/generated/fields";
import { groundAt } from "@/content/village/generated/ground";
import * as content from "@/content/village/generated/index.node";
import { maskOf } from "@/content/village/generated/masks";
import { staticOrder } from "@/content/village/generated/order";
import { roadsAt } from "@/content/village/generated/roads";
import { shadowsOf } from "@/content/village/generated/shadows";
import type { VisualStage } from "@/src/engine/behaviour/life";
import type { WavePlan } from "@/src/engine/behaviour/plan";
import * as planModule from "@/src/engine/behaviour/plan";
import * as budgetModule from "@/src/engine/scene/budget";
import { drawnStage } from "@/src/engine/scene/buildings";
import * as composeModule from "@/src/engine/scene/compose";
import { EFFECT_RENDER_COSTS } from "@/src/engine/scene/costs";
import { standingAt } from "@/src/engine/scene/ground";
import { LAYERS } from "@/src/engine/scene/kinds";
import { maxLevel } from "@/src/engine/scene/square";
import type { ComposePhase, ComposeTimer, Scene } from "@/src/engine/scene/types";
import { runBudget } from "@/tools/engine/budget-cmd";
import { runProfile } from "@/tools/engine/profile-cmd";
import { run } from "@/tools/engine/run";
import { villageInput } from "@/tools/engine/scene-cmd";

const { composeScene } = composeModule;
// the originals, taken before any spy replaces the export
const { planWave } = planModule;
const { budget } = budgetModule;
const ROOT = path.resolve(__dirname, "..");
const STEPS = [
  "content",
  "compose.ground",
  "compose.buildings",
  "compose.shadows",
  "compose.decor",
  "compose.skirts",
  "compose.order",
  "planWave",
  "budget",
];
const PHASES: ComposePhase[] = ["ground", "buildings", "shadows", "decor", "skirts", "order"];
const HUGE = 1e9;
// each profile run is about 2 s alone, several times that under coverage on a loaded machine
jest.setTimeout(120_000);

type Counters = {
  views: number;
  svgs: number;
  paths: number;
  drawnScreens: number;
  decodedMb: number;
  animatedHosts: number;
};
type Step = { ms: number; ratio: number; reference: number | null; ok: boolean };
type Failure = { path: string; expected: unknown; found: unknown; message?: string };
type Out = {
  ok: boolean;
  level: number;
  light: string;
  without: string[];
  calibrationMs: number;
  steps: Record<string, Step>;
  layers: Record<string, Counters>;
  failures: Failure[];
};

const parse = (stdout: string) => JSON.parse(stdout) as Out;
// One sample of one pair instead of 5 batches of 10 (and a warm-up): the counters, the envelope and a fake clock's
// ratios are the same at any count, and a profile run at full count costs seconds. The spike tests, which read the
// batches, keep the command's own counts.
const QUICK = { samples: 1, batch: 1 };
const OWN_COUNTS = {};
/** The in-process entry with deps: the reference file and the clock, which `run` has no flag for. */
const profile = (
  args: string[],
  reference: string,
  now?: () => number,
  counts: { samples?: number; batch?: number } = QUICK,
) =>
  runProfile(["--json", ...args], now ? { reference, now, ...counts } : { reference, ...counts });

const sceneOptions = {
  roads: roadsAt,
  shadows: shadowsOf,
  order: staticOrder(),
  masks: maskOf,
};
const level = maxLevel(content);

/** budget's default screen, as budget reports it: the one profile must count. */
const { env } = JSON.parse(runBudget(["--json"]).stdout) as {
  env: { density: number; viewport: { w: number; h: number } };
};

/** The plan of the level's first wave, as profile hands it to planWave. */
function planOf(scene: Scene): WavePlan {
  const stages: Record<string, VisualStage> = Object.fromEntries(
    standingAt(content, level).flatMap((id) => {
      const found = drawnStage(content.buildingOf(id), level, 0, "night");
      return found ? [[id, found.stage as VisualStage]] : [];
    }),
  );
  return planWave({
    scene,
    content,
    day: 1,
    waveNumber: 0,
    waveSinceMount: 0,
    start: {},
    party: false,
    favoured: null,
    startMs: 0,
    villageLevel: level,
    light: "night",
    quality: "standard",
    stages,
  });
}

/** The part of the plan one layer owns: actors, walkers and door glows are objects', an effect is its owner's layer's. */
function planFor(scene: Scene, plan: WavePlan, layer: (typeof LAYERS)[number]): WavePlan {
  const owned = new Set(scene.layers[layer].map((e) => e.id));
  const objects = layer === "objects";
  return {
    ...plan,
    actors: objects ? plan.actors : [],
    walkers: objects ? plan.walkers : [],
    effectsOn: plan.effectsOn.filter((f) => owned.has(f.owner)),
  };
}

/** The counters of one layer of the level-12 night village, from `budget` with the first wave's plan. */
/** budget's decode column at that density; a density with no column fails here instead of reading -Infinity. */
function decodeColumn(mb: object, density: number): number[] {
  const col = (mb as Record<string, number[]>)[String(density)];
  assert(col);
  return col;
}

function counters(
  scene: Scene,
  layer: (typeof LAYERS)[number],
  layers?: Scene["layers"],
): Counters {
  const plan = planOf(scene);
  const only =
    layers ??
    ({
      ...(Object.fromEntries(LAYERS.map((l) => [l, []])) as unknown as Scene["layers"]),
      [layer]: scene.layers[layer],
    } as Scene["layers"]);
  const r = budget(
    { ...scene, layers: only },
    layers ? plan : planFor(scene, plan, layer),
    "standard",
    {
      light: "night",
      ...env,
      zoomLevel: 0,
      zone: scene.bounds,
      ...(layer === "ground" ? { villageLevel: level } : {}),
    },
    { ...content, groundAt, fieldsAt, roadsAt, shadowsOf },
  );
  return {
    views: r.total.hostViews,
    svgs: r.total.svgs,
    paths: r.lines.pathViews.value,
    drawnScreens: r.lines.svgDrawnScreens.value,
    decodedMb: Math.max(...decodeColumn(r.decode.mb, env.density)),
    animatedHosts: r.total.animatedHosts,
  };
}

describe("composeScene timer", () => {
  const input = () => villageInput(12, "night", null, "standard", 1);

  test("a recording timer sees exactly the six phases on the default village", () => {
    const seen = new Set<ComposePhase>();
    const timer: ComposeTimer = (phase, fn) => {
      seen.add(phase);
      return fn();
    };
    composeScene(input(), content, { ...sceneOptions, timer });
    expect([...seen].sort()).toEqual([...PHASES].sort());
  });

  test("the Scene is the same with and without a timer", () => {
    let calls = 0;
    const timer: ComposeTimer = (_phase, fn) => {
      calls++;
      return fn();
    };
    const plain = composeScene(input(), content, sceneOptions);
    const timed = composeScene(input(), content, { ...sceneOptions, timer });
    expect(calls).toBeGreaterThanOrEqual(PHASES.length);
    expect(JSON.stringify(timed)).toBe(JSON.stringify(plain));
  });
});

describe("profile command", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "profile-"));
  const file = (name: string, data: unknown) => {
    const f = path.join(tmp, name);
    fs.writeFileSync(f, JSON.stringify(data));
    return f;
  };
  let full: Out;
  let fullCode: number;
  let without: Out;
  let withoutForest: Out;
  type ComposeCall = { layers: unknown; roads: unknown; tiles: unknown };
  /** What planWave and budget received: the ground entities of the scene, and budget's villageLevel. */
  type Received = {
    plans: number[];
    budgets: { ground: number; level: number | undefined; actors: number }[];
  };
  let groundReceived: Received = { plans: [], budgets: [] };
  let forestReceived: Received = { plans: [], budgets: [] };
  let groundCalls: ComposeCall[] = [];
  let forestCalls: ComposeCall[] = [];
  let expectedObjects: Counters;
  let wholeScene: Counters;
  let groundAlone: Counters;

  beforeAll(() => {
    try {
      // first: it reads budget's screen once per process, so runBudget's own budget calls stay out of the spied runs below
      const r = run(["profile", "--level", "12", "--light", "night", "--json"], { profile: QUICK });
      fullCode = r.code;
      full = parse(r.stdout);
      const withSpy = (layer: string) => {
        const calls: ComposeCall[] = [];
        const received: Received = { plans: [], budgets: [] };
        const planSpy = jest.spyOn(planModule, "planWave").mockImplementation((input) => {
          received.plans.push(input.scene.layers.ground.length);
          return planWave(input);
        });
        const budgetSpy = jest
          .spyOn(budgetModule, "budget")
          .mockImplementation((scene, plan, quality, env, c) => {
            received.budgets.push({
              ground: scene.layers.ground.length,
              level: env.villageLevel,
              actors: plan?.actors.length ?? 0,
            });
            return budget(scene, plan, quality, env, c);
          });
        const spy = jest.spyOn(composeModule, "composeScene");
        spy.mockImplementation((input, c, options) => {
          calls.push({
            layers: input.layers,
            roads: options?.roads,
            tiles: c.groundRasterAt(12, "night").tiles,
          });
          return composeScene(input, c, options);
        });
        try {
          const out = parse(
            run(["profile", "--level", "12", "--light", "night", "--without", layer, "--json"], {
              profile: QUICK,
            }).stdout,
          );
          return { out, calls, received };
        } finally {
          spy.mockRestore();
          planSpy.mockRestore();
          budgetSpy.mockRestore();
        }
      };
      const g = withSpy("ground");
      without = g.out;
      groundCalls = g.calls;
      groundReceived = g.received;
      const f = withSpy("paintedForest");
      withoutForest = f.out;
      forestCalls = f.calls;
      forestReceived = f.received;
    } catch {
      // the stub throws: each test below fails on its own assertion
    }
    const scene = composeScene(
      villageInput(12, "night", null, "standard", 1),
      content,
      sceneOptions,
    );
    expectedObjects = counters(scene, "objects");
    wholeScene = counters(scene, "ground", scene.layers);
    groundAlone = counters(scene, "ground");
  });
  afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

  test("the steps are the eight of the spec, each with ms, ratio, reference and ok", () => {
    expect(Object.keys(full.steps)).toEqual(STEPS);
    for (const s of Object.values(full.steps)) {
      expect(Object.keys(s).sort()).toEqual(["ms", "ok", "ratio", "reference"]);
      expect([typeof s.ms, typeof s.ratio, typeof s.ok]).toEqual(["number", "number", "boolean"]);
      expect(typeof s.reference).toBe("number"); // 12/night is committed
    }
    expect(full.level).toBe(12);
    expect(full.light).toBe("night");
    expect(full.without).toEqual([]);
  });

  test("the layers are the LAYERS of the map at level 12 night", () => {
    expect(Object.keys(full.layers).sort()).toEqual([...LAYERS].sort());
  });

  test("the objects counters equal budget() on a scene holding only that layer", () => {
    expect(full.layers.objects).toEqual(expectedObjects);
    expect(expectedObjects.views).toBeGreaterThan(0);
  });

  test("the additive counters of the layers sum to budget() of the whole scene, shadows included", () => {
    for (const k of ["views", "svgs", "paths", "drawnScreens", "animatedHosts"] as const)
      expect(LAYERS.reduce((t, l) => t + (full.layers[l]?.[k] ?? 0), 0)).toBe(wholeScene[k]);
  });

  test("the ground counters carry the shadows cast into its tiles", () => {
    const ground = full.layers.ground;
    assert(ground);
    expect(ground.paths).toBeGreaterThan(groundAlone.paths);
    expect(ground.decodedMb).toBe(groundAlone.decodedMb);
  });

  test("--without ground drops that layer and leaves the objects counters as they were", () => {
    expect(without.without).toEqual(["ground"]);
    expect(without.layers.ground).toBeUndefined();
    expect(Object.keys(without.layers).sort()).toEqual(LAYERS.filter((l) => l !== "ground").sort());
    expect(without.layers.objects).toEqual(full.layers.objects);
  });

  test("the committed reference holds the key 12/night and the run's counters stay within it", () => {
    const ref = JSON.parse(
      fs.readFileSync(path.join(ROOT, "docs/architecture/engine/profile.json"), "utf8"),
    ) as Record<string, { steps: Record<string, number>; layers: Record<string, Counters> }>;
    expect(Object.keys(ref)).toContain("12/night");
    const entry = ref["12/night"];
    assert(entry);
    expect(Object.keys(entry.steps).sort()).toEqual([...STEPS].sort());
    expect(Object.keys(entry.layers).sort()).toEqual([...LAYERS].sort());
    for (const [id, c] of Object.entries(full.layers)) expect(c).toEqual(entry.layers[id]);
    // the step times depend on the machine: only the counters are held here
    expect(full.failures.filter((f) => f.path.startsWith("layers."))).toEqual([]);
    expect(fullCode).toBe(full.failures.length === 0 ? 0 : 1);
  });

  test("bad input exits 2 with the usual envelope", () => {
    const env = (p: string, exp: string, found: string) =>
      `${JSON.stringify({ ok: false, errors: [{ path: p, expected: exp, found }] })}\n`;
    expect(run(["profile", "--json", "--without", "nosuch"])).toEqual({
      code: 2,
      stdout: env("without", LAYERS.join(" | "), "nosuch"),
      stderr: "",
    });
    const u = run(["profile", "--json", "--update", "--without", "ground"]);
    expect(u.code).toBe(2);
    expect((JSON.parse(u.stdout) as { errors: { path: string }[] }).errors[0]?.path).toBe("update");
    for (const [args, p] of [
      [["--level", "13"], "level"],
      [["--level", "0"], "level"],
      [["--light", "dusk"], "light"],
      [["--nosuch"], "flag"],
    ] as const) {
      const r = run(["profile", "--json", ...args]);
      expect(r.code).toBe(2);
      expect((JSON.parse(r.stdout) as { errors: { path: string }[] }).errors[0]?.path).toBe(p);
    }
  });

  test("a counter above its reference fails with that failure listed, exit 1", () => {
    const ref = file("low.json", {
      "12/night": {
        steps: {},
        layers: { objects: { ...expectedObjects, views: expectedObjects.views - 1 } },
      },
    });
    const r = profile(["--level", "12", "--light", "night"], ref);
    expect(r.code).toBe(1);
    const out = parse(r.stdout);
    expect(out.ok).toBe(false);
    expect(out.failures).toEqual([
      {
        path: "layers.objects.views",
        expected: expectedObjects.views - 1,
        found: expectedObjects.views,
        message: expect.stringContaining("--update"),
      },
    ]);
  });

  test("references with huge ratios and the measured counters pass, exit 0", () => {
    const ref = file("huge.json", {
      "12/night": {
        steps: Object.fromEntries(STEPS.map((s) => [s, HUGE])),
        layers: { objects: expectedObjects },
      },
    });
    const r = profile(["--level", "12", "--light", "night"], ref);
    const out = parse(r.stdout);
    expect(r.code).toBe(0);
    expect(out.failures).toEqual([]);
    expect(out.steps.planWave?.reference).toBe(HUGE);
    expect(Object.values(out.steps).every((s) => s.ok)).toBe(true);
  });

  test("a missing reference key means nothing to compare: references null, exit 0", () => {
    const ref = file("other.json", { "1/day": { steps: {}, layers: {} } });
    const r = profile(["--level", "12", "--light", "night"], ref);
    const out = parse(r.stdout);
    expect(r.code).toBe(0);
    expect(out.failures).toEqual([]);
    for (const s of Object.values(out.steps)) expect(s.reference).toBeNull();
  });

  test("a fake clock that counts per call is deterministic, and a step over its reference is advisory: flagged, never a failure", () => {
    const tick = () => {
      let t = 0;
      return () => {
        t += 10;
        return t;
      };
    };
    const ref = file("tiny.json", { "12/night": { steps: { planWave: 1e-9 }, layers: {} } });
    const args = ["--level", "12", "--light", "night"];
    const a = profile(args, ref, tick());
    const b = profile(args, ref, tick());
    expect(a.stdout).toBe(b.stdout);
    // Guillaume, 2026-11-19: timings print and never fail, the counters stay blocking
    expect(a.code).toBe(0);
    const out = parse(a.stdout);
    expect(out.ok).toBe(true);
    expect(out.steps.planWave?.ok).toBe(false);
    expect(out.steps.budget?.ok).toBe(true);
    expect(out.failures).toEqual([]);
    expect(runProfile(args, { reference: ref, now: tick(), ...QUICK }).stdout).toMatch(
      /^planWave: .* over \(advisory\)$/m,
    );
  });

  test("a step fails only above 1.25 times its reference", () => {
    let t = 0;
    // every timed span is one tick: planWave and its calibration both read 10, a ratio of exactly 1
    const now = () => {
      t += 10;
      return t;
    };
    const at = (planWave: number) =>
      parse(
        profile(
          ["--level", "12", "--light", "night"],
          file(`band-${planWave}.json`, { "12/night": { steps: { planWave }, layers: {} } }),
          now,
        ).stdout,
      ).steps.planWave;
    expect(at(0.81)).toEqual({ ms: 10, ratio: 1, reference: 0.81, ok: true });
    expect(at(0.79)).toEqual({ ms: 10, ratio: 1, reference: 0.79, ok: false });
  });

  test("--update writes the key sorted and a re-run against it has no counter failure", () => {
    const f = path.join(tmp, "update.json");
    fs.writeFileSync(f, `${JSON.stringify({ "1/day": { steps: {}, layers: {} } })}\n`);
    const u = profile(["--level", "12", "--light", "night", "--update"], f);
    expect(u.code).toBe(0);
    const text = fs.readFileSync(f, "utf8");
    const data = JSON.parse(text) as Record<
      string,
      { steps: object; layers: Record<string, Counters> }
    >;
    expect(Object.keys(data)).toEqual(["1/day", "12/night"]);
    expect(Object.keys(data["12/night"]?.steps ?? {}).sort()).toEqual([...STEPS].sort());
    expect(data["12/night"]?.layers.objects).toEqual(expectedObjects);
    expect(text).toBe(`${JSON.stringify(data, null, 2)}\n`);
    const again = parse(profile(["--level", "12", "--light", "night"], f).stdout);
    expect(again.failures.filter((x) => x.path.startsWith("layers."))).toEqual([]);
  });

  test("--update with no reference file starts one holding only that key", () => {
    const f = path.join(tmp, "absent.json");
    expect(profile(["--level", "1", "--light", "day", "--update"], f).code).toBe(0);
    expect(Object.keys(JSON.parse(fs.readFileSync(f, "utf8")))).toEqual(["1/day"]);
  });

  test("--update stores ratios, not milliseconds", () => {
    let t = 0;
    const now = () => {
      t += 10;
      return t;
    };
    const f = path.join(tmp, "ratios.json");
    expect(profile(["--level", "12", "--light", "night", "--update"], f, now).code).toBe(0);
    const data = JSON.parse(fs.readFileSync(f, "utf8")) as Record<
      string,
      { steps: Record<string, number> }
    >;
    expect(data["12/night"]?.steps.planWave).toBe(1);
  });

  test("without --json, each step name appears in the output", () => {
    const r = run(["profile", "--level", "1"], { profile: QUICK });
    expect(r.code).toBe(r.stdout.includes(" FAIL") ? 1 : 0);
    for (const s of STEPS) expect(r.stdout).toContain(s);
  });

  test("the wave's animated hosts are counted: animatedHosts over the layers is above zero", () => {
    const sum = Object.values(full.layers).reduce((t, c) => t + c.animatedHosts, 0);
    expect(sum).toBeGreaterThan(0);
  });

  test("an effect of the plan is counted in its owner's layer and nowhere else", () => {
    // add one effect to the wave's own (G8L-19 seats the buildings' effects), on the first entity of a layer other than
    // objects and ground
    const scene = composeScene(
      villageInput(12, "night", null, "standard", 1),
      content,
      sceneOptions,
    );
    const layer = LAYERS.find((l) => l !== "objects" && l !== "ground" && scene.layers[l].length);
    assert(layer);
    const owner = scene.layers[layer][0]?.id;
    assert(owner);
    const spy = jest.spyOn(planModule, "planWave").mockImplementation((input) => {
      const plan = planWave(input);
      return { ...plan, effectsOn: [...plan.effectsOn, { owner, kind: "glow", family: "test" }] };
    });
    try {
      const out = parse(
        run(["profile", "--level", "12", "--light", "night", "--json"], { profile: QUICK }).stdout,
      );
      for (const l of LAYERS)
        expect([l, out.layers[l]?.animatedHosts]).toEqual([
          l,
          (full.layers[l]?.animatedHosts ?? 0) +
            (l === layer ? EFFECT_RENDER_COSTS.glow.animatedHosts : 0),
        ]);
      expect(EFFECT_RENDER_COSTS.glow.animatedHosts).toBeGreaterThan(0);
    } finally {
      spy.mockRestore();
    }
  });

  test("a counter below its reference fails too, naming --update and the commit", () => {
    const ref = file("high.json", {
      "12/night": {
        steps: {},
        layers: { objects: { ...expectedObjects, views: expectedObjects.views + 1 } },
      },
    });
    const r = profile(["--level", "12", "--light", "night"], ref);
    expect(r.code).toBe(1);
    const out = parse(r.stdout);
    expect(out.ok).toBe(false);
    expect(out.failures).toHaveLength(1);
    expect(out.failures[0]).toMatchObject({
      path: "layers.objects.views",
      expected: expectedObjects.views + 1,
      found: expectedObjects.views,
    });
    expect(out.failures[0]?.message).toContain("--update");
    expect(out.failures[0]?.message).toContain("commit");
  });

  test("--without ground makes compose build no ground tiles and no roads", () => {
    expect(groundCalls.length).toBeGreaterThan(0);
    for (const c of groundCalls) {
      // paintedGround only gates off-island decor props, which stand in objects: it stays on
      expect(c.layers).toEqual({ paintedGround: true, paintedForest: true, paintedDecor: true });
      expect(c.roads).toBeUndefined();
      expect(c.tiles).toEqual([]);
    }
  });

  test("--without ground changes what planWave and budget receive: no ground, no villageLevel", () => {
    expect(groundReceived.plans.length).toBeGreaterThan(0);
    expect(groundReceived.plans.every((g) => g === 0)).toBe(true);
    expect(groundReceived.budgets.length).toBeGreaterThan(0);
    expect(groundReceived.budgets.every((b) => b.ground === 0 && b.level === undefined)).toBe(true);
    // the wave's plan reaches budget too (it used to receive null)
    expect(groundReceived.budgets.some((b) => b.actors > 0)).toBe(true);
    // the same run with the ground kept hands both the ground and the level
    expect(forestReceived.plans.length).toBeGreaterThan(0);
    expect(forestReceived.plans.every((g) => g > 0)).toBe(true);
    expect(forestReceived.budgets.some((b) => b.ground > 0 && b.level === level)).toBe(true);
  });

  test("--without ground lowers compose.ground against the whole run", () => {
    // Deterministic clock: one tick per read, plus one tick per ground tile compose builds. Wall time
    // cannot tell the runs apart (islandOn is most of the phase and still runs), the work counted can.
    const groundMs = (args: string[]) => {
      let clock = 0;
      const spy = jest
        .spyOn(composeModule, "composeScene")
        .mockImplementation((input, c, options) =>
          composeScene(
            input,
            {
              ...c,
              groundRasterAt: (...a) => {
                const r = c.groundRasterAt(...a);
                clock += r.tiles.length;
                return r;
              },
            },
            options,
          ),
        );
      try {
        const now = () => ++clock;
        const f = file(`work-${args.length}.json`, {});
        return parse(profile(["--level", "12", "--light", "night", ...args], f, now).stdout).steps[
          "compose.ground"
        ]?.ms;
      } finally {
        spy.mockRestore();
      }
    };
    const whole = groundMs([]);
    const off = groundMs(["--without", "ground"]);
    assert(whole !== undefined && off !== undefined);
    expect(off).toBeLessThan(whole);
  });

  test("--without paintedForest turns that flag off and drops the layer", () => {
    expect(forestCalls.length).toBeGreaterThan(0);
    for (const c of forestCalls)
      expect(c.layers).toEqual({ paintedGround: true, paintedForest: false, paintedDecor: true });
    expect(withoutForest.without).toEqual(["paintedForest"]);
    expect(withoutForest.layers.paintedForest).toBeUndefined();
  });

  test("no reference file and no --update: exit 0, stderr names the file and --update", () => {
    const f = path.join(tmp, "never-written.json");
    const r = profile(["--level", "1", "--light", "day"], f);
    expect(r.code).toBe(0);
    expect(r.stderr).toContain(f);
    expect(r.stderr).toContain("--update");
    expect(fs.existsSync(f)).toBe(false);
  });
});

describe("profile's budget step under calibration spikes", () => {
  const U = 3; // a calibration, in virtual ms
  const B0 = 17; // the budget call, in virtual ms
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "profile-budget-"));
  afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

  /** A virtual clock: only the calibration (its JSON round trip) and budget() advance it. With `spikes`, the calibrations of 3 samples in 10 cost 1.8x. */
  const budgetStep = (budgetMs: number, spikes: boolean, referenceBudget?: number) => {
    let t = 0;
    let planCalls = 0;
    const stringify = JSON.stringify;
    const spies = [
      jest.spyOn(JSON, "stringify").mockImplementation((...a: Parameters<typeof stringify>) => {
        if (Array.isArray(a[0]) && a[0].length === 1500)
          t += spikes && planCalls % 10 < 3 ? 1.8 * U : U;
        return stringify(...a);
      }),
      jest.spyOn(planModule, "planWave").mockImplementation((input) => {
        planCalls++;
        return planWave(input);
      }),
      jest.spyOn(budgetModule, "budget").mockImplementation((...a) => {
        t += budgetMs;
        return budget(...a);
      }),
    ];
    try {
      const f = path.join(tmp, `ref-${referenceBudget ?? "none"}.json`);
      fs.writeFileSync(
        f,
        JSON.stringify({ "12/night": { steps: { budget: referenceBudget ?? 1 }, layers: {} } }),
      );
      return parse(profile(["--level", "12", "--light", "night"], f, () => t, OWN_COUNTS).stdout);
    } finally {
      for (const s of spies) s.mockRestore();
    }
  };
  const ratioOf = (o: Out) => {
    const s = o.steps.budget;
    assert(s);
    return s.ratio;
  };

  test("no spikes: the budget ms is B and the ratio is B over the calibration", () => {
    const o = budgetStep(B0, false);
    expect(o.steps.budget?.ms).toBe(B0);
    expect(ratioOf(o)).toBeCloseTo(B0 / U, 6);
  });

  test("no spikes: a budget 1.2x slower is inside the band, 1.3x slower is flagged (advisory)", () => {
    const r0 = ratioOf(budgetStep(B0, false));
    const ok = budgetStep(1.2 * B0, false, r0);
    expect(ok.steps.budget?.ok).toBe(true);
    const slow = budgetStep(1.3 * B0, false, r0);
    expect(slow.steps.budget?.ok).toBe(false);
    expect(slow.failures).toEqual([]); // advisory: flagged, never a failure
  });

  test("spikes on 3 samples in 10: the budget ratio stays within 5% of the quiet one, and 1.3x is still flagged (advisory)", () => {
    const r0 = ratioOf(budgetStep(B0, false));
    expect(Math.abs(ratioOf(budgetStep(B0, true)) / r0 - 1)).toBeLessThan(0.05);
    const slow = budgetStep(1.3 * B0, true, r0);
    expect(slow.steps.budget?.ok).toBe(false);
    expect(slow.failures).toEqual([]); // advisory: flagged, never a failure
  });
});
