import "./helpers/gestureRuntime";
import assert from "node:assert/strict";
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react-native";
import { Dimensions, PixelRatio } from "react-native";
import { GestureHandlerRootView, State } from "react-native-gesture-handler";
import { fireGestureHandler, getByGestureTestId } from "react-native-gesture-handler/jest-utils";
import * as Reanimated from "react-native-reanimated";
import * as content from "@/components/village/engine/content";
import * as perfMarks from "@/components/village/engine/dev/perfMarks";
import { useCamera } from "@/components/village/engine/runtime/useCamera";
import { villageRuntime } from "@/components/village/engine/runtime/villageRuntime";
import { VillageMap } from "@/components/village/engine/VillageMap";
import {
  type Area,
  type Camera,
  cameraLimits,
  clampCamera,
  decayOffset,
  fitZoom,
  focusOn,
  frameScene,
  openingBox,
  townBox,
  zoomBy,
  zoomLevelOf,
} from "@/src/engine/core/camera";
import type { Rect } from "@/src/engine/core/projection";
import { visibleSet } from "@/src/engine/core/reach";
import { artOf } from "@/src/engine/scene/art";
import { composeScene } from "@/src/engine/scene/compose";
import { decodeSize } from "@/src/engine/scene/decode";
import type { SceneInput } from "@/src/engine/scene/types";
import { villageInput } from "@/tools/engine/scene-cmd";

const IMAGE = "ViewManagerAdapter_ExpoImage";
const FADE_MS = 450;
const WAIT_MS = 1500;
const zoom = content.mapMeta.zoom;
const steps = zoom.steps;
const advance = (ms: number) => act(() => jest.advanceTimersByTime(ms));
const flush = () => act(async () => {});
const getAnimatedStyle = Reanimated.getAnimatedStyle as unknown as (component: {
  props: Record<string, unknown>;
}) => { opacity?: number };

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask", "setImmediate"] });
  villageRuntime.t = 0;
  villageRuntime.camera = undefined;
});
afterEach(() => {
  jest.useRealTimers();
});

// ---- the hook, on a fixed island: nothing clamps unless a test pushes it there

const island: Rect = { x: 0, y: 0, w: 2000, h: 1000 };
const portrait: Area = { w: 400, h: 800 };
const landscape: Area = { w: 800, h: 400 };
const bounds: Rect = { x: 700, y: 300, w: 600, h: 400 };
const frameFor = (area: Area) => frameScene(bounds, area, zoom);
// the zoom floor fits the whole island, whatever the opening frame (useCamera)
const islandFit = fitZoom;
// the floor is the opening frame's zoom or the first step, whichever is further out (useCamera floorOf)
const limitsFor = (area: Area) =>
  cameraLimits(island, area, steps, steps[0] ?? 0, frameFor(area).zoom);
type Props = { area: Area; growing: boolean; reducedMotion: boolean };
const hook = (area: Area = portrait, growing = false, reducedMotion = false) =>
  renderHook(
    (p: Props) =>
      useCamera({
        area: p.area,
        island,
        frame: frameFor(p.area),
        growing: p.growing,
        reducedMotion: p.reducedMotion,
      }),
    { initialProps: { area, growing, reducedMotion } },
  );

