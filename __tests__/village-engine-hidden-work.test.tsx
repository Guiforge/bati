import "./helpers/gestureRuntime";
import assert from "node:assert/strict";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Profiler, StrictMode } from "react";
import { AccessibilityInfo, View } from "react-native";
import { GestureHandlerRootView, State } from "react-native-gesture-handler";
import { fireGestureHandler, getByGestureTestId } from "react-native-gesture-handler/jest-utils";
import * as Reanimated from "react-native-reanimated";
import * as content from "@/components/village/engine/content";
import type { ClockModes } from "@/components/village/engine/runtime/useClock";
import { villageRuntime } from "@/components/village/engine/runtime/villageRuntime";
import { VillageMap } from "@/components/village/engine/VillageMap";
import * as plan from "@/src/engine/behaviour/plan";
import * as compose from "@/src/engine/scene/compose";
import type { QualityLevel } from "@/src/engine/scene/types";
import { villageInput } from "@/tools/engine/scene-cmd";

// The shipped villagers paint one image for every sheet, so a sheet swap moves no host: give each role's walkBack its own painting.
jest.mock("@/components/village/engine/content", () => {
  const actual = jest.requireActual("@/components/village/engine/content");
  const { distinctSheets } = require("./helpers/walkingContent");
  return Object.defineProperty({ ...actual }, "art", {
    enumerable: true,
    get: () => distinctSheets(actual.art),
  });
});

// Records every handle useFrameCallback returns (the export is not configurable, so spyOn cannot).
const frameHandles: { isActive: boolean }[] = [];
jest.mock("react-native-reanimated", () => {
  const actual = jest.requireActual("react-native-reanimated");
  return new Proxy(actual, {
    get: (target, key, receiver) =>
      key === "useFrameCallback"
        ? (...a: unknown[]) => {
            const h = target.useFrameCallback(...a);
            frameHandles.push(h);
            return h;
          }
        : Reflect.get(target, key, receiver),
  });
});

// The hidden-work guards of SPEC "Hidden work, guarded in jest". This file holds the life-level guards
// (G5-16). G6-27 adds the per-wave ones (commits per wave, host nodes per segment change, planWave once
// per wave) as new describe blocks using the helpers below.

const PROFILER = "map";
const IMAGE = "ViewManagerAdapter_ExpoImage";
const on: ClockModes = { focused: true, reducedMotion: false, fige: false, e2e: false };
const LIFE = content.mapMeta.quality.rich.lifeAfterTouchMs;
const advance = (ms: number) => act(() => jest.advanceTimersByTime(ms));
const flush = () => act(async () => {});
const input = (q: QualityLevel = "rich", day = 1) => villageInput(6, "day", null, q, day);
const wrap = (q: QualityLevel, strict = false, day = 1) => {
  const map = (
    <GestureHandlerRootView>
      <VillageMap input={input(q, day)} life={on} />
    </GestureHandlerRootView>
  );
  return strict ? <StrictMode>{map}</StrictMode> : map;
};

// Everything the map needs to settle: layout, then every timer (fade, wait) fired.
const settle = async () => {
  await flush();
  await act(() =>
    fireEvent(screen.getByTestId("village-map", { hidden: true }), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 800 } },
    }),
  );
};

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

describe("one full life of the clock", () => {
  test("a Profiler around the map counts 0 commits after the life ends", async () => {
    let commits = 0;
    await render(
      <Profiler id={PROFILER} onRender={() => commits++}>
        {wrap("rich")}
      </Profiler>,
    );
    await settle();
    await advance(LIFE / 2);
    expect(jest.getTimerCount()).toBeGreaterThan(0);
    await advance(LIFE / 2 + 1000);
    expect(villageRuntime.t).toBe(LIFE);
    const atEnd = commits;
    expect(atEnd).toBeGreaterThan(0);
    await advance(60000);
    expect(commits).toBe(atEnd);
  });

  test("after the life: no scheduleOnRN call, no active frame callback, no timer left", async () => {
    frameHandles.length = 0;
    // gestureRuntime mocks the module without __esModule, so the import namespace is a copy: spy on the mock itself.
    const schedule = jest.spyOn(
      jest.requireMock<typeof import("react-native-worklets")>("react-native-worklets"),
      "scheduleOnRN",
    );
    await render(wrap("rich"));
    await settle();
    await advance(LIFE / 2);
    expect(jest.getTimerCount()).toBeGreaterThan(0);
    await advance(LIFE / 2 + 1000);
    expect(villageRuntime.t).toBe(LIFE);
    expect(schedule).toHaveBeenCalledWith(expect.any(Function), LIFE);
    schedule.mockClear();
    await advance(60000);
    expect(schedule).toHaveBeenCalledTimes(0);
    // G7: becomes 1, then the isActive check binds
    expect(frameHandles).toHaveLength(0);
    expect(frameHandles.filter((h) => h.isActive)).toEqual([]);
    expect(jest.getTimerCount()).toBe(0);
  });
});

