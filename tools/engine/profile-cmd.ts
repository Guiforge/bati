// `profile`: the time of each step and the counters of each layer, against the committed reference.

import fs from "node:fs";
import path from "node:path";
import * as content from "@/content/village/generated/index.node";
import { maskOf } from "@/content/village/generated/masks";
import { staticOrder } from "@/content/village/generated/order";
import { roadsAt } from "@/content/village/generated/roads";
import { shadowsOf } from "@/content/village/generated/shadows";
import type { VisualStage } from "@/src/engine/behaviour/life";
import { planWave, type WavePlan } from "@/src/engine/behaviour/plan";
import { budget } from "@/src/engine/scene/budget";
import { drawnStage } from "@/src/engine/scene/buildings";
import { composeScene } from "@/src/engine/scene/compose";
import type { DecodeMb } from "@/src/engine/scene/decode";
import { standingAt } from "@/src/engine/scene/ground";
import { LAYERS } from "@/src/engine/scene/kinds";
import { maxLevel } from "@/src/engine/scene/square";
import type { ComposePhase, Scene } from "@/src/engine/scene/types";
import { at0 } from "./at0";
import { runBudget } from "./budget-cmd";
import { ROOT } from "./format";
import { bad, flagError, flagsOf, line, type Result, villageInput } from "./scene-cmd";

export type ProfileDeps = {
  /** Path of profile.json; default docs/architecture/engine/profile.json. */
  reference?: string;
  /** The clock in ms; default process.hrtime (performance.now is whole ms under jest). */
  now?: () => number;
  /** Samples and batch size; default SAMPLES and BATCH. The counters do not depend on them, only the step times. */
  samples?: number;
  batch?: number;
};

type Counters = Record<
  "views" | "svgs" | "paths" | "drawnScreens" | "decodedMb" | "animatedHosts",
  number
>;
type Reference = Record<
  string,
  { steps: Record<string, number>; layers: Record<string, Counters> }
>;
type Failure = { path: string; expected: number; found: number; message?: string };
type Screen = { density: number; viewport: { w: number; h: number } };

const LIST = "--json | --level | --light | --without | --update";
const PHASES: readonly ComposePhase[] = [
  "ground",
  "buildings",
  "shadows",
  "decor",
  "skirts",
  "order",
];
// budget's own screen, so the counters are those of the screen budget counts. Read once per process: budget composes scenes of its own, which only the first profile run of a process makes.
// shortcut: about 0.3 s on the first profile run; gone when budget-cmd exports its screen.
let screenRead: Screen | undefined;
// typed on DecodeMb, so a column added there is a compile error here
const DECODE_KEYS: Record<keyof DecodeMb, true> = { "2": true, "2.625": true, "3": true };
const screenOf = () => {
  screenRead ??= (JSON.parse(runBudget(["--json"]).stdout) as { env: Screen }).env;
  if (!(String(screenRead.density) in DECODE_KEYS))
    throw new Error(`profile: budget's density ${screenRead.density} has no decode.mb column`);
  return screenRead;
};
const SAMPLES = 5;
// Each sample is the best ratio of a fixed batch: load only ever adds time, so the fastest pair is the closest to the cost. Budget excepted (see measured.budget).
const BATCH = 10;
const LIMIT = 1.25;
const CALIBRATION_ROWS = 1500;
const median = (xs: readonly number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1] ?? 0;

// 8 MB, past the caches: the steps walk a working set that large, and memory contention slows them as it slows this.
const FAR = new Float64Array(1 << 20).map((_, i) => i % 97);
const FAR_READS = 60_000;

/** A fixed piece of work shaped like the steps (entities with poses and slots, a Map by id, a depth sort, a JSON round trip, reads scattered over a large buffer): a step is read against what this machine does in it, under the same load. */
function calibrate(): number {
  const rows = Array.from({ length: CALIBRATION_ROWS }, (_, i) => ({
    id: `kind/${(i * 7919) % CALIBRATION_ROWS}`,
    pose: { x: (i * 37) % 1000, y: (i * 91) % 1000, w: 64, h: 48 },
    slot: [{ part: "body", visual: `v${i % 7}` }],
  }));
  const byId = new Map(rows.map((r) => [r.id, r]));
  rows.sort((a, b) => a.pose.y + a.pose.h - (b.pose.y + b.pose.h) || (a.id < b.id ? -1 : 1));
  let far = 0;
  for (let i = 0, j = 1; i < FAR_READS; i++) {
    j = (Math.imul(j, 1103515245) + 12345) & (FAR.length - 1);
    far += at0(FAR, j);
  }
  return byId.size + JSON.parse(JSON.stringify(rows)).length + far;
}

