import "./helpers/gestureRuntime";
import assert from "node:assert/strict";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Profiler } from "react";
import { AccessibilityInfo } from "react-native";
import { GestureHandlerRootView, State } from "react-native-gesture-handler";
import { fireGestureHandler, getByGestureTestId } from "react-native-gesture-handler/jest-utils";
import * as Reanimated from "react-native-reanimated";
import { villageRuntime } from "@/components/village/engine/runtime/villageRuntime";
import { VillageMap } from "@/components/village/engine/VillageMap";
import { villageInput } from "@/tools/engine/scene-cmd";

// G7-06: a pan does no JS work. The camera moves on the UI thread; JS hears of the gesture at its end only.

const advance = (ms: number) => act(() => jest.advanceTimersByTime(ms));
const flush = () => act(async () => {});
const settle = async () => {
  await flush();
  await act(() =>
    fireEvent(screen.getByTestId("village-map", { hidden: true }), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 800 } },
    }),
  );
};

const PROFILER = "map";
let commits = 0;
type Style = Record<string, unknown> & { transform?: Record<string, number>[] };
const camStyle = () =>
  (Reanimated.getAnimatedStyle as unknown as (c: unknown) => Style)(
    screen.getByTestId("village-camera", { hidden: true } as never),
  );
const hosts = () => {
  assert(screen.root);
  return screen.root.queryAll((n) => typeof n.type === "string", { includeSelf: true });
};
const safe = (k: string, v: unknown) => {
  if (k === "jestAnimatedStyle" || k === "jestAnimatedProps") return undefined;
  if (typeof v === "function") return "fn";
  return typeof v === "object" && v !== null && "$$typeof" in v ? "react" : v;
};

// The village sound re-reads its volumes once at rest when the coarse key changed
// (useVillageSound.ts, outside this task): that one `relire` call is not the pan's.
const named = (calls: unknown[][], relire: boolean) =>
  calls.filter(([f]) => ((f as { name?: string }).name === "relire") === relire);

let schedule: jest.SpyInstance;
const mount = async () => {
  schedule = jest.spyOn(
    jest.requireMock<typeof import("react-native-worklets")>("react-native-worklets"),
    "scheduleOnRN",
  );
  commits = 0;
  await render(
    <Profiler id={PROFILER} onRender={() => commits++}>
      <GestureHandlerRootView>
        <VillageMap input={villageInput(6, "day", null, "rich", 1)} />
      </GestureHandlerRootView>
    </Profiler>,
  );
  await settle();
  await advance(2000);
  await flush();
  commits = 0;
  schedule.mockClear();
};

const events = (vx: number, vy: number, end = true) => [
  { state: State.BEGAN },
  { state: State.ACTIVE },
  ...Array.from({ length: 30 }, (_, k) => ({
    state: State.ACTIVE,
    translationX: -5 * (k + 1),
    translationY: 3 * (k + 1),
  })),
  ...(end ? [{ state: State.END, velocityX: vx, velocityY: vy }] : []),
];
const firePan = (list: object[]) =>
  act(() => fireGestureHandler(getByGestureTestId("village-pan"), list));
const touch = (e: "touchStart" | "touchEnd") =>
  fireEvent(screen.getByTestId("village-map", { hidden: true }), e);

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask", "setImmediate"] });
  villageRuntime.t = 0;
  villageRuntime.camera = undefined;
  villageRuntime.lastCelebratedKey = undefined;
  jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false);
});
afterEach(() => {
  jest.useRealTimers();
  jest.clearAllMocks();
  jest.restoreAllMocks();
});