describe("composeScene runs once per (state hash, quality level)", () => {
  const spy = () => jest.spyOn(compose, "composeScene");

  test("one call on mount, still one after an equal new input and through the whole life", async () => {
    const calls = spy();
    const { rerender } = await render(wrap("rich"));
    expect(calls).toHaveBeenCalledTimes(1);
    await rerender(wrap("rich"));
    await settle();
    await advance(LIFE + 61000);
    expect(calls).toHaveBeenCalledTimes(1);
  });

  test("a different quality level composes exactly once more", async () => {
    const calls = spy();
    const { rerender } = await render(wrap("rich"));
    await rerender(wrap("standard"));
    expect(calls).toHaveBeenCalledTimes(2);
    await rerender(wrap("standard"));
    expect(calls).toHaveBeenCalledTimes(2);
  });

  // The spec says once per (state hash, quality level) in a memo: a key already seen is not composed
  // again, so going back to "rich" costs nothing. useScene keeps one scene per level for the current state hash.
  test("returning to a level already seen composes nothing", async () => {
    const calls = spy();
    const { rerender } = await render(wrap("rich"));
    await rerender(wrap("standard"));
    await rerender(wrap("rich"));
    expect(calls).toHaveBeenCalledTimes(2);
  });

  test("a new state at a seen level composes once, and its other level once, never a stale reuse", async () => {
    const calls = spy();
    const { rerender } = await render(wrap("rich"));
    await rerender(wrap("standard"));
    expect(calls).toHaveBeenCalledTimes(2);
    await rerender(wrap("rich", false, 2));
    expect(calls).toHaveBeenCalledTimes(3);
    await rerender(wrap("standard", false, 2));
    expect(calls).toHaveBeenCalledTimes(4);
  });

  // React double-invokes a state initializer under StrictMode, so the mount costs 2: the point is that
  // it stays 2 (nothing composes in a render body, which would add a call per commit across the life).
  test("under StrictMode the mount costs React's double initializer and the life adds nothing", async () => {
    const calls = spy();
    await render(wrap("rich", true));
    await settle();
    await advance(LIFE + 1000);
    expect(calls).toHaveBeenCalledTimes(2);
  }, 60000); // a whole life under StrictMode outlasts 5 s when the task's four suites share the machine
});

describe("a zoom level change touches image hosts only", () => {
  const hostsOf = () => {
    assert(screen.root);
    return screen.root.queryAll((n) => typeof n.type === "string", { includeSelf: true });
  };
  const pinch = (k: number) =>
    act(() =>
      fireGestureHandler(getByGestureTestId("village-pinch"), [
        { state: State.BEGAN, scale: 1 },
        { state: State.ACTIVE, scale: 1 },
        { state: State.ACTIVE, scale: k, focalX: 200, focalY: 400 },
        { state: State.END },
      ]),
    );
  // Props hold React elements and contexts (cyclic) and functions; RNTL mirrors Reanimated's animated style
  // into the jestAnimated* keys: the UI thread moving the camera or the clouds is not a React host change.
  const safe = (k: string, v: unknown) => {
    if (k === "jestAnimatedStyle" || k === "jestAnimatedProps") return undefined;
    if (typeof v === "function") return "fn";
    return typeof v === "object" && v !== null && "$$typeof" in v ? "react" : v;
  };
  const snap = () =>
    hostsOf().map((n) => ({
      node: n,
      json: JSON.stringify(n.props, safe),
    }));

  const changedSince = (before: ReturnType<typeof snap>) =>
    snap().filter((s) => {
      const was = before.find((b) => b.node === s.node);
      return was !== undefined && was.json !== s.json;
    });

  test("only ViewManagerAdapter_ExpoImage hosts change props across a pinch over a step", async () => {
    await render(wrap("rich"));
    await settle();
    await advance(2000);
    const before = snap();
    // Control: the same span without a pinch changes no host.
    await advance(400);
    expect(changedSince(before)).toHaveLength(0);
    await pinch(100);
    await advance(400);
    const after = snap();
    expect(after.map((s) => s.node)).toEqual(before.map((b) => b.node));
    const changed = changedSince(before);
    expect(changed.length).toBeGreaterThan(0);
    expect([...new Set(changed.map((c) => c.node.type))]).toEqual([IMAGE]);
  });
});