/** The content tables one run reads, loaded cold. */
function loadContent(n: number) {
  for (const key of Object.keys(require.cache))
    if (key.includes("/content/village/generated/")) delete require.cache[key];
  // every table the later steps read, or the first of them to read one pays its load
  for (const [name, get] of Object.entries(content))
    if (name.endsWith("Config") && typeof get === "function") (get as () => unknown)(); // the kind configs take no argument
  content.mapAt(n);
  content.groundRasterAt(n, "day");
  content.groundRasterAt(n, "night");
  roadsAt(n);
  staticOrder();
  for (const id of standingAt(content, n)) {
    content.buildingOf(id);
    shadowsOf(id);
  }
  // shortcut: maskOf keeps its decoded masks in a Map of its own module, so the content step never re-pays a mask decode; time it when a mask format change makes that cost matter.
}

const ADDITIVE = ["views", "svgs", "paths", "drawnScreens", "animatedHosts"] as const;

/** One layer's counters, on a scene holding only it. The ground's also carry the shadows the other layers' casters throw into its tiles: whole scene minus the other layers. */
const countersOf = (
  scene: Scene,
  layer: (typeof LAYERS)[number],
  light: "day" | "night",
  n: number,
  plan: WavePlan,
  screen: Screen,
) => {
  const alone = (l: (typeof LAYERS)[number]) =>
    ({
      ...scene,
      layers: {
        ...(Object.fromEntries(LAYERS.map((k) => [k, []])) as unknown as Scene["layers"]),
        [l]: scene.layers[l],
      },
    }) satisfies Scene;
  // actors, walkers and door glows are objects', an effect is its owner's layer's
  const planFor = (l: (typeof LAYERS)[number]): WavePlan => {
    const owned = new Set(scene.layers[l].map((e) => e.id));
    const objects = l === "objects";
    return {
      ...plan,
      actors: objects ? plan.actors : [],
      walkers: objects ? plan.walkers : [],
      effectsOn: plan.effectsOn.filter((f) => owned.has(f.owner)),
    };
  };
  const own = budgetOf(
    alone(layer),
    planFor(layer),
    light,
    screen,
    layer === "ground" ? n : undefined,
  );
  if (layer !== "ground") return own;
  const whole = budgetOf(scene, plan, light, screen, n);
  const others = LAYERS.filter((l) => l !== "ground").map((l) =>
    budgetOf(alone(l), planFor(l), light, screen),
  );
  const out = { ...own };
  for (const k of ADDITIVE) out[k] = whole[k] - others.reduce((t, o) => t + o[k], 0);
  return out;
};

function budgetOf(
  scene: Scene,
  plan: WavePlan,
  light: "day" | "night",
  { density, viewport }: Screen,
  villageLevel?: number,
): Counters {
  const r = budget(
    scene,
    plan,
    "standard",
    {
      light,
      density,
      viewport,
      zoomLevel: 0,
      zone: scene.bounds,
      ...(villageLevel === undefined ? {} : { villageLevel }),
    },
    { ...content, shadowsOf },
  );
  return {
    views: r.total.hostViews,
    svgs: r.total.svgs,
    paths: r.lines.pathViews.value,
    drawnScreens: r.lines.svgDrawnScreens.value,
    decodedMb: Math.max(...r.decode.mb[String(density) as keyof DecodeMb]),
    animatedHosts: r.total.animatedHosts,
  };
}

type Measured = Record<string, { ms: number; ratio: number }>;

/** Each step against its reference ratio, advisory: flagged, never a failure (Guillaume, 2026-11-19); each counter against its reference, blocking. After --update, the reference is what was just written. */
function verdict(
  ref: Reference[string] | undefined,
  measured: Measured,
  layers: Record<string, Counters>,
) {
  const failures: Failure[] = [];
  const steps = Object.fromEntries(
    Object.entries(measured).map(([name, { ms, ratio }]) => {
      const expected = ref?.steps[name] ?? null;
      const ok = expected === null || ratio <= expected * LIMIT;
      return [name, { ms, ratio, reference: expected, ok }];
    }),
  );
  for (const [layer, counters] of Object.entries(layers))
    for (const [name, found] of Object.entries(counters)) {
      const expected = ref?.layers[layer]?.[name as keyof Counters];
      if (expected !== undefined && found !== expected)
        failures.push({
          path: `layers.${layer}.${name}`,
          expected,
          found,
          message: `layers.${layer}.${name} is ${found}, its reference ${expected}: if this change is meant, re-base with profile --update and give the reason in the commit`,
        });
    }
  return { steps, failures };
}

