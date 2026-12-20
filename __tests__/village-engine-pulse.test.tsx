import "./helpers/gestureRuntime";
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { GestureHandlerRootView, State } from "react-native-gesture-handler";
import { fireGestureHandler, getByGestureTestId } from "react-native-gesture-handler/jest-utils";
import { getAnimatedStyle, makeMutable } from "react-native-reanimated";
import * as content from "@/components/village/engine/content";
import { Building } from "@/components/village/engine/kinds/Building";
import { DoorsContext } from "@/components/village/engine/kinds/doors";
import { QuietContext } from "@/components/village/engine/kinds/momentContext";
import {
  FLARE_MS,
  FRONT_MS,
  flare,
  IMPACT_MS,
  PORTEE_DP,
  type PulseStop,
  planPulse,
  pulseEnd,
} from "@/components/village/engine/runtime/pulse";
import { useCamera } from "@/components/village/engine/runtime/useCamera";
import { useGrowth } from "@/components/village/engine/runtime/useGrowth";
import { villageRuntime } from "@/components/village/engine/runtime/villageRuntime";
import { VillageMap } from "@/components/village/engine/VillageMap";
import { type Area, cameraLimits, fitZoom, focusOn, frameScene } from "@/src/engine/core/camera";
import { project, type Rect } from "@/src/engine/core/projection";
import { composeScene } from "@/src/engine/scene/compose";
import { MOMENT_COSTS } from "@/src/engine/scene/costs";
import type { BuildingId, Entity, Scene, SceneInput } from "@/src/engine/scene/types";
import type { VillageEvent } from "@/src/village/events";
import { villageInput } from "@/tools/engine/scene-cmd";

jest.mock("@/src/sounds", () => ({ playHit: jest.fn(), setVillage: jest.fn() }));
jest.mock("@/src/reportError", () => ({ reportError: jest.fn() }));
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
}));

const advance = (ms: number) => act(() => jest.advanceTimersByTime(ms));
beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask", "setImmediate"] });
  jest.clearAllMocks();
  jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false);
  villageRuntime.camera = undefined;
});
afterEach(() => {
  jest.useRealTimers();
});

// ---- fixtures: the forge at village level 6, rank 2 (rough) rising to 3 (solid)
const ID: BuildingId = "forge";
const BASE = villageInput(6, "night", null, "standard", 1);
const inputAt = (drawn: Partial<Record<BuildingId, number>>, levels = drawn): SceneInput => ({
  ...BASE,
  drawn: { ...BASE.drawn, ...drawn },
  village: { ...BASE.village, buildings: { ...BASE.village.buildings, ...levels } },
});
const OLD = inputAt({ forge: 2 }, { forge: 3 });
const NEW = inputAt({ forge: 3 });
const sceneOf = (input: SceneInput): Scene =>
  composeScene(input, content, { shadows: content.shadowsOf, order: content.staticOrder() });
type Claim = Extract<VillageEvent, { type: "claimRequested" }>;
const claim: Claim = { type: "claimRequested", ids: [ID], via: "map", stages: [ID] };
const ITEMS = [{ id: ID, moment: "stage" }];
// camera 120, site 580, moment 1000, hold 1000: the pulse step starts here
const PULSE_AT = 2700;
const WHOLE = 3700;

// ---- 1. planPulse, flare, pulseEnd: pure
const bodyOf = (e: Entity) => e.slot.find((s) => s.part === "body")?.visual;
const isRough = (e: Entity) =>
  bodyOf(e) === content.buildingOf(e.configId as BuildingId).stages.rough?.visual;
const centre = (e: Entity) =>
  project([
    e.footprint.corner[0] + e.footprint.size[0] / 2,
    e.footprint.corner[1] + e.footprint.size[1] / 2,
  ]);
const buildings = (s: Scene) => s.layers.objects.filter((e) => e.kind === "building");
const dist = (a: Entity, b: Entity) => {
  const [ax, ay] = centre(a);
  const [bx, by] = centre(b);
  return Math.abs(ax - bx) + 2 * Math.abs(ay - by);
};
const delayAt = (d: number) => Math.round(IMPACT_MS + (d / PORTEE_DP) * FRONT_MS);

