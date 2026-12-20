// G8L-19: the building effects the wave seats (night lights, smoke, sparks, water) are hosts in their building,
// moved by the shared clock alone; under reduced motion the clock rests, so they hold a lit, still frame.
import "./helpers/gestureRuntime";
import assert from "node:assert/strict";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { installBridge, uninstallBridge } from "@/components/village/engine/dev/bridge";
import { VillageMap } from "@/components/village/engine/VillageMap";
import type { WavePlan } from "@/src/engine/behaviour/plan";
import type { Scene } from "@/src/engine/scene/types";
import { villageInput } from "@/tools/engine/scene-cmd";

const IMAGE = "ViewManagerAdapter_ExpoImage";
const AREA = { w: 411, h: 914 };
type Host = { type: string; props: Record<string, unknown>; children: (Host | string)[] | null };
const hostsUnder = (n: Host | string | null, out: Host[] = []): Host[] => {
  if (n === null || typeof n === "string") return out;
  out.push(n);
  for (const c of n.children ?? []) hostsUnder(c, out);
  return out;
};
const treeHosts = (): Host[] => {
  const j = screen.toJSON();
  return ((Array.isArray(j) ? j : [j]) as Host[]).flatMap((r) => hostsUnder(r));
};
const hostsWithId = (id: string) => treeHosts().filter((h) => h.props.testID === id);
const styleOf = (id: string) => {
  const s = hostsWithId(id)[0]?.props.jestAnimatedStyle as { value: object } | undefined;
  assert(s);
  return JSON.parse(JSON.stringify(s.value)) as { opacity?: number };
};

let bridge: ReturnType<typeof installBridge> | undefined;

async function mount(n: number, light: "day" | "night", reducedMotion: boolean) {
  jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask", "setImmediate"] });
  if (!reducedMotion) bridge = installBridge();
  jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false);
  await render(
    <GestureHandlerRootView>
      <VillageMap
        input={villageInput(n, light, null, "standard", 1)}
        life={{ focused: true, reducedMotion, fige: false, e2e: false, paused: false }}
      />
    </GestureHandlerRootView>,
  );
  await fireEvent(screen.getByTestId("village-map", { hidden: true }), "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width: AREA.w, height: AREA.h } },
  });
  const images = screen.root?.queryAll((x) => x.type === IMAGE, { includeSelf: true }) ?? [];
  for (const h of images) await fireEvent(h, "load", { nativeEvent: { source: {} } });
  await act(async () => {});
}
afterEach(() => {
  uninstallBridge();
  bridge = undefined;
  jest.useRealTimers();
});

const seatedOf = (): { plan: WavePlan; scene: Scene } => {
  const s = bridge?.state();
  assert(s?.wave);
  return { plan: s.wave, scene: s.scene };
};

describe("level 12 at night", () => {
  test("each seated light group is one host in its building, holding one glow per point", async () => {
    await mount(12, "night", false);
    const { plan, scene } = seatedOf();
    const groups = scene.layers.objects
      .flatMap((e) => (e.kind === "building" ? (e.traits.effects ?? []) : []))
      // G8L-51: the pools and blazes are baked into the night ground, never a glow host
      .filter((c) => c.use.startsWith("light.") && !["light.pool", "light.blaze"].includes(c.use));
    expect(groups.length).toBeGreaterThan(5);
    const seated = new Set(plan.effectsOn.map((f) => f.id));
    for (const c of groups) {
      expect(seated.has(c.id)).toBe(true);
      const [host] = hostsWithId(c.id);
      assert(host);
      // a light written as an effect (8db8e51e0's light.hearth) has no points: one glow at its own spot
      expect(host.children?.length).toBe(c.points?.length ?? 1);
    }
  }, 30_000);

  // the sparks are parked since G8L-33 (vector presets wait for the end pass): the forge's painted smoke moves
  test("the forge's smoke moves with the clock", async () => {
    await mount(12, "night", false);
    const { scene } = seatedOf();
    const forge = scene.layers.objects.find((e) => e.configId === "forge" && e.kind === "building");
    const ids = (forge?.traits.effects ?? [])
      .filter((c) => c.use === "smoke.forge")
      .map((c) => c.id);
    expect(ids.length).toBe(2);
    const before = ids.map(styleOf);
    await act(async () => {
      await bridge?.advanceTime(400);
    });
    // Reanimated's jest mock applies a style on its next frame
    await act(() => {
      jest.advanceTimersByTime(50);
    });
    expect(ids.map(styleOf)).not.toEqual(before);
  }, 30_000);
});

describe("reduced motion", () => {
  test("the lights stay lit and every effect holds still", async () => {
    await mount(12, "night", true);
    const ids = treeHosts()
      .map((h) => String(h.props.testID ?? ""))
      .filter((id) => /\/fx_(sign_|lights_)/.test(id) && !/\/\d+$/.test(id))
      // f07ce6ad6: windows hold still as plain Views (StillLights), no animated style to compare
      .filter((id) => hostsWithId(id)[0]?.props.jestAnimatedStyle !== undefined);
    expect(ids.length).toBeGreaterThan(10);
    const before = ids.map(styleOf);
    await act(() => {
      jest.advanceTimersByTime(3000);
    });
    expect(ids.map(styleOf)).toEqual(before);
    const lights = ids.filter((id) => id.includes("/fx_lights_"));
    expect(lights.length).toBeGreaterThan(5);
    for (const id of lights) expect(styleOf(id).opacity).toBeGreaterThan(0.3);
  }, 30_000);

  // wave 6: the rigs, painted smoke and flames, the flowing water and the sails are moved by the same clock; every
  // animated host of the map, whatever its kind, holds the same style over 3 s
  test.each([
    [1, "day"],
    [6, "night"],
    [12, "day"],
    [12, "night"],
  ] as const)(
    "level %i %s: no animated host of the map moves",
    async (n, light) => {
      await mount(n, light, true);
      const animated = () =>
        treeHosts()
          .filter((h) => h.props.jestAnimatedStyle !== undefined)
          .map((h) => JSON.stringify((h.props.jestAnimatedStyle as { value: object }).value));
      // the map's own reveal (opacity and frame, set once on load) settles first
      await act(() => {
        jest.advanceTimersByTime(3000);
      });
      const before = animated();
      expect(before.length).toBeGreaterThan(15);
      await act(() => {
        jest.advanceTimersByTime(3000);
      });
      expect(animated()).toEqual(before);
    },
    60_000,
  );
});