describe("useCamera gestures", () => {
  test("it starts framed on the built bounds, clamped by the limits", async () => {
    const { result } = await hook();
    expect(result.current.camera.get()).toEqual(
      clampCamera(frameFor(portrait), limitsFor(portrait)),
    );
    expect(result.current.level).toBe(zoomLevelOf(frameFor(portrait).zoom, -1, zoom));
  });

  test("a pan moves the centre against the finger by delta over zoom", async () => {
    const { result } = await hook();
    const c0 = result.current.camera.get();
    await act(() => result.current.panBy(-100, 60));
    expect(result.current.camera.get()).toEqual({
      zoom: c0.zoom,
      x: c0.x + 100 / c0.zoom,
      y: c0.y - 60 / c0.zoom,
    });
  });

  test("a pan far past the island stops at the limits", async () => {
    const { result } = await hook();
    await act(() => result.current.panBy(-1e6, 1e6));
    const c0 = frameFor(portrait);
    expect(result.current.camera.get()).toEqual(
      clampCamera({ ...c0, x: c0.x + 1e6, y: c0.y - 1e6 }, limitsFor(portrait)),
    );
  });

  test("a pinch is zoomBy around the focal point, clamped to the zoom bounds", async () => {
    const { result } = await hook();
    const c0 = result.current.camera.get();
    await act(() => result.current.pinchBy(2, [50, -30]));
    const c1 = result.current.camera.get();
    expect(c1).toEqual(zoomBy(c0, [50, -30], 2, limitsFor(portrait)));
    await act(() => result.current.pinchBy(100, [0, 0]));
    expect(result.current.camera.get().zoom).toBe(steps[steps.length - 1]);
    await act(() => result.current.pinchBy(1e-6, [0, 0]));
    expect(result.current.camera.get().zoom).toBe(limitsFor(portrait).zmin);
  });

  test("the zoom level holds during a gesture and settles when it ends, writing the memory", async () => {
    const { result } = await hook();
    const before = result.current.level;
    await act(() => result.current.pinchBy(2, [0, 0]));
    const zoomed = result.current.camera.get();
    expect(result.current.level).toBe(before);
    expect(villageRuntime.camera).toBeUndefined();
    await act(() => result.current.release());
    expect(result.current.level).toBe(zoomLevelOf(zoomed.zoom, before, zoom));
    expect(result.current.level).not.toBe(before);
    expect(villageRuntime.camera).toEqual(zoomed);
  });

  test("a double tap reframes to the built bounds", async () => {
    const { result } = await hook();
    await act(() => result.current.panBy(-100, 60));
    await act(() => result.current.pinchBy(2, [0, 0]));
    await act(() => result.current.doubleTap());
    await advance(2000);
    expect(result.current.camera.get()).toEqual(
      clampCamera(frameFor(portrait), limitsFor(portrait)),
    );
  });

  test("a double tap while the village is growing leaves the camera where it is", async () => {
    const { result } = await hook(portrait, true);
    await act(() => result.current.panBy(-100, 60));
    const moved = result.current.camera.get();
    await act(() => result.current.doubleTap());
    await advance(2000);
    expect(result.current.camera.get()).toEqual(moved);
  });

  test("focus on a pose is focusOn, with or without a zoom", async () => {
    const { result } = await hook();
    const pose: Rect = { x: 900, y: 400, w: 80, h: 60 };
    const c0 = result.current.camera.get();
    await act(() => result.current.focus(pose));
    await advance(2000);
    expect(result.current.camera.get()).toEqual(focusOn(c0, pose, limitsFor(portrait)));
    const c1 = result.current.camera.get();
    await act(() => result.current.focus(pose, 2));
    await advance(2000);
    expect(result.current.camera.get()).toEqual(focusOn(c1, pose, limitsFor(portrait), 2));
  });
  test("a growth remembered mid-fling gives back the fling's rest point", async () => {
    const { result } = await hook();
    await act(() => result.current.pinchBy(2, [0, 0]));
    await act(() => result.current.fling(800, -300));
    await advance(100);
    const mid = { ...result.current.camera.get() };
    await act(() => result.current.remember());
    await advance(1000);
    const rest = { ...result.current.camera.get() };
    expect(rest).not.toEqual(mid);
    await act(() => result.current.panBy(-100, 60));
    await act(() => result.current.giveBack());
    await advance(1000);
    expect(result.current.camera.get()).toEqual(rest);
  });
});

