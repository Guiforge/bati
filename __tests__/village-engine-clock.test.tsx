import { act, fireEvent, render, renderHook, screen } from "@testing-library/react-native";
import { AccessibilityInfo, AppState } from "react-native";
import * as Reanimated from "react-native-reanimated";
import { type ClockModes, realWait, useClock } from "@/components/village/engine/runtime/useClock";
import { villageRuntime } from "@/components/village/engine/runtime/villageRuntime";
import { VillageMap } from "@/components/village/engine/VillageMap";
import * as content from "@/content/village/generated/index.node";
import { cloudDrift, lifeTarget, restPose } from "@/src/engine/core/time";
import { villageInput } from "@/tools/engine/scene-cmd";

// rich's life after a touch, pinned in the first test: 60000 again since the perf plan's 1.6
// (DECISIONS.md row 1), after G8L-19 round 2 had made it 180000
const LIFE = 60000;
const on: ClockModes = {
  focused: true,
  reducedMotion: false,
  fige: false,
  e2e: false,
  paused: false,
};
const getAnimatedStyle = Reanimated.getAnimatedStyle as unknown as (component: {
  props: Record<string, unknown>;
}) => { transform?: Record<string, number>[] };
const advance = (ms: number) => act(() => jest.advanceTimersByTime(ms));
const flush = () => act(async () => {});
const reader = (on: boolean) =>
  jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(on);