describe("planPulse", () => {
  // campfire (a rough one) beside the forge, the rest grand
  const scene = sceneOf(inputAt({ forge: 3, campfire: 1 }));
  const source = buildings(scene).find((e) => e.configId === ID) as Entity;

  test("every grown building in reach gets its delay from its distance to the improved one, nearest first", () => {
    const want = buildings(scene)
      .filter((e) => e !== source && !isRough(e) && dist(source, e) <= PORTEE_DP)
      .map((e) => ({ id: e.configId, delay: delayAt(dist(source, e)) }))
      .sort((a, b) => a.delay - b.delay);
    expect(want.length).toBeGreaterThan(0);
    expect([IMPACT_MS, FRONT_MS, PORTEE_DP, FLARE_MS]).toEqual([240, 480, 700, 240]);
    const got = planPulse(scene, [{ id: ID }]);
    expect(got.map((s) => s.delay)).toEqual(want.map((s) => s.delay));
    expect([...got].sort((a, b) => a.id.localeCompare(b.id))).toEqual(
      [...want].sort((a, b) => a.id.localeCompare(b.id)),
    );
  });

  test("a nearer building flares before a farther one", () => {
    const byDist = (id: string) =>
      dist(source, buildings(scene).find((e) => e.configId === id) as Entity);
    const got = planPulse(scene, [{ id: ID }]);
    expect(got.map((s) => byDist(s.id))).toEqual(
      got.map((s) => byDist(s.id)).sort((a, b) => a - b),
    );
    expect(got.map((s) => s.delay)).toEqual(got.map((s) => s.delay).sort((a, b) => a - b));
  });

  test("a rough building never flares", () => {
    const rough = buildings(scene).find((e) => e.configId === "campfire") as Entity;
    expect(isRough(rough)).toBe(true);
    expect(planPulse(scene, [{ id: ID }]).map((s) => s.id)).not.toContain("campfire");
  });

  test("the improved buildings themselves are absent", () => {
    const two = planPulse(scene, [{ id: ID }, { id: "armory" }]);
    expect(two.map((s) => s.id)).not.toContain(ID);
    expect(two.map((s) => s.id)).not.toContain("armory");
  });

  test("a building beyond the reach is absent", () => {
    const far = buildings(scene).find(
      (e) => e !== source && !isRough(e) && dist(source, e) > PORTEE_DP,
    ) as Entity;
    expect(far).toBeDefined();
    const planned = planPulse(scene, [{ id: ID }]).map((s) => s.id);
    expect(planned).not.toContain(far.configId);
    expect(planned).toContain("armory");
    const moved: Scene = {
      ...scene,
      layers: {
        ...scene.layers,
        objects: scene.layers.objects.map((e) =>
          e.kind === "building" && e.configId === "armory"
            ? { ...e, footprint: { ...e.footprint, corner: [80, 80] as const } }
            : e,
        ),
      },
    };
    expect(planPulse(moved, [{ id: ID }]).map((s) => s.id)).not.toContain("armory");
  });

  test("a source that is not in the scene plans nothing", () => {
    expect(planPulse(scene, [{ id: "not_a_building" as BuildingId }])).toEqual([]);
  });
});

describe("flare and pulseEnd", () => {
  test("flare is 0 until its delay, a half sine over FLARE_MS, 0 from the end", () => {
    expect(flare(100, 100)).toBe(0);
    expect(flare(50, 100)).toBe(0);
    expect(flare(100 + FLARE_MS / 2, 100)).toBeCloseTo(1, 9);
    expect(flare(100 + FLARE_MS / 4, 100)).toBeCloseTo(Math.sin(Math.PI / 4), 9);
    expect(flare(100 + FLARE_MS, 100)).toBe(0);
    expect(flare(1000, 100)).toBe(0);
  });

  test("pulseEnd is the last flare's end, 0 with no stop", () => {
    const stops: PulseStop[] = [
      { id: "forge", delay: 300 },
      { id: "armory", delay: 500 },
    ];
    expect(pulseEnd(stops)).toBe(500 + FLARE_MS);
    expect(pulseEnd([])).toBe(0);
  });
});

