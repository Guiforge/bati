/** @jest-environment node */
// G8L-28: the walker mechanism, on the walking fixture (the shipped content walks nobody, engine-shipped-walkers)
jest.mock("@/content/village/generated/index.node", () =>
  require("./helpers/walkingContent").walkingContent(),
);

import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as content from "@/content/village/generated/index.node";
import type { VisualStage } from "@/src/engine/behaviour/life";
import {
  FLIGHT,
  planWave,
  pointAt,
  replanWave,
  type WaveActor,
  type WaveInput,
  type WavePlan,
  type WaveSegment,
} from "@/src/engine/behaviour/plan";
import type { Point } from "@/src/engine/core/projection";
import { rngFromKey } from "@/src/engine/core/rng";
import { composeScene } from "@/src/engine/scene/compose";
import type { BuildingId, QualityLevel, Scene, SceneInput } from "@/src/engine/scene/types";

const maxed: SceneInput = JSON.parse(
  readFileSync(join(__dirname, "fixtures/engine/scene/every-building-max.json"), "utf8"),
);
const steps = content.mapAt(12).layout.steps as Record<string, number>;
const ranksAt = (level: number) =>
  Object.fromEntries(
    Object.keys(maxed.drawn).map((id) => [
      id,
      (steps[id] ?? 99) <= level ? Math.min(10, level) : 0,
    ]),
  ) as SceneInput["drawn"];
const inputAt = (level: number, light: "day" | "night", quality: QualityLevel): SceneInput => ({
  ...maxed,
  drawn: ranksAt(level),
  light,
  quality,
  village: { ...maxed.village, villageLevel: level, buildings: ranksAt(level) },
});

const LEVELS = [1, 3, 6, 9, 12];
const SEEDS = 1000;
const STEP = 16;
const HORIZON = content.tradeConfig().horizonMs;
const scenes = new Map<string, Scene>();
const sceneAt = (level: number, light: "day" | "night", quality: QualityLevel): Scene => {
  const k = `${level}:${light}:${quality}`;
  let s = scenes.get(k);
  if (!s) {
    s = composeScene(inputAt(level, light, quality), content);
    scenes.set(k, s);
  }
  return s;
};
const standingOf = (scene: Scene): BuildingId[] =>
  scene.layers.objects.filter((e) => e.kind === "building").map((e) => e.configId as BuildingId);
const stagesOf = (scene: Scene): Record<string, VisualStage> =>
  Object.fromEntries(standingOf(scene).map((id) => [id, "solid" as const]));
const staticOrder = (scene: Scene) => scene.layers.objects.filter((e) => e.rankRule === "static");

type Trial = { scene: Scene; input: WaveInput };
const trial = (
  seed: number,
  over: Partial<WaveInput> = {},
  quality: QualityLevel = "rich",
): Trial => {
  const rng = rngFromKey(`plan-${seed}`);
  const level = LEVELS[Math.floor(rng() * LEVELS.length)] as number;
  const light = rng() < 0.5 ? "day" : "night";
  const scene = sceneAt(level, light, quality);
  const input: WaveInput = {
    scene,
    content,
    day: Math.floor(rng() * 400),
    waveNumber: Math.floor(rng() * 20),
    waveSinceMount: Math.floor(rng() * 20),
    start: {},
    party: false,
    favoured: null,
    startMs: 0,
    villageLevel: level,
    light,
    band: light,
    quality,
    stages: stagesOf(scene),
    ...over,
  };
  return { scene, input };
};

const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const segEnd = (a: WaveActor) => a.segments.reduce((m, s) => Math.max(m, s.t0 + s.durationMs), 0);
const planEnd = (p: WavePlan) => p.actors.reduce((m, a) => Math.max(m, segEnd(a)), 0);
const speedOf = (segs: readonly WaveSegment[]) =>
  segs.reduce(
    (m, s) =>
      s.state === "walk" && s.durationMs > 0 ? Math.max(m, dist(s.from, s.to) / s.durationMs) : m,
    0,
  );
/** Local stand-in for pointAt, so the legacy regression does not depend on the code under test. */
const stand = (a: WaveActor, t: number): Point => {
  const segs = a.segments;
  const s = segs.find((x) => x.t0 <= t && t < x.t0 + x.durationMs);
  if (!s) {
    const prev = segs.filter((x) => x.t0 + x.durationMs <= t).at(-1);
    return prev ? prev.to : (segs[0] as WaveSegment).from;
  }
  const k = (t - s.t0) / s.durationMs;
  return [s.from[0] + (s.to[0] - s.from[0]) * k, s.from[1] + (s.to[1] - s.from[1]) * k];
};
const midWalk = (p: WavePlan, t: number) =>
  p.actors.some((a) =>
    a.segments.some((s) => s.state === "walk" && s.t0 <= t && t < s.t0 + s.durationMs),
  );

const inputOf = (seed: number): WaveInput => trial(seed, { party: seed % 2 === 0 }).input;
const planCache = new Map<number, { input: WaveInput; prev: WavePlan; T: number }>();
const caseOf = (seed: number) => {
  let c = planCache.get(seed);
  if (!c) {
    const input = inputOf(seed);
    const prev = planWave(input);
    const r = rngFromKey(`replan-${seed}`);
    c = { input, prev, T: Math.floor(r() * (HORIZON + 2000)) };
    planCache.set(seed, c);
  }
  return c;
};
const replanInput = (input: WaveInput, prev: WavePlan, T: number): Omit<WaveInput, "start"> => {
  const { start: _s, ...rest } = input;
  return { ...rest, waveNumber: input.waveNumber + 1, startMs: prev.startMs + T };
};