describe("useCamera with reduced motion", () => {
  test("focus on a pose lands at once and settles the memory", async () => {
    const { result } = await hook(portrait, false, true);
    const pose: Rect = { x: 900, y: 400, w: 80, h: 60 };
    const c0 = result.current.camera.get();
    const want = focusOn(c0, pose, limitsFor(portrait));
    await act(() => result.current.focus(pose));
    expect(result.current.camera.get()).toEqual(want);
    expect(villageRuntime.camera).toEqual(want);
  });

  test("a double tap reframes at once", async () => {
    const { result } = await hook(portrait, false, true);
    await act(() => result.current.panBy(-100, 60));
    await act(() => result.current.doubleTap());
    expect(result.current.camera.get()).toEqual(
      clampCamera(frameFor(portrait), limitsFor(portrait)),
    );
  });
  test("a fling stops where the finger left it, with no inertia", async () => {
    const { result } = await hook(portrait, false, true);
    await act(() => result.current.panBy(-100, 60));
    const c = result.current.camera.get();
    await act(() => result.current.fling(3000, -2000));
    expect(result.current.camera.get()).toEqual(c);
    expect(villageRuntime.camera).toEqual(c);
    await advance(2000);
    expect(result.current.camera.get()).toEqual(c);
  });
});

describe("useCamera memory", () => {
  test("a rotation keeps the centre and zoom, clamped to the new limits", async () => {
    const { result, rerender } = await hook(portrait);
    await act(() => result.current.pinchBy(1.5, [0, 0]));
    await act(() => result.current.release());
    const before = result.current.camera.get();
    await rerender({ area: landscape, growing: false, reducedMotion: false });
    expect(result.current.camera.get()).toEqual(clampCamera(before, limitsFor(landscape)));
    expect(result.current.camera.get().zoom).toBe(before.zoom);
  });

  test("a remount resumes the pose the previous hook rested on", async () => {
    const first = await hook();
    await act(() => first.result.current.panBy(-100, 60));
    await act(() => first.result.current.release());
    const rested = first.result.current.camera.get();
    await first.unmount();
    const second = await hook();
    expect(second.result.current.camera.get()).toEqual(rested);
  });
});

// ---- the map

const input = (n = 6): SceneInput => villageInput(n, "day", null, "standard", 1);
const compose = (i: SceneInput) =>
  composeScene(i, content, { shadows: content.shadowsOf, order: content.staticOrder() });
const byId = (id: string) => screen.getByTestId(id, { hidden: true });
const allById = (id: string) => screen.getAllByTestId(id, { hidden: true });
const anyById = (id: string) => screen.queryAllByTestId(id, { hidden: true });
// every expo-image host in tree order: a later one draws above an earlier one
const imageHosts = () => {
  assert(screen.root);
  return screen.root.queryAll((n) => n.type === IMAGE, { includeSelf: true });
};
type Src = { uri: string; width: number; height: number };
const sourceOf = (n: { props: Record<string, unknown> }): Src => {
  const s = (n.props.source as Src[] | undefined)?.[0];
  assert(s);
  return s;
};
const layoutOf = (id: string, w: number, h: number) =>
  fireEvent(byId(id), "layout", { nativeEvent: { layout: { x: 0, y: 0, width: w, height: h } } });
const mount = (n = 6, life?: { reducedMotion: boolean }) =>
  render(
    <GestureHandlerRootView>
      <VillageMap
        input={input(n)}
        life={life && { focused: false, fige: false, e2e: false, ...life }}
      />
    </GestureHandlerRootView>,
  );
// the baked ground tile images, by the scene's ground entity ids
const tiles = (n = 6) =>
  content.groundRasterAt(n, "day").tiles.map((_t, k) => ({ id: `ground:ground.raster@${k},0` }));
const loaded = () => ({ nativeEvent: { source: {} } }); // fresh: expo-image redefines nativeEvent on it
const opacity = () => getAnimatedStyle(byId("village-camera") as never).opacity;
const layAllTiles = async () => {
  for (const t of tiles()) await fireEvent(byId(t.id), "load", loaded());
};