// ---- 2. useGrowth: plan, remember, giveBack, quietUntil, pulse
const STOPS: PulseStop[] = [
  { id: "forge", delay: 100 },
  { id: "campfire", delay: 400 },
];
const END = 400 + FLARE_MS;
const hookArgs = (over: Partial<Parameters<typeof useGrowth>[0]> = {}) => ({
  ctx: {},
  moment: true,
  onClaim: jest.fn(),
  focus: jest.fn(),
  shake: jest.fn(),
  ...over,
});
const play = async (over: Partial<Parameters<typeof useGrowth>[0]> = {}) => {
  const h = await renderHook(() => useGrowth(hookArgs(over)));
  const t0 = Date.now();
  await act(() => h.result.current.dispatch(claim));
  return { ...h, t0 };
};

describe("useGrowth pulse", () => {
  test("quietUntil is null at rest, infinite from the tap, then the pulse's end on the reducer clock, then null", async () => {
    const plan = jest.fn(() => STOPS);
    const h = await renderHook(() => useGrowth(hookArgs({ plan })));
    expect(h.result.current.quietUntil).toBeNull();
    const t0 = Date.now();
    await act(() => h.result.current.dispatch(claim));
    expect(h.result.current.quietUntil).toBe(Number.POSITIVE_INFINITY);
    await advance(PULSE_AT - 50);
    expect(h.result.current.quietUntil).toBe(Number.POSITIVE_INFINITY);
    expect(plan).not.toHaveBeenCalled();
    await advance(50);
    expect(plan.mock.calls).toEqual([[ITEMS]]);
    expect(h.result.current.quietUntil).toBe(t0 + PULSE_AT + END);
    await advance(END - 50);
    expect(h.result.current.quietUntil).toBe(t0 + PULSE_AT + END);
    await advance(50);
    expect(h.result.current.quietUntil).toBeNull();
    expect(h.result.current.playing).toBe(true);
    await advance(WHOLE);
    expect(plan).toHaveBeenCalledTimes(1);
  });

  test("a skip ends the quiet at once and never plans", async () => {
    const plan = jest.fn(() => STOPS);
    const giveBack = jest.fn();
    const h = await play({ plan, giveBack });
    await advance(300);
    expect(h.result.current.quietUntil).toBe(Number.POSITIVE_INFINITY);
    await act(() => h.result.current.dispatch({ type: "skip" }));
    expect(giveBack).toHaveBeenCalledTimes(1);
    expect(h.result.current.quietUntil).toBeNull();
    expect(h.result.current.pulse).toBeNull();
    await advance(WHOLE);
    expect(plan).not.toHaveBeenCalled();
  });

  test("reduced motion and moment false are never quiet and never pulse", async () => {
    const control = await play({ plan: () => STOPS });
    expect(control.result.current.quietUntil).toBe(Number.POSITIVE_INFINITY);
    await control.unmount();
    for (const over of [{ ctx: { reducedMotion: true } }, { moment: false }]) {
      const plan = jest.fn(() => STOPS);
      const h = await play({ ...over, plan });
      const seen: unknown[] = [];
      for (let i = 0; i < 8; i++) {
        seen.push([h.result.current.quietUntil, h.result.current.pulse]);
        await advance(500);
      }
      expect(seen).toEqual(Array.from({ length: 8 }, () => [null, null]));
      expect(plan).not.toHaveBeenCalled();
      await h.unmount();
    }
  });

  test("pulse is non-null only during the pulse step, with the stops by id and a clock from 0", async () => {
    const h = await play({ plan: () => STOPS });
    expect(h.result.current.pulse).toBeNull();
    await advance(PULSE_AT - 50);
    expect(h.result.current.pulse).toBeNull();
    await advance(50);
    const p = h.result.current.pulse;
    expect(p && [...p.stops]).toEqual([
      ["forge", 100],
      ["campfire", 400],
    ]);
    expect(p?.t.get()).toBeLessThan(60);
    await advance(300);
    const mid = h.result.current.pulse?.t.get() ?? -1;
    expect(mid).toBeGreaterThanOrEqual(250);
    expect(mid).toBeLessThanOrEqual(350);
    await advance(END);
    expect(h.result.current.pulse).toBeNull();
  });

  test("remember runs before focus, once; giveBack runs on entering the pulse step, once", async () => {
    const order: string[] = [];
    const remember = jest.fn(() => order.push("remember"));
    const giveBack = jest.fn(() => order.push("giveBack"));
    const focus = jest.fn(() => order.push("focus"));
    await play({ remember, giveBack, focus, plan: () => STOPS });
    expect(order).toEqual(["remember", "focus"]);
    await advance(PULSE_AT - 50);
    expect(giveBack).not.toHaveBeenCalled();
    await advance(50);
    expect(order).toEqual(["remember", "focus", "giveBack"]);
    await advance(WHOLE);
    expect(giveBack).toHaveBeenCalledTimes(1);
  });

  test("a skip, an unmount and reduced motion mid-growth each give the view back once", async () => {
    const skip = jest.fn();
    const a = await play({ giveBack: skip });
    await advance(300);
    await act(() => a.result.current.dispatch({ type: "skip" }));
    await act(() => a.result.current.dispatch({ type: "skip" }));
    expect(skip).toHaveBeenCalledTimes(1);
    await a.unmount();
    expect(skip).toHaveBeenCalledTimes(1);

    const gone = jest.fn();
    const b = await play({ giveBack: gone });
    await advance(300);
    await b.unmount();
    expect(gone).toHaveBeenCalledTimes(1);

    const reduced = jest.fn();
    const c = await renderHook(
      (p: boolean) => useGrowth(hookArgs({ ctx: { reducedMotion: p }, giveBack: reduced })),
      {
        initialProps: false,
      },
    );
    await act(() => c.result.current.dispatch(claim));
    await advance(300);
    await c.rerender(true);
    expect(reduced).toHaveBeenCalledTimes(1);
  });
});

