import "./helpers/gestureRuntime";
import assert from "node:assert/strict";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { installBridge, uninstallBridge } from "@/components/village/engine/dev/bridge";
import { VillageMap } from "@/components/village/engine/VillageMap";
import { waveTarget } from "@/src/engine/core/time";
import { villageInput } from "@/tools/engine/scene-cmd";

type Node = NonNullable<typeof screen.root>;
const IMAGE = "ViewManagerAdapter_ExpoImage";
const SEVEN = ["mount", "content", "compose", "first commit", "ground loaded", "ready", "plan"];
const loaded = () => ({ nativeEvent: { source: {} } });
const input = (day = 6, quality: "lite" | "standard" = "standard") =>
  villageInput(day, "day", null, quality, 1);
const flush = () => act(async () => {});
const imageHosts = () => {
  assert(screen.root);
  return screen.root.queryAll((n: Node) => n.type === IMAGE, { includeSelf: true });
};
const settleImages = async () => {
  await flush();
  for (const h of imageHosts()) await fireEvent(h, "load", loaded());
  await flush();
};
// The first plan lands after ready(): flush until the bridge state carries a wave.
const settleAndPlan = async (bridge: ReturnType<typeof installBridge>) => {
  await settleImages();
  await act(async () => {
    await bridge.ready();
  });
  for (let i = 0; i < 10 && bridge.state().wave === null; i++) await flush();
  expect(bridge.state().wave).not.toBeNull();
};
const names = (b: ReturnType<typeof installBridge>) => b.marks.map((m): string => m.name);
const at = (b: ReturnType<typeof installBridge>, name: string) =>
  b.marks.find((m) => m.name === name)?.t;

afterEach(() => {
  uninstallBridge();
});

describe("the open marks", () => {
  test("one open writes the seven marks in order, times non-decreasing", async () => {
    const bridge = installBridge();
    await render(<VillageMap input={input()} />);
    await settleAndPlan(bridge);
    expect(names(bridge)).toEqual(SEVEN);
    const ts = bridge.marks.map((m) => m.t);
    expect(ts).toEqual([...ts].sort((a, b) => a - b));
  });

  test("under the atelier clock, plan follows ready, and neither is written before the images settle", async () => {
    const bridge = installBridge();
    await render(<VillageMap input={input()} />);
    await flush();
    expect(names(bridge)).not.toContain("plan");
    expect(names(bridge)).not.toContain("ready");
    await settleAndPlan(bridge);
    expect(names(bridge)).toEqual(SEVEN);
    expect(at(bridge, "plan")).toBeGreaterThanOrEqual(at(bridge, "ready") ?? Number.NaN);
  });

  test("a second map under the same bridge restarts the marks", async () => {
    const bridge = installBridge();
    const first = await render(<VillageMap input={input()} />);
    await settleAndPlan(bridge);
    await first.unmount();
    await render(<VillageMap input={input()} />);
    await settleAndPlan(bridge);
    expect(names(bridge)).toEqual(SEVEN);
    expect(names(bridge).filter((n) => n === "mount")).toEqual(["mount"]);
  });

  test("a second wave plans again and writes no second plan mark", async () => {
    const bridge = installBridge();
    // Life on: a stopped clock never reaches a second boundary.
    const life = { focused: true, reducedMotion: false, fige: false, e2e: false, paused: false };
    await render(<VillageMap input={input()} life={life} />);
    await settleAndPlan(bridge);
    expect(bridge.state().wave?.startMs).toBe(0);
    await act(async () => {
      await bridge.advanceTime(waveTarget(0) + 1000);
    });
    expect(bridge.state().wave?.startMs).toBe(waveTarget(0));
    expect(names(bridge)).toEqual(SEVEN);
  });

  test("a re-render with another input adds no second content or compose mark", async () => {
    const bridge = installBridge();
    const { rerender } = await render(<VillageMap input={input()} />);
    await settleAndPlan(bridge);
    await rerender(<VillageMap input={input(3, "lite")} />);
    await settleImages();
    await flush();
    expect(names(bridge)).toEqual(SEVEN);
    expect(names(bridge).filter((n) => n === "content")).toEqual(["content"]);
    expect(names(bridge).filter((n) => n === "compose")).toEqual(["compose"]);
  });
});
