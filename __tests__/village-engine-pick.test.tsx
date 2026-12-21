import "./helpers/gestureRuntime";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { GestureHandlerRootView, State } from "react-native-gesture-handler";
import { fireGestureHandler, getByGestureTestId } from "react-native-gesture-handler/jest-utils";
import * as content from "@/components/village/engine/content";
import { villageRuntime } from "@/components/village/engine/runtime/villageRuntime";
import { VillageMap } from "@/components/village/engine/VillageMap";
import * as dev from "@/content/village/generated/index.dev";
import {
  type Area,
  type Camera,
  cameraLimits,
  clampCamera,
  fitZoom,
  frameScene,
  openingBox,
} from "@/src/engine/core/camera";
import { pick } from "@/src/engine/pick/pick";
import { composeScene } from "@/src/engine/scene/compose";
import type { BuildingId, Scene, SceneInput } from "@/src/engine/scene/types";
import { villageInput } from "@/tools/engine/scene-cmd";

jest.mock("@/src/sounds", () => ({ playHit: jest.fn(), setVillage: jest.fn() }));
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
}));
// The real maskOf behind a spy: the tests count what the map asks, the rule under test stays real.
jest.mock("@/components/village/engine/content", () => {
  const actual = jest.requireActual("@/components/village/engine/content");
  return { ...actual, maskOf: jest.fn(actual.maskOf) };
});
const realContent = jest.requireActual<typeof content>("@/components/village/engine/content");
const spy = content.maskOf as jest.MockedFunction<typeof content.maskOf>;

const IMAGE = "ViewManagerAdapter_ExpoImage";
const portrait: Area = { w: 400, h: 800 };
const advance = (ms: number) => act(() => jest.advanceTimersByTime(ms));
const flush = () => act(async () => {});
const byId = (id: string) => screen.getByTestId(id, { hidden: true });
const layoutOf = (id: string, w: number, h: number) =>
  fireEvent(byId(id), "layout", { nativeEvent: { layout: { x: 0, y: 0, width: w, height: h } } });

const input = (n = 6): SceneInput => villageInput(n, "day", null, "standard", 1);
const compose = (i: SceneInput): Scene =>
  composeScene(i, content, {
    shadows: content.shadowsOf,
    masks: content.maskOf,
    order: content.staticOrder(),
  });
const framed = (i: SceneInput): Camera => {
  const ground = content.groundAt(i.village.villageLevel).area;
  const z = content.mapMeta.zoom;
  const frame = frameScene(openingBox(compose(i)), portrait, z);
  const floor = fitZoom(ground, portrait);
  return clampCamera(frame, cameraLimits(ground, portrait, z.steps, z.steps[0] ?? 0, floor));
};

type MapProps = Partial<React.ComponentProps<typeof VillageMap>>;
const wrap = (i: SceneInput, extra: MapProps = {}) => (
  <GestureHandlerRootView>
    <VillageMap input={i} {...extra} />
  </GestureHandlerRootView>
);
const opened = async (i: SceneInput, extra: MapProps = {}) => {
  await render(wrap(i, extra));
  await act(() => layoutOf("village-map", portrait.w, portrait.h));
};
// every image host loads: the gate settles and the map marks "ready"
const settle = async () => {
  await flush();
  for (const h of screen.root?.queryAll((n) => n.type === IMAGE, { includeSelf: true }) ?? [])
    await fireEvent(h, "load", { nativeEvent: { source: {} } });
  await flush();
};
const touchDown = () => act(() => fireEvent(byId("village-map"), "touchStart"));
const tapEnds = (x: number, y: number) =>
  act(() =>
    fireGestureHandler(getByGestureTestId("village-tap"), [
      { state: State.BEGAN, x, y },
      { state: State.ACTIVE, x, y },
      { state: State.END, x, y },
    ]),
  );
// as the phone sends it: the map's own touch start, then the gesture's end
const tapAt = async (x: number, y: number) => {
  await touchDown();
  await tapEnds(x, y);
};
const doubleTap = () =>
  act(() =>
    fireGestureHandler(getByGestureTestId("village-double-tap"), [
      { state: State.BEGAN },
      { state: State.ACTIVE },
      { state: State.END },
    ]),
  );