type Args = { n: number; light: "day" | "night"; without: string[]; update: boolean };

/** The flags of `profile`, or the exit 2 result. */
function argsOf(argv: readonly string[]): Result | Args {
  const asJson = argv.includes("--json");
  const update = argv.includes("--update");
  const flags = flagsOf(
    argv.filter((a) => a !== "--update"),
    ["--level", "--light", "--without"],
  );
  const failed = flagError(flags, asJson, LIST, "profile");
  if (failed) return failed;
  const max = maxLevel(content);
  const rawLevel = flags.values.get("--level") ?? null;
  const n = rawLevel === null ? max : Number(rawLevel);
  if (!(/^\d+$/.test(rawLevel ?? "1") && n >= 1 && n <= max))
    return bad("level", `an integer from 1 to ${max}`, rawLevel, asJson);
  const light = flags.values.get("--light") ?? "day";
  if (light !== "day" && light !== "night") return bad("light", "day | night", light, asJson);
  const without = (flags.values.get("--without") ?? "").split(",").filter(Boolean);
  const unknown = without.find((l) => !(LAYERS as readonly string[]).includes(l));
  if (unknown !== undefined) return bad("without", LAYERS.join(" | "), unknown, asJson);
  if (update && without.length > 0)
    return bad(
      "update",
      "no --without: a reference is of the whole village",
      without.join(","),
      asJson,
    );
  return { n, light, without, update };
}

