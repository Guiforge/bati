/** @jest-environment node */
import assert from "node:assert/strict";
import { act, renderHook } from "@testing-library/react-native";
import { AppState } from "react-native";
import { makeMutable } from "react-native-reanimated";
import { useVillageSound } from "@/components/village/engine/runtime/useVillageSound";
import { SILENCE } from "@/components/village/engine/runtime/villageSound";
import type { Camera } from "@/src/engine/core/camera";
import { project } from "@/src/engine/core/projection";
import { setVillage } from "@/src/sounds";
import { sceneOf } from "@/tools/engine/scene-cmd";

type Reaction = { prepare: () => number; react: (k: number, before: number | null) => void };
const mockReactions: Reaction[] = [];
jest.mock("react-native-reanimated", () => {
  const actual = jest.requireActual("react-native-reanimated");
  return {
    __esModule: true,
    ...actual,
    default: actual.default,
    useAnimatedReaction: (prepare: Reaction["prepare"], react: Reaction["react"]) => {
      mockReactions.push({ prepare, react });
      return actual.useAnimatedReaction(prepare, react);
    },
  };
});
jest.mock("@/src/sounds", () => ({ setVillage: jest.fn() }));
// Content as shipped unless a test swaps one building's sounds.
const mockSounds: { current: null | ((id: string) => unknown) } = { current: null };
jest.mock("@/components/village/engine/content", () => {
  const actual = jest.requireActual("@/components/village/engine/content");
  return {
    ...actual,
    buildingOf: (id: string) => {
      const b = actual.buildingOf(id);
      const sounds = mockSounds.current?.(id);
      return sounds ? { ...b, sounds } : b;
    },
  };
});

const limits = { zmin: 0.5, zmax: 2 };
const area = { w: 400, h: 800 };
const base = {
  limits,
  area,
  light: "day",
  soundEnabled: true,
  focused: true,
  fige: false,
} as const;
const village = sceneOf({ n: 6, light: "day", quality: "standard", day: 1 });
const forgeOnly = sceneOf({ n: 6, light: "day", quality: "standard", day: 1 }, ["forge", 6]);
const windmillOnly = sceneOf({ n: 6, light: "day", quality: "standard", day: 1 }, ["windmill", 6]);

const centreOf = (scene: typeof forgeOnly, id: string) => {
  const e = Object.values(scene.layers)
    .flat()
    .find((x) => x.kind === "building" && x.configId === id);
  assert(e);
  const { corner, size } = e.footprint;
  const [x, y] = project([corner[0] + size[0] / 2, corner[1] + size[1] / 2]);
  return { x, y };
};
const last = () => {
  const calls = jest.mocked(setVillage).mock.calls;
  const call = calls[calls.length - 1];
  assert(call);
  return call[0];
};

afterEach(() => {
  mockSounds.current = null;
});

let appListener: (s: string) => void = () => {};
let appState = "active";
beforeEach(() => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  jest.mocked(setVillage).mockClear();
  appState = "active";
  Object.defineProperty(AppState, "currentState", { get: () => appState, configurable: true });
  jest.spyOn(AppState, "addEventListener").mockImplementation(((_t: string, l: never) => {
    appListener = l;
    return { remove: jest.fn() };
  }) as never);
});

const forgeCam = (zoom: number, dx = 0): Camera => {
  const c = centreOf(forgeOnly, "forge");
  return { zoom, x: c.x + dx, y: c.y };
};

