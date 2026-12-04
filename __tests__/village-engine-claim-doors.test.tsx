import "./helpers/gestureRuntime";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, PixelRatio } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";

import { VillageScene } from "@/components/village/VillageScene";
import * as crestDb from "@/db/crest";
import * as feedDb from "@/db/milestoneFeed";
import { type BuildingCode, buildingDefinitions } from "@/db/schema";
import * as village from "@/db/village";
import { i18n } from "@/i18n";
import { captionMs } from "@/src/village/growth";
import config from "@/tamagui.config";
import en from "../locales/en.json";

/**
 * One claim handler behind every door (AGENTS.md: a second door to an action goes through the
 * first door's handler). The real screen and the real map run; only the database is a stub, and the
 * assertions read what was written (claimStage, claimBases) and what was announced.
 *
 * The building sheet (VillageDetailSheet) is not a door on the iso page: its `ready` set and its
 * `onClaim` stay wired, but nothing opens it there (a statue opens the crest sheet, a building the
 * bubble), so it has no case here.
 */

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
  useLocalSearchParams: () => ({}),
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock("@/components/common/FlameFlicker", () => ({ FlameFlicker: () => null }));
jest.mock("@/src/sounds", () => ({ ...jest.requireActual("@/src/sounds"), playHit: jest.fn() }));
// The drawer's `open` as the screen last rendered it: the Sheet stays mounted while it slides shut.
const mockDrawerOpen: boolean[] = [];
jest.mock("@/components/village/VillageDrawer", () => {
  const actual = jest.requireActual("@/components/village/VillageDrawer");
  const { createElement } = require("react");
  return {
    ...actual,
    VillageDrawer: (props: { open: boolean }) => {
      mockDrawerOpen.push(props.open);
      return createElement(actual.VillageDrawer, props);
    },
  };
});
let mockReduced = true;
jest.mock("@/hooks/useReducedMotion", () => ({
  ...jest.requireActual("@/hooks/useReducedMotion"),
  useReducedMotion: () => mockReduced,
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

// Every building the village lists, as the real scene does: the map needs them all.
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
    metricValue: 0,
    nextTarget: null,
  };
}
const LEVELS: Partial<Record<BuildingCode, number>> = { campfire: 4, forge: 4, farm: 4 };
// Claimed at rank 2: the forge and the farm are ready to evolve, the campfire is as claimed.
const CLAIMED: village.ClaimedStages = { campfire: 4, forge: 2, farm: 2 };
const FORGE = [{ code: "forge", level: 4 }];
const FORGE_BASES = [{ code: "forge", base: 0 }];

const said = (id: string) =>
  i18n.t("village.evolve_done", { name: i18n.t(`village.buildings.${id}`) });

let write: jest.SpyInstance;
let bases: jest.SpyInstance;
let announce: jest.SpyInstance;

// These screens read the wall clock for the light and the day: pin it, and run at noon and at 23:30.
describe.each([
  ["noon", 12, 0],
  ["23:30", 23, 30],
])("at %s", (_label, h, m) => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date(2026, 5, 21, h, m), advanceTimers: true });
    mockDrawerOpen.length = 0;
    mockReduced = true;
    jest.spyOn(crestDb, "getCrest").mockResolvedValue(null);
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
      buildings: (Object.keys(buildingDefinitions) as BuildingCode[]).map((c) =>
        building(c, LEVELS[c] ?? 0),
      ),
    });
    jest.spyOn(village, "getClaimedStages").mockResolvedValue(CLAIMED);
    jest.spyOn(village, "getClaimedBases").mockResolvedValue({});
    write = jest.spyOn(village, "claimStage").mockResolvedValue({ ...CLAIMED, forge: 4, farm: 4 });
    bases = jest.spyOn(village, "claimBases").mockResolvedValue({});
    announce = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => {});
    // RN's jest setup already mocks it: spyOn returns that mock, whose calls restoreAllMocks never clears.
    announce.mockClear();
    jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false);
  });
  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  async function renderVillage() {
    const scene = await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <TamaguiProvider config={config} defaultTheme="dark">
          <GestureHandlerRootView>
            <VillageScene iso />
          </GestureHandlerRootView>
        </TamaguiProvider>
      </SafeAreaProvider>,
    );
    // The reader's state and the claimed stages are read after the first frame.
    await act(async () => {});
    return scene;
  }
  type Village = Awaited<ReturnType<typeof renderVillage>>;
  const openDrawer = async (scene: Village) => {
    await fireEvent.press(await scene.findByTestId("village-drawer-open"));
    await scene.findByTestId("village-tier");
  };
  const evolveRow = async (scene: Village, label: string) => {
    const row = await scene.findByLabelText(label);
    expect(row.props.accessibilityActions).toEqual([{ name: "evolve", label: "Evolve" }]);
    await fireEvent(row, "accessibilityAction", { nativeEvent: { actionName: "evolve" } });
  };
  const FORGE_ROW = "Forge ready to evolve, rank 4";
  const FARM_ROW = "Farm ready to evolve, rank 4";

  describe("the claim doors, iso page, reduced motion", () => {
    test("the bubble's Evolve, opened from a drawer row, writes the forge's stage and base", async () => {
      const scene = await renderVillage();
      await openDrawer(scene);
      await fireEvent.press(await scene.findByLabelText(FORGE_ROW));
      // The row opened the bubble on its building through the tap handler: state, not navigation.
      expect((await scene.findByTestId("iso-bulle-nom")).props.accessibilityLabel).toBe(
        "Forge ready to evolve, Rank 4 of 10",
      );
      await fireEvent.press(await scene.findByTestId("village-claim"));
      await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
      expect(write.mock.calls).toEqual([[FORGE]]);
      expect(bases.mock.calls).toEqual([[FORGE_BASES]]);
      expect(announce.mock.calls).toEqual([[said("forge")]]);
    });

    test("the row's TalkBack Evolve action writes the same items as the bubble", async () => {
      const scene = await renderVillage();
      await openDrawer(scene);
      await evolveRow(scene, FORGE_ROW);
      await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
      expect(write.mock.calls).toEqual([[FORGE]]);
      expect(bases.mock.calls).toEqual([[FORGE_BASES]]);
      expect(announce.mock.calls).toEqual([[said("forge")]]);
    });

    test("claim all writes the forge's items and the farm's in one write, with one announcement", async () => {
      const scene = await renderVillage();
      await openDrawer(scene);
      await fireEvent.press(await scene.findByTestId("village-claim-all"));
      await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
      expect(write.mock.calls).toEqual([
        [
          [
            { code: "forge", level: 4 },
            { code: "farm", level: 4 },
          ],
        ],
      ]);
      expect(bases.mock.calls).toEqual([
        [
          [
            { code: "forge", base: 0 },
            { code: "farm", base: 0 },
          ],
        ],
      ]);
      expect(announce.mock.calls).toEqual([[i18n.t("village.evolve_done_all")]]);
    });

    test("a drawer row opens the bubble on its building, anchorless, and closes the drawer", async () => {
      const scene = await renderVillage();
      await openDrawer(scene);
      expect(mockDrawerOpen.at(-1)).toBe(true);
      await fireEvent.press(await scene.findByLabelText(FARM_ROW));
      expect((await scene.findByTestId("iso-bulle-nom")).props.accessibilityLabel).toBe(
        "Farm ready to evolve, Rank 4 of 10",
      );
      // The drawer stays mounted to slide shut: what it was last told is closed.
      expect(mockDrawerOpen.at(-1)).toBe(false);
      expect(scene.queryByTestId("village-detail")).toBeNull();
      expect(scene.queryByTestId("iso-halo", { includeHiddenElements: true })).toBeNull();
      // The bubble's Evolve is for the building it shows, not for the forge.
      await fireEvent.press(await scene.findByTestId("village-claim"));
      await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
      expect(write.mock.calls).toEqual([[[{ code: "farm", level: 4 }]]]);
    });
  });

  describe("the claim doors, TalkBack on", () => {
    test("the list action announces exactly once, the growth is not played", async () => {
      mockReduced = false;
      jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(true);
      const scene = await renderVillage();
      await openDrawer(scene);
      await evolveRow(scene, FORGE_ROW);
      await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
      expect(announce.mock.calls).toEqual([[said("forge")]]);
      expect(write.mock.calls).toEqual([[FORGE]]);
      expect(bases.mock.calls).toEqual([[FORGE_BASES]]);
    });
  });

  describe("a claim in flight", () => {
    // Motion on, no reader: the growth plays, so the request is sent and onClaim has not been called.
    // The forge rises rank 2 to 4 (rough to solid): camera 120 + site 580 (growth.ts GLIDE_MS 700),
    // the 1 000 ms stage moment, the hold of the forge's solid line (captionMs at the screen's font
    // scale), the 1 000 ms pulse. The line is the real English one, the language of this suite.
    const FORGE_LINE = en.village.iso.legende.forge.solid;
    const WHOLE = 700 + 1000 + captionMs(FORGE_LINE.length, PixelRatio.getFontScale()) + 1000;
    // SPEC Growth: the caption is the hold, so the write waits for it (VillageScene wires the lengths).
    test("a second claim writes nothing extra, and the first writes once, when the growth ends", async () => {
      mockReduced = false;
      // The write answers what it wrote: the forge only, so the farm stays unclaimed.
      write.mockResolvedValue({ ...CLAIMED, forge: 4 });
      const scene = await renderVillage();
      jest.useFakeTimers({
        now: new Date(2026, 5, 21, h, m),
        doNotFake: ["nextTick", "queueMicrotask", "setImmediate"],
      });
      await openDrawer(scene);
      await evolveRow(scene, FORGE_ROW);
      expect(write).not.toHaveBeenCalled();
      await act(() => jest.advanceTimersByTime(300));
      await openDrawer(scene);
      await evolveRow(scene, FARM_ROW);
      // 100 ms before the end of the pulse: still playing, nothing written.
      await act(() => jest.advanceTimersByTime(WHOLE - 300 - 100));
      expect(write).not.toHaveBeenCalled();
      await act(() => jest.advanceTimersByTime(100 + 500));
      await waitFor(() => expect(write).toHaveBeenCalled());
      expect(write.mock.calls).toEqual([[FORGE]]);
      expect(bases.mock.calls).toEqual([[FORGE_BASES]]);
      // Its moment played on screen, so nothing is spoken (SPEC Growth: announce only what no moment showed).
      expect(announce.mock.calls).toEqual([]);
      // The farm was never claimed: its row still says it is ready.
      await openDrawer(scene);
      expect(await scene.findByLabelText(FARM_ROW)).toBeTruthy();
    });

    test("unmounted mid-growth, the claim is written once, through the map's onClaim", async () => {
      mockReduced = false;
      write.mockResolvedValue({ ...CLAIMED, forge: 4 });
      const scene = await renderVillage();
      jest.useFakeTimers({
        now: new Date(2026, 5, 21, h, m),
        doNotFake: ["nextTick", "queueMicrotask", "setImmediate"],
      });
      await openDrawer(scene);
      await evolveRow(scene, FORGE_ROW);
      await act(() => jest.advanceTimersByTime(300));
      expect(write).not.toHaveBeenCalled();
      await scene.unmount();
      await waitFor(() => expect(write).toHaveBeenCalled());
      expect(write.mock.calls).toEqual([[FORGE]]);
      expect(bases.mock.calls).toEqual([[FORGE_BASES]]);
    });
  });
});
