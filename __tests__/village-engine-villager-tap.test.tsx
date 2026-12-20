// G6-26: tap a villager. Pick hands the actor to the screen, the villager turns in 180 ms (a view override in the
// runtime store, held until its next walking segment, never a plan change) and the bubble shows a daily line
// villagers.<role>.<moment> with its tail.
import "./helpers/gestureRuntime";
import assert from "node:assert/strict";
import { act, fireEvent, render, renderHook, screen, within } from "@testing-library/react-native";
import { AccessibilityInfo, BackHandler, Dimensions, StyleSheet } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { makeMutable } from "react-native-reanimated";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";
import { QUEUE_BULLE } from "@/components/village/bubbleLayout";
import { VillagerBubble } from "@/components/village/engine/bubble/VillagerBubble";
import * as content from "@/components/village/engine/content";
import { Actor, PlanActor } from "@/components/village/engine/kinds/Actor";
import { EntityView } from "@/components/village/engine/kinds/EntityView";
import { Objects } from "@/components/village/engine/layers/Objects";
import { type PickArgs, usePick } from "@/components/village/engine/runtime/usePick";
import {
  type Facing,
  faceActor,
  ReducedMotionContext,
  releaseActor,
  resetVillageRuntime,
  useFacing,
  villageRuntime,
} from "@/components/village/engine/runtime/villageRuntime";
import { VillageScene } from "@/components/village/VillageScene";
import { indiceReplique } from "@/components/village/walkers";
import * as crestDb from "@/db/crest";
import * as feedDb from "@/db/milestoneFeed";
import { type BuildingCode, buildingDefinitions } from "@/db/schema";
import * as village from "@/db/village";
import { i18n } from "@/i18n";
import type { WaveActor, WavePlan } from "@/src/engine/behaviour/plan";
import type { Area, Camera } from "@/src/engine/core/camera";
import { CELL_DP } from "@/src/engine/core/projection";
import { type PickTarget, pick } from "@/src/engine/pick/pick";
import { composeScene } from "@/src/engine/scene/compose";
import { entityId } from "@/src/engine/scene/ids";
import type { Scene } from "@/src/engine/scene/types";
import config from "@/tamagui.config";
import { villageInput } from "@/tools/engine/scene-cmd";

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("@/db/adventures", () => ({ listFinishedRunSummaries: jest.fn().mockResolvedValue([]) }));
jest.mock("@/db/completed", () => ({
  getRecentContributingSessions: jest.fn().mockResolvedValue([]),
  getFirstSession: jest.fn().mockResolvedValue(null),
  getContributingExercises: jest.fn().mockResolvedValue([]),
}));
jest.mock("expo-screen-orientation", () => ({
  unlockAsync: jest.fn().mockResolvedValue(undefined),
  lockAsync: jest.fn().mockResolvedValue(undefined),
  OrientationLock: { PORTRAIT_UP: 1 },
}));
jest.mock("expo-router", () => ({
  useFocusEffect: (cb: () => void) => require("react").useEffect(cb, [cb]),
  useIsFocused: () => true,
  usePathname: () => "/village",
  useLocalSearchParams: () => ({}),
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock("@/components/common/FlameFlicker", () => ({ FlameFlicker: () => null }));
jest.mock("@/hooks/useReducedMotion", () => ({
  ...jest.requireActual("@/hooks/useReducedMotion"),
  useReducedMotion: () => true,
}));
const mockMapProps: { onTap?: PickArgs["onTap"]; reducedMotion?: boolean }[] = [];
jest.mock("@/components/village/engine/VillageMap", () => {
  const { View } = require("react-native");
  const React = require("react");
  const Carte = (props: (typeof mockMapProps)[number]) => {
    const {
      ReducedMotionContext: motion,
    } = require("@/components/village/engine/runtime/villageRuntime");
    mockMapProps.push({ ...props, reducedMotion: React.useContext(motion) });
    return React.createElement(View, { testID: "iso-village" });
  };
  return { VillageMap: Carte };
});

const advance = (ms: number) => act(() => jest.advanceTimersByTime(ms));
const hostOf = (id: string) => screen.getByTestId(id, { hidden: true });

// ---------------------------------------------------------------- a plan with one resting trader, then a walk
const AREA: Area = { w: 400, h: 800 };
const FEET: [number, number] = [9000, 9000];
const AWAY: [number, number] = [9200, 9000];
const START = 1000;
const TRADER = entityId("trader", "smith", [3, 4]);
const seg = (
  state: "walk" | "act",
  from: [number, number],
  to: [number, number],
  t0: number,
  durationMs: number,
) => ({ state, from, to, t0, durationMs, rank: 0, rankFrom: Math.max(0, t0 - 120) });
const traderOf = (segments: WaveActor["segments"]): WaveActor => ({
  id: TRADER,
  kind: "trader",
  configId: "smith",
  segments,
  steps: [],
});
const planOf = (a: WaveActor): WavePlan => ({
  wave: 1,
  startMs: START,
  party: false,
  actors: [a],
  walkers: [a.id],
  ends: {},
  effectsOn: [],
});
// resting 0..4000 (local), then walks FEET -> AWAY for 2000
const RESTS_THEN_WALKS = traderOf([
  seg("act", FEET, FEET, 0, 4000),
  seg("walk", FEET, AWAY, 4000, 2000),
]);
const RESTS_ONLY = traderOf([seg("act", FEET, FEET, 0, 4000)]);

const compose = (): Scene =>
  composeScene(villageInput(6, "day", null, "standard", 1), content, {
    shadows: content.shadowsOf,
    masks: content.maskOf,
    order: content.staticOrder(),
  });

/** usePick on a camera centred so that map point `at` sits at the middle of the area; `tap(dx)` taps dx dp right of it. */
async function picker(at: [number, number], onTap: jest.Mock) {
  const camera = makeMutable<Camera>({ zoom: 1, x: at[0], y: at[1] });
  const hook = await renderHook(() =>
    usePick({ scene: compose(), camera, area: AREA, shakeY: makeMutable(0), ready: false, onTap }),
  );
  return (dx = 0, dy = 0) => hook.result.current.tap(AREA.w / 2 + dx, AREA.h / 2 + dy);
}
// the box of a resting trader is 0.5 x 0.9 cell above its feet: its middle is 0.45 cell above them
const MIDDLE: [number, number] = [FEET[0], FEET[1] - (CELL_DP * 0.9) / 2];

const maskKey = (e: Scene["layers"]["objects"][number]) => {
  const key = e.traits.tap ?? e.slot.find((s) => s.part === "body")?.visual;
  return key ? content.maskOf(e.configId)[key] : undefined;
};
/** Map points on the opaque cells of every building's mask. */
function* opaqueCells(scene: Scene) {
  for (const e of scene.layers.objects) {
    const m = e.kind === "building" ? maskKey(e) : undefined;
    if (!m) continue;
    const s = (m.w * m.pas) / e.pose.w;
    for (let i = 0; i < m.bits.length; i += 3) {
      if (m.bits[i] !== 1) continue;
      const [r, col] = [Math.floor(i / m.w), i % m.w];
      const p: [number, number] = [
        e.pose.x + ((col + 0.5) * m.pas) / s,
        e.pose.y + ((r + 0.5) * m.pas) / s,
      ];
      yield { id: e.id, p };
    }
  }
}

// These screens read the wall clock for the light and the day: pin it, and run at noon and at 23:30.
describe.each([
  ["noon", 12, 0],
  ["23:30", 23, 30],
])("at %s", (_label, h, m) => {
  beforeEach(() => {
    jest.useFakeTimers({
      now: new Date(2026, 5, 21, h, m),
      doNotFake: ["nextTick", "queueMicrotask"],
    });
    resetVillageRuntime();
    mockMapProps.length = 0;
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  describe("a tap on a resting trader", () => {
    test("onTap gets the trader and its head in screen dp", async () => {
      villageRuntime.plan = planOf(RESTS_THEN_WALKS);
      villageRuntime.t = START + 500;
      const onTap = jest.fn();
      const tap = await picker(MIDDLE, onTap);
      tap(5);
      const target: PickTarget = { kind: "trader", ownerId: TRADER };
      expect(onTap.mock.calls).toHaveLength(1);
      expect(onTap.mock.calls[0]?.[0]).toEqual(target);
      // feet are 0.45 cell under the middle of the area; the head is 0.9 cell above the feet
      const anchor = onTap.mock.calls[0]?.[1] as [number, number];
      expect(anchor[0]).toBeCloseTo(AREA.w / 2, 6);
      expect(anchor[1]).toBeCloseTo(AREA.h / 2 + CELL_DP * 0.45 - CELL_DP * 0.9, 6);
    });

    test("a tap right of the feet turns it toward +1, held until its next walk starts", async () => {
      villageRuntime.plan = planOf(RESTS_THEN_WALKS);
      villageRuntime.t = START + 500;
      const tap = await picker(MIDDLE, jest.fn());
      tap(5);
      expect(villageRuntime.facing[TRADER]).toEqual({
        sens: 1,
        at: START + 500,
        until: START + 4000,
      } satisfies Facing);
    });

    test("a tap left of the feet turns it toward -1", async () => {
      villageRuntime.plan = planOf(RESTS_THEN_WALKS);
      villageRuntime.t = START + 500;
      const tap = await picker(MIDDLE, jest.fn());
      tap(-5);
      expect(villageRuntime.facing[TRADER]).toEqual({
        sens: -1,
        at: START + 500,
        until: START + 4000,
      });
    });

    test("with no walk left in the plan the turn is held to Infinity", async () => {
      villageRuntime.plan = planOf(RESTS_ONLY);
      villageRuntime.t = START + 500;
      const tap = await picker(MIDDLE, jest.fn());
      tap(5);
      expect(villageRuntime.facing[TRADER]).toEqual({ sens: 1, at: START + 500, until: Infinity });
    });

    test("the plan is the same object and deep-equal after the tap", async () => {
      const plan = planOf(RESTS_THEN_WALKS);
      const before = structuredClone(plan);
      villageRuntime.plan = plan;
      villageRuntime.t = START + 500;
      const tap = await picker(MIDDLE, jest.fn());
      tap(5);
      expect(villageRuntime.plan).toBe(plan);
      expect(plan).toEqual(before);
      // the tap did turn the actor, so the call really ran
      expect(villageRuntime.facing[TRADER]?.sens).toBe(1);
    });
  });

  describe("a tap on a walker", () => {
    test("picks it where the live clock draws it, not where the stale store time says", async () => {
      villageRuntime.plan = planOf(RESTS_THEN_WALKS);
      villageRuntime.t = START; // stale: the actor would stand at FEET, 100 dp from the tap
      villageRuntime.clock = makeMutable(START + 5000); // halfway through the walk: x = 9100
      const onTap = jest.fn();
      const mid: [number, number] = [(FEET[0] + AWAY[0]) / 2, MIDDLE[1]];
      const tap = await picker(mid, onTap);
      tap(0);
      expect(onTap.mock.calls[0]?.[0]).toEqual({ kind: "trader", ownerId: TRADER });
      // its head is handed over for the bubble's tail, at the drawn feet
      expect(onTap.mock.calls[0]?.[1]?.[0]).toBeCloseTo(AREA.w / 2, 6);
      // already walking: the walk is its next walking segment, so it does not turn
      expect(villageRuntime.facing[TRADER]).toBeUndefined();
    });
  });

  describe("a tap on a building", () => {
    /** A map point on a building's opaque art that the real pick resolves to that building. */
    function opaqueBuildingPoint(scene: Scene) {
      for (const { id, p } of opaqueCells(scene)) {
        const want = pick(p, scene, null, 0, scene.layers.overlay, {
          zoom: 1,
          masks: content.maskOf,
        });
        if (want?.kind === "building" && want.ownerId === id) return { p, want };
      }
      throw new Error("no building with an opaque cell that picks to itself");
    }

    test("is handed over as before, with an undefined anchor, and turns nobody", async () => {
      villageRuntime.plan = planOf(RESTS_THEN_WALKS);
      villageRuntime.t = START + 500;
      const hit = opaqueBuildingPoint(compose());
      const onTap = jest.fn();
      const tap = await picker(hit.p, onTap);
      tap(0);
      expect(onTap.mock.calls).toStrictEqual([[hit.want, undefined]]);
      expect(villageRuntime.facing).toEqual({});
      // the tap must also have handed the plan to pick: a resting trader off the building is not hit
      expect(villageRuntime.plan?.actors[0]?.id).toBe(TRADER);
      const onTap2 = jest.fn();
      const tapActor = await picker(MIDDLE, onTap2);
      tapActor(0);
      expect(onTap2.mock.calls[0]?.[0]).toEqual({ kind: "trader", ownerId: TRADER });
    });
  });

  // ---------------------------------------------------------------- the turn on the screen
  const scaleX = (id: string) => {
    const style = hostOf(id).props.jestAnimatedStyle as
      | { value: { transform?: Record<string, number>[] } & Record<string, unknown> }
      | undefined;
    assert(style);
    return {
      keys: Object.keys(style.value),
      x: Object.assign({}, ...(style.value.transform ?? [])).scaleX as number | undefined,
    };
  };

  describe("PlanActor releases its facing", () => {
    const TURN = `${TRADER}/turn`;
    const draw = (segIndex: number, t = makeMutable(START + 500)) => (
      <PlanActor actor={RESTS_THEN_WALKS} seg={segIndex} startMs={START} t={t} light="day" />
    );

    test("a segment that starts at `until` ends the hold: the entry and the turn node are gone", async () => {
      const view = await render(draw(0));
      await act(() => faceActor(TRADER, -1, START + 500, START + 4000));
      expect(screen.queryByTestId(TURN, { hidden: true })).not.toBeNull();
      await view.rerender(draw(1));
      expect(TRADER in villageRuntime.facing).toBe(false);
      expect(screen.queryByTestId(TURN, { hidden: true })).toBeNull();
    });

    test("a walk that began after the tap ends the hold even when `until` is Infinity", async () => {
      const view = await render(draw(0));
      await act(() => faceActor(TRADER, -1, START + 500, Infinity));
      await view.rerender(draw(1));
      expect(TRADER in villageRuntime.facing).toBe(false);
      expect(screen.queryByTestId(TURN, { hidden: true })).toBeNull();
    });

    test("the same segment keeps the facing and the turn node", async () => {
      const view = await render(draw(0));
      await act(() => faceActor(TRADER, -1, START + 500, START + 4000));
      await view.rerender(draw(0));
      expect(villageRuntime.facing[TRADER]).toEqual({
        sens: -1,
        at: START + 500,
        until: START + 4000,
      });
      expect(screen.queryByTestId(TURN, { hidden: true })).not.toBeNull();
    });

    test("a PlanActor that unmounts releases its facing", async () => {
      const view = await render(draw(0));
      await act(() => faceActor(TRADER, -1, START + 500, START + 4000));
      await view.unmount();
      expect(TRADER in villageRuntime.facing).toBe(false);
    });
  });

  describe("a real tap on a resting trader, drawn by the objects layer", () => {
    test("is released, entry and turn node, when the plan's next walk starts", async () => {
      const t = makeMutable(START + 500);
      villageRuntime.plan = planOf(RESTS_THEN_WALKS);
      // the picker's hook renders first: `screen` stays on the layer
      const tap = await picker(MIDDLE, jest.fn());
      await render(
        <Objects
          scene={compose()}
          light="day"
          plan={planOf(RESTS_THEN_WALKS)}
          t={t}
          running
          end={makeMutable(START + 20000)}
        />,
      );
      // the layer's PlanActor registered the clock the tap reads
      expect(villageRuntime.clock).toBe(t);
      await act(() => tap(5));
      expect(villageRuntime.facing[TRADER]).toEqual({
        sens: 1,
        at: START + 500,
        until: START + 4000,
      });
      expect(screen.queryByTestId(`${TRADER}/turn`, { hidden: true })).not.toBeNull();
      t.set(START + 4100);
      await advance(4000);
      expect(TRADER in villageRuntime.facing).toBe(false);
      expect(screen.queryByTestId(`${TRADER}/turn`, { hidden: true })).toBeNull();
    });
  });

  // PR1 R1: a step in the last second of a life waits the ease's extra real time, not its clock ms
  test("a segment change under the clock's ease is drawn when the clock is there, not at its clock ms", async () => {
    const END = START + 4000;
    const t = makeMutable(END - 1000);
    await render(
      <Objects
        scene={compose()}
        light="day"
        plan={planOf(RESTS_THEN_WALKS)}
        t={t}
        running
        end={makeMutable(END)}
      />,
    );
    // the segment change releases the facing: what the layer drew is read off it
    await act(() => faceActor(TRADER, -1, END - 1000, END));
    // out-quad over 2 s: half way through, the clock is three quarters there
    await advance(990);
    t.set(END - 250);
    await advance(910);
    expect(TRADER in villageRuntime.facing).toBe(true);
    t.set(END);
    await advance(200);
    expect(TRADER in villageRuntime.facing).toBe(false);
  });

  describe("PlanActor turns by view override", () => {
    // The mirror wrapper inside the host, mounted with the first facing: the still scene keeps its nodes.
    const TURN = `${TRADER}/turn`;
    const mount = async (clock = START + 500) => {
      const t = makeMutable(clock);
      await render(
        <PlanActor actor={RESTS_THEN_WALKS} seg={0} startMs={START} t={t} light="day" />,
      );
      return t;
    };

    test("without a facing there is no turn node and the host's transform keeps its six entries", async () => {
      await mount();
      expect(screen.queryByTestId(TURN, { hidden: true })).toBeNull();
      const style = hostOf(TRADER).props.jestAnimatedStyle?.value as { transform: object[] };
      expect(style.transform.map((e) => Object.keys(e)[0])).toEqual([
        "translateX",
        "translateY",
        "rotate",
        "scale",
        "scaleX",
        "scaleY",
      ]);
    });

    test("with a facing of -1, scaleX is midway at 90 ms and is -1 at 180 ms", async () => {
      await mount();
      await act(() => faceActor(TRADER, -1, START + 500, START + 4000));
      await advance(90);
      const mid = scaleX(TURN).x;
      expect(mid).toBeGreaterThan(-1);
      expect(mid).toBeLessThan(1);
      await advance(90);
      expect(scaleX(TURN).x).toBe(-1);
    });

    test("under reduced motion the turn snaps: scaleX is -1 at once, with no swing", async () => {
      const t = makeMutable(START + 500);
      await render(
        <ReducedMotionContext.Provider value>
          <PlanActor actor={RESTS_THEN_WALKS} seg={0} startMs={START} t={t} light="day" />
        </ReducedMotionContext.Provider>,
      );
      await act(() => faceActor(TRADER, -1, START + 500, START + 4000));
      await advance(1);
      expect(scaleX(TURN).x).toBe(-1);
    });

    test("once the clock passes `until` the turn is gone: scaleX is 1", async () => {
      const t = await mount();
      await act(() => faceActor(TRADER, -1, START + 500, START + 4000));
      await advance(200);
      expect(scaleX(TURN).x).toBe(-1);
      await act(() => t.set(START + 4100));
      await advance(200);
      expect(scaleX(TURN).x).toBe(1);
    });

    test("a second tap after the hold ended turns again from the face on screen, in 180 ms", async () => {
      const t = await mount();
      await act(() => faceActor(TRADER, -1, START + 500, START + 4000));
      await advance(200);
      await act(() => t.set(START + 4100));
      await advance(20);
      expect(scaleX(TURN).x).toBe(1);
      await act(() => faceActor(TRADER, -1, START + 4100, Infinity));
      await advance(90);
      const mid = scaleX(TURN).x;
      expect(mid).toBeGreaterThan(-1);
      expect(mid).toBeLessThan(1);
      await advance(90);
      expect(scaleX(TURN).x).toBe(-1);
    });

    test("registers its clock in the runtime for a tap to read", async () => {
      const t = await mount();
      expect(villageRuntime.clock).toBe(t);
    });
  });

  describe("a tap on an inhabitant", () => {
    const setup = async (dx: number) => {
      const e = compose().layers.objects.find((o) => o.kind === "inhabitant");
      assert(e);
      const feet: [number, number] = [e.pose.x + e.pose.w / 2, e.pose.y + e.pose.h];
      villageRuntime.t = 500;
      const onTap = jest.fn();
      const tap = await picker([feet[0], feet[1] - CELL_DP * 0.45], onTap);
      tap(dx);
      return { e, onTap };
    };

    test.each([
      [5, 1],
      [-5, -1],
    ])("a tap %i dp from its feet hands it over and turns it toward %i", async (dx, sens) => {
      const { e, onTap } = await setup(dx);
      expect(onTap.mock.calls[0]?.[0]).toEqual({ kind: "inhabitant", ownerId: e.id });
      const anchor = onTap.mock.calls[0]?.[1] as [number, number];
      expect(anchor[0]).toBeCloseTo(AREA.w / 2, 6);
      expect(anchor[1]).toBeCloseTo(AREA.h / 2 + 0.45 * CELL_DP - 0.9 * CELL_DP, 6);
      expect(villageRuntime.facing[e.id]).toEqual({ sens, at: 500, until: Infinity });
    });
  });

  // The rendered tree without its refs (their `current` holds a fiber, unique to each mount) or callbacks.
  const shape = (tree: unknown) =>
    JSON.stringify(tree, (_k, v) =>
      typeof v === "function" || (v !== null && typeof v === "object" && "current" in v)
        ? undefined
        : v,
    );

  describe("Actor (an inhabitant)", () => {
    const inhabitant = () => {
      const e = compose().layers.objects.find((o) => o.kind === "inhabitant");
      assert(e);
      return e;
    };

    test("without a facing renders exactly the EntityView tree, one node and no wrapper", async () => {
      const e = inhabitant();
      // Both stay mounted: an unmounted tree's refs are nulled, and toEqual would compare those.
      const bare = await render(<EntityView entity={e} light="day" hidden={false} />);
      // the facing hook must be read for the comparison to mean anything: a facing of another id changes nothing
      await act(() => faceActor("inhabitant:someone-else", -1, 0, Infinity));
      const view = await render(<Actor entity={e} light="day" hidden={false} />);
      // the host alone differs: a still inhabitant breathes, so its host carries one animated style; its children are EntityView's
      const [got, want] = [view.toJSON(), bare.toJSON()] as { type: string; children: unknown }[];
      expect(got?.type).toBe(want?.type);
      expect(shape(got?.children)).toBe(shape(want?.children));
    });

    test("with a facing, one Animated.View mirrors it, scaleX -1 after 180 ms", async () => {
      const e = inhabitant();
      await render(<Actor entity={e} light="day" hidden={false} />);
      await act(() => faceActor(e.id, -1, 0, Infinity));
      await advance(180);
      const wrapper = hostOf(e.id).parent;
      expect(Object.keys(wrapper?.props.jestAnimatedStyle?.value ?? {})).toEqual(["transform"]);
      const flat = Object.assign({}, ...(wrapper?.props.jestAnimatedStyle.value.transform ?? []));
      expect(flat.scaleX).toBe(-1);
    });

    test("under reduced motion the turn snaps: scaleX is -1 one millisecond after the tap", async () => {
      const e = inhabitant();
      await render(
        <ReducedMotionContext.Provider value>
          <Actor entity={e} light="day" hidden={false} />
        </ReducedMotionContext.Provider>,
      );
      await act(() => faceActor(e.id, -1, 0, Infinity));
      await advance(1);
      const flat = Object.assign(
        {},
        ...(hostOf(e.id).parent?.props.jestAnimatedStyle.value.transform ?? []),
      );
      expect(flat.scaleX).toBe(-1);
    });
  });

  describe("faceActor", () => {
    test("a third tap reuses the first tap's object: taps allocate nothing, each still a new snapshot", () => {
      const id = "trader:alloc-check";
      faceActor(id, -1, 10, 20);
      const first = villageRuntime.facing[id];
      faceActor(id, 1, 30, 40);
      const second = villageRuntime.facing[id];
      expect(second).not.toBe(first);
      expect(first).toEqual({ sens: -1, at: 10, until: 20 });
      faceActor(id, -1, 50, Infinity);
      expect(villageRuntime.facing[id]).toBe(first);
      expect(villageRuntime.facing[id]).toEqual({ sens: -1, at: 50, until: Infinity });
      expect(second).toEqual({ sens: 1, at: 30, until: 40 });
    });
  });

  describe("releaseActor", () => {
    const watch = async (id: string) => {
      let renders = 0;
      const hook = await renderHook(() => {
        renders += 1;
        return useFacing(id);
      });
      return { hook, renders: () => renders };
    };

    test("deletes the entry and tells the actors that read it", async () => {
      const id = "trader:release-check";
      const { hook } = await watch(id);
      await act(() => faceActor(id, -1, 10, 20));
      expect(hook.result.current).toEqual({ sens: -1, at: 10, until: 20 });
      await act(() => releaseActor(id));
      expect(id in villageRuntime.facing).toBe(false);
      expect(hook.result.current).toBeUndefined();
    });

    test("with no entry it is a no-op: nobody is notified", async () => {
      const id = "trader:never-tapped";
      const { renders } = await watch(id);
      const before = renders();
      await act(() => releaseActor(id));
      expect(renders()).toBe(before);
      expect(id in villageRuntime.facing).toBe(false);
    });

    test("a later tap reuses one of the two buffers from the first taps", () => {
      const id = "trader:buffers-after-release";
      faceActor(id, -1, 1, 2);
      const a = villageRuntime.facing[id];
      faceActor(id, 1, 3, 4);
      const b = villageRuntime.facing[id];
      assert(a && b);
      releaseActor(id);
      faceActor(id, -1, 5, 6);
      const again = villageRuntime.facing[id];
      expect([a, b]).toContain(again);
      expect(again).toEqual({ sens: -1, at: 5, until: 6 });
    });
  });

  describe("resetVillageRuntime", () => {
    test("clears every facing and tells the actors that read one", async () => {
      const hook = await renderHook(() => useFacing(TRADER));
      await act(() => faceActor(TRADER, -1, 10, 20));
      expect(hook.result.current).toEqual({ sens: -1, at: 10, until: 20 });
      await act(() => resetVillageRuntime());
      expect(villageRuntime.facing).toEqual({});
      expect(hook.result.current).toBeUndefined();
    });
  });

  // ---------------------------------------------------------------- the bubble
  const METRICS = {
    frame: { x: 0, y: 0, width: 360, height: 640 },
    insets: { top: 24, left: 0, right: 0, bottom: 16 },
  };
  const SMITH = { id: TRADER, role: "smith", habitant: false } as const;

  async function openBubble(
    villager: Partial<Parameters<typeof VillagerBubble>[0]["villager"] & object> = {},
    day = 20000,
    onClose = jest.fn(),
  ) {
    jest.spyOn(require("react-native"), "useWindowDimensions").mockReturnValue({
      width: 360,
      height: 640,
      scale: 2,
      fontScale: 1,
    });
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <TamaguiProvider config={config} defaultTheme="dark">
          <VillagerBubble
            villager={{ ...SMITH, anchor: [180, 400], ...villager }}
            day={day}
            zone={{ w: 360, h: 640 }}
            onClose={onClose}
          />
        </TamaguiProvider>
      </SafeAreaProvider>,
    );
    await act(() =>
      fireEvent(screen.getByTestId("iso-bulle"), "layout", {
        nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 200 } },
      }),
    );
    return onClose;
  }
  const pool = (role: string) => {
    const lines: unknown = i18n.t(`villagers.${role}.rest`, { returnObjects: true });
    assert(Array.isArray(lines));
    return lines as string[];
  };
  const lineShown = () => {
    const text = screen.getByTestId("iso-bulle-replique").props.children;
    return Array.isArray(text) ? text.join("") : text;
  };

  describe("VillagerBubble", () => {
    test("a trade's bubble shows its name and the day's line of villagers.smith.rest", async () => {
      await openBubble();
      expect(screen.getByTestId("iso-bulle-nom").props.accessibilityLabel).toBe(
        i18n.t("villagers.names.smith"),
      );
      const lines = pool("smith");
      expect(lineShown()).toBe(lines[indiceReplique(lines.length, 20000, TRADER)]);
    });

    test("an inhabitant is called by the habitant name, not a trade's", async () => {
      await openBubble({ id: "inhabitant:villager@1,1", role: "farmer", habitant: true });
      expect(screen.getByTestId("iso-bulle-nom").props.accessibilityLabel).toBe(
        i18n.t("village.iso.habitant"),
      );
      expect(pool("farmer")).toContain(lineShown());
    });

    test("the same villager says the same line all day, across two openings", async () => {
      await openBubble();
      const first = lineShown();
      await screen.unmount();
      await openBubble();
      expect(lineShown()).toBe(first);
    });

    test("it has its tail: placed above its anchor, hung from the tail's edge", async () => {
      await openBubble();
      const style = StyleSheet.flatten(screen.getByTestId("iso-bulle").props.style);
      expect([style.left, style.top, style.bottom]).toEqual([
        30,
        undefined,
        640 - 400 + QUEUE_BULLE,
      ]);
    });

    test("a null villager shows nothing", async () => {
      await render(
        <SafeAreaProvider initialMetrics={METRICS}>
          <TamaguiProvider config={config} defaultTheme="dark">
            <VillagerBubble
              villager={null}
              day={20000}
              zone={{ w: 360, h: 640 }}
              onClose={jest.fn()}
            />
          </TamaguiProvider>
        </SafeAreaProvider>,
      );
      expect(screen.queryByTestId("iso-bulle")).toBeNull();
      // and opening it is what changes that
      await screen.unmount();
      await openBubble();
      expect(screen.queryByTestId("iso-bulle")).not.toBeNull();
    });

    test("Back closes it", async () => {
      const spy = jest.spyOn(BackHandler, "addEventListener");
      const onClose = await openBubble();
      const handlers = spy.mock.calls
        .filter(([name]) => name === "hardwareBackPress")
        .map(([, h]) => h as () => boolean);
      expect(handlers.length).toBeGreaterThan(0);
      await act(() => {
        for (const h of handlers.reverse()) if (h()) break;
      });
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  // ---------------------------------------------------------------- the screen
  function building(code: BuildingCode, level: number): village.VillageBuilding {
    const def = buildingDefinitions[code];
    return {
      code,
      emoji: "",
      tier: def.tier,
      level,
      enName: code,
      frName: code,
      deName: code,
      esName: code,
      ruName: code,
      zhName: code,
      unlockCondition: "",
      relatedMuscle: def.relatedMuscle,
      driver: "muscle",
      metricValue: 300,
      nextTarget: 500,
    };
  }

  describe("the village screen", () => {
    beforeEach(() => {
      jest.spyOn(crestDb, "getCrest").mockResolvedValue(null);
      jest.spyOn(feedDb, "getRecentFeeds").mockResolvedValue({ muscle: {}, style: {}, outing: [] });
      jest.spyOn(village, "getVillageScene").mockResolvedValue({
        tier: 4,
        level: 8,
        title: {
          en: "Champion",
          fr: "Champion",
          de: "Champion",
          es: "Champion",
          ru: "Champion",
          zh: "Champion",
        },
        totalXp: 3180,
        flame: 0,
        streakDays: 0,
        flameChip: { kind: "banked", count: null },
        dominantSport: null,
        buildings: [building("campfire", 4), building("forge", 4)],
      });
      jest.spyOn(village, "getClaimedStages").mockResolvedValue({ campfire: 4, forge: 4 });
      jest.spyOn(village, "getClaimedBases").mockResolvedValue({});
      jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
      jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false);
      Dimensions.set({ window: { ...Dimensions.get("window"), fontScale: 1 } });
    });

    const mountScreen = async () => {
      const view = await render(
        <SafeAreaProvider
          initialMetrics={{
            frame: { x: 0, y: 0, width: 390, height: 844 },
            insets: { top: 47, left: 0, right: 0, bottom: 34 },
          }}
        >
          <TamaguiProvider config={config} defaultTheme="dark">
            <GestureHandlerRootView>
              <VillageScene iso />
            </GestureHandlerRootView>
          </TamaguiProvider>
        </SafeAreaProvider>,
      );
      await act(async () => {});
      await view.findByTestId("iso-village");
      return view;
    };
    const tapMap = (target: PickTarget | null, anchor?: [number, number]) =>
      act(async () => mockMapProps.at(-1)?.onTap?.(target, anchor));
    const names = () =>
      screen
        .queryAllByTestId("iso-bulle-nom", { includeHiddenElements: true })
        .map((n) => n.props.accessibilityLabel);

    test("a trader target opens the villager bubble, a building tap replaces it, null closes it", async () => {
      await mountScreen();
      await tapMap({ kind: "trader", ownerId: TRADER }, [200, 500]);
      expect(names()).toEqual([i18n.t("villagers.names.smith")]);
      await tapMap({ kind: "building", ownerId: entityId("building", "forge") });
      expect(names()).toHaveLength(1);
      expect(names()).not.toContain(i18n.t("villagers.names.smith"));
      await tapMap({ kind: "trader", ownerId: TRADER }, [200, 500]);
      expect(names()).toEqual([i18n.t("villagers.names.smith")]);
      await tapMap(null);
      expect(names()).toEqual([]);
    });

    test("the map is told the screen's reduced-motion setting, so a tapped villager snaps", async () => {
      await mountScreen();
      expect(mockMapProps.at(-1)?.reducedMotion).toBe(true);
    });

    test("the villager bubble keeps its tail at the anchor the map gave", async () => {
      await mountScreen();
      await tapMap({ kind: "trader", ownerId: TRADER }, [200, 500]);
      await act(() =>
        fireEvent(screen.getByTestId("iso-bulle"), "layout", {
          nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 200 } },
        }),
      );
      const style = StyleSheet.flatten(screen.getByTestId("iso-bulle").props.style);
      expect(style.bottom).toBe(Dimensions.get("window").height - 500 + QUEUE_BULLE);
      // and the bubble is the villager's, in the frame the screen owns
      expect(
        within(screen.getByTestId("iso-bulle")).getByTestId("iso-bulle-replique"),
      ).toBeTruthy();
    });
  });
});