/** Map points on the opaque cells of every building's mask, with the entity they belong to. */
function* opaqueCells(scene: Scene) {
  for (const e of scene.layers.objects) {
    const key = e.traits.tap ?? e.slot.find((s) => s.part === "body")?.visual;
    const m = e.kind === "building" && key ? realContent.maskOf(e.configId)[key] : undefined;
    if (!m) continue;
    const s = (m.w * m.pas) / e.pose.w;
    for (let i = 0; i < m.bits.length; i += 3) {
      if (m.bits[i] !== 1) continue;
      const [r, col] = [Math.floor(i / m.w), i % m.w];
      yield {
        e,
        p: [e.pose.x + ((col + 0.5) * m.pas) / s, e.pose.y + ((r + 0.5) * m.pas) / s] as const,
      };
    }
  }
}

/** A screen point on a building's opaque art that the real pick resolves to that building. */
const opaquePoint = (scene: Scene, c: Camera) => {
  for (const { e, p } of opaqueCells(scene)) {
    const view = { zoom: c.zoom, masks: realContent.maskOf };
    const want = pick([p[0], p[1]], scene, null, 0, scene.layers.overlay, view);
    if (want?.kind !== "building" || want.ownerId !== e.id) continue;
    const at = [portrait.w / 2 + (p[0] - c.x) * c.zoom, portrait.h / 2 + (p[1] - c.y) * c.zoom];
    return { want, screen: at as [number, number] };
  }
  throw new Error("no building with an opaque cell that picks to itself");
};

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask", "setImmediate"] });
  villageRuntime.t = 0;
  villageRuntime.camera = undefined;
  spy.mockClear();
});
afterEach(() => {
  jest.useRealTimers();
});

describe("the content door", () => {
  test("content.ts names maskOf, the very function index.dev exports", () => {
    expect(readFileSync("components/village/engine/content.ts", "utf8")).toMatch(/\bmaskOf\b/);
    expect(realContent.maskOf).toBe(dev.maskOf);
  });
});

describe("a tap on the map", () => {
  test("on a building's opaque art, onTap gets that building", async () => {
    const i = input();
    const onTap = jest.fn();
    const hit = opaquePoint(compose(i), framed(i));
    await opened(i, { onTap });
    await tapAt(hit.screen[0], hit.screen[1]);
    expect(onTap.mock.calls).toEqual([[hit.want]]);
  });

  test("in the padding beside a thin building, onTap gets the building as a tap on its art would", async () => {
    // G8L-13: the training dummy is under 48 dp wide; a tap 23 dp right of its centre lands
    // off its paint and goes to the same handler with the same target.
    // G8L-26: level 1 -> 2, the dummy is 49.0 dp wide at level 1's wider opening zoom now
    const i = input(2);
    const c = framed(i);
    const scene = compose(i);
    const e = scene.layers.objects.find((o) => o.id === "building:training_dummy");
    const m =
      e && realContent.maskOf(e.configId)[e.slot.find((s) => s.part === "body")?.visual ?? ""];
    assert(e && m);
    const on = [...m.bits.keys()].filter((k) => m.bits[k] === 1);
    const cols = on.map((k) => k % m.w);
    const rows = on.map((k) => Math.floor(k / m.w));
    const u = e.pose.w / m.w;
    const cx = e.pose.x + ((Math.min(...cols) + Math.max(...cols) + 1) / 2) * u;
    const cy = e.pose.y + ((Math.min(...rows) + Math.max(...rows) + 1) / 2) * u;
    const px = cx + 23 / c.zoom;
    expect((Math.max(...cols) + 1) * u + e.pose.x).toBeLessThan(px);
    const onTap = jest.fn();
    await opened(i, { onTap });
    await tapAt(portrait.w / 2 + (px - c.x) * c.zoom, portrait.h / 2 + (cy - c.y) * c.zoom);
    expect(onTap.mock.calls).toEqual([[{ kind: "building", ownerId: "building:training_dummy" }]]);
  });

  test("with a bubble up (tapsOff), the map ignores the tap that closes it", async () => {
    const i = input();
    const onTap = jest.fn();
    const hit = opaquePoint(compose(i), framed(i));
    await opened(i, { onTap, tapsOff: true });
    await tapAt(hit.screen[0], hit.screen[1]);
    expect(onTap).not.toHaveBeenCalled();
  });

  test("on bare ground far from everything, onTap gets null", async () => {
    const onTap = jest.fn();
    await opened(input(), { onTap });
    await tapAt(2, 2);
    expect(onTap.mock.calls).toEqual([[null]]);
  });
});