// ---- 3. the camera gives the view back
const island: Rect = { x: 0, y: 0, w: 2000, h: 1000 };
const area: Area = { w: 400, h: 800 };
const zoom = content.mapMeta.zoom;
const frame = frameScene({ x: 700, y: 300, w: 600, h: 400 }, area, zoom);
const limits = cameraLimits(island, area, zoom.steps, zoom.steps[0] ?? 0, fitZoom(island, area));
const cam = () =>
  renderHook(() => useCamera({ area, island, frame, growing: false, reducedMotion: false }));
const POSE: Rect = { x: 900, y: 400, w: 80, h: 60 };
const OTHER: Rect = { x: 1300, y: 600, w: 80, h: 60 };

describe("useCamera remember, giveBack, grab", () => {
  test("giveBack glides back to the pose at remember, after a glide to a building", async () => {
    const { result } = await cam();
    const at = { ...result.current.camera.get() };
    await act(() => result.current.remember());
    await act(() => result.current.focus(POSE, undefined, 700));
    await advance(800);
    expect(result.current.camera.get()).toEqual(focusOn(at, POSE, limits));
    await act(() => result.current.giveBack());
    await advance(500);
    expect(result.current.camera.get()).toEqual(at);
  });

  test("remember during a glide stores the glide's target, not where the camera is", async () => {
    const { result } = await cam();
    const at = { ...result.current.camera.get() };
    await act(() => result.current.focus(POSE, undefined, 700));
    await advance(100);
    await act(() => result.current.remember());
    await act(() => result.current.focus(OTHER, undefined, 700));
    await advance(800);
    await act(() => result.current.giveBack());
    await advance(500);
    expect(result.current.camera.get()).toEqual(focusOn(at, POSE, limits));
  });

  test("a second giveBack does nothing", async () => {
    const { result } = await cam();
    await act(() => result.current.remember());
    await act(() => result.current.focus(POSE, undefined, 700));
    await advance(800);
    await act(() => result.current.giveBack());
    await advance(500);
    await act(() => result.current.panBy(40, 0));
    const held = { ...result.current.camera.get() };
    await act(() => result.current.giveBack());
    await advance(1000);
    expect(result.current.camera.get()).toEqual(held);
  });

  test("grab stops the glide where it is and forgets the pose: giveBack then moves nothing", async () => {
    const { result } = await cam();
    const at = { ...result.current.camera.get() };
    await act(() => result.current.remember());
    await act(() => result.current.focus(POSE, undefined, 700));
    await advance(200);
    await act(() => result.current.grab());
    const held = { ...result.current.camera.get() };
    expect(held).not.toEqual(at);
    expect(held).not.toEqual(focusOn(at, POSE, limits));
    await advance(1000);
    expect(result.current.camera.get()).toEqual(held);
    await act(() => result.current.giveBack());
    await advance(1000);
    expect(result.current.camera.get()).toEqual(held);
  });
});

