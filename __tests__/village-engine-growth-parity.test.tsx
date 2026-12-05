import "./helpers/gestureRuntime";
import assert from "node:assert/strict";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { getAnimatedStyle } from "react-native-reanimated";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";
import { Caption } from "@/components/village/engine/layers/Caption";
import { FLARE_MS, FRONT_MS, IMPACT_MS, pulseEnd } from "@/components/village/engine/runtime/pulse";
import { useGrowth } from "@/components/village/engine/runtime/useGrowth";
import { villageRuntime } from "@/components/village/engine/runtime/villageRuntime";
import { VillageMap } from "@/components/village/engine/VillageMap";
import { VillageScene } from "@/components/village/VillageScene";
import * as crestDb from "@/db/crest";
import * as feedDb from "@/db/milestoneFeed";
import { type BuildingCode, buildingDefinitions } from "@/db/schema";
import * as village from "@/db/village";
import { i18n } from "@/i18n";
import { entityId } from "@/src/engine/scene/ids";
import type { BuildingId } from "@/src/engine/scene/types";
import type { VillageEvent } from "@/src/village/events";
import {
  captionMs,
  type Growth,
  type GrowthContext,
  type GrowthEffect,
  step,
} from "@/src/village/growth";
import config from "@/tamagui.config";
import { villageInput } from "@/tools/engine/scene-cmd";
import en from "../locales/en.json";
import fr from "../locales/fr.json";

/**
 * G6-28: what today's iso growth suites pinned and no village-engine test holds yet. Each case
 * names its legacy suite and its SPEC line; docs/architecture/engine/growth-tests.md is the map.
 *
 * Timing: once a caption is in the context the hold lasts captionMs(chars, fontScale), not 1 000 ms.
 * Every boundary below is computed from the forge's real English solid line and the reducer's step
 * durations (growth.ts: camera 120, site 580, stage moment 1 000, pulse 1 000).
 */

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("@/db/adventures", () => ({ listFinishedRunSummaries: jest.fn().mockResolvedValue([]) }));
jest.mock("@/db/completed", () => ({
  getRecentContributingSessions: jest.fn().mockResolvedValue([]),
  getFirstSession: jest.fn().mockResolvedValue(null),
}));
let mockStore: Record<string, string> = {};
jest.mock("@/db/preferences", () => ({
  getPreference: (key: string) => Promise.resolve(mockStore[key] ?? null),
  setPreference: (key: string, value: string) => {
    mockStore[key] = value;
    return Promise.resolve();
  },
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
jest.mock("@/src/reportError", () => ({ reportError: jest.fn() }));
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
}));
jest.mock("@/hooks/useReducedMotion", () => ({
  ...jest.requireActual("@/hooks/useReducedMotion"),
  useReducedMotion: () => true,
}));

const ID: BuildingId = "forge";
const KEY = "village.iso.legende.forge.solid";
const LINE = en.village.iso.legende.forge.solid;
const ctx: GrowthContext = {
  visualStages: new Map([[ID, "solid"]]),
  captions: new Map([[KEY, LINE.length]]),
  fontScale: 1,
};
// The timeline of a played stage growth, from the tap (growth.ts durations).
const CAMERA_END = 120;
const SITE_END = 700;
const MOMENT_END = SITE_END + 1000;
const HOLD_END = MOMENT_END + captionMs(LINE.length, 1);
const PULSE_END = HOLD_END + 1000;
const claim: Extract<VillageEvent, { type: "claimRequested" }> = {
  type: "claimRequested",
  ids: [ID],
  via: "map",
  stages: [ID],
};
const ITEMS = [{ id: ID, moment: "stage" }];

const advance = (ms: number) => act(() => jest.advanceTimersByTime(ms));
let api: ReturnType<typeof useGrowth>;
const onClaim = jest.fn();
// biome-ignore lint/style/useComponentExportOnlyModules: a test harness
function Harness() {
  api = useGrowth({ ctx, moment: true, onClaim, focus: jest.fn(), shake: jest.fn() });
  return <Caption caption={api.caption} />;
}

