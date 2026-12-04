// Perf rule (PLAN 3.1, DECISIONS 13): at a level 2+ rest, hosts off the rest view decode at level 1; the set moves at rest only.
import "./helpers/gestureRuntime";
import assert from "node:assert/strict";
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react-native";
import { PixelRatio } from "react-native";
import { GestureHandlerRootView, State } from "react-native-gesture-handler";
import { fireGestureHandler, getByGestureTestId } from "react-native-gesture-handler/jest-utils";
import * as content from "@/components/village/engine/content";
import { openDecodeCap, useStableSet } from "@/components/village/engine/kinds/art";
import { villageRuntime } from "@/components/village/engine/runtime/villageRuntime";
import { VillageMap } from "@/components/village/engine/VillageMap";
import {
  type Area,
  type Camera,
  cameraLimits,
  clampCamera,
  zoomLevelOf,
} from "@/src/engine/core/camera";
import { visibleSet } from "@/src/engine/core/reach";
import { composeScene } from "@/src/engine/scene/compose";
import { decodeSize, worldScale } from "@/src/engine/scene/decode";
import { villageInput } from "@/tools/engine/scene-cmd";

const IMAGE = "ViewManagerAdapter_ExpoImage";
const zoom = content.mapMeta.zoom;
const area: Area = { w: 400, h: 800 };
const input = villageInput(6, "day", null, "standard", 1);
// the map's own options (useScene.ts optionsOf): without masks no inhabitant is placed, and a figure that crosses the
// view's edge on a pan went unseen here
const scene = composeScene(input, content, {
  roads: content.roadsAt,
  shadows: content.shadowsOf,
  masks: content.maskOf,
  order: content.staticOrder(),
});
const ground = content.groundAt(6).area;
const limits = cameraLimits(ground, area, zoom.steps, zoom.steps[0] ?? 0, 0);

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask", "setImmediate"] });
  villageRuntime.t = 0;
  villageRuntime.camera = undefined;
});
afterEach(() => jest.useRealTimers());

type Src = { uri: string; width: number; height: number };
const sources = () => {
  assert(screen.root);
  const out = new Map<string, Src>();
  let count = 0;
  for (const n of screen.root.queryAll((x) => x.type === IMAGE, { includeSelf: true })) {
    const s = (n.props.source as Src[] | undefined)?.[0];
    if (!s?.uri) continue;
    count++;
    out.set(String(n.props.testID), s);
  }
  return { out, count };
};
const sceneIds = new Set(Object.values(scene.layers).flatMap((l) => l.map((e) => e.id)));
// a host's testID is its entity's id, or the id and a part (`/body`, a gag's `/front`)
const entityOf = (testID: string) =>
  sceneIds.has(testID) ? testID : testID.slice(0, testID.lastIndexOf("/"));

/** A camera resting at `level` (the first step reading as it), centred on the island at `x`. */
const cameraAt = (level: number, x: number): Camera => {
  const z = zoom.steps.find((s) => zoomLevelOf(s, -1, zoom) === level);
  assert(z !== undefined, `no zoom step reads as level ${level}`);
  return clampCamera({ zoom: z, x, y: ground.y + ground.h / 2 }, limits);
};
const mount = async (cam: Camera) => {
  villageRuntime.camera = cam;
  await render(
    <GestureHandlerRootView>
      <VillageMap input={input} />
    </GestureHandlerRootView>,
  );
  await act(() =>
    fireEvent(screen.getByTestId("village-map", { hidden: true }), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: area.w, height: area.h } },
    }),
  );
};
const pan = async (dx: number) => {
  await act(() =>
    fireGestureHandler(getByGestureTestId("village-pan"), [
      { state: State.BEGAN },
      { state: State.ACTIVE, translationX: 0, translationY: 0 },
      { state: State.ACTIVE, translationX: dx, translationY: 0 },
      { state: State.END, velocityX: 0, velocityY: 0 },
    ]),
  );
  await act(() => jest.advanceTimersByTime(400));
};
const changed = (a: Map<string, Src>, b: Map<string, Src>) =>
  [...b].filter(([id, s]) => {
    const p = a.get(id);
    return p && (p.width !== s.width || p.height !== s.height);
  });