describe("masks load when the scene is composed (the inhabitants' cover rule reads them)", () => {
  const asked = () => [...new Set(spy.mock.calls.map((c) => c[0]))].sort();
  // Measured at level 6, day 1: the cover rule asks for a building's masks only when a figure box meets its pose box, once each; R-24 adds the buildings drawn behind a cell whose pose box holds its feet point, asked first.
  // R-28: the old man asleep moved to [7,9], so his box meets the tent and the well too.
  // G8-09: the cells whose feet lie under a painting drawn in front are asked too, so castle_wall is no longer asked at compose and the order moved.
  // G8L-14: the hall and the archery range moved out of the centre, so no figure box meets them at compose.
  // G8L-18b: the portrait layout seats a figure against the castle wall at compose too
  // G8L-26: the well and the campfire left the figure boxes' meeting, campfire asked after the watchtower (final layout)
  // G8L-93: the rank coins read every ranked building's mask while the overlay is composed (the coin's clear spot), and
  // thousands of times, so the composition is held to the ids it asks and the order each is first asked, not to a call count
  const COMPOSE_ASKS = [
    "well",
    "archery_range",
    "armory",
    "barn",
    "campfire",
    "castle_wall",
    "druid_grove",
    "farm",
    "forge",
    "fountain",
    "heroes_hall",
    "quarry",
    "tent",
    "training_dummy",
    "watchtower",
    "windmill",
    "wizard_tower",
  ];
  const distinct = (calls: readonly unknown[]) => [...new Set(calls)];
  const LOAD_ORDER = [
    "windmill",
    "druid_grove",
    "barn",
    "wizard_tower",
    "farm",
    "training_dummy",
    "quarry",
    "archery_range",
    "tent",
    "heroes_hall",
    "well",
    "forge",
    "campfire",
    "watchtower",
    "armory",
    "fountain",
    "castle_wall",
  ];
  const configIds = (i: SceneInput) =>
    [
      ...new Set(
        compose(i)
          .layers.objects.filter((e) => e.kind === "building")
          .map((e) => e.configId),
      ),
    ].sort();

  test("never ready and never tapped: maskOf is called by the composition alone, for the buildings a figure box meets, once each", async () => {
    await opened(input());
    await advance(5000);
    expect(distinct(spy.mock.calls.map((c) => c[0]))).toEqual(COMPOSE_ASKS);
  });

  test("once ready, the map loads every building's masks once, after the compose asks", async () => {
    await opened(input());
    await settle();
    const calls = spy.mock.calls.map((c) => c[0]);
    // the compose asks first, then the load runs once through every building in depth order: the objects layer's
    // (the Dec 1 moves reordered the literal list below, which stays as the level's shape)
    const order = [
      ...new Set(
        compose(input())
          .layers.objects.filter((e) => e.kind === "building")
          .map((e) => e.configId),
      ),
    ];
    expect(order.toSorted()).toEqual(LOAD_ORDER.toSorted());
    expect(calls.slice(-order.length)).toEqual(order);
    expect(distinct(calls.slice(0, -order.length))).toEqual(COMPOSE_ASKS);
  });

  test("not ready, one tap: maskOf was asked at open and the tap picks with every building's", async () => {
    const i = input();
    const onTap = jest.fn();
    await opened(i, { onTap });
    expect(distinct(spy.mock.calls.map((c) => c[0]))).toEqual(COMPOSE_ASKS);
    await tapAt(portrait.w / 2, portrait.h / 2);
    expect(asked()).toEqual(configIds(i));
    const c = framed(i);
    const scene = compose(i);
    const want = pick([c.x, c.y], scene, null, 0, scene.layers.overlay, {
      zoom: c.zoom,
      masks: realContent.maskOf,
    });
    expect(onTap.mock.calls).toEqual([[want]]);
  });
});

