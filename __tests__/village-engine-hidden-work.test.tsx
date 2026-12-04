import { CI_TIMEOUT_FACTOR } from "./helpers/ciTimeout";
import "./helpers/gestureRuntime";
import assert from "node:assert/strict";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Profiler, StrictMode } from "react";
import { View } from "react-native";
import { GestureHandlerRootView, State } from "react-native-gesture-handler";
import { fireGestureHandler, getByGestureTestId } from "react-native-gesture-handler/jest-utils";
import * as Reanimated from "react-native-reanimated";
import * as content from "@/components/village/engine/content";
import { villageRuntime } from "@/components/village/engine/runtime/villageRuntime";
import { VillageMap } from "@/components/village/engine/VillageMap";
import * as plan from "@/src/engine/behaviour/plan";
import * as compose from "@/src/engine/scene/compose";
import type { QualityLevel } from "@/src/engine/scene/types";
import { villageInput } from "@/tools/engine/scene-cmd";
import {
  advance,
  changeInstants,
  commitsPerWave,
  flush,
  hooks,
  IMAGE,
  isLeg,
  LEVEL,
  night,
  on,
  PROFILER,
  planned,
  readyMap,
  resetRuntime,
  seedsOf,
  settleReady,
  tileImages,
} from "./helpers/hiddenWork";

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

const LIFE = content.mapMeta.quality.rich.lifeAfterTouchMs;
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

hooks();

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
  test(
    "under StrictMode the mount costs React's double initializer and the life adds nothing",
    async () => {
      const calls = spy();
      await render(wrap("rich", true));
      await settle();
      await advance(LIFE + 1000);
      expect(calls).toHaveBeenCalledTimes(2);
    },
    60000 * CI_TIMEOUT_FACTOR,
  ); // a whole life under StrictMode outlasts 5 s when the task's four suites share the machine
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

describe("hidden work per wave on a ready map", () => {
  beforeEach(resetRuntime);

  // Nothing these tests check needs the rich 180 s life: the longest period in play is the 15 s wave. The real 180 s stays
  // covered by village-engine-clock, engine-cli-life and the level-6 "one full life" tests.
  const SHORT_LIFE = 60000;
  const shortLife = () =>
    jest.replaceProperty(content.mapMeta.quality.rich, "lifeAfterTouchMs", SHORT_LIFE);

  // Advances in `step` ms pieces: React batches everything inside one act, so a coarse step hides commits.
  const run = async (total: number, step: number, each: (t: number) => void | Promise<void>) => {
    for (let t = 0; t < total; t += step) {
      await advance(step);
      await each(t + step);
    }
  };

  // Levels 6 and 12, days 1-20: the first quarter of the 40 seeds here, the others in village-engine-hidden-work-seeds-{2,3,4}.
  test.each(seedsOf(0))(
    "level %i day %i: each of waves 0-3 commits at most 1 + legs, only at a leg, and 0 between waves",
    async (level, day) => {
      const seen = await commitsPerWave(level, day);
      expect(seen.map((s) => ({ ...s, wave: s.wave <= 1 + s.legs }))).toEqual(
        seen.map((s) => ({ ...s, wave: true, between: 0, stray: [], start: 1 })),
      );
    },
    120000 * CI_TIMEOUT_FACTOR,
  );

  // A wave boundary that swaps the held input (here day to night) plans the new input in the same commit as its start.
  test(
    "the wave that swaps a held input commits at most 1 + legs, only at a leg",
    async () => {
      const composed = jest.spyOn(compose, "composeScene");
      const seen = await commitsPerWave(LEVEL, 1, 5000);
      // Day once on mount, night once when it arrives held back: the swap itself composes nothing.
      expect(composed).toHaveBeenCalledTimes(2);
      expect(seen.slice(1).map((s) => ({ ...s, wave: s.wave <= 1 + s.legs }))).toEqual(
        seen.slice(1).map((s) => ({ ...s, wave: true, between: 0, stray: [], start: 1 })),
      );
      // The new input itself is one commit: it is held, and its scene composed ahead.
      expect(night.commits).toBe(1);
      // Wave 1, the swap wave itself, is planned from the night input, not the stale day one.
      // (the clock stops on the boundary of wave 4, which plans it: a fifth call, night too, not counted)
      expect(
        jest
          .mocked(plan.planWave)
          .mock.calls.slice(0, 4)
          .map(([i]) => i.light),
      ).toEqual(["day", "night", "night", "night"]);
    },
    120000 * CI_TIMEOUT_FACTOR,
  );

  test(
    "a Profiler counts 0 commits after the life ends on a ready map",
    async () => {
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
    },
    120000 * CI_TIMEOUT_FACTOR,
  );

  test(
    "planWave runs once per wave over a life: calls equal the distinct wave starts",
    async () => {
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
    },
    120000 * CI_TIMEOUT_FACTOR,
  );

  // G8L-29: Reanimated's jest updater hands each animated host's style to the View's setNativeProps every frame; the
  // preset's one shared recorder kept them all (30 MB a simulated second at level 6 rich) and ran these suites out of
  // memory. jest.setup.ts makes it a plain function: what it holds stays bounded, here 0, however long the life.
  test(
    "the host style updates held after a life of waves are no more than after the first",
    async () => {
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
    },
    120000 * CI_TIMEOUT_FACTOR,
  );

  test(
    "composeScene stays at 1 call through the full waves of a ready map",
    async () => {
      shortLife();
      const calls = jest.spyOn(compose, "composeScene");
      await render(readyMap());
      expect(calls).toHaveBeenCalledTimes(1);
      await settleReady();
      await run(SHORT_LIFE + 1000, 1000, () => {});
      expect(calls).toHaveBeenCalledTimes(1);
    },
    120000 * CI_TIMEOUT_FACTOR,
  );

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
  test(
    "a segment change of k walkers changes at most 3 * k host nodes",
    async () => {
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
    },
    120000 * CI_TIMEOUT_FACTOR,
  );
});

// ---- G7-05: the ground is the baked tile images, and the map is ready when every one of them fired onLoad

describe("tile readiness waits on the tile images' onLoad", () => {
  const FADE_MS = 220;
  const WAIT_MS = 2500;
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

  test("firing onLoad on all of them, the art loaded, makes it ready: the fade runs from then, before the 2.5 s cap", async () => {
    await mount();
    const tiles = tileImages();
    expect(tiles.length).toBe(15);
    await load(
      screen.root?.queryAll(
        (n) =>
          n.type === IMAGE &&
          !tiles.includes(n) &&
          (n.props.source as { uri?: string }[] | undefined)?.[0]?.uri !== undefined,
        { includeSelf: true },
      ) ?? [],
    );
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