beforeEach(() => {
  // act() leaves a faked nextTick job behind; only real timers count here.
  jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask"] });
  villageRuntime.t = 0;
  villageRuntime.lastCelebratedKey = undefined;
  reader(false);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("the village clock", () => {
  test("focus starts the clock and it stops on a rest pose after the life duration", async () => {
    expect(content.mapMeta.quality.rich.lifeAfterTouchMs).toBe(LIFE);
    const { result } = await renderHook(() => useClock("rich", on));
    await flush();
    await advance(LIFE - 1000);
    expect(result.current.t.get()).toBeLessThan(lifeTarget(0, LIFE));
    expect(result.current.t.get()).toBeGreaterThan(0);
    // PR1 item 3: the last second of the clock takes 2 s of real time, so it ends 1 s later than the life
    await advance(2000);
    expect(result.current.t.get()).toBe(LIFE);
    expect(result.current.t.get() % 5000).toBe(0);
    await advance(30000);
    expect(result.current.t.get()).toBe(LIFE);
  });

  test("a touch mid-life pushes the end to the wave border after lifeTarget of the touch", async () => {
    const { result } = await renderHook(() => useClock("rich", on));
    await flush();
    await advance(20000);
    const at = result.current.t.get();
    await act(() => result.current.touch());
    // touched at 20000: the wave border after lifeTarget (80000), never a cut wave
    await advance(90000 - at + 30000);
    expect(result.current.t.get()).toBe(90000);
  });

  test("on a chain that did not start at 0 a touch ends the life on that chain's wave border", async () => {
    // a chain starts on a rest pose: this one at 10000, its borders at 25000 + 15000k (from 0 they would be 15000 + 15000k)
    villageRuntime.t = 10000;
    const { result } = await renderHook(() => useClock("rich", on));
    await flush();
    await advance(20000);
    expect(result.current.t.get()).toBe(30000);
    await act(() => result.current.touch());
    // lifeTarget(30000) is 90000
    expect(result.current.waves.end.get()).toBe(100000);
  });

  test.each([
    ["reduced motion", { reducedMotion: true }, false],
    ["a screen reader", {}, true],
    ["fige", { fige: true }, false],
    ["e2e", { e2e: true }, false],
  ])("%s: focused but the clock never starts", async (_name, modes, screenReader) => {
    reader(screenReader);
    const { result } = await renderHook(() => useClock("rich", { ...on, ...modes }));
    await flush();
    await act(() => result.current.touch());
    await advance(20000);
    expect(result.current.t.get()).toBe(0);
    expect(jest.getTimerCount()).toBe(0);
  });
});

describe("the village clock under a mode switched on mid-wave", () => {
  test("reduced motion rests the clock at once on the next rest pose", async () => {
    const { result, rerender } = await renderHook((modes: ClockModes) => useClock("rich", modes), {
      initialProps: on,
    });
    await flush();
    await advance(7300);
    await rerender({ ...on, reducedMotion: true });
    expect(result.current.t.get()).toBe(restPose(result.current.t.get()));
    await advance(30000);
    expect(result.current.t.get()).toBe(10000);
    expect(jest.getTimerCount()).toBe(0);
  });

  test("no timer is left once the life is over", async () => {
    await renderHook(() => useClock("rich", on));
    await flush();
    await advance(LIFE + 5000);
    expect(jest.getTimerCount()).toBe(0);
  });
});

describe("the village runtime store", () => {
  test("a map unmounted mid-life is remounted where its clock stood, never back at 0", async () => {
    const input = villageInput(6, "day", null, "rich", 1);
    const first = await render(<VillageMap input={input} life={on} />);
    await flush();
    await advance(23000);
    await first.unmount();
    expect(villageRuntime.t).toBe(23000);
    await render(<VillageMap input={input} />);
    await advance(16);
    // the remounted clock, not focused, rests on the pose at or after where it stood
    expect(driftOf()).toBeCloseTo(cloudDrift(restPose(23000)), 3);
  });

  test("a map that never ran does not roll the stored clock back", async () => {
    villageRuntime.t = 40000;
    const { unmount } = await renderHook(() => useClock("rich", { ...on, focused: false }));
    villageRuntime.t = 50000;
    await unmount();
    expect(villageRuntime.t).toBe(50000);
  });
});

describe("the village clock and the quality level", () => {
  test("a quality change after the life is over does not start a new life", async () => {
    const { result, rerender } = await renderHook((q: "rich" | "lite") => useClock(q, on), {
      initialProps: "rich" as "rich" | "lite",
    });
    await flush();
    await advance(LIFE + 5000);
    await rerender("lite");
    await advance(30000);
    expect(result.current.t.get()).toBe(LIFE);
    expect(jest.getTimerCount()).toBe(0);
  });
});

// PR1 item 3: the last 1000 ms of a life play in 2000 ms with Easing.out(Easing.quad), and end exactly on lifeTarget
describe("the village clock's ease-out", () => {
  const EASE_FROM = LIFE - 1000;
  test("the last second of the clock takes 2 s, slowing down, and ends exactly on lifeTarget", async () => {
    const { result } = await renderHook(() => useClock("rich", on));
    await flush();
    await advance(EASE_FROM);
    // the linear part runs at the clock's own speed up to 1000 ms before the target
    expect(result.current.t.get()).toBeCloseTo(EASE_FROM, -2);
    // half the ease's real time: out-quad is at 1 - 0.5^2 = 0.75 of the last 1000 ms
    await advance(1000);
    expect(Math.abs(result.current.t.get() - (EASE_FROM + 750))).toBeLessThan(40);
    // at the old end of the life it has not arrived
    expect(result.current.t.get()).toBeLessThan(LIFE);
    await advance(1000);
    expect(result.current.t.get()).toBe(LIFE);
    expect(villageRuntime.t).toBe(LIFE);
    await advance(30000);
    expect(result.current.t.get()).toBe(LIFE);
    expect(jest.getTimerCount()).toBe(0);
  });

  test("the ease slows the clock: 187 ms of it in real 1.0 to 1.5 s, 62 ms in 1.5 to 2.0 s", async () => {
    const { result } = await renderHook(() => useClock("rich", on));
    await flush();
    await advance(EASE_FROM + 1000);
    const p = result.current.t.get();
    await advance(500);
    const q = result.current.t.get();
    await advance(500);
    const r = result.current.t.get();
    // out-quad: f(.75) - f(.5) = .1875 of the last 1000 ms, then 1 - f(.75) = .0625
    expect(Math.abs(q - p - 187)).toBeLessThan(40);
    expect(Math.abs(r - q - 62)).toBeLessThan(40);
    expect(r).toBe(LIFE);
  });

  test("a touch during the ease extends the life as today, and the waves keep the chain's first and end", async () => {
    const { result } = await renderHook(() => useClock("rich", on));
    await flush();
    const { first, end } = result.current.waves;
    expect([first.get(), end.get()]).toEqual([0, LIFE]);
    await advance(EASE_FROM + 1500);
    // the ease is in flight and the chain's end is still the life's target, not the ease's
    expect(end.get()).toBe(LIFE);
    const at = result.current.t.get();
    expect(at).toBeGreaterThan(EASE_FROM + 750);
    expect(at).toBeLessThan(LIFE);
    await act(() => result.current.touch());
    // the wave chain goes on: same first, a later end
    expect(first.get()).toBe(0);
    expect(end.get()).toBe(lifeTarget(at, LIFE));
    await advance(lifeTarget(at, LIFE) - at + 30000);
    expect(result.current.t.get()).toBe(lifeTarget(at, LIFE));
    expect(jest.getTimerCount()).toBe(0);
  });

  test("a stopped clock starts a new chain: first moves to where it rested, end to its life (guard)", async () => {
    const { result } = await renderHook(() => useClock("rich", on));
    await flush();
    await advance(LIFE + 5000);
    const { first, end } = result.current.waves;
    expect([first.get(), end.get()]).toEqual([0, LIFE]);
    await act(() => result.current.touch());
    expect([first.get(), end.get()]).toEqual([LIFE, lifeTarget(LIFE, LIFE)]);
  });

  test("lifeAfterTouchMs is unchanged: 60000 for rich (guard)", () => {
    expect(content.mapMeta.quality.rich.lifeAfterTouchMs).toBe(60000);
  });
});

// PR1 item 2: the app going to the background stops the clock like a focus loss, coming back starts a new life
describe("the village clock and the app's state", () => {
  let appListener: (s: string) => void = () => {};
  let appState = "active";
  beforeEach(() => {
    appState = "active";
    Object.defineProperty(AppState, "currentState", { get: () => appState, configurable: true });
    jest.spyOn(AppState, "addEventListener").mockImplementation(((_t: string, l: never) => {
      appListener = l;
      return { remove: jest.fn() };
    }) as never);
  });

  test("the app going to the background rests the clock at once on the next rest pose", async () => {
    const { result } = await renderHook(() => useClock("rich", on));
    await flush();
    await advance(7300);
    await act(() => appListener("background"));
    expect(result.current.t.get()).toBe(restPose(result.current.t.get()));
    await advance(30000);
    expect(result.current.t.get()).toBe(10000);
    expect(jest.getTimerCount()).toBe(0);
  });

  test("coming back to active starts a new life without a touch", async () => {
    const { result } = await renderHook(() => useClock("rich", on));
    await flush();
    await advance(7300);
    await act(() => appListener("background"));
    await advance(70000);
    expect(result.current.t.get()).toBe(10000);
    await act(() => appListener("active"));
    await advance(5000);
    expect(result.current.t.get()).toBeGreaterThan(10000);
    // a whole life from the rest pose it stopped on, then it rests again
    await advance(LIFE + 5000);
    expect(result.current.t.get()).toBe(lifeTarget(10000, LIFE));
    expect(jest.getTimerCount()).toBe(0);
  });

  test("a map mounted while the app is in the background does not start", async () => {
    appState = "background";
    const { result } = await renderHook(() => useClock("rich", on));
    await flush();
    await advance(20000);
    expect(result.current.t.get()).toBe(0);
    expect(jest.getTimerCount()).toBe(0);
  });

  test("an app that stays active keeps the life it started (guard: no restart by itself)", async () => {
    const { result } = await renderHook(() => useClock("rich", on));
    await flush();
    await advance(20000);
    await act(() => appListener("active"));
    await advance(LIFE + 5000);
    expect(result.current.t.get()).toBe(LIFE);
  });
});

// PR1 item 7: `paused` (the drawer is open over a map nothing plays on) stops the clock like a mode and is read by useClock only
describe("the village clock under `paused`", () => {
  test("paused rests the clock on the next rest pose, and a touch does not wake it", async () => {
    const { result, rerender } = await renderHook((modes: ClockModes) => useClock("rich", modes), {
      initialProps: on,
    });
    await flush();
    await advance(7300);
    await rerender({ ...on, paused: true });
    expect(result.current.t.get()).toBe(restPose(result.current.t.get()));
    await act(() => result.current.touch());
    await advance(30000);
    expect(result.current.t.get()).toBe(10000);
    expect(jest.getTimerCount()).toBe(0);
  });

  test("a map mounted paused does not start; unpaused it starts a new life without a touch", async () => {
    const { result, rerender } = await renderHook((modes: ClockModes) => useClock("rich", modes), {
      initialProps: { ...on, paused: true },
    });
    await flush();
    await advance(20000);
    expect(result.current.t.get()).toBe(0);
    await rerender({ ...on, paused: false });
    await advance(LIFE + 5000);
    expect(result.current.t.get()).toBe(lifeTarget(0, LIFE));
    expect(jest.getTimerCount()).toBe(0);
  });

  test("not paused is not a mode: an explicit false runs like an absent field (guard)", async () => {
    const { result } = await renderHook(() => useClock("rich", { ...on, paused: false }));
    await flush();
    await advance(LIFE + 5000);
    expect(result.current.t.get()).toBe(LIFE);
  });
});

describe("the village clock under a screen reader switched on mid-wave", () => {
  test("the clock rests at once on the next rest pose", async () => {
    let changed: ((on: boolean) => void) | undefined;
    jest.spyOn(AccessibilityInfo, "addEventListener").mockImplementation((_e, h) => {
      changed = h as (on: boolean) => void;
      return { remove: () => {} } as never;
    });
    const { result } = await renderHook(() => useClock("rich", on));
    await flush();
    await advance(7300);
    await act(() => changed?.(true));
    await advance(30000);
    expect(result.current.t.get()).toBe(10000);
    expect(jest.getTimerCount()).toBe(0);
  });
});

describe("time helpers", () => {
  test("restPose is the first multiple of the cycle at or after now", () => {
    expect([0, 1, 4999, 5000, 7300, 12345].map(restPose)).toEqual([
      0, 5000, 5000, 5000, 10000, 15000,
    ]);
  });

  test("cloudDrift is 0 at 0, grows linearly and wraps", () => {
    expect(cloudDrift(0)).toBe(0);
    expect(cloudDrift(2000)).toBeCloseTo(2 * cloudDrift(1000), 6);
    expect(cloudDrift(1000)).toBeGreaterThan(0);
    expect(cloudDrift(1e9)).toBeLessThan((1e9 * cloudDrift(1000)) / 1000 / 10);
  });

  test("cloudDrift never jumps: at most its speed times one frame between two frames", () => {
    const perFrame = cloudDrift(16);
    const worst = Array.from({ length: 200_000 }, (_, i) => i * 16).reduce(
      (w, x) => Math.max(w, Math.abs(cloudDrift(x + 16) - cloudDrift(x))),
      0,
    );
    expect(worst).toBeLessThanOrEqual(perFrame + 1e-9);
  });

  test("restPose and cloudDrift are worklets", () => {
    expect(restPose).toHaveProperty("__workletHash");
    expect(cloudDrift).toHaveProperty("__workletHash");
  });
});

// nativeID, not testID: the layer test lists the testIDs under the layer as entity ids.
const driftOf = () => {
  const [cloud] =
    screen.root?.queryAll((n) => n.type === "View" && n.props.nativeID === "cloud-drift") ?? [];
  expect(cloud).toBeDefined();
  return getAnimatedStyle(cloud as never).transform?.find((x) => "translateX" in x)?.translateX;
};

describe("the clouds follow the clock", () => {
  test("a cloud shadow translates by cloudDrift(t) once time has passed", async () => {
    await render(<VillageMap input={villageInput(6, "day", null, "rich", 1)} life={on} />);
    await flush();
    await advance(12000);
    expect(driftOf()).toBeGreaterThan(0);
    expect(driftOf()).toBeCloseTo(cloudDrift(12000), 3);
  });

  test("a touch on the map calls the clock's touch", async () => {
    await render(<VillageMap input={villageInput(6, "day", null, "rich", 1)} life={on} />);
    await flush();
    await advance(20000);
    await fireEvent(screen.getByTestId("village-map", { hidden: true }), "touchStart");
    // the wave border after lifeTarget(20000, LIFE)
    await advance(90000 - 20000 + 10000);
    expect(villageRuntime.t).toBe(90000);
  });
});

// PR1 R1: the one conversion from clock ms to real ms, the inverse of useClock's ease over the last second of a life
describe("realWait", () => {
  test("is the clock's own ms before the last second, and with no end", () => {
    expect(realWait(45000, 59000, 60000)).toBe(14000);
    expect(realWait(1000, 16000, Number.POSITIVE_INFINITY)).toBe(15000);
  });
  test("the last second takes two, three quarters of it in the first", () => {
    expect(realWait(45000, 60000, 60000)).toBe(16000);
    expect(realWait(59000, 59750, 60000)).toBe(1000);
    expect(realWait(59750, 60000, 60000)).toBe(1000);
  });
  test("is never negative, and never waits past the end", () => {
    expect(realWait(60000, 60000, 60000)).toBe(0);
    expect(realWait(50000, 49000, 60000)).toBe(0);
    expect(realWait(59750, 75000, 60000)).toBe(1000);
  });
});
