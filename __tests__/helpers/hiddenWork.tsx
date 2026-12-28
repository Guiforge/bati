// The shared rig of the hidden-work suites (village-engine-hidden-work*.test.tsx): the per-wave commit probe and its
// helpers, split out so the 40 (level, day) seeds run in four files, one per jest worker. Each suite keeps its own
// jest.mock calls (a mock is hoisted per file).
import assert from "node:assert/strict";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Profiler } from "react";
import { AccessibilityInfo } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import type { ClockModes } from "@/components/village/engine/runtime/useClock";
import { villageRuntime } from "@/components/village/engine/runtime/villageRuntime";
import { VillageMap } from "@/components/village/engine/VillageMap";
import * as plan from "@/src/engine/behaviour/plan";
import { villageInput } from "@/tools/engine/scene-cmd";

export const PROFILER = "map";
export const IMAGE = "ViewManagerAdapter_ExpoImage";
export const on: ClockModes = {
  focused: true,
  reducedMotion: false,
  fige: false,
  e2e: false,
  paused: false,
};
export const advance = (ms: number) => act(() => jest.advanceTimersByTime(ms));
export const flush = () => act(async () => {});

/** Fake timers, a fresh runtime and no screen reader before each test; mocks cleared after (see the comment there). */
export const hooks = () => {
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask", "setImmediate"] });
    villageRuntime.t = 0;
    villageRuntime.camera = undefined;
    villageRuntime.lastCelebratedKey = undefined;
    jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false);
  });
  afterEach(() => {
    jest.useRealTimers();
    // A mocked host component records every render's props in mock.calls: 400 MB a life, kept across tests unless cleared.
    jest.clearAllMocks();
    jest.restoreAllMocks();
  });
};

// ---- G6-27: the per-wave guards. A ready map (ground laid out, every image loaded) plans waves on the life clock.
export const LEVEL = 12;
export const WAVE = 15000;
// SPEC Hidden work 1: a leg is each instant at which a trader's drawn sheet or depth rank changes, counted per trader
// over its consecutive segments (the sheet: idle, or walking toward or away from the viewer); animals never count.
const sheet = (g: plan.WaveSegment) =>
  g.state !== "walk" ? "idle" : g.to[1] < g.from[1] ? "back" : "front";
export const isLeg = (was: plan.WaveSegment | undefined, g: plan.WaveSegment) =>
  was !== undefined && (sheet(was) !== sheet(g) || (was.rank ?? 0) !== (g.rank ?? 0));
const legs = (p: plan.WavePlan) =>
  p.actors
    .filter((a) => a.kind === "trader")
    .reduce(
      (n, a) =>
        n +
        a.segments.filter((g, i) => {
          const was = a.segments[i - 1];
          return isLeg(was, g);
        }).length,
      0,
    );
// The clock times a commit may land at: the wave start, and each leg's segment start and rank lead (SPEC Hidden work 1),
// floored as jest's fake timers fire them (@sinonjs/fake-timers truncates a delay with parseInt, and the probe's clock
// moves in whole ms): a lead due at 4323.5 commits at 4323, which the cut halfway to a leg at
// 4324 (also 4323) put in the step before 4323.5 and counted as stray.
const legTimesExact = (p: plan.WavePlan) => [
  p.startMs,
  ...p.actors
    .filter((a) => a.kind === "trader")
    .flatMap((a) =>
      a.segments.flatMap((g, i) => {
        const was = a.segments[i - 1];
        const leg = isLeg(was, g);
        return leg ? [p.startMs + g.t0, p.startMs + g.rankFrom] : [];
      }),
    ),
];
const legTimes = (p: plan.WavePlan) => legTimesExact(p).map(Math.floor);
// When the wave's last segment starts or ends, in ms from the wave start; a trader's last act outlives the wave (plan.ts
// holdMs), so its end changes nothing here.
const lastChange = (p: plan.WavePlan) =>
  Math.max(
    0,
    ...p.actors
      .flatMap((a) => a.segments.flatMap((s) => [s.t0, s.t0 + s.durationMs]))
      .filter((t) => t < WAVE),
  );
// Every instant of the wave where a segment starts or ends (after 0, inside the horizon), with the actors changing.
export const changeInstants = (p: plan.WavePlan) => {
  const at = new Map<number, Set<string>>();
  for (const a of p.actors)
    for (const g of a.segments)
      for (const t of [g.t0, g.t0 + g.durationMs])
        if (t > 0 && t < 14000) at.set(t, (at.get(t) ?? new Set()).add(a.id));
  return at;
};
// The ground is the baked tile images: the map is laid out and ready when each of them fired onLoad.
const TILE = "ground:ground.raster@";
export const tileImages = () =>
  screen.root?.queryAll((n) => n.type === IMAGE && String(n.props.testID).startsWith(TILE), {
    includeSelf: true,
  }) ?? [];
export const settleReady = async () => {
  await flush();
  const root = screen.root;
  assert(root);
  for (const h of tileImages()) await fireEvent(h, "load", { nativeEvent: { source: {} } });
  for (const h of root.queryAll((n) => n.type === IMAGE, { includeSelf: true }))
    await fireEvent(h, "load", { nativeEvent: { source: {} } });
  await flush();
};
export const readyMap = (
  onRender?: () => void,
  level = LEVEL,
  day = 1,
  light: "day" | "night" = "day",
) => {
  const map = (
    <GestureHandlerRootView>
      <VillageMap input={villageInput(level, light, null, "rich", day)} life={on} />
    </GestureHandlerRootView>
  );
  return onRender ? (
    <Profiler id={PROFILER} onRender={onRender}>
      {map}
    </Profiler>
  ) : (
    map
  );
};
export const resetRuntime = () =>
  Object.assign(villageRuntime, {
    ends: {},
    waveSinceMount: 0,
    facing: {},
    plan: null,
    drawnInput: null,
  });

