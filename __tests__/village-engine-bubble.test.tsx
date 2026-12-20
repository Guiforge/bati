import "./helpers/gestureRuntime";
import { act, fireEvent, render, renderHook, within } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { AccessibilityInfo, AppState, BackHandler, Dimensions } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";

import {
  SESSION_PANEL_MS,
  sessionPanelTarget,
  takeSessionPanel,
} from "@/components/village/engine/bubble/bubble";
import { useSessionPanel } from "@/components/village/engine/bubble/useSessionPanel";
import type { VillageMap } from "@/components/village/engine/VillageMap";
import { VillageScene } from "@/components/village/VillageScene";
import { jourDe } from "@/components/village/walkers";
import * as crestDb from "@/db/crest";
import * as feedDb from "@/db/milestoneFeed";
import { preferences } from "@/db/preferences";
import { type BuildingCode, buildingDefinitions } from "@/db/schema";
import * as village from "@/db/village";
import type { PickTarget } from "@/src/engine/pick/pick";
import { entityId } from "@/src/engine/scene/ids";
import { bandAt } from "@/src/village/light";
import config from "@/tamagui.config";

/**
 * The bubble: a building's docked panel (tap, or the end of a session), a bottom sheet above 130 %
 * text or in landscape, Back closes it. (The statue has no door since G8L-48: no tap reaches the crest sheet from the map.) Real screen, real bubble;
 * only the map (captured props) and the database are stubs.
 */

