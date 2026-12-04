import "./helpers/gestureRuntime";
import assert from "node:assert/strict";
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import { AccessibilityInfo } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import * as content from "@/components/village/engine/content";
import { footprintCorners, type MomentDraw } from "@/components/village/engine/runtime/moment";
import { useCamera } from "@/components/village/engine/runtime/useCamera";
import { useGrowth } from "@/components/village/engine/runtime/useGrowth";
import { villageRuntime } from "@/components/village/engine/runtime/villageRuntime";
import { VillageMap } from "@/components/village/engine/VillageMap";
import { i18n } from "@/i18n";
import { type Area, cameraLimits, fitZoom, focusOn, frameScene } from "@/src/engine/core/camera";
import type { Rect } from "@/src/engine/core/projection";
import type { BuildingId } from "@/src/engine/scene/types";
import { reportError } from "@/src/reportError";
import { playHit } from "@/src/sounds";
import type { VillageEvent } from "@/src/village/events";
import type { GrowthContext } from "@/src/village/growth";
import { sceneOf, villageInput } from "@/tools/engine/scene-cmd";

jest.mock("@/src/sounds", () => ({ playHit: jest.fn(), setVillage: jest.fn() }));
jest.mock("@/src/reportError", () => ({ reportError: jest.fn() }));
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
}));

const ID: BuildingId = "campfire";
const claim: Extract<VillageEvent, { type: "claimRequested" }> = {
  type: "claimRequested",
  ids: [ID],
  via: "map",
  stages: [ID],
};
const ITEMS = [{ id: ID, moment: "stage" }];
// camera 120 + site 580 + moment 1000 + hold 1000 + pulse 1000
const WHOLE = 3700;
const advance = (ms: number) => act(() => jest.advanceTimersByTime(ms));

const onClaim = jest.fn();
const focus = jest.fn();
const shake = jest.fn();
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
const mount = (ctx: GrowthContext = {}) =>
  renderHook(() => useGrowth({ ctx, moment: true, onClaim, focus, shake }));
const play = async (ctx: GrowthContext = {}) => {
  const h = await mount(ctx);
  await act(() => h.result.current.dispatch(claim));
  return h;
};

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask", "setImmediate"] });
  jest.clearAllMocks();
  jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false);
  villageRuntime.camera = undefined;
});
afterEach(() => {
  jest.useRealTimers();
});

describe("useGrowth claim", () => {
  test("a played stage claim calls onClaim once with its items, only after the whole sequence", async () => {
    await play();
    await advance(WHOLE - 100);
    expect(onClaim).not.toHaveBeenCalled();
    await advance(150);
    expect(onClaim).toHaveBeenCalledTimes(1);
    expect(onClaim).toHaveBeenCalledWith(ITEMS);
    await advance(10000);
    expect(onClaim).toHaveBeenCalledTimes(1);
  });

  test("unmounting mid-site calls onClaim exactly once with the items", async () => {
    const h = await play();
    await advance(300);
    expect(onClaim).not.toHaveBeenCalled();
    await h.unmount();
    expect(onClaim.mock.calls).toEqual([[ITEMS]]);
    await advance(10000);
    expect(onClaim).toHaveBeenCalledTimes(1);
  });

  test("a skip dispatched during the growth ends it at once with the items", async () => {
    const h = await play();
    await advance(300);
    await act(() => h.result.current.dispatch({ type: "skip" }));
    expect(onClaim.mock.calls).toEqual([[ITEMS]]);
    expect(h.result.current.playing).toBe(false);
  });
});

describe("useGrowth modes", () => {
  test("reduced motion plays nothing: one announcement, one claim", async () => {
    await play({ reducedMotion: true });
    await advance(10000);
    expect(focus).not.toHaveBeenCalled();
    expect(shake).not.toHaveBeenCalled();
    expect(playHit).not.toHaveBeenCalled();
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
    expect(announce.mock.calls).toEqual([
      [i18n.t("village.evolve_done", { name: i18n.t(`village.buildings.${ID}`) })],
    ]);
    expect(onClaim.mock.calls).toEqual([[ITEMS]]);
  });

  test("a screen reader on, motion not reduced: one announcement and no focus", async () => {
    jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(true);
    const h = await mount();
    await act(async () => {});
    await act(() => h.result.current.dispatch(claim));
    await advance(10000);
    expect(focus).not.toHaveBeenCalled();
    expect(announce.mock.calls).toEqual([
      [i18n.t("village.evolve_done", { name: i18n.t(`village.buildings.${ID}`) })],
    ]);
    expect(onClaim.mock.calls).toEqual([[ITEMS]]);
  });
});