const at = (zoom: number) => makeMutable<Camera>(forgeCam(zoom));
const mount = (over: Partial<Parameters<typeof useVillageSound>[0]> = {}) => {
  const props = { scene: forgeOnly, camera: at(1), ...base, ...over };
  return renderHook((p: typeof props) => useVillageSound(p), { initialProps: props });
};
describe("useVillageSound", () => {
  test("day plays the day bed and not the night one", async () => {
    await mount({ light: "day" });
    expect(last().jour).toBe(0.35);
    expect(last().nuit).toBe(0);
    expect(last().moulin).toBe(0);
  });

  test("night plays the night bed and not the day one", async () => {
    await mount({ light: "night" });
    expect(last()).toMatchObject({ jour: 0, nuit: 0.35 });
  });

  test("the forge is silent at the widest zoom", async () => {
    await mount({ camera: at(limits.zmin) });
    expect(last().forge).toBeCloseTo(0, 6);
  });

  test("the forge is half its volume at the midpoint zoom, centred on it", async () => {
    await mount({ camera: at((limits.zmin + limits.zmax) / 2) });
    expect(last().forge).toBeCloseTo(0.35, 6);
  });

  test("the forge is at full volume at the closest zoom, centred on it", async () => {
    await mount({ camera: at(limits.zmax) });
    expect(last().forge).toBeCloseTo(0.7, 6);
  });

  // Area 400x800: reach = hypot(200, 400) = 447.21. Zoom 1.5 in [0.5, 2]: zoom term 2/3, 0.7 * 2/3 = 0.4667.
  test("a camera 120 world units off the forge hears it at 0.2788", async () => {
    // 120 * 1.5 = 180 dp on screen, near = 1 - 180 / 447.21 = 0.5975
    await mount({ camera: makeMutable(forgeCam(1.5, 120)) });
    expect(last().forge).toBeCloseTo(0.2788, 3);
  });

  test("a camera 240 world units off the forge hears it at 0.0910", async () => {
    // 240 * 1.5 = 360 dp, near = 1 - 360 / 447.21 = 0.1950
    await mount({ camera: makeMutable(forgeCam(1.5, 240)) });
    expect(last().forge).toBeCloseTo(0.091, 3);
  });

  test("a camera further than a corner's distance from the forge hears nothing", async () => {
    // 300 * 1.5 = 450 dp > 447.21
    await mount({ camera: makeMutable(forgeCam(1.5, 300)) });
    expect(last().forge).toBe(0);
  });

  test("a building not in the scene contributes 0", async () => {
    await mount({ scene: windmillOnly, camera: at(limits.zmax) });
    expect(last().forge).toBe(0);
  });

  // Footprint centres in the 6-building village: forge (120, 252), windmill (-120, 60) (G8L-14 moved it from (0,5) to (-1,4); it was (-120, 84)).
  // Camera (60, 210) at zoom 1.5: zoom term 0.4667; forge 73.24 * 1.5 = 109.86 dp off, near 0.7543;
  // windmill 234.31 * 1.5 = 351.46 dp off, near 0.2141 (was 219.72, 329.58, 0.2630, volume 0.12275).
  test("every sound of the scene lands on its loop key", async () => {
    // G8L-18b: the windmill went to the north-west rim, so the camera sits between it and the forge
    // (zoom 1.5 at 60, 210 before: forge 0.35203, moulin 0.09992)
    await mount({ scene: village, camera: makeMutable<Camera>({ zoom: 1, x: -24, y: 72 }) });
    expect(last().forge).toBeCloseTo(0.11306, 4);
    expect(last().moulin).toBeCloseTo(0.12257, 4);
  });

  test("before layout (no area) the buildings are silent, not NaN", async () => {
    await mount({ area: { w: 0, h: 0 }, camera: at(limits.zmax) });
    expect(last()).toEqual({ jour: 0.35, nuit: 0, forge: 0, moulin: 0 });
  });

  test("a fixed zoom range counts as the closest zoom, not NaN", async () => {
    await mount({ limits: { zmin: 1, zmax: 1 }, camera: at(1) });
    expect(last().forge).toBeCloseTo(0.7, 6);
  });

  test("a moving camera re-reads the volumes", async () => {
    const camera = at(limits.zmin);
    mockReactions.length = 0;
    await mount({ camera });
    expect(last().forge).toBeCloseTo(0, 6);
    const reaction = mockReactions[mockReactions.length - 1];
    assert(reaction);
    const before = reaction.prepare();
    // No rerender: the volume can only rise through the hook's own reaction.
    await act(() => {
      camera.set(forgeCam(limits.zmax));
      reaction.react(reaction.prepare(), before);
    });
    await act(async () => {});
    expect(last().forge).toBeCloseTo(0.7, 6);
  });

  test("a camera moving inside one sound bucket does not re-read", async () => {
    const camera = at(limits.zmax);
    mockReactions.length = 0;
    await mount({ camera });
    const reaction = mockReactions[mockReactions.length - 1];
    assert(reaction);
    const before = reaction.prepare();
    const calls = jest.mocked(setVillage).mock.calls.length;
    await act(() => {
      camera.set(forgeCam(limits.zmax, 10));
      reaction.react(reaction.prepare(), before);
    });
    await act(async () => {});
    expect(reaction.prepare()).toBe(before);
    expect(jest.mocked(setVillage).mock.calls.length).toBe(calls);
  });

  test("a re-read queued before unmount plays nothing after it", async () => {
    const camera = at(limits.zmin);
    mockReactions.length = 0;
    const { unmount } = await mount({ camera });
    const reaction = mockReactions[mockReactions.length - 1];
    assert(reaction);
    const before = reaction.prepare();
    camera.set(forgeCam(limits.zmax));
    await unmount();
    await act(async () => reaction.react(reaction.prepare(), before));
    expect(last()).toEqual(SILENCE);
  });

  test("a building is never louder than 0.7, and beds or unknown loops are not its to play", async () => {
    mockSounds.current = (id) =>
      id === "forge"
        ? [
            { loop: "forge", maxVolume: 1, byZoom: true },
            { loop: "jour", maxVolume: 1, byZoom: false },
            { loop: "nuit", maxVolume: 1, byZoom: false },
            { loop: "harp", maxVolume: 1, byZoom: false },
          ]
        : null;
    await mount({ camera: at(limits.zmax) });
    expect(last()).toEqual({ jour: 0.35, nuit: 0, forge: 0.7, moulin: 0 });
  });

  test("silence lifts when the app comes back to the front", async () => {
    await mount({ camera: at(limits.zmax) });
    await act(async () => appListener("background"));
    expect(last()).toEqual(SILENCE);
    await act(async () => appListener("active"));
    expect(last()).toEqual({ jour: 0.35, nuit: 0, forge: 0.7, moulin: 0 });
  });

  test("not focused is silent", async () => {
    await mount({ focused: false, camera: at(limits.zmax) });
    expect(last()).toEqual(SILENCE);
  });

  test("the app in the background is silent", async () => {
    await mount({ camera: at(limits.zmax) });
    await act(async () => appListener("background"));
    expect(last()).toEqual(SILENCE);
  });

  test("a frozen map is silent", async () => {
    await mount({ fige: true, camera: at(limits.zmax) });
    expect(last()).toEqual(SILENCE);
  });

  test("sound disabled is silent", async () => {
    await mount({ soundEnabled: false, camera: at(limits.zmax) });
    expect(last()).toEqual(SILENCE);
  });

  test("unmounting silences the village", async () => {
    const { unmount } = await mount({ camera: at(limits.zmax) });
    await unmount();
    expect(last()).toEqual(SILENCE);
  });
});
