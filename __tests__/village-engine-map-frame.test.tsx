import "./helpers/gestureRuntime";
import assert from "node:assert/strict";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Dimensions, StyleSheet } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import * as content from "@/components/village/engine/content";
import type { CameraApi } from "@/components/village/engine/runtime/useCamera";
import { villageRuntime } from "@/components/village/engine/runtime/villageRuntime";
import { VillageMap } from "@/components/village/engine/VillageMap";
import { frameScene, openingBox, viewStart, zoomLevelOf } from "@/src/engine/core/camera";
import { composeScene } from "@/src/engine/scene/compose";
import type { SceneInput } from "@/src/engine/scene/types";
import { innerWorld } from "@/src/engine/scene/world";
import { villageInput } from "@/tools/engine/scene-cmd";

const mockLevels: number[] = [];
jest.mock("@/components/village/engine/dev/perfMarks", () => ({
  ...jest.requireActual("@/components/village/engine/dev/perfMarks"),
  markLevel: (level: number) => {
    mockLevels.push(level);
  },
}));

let mockCam: CameraApi | null = null;
jest.mock("@/components/village/engine/runtime/useCamera", () => {
  const actual = jest.requireActual("@/components/village/engine/runtime/useCamera");
  return {
    ...actual,
    useCamera: (args: unknown) => {
      mockCam = actual.useCamera(args);
      return mockCam;
    },
  };
});

const AREA = { w: 1080 / 2.625, h: 2400 / 2.625 };
const MOUNTS = [
  ["portrait", AREA],
  ["landscape", { w: 2400 / 2.625, h: 1080 / 2.625 }],
  ["short", { w: 1080 / 2.625, h: 900 / 2.625 }],
] as const;
const LEVELS = Array.from({ length: 12 }, (_, i) => i + 1);
const CASES = LEVELS.flatMap((n) => (["day", "night"] as const).map((l) => [n, l] as const));
const MOUNT_CASES = MOUNTS.flatMap(([m, area]) => CASES.map(([n, l]) => [m, area, n, l] as const));
const byId = (id: string) => screen.getByTestId(id, { hidden: true });
const styleOf = (id: string) => StyleSheet.flatten(byId(id).props.style);

async function mount(n: number, light: "day" | "night", area: { w: number; h: number } = AREA) {
  const input: SceneInput = villageInput(n, light, null, "standard", 1);
  const scene = composeScene(input, content, {
    shadows: content.shadowsOf,
    order: content.staticOrder(),
  });
  await render(
    <GestureHandlerRootView>
      <VillageMap input={input} />
    </GestureHandlerRootView>,
  );
  await fireEvent(byId("village-map"), "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width: area.w, height: area.h } },
  });
  const c = frameScene(openingBox(scene), { ...area }, content.mapMeta.zoom);
  const cover = {
    w: area.w / c.zoom,
    h: area.h / c.zoom,
    x: c.x - area.w / (2 * c.zoom),
    y: c.y - area.h / (2 * c.zoom),
  };
  const screenRect = (r: { x: number; y: number; w: number; h: number }) => ({
    x: area.w / 2 + (r.x - c.x) * c.zoom,
    y: area.h / 2 + (r.y - c.y) * c.zoom,
    w: r.w * c.zoom,
    h: r.h * c.zoom,
  });
  return { scene, cover, screenRect, c };
}

const rectOf = (id: string, dx = 0, dy = 0) => {
  const s = styleOf(id);
  return {
    x: dx + (s.left as number),
    y: dy + (s.top as number),
    w: s.width as number,
    h: s.height as number,
  };
};
// the vignette's box on screen at the camera (Ambiance's transform, top-left origin): it is the area's
const vignetteRect = (
  clip: { x: number; y: number },
  area: { w: number; h: number },
  c: { zoom: number; x: number; y: number },
) => ({
  x: clip.x + (viewStart(c.x, area.w, c.zoom) - clip.x),
  y: clip.y + (viewStart(c.y, area.h, c.zoom) - clip.y),
  w: area.w / c.zoom,
  h: area.h / c.zoom,
});
const expectCovers = (
  r: { x: number; y: number; w: number; h: number },
  area: { w: number; h: number },
) => {
  expect(r.x).toBeLessThanOrEqual(1e-3);
  expect(r.y).toBeLessThanOrEqual(1e-3);
  expect(r.x + r.w).toBeGreaterThanOrEqual(area.w - 1e-3);
  expect(r.y + r.h).toBeGreaterThanOrEqual(area.h - 1e-3);
};
const expectFull = (
  r: { x: number; y: number; w: number; h: number },
  area: { w: number; h: number },
) => {
  expect(r.x).toBeCloseTo(0, 3);
  expect(r.y).toBeCloseTo(0, 3);
  expect(r.w).toBeCloseTo(area.w, 3);
  expect(r.h).toBeCloseTo(area.h, 3);
};