const near = () => {
  const c = villageRuntime.camera;
  assert(c);
  return visibleSet(scene, c, area, 0.125);
};

describe("visible-set decode", () => {
  test.each([0, 1])("level %i: two settles at different x change no source", async (level) => {
    const c = cameraAt(level, ground.x + ground.w * 0.3);
    await mount(c);
    const before = sources();
    await pan(-150);
    expect(villageRuntime.camera).not.toEqual(c);
    const after = sources();
    expect(changed(before.out, after.out)).toEqual([]);
    expect(after.count).toBe(before.count);
  });

  test("level 3: near hosts decode at decode[3], far ones at decode[1], world tiles keep worldScale", async () => {
    await mount(cameraAt(1, ground.x + ground.w * 0.3));
    const level1 = sources().out;
    await mount3();
    const l3 = sources().out;
    const visible = near();
    const pairs = [...l3].flatMap(([id, s]) => {
      const base = level1.get(id);
      return base && sceneIds.has(entityOf(id)) ? [{ id, s, base }] : [];
    });
    const nearOnes = pairs.filter((p) => visible.has(entityOf(p.id)));
    const farOnes = pairs.filter((p) => !visible.has(entityOf(p.id)));
    // near hosts never decode smaller than at level 1, and some decode larger
    expect(nearOnes.filter((p) => p.s.width < p.base.width)).toEqual([]);
    expect(nearOnes.filter((p) => p.s.width > p.base.width).length).toBeGreaterThan(0);
    // far hosts decode exactly as at level 1
    expect(farOnes.length).toBeGreaterThan(0);
    expect(
      farOnes.filter((p) => p.s.width !== p.base.width || p.s.height !== p.base.height),
    ).toEqual([]);
    // a near world tile: decode[3] x worldScale, exactly
    const tile = scene.layers.world.find((e) => visible.has(e.id) && l3.has(e.id));
    assert(tile);
    const visual = tile.slot[0]?.visual ?? "";
    const art = (
      content.art.world as unknown as Record<string, Record<string, { w: number; h: number }>>
    )[visual]?.day;
    assert(art);
    const want = decodeSize(
      tile.pose,
      art,
      PixelRatio.get(),
      openDecodeCap(),
      (zoom.decode[3] ?? 1) * worldScale(visual, "day", zoom.worldDecode),
    );
    expect({ w: l3.get(tile.id)?.width, h: l3.get(tile.id)?.height }).toEqual(want);
  });

  test("level 3: sources that changed between two settles are the symmetric difference, nothing unmounts", async () => {
    await mount3();
    const a = near();
    const before = sources();
    await pan(-60);
    const b = near();
    const after = sources();
    const symdiff = new Set([...a, ...b].filter((id) => !(a.has(id) && b.has(id))));
    const moved = new Set(changed(before.out, after.out).map(([id]) => entityOf(id)));
    // an entity whose two decode sizes round to the same pixels cannot show a change
    for (const id of moved) expect(symdiff.has(id)).toBe(true);
    expect(moved.size).toBeGreaterThan(0);
    expect(after.count).toBe(before.count);
    expect([...before.out.keys()]).toEqual([...after.out.keys()]);
  });

  test("level 3: a pan that crosses no host's edge changes no source", async () => {
    await mount3();
    const a = near();
    const before = sources();
    await pan(-1);
    const b = near();
    expect([...a, ...b].filter((id) => !(a.has(id) && b.has(id)))).toEqual([]);
    expect(changed(before.out, sources().out)).toEqual([]);
  });
});

test("the far set keeps its reference while its ids do not change", async () => {
  const { result, rerender } = await renderHook((p: Set<string> | null) => useStableSet(p), {
    initialProps: new Set(["a", "b"]) as Set<string> | null,
  });
  const first = result.current;
  await rerender(new Set(["b", "a"]));
  expect(result.current).toBe(first);
  const next = new Set(["a", "c"]);
  await rerender(next);
  expect(result.current).toBe(next);
  await rerender(null);
  expect(result.current).toBeNull();
});

const mount3 = () => mount(cameraAt(3, ground.x + ground.w * 0.3));