// These screens read the wall clock for the light and the day: pin it, and run at noon and at 23:30.
describe.each([
  ["noon", 12, 0],
  ["23:30", 23, 30],
])("at %s", (_label, h, m) => {
  beforeEach(async () => {
    jest.useFakeTimers({
      now: new Date(2026, 5, 21, h, m),
      doNotFake: ["nextTick", "queueMicrotask", "setImmediate"],
    });
    jest.clearAllMocks();
    mockStore = {};
    villageRuntime.camera = undefined;
    await i18n.changeLanguage("en");
    jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  describe("the timeline the cases below stand on", () => {
    test("the reducer walks camera, site, moment, hold (the caption's length), pulse, done at those instants", () => {
      const at = (t: number, g: Growth) => step(g, { type: "tick", now: t }, t, ctx);
      let g = step({ phase: "idle" }, claim, 0, ctx).next;
      const seen: [number, string][] = [];
      for (const t of [CAMERA_END, SITE_END, MOMENT_END, HOLD_END - 1, HOLD_END, PULSE_END - 1]) {
        g = at(t, g).next;
        seen.push([t, g.phase === "playing" ? g.step : g.phase]);
      }
      expect(seen).toEqual([
        [CAMERA_END, "site"],
        [SITE_END, "moment"],
        [MOMENT_END, "hold"],
        [HOLD_END - 1, "hold"],
        [HOLD_END, "pulse"],
        [PULSE_END - 1, "pulse"],
      ]);
      expect(at(PULSE_END, g).next).toEqual({ phase: "done", key: "growth@0" });
      expect(HOLD_END - MOMENT_END).toBe(captionMs(LINE.length, 1));
    });
  });

  // ---------------------------------------------------------------------------------------------
  // iso-revelation-sequence: no layer and no line without a moment; a touch skips the line.
  // SPEC Growth: "A screen reader counts as reduced motion for the growth."

  const effectsOf = (g: Growth, events: [VillageEvent, number][], c: GrowthContext = ctx) => {
    const fx: GrowthEffect[] = [];
    let cur = g;
    for (const [e, now] of events) {
      const r = step(cur, e, now, c);
      cur = r.next;
      fx.push(...r.effects);
    }
    return { g: cur, fx };
  };
  const captions = (fx: GrowthEffect[]) => fx.filter((x) => x.type === "caption");

  describe("iso-revelation-sequence: the caption needs a moment on screen", () => {
    test.each([
      ["reduced motion", { reducedMotion: true }],
      ["a screen reader", { screenReader: true }],
      ["fige", { fige: true }],
      ["e2e", { e2e: true }],
      ["the moment flag off", { moment: false }],
    ] as const)(
      "%s: the claim ends at the tap with no caption, one write, even with the line known",
      (_n, mode) => {
        const c = { ...ctx, ...mode };
        const r = step({ phase: "idle" }, claim, 0, c);
        expect(r.next).toEqual({ phase: "done", key: "growth@0" });
        expect(r.effects.map((x) => x.type)).toEqual(["writeClaims", "announce"]);
        const later = effectsOf(r.next, [[{ type: "tick", now: PULSE_END }, PULSE_END]], c);
        expect(captions(later.fx)).toEqual([]);
      },
    );

    test.each([
      ["the camera step", CAMERA_END - 20],
      ["the site step", CAMERA_END + 100],
      ["the moment step", SITE_END + 300],
    ])("a touch in %s skips it: the line never shows, the claim is written once", (_n, at) => {
      const start = step({ phase: "idle" }, claim, 0, ctx).next;
      const { g, fx } = effectsOf(start, [
        [{ type: "skip" }, at],
        [{ type: "tick", now: HOLD_END + 5000 }, HOLD_END + 5000],
      ]);
      expect(g).toEqual({ phase: "done", key: "growth@0" });
      expect(captions(fx)).toEqual([]);
      expect(fx.filter((x) => x.type === "writeClaims")).toEqual([
        { type: "writeClaims", items: ITEMS },
      ]);
    });
  });

  const shown = () => screen.queryByTestId("village-caption")?.props.children;

  describe("iso-revelation-sequence and iso-croissance-duree: a touch in the hold", () => {
    test("the line goes at once, the claim is written once with its items, nothing follows", async () => {
      await render(<Harness />);
      await act(() => api.dispatch(claim));
      await advance(MOMENT_END + 100);
      expect(shown()).toBe(LINE);
      expect(onClaim).not.toHaveBeenCalled();
      await act(() => api.dispatch({ type: "skip" }));
      expect(shown()).toBeUndefined();
      expect(api.caption).toBeNull();
      expect(onClaim.mock.calls).toEqual([[ITEMS]]);
      await advance(PULSE_END);
      expect(onClaim).toHaveBeenCalledTimes(1);
    });
  });

  // ---------------------------------------------------------------------------------------------
  // iso-croissance-duree: the camera ends on the player's view whatever the timing of a touch.
  // SPEC Growth: "a tap skips"; the glide is 700 ms and the view is given back (useCamera giveBack).

  const view = () =>
    (
      getAnimatedStyle as unknown as (c: { props: Record<string, unknown> }) => {
        transform?: Record<string, number>[];
      }
    )(screen.getByTestId("village-camera", { hidden: true })).transform;
  const layoutOf = (id: string, w: number, h: number) =>
    fireEvent(screen.getByTestId(id, { hidden: true }), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: w, height: h } },
    });
  const finger = (event: "touchStart" | "touchEnd") =>
    act(() => fireEvent(screen.getByTestId("village-map", { hidden: true }), event));
  const BASE = villageInput(6, "night", null, "standard", 1);
  const OLD = {
    ...BASE,
    drawn: { ...BASE.drawn, forge: 2 },
    village: { ...BASE.village, buildings: { ...BASE.village.buildings, forge: 3 } },
  };
  const tree = (request?: typeof claim) => (
    <GestureHandlerRootView>
      <VillageMap moment input={OLD} growth={request && { request, onClaim, ctx }} />
    </GestureHandlerRootView>
  );
  // A zoomed view far from the forge, so the glide toward it moves the camera.
  const opened = async () => {
    villageRuntime.camera = { zoom: 2, x: -400, y: 0 };
    await render(tree());
    await act(() => layoutOf("village-map", 400, 800));
    await advance(1);
    const atTap = view();
    await act(() => screen.rerender(tree(claim)));
    return atTap;
  };

  describe("iso-croissance-duree: a touch at any instant, the camera ends on the view at the tap", () => {
    test.each([
      [
        "down in the hold, up after the pulse's natural end",
        MOMENT_END + 100,
        PULSE_END - MOMENT_END + 400,
      ],
      ["down 20 ms before the pulse's natural end, up long after", PULSE_END - 20, 900],
      ["down in the moment step, up in the hold", MOMENT_END - 500, 600],
      ["down in the site step, up in the moment step", CAMERA_END + 280, 600],
      ["down and up in the hold", MOMENT_END + 300, 50],
      ["down 20 ms after the natural end", PULSE_END + 20, 50],
    ] as const)("%s", async (_n, downAt, heldMs) => {
      const atTap = await opened();
      await advance(downAt);
      await finger("touchStart");
      await advance(heldMs);
      await finger("touchEnd");
      await advance(10_000);
      expect(view()).toEqual(atTap);
      expect(onClaim.mock.calls).toEqual([[ITEMS]]);
    });

    test("a touch in the hold gives the view back and the map no longer shows the line", async () => {
      const atTap = await opened();
      await advance(MOMENT_END + 100);
      expect(screen.getByTestId("village-caption", { hidden: true }).props.children).toBe(LINE);
      await finger("touchStart");
      await finger("touchEnd");
      expect(screen.queryByTestId("village-caption", { hidden: true })).toBeNull();
      await advance(1000);
      expect(view()).toEqual(atTap);
      expect(onClaim).toHaveBeenCalledTimes(1);
    });
  });

  // ---------------------------------------------------------------------------------------------
  // iso-revelation: the pulse of light ends inside its second.
  // SPEC Growth order: "..., caption (the `hold` step), pulse, then one write of the claim at the end".

  describe("iso-revelation: the pulse fits its step", () => {
    test("the farthest flare ends at 960 ms, before the 1 000 ms pulse step does", () => {
      const last = pulseEnd([
        { id: "forge", delay: IMPACT_MS },
        { id: "armory", delay: IMPACT_MS + FRONT_MS },
      ]);
      expect(last).toBe(IMPACT_MS + FRONT_MS + FLARE_MS);
      expect(last).toBe(960);
      expect(last).toBeLessThan(1000);
    });
  });

  // ---------------------------------------------------------------------------------------------
  // village-claim and iso-montee-base: the one writer of the claim, through db/village.
  // SPEC Growth, Claim keys: "The engine keeps the two keys and the API it has today:
  // `villageScenesPlayed` and `villageUpgradeBases`, written through `claimStage` and `claimBases`."

  const b = (code: BuildingCode, level: number) => ({ code, level });
  const CLAIMED_KEY = "villageScenesPlayed";
  const BASES_KEY = "villageUpgradeBases";

  describe("village-claim: claimStage", () => {
    test("several codes, one write, at the derived levels, beside what was there", async () => {
      mockStore[CLAIMED_KEY] = JSON.stringify({ farm: 1 });
      await village.claimStage([b("forge", 3), b("barn", 5)]);
      expect(JSON.parse(mockStore[CLAIMED_KEY] ?? "")).toEqual({ farm: 1, forge: 3, barn: 5 });
    });

    test("two writes in flight lose nothing", async () => {
      await Promise.all([village.claimStage([b("forge", 3)]), village.claimStage([b("farm", 2)])]);
      expect(JSON.parse(mockStore[CLAIMED_KEY] ?? "")).toEqual({ forge: 3, farm: 2 });
    });

    test("never down", async () => {
      mockStore[CLAIMED_KEY] = JSON.stringify({ forge: 5 });
      await village.claimStage([b("forge", 3)]);
      expect(JSON.parse(mockStore[CLAIMED_KEY] ?? "")).toEqual({ forge: 5 });
    });

    test("parseClaimed drops what is not a building or a level, survives bad JSON", () => {
      expect(village.parseClaimed('{"forge":3,"nope":2,"farm":"x","barn":0}')).toEqual({
        forge: 3,
      });
      expect(village.parseClaimed("{oops")).toEqual({});
      expect(village.parseClaimed("[1]")).toEqual({});
      expect(village.parseClaimed(null)).toEqual({});
    });
  });

  describe("iso-montee-base: claimBases", () => {
    test("one writer, never down, under its own key beside the claimed stages", async () => {
      await village.claimBases([{ code: "watchtower", base: 7 }]);
      await village.claimBases([{ code: "watchtower", base: 5 }]);
      expect(await village.getClaimedBases()).toEqual({ watchtower: 7 });
      expect(Object.keys(mockStore)).toEqual([BASES_KEY]);
    });
  });

  // ---------------------------------------------------------------------------------------------
  // iso-village-rang-on: the engine draws an upgrade at the base rank the hero has claimed, never the
  // live base (nothing evolves without a tap). SPEC Buildings: "an upgrade's own marker from its base
  // rank (rule B, `claimBases`)"; Building: "`from` and `until` gate an entry by `stage`, by `rank`,
  // or by `base` (rule B, the upgrade's base rank)".

  const METRICS = {
    frame: { x: 0, y: 0, width: 390, height: 844 },
    insets: { top: 47, left: 0, right: 0, bottom: 34 },
  };
  function built(code: BuildingCode, level: number): village.VillageBuilding {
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
  // The watchtower (rank 3) extends the archery range, which stands at rank 7: its legendary look.
  const bodyOfWatchtower = async (claimedBase: number) => {
    jest.spyOn(crestDb, "getCrest").mockResolvedValue(null);
    jest.spyOn(feedDb, "getRecentFeeds").mockResolvedValue({ muscle: {}, style: {}, outing: [] });
    jest.spyOn(village, "getVillageScene").mockResolvedValue({
      tier: 4,
      level: 8,
      title: { en: "", fr: "", de: "", es: "", ru: "", zh: "" },
      totalXp: 0,
      flame: 0,
      streakDays: 0,
      flameChip: { kind: "banked", count: null },
      dominantSport: null,
      buildings: (Object.keys(buildingDefinitions) as BuildingCode[]).map((c) =>
        built(c, c === "watchtower" ? 3 : c === "archery_range" ? 7 : 0),
      ),
    });
    jest.spyOn(village, "getClaimedStages").mockResolvedValue({ watchtower: 3, archery_range: 7 });
    jest.spyOn(village, "getClaimedBases").mockResolvedValue({ watchtower: claimedBase });
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <TamaguiProvider config={config} defaultTheme="dark">
          <GestureHandlerRootView>
            <VillageScene iso />
          </GestureHandlerRootView>
        </TamaguiProvider>
      </SafeAreaProvider>,
    );
    await act(async () => {});
    const id = entityId("building", "watchtower");
    const src = screen.getByTestId(`${id}/body`, { hidden: true }).props.source as {
      uri: string;
    }[];
    return src[0]?.uri;
  };

  describe("iso-village-rang-on: rule B at the claimed base", () => {
    test("a base claimed at 0 draws the upgrade at its own stage, the live base 7 changes nothing", async () => {
      const uri = await bodyOfWatchtower(0);
      assert(uri);
      expect(uri).not.toContain("legendary");
    });

    test("a base claimed at 7 draws the upgrade's legendary look", async () => {
      const uri = await bodyOfWatchtower(7);
      assert(uri);
      expect(uri).toContain("legendary");
    });
  });

  // ---------------------------------------------------------------------------------------------
  // iso-revelation-sequence: the story line copy. engine-captions.test.ts holds that rough, solid and
  // grand exist in six locales; the length and the forbidden turns of phrase are held nowhere else.
  // SPEC Copy: copy lives in `locales/*.json`; `captionMs` is 70 ms a character, so a line past 80
  // characters would hold the hold past 5.6 s.

  describe("iso-revelation-sequence: the caption lines", () => {
    const lines = (tree: unknown) =>
      Object.entries(
        (tree as { village: { iso: { legende: Record<string, Record<string, string>> } } }).village
          .iso.legende,
      ).flatMap(([id, stages]) =>
        Object.entries(stages).map(([stage, text]) => ({ id, stage, text })),
      );

    test.each([
      ["en", en],
      ["fr", fr],
    ])("%s: every line is at most 80 characters, with no 'not X but Y' turn", (_l, tree) => {
      const all = lines(tree);
      expect(all.length).toBeGreaterThan(0);
      expect(all.filter((l) => l.text.length > 80).map((l) => l.id + l.stage)).toEqual([]);
      expect(
        all
          .filter((l) => /\bvous\b|\bnon pas\b|\bnot just\b|\brather than\b/i.test(l.text))
          .map((l) => `${l.id}.${l.stage}`),
      ).toEqual([]);
    });

    test("the forge's last stage says it burns all night", () => {
      expect(en.village.iso.legende.forge.grand).toBe(
        "The forge hasn't gone out at night in months.",
      );
    });
  });
});
