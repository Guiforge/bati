import "./helpers/gestureRuntime";
import { act, fireEvent, render, within } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { AccessibilityInfo, BackHandler, Dimensions } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";

import {
  SESSION_PANEL_MS,
  sessionPanelTarget,
  takeSessionPanel,
} from "@/components/village/engine/bubble/bubble";
import type { VillageMap } from "@/components/village/engine/VillageMap";
import { VillageScene } from "@/components/village/VillageScene";
import * as crestDb from "@/db/crest";
import * as feedDb from "@/db/milestoneFeed";
import { type BuildingCode, buildingDefinitions } from "@/db/schema";
import * as village from "@/db/village";
import type { PickTarget } from "@/src/engine/pick/pick";
import { entityId } from "@/src/engine/scene/ids";
import config from "@/tamagui.config";

/**
 * The bubble: a building's docked panel (tap, or the end of a session), a bottom sheet above 130 %
 * text or in landscape, Back closes it, the statue opens the crest sheet. Real screen, real bubble;
 * only the map (captured props) and the database are stubs.
 */

let mockParams: { grown?: string } = {};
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
  useFocusEffect: (cb: () => void) => require("react").useEffect(cb, [cb]),
  useIsFocused: () => true,
  usePathname: () => "/village",
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock("@/components/common/FlameFlicker", () => ({ FlameFlicker: () => null }));
let mockReduced = true;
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
  const tree = (
    <SafeAreaProvider initialMetrics={METRICS}>
      <TamaguiProvider config={config} defaultTheme="dark">
        <GestureHandlerRootView>
          <VillageScene iso />
        </GestureHandlerRootView>
      </TamaguiProvider>
    </SafeAreaProvider>
  );
  async function renderVillage() {
    const scene = await render(tree);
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
        "Forge ready to evolve, rank 4",
      );
      await fireEvent.press(await scene.findByTestId("village-claim"));
      expect(last()?.growth?.request).toEqual({ ...EVOLVE, via: "map" });
    });

    test("the session panel opens on the ready building after 10 s, once per key", async () => {
      mockReduced = false;
      // The key is spent once per process: a fourth part, which parseGrown ignores, keeps it fresh for each hour.
      mockParams = { grown: `forge:2:3:${label}` };
      jest.useFakeTimers({
        now: new Date(2026, 5, 21, h, m),
        doNotFake: ["nextTick", "queueMicrotask", "setImmediate"],
      });
      const scene = await renderVillage();
      await act(() => jest.advanceTimersByTime(SESSION_PANEL_MS - 1));
      expect(scene.queryByTestId("iso-bulle-nom")).toBeNull();
      await act(() => jest.advanceTimersByTime(1));
      expect((await scene.findByTestId("iso-bulle-nom")).props.accessibilityLabel).toBe(
        "Forge ready to evolve, rank 4",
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
      await fireEvent.press(await scene.findByTestId("village-drawer-open"));
      await act(() => jest.advanceTimersByTime(SESSION_PANEL_MS));
      expect(scene.queryByTestId("iso-bulle-nom", { includeHiddenElements: true })).toBeNull();
      expect(takeSessionPanel(`forge:1:2:${label}`)).toBe(false);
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
      expect(inSheet(scene)?.props.accessibilityLabel).toBe("Forge ready to evolve, rank 4");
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
      expect(inSheet(scene)?.props.accessibilityLabel).toBe("Forge ready to evolve, rank 4");
    });

    test("Back closes the docked panel and is handled", async () => {
      const spy = jest.spyOn(BackHandler, "addEventListener");
      const scene = await renderVillage();
      await act(async () => last()?.onTap?.(tapOn("forge")));
      expect(await scene.findByTestId("iso-bulle-nom")).toBeTruthy();
      expect(await pressBack(spy)).toBe(true);
      expect(scene.queryByTestId("iso-bulle-nom", { includeHiddenElements: true })).toBeNull();
    });

    test("a tap on the statue opens the crest sheet", async () => {
      const scene = await renderVillage();
      await act(async () =>
        last()?.onTap?.({ kind: "statue", ownerId: entityId("statue", "crest") }),
      );
      expect(await scene.findByText("Why the Bear?")).toBeTruthy();
    });
  });
});

describe("the bubble's rules", () => {
  test("a session key opens the panel once, whatever the order of keys", () => {
    expect(SESSION_PANEL_MS).toBe(10_000);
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