const layoutOf = (id: string, w: number, h: number) =>
  fireEvent(screen.getByTestId(id, { hidden: true }), "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width: w, height: h } },
  });
const tree = (input: SceneInput, request?: Claim, extra: { claimable?: BuildingId[] } = {}) => (
  <GestureHandlerRootView>
    <VillageMap
      moment
      input={input}
      claimable={extra.claimable}
      growth={request && { request, onClaim: jest.fn() }}
    />
  </GestureHandlerRootView>
);
const finger = (event: "touchStart" | "touchEnd") =>
  act(() => fireEvent(screen.getByTestId("village-map", { hidden: true }), event));
// A tap: the finger lands and leaves.
const touch = async () => {
  await finger("touchStart");
  await finger("touchEnd");
};
const pan = (dx: number, dy: number) =>
  act(() =>
    fireGestureHandler(getByGestureTestId("village-pan"), [
      { state: State.BEGAN },
      { state: State.ACTIVE },
      { state: State.ACTIVE, translationX: dx, translationY: dy },
      { state: State.END, velocityX: 0, velocityY: 0 },
    ]),
  );
// What the map's camera host draws, a pose in transform form (rest samples only: a shake adds to translateY).
const view = () =>
  (
    getAnimatedStyle as unknown as (c: { props: Record<string, unknown> }) => {
      transform?: Record<string, number>[];
    }
  )(screen.getByTestId("village-camera", { hidden: true })).transform;
// A zoomed view far from the forge, so the glide toward it moves the camera.
const opened = async () => {
  villageRuntime.camera = { zoom: zoom.steps[1] ?? 1, x: -400, y: 0 };
  await render(tree(OLD));
  await act(() => layoutOf("village-map", 400, 800));
  // one frame so the camera host draws the laid-out pose, then the player taps Evolve
  await advance(1);
  const atTap = view();
  await act(() => screen.rerender(tree(OLD, claim)));
  return atTap;
};

describe("VillageMap camera during a growth", () => {
  test("after the hold the camera is back on the view at the tap, and was on the building before", async () => {
    const atTap = await opened();
    await advance(1500);
    expect(view()).not.toEqual(atTap);
    await advance(WHOLE - 1500 + 600);
    expect(view()).toEqual(atTap);
  });

  test("a skip gives the view back once: a second touch moves nothing", async () => {
    const atTap = await opened();
    await advance(400);
    await touch();
    await advance(1000);
    expect(view()).toEqual(atTap);
    await pan(40, 0);
    const held = view();
    expect(held).not.toEqual(atTap);
    await touch();
    await advance(1000);
    expect(view()).toEqual(held);
  });

  test("a skip during the camera step: the glide toward the building never lands after the return", async () => {
    const atTap = await opened();
    await advance(60);
    await touch();
    await advance(10000);
    expect(view()).toEqual(atTap);
  });

  test("a drag during the growth keeps the camera where the hand left it, from the first touch", async () => {
    const atTap = await opened();
    await advance(1000);
    // as a player's finger: the touch skips the growth, the pan grabs the camera, the finger leaves
    await finger("touchStart");
    const before = view();
    await advance(20);
    await pan(30, 0);
    await finger("touchEnd");
    const held = view();
    expect(held).not.toEqual(atTap);
    expect(held).not.toEqual(before);
    await advance(10000);
    expect(view()).toEqual(held);
  });

  test("a tap that is no drag gives the view back when the finger leaves", async () => {
    const atTap = await opened();
    await advance(1000);
    await finger("touchStart");
    await advance(1000);
    expect(view()).not.toEqual(atTap);
    await finger("touchEnd");
    await advance(10000);
    expect(view()).toEqual(atTap);
  });
});

// ---- 4. the quiet, rendered
// G8L-06: the night's pools are baked into the skirts, so the quiet now holds back the claim glows alone
const night = sceneOf(NEW);
const GLOW = "overlay:armory/glow";
const present = (id: string) => screen.queryByTestId(id, { hidden: true }) !== null;
const flares = () => screen.queryAllByTestId(/^pulse\/.*\/flare$/, { hidden: true });
const calm = () => present(GLOW);
const NOISY = true;