describe("VillageMap opening fade", () => {
  test("the map is clear until the ground tiles lay out, then fades in over 450 ms", async () => {
    await mount();
    expect(tiles().length).toBeGreaterThan(1);
    await advance(100);
    expect(opacity()).toBe(0);
    await act(() => layAllTiles());
    await advance(FADE_MS / 2);
    const mid = opacity();
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    await advance(FADE_MS / 2);
    expect(opacity()).toBe(1);
  });

  test("one ground tile still missing keeps the map clear until 1.5 s", async () => {
    await mount();
    const [missing, ...rest] = tiles();
    assert(missing);
    await act(async () => {
      for (const t of rest) await fireEvent(byId(t.id), "load", loaded());
    });
    await advance(WAIT_MS - 1);
    expect(opacity()).toBe(0);
    await advance(1 + FADE_MS);
    expect(opacity()).toBe(1);
  });

  test("no tile ever loading, the fade starts at 1.5 s and ends at 1950 ms", async () => {
    await mount();
    await advance(WAIT_MS - 1);
    expect(opacity()).toBe(0);
    await advance(1 + FADE_MS);
    expect(opacity()).toBe(1);
  });

  test("with reduced motion the map shows whole the moment the ground is ready", async () => {
    await mount(6, { reducedMotion: true });
    await advance(100);
    expect(opacity()).toBe(0);
    await act(() => layAllTiles());
    expect(opacity()).toBe(1);
  });

  test("with reduced motion and no tile, the map shows whole at 1.5 s", async () => {
    await mount(6, { reducedMotion: true });
    await advance(WAIT_MS - 1);
    expect(opacity()).toBe(0);
    await advance(1);
    expect(opacity()).toBe(1);
  });
});

describe("VillageMap rotation and memory", () => {
  const centre = (n = 6): Camera => {
    const a = content.groundAt(n).area;
    return { zoom: 1, x: a.x + a.w / 2, y: a.y + a.h / 2 };
  };

  test("a rotation keeps the camera centre and zoom in the runtime store", async () => {
    await mount();
    const a = content.groundAt(6).area;
    const bounds = openingBox(compose(input()));
    const at = (area: Area) => cameraLimits(a, area, steps, steps[0] ?? 0, islandFit(a, area));
    await act(() => layoutOf("village-map", 400, 800));
    const framed = clampCamera(frameScene(bounds, portrait, zoom), at(portrait));
    expect(villageRuntime.camera).toEqual(framed);
    await act(() => layoutOf("village-map", 800, 400));
    expect(villageRuntime.camera).toEqual(clampCamera(framed, at(landscape)));
  });

  test("a rotation clamps a pose the new area cannot hold", async () => {
    const a = content.groundAt(6).area;
    const edge: Camera = { zoom: 1, x: a.x + a.w * 10, y: a.y + a.h * 10 };
    villageRuntime.camera = edge;
    await mount();
    await act(() => layoutOf("village-map", 800, 400));
    // G8L-87: pinched in past the opening, the map clamps to the town as well as to the island (VillageMap's townOf)
    const opened = openingBox(compose(input()));
    const town = {
      box: townBox(opened),
      opening: frameScene(opened, landscape, zoom).zoom,
      bottom: 0,
    };
    const limits = cameraLimits(a, landscape, steps, steps[0] ?? 0, 0, town);
    const got = villageRuntime.camera;
    assert(got);
    expect(got.zoom).toBe(1);
    expect(got.x).toBe(clampCamera(edge, { ...limits, zmin: 0 }).x);
    expect(got.y).toBe(clampCamera(edge, { ...limits, zmin: 0 }).y);
  });
});