describe("useGrowth screen reader query", () => {
  const said = [[i18n.t("village.evolve_done", { name: i18n.t(`village.buildings.${ID}`) })]];

  test("TalkBack turned on mid-site ends the growth: one announcement, one claim", async () => {
    let heard: ((on: boolean) => void) | undefined;
    const listen = jest
      .spyOn(AccessibilityInfo, "addEventListener")
      .mockImplementation((_type, fn) => {
        heard = fn as (on: boolean) => void;
        return { remove: () => {} } as ReturnType<typeof AccessibilityInfo.addEventListener>;
      });
    const h = await mount();
    await act(async () => {});
    await act(() => h.result.current.dispatch(claim));
    await advance(300);
    await act(() => heard?.(true));
    expect(h.result.current.playing).toBe(false);
    await advance(10000);
    expect(announce.mock.calls).toEqual(said);
    expect(onClaim.mock.calls).toEqual([[ITEMS]]);
  });

  test("a rejected reader query reads as reader on: one announcement, no focus, one claim", async () => {
    jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockRejectedValue(new Error("x"));
    const h = await mount();
    await act(async () => {});
    await act(() => h.result.current.dispatch(claim));
    await advance(10000);
    expect(focus).not.toHaveBeenCalled();
    expect(announce.mock.calls).toEqual(said);
    expect(onClaim.mock.calls).toEqual([[ITEMS]]);
  });

  test("a claim before the query resolves true is cut at once to one announcement and one claim", async () => {
    let resolve: (on: boolean) => void = () => {};
    jest
      .spyOn(AccessibilityInfo, "isScreenReaderEnabled")
      .mockReturnValue(new Promise<boolean>((r) => (resolve = r)));
    const h = await mount();
    await act(() => h.result.current.dispatch(claim));
    await act(async () => resolve(true));
    await advance(100); // cut at once: the growth does not play on
    expect(announce.mock.calls).toEqual(said);
    expect(onClaim.mock.calls).toEqual([[ITEMS]]);
  });
});

describe("useGrowth effects", () => {
  test("played normally: one focus of 700 ms, then one hit, haptic and shake at the moment", async () => {
    await play();
    expect(focus.mock.calls).toEqual([[[ID], 700]]);
    await advance(650);
    expect(playHit).not.toHaveBeenCalled();
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
    expect(shake).not.toHaveBeenCalled();
    await advance(100);
    expect(playHit).toHaveBeenCalledTimes(1);
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
    expect(shake).toHaveBeenCalledTimes(1);
    await advance(10000);
    expect(playHit).toHaveBeenCalledTimes(1);
    expect(focus).toHaveBeenCalledTimes(1);
  });

  test("sound off plays no hit and still sends the impact", async () => {
    await play({ soundEnabled: false });
    await advance(WHOLE + 100);
    expect(playHit).not.toHaveBeenCalled();
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
  });

  test("haptics off sends no impact and keeps the hit", async () => {
    await play({ hapticsEnabled: false });
    await advance(WHOLE + 100);
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
    expect(playHit).toHaveBeenCalledTimes(1);
  });

  test("a rejected impact is reported once and does not break the growth", async () => {
    const err = new Error("no motor");
    jest.mocked(Haptics.impactAsync).mockRejectedValueOnce(err);
    await play();
    await advance(750);
    await act(async () => {});
    expect(reportError).toHaveBeenCalledTimes(1);
    expect(reportError).toHaveBeenCalledWith("haptics.village", err);
  });

  test("haptics off still shakes once at the moment step", async () => {
    await play({ hapticsEnabled: false });
    await advance(750);
    expect(shake).toHaveBeenCalledTimes(1);
  });
});

describe("useGrowth view", () => {
  test("the view is null idle, site then reveal while playing, null once done", async () => {
    const h = await mount();
    expect(h.result.current.view).toBeNull();
    expect(h.result.current.playing).toBe(false);
    await act(() => h.result.current.dispatch(claim));
    const site = { masked: [ID], sites: [ID], phase: "site", ready: [] };
    expect(h.result.current.view).toEqual(site);
    expect(h.result.current.playing).toBe(true);
    await advance(300);
    expect(h.result.current.view).toEqual(site);
    const reveal = { masked: [], sites: [], phase: "reveal", ready: [] };
    await advance(500);
    expect(h.result.current.view).toEqual(reveal);
    await advance(1500);
    expect(h.result.current.view).toEqual(reveal);
    await advance(WHOLE);
    expect(h.result.current.view).toBeNull();
    expect(h.result.current.playing).toBe(false);
  });

  test("an idle hook schedules no timer", async () => {
    const before = jest.getTimerCount();
    await mount();
    await advance(1000);
    expect(jest.getTimerCount()).toBe(before);
  });
});

describe("VillageMap growth", () => {
  test("a touch on the map while growing skips to the end and claims at once", async () => {
    const claimed = jest.fn();
    await render(
      <GestureHandlerRootView>
        <VillageMap
          moment
          input={villageInput(6, "day", null, "standard", 1)}
          growth={{ request: claim, onClaim: claimed }}
        />
      </GestureHandlerRootView>,
    );
    await advance(300);
    expect(claimed).not.toHaveBeenCalled();
    await act(() => fireEvent(screen.getByTestId("village-map", { hidden: true }), "touchStart"));
    expect(claimed.mock.calls).toEqual([[ITEMS]]);
    await advance(10000);
    expect(claimed).toHaveBeenCalledTimes(1);
  });
});

