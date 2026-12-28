import "./helpers/gestureRuntime";
import assert from "node:assert/strict";
import { cleanup, fireEvent, render, screen } from "@testing-library/react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";
import { VillageMap } from "@/components/village/engine/VillageMap";
import { VillageScene } from "@/components/village/VillageScene";
import * as crestDb from "@/db/crest";
import * as feedDb from "@/db/milestoneFeed";
import { type BuildingCode, buildingDefinitions } from "@/db/schema";
import * as village from "@/db/village";
import * as years from "@/db/villageYears";
import config from "@/tamagui.config";
import { villageInput } from "@/tools/engine/scene-cmd";

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
// The stored quality level is read on mount: no stored level, the default applies.
jest.mock("@/db/preferences", () => ({
  ...jest.requireActual("@/db/preferences"),
  getVillageQualityLevel: jest.fn().mockResolvedValue(null),
  setVillageQualityLevel: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("@/db/changeVersion", () => ({ getChangeVersion: () => Promise.resolve("1|today") }));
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
jest.mock("@/hooks/useReducedMotion", () => ({
  ...jest.requireActual("@/hooks/useReducedMotion"),
  useReducedMotion: () => true,
}));

type Node = NonNullable<typeof screen.root>;
// from the renderer's container, so a sibling or a portal outside village-map is found too
const hosts = () =>
  screen.container
    .queryAll(() => true, { includeSelf: true })
    .filter((n) => n !== screen.container);
const isImage = (n: Node) => n.type === "ViewManagerAdapter_ExpoImage" || n.type === "Image";
const isSvg = (n: Node) => String(n.type).startsWith("RNSVG");
const isLayer = (n: Node) => String(n.props.testID).startsWith("layer-");
// Android's rule; iOS's accessibilityElementsHidden is read in the root-props test alone
const hides = (n: Node) => n.props.importantForAccessibility === "no-hide-descendants";
const under = (n: Node, pred: (a: Node) => boolean) => {
  for (let a = n.parent; a; a = a.parent) if (pred(a)) return true;
  return false;
};
const isMap = (n: Node) => n.props.testID === "village-map";
const mapHosts = () => hosts().filter((n) => !isMap(n) && under(n, isMap));

describe("the map's hidden root reaches Android", () => {
  test("level 12: the outermost host is village-map, hidden and not collapsable", async () => {
    await render(<VillageMap input={villageInput(12, "night", null, "rich", 1)} />);
    assert(screen.root);
    expect(screen.root.props.testID).toBe("village-map");
    expect(screen.root.props).toMatchObject({
      importantForAccessibility: "no-hide-descendants",
      accessibilityElementsHidden: true,
      collapsable: false,
    });
  });

  test("level 12: every host the map renders sits under the one hidden root", async () => {
    await render(<VillageMap input={villageInput(12, "night", null, "rich", 1)} />);
    const all = hosts();
    const [root, ...rest] = all;
    assert(root);
    expect(isMap(root)).toBe(true);
    // everything but the root is under it, animated hosts without a testID included
    for (const n of rest) expect(under(n, (a) => a === root)).toBe(true);
    // and no other host claims to be a hidden root
    expect(all.filter(hides).map((n) => n.props.testID)).toEqual(["village-map"]);
    // pinned, so a change in how many images or svg groups the map mounts is seen; a bake that
    // folds views into the ground moves them on purpose: re-pin after reading the delta
    // wave 5: 262 before; G8L-11b's woods in stands (17 forest pieces fewer), G8L-18b's two skirt pieces fewer, G8L-21's 7 props
    // G8L-26: 250 -> 247, the final layout
    // G8L-33 and wave 18: the props, skirt pieces and districts are parked and the forest starts at 13: 247 -> 179
    // 2026-12-04: 179 -> 181, measured after the Dec 1 to 3 lots (not bisected); every host still under the root
    // 2026-12-04: 181 -> 185, the four villagers placements now relocates instead of dropping (twelve at level 12)
    // 2026-12-21: 185 -> 186, the golden mill's turning sails image, PR #346
    // 2026-12-27: 186 -> 185, the campfire's stoker rig left (one image)
    expect(rest.filter(isImage).length).toBe(185); // G8L-14: + 3 skirt pieces of the moved buildings (the static order went 173 to 176 for the same reason); G8-04: the painted ground, forest and decor are on (was 109, G7-15: + 21 skirt patch images); + 10 growth pieces
    // G8L-06: 7 night pools of 5 svg hosts each (Svg, Defs, RadialGradient, 2 Stops) went into the skirts: 118 -> 83
    // wave 5: 83 to 77, G8L-18b's portrait layout (pathViews 56 to 53 at level 12 night, one shaded tile fewer)
    // G8L-26: 77 -> 81 on the final layout (more shaded ground tiles)
    // G8L-93: the rank coins' tick arcs and night rims are Svgs, one set per ranked building: 81 -> 286
    // 2026-12-04: 286 -> 281, the 5 path views the level 12 night lost with the art lots (pathViews 150 -> 145)
    // V01 (2026-12-27): 281 -> 205, the 8 flat shadow tiles: an Svg, a Defs and a ClipPath each, 52 paths and groups
    expect(rest.filter(isSvg).length).toBe(205);
    expect(rest.filter(isLayer).length).toBe(8);
  });
});

const row = (code: BuildingCode, level: number): village.VillageBuilding => {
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
    driver: "tier",
    metricValue: 0,
    nextTarget: null,
  };
};
const title = {
  en: "Champion",
  fr: "Champion",
  de: "Champion",
  es: "Champion",
  ru: "Champion",
  zh: "Champion",
};
const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
// A focus stop, approximating TalkBack (the pinned counts are a change detector): a host
// that is accessible (an unset flag counts when it is labelled, roled or a Text), not marked
// accessible={false}, and not inside an accessible or button ancestor, whose texts are read with it.
const stops = () =>
  hosts().filter(
    (n) =>
      !hides(n) &&
      !under(n, hides) &&
      n.props.accessible !== false &&
      (n.props.accessible === true ||
        Boolean(n.props.accessibilityLabel) ||
        Boolean(n.props.accessibilityRole) ||
        n.type === "Text") &&
      !under(n, (a) => a.props.accessible === true || a.props.accessibilityRole === "button"),
  );
const buttons = (nodes: Node[]) =>
  nodes
    .filter((n) => n.props.accessibilityRole === "button")
    .map((n) => n.props.accessibilityLabel);

// the day's counts and the night's, measured; a range would hide a drift
const HOST_COUNTS = {
  // G8L-14: images 139 to 138, measured after the windmill, hall and archery range moved and two layout trees left
  // wave 5: images 138 to 124 at level 8, G8L-11b's woods in stands, G8L-18b's layout and G8L-21's two stalls
  // wave 6: images 124 to 153 at level 8, the living village's rig parts, smoke and flame sheets, torches
  // G8L-26: 153 -> 157 on the final layout
  // 2026-12-04: 61 -> 62 at noon and 23:30, measured after the Dec 1 to 3 lots (not bisected); the walk rule held.
  // svg 39 -> 57 at noon: the tab's day is a misty one since 0726a34d1, three mist patches of 6 svg hosts each
  // V01 (2026-12-27): 57 -> 35 and 30 -> 8, the flat shadow tiles' svg hosts, baked in the skirts
  noon: { images: 62, svg: 35, layers: 8, stops: 6, openStops: 24 },
  // G8L-06: the level 8 night's one code pool (5 svg hosts) is baked into its skirt: 27 -> 22
  "23:30": { images: 62, svg: 8, layers: 8, stops: 6, openStops: 24 },
};
describe.each([
  ["noon", 12, 0],
  ["23:30", 23, 30],
] as const)(
  "the mounted Village tab at %s, its accessible hosts outside a hidden root",
  (name, h, m) => {
    const want = HOST_COUNTS[name];
    let errors: jest.SpyInstance;
    beforeEach(async () => {
      // the tab reads the wall clock for its light; each hour has its own measured counts
      jest.useFakeTimers({
        now: new Date(2026, 10, 9, h, m),
        doNotFake: ["nextTick", "queueMicrotask", "setImmediate"],
      });
      jest.spyOn(crestDb, "getCrest").mockResolvedValue(null);
      jest.spyOn(feedDb, "getRecentFeeds").mockResolvedValue({ muscle: {}, style: {}, outing: [] });
      jest.spyOn(village, "getClaimedStages").mockResolvedValue({});
      jest.spyOn(village, "getClaimedBases").mockResolvedValue({});
      jest.spyOn(village, "claimBases").mockResolvedValue({});
      jest.spyOn(village, "claimStage").mockResolvedValue({});
      // the tab reads and writes the kept gags too (useGagKept): db/client is a stub here, like for the claims
      jest.spyOn(village, "getGagKept").mockResolvedValue(null);
      jest.spyOn(village, "writeGagKeptOnce").mockResolvedValue(true);
      jest
        .spyOn(years, "loadVillageYears")
        .mockResolvedValue({ years: { stones: [], banners: [], ages: [] }, names: new Map() });
      errors = jest.spyOn(console, "error").mockImplementation(() => {});
      jest.spyOn(village, "getVillageScene").mockResolvedValue({
        tier: 4,
        level: 8,
        title,
        totalXp: 3180,
        flame: 0,
        streakDays: 0,
        flameChip: { kind: "banked", count: null },
        dominantSport: null,
        buildings: [row("campfire", 2), row("forge", 2)],
      });
      await render(
        <SafeAreaProvider initialMetrics={metrics}>
          <TamaguiProvider config={config} defaultTheme="dark">
            <GestureHandlerRootView>
              <VillageScene iso />
            </GestureHandlerRootView>
          </TamaguiProvider>
        </SafeAreaProvider>,
      );
      await screen.findByTestId("village-drawer-open", { hidden: true });
    });
    afterEach(async () => {
      await cleanup();
      // after the unmount, so an effect of the tree never meets a restored real function
      try {
        expect(errors.mock.calls).toEqual([]);
      } finally {
        jest.restoreAllMocks();
        jest.useRealTimers();
      }
    });

    test("the real map is mounted, its root hidden and kept from flattening", () => {
      const [map, ...more] = hosts().filter((n) => n.props.testID === "village-map");
      assert(map);
      expect(more).toEqual([]);
      expect(map.props).toMatchObject({
        importantForAccessibility: "no-hide-descendants",
        accessibilityElementsHidden: true,
        collapsable: false,
      });
    });

    test("none of the map's hosts (svg, image, animated, layer-*) is in the walk", () => {
      const inMap = mapHosts();
      // pinned like the level 12 counts: the tab mounts a level 8 village
      // 157 -> 61 at level 8: the parked decor, skirt pieces and districts, and no forest before 13
      expect(inMap.filter(isImage).length).toBe(want.images); // G7-15: + 2 skirt patch images
      // svg 34 -> 39 at noon and 22 -> 30 at 23:30: the rank coins' ticks and night rims (G8L-93)
      expect(inMap.filter(isSvg).length).toBe(want.svg);
      expect(inMap.filter(isLayer).length).toBe(want.layers);
      // each one is under the hidden root, so none is a focus stop
      for (const n of inMap) expect(under(n, hides)).toBe(true);
    });

    test("with the drawer shut the walk reads the strip and the title only", () => {
      const seen = stops();
      // 6 stops: the strip (button "Your village, tier 4", its own text is read with it), the
      // title block's four texts (name, header, level line, crest line) and the flame chip, which
      // the lore keeps on screen in every state (never empty)
      expect(seen.length).toBe(want.stops);
      expect(buttons(seen)).toEqual(["Your village, tier 4"]);
    });

    test("with the drawer open the walk reads the list, the drawer and the controls", async () => {
      await fireEvent.press(screen.getByTestId("village-drawer-open"));
      await screen.findAllByTestId("village-building-row", { hidden: true });
      const seen = stops();
      // 24 stops: the strip, the title block and the flame chip (6), the drawer's heading text, Close button and 10
      // more texts (12), the Forge and Campfire rows (a button each, 2) and 4 texts that sit beside
      // them, not inside the buttons
      expect(seen.length).toBe(want.openStops);
      expect(buttons(seen)).toEqual([
        "Your village, tier 4",
        "Close",
        "Forge, rank 2",
        "Campfire, rank 2",
      ]);
    });
  },
);