describe("VillageMap decode at rest", () => {
  const bodyOf = (n: number) => {
    const e = compose(input(n)).layers.objects.find(
      (x) => x.kind === "building" && x.slot.some((s) => s.part === "body"),
    );
    assert(e);
    return e;
  };
  const tileProps = () =>
    tiles().map((t) => {
      const p = byId(t.id).props as Record<string, unknown>;
      const uri = (p.source as Src[] | undefined)?.[0]?.uri; // decode size follows the level, the tile does not
      return { id: t.id, uri, style: p.style, contentFit: p.contentFit };
    });

  test.each([0, 1, 2, 3])(
    "resting on level %i, image hosts decode at its factor with --detail",
    async (level) => {
      const a = content.groundAt(6).area;
      const rested = { zoom: steps[level] ?? 1, x: a.x + a.w / 2, y: a.y + a.h / 2 };
      villageRuntime.camera = rested;
      await mount();
      await act(() => layoutOf("village-map", 400, 800));
      const e = bodyOf(6);
      const body = byId(`${e.id}/body`);
      const { uri, ...decoded } = sourceOf(body);
      expect(typeof uri).toBe("string");
      const visual = e.slot.find((x) => x.part === "body")?.visual;
      assert(visual);
      const art = artOf(e, visual, content, "day");
      assert(art);
      const size = decodeSize(
        { w: e.pose.w, h: e.pose.h },
        { w: art.w, h: art.h },
        PixelRatio.get(),
        null,
        // a level 2+ rest holds the hosts off the rest view at the level 1 decode (village-engine-visible-decode)
        zoom.decode[
          level >= 2 && !visibleSet(compose(input()), { ...rested }, portrait, 0.125).has(e.id)
            ? 1
            : level
        ] ?? 1,
      );
      expect(decoded).toEqual({ width: size.w, height: size.h });
      // expo-image hands native the variables as strings (resolveSvgVariables)
      expect(body.props.svgVariables).toEqual({ "--detail": String(level) });
    },
  );

  test("a deeper level changes only image hosts, never the uri or the ground tiles", async () => {
    const a = content.groundAt(6).area;
    const at = (z: number): Camera => ({ zoom: z, x: a.x + a.w / 2, y: a.y + a.h / 2 });
    villageRuntime.camera = at(steps[0] ?? 1);
    const first = await mount();
    await act(() => layoutOf("village-map", 400, 800));
    const e = bodyOf(6);
    const lo = sourceOf(byId(`${e.id}/body`));
    const loTiles = tileProps();
    await first.unmount();
    villageRuntime.camera = at(steps[3] ?? 1);
    await mount();
    await act(() => layoutOf("village-map", 400, 800));
    const hi = sourceOf(byId(`${e.id}/body`));
    expect(hi.uri).toBe(lo.uri);
    expect(hi.width).toBeGreaterThan(lo.width);
    expect(tileProps()).toEqual(loTiles);
  });
});

describe("VillageMap stage swap", () => {
  const swap = () => {
    const base = input(6);
    const bodyOf = (i: SceneInput, id: string) =>
      compose(i)
        .layers.objects.find((e) => e.kind === "building" && e.configId === id)
        ?.slot.find((s) => s.part === "body")?.visual;
    for (const id of Object.keys(base.drawn)) {
      for (let r = 1; r <= 12; r++) {
        const next = { ...base, drawn: { ...base.drawn, [id]: r } } as SceneInput;
        const was = bodyOf(base, id);
        const now = bodyOf(next, id);
        if (was && now && was !== now) {
          const e = compose(base).layers.objects.find(
            (x) => x.kind === "building" && x.configId === id,
          );
          if (e) return { base, next, entity: e };
        }
      }
    }
    throw new Error("no building changes its body between ranks");
  };
  const wrap = (i: SceneInput) => (
    <GestureHandlerRootView>
      <VillageMap input={i} />
    </GestureHandlerRootView>
  );

  test("the old source stays drawn on top until the new one fires onLoad", async () => {
    const { base, next, entity } = swap();
    const { rerender } = await render(wrap(base));
    const id = `${entity.id}/body`;
    const host = byId(id);
    const oldUri = sourceOf(host).uri;
    await rerender(wrap(next));
    // the part's own host takes the new source; the outgoing one stays above it, still the old uri
    expect(byId(id)).toBe(host);
    const newUri = sourceOf(host).uri;
    expect(newUri).not.toBe(oldUri);
    const outgoing = allById(`${id}:old`);
    expect(outgoing.map((h) => sourceOf(h).uri)).toEqual([oldUri]);
    const drawn = imageHosts();
    const old = outgoing[0];
    assert(old);
    expect(old.type).toBe(IMAGE);
    expect(drawn.indexOf(old)).toBeGreaterThan(drawn.indexOf(host));
    await act(() =>
      fireEvent(host, "load", { nativeEvent: { source: { width: 1, height: 1, url: newUri } } }),
    );
    expect(anyById(`${id}:old`)).toHaveLength(0);
    expect(byId(id)).toBe(host);
    expect(sourceOf(host).uri).toBe(newUri);
  });
});