describe("a pan does no JS work", () => {
  test("a pan of 30 events then a fling commits nothing and calls no scheduleOnRN until the camera rests", async () => {
    await mount();
    const before = villageRuntime.camera;
    await touch("touchStart");
    await firePan(events(800, -300));
    await touch("touchEnd");
    expect(commits).toBe(0);
    expect(schedule.mock.calls).toHaveLength(0);
    await advance(400);
    await flush();
    expect(villageRuntime.camera).toBeDefined();
    expect(villageRuntime.camera).not.toEqual(before);
    expect(commits).toBeLessThanOrEqual(1);
    expect(named(schedule.mock.calls, false).map(([f]) => (f as { name?: string }).name)).toEqual([
      "landed",
    ]);
    expect(named(schedule.mock.calls, true).length).toBeLessThanOrEqual(1);
  });

  test("a pan without a fling commits nothing and calls nothing during the gesture", async () => {
    await mount();
    await touch("touchStart");
    await firePan(events(0, 0, false));
    expect(commits).toBe(0);
    expect(schedule.mock.calls).toHaveLength(0);
    // a gesture is fired whole, so the release replays it with an END and no velocity
    schedule.mockClear();
    await firePan(events(0, 0));
    // no velocity: it settles at once, no glide in between
    expect(named(schedule.mock.calls, false).map(([f]) => (f as { name?: string }).name)).toEqual([
      "landed",
    ]);
    expect(villageRuntime.camera).toBeDefined();
  });

  test("the first pan event changes no host prop but the camera's transform", async () => {
    await mount();
    const snap = () => hosts().map((n) => ({ n, json: JSON.stringify(n.props, safe) }));
    const before = snap();
    const styleBefore = camStyle();
    await firePan([
      { state: State.BEGAN },
      { state: State.ACTIVE },
      { state: State.ACTIVE, translationX: -40, translationY: 20 },
    ]);
    const after = snap();
    expect(after.map((s) => s.n)).toEqual(before.map((s) => s.n));
    expect(after.map((s) => s.json)).toEqual(before.map((s) => s.json));
    const styleAfter = camStyle();
    expect(Object.keys(styleAfter).sort()).toEqual(Object.keys(styleBefore).sort());
    expect(styleAfter.transform).not.toEqual(styleBefore.transform);
    const { transform: _a, ...restBefore } = styleBefore;
    const { transform: _b, ...restAfter } = styleAfter;
    expect(restAfter).toEqual(restBefore);
    expect("transformOrigin" in styleAfter).toBe(false);
  });

  test("the camera's transform is the pose with the view's default centre origin", async () => {
    await mount();
    await firePan(events(800, -300));
    await advance(400);
    await flush();
    const c = villageRuntime.camera;
    assert(c);
    const list = camStyle().transform ?? [];
    // RN semantics: origin at the view's centre, matrices multiplied in list order.
    const toScreen = (p: { x: number; y: number }) => {
      let [x, y] = [p.x - 200, p.y - 400];
      for (const t of [...list].reverse()) {
        if (t.scale !== undefined) [x, y] = [x * t.scale, y * t.scale];
        if (t.translateX !== undefined) x += t.translateX;
        if (t.translateY !== undefined) y += t.translateY;
      }
      return { x: x + 200, y: y + 400 };
    };
    for (const p of [
      { x: c.x, y: c.y },
      { x: c.x + 100, y: c.y - 50 },
    ]) {
      const s = toScreen(p);
      expect(s.x).toBeCloseTo(200 + (p.x - c.x) * c.zoom, 6);
      expect(s.y).toBeCloseTo(400 + (p.y - c.y) * c.zoom, 6);
    }
  });

  // fireGestureHandler completes the gesture with an END, and a pinch's end is where the camera rests:
  // its one settle hop (and the sound's re-read) land there, never at the start or on a move.
  test("a pinch calls scheduleOnRN only once it ends, to settle", async () => {
    await mount();
    await act(() =>
      fireGestureHandler(getByGestureTestId("village-pinch"), [
        { state: State.BEGAN, scale: 1 },
        { state: State.ACTIVE, scale: 1 },
        { state: State.ACTIVE, scale: 1.2, focalX: 200, focalY: 400 },
      ]),
    );
    const camera = named(schedule.mock.calls, false);
    expect(camera.map(([f]) => (f as { name?: string }).name)).toEqual(["settle"]);
    expect(named(schedule.mock.calls, true).length).toBeLessThanOrEqual(1);
    expect(commits).toBeLessThanOrEqual(1);
  });
});