// ---- G6-27: the per-wave guards. A ready map (ground laid out, every image loaded) plans waves on the life clock.
const SVG = "RNSVGSvgView";
const LEVEL = 12;
const WAVE = 15000;
// SPEC Hidden work 1: a leg is each instant at which a trader's drawn sheet or depth rank changes, counted per trader
// over its consecutive segments (the sheet: idle, or walking toward or away from the viewer); animals never count.
const sheet = (g: plan.WaveSegment) =>
  g.state !== "walk" ? "idle" : g.to[1] < g.from[1] ? "back" : "front";
const isLeg = (was: plan.WaveSegment | undefined, g: plan.WaveSegment) =>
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
// When the wave's last segment starts or ends, in ms from the wave start.
const lastChange = (p: plan.WavePlan) =>
  Math.max(0, ...p.actors.flatMap((a) => a.segments.flatMap((s) => [s.t0, s.t0 + s.durationMs])));
// Every instant of the wave where a segment starts or ends (after 0, inside the horizon), with the actors changing.
const changeInstants = (p: plan.WavePlan) => {
  const at = new Map<number, Set<string>>();
  for (const a of p.actors)
    for (const g of a.segments)
      for (const t of [g.t0, g.t0 + g.durationMs])
        if (t > 0 && t < 14000) at.set(t, (at.get(t) ?? new Set()).add(a.id));
  return at;
};
// The ground is the baked tile images: the map is laid out and ready when each of them fired onLoad.
const TILE = "ground:ground.raster@";
const tileImages = () =>
  screen.root?.queryAll((n) => n.type === IMAGE && String(n.props.testID).startsWith(TILE), {
    includeSelf: true,
  }) ?? [];