export function runProfile(argv: readonly string[], deps: ProfileDeps = {}): Result {
  const asJson = argv.includes("--json");
  const args = argsOf(argv);
  if ("code" in args) return args;
  const { n, light, without, update } = args;

  const now = deps.now ?? (() => Number(process.hrtime.bigint()) / 1e6);
  const screen = screenOf();
  const time = (f: () => void) => {
    const start = now();
    f();
    return now() - start;
  };
  const used: number[] = []; // keeps V8 from dropping the calibration loop
  const sums = new Map<ComposePhase, number>();
  const timer = <T>(phase: ComposePhase, runPhase: () => T): T => {
    const start = now();
    const out = runPhase();
    sums.set(phase, (sums.get(phase) ?? 0) + now() - start);
    return out;
  };
  // shortcut: SceneInput.layers has no flag per layer (paintedGround only gates off-island props, in objects): paintedForest goes through it, the ground through no roads and no raster tiles, every other layer is composed and then dropped; upgrade when SceneInput gains a ground switch.
  const input = () => {
    const i = villageInput(n, light, null, "standard", 1);
    return {
      ...i,
      layers: {
        ...i.layers,
        paintedForest: i.layers.paintedForest && !without.includes("paintedForest"),
      },
    };
  };
  const noGround = without.includes("ground");
  const sceneContent = noGround
    ? {
        ...content,
        groundRasterAt: (...a: Parameters<typeof content.groundRasterAt>) => ({
          ...content.groundRasterAt(...a),
          tiles: [],
        }),
      }
    : content;
  const compose = (t: typeof timer) =>
    composeScene(input(), sceneContent, {
      ...(noGround ? {} : { roads: roadsAt }),
      shadows: shadowsOf,
      order: staticOrder(),
      masks: maskOf,
      timer: t,
    });
  const composed = compose(timer);
  // The layers are dropped from the composed scene: the compose steps stay those of the whole map, planWave, budget and the counters lose them.
  const scene: Scene = {
    ...composed,
    layers: Object.fromEntries(
      LAYERS.map((l) => [l, without.includes(l) ? [] : composed.layers[l]]),
    ) as Scene["layers"],
  };
  const stages: Record<string, VisualStage> = Object.fromEntries(
    standingAt(content, n).flatMap((id) => {
      const found = drawnStage(content.buildingOf(id), n, 0, light);
      return found ? [[id, found.stage as VisualStage]] : [];
    }),
  );
  const waveInput = {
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
    quality: "standard",
    stages,
  } as const;
  const plan = planWave(waveInput);

  const calib = () => time(() => used.push(calibrate()));
  const sample = () => {
    sums.clear();
    // Each step between two calibrations, the one after it shared with the next step: a burst of load on
    // either side moves the step and its calibration together. The five compose phases share composeScene's.
    let before = calib();
    const between = (f: () => void) => {
      const ms = time(f);
      const after = calib();
      const c = (before + after) / 2;
      before = after;
      return { ms, ratio: ms / c, calib: c };
    };
    const { calib: c } = between(() => compose(timer));
    const phases = PHASES.map((p) => {
      const ms = sums.get(p) ?? 0;
      return [`compose.${p}`, { ms, ratio: ms / c, calib: c }] as const;
    });
    const loaded = between(() => loadContent(n));
    const waved = between(() => planWave(waveInput));
    const budgeted = between(() => budgetOf(scene, plan, light, screen, noGround ? undefined : n));
    return [
      ["content", loaded] as const,
      ...phases,
      ["planWave", waved] as const,
      ["budget", budgeted] as const,
    ];
  };
  sample(); // warm-up
  // Sample i: per step but budget, its best pair of the batch. A reference is the median of three times the samples, so its own noise stays out of every later run's band.
  const budgetPairs: { ms: number; calib: number }[] = [];
  const perRun = deps.samples ?? SAMPLES;
  const samples = Array.from({ length: update ? 3 * perRun : perRun }, () => {
    const batch = Array.from({ length: deps.batch ?? BATCH }, sample);
    for (const s of batch) for (const [name, p] of s) if (name === "budget") budgetPairs.push(p);
    return (batch[0] ?? []).map(([name], i) => {
      const pairs = batch.map((s) => s[i]?.[1] ?? { ms: 0, ratio: 0, calib: 0 });
      const best = pairs.reduce((x, y) => (y.ratio < x.ratio ? y : x));
      return { name, ...best };
    });
  });
  const calibrationMs = median(samples.flatMap((s) => s.map((x) => x.calib)));
  const stepNames = (samples[0] ?? []).map((s) => s.name);
  const measured = Object.fromEntries(
    stepNames.map((name, i) => {
      const of = (k: "ms" | "ratio") => median(samples.map((s) => s[i]?.[k] ?? 0));
      return [name, { ms: of("ms"), ratio: of("ratio") }];
    }),
  );
  // budget alone: median ms over median calibration of all its pairs. Its ms barely moves under load while its calibration spikes, so a best pair follows the spike.
  const budgetMs = median(budgetPairs.map((p) => p.ms));
  const budgetCalib = median(budgetPairs.map((p) => p.calib));
  measured.budget = { ms: budgetMs, ratio: budgetMs / budgetCalib }; // a zero calibration fails, as the other steps do

  const layers = Object.fromEntries(
    LAYERS.filter((l) => !without.includes(l)).map((l) => [
      l,
      countersOf(scene, l, light, n, plan, screen),
    ]),
  );

  const file = deps.reference ?? path.join(ROOT, "docs/architecture/engine/profile.json");
  // no file yet: nothing to compare, and --update starts it
  const missing = !fs.existsSync(file);
  const reference = (missing ? {} : JSON.parse(fs.readFileSync(file, "utf8"))) as Reference;
  const key = `${n}/${light}`;
  const entry = update && {
    steps: Object.fromEntries(
      stepNames.map((s) => [s, Number((measured[s]?.ratio ?? 0).toPrecision(3))]),
    ),
    layers,
  };
  if (entry) {
    const merged = Object.fromEntries(
      Object.entries({ ...reference, [key]: entry }).sort(([a], [b]) => (a < b ? -1 : 1)),
    );
    fs.writeFileSync(file, `${JSON.stringify(merged, null, 2)}\n`);
  }
  const { steps, failures } = verdict(entry || reference[key], measured, layers);
  const ok = failures.length === 0;
  const out = { ok, level: n, light, without, calibrationMs, steps, layers, failures };
  const text = [
    ...Object.entries(steps).map(
      ([name, s]) =>
        `${name}: ${s.ms.toFixed(2)} ms, ratio ${s.ratio.toFixed(3)}${s.ok ? "" : " over (advisory)"}\n`,
    ),
    ...Object.entries(layers).map(
      ([name, c]) =>
        `${name}: ${Object.entries(c)
          .map(([k, v]) => `${k} ${v}`)
          .join(", ")}\n`,
    ),
    ...failures.map(
      (f) => `fail ${f.message ?? `${f.path}: expected ${f.expected}, found ${f.found}`}\n`,
    ),
  ].join("");
  return {
    code: ok ? 0 : 1,
    stdout: asJson ? line(out) : text,
    stderr:
      missing && !update ? `no reference at ${file}: nothing to compare, --update starts it\n` : "",
  };
}