// Spies planWave (the real one runs) and returns the plans in order.
export const planned = (onPlan?: () => void) => {
  const plans: plan.WavePlan[] = [];
  const real = plan.planWave;
  jest.spyOn(plan, "planWave").mockImplementation((i) => {
    onPlan?.();
    const p = real(i);
    plans.push(p);
    return p;
  });
  return plans;
};

// Commits of waves 0-3 (one rich life) of a ready map, split into the wave proper and the quiet after its last segment change.
// The commits of the night rerender itself, kept out of the waves' count.
export const night = { commits: 0 };
// `nightAt`: the clock time the app's input turns to night, held by the map until the next wave boundary.
export const commitsPerWave = async (level: number, day: number, nightAt?: number) => {
  let commits = 0;
  const atPlan: number[] = [];
  const plans = planned(() => atPlan.push(commits));
  const onRender = () => commits++;
  const { rerender } = await render(readyMap(onRender, level, day));
  await settleReady();
  // Wave 0 is planned inside settleReady: its start commits are the ones since that call.
  const startOf0 = commits - (atPlan[0] ?? commits);
  // The clock stops at each wave start, then at the plan's own times: halfway between two of them (the plans known so far
  // and the wave starts), and on a 100 ms grid only away from them. A leg's timer reads the wave clock, which can run a few
  // ms ahead of jest's, so a fixed grid let a commit due just after a grid point land in the step before it; a cut halfway
  // never sits that close.
  const STEP = 100;
  const total = 4 * WAVE;
  const starts = [0, WAVE, 2 * WAVE, 3 * WAVE, total];
  const nextCut = (t: number) => {
    const times = [...new Set([...starts, ...plans.flatMap(legTimes)])].sort((a, b) => a - b);
    const cuts = [...starts.slice(1), ...(nightAt === undefined ? [] : [nightAt])];
    for (let i = 1; i < times.length; i++)
      cuts.push(Math.floor(((times[i - 1] as number) + (times[i] as number)) / 2));
    for (let g = (Math.floor(t / STEP) + 1) * STEP; g <= t + 3 * STEP; g += STEP)
      if (times.every((x) => Math.abs(x - g) > STEP / 2)) cuts.push(g);
    return Math.min(...cuts.filter((c) => c > t));
  };
  const steps: { lo: number; hi: number; c: number }[] = []; // commits of the clock from lo (excluded) to hi
  let last = commits;
  for (let t = 0; t < total; ) {
    const hi = nextCut(t);
    await advance(hi - t);
    steps.push({ lo: t, hi, c: commits - last });
    if (hi === nightAt) {
      const was = commits;
      await rerender(readyMap(onRender, level, day, "night"));
      night.commits = commits - was;
    }
    last = commits;
    t = hi;
  }
  const sum = (keep: (st: { lo: number; hi: number }) => boolean) =>
    steps.filter(keep).reduce((n, st) => n + st.c, 0);
  // The clock stops on the boundary of wave 4 (`total`), which plans it there: its commits are the next window's, not these four's.
  expect(plans.slice(0, 4).map((p) => p.startMs)).toEqual([0, WAVE, 2 * WAVE, 3 * WAVE]);
  expect(plans.slice(4).map((p) => p.startMs)).toEqual(plans.length > 4 ? [total] : []);
  return plans.slice(0, 4).map((p) => {
    const quiet = p.startMs + lastChange(p) + 200;
    // The step ending at the start holds the wave's own start commits; wave 0's are counted from its planWave call.
    const first = p.startMs === 0 ? steps[0] : steps.find((st) => st.hi === p.startMs);
    const next = steps.find((st) => st.hi === p.startMs + WAVE);
    assert(first && next);
    const inWave = (st: { hi: number }) => st.hi >= first.hi && st.hi <= quiet;
    const times = legTimes(p);
    return {
      legs: legs(p),
      wave: sum(inWave) + (p.startMs === 0 ? startOf0 : 0),
      between: sum((st) => st.hi > quiet && st.hi < next.hi),
      // The wave's start and its plan are one commit (SPEC: the 1 of 1 + legs).
      start: p.startMs === 0 ? startOf0 : first.c,
      // The ends of the steps that commit with no trader leg in them: an animal, or a reorder no leg explains.
      stray: steps.flatMap((st) =>
        st.c > 0 && inWave(st) && !times.some((x) => x > st.lo && x <= st.hi) ? [st.hi] : [],
      ),
    };
  });
};

// Levels 6 and 12, days 1-20, waves 0-3: 160 plans, never one seed (the bound held on one seed by luck before).
// `part` 0 to 3 is a quarter of the 40 seeds, one per suite file.
export const seedsOf = (part: 0 | 1 | 2 | 3) =>
  [6, 12]
    .flatMap((level) => Array.from({ length: 20 }, (_, i) => [level, i + 1] as const))
    .slice(part * 10, part * 10 + 10);

/** The per-wave seed test, the same in each of the four files, with the setup it needs. */
export const seedSuite = (part: 0 | 1 | 2 | 3) => {
  describe("hidden work per wave on a ready map", () => {
    beforeEach(resetRuntime);
    test.each(seedsOf(part))(
      "level %i day %i: each of waves 0-3 commits at most 1 + legs, only at a leg, and 0 between waves",
      async (level, day) => {
        const seen = await commitsPerWave(level, day);
        expect(seen.map((s) => ({ ...s, wave: s.wave <= 1 + s.legs }))).toEqual(
          seen.map((s) => ({ ...s, wave: true, between: 0, stray: [], start: 1 })),
        );
      },
      120000,
    );
  });
};