const settleReady = async () => {
  await flush();
  const root = screen.root;
  assert(root);
  for (const h of tileImages()) await fireEvent(h, "load", { nativeEvent: { source: {} } });
  for (const h of root.queryAll((n) => n.type === IMAGE, { includeSelf: true }))
    await fireEvent(h, "load", { nativeEvent: { source: {} } });
  await flush();
};
const readyMap = (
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
const resetRuntime = () =>
  Object.assign(villageRuntime, {
    ends: {},
    waveSinceMount: 0,
    facing: {},
    plan: null,
    drawnInput: null,
  });

describe("hidden work per wave on a ready map", () => {
  beforeEach(resetRuntime);

  // Nothing these tests check needs the rich 180 s life: the longest period in play is the 15 s wave. The real 180 s stays
  // covered by village-engine-clock, engine-cli-life and the level-6 "one full life" tests.
  const SHORT_LIFE = 60000;
  const shortLife = () =>
    jest.replaceProperty(content.mapMeta.quality.rich, "lifeAfterTouchMs", SHORT_LIFE);

  // Spies planWave (the real one runs) and returns the plans in order.
  const planned = (onPlan?: () => void) => {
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
  // Advances in `step` ms pieces: React batches everything inside one act, so a coarse step hides commits.
  const run = async (total: number, step: number, each: (t: number) => void | Promise<void>) => {
    for (let t = 0; t < total; t += step) {
      await advance(step);
      await each(t + step);
    }
  };

  // Commits of waves 0-3 (one rich life) of a ready map, split into the wave proper and the quiet after its last segment change.
  // The commits of the night rerender itself, kept out of the waves' count.
  let nightCommits = 0;
  // `nightAt`: the clock time the app's input turns to night, held by the map until the next wave boundary.
  const commitsPerWave = async (level: number, day: number, nightAt?: number) => {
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
        nightCommits = commits - was;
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
  const seeds = [6, 12].flatMap((level) =>
    Array.from({ length: 20 }, (_, i) => [level, i + 1] as const),
  );
  test.each(seeds)(
    "level %i day %i: each of waves 0-3 commits at most 1 + legs, only at a leg, and 0 between waves",
    async (level, day) => {
      const seen = await commitsPerWave(level, day);
      expect(seen.map((s) => ({ ...s, wave: s.wave <= 1 + s.legs }))).toEqual(
        seen.map((s) => ({ ...s, wave: true, between: 0, stray: [], start: 1 })),
      );
    },
    120000,
  );

  // A wave boundary that swaps the held input (here day to night) plans the new input in the same commit as its start.
  test("the wave that swaps a held input commits at most 1 + legs, only at a leg", async () => {
    const composed = jest.spyOn(compose, "composeScene");
    const seen = await commitsPerWave(LEVEL, 1, 5000);
    // Day once on mount, night once when it arrives held back: the swap itself composes nothing.
    expect(composed).toHaveBeenCalledTimes(2);
    expect(seen.slice(1).map((s) => ({ ...s, wave: s.wave <= 1 + s.legs }))).toEqual(
      seen.slice(1).map((s) => ({ ...s, wave: true, between: 0, stray: [], start: 1 })),
    );
    // The new input itself is one commit: it is held, and its scene composed ahead.
    expect(nightCommits).toBe(1);
    // Wave 1, the swap wave itself, is planned from the night input, not the stale day one.
    // (the clock stops on the boundary of wave 4, which plans it: a fifth call, night too, not counted)
    expect(
      jest
        .mocked(plan.planWave)
        .mock.calls.slice(0, 4)
        .map(([i]) => i.light),
    ).toEqual(["day", "night", "night", "night"]);
  }, 120000);

  test("a Profiler counts 0 commits after the life ends on a ready map", async () => {
    shortLife();
    let commits = 0;
    await render(readyMap(() => commits++));
    await settleReady();
    await run(SHORT_LIFE + 1000, 1000, () => {});
    expect(villageRuntime.t).toBe(SHORT_LIFE);
    const atEnd = commits;
    expect(atEnd).toBeGreaterThan(0);
    await advance(60000);
    expect(commits).toBe(atEnd);
  }, 120000);

  test("planWave runs once per wave over a life: calls equal the distinct wave starts", async () => {
    shortLife();
    const first = jest.spyOn(plan, "planWave");
    const again = jest.spyOn(plan, "replanWave");
    await render(readyMap());
    await settleReady();
    await run(SHORT_LIFE + 1000, 1000, () => {});
    const starts = [...first.mock.calls, ...again.mock.calls].map(([i]) => i.startMs);
    expect(new Set(starts).size).toBeGreaterThanOrEqual(2);
    expect(starts).toEqual([...new Set(starts)]);
    expect(first.mock.calls.length + again.mock.calls.length).toBe(new Set(starts).size);
  }, 120000);

  // G8L-29: Reanimated's jest updater hands each animated host's style to the View's setNativeProps every frame; the
  // preset's one shared recorder kept them all (30 MB a simulated second at level 6 rich) and ran these suites out of
  // memory. jest.setup.ts makes it a plain function: what it holds stays bounded, here 0, however long the life.
  test("the host style updates held after a life of waves are no more than after the first", async () => {
    shortLife();
    const held = () => {
      const f = (View.prototype as { setNativeProps?: unknown }).setNativeProps;
      return jest.isMockFunction(f) ? f.mock.calls.length : 0;
    };
    const plans = planned();
    await render(readyMap());
    await settleReady();
    await run(16000, 1000, () => {});
    const afterOne = held();
    await run(SHORT_LIFE, 1000, () => {});
    // most of a 60 s life's 4 waves (15 s each)
    expect(plans.length).toBeGreaterThanOrEqual(4);
    expect(held()).toBeLessThanOrEqual(afterOne);
    expect(jest.getTimerCount()).toBe(0);
  }, 120000);

  test("composeScene stays at 1 call through the full waves of a ready map", async () => {
    shortLife();
    const calls = jest.spyOn(compose, "composeScene");
    await render(readyMap());
    expect(calls).toHaveBeenCalledTimes(1);
    await settleReady();
    await run(SHORT_LIFE + 1000, 1000, () => {});
    expect(calls).toHaveBeenCalledTimes(1);
  }, 120000);

  // Host nodes of the whole map, and which of them changed props (jestAnimated* is the UI thread, not React).
  const hosts = () => {
    assert(screen.root);
    return screen.root.queryAll((n) => typeof n.type === "string", { includeSelf: true });
  };
  const safe = (k: string, v: unknown) => {
    if (k === "jestAnimatedStyle" || k === "jestAnimatedProps") return undefined;
    if (typeof v === "function") return "fn";
    return typeof v === "object" && v !== null && "$$typeof" in v ? "react" : v;
  };
  const snap = () => hosts().map((n) => ({ node: n, json: JSON.stringify(n.props, safe) }));
  const changedSince = (before: ReturnType<typeof snap>) =>
    snap().filter((s) => {
      const was = before.find((b) => b.node === s.node);
      return was !== undefined && was.json !== s.json;
    });

  // The walkers whose leg starts at `t`: an animal, or a trader going on with the same sheet and rank, moves no host.
  const walkers = (p: plan.WavePlan, t: number) =>
    p.actors.filter(
      (a) =>
        a.kind === "trader" &&
        a.segments.some((g, i) => {
          const was = a.segments[i - 1];
          return g.t0 === t && isLeg(was, g);
        }),
    ).length;
  test("a segment change of k walkers changes at most 3 * k host nodes", async () => {
    const plans = planned();
    await render(readyMap());
    await settleReady();
    const p = plans[0];
    assert(p);
    const at = changeInstants(p);
    const times = [...at.keys()].sort((x, y) => x - y);
    // Instants with nothing else changing within 150 ms either side.
    const lone = times.filter((t) => times.every((u) => u === t || Math.abs(u - t) > 150));
    expect(lone.length).toBeGreaterThan(2);
    let now = 0;
    const windows: { t: number; k: number; changed: number }[] = [];
    for (const t of lone) {
      if (t - 150 < now) continue;
      await advance(t - 150 - now);
      const before = snap();
      await advance(300);
      now = t + 150;
      windows.push({ t, k: walkers(p, t), changed: changedSince(before).length });
    }
    // Some window holds a change (the control), and none moves more than 3 host nodes per walker.
    expect(windows.some((w) => w.changed > 0)).toBe(true);
    expect(windows.map((w) => w.changed <= 3 * w.k)).toEqual(windows.map(() => true));
  }, 120000);
});

// ---- G7-05: the ground is the baked tile images, and the map is ready when every one of them fired onLoad

describe("tile readiness waits on the tile images' onLoad", () => {
  const FADE_MS = 450;
  const WAIT_MS = 1500;
  const opacity = () =>
    (
      Reanimated.getAnimatedStyle as unknown as (c: { props: Record<string, unknown> }) => {
        opacity?: number;
      }
    )(screen.getByTestId("village-camera", { hidden: true } as never) as never).opacity;
  const mount = async () => {
    await render(
      <GestureHandlerRootView>
        <VillageMap input={villageInput(LEVEL, "day", null, "rich", 1)} />
      </GestureHandlerRootView>,
    );
    await settle();
  };
  const load = (hosts: ReturnType<typeof tileImages>) =>
    act(async () => {
      for (const h of hosts) await fireEvent(h, "load", { nativeEvent: { source: {} } });
    });

  test("the map is not ready while one baked tile image has not loaded", async () => {
    await mount();
    const tiles = tileImages();
    expect(tiles.length).toBe(content.groundRasterAt(LEVEL, "day").tiles.length);
    expect(tiles.length).toBe(15);
    await advance(100);
    expect(opacity()).toBe(0);
    await load(tiles.slice(1));
    await advance(WAIT_MS - 101);
    expect(opacity()).toBe(0);
  });

  test("firing onLoad on all of them makes it ready: the fade runs from then, before the 1.5 s deadline", async () => {
    await mount();
    const tiles = tileImages();
    expect(tiles.length).toBe(15);
    await advance(100);
    expect(opacity()).toBe(0);
    await load(tiles);
    await advance(FADE_MS / 2);
    const mid = opacity() ?? 0;
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    await advance(FADE_MS / 2);
    expect(opacity()).toBe(1);
  });
});