// ---- audit round 1

describe("VillageMap stage swap, several swaps", () => {
  // three ranks of one building whose body paintings all differ
  const three = () => {
    const base = input(6);
    const bodyOf = (i: SceneInput, id: string) =>
      compose(i)
        .layers.objects.find((e) => e.kind === "building" && e.configId === id)
        ?.slot.find((s) => s.part === "body")?.visual;
    for (const id of Object.keys(base.drawn)) {
      const seen = new Map<string, SceneInput>();
      for (let r = 1; r <= 12; r++) {
        const next = { ...base, drawn: { ...base.drawn, [id]: r } } as SceneInput;
        const v = bodyOf(next, id);
        if (v && !seen.has(v)) seen.set(v, next);
      }
      const [a, b, c] = [...seen.values()];
      const e = compose(base).layers.objects.find(
        (x) => x.kind === "building" && x.configId === id,
      );
      if (a && b && c && e) return { a, b, c, entity: e };
    }
    throw new Error("no building has three different bodies");
  };
  const wrap = (i: SceneInput) => (
    <GestureHandlerRootView>
      <VillageMap input={i} />
    </GestureHandlerRootView>
  );
  const loaded = (host: Parameters<typeof fireEvent>[0], url: string) =>
    act(() => fireEvent(host, "load", { nativeEvent: { source: { width: 1, height: 1, url } } }));

  test("A to B to C before B loads keeps A drawn, the part shows C, C's load clears it", async () => {
    const { a, b, c, entity } = three();
    const id = `${entity.id}/body`;
    const { rerender } = await render(wrap(a));
    const host = byId(id);
    const uriA = sourceOf(host).uri;
    await rerender(wrap(b));
    const uriB = sourceOf(byId(id)).uri;
    await rerender(wrap(c));
    const uriC = sourceOf(byId(id)).uri;
    expect(new Set([uriA, uriB, uriC]).size).toBe(3);
    expect(allById(`${id}:old`).map((h) => sourceOf(h).uri)).toEqual([uriA]);
    await loaded(host, uriC);
    expect(anyById(`${id}:old`)).toHaveLength(0);
    expect(sourceOf(byId(id)).uri).toBe(uriC);
  });

  test("a load whose url is the native model, not the JS uri, still clears the outgoing source", async () => {
    const { a, b, entity } = three();
    const id = `${entity.id}/body`;
    const { rerender } = await render(wrap(a));
    const host = byId(id);
    await rerender(wrap(b));
    expect(allById(`${id}:old`)).toHaveLength(1);
    // a release build reports Glide's model (android.resource://<pkg>/<id>), never the JS asset name
    await loaded(host, "android.resource://app.bati/2131230800");
    expect(anyById(`${id}:old`)).toHaveLength(0);
  });
});