// PR1 item 5: the level ritual is skipped by a single tap only, and that tap opens nothing
describe("the level ritual on the real map", () => {
  const change = { from: 6, to: 7 };
  const lvl7 = villageInput(7, "day", null, "standard", 1);
  const focusedOn = { focused: true, reducedMotion: false, fige: false, e2e: false, paused: false };
  const pan = () =>
    act(() =>
      fireGestureHandler(getByGestureTestId("village-pan"), [
        { state: State.BEGAN },
        { state: State.ACTIVE },
        { state: State.ACTIVE, translationX: -100, translationY: 60 },
        { state: State.END },
      ]),
    );
  const pinch = () =>
    act(() =>
      fireGestureHandler(getByGestureTestId("village-pinch"), [
        { state: State.BEGAN, scale: 1 },
        { state: State.ACTIVE, scale: 1 },
        { state: State.ACTIVE, scale: 1.4, focalX: 200, focalY: 400 },
        { state: State.END },
      ]),
    );
  // Each simulated second of the ritual redraws the whole map, frame by frame (~0.75 s of real time locally, two to
  // three times that on a loaded CI runner), so these tests step to the ritual's own end (near 4.4 s for 6 to 7) and a
  // little past it instead of a fixed 12 s, and carry a longer limit than the suite's 30 s.
  const RITUAL_MS = 90_000;
  const untilSeen = async (seen: jest.Mock) => {
    for (let t = 0; t < 12000 && seen.mock.calls.length === 0; t += 250) await advance(250);
    await advance(500);
  };
  const playing = async (over: MapProps = {}) => {
    const onLevelSeen = jest.fn();
    const onTap = jest.fn();
    await opened(lvl7, { levelChange: change, onLevelSeen, onTap, life: focusedOn, ...over });
    await settle();
    await advance(1000);
    // under way: nothing has marked the change seen yet
    expect(onLevelSeen).not.toHaveBeenCalled();
    return { onLevelSeen, onTap };
  };

  test(
    "a touch start does not skip it",
    async () => {
      const { onLevelSeen } = await playing();
      await act(() => fireEvent(byId("village-map"), "touchStart"));
      await advance(100);
      expect(onLevelSeen).not.toHaveBeenCalled();
    },
    RITUAL_MS,
  );

  test(
    "a pan does not skip it (guard)",
    async () => {
      const { onLevelSeen } = await playing();
      await pan();
      await advance(100);
      expect(onLevelSeen).not.toHaveBeenCalled();
    },
    RITUAL_MS,
  );

  test(
    "a pinch does not skip it (guard)",
    async () => {
      const { onLevelSeen } = await playing();
      await pinch();
      await advance(100);
      expect(onLevelSeen).not.toHaveBeenCalled();
    },
    RITUAL_MS,
  );

  test(
    "a single tap skips it, marks the change seen once, and opens nothing",
    async () => {
      const { onLevelSeen, onTap } = await playing();
      await tapAt(portrait.w / 2, portrait.h / 2);
      await advance(100);
      expect(onLevelSeen.mock.calls).toEqual([[7]]);
      expect(onTap).not.toHaveBeenCalled();
      // the ritual is over: the next tap is an ordinary one
      await tapAt(portrait.w / 2, portrait.h / 2);
      expect(onTap).toHaveBeenCalledTimes(1);
      expect(onLevelSeen).toHaveBeenCalledTimes(1);
    },
    RITUAL_MS,
  );

  test(
    "it does not start on a map the tab has not focused",
    async () => {
      const onLevelSeen = jest.fn();
      await opened(lvl7, {
        levelChange: change,
        onLevelSeen,
        life: { ...focusedOn, focused: false },
      });
      await settle();
      await advance(30000);
      expect(onLevelSeen).not.toHaveBeenCalled();
    },
    RITUAL_MS,
  );

  test(
    "a double tap neither skips it nor reframes the camera under it",
    async () => {
      const { onLevelSeen } = await playing();
      await pan();
      await advance(400);
      const before = villageRuntime.camera;
      assert(before);
      await doubleTap();
      await advance(400);
      expect(onLevelSeen).not.toHaveBeenCalled();
      expect(villageRuntime.camera).toEqual(before);
    },
    RITUAL_MS,
  );

  // PR1 R5: a single tap ends up to a double tap's wait after its touch, so the ritual can end in between
  test(
    "a tap whose touch came while it played opens nothing, even if it ended meanwhile",
    async () => {
      const { onLevelSeen, onTap } = await playing();
      await touchDown();
      await untilSeen(onLevelSeen);
      expect(onLevelSeen.mock.calls).toEqual([[7]]);
      await tapEnds(portrait.w / 2, portrait.h / 2);
      expect(onTap).not.toHaveBeenCalled();
      await tapAt(portrait.w / 2, portrait.h / 2);
      expect(onTap).toHaveBeenCalledTimes(1);
      expect(onLevelSeen).toHaveBeenCalledTimes(1);
    },
    RITUAL_MS,
  );

  // PR1 R3
  test.each([
    ["pan", pan],
    ["pinch", pinch],
  ])(
    "a %s keeps the camera: the later shots are ignored, the pieces still play to the end",
    async (_name, gesture) => {
      const { onLevelSeen } = await playing();
      await gesture();
      await advance(400);
      const mine = villageRuntime.camera;
      assert(mine);
      await untilSeen(onLevelSeen);
      expect(villageRuntime.camera).toEqual(mine);
      expect(onLevelSeen.mock.calls).toEqual([[7]]);
    },
    RITUAL_MS,
  );

  test(
    "with no gesture, its last shot moves the camera (guard)",
    async () => {
      const { onLevelSeen } = await playing();
      const led = villageRuntime.camera;
      await untilSeen(onLevelSeen);
      expect(villageRuntime.camera).not.toEqual(led);
    },
    RITUAL_MS,
  );

  test(
    "left to itself, it plays to its end and is marked seen once (guard)",
    async () => {
      const { onLevelSeen } = await playing();
      await untilSeen(onLevelSeen);
      expect(onLevelSeen.mock.calls).toEqual([[7]]);
    },
    RITUAL_MS,
  );
});