describe("the quiet", () => {
  const withGrowth = async (request?: Claim) => {
    const r = await render(tree(OLD, undefined, { claimable: ["armory"] }));
    expect(calm()).toEqual(NOISY);
    expect(night.layers.ambiance.filter((e) => e.configId !== "veil")).toEqual([]);
    await r.rerender(tree(OLD, request, { claimable: ["armory"] }));
    return r;
  };

  test("claim glows are gone from the tap to the end of the pulse, and back after", async () => {
    await withGrowth(claim);
    const seen: unknown[] = [];
    for (const [ms, label] of [
      [300, "site"],
      [1000, "moment"],
      [1000, "hold"],
      [100, "pulse"],
    ] as const) {
      await advance(ms);
      seen.push([label, calm()]);
    }
    expect(seen).toEqual(["site", "moment", "hold", "pulse"].map((l) => [l, false]));
    await advance(WHOLE + 500);
    expect(calm()).toEqual(NOISY);
  });

  test("under reduced motion the claim glow never disappears", async () => {
    const control = await withGrowth(claim);
    await advance(300);
    expect(present(GLOW)).toBe(false);
    await control.unmount();
    const life = { focused: false, reducedMotion: true, fige: false, e2e: false, paused: false };
    const r = await render(
      <GestureHandlerRootView>
        <VillageMap moment life={life} input={OLD} claimable={["armory"]} />
      </GestureHandlerRootView>,
    );
    await r.rerender(
      <GestureHandlerRootView>
        <VillageMap
          moment
          life={life}
          input={OLD}
          claimable={["armory"]}
          growth={{ request: claim, onClaim: jest.fn() }}
        />
      </GestureHandlerRootView>,
    );
    for (let i = 0; i < 8; i++) {
      expect(present(GLOW)).toBe(true);
      await advance(500);
    }
  });

  test("a building draws no door glow while the village is quiet, and one when it is not", async () => {
    const e = buildings(night).find((x) => x.configId === ID) as Entity;
    const seg = {
      state: "act" as const,
      from: [0, 0] as [number, number],
      to: [0, 0] as [number, number],
      t0: 0,
      durationMs: 100,
      rank: null,
      rankFrom: 0,
      door: ID,
    };
    const doors = {
      stops: { [e.configId]: [seg] },
      startMs: 0,
      t: makeMutable(0),
      effects: new Set<string>(),
    };
    const at = (quiet: number | null) => (
      <DoorsContext.Provider value={doors}>
        <QuietContext.Provider value={quiet}>
          <Building entity={e} light="night" hidden={false} />
        </QuietContext.Provider>
      </DoorsContext.Provider>
    );
    const r = await render(at(null));
    expect(present(`${e.id}/door`)).toBe(true);
    await r.rerender(at(1));
    expect(present(`${e.id}/door`)).toBe(false);
  });

  test("the pulse mounts one flare host per planned building, behind its body, counted by MOMENT_COSTS.flare", async () => {
    await withGrowth(claim);
    expect(flares()).toHaveLength(0);
    await advance(PULSE_AT + 100);
    const stops = planPulse(night, [{ id: ID }]);
    expect(stops.length).toBeGreaterThan(0);
    const hosts = flares();
    const { hostViews, animatedHosts, svgs } = MOMENT_COSTS.flare;
    expect([hostViews, animatedHosts, svgs]).toEqual([1, 1, ["pose"]]);
    expect(hosts.length).toBe(stops.length * hostViews);
    expect(hosts.length).toBe(stops.length * animatedHosts);
    const order = screen
      .queryAllByTestId(/.*/, { hidden: true })
      .map((n) => n.props.testID as string);
    for (const s of stops) {
      const e = buildings(night).find((x) => x.configId === s.id) as Entity;
      expect(order.indexOf(`pulse/${e.id}/flare`)).toBeGreaterThanOrEqual(0);
      expect(order.indexOf(`pulse/${e.id}/flare`)).toBeLessThan(order.indexOf(e.id));
    }
  });
});
