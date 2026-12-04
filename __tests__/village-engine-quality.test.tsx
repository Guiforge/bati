import assert from "node:assert/strict";
import { act, render, renderHook, screen } from "@testing-library/react-native";
import { PixelRatio } from "react-native";
import * as content from "@/components/village/engine/content";
import { installBridge, uninstallBridge } from "@/components/village/engine/dev/bridge";
import { useQuality } from "@/components/village/engine/runtime/useQuality";
import { resetVillageRuntime } from "@/components/village/engine/runtime/villageRuntime";
import { VillageMap } from "@/components/village/engine/VillageMap";
import { decodeSize } from "@/src/engine/scene/decode";
import type { QualityLevel } from "@/src/engine/scene/types";
import { villageInput } from "@/tools/engine/scene-cmd";

/** SPEC "Choosing the quality level" 2, 3 and 8: the open level is the process's first, the live one follows the request. */
beforeEach(() => resetVillageRuntime());

test("the first mount opens at the level it is asked for", async () => {
  const { result } = await renderHook(() => useQuality("lite"));
  expect(result.current).toEqual({ live: "lite", open: "lite" });
});

test("a remount at another level keeps the first open level", async () => {
  const first = await renderHook(() => useQuality("rich"));
  await first.unmount();
  const { result } = await renderHook(() => useQuality("lite"));
  expect(result.current).toEqual({ live: "lite", open: "rich" });
});

test("after resetVillageRuntime a mount takes the new level", async () => {
  const first = await renderHook(() => useQuality("rich"));
  await first.unmount();
  resetVillageRuntime();
  const { result } = await renderHook(() => useQuality("lite"));
  expect(result.current).toEqual({ live: "lite", open: "lite" });
});

test("a changed request is raised once, never on the first mount", async () => {
  const raised: QualityLevel[] = [];
  const { rerender } = await renderHook(
    (level: QualityLevel) => useQuality(level, (l) => raised.push(l)),
    { initialProps: "rich" as QualityLevel },
  );
  expect(raised).toEqual([]);
  await rerender("lite");
  await rerender("lite");
  expect(raised).toEqual(["lite"]);
  await rerender("standard");
  expect(raised).toEqual(["lite", "standard"]);
});

test("a return to the open level is raised, so the stored level follows the player", async () => {
  const raised: QualityLevel[] = [];
  const { rerender } = await renderHook(
    (level: QualityLevel) => useQuality(level, (l) => raised.push(l)),
    { initialProps: "rich" as QualityLevel },
  );
  await rerender("lite");
  await rerender("rich");
  expect(raised).toEqual(["lite", "rich"]);
});

/** The map itself: open levers (decode cap) wait for the next cold open, the raise ignores the dev bridge. */
describe("VillageMap and its quality level", () => {
  const IMAGE = "ViewManagerAdapter_ExpoImage";
  const REST = 1; // an unmeasured map rests on zoom level 1, as village-engine-map pins
  const at = (quality: QualityLevel) => villageInput(1, "day", null, quality, 1);
  // the first baked ground tile's decode width
  const tileWidth = () => {
    const host = screen
      .getByTestId("layer-ground", { hidden: true })
      .queryAll((n) => n.type === IMAGE && String(n.props.testID).startsWith("ground:"))[0];
    const src = (host?.props.source as { width: number }[] | undefined)?.[0];
    assert(src);
    return src.width;
  };
  const widthAt = (cap: number | null) => {
    const t = content.groundRasterAt(1, "day").tiles[0];
    assert(t);
    return decodeSize(
      { w: t.rect.w, h: t.rect.h },
      { w: t.size[0], h: t.size[1] },
      PixelRatio.get(),
      cap,
      content.mapMeta.zoom.decode[REST] ?? 1,
    ).w;
  };
  afterEach(() => uninstallBridge());

  test("a map opened at lite decodes at lite's cap of 1.5 px per dp", async () => {
    // the cap binds only on a screen denser than it
    expect(PixelRatio.get()).toBeGreaterThan(1.5);
    await render(<VillageMap input={at("lite")} />);
    expect(content.mapMeta.quality.lite.decodeCapPxPerDp).toBe(1.5);
    expect(tileWidth()).toBe(widthAt(1.5));
    expect(widthAt(1.5)).not.toBe(widthAt(null));
  });

  test("lite then rich in the same process keeps the decode size until resetVillageRuntime", async () => {
    const { rerender, unmount } = await render(<VillageMap input={at("lite")} />);
    await rerender(<VillageMap input={at("rich")} />);
    expect(tileWidth()).toBe(widthAt(1.5));
    await unmount();
    await render(<VillageMap input={at("rich")} />);
    expect(tileWidth()).toBe(widthAt(1.5));
  });

  test("after resetVillageRuntime a rich map decodes without lite's cap", async () => {
    const first = await render(<VillageMap input={at("lite")} />);
    await first.unmount();
    resetVillageRuntime();
    await render(<VillageMap input={at("rich")} />);
    expect(tileWidth()).toBe(widthAt(content.mapMeta.quality.rich.decodeCapPxPerDp ?? null));
  });

  test("a new level from the screen is raised with that level", async () => {
    const raised: QualityLevel[] = [];
    const onQualityChange = (l: QualityLevel) => raised.push(l);
    const { rerender } = await render(
      <VillageMap input={at("rich")} onQualityChange={onQualityChange} />,
    );
    await rerender(<VillageMap input={at("lite")} onQualityChange={onQualityChange} />);
    expect(raised).toEqual(["lite"]);
  });

  test("the atelier bridge's setQuality is drawn but never raised as the player's level", async () => {
    const raised: QualityLevel[] = [];
    const bridge = installBridge();
    await render(<VillageMap input={at("rich")} onQualityChange={(l) => raised.push(l)} />);
    await act(() => bridge.setQuality("lite"));
    expect(bridge.state().quality).toBe("lite");
    expect(raised).toEqual([]);
  });
});