describe("VillageMap real gestures", () => {
  // ponytail: these tests need `.withTestId("village-pan" | "village-pinch" | "village-double-tap")` on the three gestures.
  const ground = content.groundAt(6).area;
  const boundsOf = (n = 6) => openingBox(compose(input(n)));
  const limitsAt = (area: Area) =>
    cameraLimits(ground, area, steps, steps[0] ?? 0, islandFit(ground, area));
  const framed = () => clampCamera(frameScene(boundsOf(), portrait, zoom), limitsAt(portrait));
  const opened = async () => {
    await mount();
    await act(() => layoutOf("village-map", 400, 800));
    return framed();
  };
  const pan = (dx: number, dy: number, vx = 0, vy = 0) =>
    act(() =>
      fireGestureHandler(getByGestureTestId("village-pan"), [
        { state: State.BEGAN },
        // explicit 0: the jest utils fill a missing translation with 100, which doubled dx and hid behind the clamp
        { state: State.ACTIVE, translationX: 0, translationY: 0 },
        { state: State.ACTIVE, translationX: dx, translationY: dy },
        { state: State.END, velocityX: vx, velocityY: vy },
      ]),
    );
  const pinch = (k: number) =>
    act(() =>
      fireGestureHandler(getByGestureTestId("village-pinch"), [
        { state: State.BEGAN, scale: 1 },
        { state: State.ACTIVE, scale: 1 },
        { state: State.ACTIVE, scale: k, focalX: 200, focalY: 400 },
        { state: State.END },
      ]),
    );
  const scalars = (p: Record<string, unknown>) =>
    Object.fromEntries(
      Object.entries(p).filter(([, v]) => ["string", "number", "boolean"].includes(typeof v)),
    );
  const svgHosts = () => {
    assert(screen.root);
    return screen.root
      .queryAll((n) => typeof n.type === "string" && /svg/i.test(n.type), { includeSelf: true })
      .map((n) => ({ type: n.type, props: scalars(n.props) }));
  };

  test("a pan gesture moves the camera against the finger and rests there", async () => {
    const c0 = await opened();
    await pan(-100, 60);
    await advance(400);
    expect(villageRuntime.camera).toEqual(
      clampCamera(
        { zoom: c0.zoom, x: c0.x + 100 / c0.zoom, y: c0.y - 60 / c0.zoom },
        limitsAt(portrait),
      ),
    );
  });

  test("a pinch gesture zooms around its focal point, relative to the area centre", async () => {
    const c0 = await opened();
    await pinch(1.5);
    await advance(50);
    expect(villageRuntime.camera).toEqual(zoomBy(c0, [0, 0], 1.5, limitsAt(portrait)));
  });

  test("a double tap gesture reframes the scene after a pan", async () => {
    const c0 = await opened();
    await pan(-100, 60);
    await advance(400);
    await act(() =>
      fireGestureHandler(getByGestureTestId("village-double-tap"), [
        { state: State.BEGAN },
        { state: State.ACTIVE },
        { state: State.END },
      ]),
    );
    await advance(400);
    expect(villageRuntime.camera).toEqual(c0);
  });

  test("a pan released with a velocity glides to the decay rest and settles in 350 ms", async () => {
    const c0 = await opened();
    const [vx, vy] = [800, -300];
    await pan(0, 0, vx, vy);
    await advance(350);
    const rest = clampCamera(
      {
        zoom: c0.zoom,
        x: c0.x - decayOffset(vx, Number.POSITIVE_INFINITY, 0.985) / c0.zoom,
        y: c0.y - decayOffset(vy, Number.POSITIVE_INFINITY, 0.985) / c0.zoom,
      },
      limitsAt(portrait),
    );
    expect(rest).not.toEqual(c0);
    expect(villageRuntime.camera).toEqual(rest);
  });

  test("a pinch across a step on one mounted map re-decodes its image hosts and nothing else", async () => {
    const c0 = await opened();
    // the building nearest the pinch focal (the area centre): it stays on screen, so it is never held at the level 1 decode
    const e = compose(input())
      .layers.objects.filter((x) => x.kind === "building" && x.slot.some((p) => p.part === "body"))
      .sort(
        (p, q) =>
          Math.hypot(p.pose.x + p.pose.w / 2 - c0.x, p.pose.y + p.pose.h / 2 - c0.y) -
          Math.hypot(q.pose.x + q.pose.w / 2 - c0.x, q.pose.y + q.pose.h / 2 - c0.y),
      )[0];
    assert(e);
    const host = byId(`${e.id}/body`);
    const before = sourceOf(host);
    const level0 = zoomLevelOf(c0.zoom, -1, zoom);
    const svgBefore = svgHosts();
    expect(host.props.svgVariables).toEqual({ "--detail": String(level0) });
    await pinch(100);
    const settled = villageRuntime.camera;
    assert(settled);
    const level1 = zoomLevelOf(settled.zoom, level0, zoom);
    expect(level1).not.toBe(level0);
    expect(byId(`${e.id}/body`)).toBe(host);
    const after = sourceOf(host);
    expect(after.uri).toBe(before.uri);
    expect(after.width).toBeGreaterThan(before.width);
    expect(host.props.svgVariables).toEqual({ "--detail": String(level1) });
    expect(svgHosts()).toEqual(svgBefore);
  });
});