describe("VillageMap growth requests", () => {
  const other: typeof claim = { ...claim, ids: ["forge"], stages: ["forge"] };
  const tree = (request: typeof claim, onClaimFn: jest.Mock) => (
    <GestureHandlerRootView>
      <VillageMap
        moment
        input={villageInput(6, "day", null, "standard", 1)}
        growth={{ request, onClaim: onClaimFn }}
      />
    </GestureHandlerRootView>
  );

  test("a second request skips the first growth and is itself claimed by its end", async () => {
    const claimed = jest.fn();
    const r = await render(tree(claim, claimed));
    await advance(300);
    await r.rerender(tree(other, claimed));
    expect(claimed.mock.calls).toEqual([[ITEMS]]);
    await advance(WHOLE + 500);
    expect(claimed.mock.calls).toEqual([[ITEMS], [[{ id: "forge", moment: "stage" }]]]);
  });

  test("the same request object re-rendered after the end claims nothing more", async () => {
    const claimed = jest.fn();
    const r = await render(tree(claim, claimed));
    await advance(WHOLE + 500);
    await r.rerender(tree(claim, claimed));
    await advance(WHOLE + 500);
    expect(claimed.mock.calls).toEqual([[ITEMS]]);
  });

  test("a new request object with the same ids is a new claim: the building may rise again", async () => {
    const claimed = jest.fn();
    const r = await render(tree(claim, claimed));
    await advance(WHOLE + 500);
    await r.rerender(tree({ ...claim }, claimed));
    await advance(WHOLE + 500);
    expect(claimed.mock.calls).toEqual([[ITEMS], [ITEMS]]);
  });
});

describe("useCamera shake and timed focus", () => {
  const island: Rect = { x: 0, y: 0, w: 2000, h: 1000 };
  const area: Area = { w: 400, h: 800 };
  const zoom = content.mapMeta.zoom;
  const frame = frameScene({ x: 700, y: 300, w: 600, h: 400 }, area, zoom);
  const limits = cameraLimits(island, area, zoom.steps, zoom.steps[0] ?? 0, fitZoom(island, area));
  const cam = (reducedMotion: boolean) =>
    renderHook(() => useCamera({ area, island, frame, growing: false, reducedMotion }));

  test("a shake under reduced motion keeps shakeY at 0 at every sample", async () => {
    const { result } = await cam(true);
    await act(() => result.current.shake());
    for (const ms of [0, 30, 30, 140]) {
      await advance(ms);
      expect(result.current.shakeY.get()).toBe(0);
    }
  });

  test("a shake moves shakeY off 0 around 30 ms and back to exactly 0 after 200 ms", async () => {
    const { result } = await cam(false);
    await act(() => result.current.shake());
    await advance(30);
    expect(result.current.shakeY.get()).not.toBe(0);
    await advance(170);
    expect(result.current.shakeY.get()).toBe(0);
  });

  test("focus with a duration reaches the pose after that duration, not before", async () => {
    const { result } = await cam(false);
    const pose: Rect = { x: 900, y: 400, w: 80, h: 60 };
    const c0 = result.current.camera.get();
    const want = focusOn(c0, pose, limits);
    await act(() => result.current.focus(pose, undefined, 1000));
    await advance(500);
    expect(result.current.camera.get()).not.toEqual(want);
    await advance(600);
    expect(result.current.camera.get()).toEqual(want);
  });
});

describe("useGrowth place: the moment's buildings are placed once, on entering the step", () => {
  const entity = Object.values(sceneOf({ n: 6, light: "day", quality: "standard", day: 1 }).layers)
    .flat()
    .find((e) => e.kind === "building" && e.configId === ID);
  assert(entity);
  const draw: MomentDraw = { id: ID, kind: "stage", entity, corners: footprintCorners(entity) };

  test("place is called once with the moment's items, its draws are the moment's during the step, null after", async () => {
    const place = jest.fn((_items: readonly { id: BuildingId; kind: "stage" | "rank" }[]) => [
      draw,
    ]);
    const h = await renderHook(() =>
      useGrowth({ ctx: {}, moment: true, onClaim, focus, shake, place }),
    );
    await act(() => h.result.current.dispatch(claim));
    expect(place).not.toHaveBeenCalled();
    await advance(700 + 100);
    expect(place.mock.calls).toEqual([[[{ id: ID, kind: "stage" }]]]);
    expect(h.result.current.moment?.draws).toEqual([draw]);
    expect(h.result.current.moment?.items).toEqual([{ id: ID, kind: "stage" }]);
    await advance(500);
    expect(h.result.current.moment?.draws).toEqual([draw]);
    expect(place).toHaveBeenCalledTimes(1);
    await advance(500);
    expect(h.result.current.moment).toBeNull();
    expect(place).toHaveBeenCalledTimes(1);
  });
});