describe("a double tap on the real map", () => {
  const A = Object.keys(villageInput(12, "day", null, "standard", 1).drawn)[0] as BuildingId;
  const base = villageInput(12, "day", null, "standard", 1);
  const rank0 = { ...base, drawn: { ...base.drawn, [A]: 0 } } as SceneInput;
  const request = { type: "claimRequested", ids: [A], via: "map", stages: [A] } as const;
  const pan = () =>
    act(() =>
      fireGestureHandler(getByGestureTestId("village-pan"), [
        { state: State.BEGAN },
        { state: State.ACTIVE },
        { state: State.ACTIVE, translationX: -100, translationY: 60 },
        { state: State.END },
      ]),
    );

  test("while a growth plays, leaves the camera where it was", async () => {
    const onClaim = jest.fn();
    await opened(rank0, { claimable: [A], growth: { request, onClaim }, moment: true });
    await advance(900);
    // 900 ms in: the moment (700 to 1700) is under way and has not swapped yet (700 + 270)
    expect(screen.queryByTestId(`building:${A}/site`, { hidden: true })).not.toBeNull();
    await pan();
    await advance(400); // 1300 ms in: swapped, the scaffold is gone
    const before = villageRuntime.camera;
    assert(before);
    expect(before).not.toEqual(framed(rank0));
    expect(onClaim).not.toHaveBeenCalled();
    expect(screen.queryByTestId(`building:${A}/site`, { hidden: true })).toBeNull();
    await doubleTap();
    await advance(400);
    expect(villageRuntime.camera).toEqual(before);
  });

  test("with a claimable building and no growth, reframes", async () => {
    await opened(rank0, { claimable: [A] });
    await pan();
    await advance(400);
    expect(villageRuntime.camera).not.toEqual(framed(rank0));
    await doubleTap();
    await advance(400);
    expect(villageRuntime.camera).toEqual(framed(rank0));
  });
});