let mockParams: { grown?: string } = {};
// Bumped with a rerender: the tab, still mounted, is focused again.
let mockVisit = 0;
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("@/db/adventures", () => ({ listFinishedRunSummaries: jest.fn().mockResolvedValue([]) }));
jest.mock("@/db/completed", () => ({
  getRecentContributingSessions: jest.fn().mockResolvedValue([]),
  getFirstSession: jest.fn().mockResolvedValue(null),
}));
jest.mock("expo-screen-orientation", () => ({
  unlockAsync: jest.fn().mockResolvedValue(undefined),
  lockAsync: jest.fn().mockResolvedValue(undefined),
  OrientationLock: { PORTRAIT_UP: 1 },
}));
jest.mock("expo-router", () => ({
  useFocusEffect: (cb: () => void) => require("react").useEffect(cb, [cb, mockVisit]),
  useIsFocused: () => true,
  usePathname: () => "/village",
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock("@/components/common/FlameFlicker", () => ({ FlameFlicker: () => null }));
let mockReduced = true;
// RITUEL is off under jest (constants/isoPoc.ts): the cases of the level ritual turn it on, the others keep the app's flag as jest sees it.
let mockRituel = false;
jest.mock("@/constants/isoPoc", () =>
  Object.defineProperty({ ...jest.requireActual("@/constants/isoPoc") }, "RITUEL", {
    get: () => mockRituel,
    enumerable: true,
  }),
);
jest.mock("@/hooks/useReducedMotion", () => ({
  ...jest.requireActual("@/hooks/useReducedMotion"),
  useReducedMotion: () => mockReduced,
}));
const mockMapProps: ComponentProps<typeof VillageMap>[] = [];
jest.mock("@/components/village/engine/VillageMap", () => {
  const { View } = require("react-native");
  const React = require("react");
  const Carte = (props: (typeof mockMapProps)[number]) => {
    mockMapProps.push(props);
    return React.createElement(View, { testID: "iso-village" });
  };
  return { VillageMap: Carte };
});

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const portrait = Dimensions.get("window");

function building(code: BuildingCode, level: number): village.VillageBuilding {
  const def = buildingDefinitions[code];
  return {
    code,
    emoji: "",
    tier: def.tier,
    level,
    enName: code,
    frName: code,
    deName: code,
    esName: code,
    ruName: code,
    zhName: code,
    unlockCondition: "",
    relatedMuscle: def.relatedMuscle,
    driver: "muscle",
    metricValue: 300,
    nextTarget: 500,
  };
}

const BEAR: NonNullable<Awaited<ReturnType<typeof crestDb.getCrest>>> = {
  animal: "bear",
  stage: "young",
  manual: false,
  picked: "auto",
  second: null,
  quarters: null,
  revealedIndex: 7,
  evidence: {
    firstEight: { strength: 0, calisthenics: 0, yoga: 0, run: 0, ride: 0 },
    firstEightOrder: [],
    totals: { strength: 0, calisthenics: 0, yoga: 0, run: 0, ride: 0 },
    first: "bear",
    secondFromSessions: null,
    boarQuarters: null,
  },
  longestFlame: 0,
  rings: 0,
  revealedAt: new Date(2020, 0, 1),
};

// These screens read the wall clock for the light and the day: pin it, and run at noon and at 23:30.
describe.each([
  ["noon", 12, 0],
  ["23:30", 23, 30],
])("at %s", (label, h, m) => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date(2026, 5, 21, h, m), advanceTimers: true });
    mockParams = {};
    mockReduced = true;
    mockRituel = false;
    mockMapProps.length = 0;
    jest.spyOn(crestDb, "getCrest").mockResolvedValue(BEAR);
    jest.spyOn(feedDb, "getRecentFeeds").mockResolvedValue({ muscle: {}, style: {}, outing: [] });
    jest.spyOn(village, "getVillageScene").mockResolvedValue({
      tier: 4,
      level: 8,
      title: {
        en: "Champion",
        fr: "Champion",
        de: "Champion",
        es: "Champion",
        ru: "Champion",
        zh: "Champion",
      },
      totalXp: 3180,
      flame: 0,
      streakDays: 0,
      flameChip: { kind: "banked", count: null },
      dominantSport: null,
      buildings: [building("campfire", 4), building("forge", 4)],
    });
    // The forge stands at rank 4 and was claimed at rank 2: it is ready to evolve.
    jest.spyOn(village, "getClaimedStages").mockResolvedValue({ campfire: 4, forge: 2 });
    jest.spyOn(village, "getClaimedBases").mockResolvedValue({});
    jest.spyOn(village, "claimBases").mockResolvedValue({});
    jest.spyOn(village, "claimStage").mockResolvedValue({ campfire: 4, forge: 4 });
    jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
    jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false);
    Dimensions.set({ window: { ...portrait, fontScale: 1 } });
  });
  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
    Dimensions.set({ window: portrait });
  });

  const last = () => mockMapProps.at(-1);
  const tapOn = (code: string): PickTarget => ({
    kind: "building",
    ownerId: entityId("building", code),
  });
  const tree = () => (
    <SafeAreaProvider initialMetrics={METRICS}>
      <TamaguiProvider config={config} defaultTheme="dark">
        <GestureHandlerRootView>
          <VillageScene iso />
        </GestureHandlerRootView>
      </TamaguiProvider>
    </SafeAreaProvider>
  );
  async function renderVillage() {
    const scene = await render(tree());
    await act(async () => {});
    await scene.findByTestId("iso-village");
    return scene;
  }
  /** Hardware Back as the platform sends it: the latest listener first, until one handles it. */
  async function pressBack(spy: jest.SpyInstance) {
    const handlers = spy.mock.calls
      .filter(([name]) => name === "hardwareBackPress")
      .map(([, h]) => h as () => boolean)
      .reverse();
    let handled = false;
    await act(() => {
      for (const h of handlers) if (!handled && h()) handled = true;
    });
    return handled;
  }
  const inSheet = (scene: Awaited<ReturnType<typeof renderVillage>>) =>
    within(scene.getByTestId("iso-bulle-feuille", { includeHiddenElements: true })).queryByTestId(
      "iso-bulle-nom",
      { includeHiddenElements: true },
    );
  const EVOLVE = {
    type: "claimRequested",
    ids: ["forge"],
    stages: ["forge"],
  };

  describe("the bubble on the iso village", () => {
    test("the docked panel's Evolve goes through the claim handler, via the map", async () => {
      const scene = await renderVillage();
      await act(async () => last()?.onTap?.(tapOn("forge")));
      expect((await scene.findByTestId("iso-bulle-nom")).props.accessibilityLabel).toBe(
        "Forge ready to evolve, Rank 4 of 10",
      );
      await fireEvent.press(await scene.findByTestId("village-claim"));
      expect(last()?.growth?.request).toEqual({ ...EVOLVE, via: "map" });
    });

    test("the session panel opens on the ready building 3 s after the map is revealed, once per key", async () => {
      mockReduced = false;
      // The key is spent once per process: a fourth part, which parseGrown ignores, keeps it fresh for each hour.
      mockParams = { grown: `forge:2:3:${label}` };
      jest.useFakeTimers({
        now: new Date(2026, 5, 21, h, m),
        doNotFake: ["nextTick", "queueMicrotask", "setImmediate"],
      });
      const scene = await renderVillage();
      await act(async () => last()?.onReady?.());
      await act(() => jest.advanceTimersByTime(SESSION_PANEL_MS - 1));
      expect(scene.queryByTestId("iso-bulle-nom")).toBeNull();
      await act(() => jest.advanceTimersByTime(1));
      expect((await scene.findByTestId("iso-bulle-nom")).props.accessibilityLabel).toBe(
        "Forge ready to evolve, Rank 4 of 10",
      );
      await scene.unmount();
      const again = await renderVillage();
      await act(() => jest.advanceTimersByTime(SESSION_PANEL_MS + 1000));
      expect(again.queryByTestId("iso-bulle-nom")).toBeNull();
      // The bubble module owns the key: it was taken when the panel opened.
      expect(takeSessionPanel(`forge:2:3:${label}`)).toBe(false);
    });

    test("the session panel stays shut while the drawer is open, and the key is spent", async () => {
      mockReduced = false;
      // The key is spent once per process: a fourth part, which parseGrown ignores, keeps it fresh for each hour.
      mockParams = { grown: `forge:1:2:${label}` };
      jest.useFakeTimers({
        now: new Date(2026, 5, 21, h, m),
        doNotFake: ["nextTick", "queueMicrotask", "setImmediate"],
      });
      const scene = await renderVillage();
      await act(async () => last()?.onReady?.());
      await fireEvent.press(await scene.findByTestId("village-drawer-open"));
      await act(() => jest.advanceTimersByTime(SESSION_PANEL_MS));
      expect(scene.queryByTestId("iso-bulle-nom", { includeHiddenElements: true })).toBeNull();
      expect(takeSessionPanel(`forge:1:2:${label}`)).toBe(false);
    });

    // PR1 R4
    test("the session panel stays shut over the crest sheet", async () => {
      mockReduced = false;
      mockParams = { grown: `forge:1:3:${label}` };
      jest.useFakeTimers({
        now: new Date(2026, 5, 21, h, m),
        doNotFake: ["nextTick", "queueMicrotask", "setImmediate"],
      });
      const scene = await renderVillage();
      await act(async () => last()?.onReady?.());
      await fireEvent.press(await scene.findByTestId("village-crest"));
      await act(() => jest.advanceTimersByTime(SESSION_PANEL_MS));
      expect(scene.queryByTestId("iso-bulle-nom", { includeHiddenElements: true })).toBeNull();
    });

    // The sheet form is the bubble's own bottom sheet, same content, same claim door
    // (docs/architecture/engine/questions/G6-12.md).
    test("text at 131 % gives the bottom sheet, whose Evolve is the same claim", async () => {
      Dimensions.set({ window: { ...portrait, fontScale: 1.31 } });
      const scene = await renderVillage();
      await act(async () => last()?.onTap?.(tapOn("forge")));
      expect(await scene.findByTestId("iso-bulle-nom")).toBeTruthy();
      expect(inSheet(scene)).toBeTruthy();
      expect(scene.queryByTestId("iso-panneau")).toBeNull();
      await fireEvent.press(await scene.findByTestId("village-claim"));
      expect(last()?.growth?.request).toEqual({ ...EVOLVE, via: "map" });
    });

    test("text at 130 % keeps the docked panel", async () => {
      Dimensions.set({ window: { ...portrait, fontScale: 1.3 } });
      const scene = await renderVillage();
      await act(async () => last()?.onTap?.(tapOn("forge")));
      expect(await scene.findByTestId("iso-panneau")).toBeTruthy();
    });

    test("a landscape window gives the sheet at normal text", async () => {
      Dimensions.set({ window: { ...portrait, width: 850, height: 390, fontScale: 1 } });
      const scene = await renderVillage();
      await act(async () => last()?.onTap?.(tapOn("forge")));
      expect(await scene.findByTestId("iso-bulle-nom")).toBeTruthy();
      expect(inSheet(scene)).toBeTruthy();
      expect(scene.queryByTestId("iso-panneau")).toBeNull();
    });

    test("Back closes the sheet, which keeps its building while it slides shut", async () => {
      Dimensions.set({ window: { ...portrait, fontScale: 1.31 } });
      const spy = jest.spyOn(BackHandler, "addEventListener");
      const scene = await renderVillage();
      await act(async () => last()?.onTap?.(tapOn("forge")));
      expect(inSheet(scene)?.props.accessibilityLabel).toBe("Forge ready to evolve, Rank 4 of 10");
      expect(
        scene.getByTestId("village-title", { includeHiddenElements: true }).props
          .accessibilityElementsHidden,
      ).toBe(true);
      expect(await pressBack(spy)).toBe(true);
      // Closed: the title is back, and the sheet sliding down still shows the forge, not a blank.
      expect(
        scene.getByTestId("village-title", { includeHiddenElements: true }).props
          .accessibilityElementsHidden,
      ).toBe(false);
      expect(inSheet(scene)?.props.accessibilityLabel).toBe("Forge ready to evolve, Rank 4 of 10");
    });

    test("Back closes the docked panel and is handled", async () => {
      const spy = jest.spyOn(BackHandler, "addEventListener");
      const scene = await renderVillage();
      await act(async () => last()?.onTap?.(tapOn("forge")));
      expect(await scene.findByTestId("iso-bulle-nom")).toBeTruthy();
      expect(await pressBack(spy)).toBe(true);
      expect(scene.queryByTestId("iso-bulle-nom", { includeHiddenElements: true })).toBeNull();
    });
  });

  // PR1 item 6: the panel opens 3 s after the map is revealed, the ritual's read is done and no level change is due
  describe("the end-of-session panel waits for the map, the ritual's read and the level change", () => {
    const seen = (...ids: string[]) => {
      mockRituel = true;
      jest.spyOn(preferences, "getBigFeastsShown").mockResolvedValue(ids);
      jest.spyOn(preferences, "markBigFeastShown").mockResolvedValue(undefined);
    };
    const arm = (key: string) => {
      mockReduced = false;
      mockParams = { grown: key };
      jest.useFakeTimers({
        now: new Date(2026, 5, 21, h, m),
        doNotFake: ["nextTick", "queueMicrotask", "setImmediate"],
      });
    };
    const advance = (ms: number) => act(() => jest.advanceTimersByTime(ms));
    const open = (scene: Awaited<ReturnType<typeof renderVillage>>) =>
      scene.queryByTestId("iso-bulle-nom");

    test("it stays shut until the map says it is revealed, then opens 3 s later", async () => {
      arm(`forge:2:3:${label}-ready`);
      seen("village-level:4");
      const scene = await renderVillage();
      await advance(15_000);
      expect(open(scene)).toBeNull();
      await act(async () => last()?.onReady?.());
      await advance(2999);
      expect(open(scene)).toBeNull();
      await advance(1);
      expect((await scene.findByTestId("iso-bulle-nom")).props.accessibilityLabel).toBe(
        "Forge ready to evolve, Rank 4 of 10",
      );
    });

    test("it stays shut until the ritual's read is done, then opens 3 s later", async () => {
      arm(`forge:2:3:${label}-read`);
      mockRituel = true;
      let done: (ids: string[]) => void = () => {};
      jest.spyOn(preferences, "getBigFeastsShown").mockReturnValue(
        new Promise<string[]>((resolve) => {
          done = resolve;
        }),
      );
      jest.spyOn(preferences, "markBigFeastShown").mockResolvedValue(undefined);
      const scene = await renderVillage();
      await act(async () => last()?.onReady?.());
      await advance(15_000);
      expect(open(scene)).toBeNull();
      await act(async () => done(["village-level:4"]));
      await advance(2999);
      expect(open(scene)).toBeNull();
      await advance(1);
      expect(await scene.findByTestId("iso-bulle-nom")).toBeTruthy();
    });

    // PR3: a first construction plays on opening; the panel waits for it through `armed`, never through the claim's flags.
    test("a first construction waiting holds it; once its growth is over it opens, 3 s later", async () => {
      arm(`forge:2:3:${label}-arrival`);
      seen("village-level:4");
      jest.spyOn(village, "getVillageScene").mockResolvedValue({
        ...(await village.getVillageScene()),
        buildings: [building("campfire", 4), building("forge", 4), building("farm", 1)],
      });
      jest.spyOn(village, "getNewBuilt").mockResolvedValue(["farm"]);
      jest.spyOn(village, "forgetNewBuilt").mockResolvedValue(undefined);
      jest.spyOn(village, "claimStage").mockResolvedValue({ campfire: 4, forge: 2, farm: 1 });
      const scene = await renderVillage();
      await act(async () => last()?.onReady?.());
      await advance(15_000);
      expect(last()?.growth?.request).toEqual(
        expect.objectContaining({ ids: ["farm"], via: "arrival" }),
      );
      expect(open(scene)).toBeNull();
      await act(async () => last()?.growth?.onClaim([{ id: "farm", moment: "stage" }]));
      await advance(2999);
      expect(open(scene)).toBeNull();
      await advance(1);
      expect((await scene.findByTestId("iso-bulle-nom")).props.accessibilityLabel).toBe(
        "Forge ready to evolve, Rank 4 of 10",
      );
    });

    test("a level change due holds it; once the ritual is over it still opens, 3 s later", async () => {
      arm(`forge:2:3:${label}-level`);
      seen("village-level:3");
      const scene = await renderVillage();
      await act(async () => last()?.onReady?.());
      await advance(15_000);
      expect(last()?.levelChange).toEqual({ from: 3, to: 4 });
      expect(open(scene)).toBeNull();
      await act(async () => last()?.onLevelSeen?.(4));
      expect(last()?.levelChange).toBeNull();
      await advance(2999);
      expect(open(scene)).toBeNull();
      await advance(1);
      expect(await scene.findByTestId("iso-bulle-nom")).toBeTruthy();
    });

    test("reduced motion keeps its 0 ms once the map is revealed and the read is done (guard)", async () => {
      mockReduced = true;
      mockParams = { grown: `forge:2:3:${label}-reduced` };
      jest.useFakeTimers({
        now: new Date(2026, 5, 21, h, m),
        doNotFake: ["nextTick", "queueMicrotask", "setImmediate"],
      });
      seen("village-level:4");
      const scene = await renderVillage();
      await act(async () => last()?.onReady?.());
      await advance(0);
      expect(await scene.findByTestId("iso-bulle-nom")).toBeTruthy();
    });
  });

  // PR1 R2: the tab stays mounted, so a session comes back to the last visit's scene, map and reads until the new scene lands
  describe("the end-of-session panel on a tab already mounted", () => {
    /** A first visit with no session, then the return from one that raised the forge to 5, its scene not read yet. */
    const back = async (key: string, reduced: boolean) => {
      mockReduced = reduced;
      mockRituel = true;
      jest.spyOn(preferences, "getBigFeastsShown").mockResolvedValue(["village-level:4"]);
      jest.spyOn(preferences, "markBigFeastShown").mockResolvedValue(undefined);
      jest.useFakeTimers({
        now: new Date(2026, 5, 21, h, m),
        doNotFake: ["nextTick", "queueMicrotask", "setImmediate"],
      });
      const base = await village.getVillageScene();
      const scene = await renderVillage();
      await act(async () => last()?.onReady?.());
      let land: (level: number) => void = () => {};
      jest.spyOn(village, "getVillageScene").mockReturnValue(
        new Promise((resolve) => {
          land = (level) => resolve({ ...base, buildings: [building("forge", level)] });
        }),
      );
      mockParams = { grown: key };
      mockVisit += 1;
      await act(async () => scene.rerender(tree()));
      return { scene, land: (level: number) => act(async () => land(level)) };
    };
    const open = (scene: Awaited<ReturnType<typeof renderVillage>>) =>
      scene.queryByTestId("iso-bulle-nom");

    test.each([
      ["a load slower than the 3 s", false],
      ["reduced motion's 0 ms", true],
    ])("%s: it waits for the scene that holds the session", async (name, reduced) => {
      const { scene, land } = await back(`forge:4:5:${label}-${name}`, reduced);
      await act(() => jest.advanceTimersByTime(SESSION_PANEL_MS * 2));
      expect(open(scene)).toBeNull();
      await land(5);
      await act(() => jest.advanceTimersByTime(reduced ? 0 : SESSION_PANEL_MS));
      expect((await scene.findByTestId("iso-bulle-nom")).props.accessibilityLabel).toBe(
        "Forge ready to evolve, Rank 5 of 10",
      );
    });

    test("a scene that legitimately reads lower (the session deleted) opens nothing, and a tap still does", async () => {
      const { scene, land } = await back(`forge:4:5:${label}-deleted`, false);
      await land(4);
      await act(() => jest.advanceTimersByTime(SESSION_PANEL_MS * 5));
      expect(open(scene)).toBeNull();
      await act(async () => last()?.onTap?.(tapOn("forge")));
      expect(await scene.findByTestId("iso-bulle-nom")).toBeTruthy();
    });
  });

  // PR1 item 7: `paused` is true when the drawer is open and nothing plays; `focused` is the tab's alone
  describe("the clock under the drawer", () => {
    const life = () => last()?.life;
    const seen = (...ids: string[]) => {
      mockRituel = true;
      jest.spyOn(preferences, "getBigFeastsShown").mockResolvedValue(ids);
      jest.spyOn(preferences, "markBigFeastShown").mockResolvedValue(undefined);
    };

    test("an open drawer pauses the clock and closing it resumes it", async () => {
      seen("village-level:4");
      // the spy comes before the drawer opens: its back handler registers at the opening
      const back = jest.spyOn(BackHandler, "addEventListener");
      const scene = await renderVillage();
      expect(life()?.paused).toBe(false);
      await fireEvent.press(await scene.findByTestId("village-drawer-open"));
      expect(life()?.paused).toBe(true);
      await pressBack(back);
      expect(life()?.paused).toBe(false);
    });

    test("an open drawer never touches `focused`: the tab's focus alone drives it (guard)", async () => {
      seen("village-level:4");
      const scene = await renderVillage();
      expect(life()?.focused).toBe(true);
      await fireEvent.press(await scene.findByTestId("village-drawer-open"));
      expect(life()?.focused).toBe(true);
    });

    test("a growth in flight keeps it running under the drawer", async () => {
      seen("village-level:4");
      const back = jest.spyOn(BackHandler, "addEventListener");
      const scene = await renderVillage();
      await fireEvent.press(await scene.findByTestId("village-drawer-open"));
      expect(life()?.paused).toBe(true);
      await pressBack(back);
      await act(async () => last()?.onTap?.(tapOn("forge")));
      await fireEvent.press(await scene.findByTestId("village-claim"));
      expect(last()?.growth?.request).toEqual({ ...EVOLVE, via: "map" });
      await fireEvent.press(await scene.findByTestId("village-drawer-open"));
      expect(life()?.paused).toBe(false);
    });

    test("a level ritual due keeps it running under the drawer; once played, it pauses", async () => {
      seen("village-level:3");
      const scene = await renderVillage();
      expect(last()?.levelChange).toEqual({ from: 3, to: 4 });
      await fireEvent.press(await scene.findByTestId("village-drawer-open"));
      expect(life()?.paused).toBe(false);
      await act(async () => last()?.onLevelSeen?.(4));
      expect(life()?.paused).toBe(true);
    });
  });

  // PR1 item 8: the village re-renders at the next band edge and on the return to the app, and re-reads the opened day.
  // The edges are read off bandAt, not copied: the tests find them by probing the hours.
  if (label === "noon") {
    describe("the light follows the clock while the screen stays on", () => {
      const at = (hour: number, minute = 0, day = 21) => new Date(2026, 5, day, hour, minute);
      const band = (d: Date) => bandAt(d, { dayOnly: false });
      const hours = Array.from({ length: 24 }, (_, i) => i);
      const edges = hours.filter((hr) => band(at(hr)) !== band(new Date(at(hr).getTime() - 1000)));
      const fake = (now: Date) =>
        jest.useFakeTimers({ now, doNotFake: ["nextTick", "queueMicrotask", "setImmediate"] });
      const listeners: ((s: string) => void)[] = [];
      beforeEach(() => {
        listeners.length = 0;
        jest.spyOn(AppState, "addEventListener").mockImplementation(((_t: string, l: never) => {
          listeners.push(l);
          return { remove: jest.fn() };
        }) as never);
      });

      test("there are band edges to find in the day (guard on the probe)", () => {
        expect(edges.length).toBeGreaterThanOrEqual(2);
      });

      test.each(edges)(
        "the map's band changes at the edge of %i:00 with nobody touching it",
        async (hr) => {
          const start = new Date(at(hr).getTime() - 30_000);
          fake(start);
          const scene = await renderVillage();
          expect(last()?.input.band).toBe(band(start));
          await act(() => jest.advanceTimersByTime(31_000));
          expect(band(at(hr))).not.toBe(band(start));
          expect(last()?.input.band).toBe(band(at(hr)));
          expect(last()?.input.light).toBe(band(at(hr)) === "night" ? "night" : "day");
          await scene.unmount();
        },
      );

      test("the timer re-arms after it fires: two edges passed, the band turns twice", async () => {
        const [first = 0, second = 0] = edges;
        fake(new Date(at(first).getTime() - 30_000));
        await renderVillage();
        const seen = [last()?.input.band];
        await act(() => jest.advanceTimersByTime(31_000));
        seen.push(last()?.input.band);
        await act(() => jest.advanceTimersByTime((second - first) * 3_600_000));
        seen.push(last()?.input.band);
        expect(seen).toEqual([band(at(first - 1)), band(at(first)), band(at(second))]);
        expect(seen[1]).not.toBe(seen[0]);
        expect(seen[2]).not.toBe(seen[1]);
      });

      test("coming back to the app re-arms the timer: the next edge still turns the light", async () => {
        const edge = edges.find((hr) => hr > 12) ?? 0;
        fake(at(12));
        await renderVillage();
        await act(() => {
          for (const l of listeners) l("background");
        });
        // the phone slept: the wall clock moved on, the timer armed at noon did not
        jest.setSystemTime(new Date(at(edge).getTime() - 600_000));
        await act(() => {
          for (const l of listeners) l("active");
        });
        expect(last()?.input.band).toBe(band(at(edge - 1)));
        await act(() => jest.advanceTimersByTime(601_000));
        expect(last()?.input.band).toBe(band(at(edge)));
        expect(band(at(edge))).not.toBe(band(at(edge - 1)));
      });

      test("coming back to the app re-reads the band, with no timer firing", async () => {
        fake(at(12));
        const far = hours.find((hr) => band(at(hr)) !== band(at(12))) ?? 12;
        await renderVillage();
        expect(last()?.input.band).toBe(band(at(12)));
        jest.setSystemTime(at(far));
        await act(() => {
          for (const l of listeners) l("active");
        });
        expect(last()?.input.band).toBe(band(at(far)));
      });

      test("the day the map was opened with is re-read at the same moment", async () => {
        fake(at(22));
        await renderVillage();
        const opened = last()?.input.day;
        expect(opened).toBe(jourDe(Date.now(), new Date().getTimezoneOffset()));
        // the next band edge after 22:00 is the next morning's: the day has turned by then
        await act(() => jest.advanceTimersByTime(10 * 3_600_000));
        expect(last()?.input.day).toBe(jourDe(Date.now(), new Date().getTimezoneOffset()));
        expect(last()?.input.day).not.toBe(opened);
      });

      test("the timer to the next edge is armed, and cleared when the screen unmounts", async () => {
        fake(at(12));
        const set = jest.spyOn(globalThis, "setTimeout");
        const clear = jest.spyOn(globalThis, "clearTimeout");
        const scene = await renderVillage();
        // a minute or more away: the nearest edge is hours off, nothing else here waits that long
        const armed = set.mock.results.flatMap((r, i) =>
          (set.mock.calls[i]?.[1] ?? 0) >= 60_000 ? [r.value] : [],
        );
        expect(armed.length).toBeGreaterThan(0);
        await scene.unmount();
        for (const id of armed) expect(clear).toHaveBeenCalledWith(id);
      });
    });
  }
});