describe("VillageMap world floor and ambiance cover the mount at the framed camera", () => {
  test.each(MOUNT_CASES)(
    "%s mount, level %i %s: world-floor, ambiance-clip and vignette fill the mount on screen",
    async (_m, area, n, light) => {
      const { screenRect, c } = await mount(n, light, area);
      expectFull(screenRect(rectOf("world-floor")), area);
      const clip = rectOf("ambiance-clip");
      expectCovers(screenRect(clip), area);
      expectFull(screenRect(vignetteRect(clip, area, c)), area);
      expect(styleOf("ambiance-vignette")).toMatchObject({ width: area.w, height: area.h });
    },
  );

  test.each(MOUNT_CASES)(
    "%s mount, level %i %s: the day veil and wash fill the inner world's clip, the night has neither",
    async (_m, area, n, light) => {
      const { scene } = await mount(n, light, area);
      const cover = innerWorld(content, n);
      const ids = scene.layers.ambiance.filter((e) => e.configId === "veil").map((e) => e.id);
      // G8L-06: the veil is the day's alone, the night's palette is baked
      expect(ids.length).toBe(light === "day" ? 1 : 0);
      for (const id of [...ids, ...(light === "day" ? ["ambiance-wash"] : [])]) {
        const s = styleOf(id);
        assert(s);
        expect(s).toMatchObject({ left: 0, top: 0 });
        expect(s.width).toBeCloseTo(cover.w, 3);
        expect(s.height).toBeCloseTo(cover.h, 3);
      }
    },
  );
});

// DECISIONS 2026-11-17, ruling 3: content closes the frame, the light rays went
describe("VillageMap's day ambiance clip holds no ray band", () => {
  test.each(MOUNTS.flatMap(([m, a]) => LEVELS.map((n) => [m, a, n] as const)))(
    "%s mount, level %i day: the clipped ambiance-clip holds the veil, the wash and the vignette, nothing else",
    async (_m, ar, n) => {
      const { scene } = await mount(n, "day", ar);
      // the camera's whole view stays in the inner world (owner's phone audit 2026-11-30), so the clip is it
      const cover = innerWorld(content, n);
      const clip = byId("ambiance-clip");
      expect(StyleSheet.flatten(clip.props.style)).toMatchObject({ overflow: "hidden" });
      expect(styleOf("ambiance-clip").left).toBeCloseTo(cover.x, 3);
      expect(styleOf("ambiance-clip").top).toBeCloseTo(cover.y, 3);
      expect(styleOf("ambiance-clip").width).toBeCloseTo(cover.w, 3);
      expect(styleOf("ambiance-clip").height).toBeCloseTo(cover.h, 3);
      const veil = scene.layers.ambiance.find((e) => e.configId === "veil");
      assert(veil);
      const kids = clip.children.filter((c) => typeof c !== "string");
      expect(kids.map((c) => (c as typeof clip).props.testID)).toEqual([
        veil.id,
        "ambiance-wash",
        "ambiance-vignette",
      ]);
    },
  );

  test.each(LEVELS)("level %i day: no scene entity or view is named after a ray", async (n) => {
    const { scene } = await mount(n, "day");
    expect(scene.layers.ambiance.map((e) => e.configId).sort()).not.toContain("rays");
    expect(screen.queryAllByTestId(/band/, { hidden: true })).toHaveLength(0);
  });

  test.each(LEVELS)(
    "level %i night: the clip holds the vignette alone, no veil, no wash (G8L-06)",
    async (n) => {
      const { scene } = await mount(n, "night");
      expect(scene.layers.ambiance).toEqual([]);
      const clip = byId("ambiance-clip");
      const kids = clip.children.filter((c) => typeof c !== "string");
      expect(kids.map((c) => (c as typeof clip).props.testID)).toEqual(["ambiance-vignette"]);
    },
  );
});

describe("VillageMap's open", () => {
  afterEach(() => jest.restoreAllMocks());

  test("emits one zoom level only, the one the opening camera rests on", async () => {
    // the window is the mount here, as on the phone's full-screen route: the placeholder level is the rest level
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: AREA.w, height: AREA.h, scale: 2.625, fontScale: 1 });
    mockLevels.length = 0;
    villageRuntime.camera = undefined; // an earlier mount remembers its pose
    const { scene } = await mount(12, "night");
    const zoom = content.mapMeta.zoom;
    expect(mockLevels).toEqual([
      zoomLevelOf(frameScene(openingBox(scene), AREA, zoom).zoom, -1, zoom),
    ]);
  });
});

test("a new `recentre` brings a wandered camera back to the opening view, a plain render does not", async () => {
  villageRuntime.camera = undefined; // an earlier mount remembers its pose
  const input = villageInput(3, "night", null, "standard", 1);
  const map = (recentre: number) => (
    <GestureHandlerRootView>
      <VillageMap
        input={input}
        recentre={recentre}
        life={{ focused: true, reducedMotion: true, fige: false, e2e: false, paused: false }}
      />
    </GestureHandlerRootView>
  );
  await render(map(0));
  await fireEvent(byId("village-map"), "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width: AREA.w, height: AREA.h } },
  });
  assert(mockCam);
  const { camera } = mockCam;
  const home = { ...camera.get() };
  const woods = { ...home, x: home.x + 300 };
  camera.set(woods);
  await screen.rerender(map(0));
  expect(camera.get()).toEqual(woods);
  await screen.rerender(map(1));
  expect(camera.get().x).toBeCloseTo(home.x, 3);
  expect(camera.get().zoom).toBeCloseTo(home.zoom, 5);
});