describe("VillageMap opens on the shown buildings", () => {
  const limitsOf = (n: number, area: Area) =>
    cameraLimits(
      content.groundAt(n).area,
      area,
      steps,
      steps[0] ?? 0,
      islandFit(content.groundAt(n).area, area),
    );

  test("at level 1 the opening camera and the double tap target are the frame of the building box, not of the island", async () => {
    const scene = compose(input(1));
    const frame = frameScene(openingBox(scene), portrait, zoom);
    const island = frameScene(scene.bounds, portrait, zoom);
    expect(frame.zoom).toBeGreaterThan(island.zoom);
    await mount(1);
    await act(() => layoutOf("village-map", 400, 800));
    const opening = clampCamera(frame, limitsOf(1, portrait));
    expect(villageRuntime.camera).toEqual(opening);
    await act(() =>
      fireGestureHandler(getByGestureTestId("village-pan"), [
        { state: State.BEGAN },
        { state: State.ACTIVE },
        { state: State.ACTIVE, translationX: -100, translationY: 60 },
        { state: State.END, velocityX: 0, velocityY: 0 },
      ]),
    );
    await advance(400);
    expect(villageRuntime.camera).not.toEqual(opening);
    await act(() =>
      fireGestureHandler(getByGestureTestId("village-double-tap"), [
        { state: State.BEGAN },
        { state: State.ACTIVE },
        { state: State.END },
      ]),
    );
    await advance(400);
    expect(villageRuntime.camera).toEqual(opening);
  });

  // owner's phone audit 2026-11-30: pinching out to the whole island (0.346) went too far
  test("at level 1 a pinch out stops at the first zoom step, short of the whole island", async () => {
    const ground = content.groundAt(1).area;
    const whole = Math.min(portrait.w / ground.w, portrait.h / ground.h);
    expect(whole).toBeCloseTo(0.346, 3);
    const floor = steps[0] ?? 0;
    expect(floor).toBeGreaterThan(whole);
    await mount(1);
    await act(() => layoutOf("village-map", 400, 800));
    await act(() =>
      fireGestureHandler(getByGestureTestId("village-pinch"), [
        { state: State.BEGAN, scale: 1 },
        { state: State.ACTIVE, scale: 1 },
        { state: State.ACTIVE, scale: 0.01, focalX: 200, focalY: 400 },
        { state: State.END },
      ]),
    );
    await advance(400);
    expect(villageRuntime.camera?.zoom).toBe(floor);
  });
});

describe("VillageMap opening with reduced motion toggled", () => {
  test("flipping reduced motion at 1 s does not push the opening past 1.5 s from mount", async () => {
    const life = (reducedMotion: boolean) => ({
      focused: false,
      fige: false,
      e2e: false,
      reducedMotion,
    });
    const el = (reduced: boolean) => (
      <GestureHandlerRootView>
        <VillageMap input={input()} life={life(reduced)} />
      </GestureHandlerRootView>
    );
    const { rerender } = await render(el(false));
    await advance(1000);
    expect(opacity()).toBe(0);
    await rerender(el(true));
    await advance(500);
    expect(opacity()).toBe(1);
  });
});

describe("VillageMap opens at its final decode", () => {
  test("the first render decodes at the level the layout picks: no host changes, one level mark", async () => {
    const marks = jest.spyOn(perfMarks, "markLevel");
    const { width, height } = Dimensions.get("window");
    await mount();
    const before = imageHosts().map((n) => sourceOf(n));
    expect(before.length).toBeGreaterThan(0);
    await act(() => layoutOf("village-map", width, height));
    expect(imageHosts().map((n) => sourceOf(n))).toEqual(before);
    expect(marks).toHaveBeenCalledTimes(1);
    marks.mockRestore();
  });
});