describe("pointAt", () => {
  const seg = (from: Point, to: Point, t0: number, durationMs: number): WaveSegment => ({
    state: "walk",
    from,
    to,
    t0,
    durationMs,
    rank: 0,
    rankFrom: 0,
  });
  const actor: WaveActor = {
    id: "trader:x",
    kind: "trader",
    configId: "x",
    steps: [],
    segments: [seg([0, 0], [100, 50], 1000, 1000), seg([100, 50], [100, 150], 3000, 2000)],
  };

  test("holds the first from before the plan, interpolates mid-walk, holds in a gap and after", () => {
    expect(
      [0, 999, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 9000].map((t) => pointAt(actor, t)),
    ).toEqual([
      [0, 0],
      [0, 0],
      [0, 0],
      [50, 25],
      [100, 50],
      [100, 50],
      [100, 50],
      [100, 100],
      [100, 150],
      [100, 150],
    ]);
  });
});

function offenders(
  seed: number,
  prev: WavePlan,
  res: WavePlan,
  before: WaveActor,
  a: WaveActor,
  T: number,
): unknown[] {
  const bad: unknown[] = [];
  const first = a.segments[0];
  const here = pointAt(before, T);
  if (first && dist(first.from, here) > 1e-6)
    bad.push({ seed, id: a.id, T, startsAt: first.from, here });
  const bridged =
    first?.state === "walk" &&
    first.t0 === 0 &&
    dist(first.from, first.to) > 0 &&
    a.segments.length > 1;
  const bound = Math.max(speedOf(before.segments), speedOf(a.segments.slice(bridged ? 1 : 0)));
  if (bridged && speedOf([first]) > bound + 1e-9)
    bad.push({ seed, id: a.id, bridgeSpeed: speedOf([first]), bound });
  const end = res.startMs + planEnd(res);
  const at = (abs: number) =>
    abs < res.startMs ? pointAt(before, abs - prev.startMs) : pointAt(a, abs - res.startMs);
  let last = at(prev.startMs);
  for (let abs = prev.startMs + STEP; abs <= end; abs += STEP) {
    const p = at(abs);
    const d = dist(last, p);
    if (d > bound * STEP + 1e-6) bad.push({ seed, id: a.id, t: abs - prev.startMs, d, bound });
    last = p;
  }
  return bad;
}

/** A crossing bird whose glide has ended by T (G8L-28): off the island, its next glide starts off the other side. */
const pastGlide = (a: WaveActor, before: WaveActor, T: number) =>
  a.kind === "air" && T >= segEnd(before);

/** Every replanned actor's offenders into `bad`; a crossing bird past its glide (G8L-28) is off the island and its next
 * glide starts off the other side, the one jump crossing() is built to hide (bridged, its shadow glided back over the
 * whole island): its jump goes into `off` instead. */
function sortJumps(
  seed: number,
  prev: WavePlan,
  res: WavePlan,
  T: number,
  bad: unknown[],
  off: number[],
) {
  for (const a of res.actors) {
    const before = prev.actors.find((x) => x.id === a.id);
    if (!before) continue;
    if (pastGlide(a, before, T)) off.push(dist(pointAt(before, T), a.segments[0]?.from ?? [0, 0]));
    else bad.push(...offenders(seed, prev, res, before, a, T));
  }
}

describe("replanWave", () => {
  test("no actor jumps: every sampled step stays within its walk speed, the bridge included", () => {
    const bad: unknown[] = [];
    const offIsland: number[] = [];
    let nonTrivial = 0;
    for (let seed = 0; seed < SEEDS; seed++) {
      const { input, prev, T } = caseOf(seed);
      const res = replanWave(replanInput(input, prev, T), prev);
      if (midWalk(prev, T)) nonTrivial++;
      sortJumps(seed, prev, res, T, bad, offIsland);
    }
    expect(bad).toEqual([]);
    // each skipped jump runs from one glide's far end to the next one's start: twice FLIGHT.reach, within the rise
    expect(offIsland.filter((d) => Math.abs(d - 2 * FLIGHT.reach) > FLIGHT.rise)).toEqual([]);
    expect(nonTrivial).toBeGreaterThan(100);
  });

  test("at or after prev's end, a replan is planWave from prev.ends", () => {
    for (let seed = 0; seed < 50; seed++) {
      const { input, prev } = caseOf(seed);
      const T = planEnd(prev) + (seed % 3) * 500;
      const { start: _s, ...rest } = input;
      const next = { ...rest, waveNumber: input.waveNumber + 1, startMs: prev.startMs + T };
      expect(replanWave(next, prev)).toEqual(planWave({ ...next, start: prev.ends }));
    }
  });

  test("legacy: planning from prev.ends mid-walk teleports actors past their speed", () => {
    let jumps = 0;
    for (let seed = 0; seed < SEEDS; seed++) {
      const { input, prev, T } = caseOf(seed);
      const next = planWave({ ...replanInput(input, prev, T), start: prev.ends });
      const bad = next.actors.some((a) => {
        const before = prev.actors.find((x) => x.id === a.id);
        const f = a.segments[0];
        if (!before || !f) return false;
        return dist(stand(before, T), f.from) > speedOf(before.segments) * STEP + 1e-6;
      });
      if (bad) jumps++;
    }
    expect(jumps).toBeGreaterThan(0);
  });
});