describe("the session panel's timer", () => {
  const open = jest.fn();
  const props = (over: Partial<Parameters<typeof useSessionPanel>[0]> = {}) => ({
    armed: true,
    sessionKey: "timer-rearm",
    reducedMotion: false,
    ready: ["forge"] as BuildingCode[],
    risen: new Set<BuildingCode>(),
    free: true,
    open,
    ...over,
  });
  beforeEach(() => {
    jest.useFakeTimers();
    open.mockClear();
  });
  afterEach(() => jest.useRealTimers());

  test("armed again after being lost, the whole delay starts over (guard)", async () => {
    const h = await renderHook((p: ReturnType<typeof props>) => useSessionPanel(p), {
      initialProps: props(),
    });
    await act(() => jest.advanceTimersByTime(SESSION_PANEL_MS - 1000));
    await h.rerender(props({ armed: false }));
    await act(() => jest.advanceTimersByTime(SESSION_PANEL_MS * 2));
    expect(open).not.toHaveBeenCalled();
    await h.rerender(props({ armed: true }));
    await act(() => jest.advanceTimersByTime(SESSION_PANEL_MS - 1));
    expect(open).not.toHaveBeenCalled();
    await act(() => jest.advanceTimersByTime(1));
    expect(open).toHaveBeenCalledWith("forge");
    expect(open).toHaveBeenCalledTimes(1);
  });

  test("reduced motion opens with no delay (guard)", async () => {
    await renderHook(() =>
      useSessionPanel(props({ sessionKey: "timer-reduced", reducedMotion: true })),
    );
    await act(() => jest.advanceTimersByTime(0));
    expect(open).toHaveBeenCalledWith("forge");
  });
});

describe("the bubble's rules", () => {
  // PR1 item 6: the brief fixes the delay at 3 s (it was 10 s)
  test("the session panel waits 3 s after it is armed", () => {
    expect(SESSION_PANEL_MS).toBe(3000);
  });

  test("a session key opens the panel once, whatever the order of keys", () => {
    expect([
      takeSessionPanel("a"),
      takeSessionPanel("b"),
      takeSessionPanel("a"),
      takeSessionPanel(undefined),
      takeSessionPanel(""),
    ]).toEqual([true, true, false, false, false]);
  });

  test("the session panel targets the first ready building this session raised, else the first ready", () => {
    expect(sessionPanelTarget(["farm", "forge"], new Set<BuildingCode>(["forge"]))).toBe("forge");
    expect(sessionPanelTarget(["farm", "forge"], new Set<BuildingCode>())).toBe("farm");
    expect(sessionPanelTarget([], new Set<BuildingCode>(["forge"]))).toBeUndefined();
  });
});
