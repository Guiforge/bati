import "./helpers/gestureRuntime";

import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, StyleSheet } from "react-native";
import { villageRuntime } from "@/components/village/engine/runtime/villageRuntime";
import { VillageMap } from "@/components/village/engine/VillageMap";
import { rawColors } from "@/constants/rawColors";
import { villageInput } from "@/tools/engine/scene-cmd";

// The map draws the band it HELD, not the live input's: a clock that turns dusk while the map is open changes nothing
// under the player's eyes until the next rest pose (the guardian's day and band follow the same rule, useWave `opened`).
const colours = rawColors as Record<string, string>;
const on = { focused: true, reducedMotion: false, fige: false, e2e: false, paused: false };
const input = (band: "day" | "dusk") => villageInput(6, "day", null, "standard", 1, band);
const wash = () =>
  ["ambiance-wash", "beyond-wash"].map((id) => {
    const style = StyleSheet.flatten(screen.getByTestId(id, { hidden: true }).props.style);
    return [style?.backgroundColor, style?.opacity];
  });
const flush = () => act(async () => {});
// the map is ready once its images have loaded: only then does the clock plan, and hold an input back
const settle = async () => {
  await flush();
  for (const h of screen.root?.queryAll((n) => n.type === "ViewManagerAdapter_ExpoImage", {
    includeSelf: true,
  }) ?? [])
    await fireEvent(h, "load", { nativeEvent: { source: {} } });
  await flush();
};

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask"] });
  Object.assign(villageRuntime, {
    t: 0,
    lastCelebratedKey: undefined,
    ends: {},
    waveSinceMount: 0,
    facing: {},
    plan: null,
    drawnInput: null,
  });
  jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

// The first plan of a mount is no boundary: the held band stays until the first wave boundary, a rest pose 15 s later. The rest
// poses before it (every 5 s) swap nothing. Walking that 15 s is the whole cost of the suite, so it is walked once, in two steps.
test("a band that turns while the clock runs is drawn at the next rest pose, not at once", async () => {
  const view = await render(<VillageMap input={input("day")} life={on} />);
  await settle();
  await view.rerender(<VillageMap input={input("dusk")} life={on} />);
  await flush();
  expect(wash()).toEqual(Array(2).fill([colours.isoJourLavis, 0.04]));
  await act(() => jest.advanceTimersByTime(14000));
  expect(wash()).toEqual(Array(2).fill([colours.isoJourLavis, 0.04]));
  await act(() => jest.advanceTimersByTime(2000));
  await flush();
  expect(wash()).toEqual(Array(2).fill([colours.isoSoirLavis, 0.2]));
}, 60000); // 15 s of clock is ~900 frames: ~9 s here, ~2x on a loaded CI shard, close to the 30 s default
