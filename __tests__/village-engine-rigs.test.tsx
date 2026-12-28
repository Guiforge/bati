// G8L-25: a villager at work mounts in its building, its moving part one host on the clock; under reduced motion the
// clock rests and the rig stands as painted.
import "./helpers/gestureRuntime";
import assert from "node:assert/strict";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { installBridge, uninstallBridge } from "@/components/village/engine/dev/bridge";
import { VillageMap } from "@/components/village/engine/VillageMap";
import { villageInput } from "@/tools/engine/scene-cmd";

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
const styleOf = (id: string) => {
  const s = treeHosts().find((h) => h.props.testID === id)?.props.jestAnimatedStyle as
    | { value: object }
    | undefined;
  assert(s);
  return JSON.stringify(s.value);
};

let bridge: ReturnType<typeof installBridge> | undefined;

async function mount(n: number, reducedMotion: boolean) {
  jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask", "setImmediate"] });
  if (!reducedMotion) bridge = installBridge();
  jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false);
  await render(
    <GestureHandlerRootView>
      <VillageMap
        input={villageInput(n, "day", null, "standard", 1)}
        life={{ focused: true, reducedMotion, fige: false, e2e: false, paused: false }}
      />
    </GestureHandlerRootView>,
  );
  await fireEvent(screen.getByTestId("village-map", { hidden: true }), "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width: 411, height: 914 } },
  });
  // the map mounts its life once its images have loaded
  const images =
    screen.root?.queryAll((x) => x.type === "ViewManagerAdapter_ExpoImage", {
      includeSelf: true,
    }) ?? [];
  for (const h of images) await fireEvent(h, "load", { nativeEvent: { source: {} } });
  await act(async () => {});
}
afterEach(() => {
  uninstallBridge();
  bridge = undefined;
  jest.useRealTimers();
});

// the smith's hammer (over his legs, under his body: second) and the level 1 soldier's row of poses (after his dummy)
const hammerOf = (id: string) => /\/fx_g8l25_smith_\w+_rig_smith_left_0\/1$/.test(id);
const posesOf = (id: string) => /\/fx_g8l25_spar_\w+_rig_spar_0\/1$/.test(id);
const ids = (pick: (id: string) => boolean) =>
  treeHosts()
    .map((h) => String(h.props.testID ?? ""))
    .filter(pick);

test("the smith at the level 6 forge strikes with the clock", async () => {
  await mount(6, false);
  const [hammer] = ids(hammerOf);
  assert(hammer);
  const before = styleOf(hammer);
  await act(async () => {
    await bridge?.advanceTime(400);
  });
  await act(() => {
    jest.advanceTimersByTime(50);
  });
  expect(styleOf(hammer)).not.toEqual(before);
}, 30_000);

test("the level 1 soldier leaves his guard with the clock", async () => {
  await mount(1, false);
  const [poses] = ids(posesOf);
  assert(poses);
  const before = styleOf(poses);
  // past the guard and before the return to it, whatever his phase and period
  await act(async () => {
    await bridge?.advanceTime(1500);
  });
  await act(() => {
    jest.advanceTimersByTime(50);
  });
  expect(styleOf(poses)).not.toEqual(before);
}, 30_000);

test("under reduced motion the level 1 soldier stands as painted and stays so", async () => {
  await mount(1, true);
  const [poses] = ids(posesOf);
  assert(poses);
  const before = styleOf(poses);
  expect(before).toMatch(/"translateX":-?0\b(?!\.)/);
  await act(() => {
    jest.advanceTimersByTime(3000);
  });
  expect(styleOf(poses)).toEqual(before);
}, 30_000);
