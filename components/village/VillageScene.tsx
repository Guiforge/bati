import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useIsFocused, useLocalSearchParams } from "expo-router";
import { lockAsync, OrientationLock, unlockAsync } from "expo-screen-orientation";
import {
  type ComponentProps,
  type ComponentRef,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import {
  AccessibilityInfo,
  AppState,
  type LayoutChangeEvent,
  PixelRatio,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { XStack, YStack } from "tamagui";
import { VillagerCameo } from "@/components/chorus/VillagerCameo";
import { AppButton } from "@/components/common/AppButton";
import { FlameFlicker } from "@/components/common/FlameFlicker";
import { Recitatif } from "@/components/common/Recitatif";
import { Skeleton } from "@/components/common/Skeleton";
import { Text } from "@/components/common/Text";
import { useOptionalToast } from "@/components/common/Toast";
import { useConfirmDialog } from "@/components/common/useConfirmDialog";
import { OathStrip } from "@/components/home/OathStrip";
import { SettingsButton, VillageHud } from "@/components/home/VillageHud";
import { Banners } from "@/components/village/Banners";
import { hauteurMaxPanneau, mesurerFenetre } from "@/components/village/bubbleLayout";
import { Crest } from "@/components/village/Crest";
import { CrestSheet, type CrestView } from "@/components/village/CrestSheet";
import { crestFootprint } from "@/components/village/crestFootprint";
import { revealedToday, useCrestLine } from "@/components/village/crestLine";
import { BuildingBubble } from "@/components/village/engine/bubble/BuildingBubble";
import { useSessionPanel } from "@/components/village/engine/bubble/useSessionPanel";
import {
  type BubbleVillager,
  VillagerBubble,
} from "@/components/village/engine/bubble/VillagerBubble";
import { forceEnDev, useAmbianceDev } from "@/components/village/engine/dev/forcedLight";
import { captionLengths } from "@/components/village/engine/runtime/captions";
import { FigeContext } from "@/components/village/engine/runtime/freeze";
import { ClaimedBasesContext } from "@/components/village/engine/runtime/useScene";
import { ReducedMotionContext } from "@/components/village/engine/runtime/villageRuntime";
import type { VillageMap } from "@/components/village/engine/VillageMap";
import { quietMilestoneLine } from "@/components/village/milestoneLine";
import { amorce } from "@/components/village/rankRise";
import { groupFamilies } from "@/components/village/rows";
import { BEST_MAX, rememberShownBest, shownBest, trainingOf } from "@/components/village/training";
import { useChangeRitual } from "@/components/village/useChangeRitual";
import { useDayTurn } from "@/components/village/useDayTurn";
import { useGagKept } from "@/components/village/useGagKept";
import { VillageDetailSheet, type VillageSelection } from "@/components/village/VillageDetailSheet";
import { VillageBandeau, VillageDrawer } from "@/components/village/VillageDrawer";
import { VillageEmbers } from "@/components/village/VillageEmbers";
import {
  Families,
  NextToRise,
  SinceLastQuest,
  VillageTier,
} from "@/components/village/VillageLists";
import { VillageReward } from "@/components/village/VillageReward";
import { VillageSceneViewer } from "@/components/village/VillageSceneViewer";
import {
  villageCameoBand,
  villageHeroSlot,
  villageTitleTop,
} from "@/components/village/villageArt";
import { jourDe } from "@/components/village/walkers";
import { getSportSpriteAsset, getVillageTierAsset } from "@/constants/assetMap";
import { baseOf } from "@/constants/buildingStages";
import { INTEGRATION, MOMENT_CONTRE_JOUR, RITUEL } from "@/constants/isoPoc";
import { CONTENT_MAX_WIDTH } from "@/constants/layout";
import { rawColors } from "@/constants/rawColors";
import { pickDailyVariant } from "@/constants/restMessages";
import { VILLAGE_ANCHORS } from "@/constants/villageAnchors";
import { VILLAGE_FLAVOUR } from "@/constants/villageFlavour";
import { previewAt } from "@/content/village/generated/preview";
import { getFirstSession } from "@/db/completed";
import { type Crest as CrestData, getCrest } from "@/db/crest";
import { practiceOf } from "@/db/crestRules";
import { dayKey } from "@/db/dates";
import type { Disclosure } from "@/db/disclosure";
import { MUSCLE_LABELS } from "@/db/labels";
import type { RecentFeeds } from "@/db/milestone";
import { getRecentFeeds } from "@/db/milestoneFeed";
import {
  getVillageQualityLevel,
  setVillageQualityLevel,
  type VillageQualityLevel,
} from "@/db/preferences";
import { type BuildingCode, buildingCodes } from "@/db/schema";
import { getWeeklyQuota } from "@/db/streaks";
import { formatCount } from "@/db/targets";
import { getXpForLevel } from "@/db/userLevel";
import {
  baseRankOf,
  type ClaimedBases,
  type ClaimedStages,
  claimBases,
  claimStage,
  forgetNewBuilt,
  getClaimedBases,
  getClaimedStages,
  getNewBuilt,
  getTierProgress,
  getVillageScene,
  isDayOne,
  isVillageComplete,
  parseGrown,
  pickNextToRise,
  TIER_NAMES,
  type VillageBuilding,
  type VillageScene as VillageSceneData,
} from "@/db/village";
import { loadVillageYears, type VillageYearsView } from "@/db/villageYears";
import { useHaptics } from "@/hooks/useHaptics";
import { useAnimationProps, useReducedMotion } from "@/hooks/useReducedMotion";
import { useReloadOnChange } from "@/hooks/useReloadOnChange";
import { deviceMemory } from "@/modules/bati-save";
import type { PickTarget } from "@/src/engine/pick/pick";
import { initialLevel } from "@/src/engine/quality/levels";
import { entityId, parseEntityId } from "@/src/engine/scene/ids";
import type { BuildingId, QualityLevel, SceneInput } from "@/src/engine/scene/types";
import { LOCALES } from "@/src/i18n/copy";
import { formatList } from "@/src/i18n/list";
import { reportError } from "@/src/reportError";
import { appVersion } from "@/src/updateCheck";
import { TITLE_BLOCK } from "@/src/village/cameoAnchor";
import { claimableIds, drawnLevels } from "@/src/village/drawn";
import type { VillageEvent } from "@/src/village/events";
import type { GrowthItem } from "@/src/village/growth";
import { bandAt, lightOf } from "@/src/village/light";
import { planArrivals } from "@/src/village/newBuilt";
import { villageState } from "@/src/village/state";
import {
  aireDepuisFenetre,
  dispositionIso,
  HAUTEUR_BARRE,
  HUD_HEIGHT,
  PIED_ACCUEIL,
} from "@/src/village/tabLayout";
import { useSettingsStore } from "@/stores/settings";
import { useUserStore } from "@/stores/user";

/**
 * How much slower the painting scrolls than the page. Low on purpose: the tier art is the one
 * thing on this screen that is supposed to feel like a place, and a strong parallax turns a
 * place into a carousel.
 */
const PARALLAX_FACTOR = 0.35;

/** How far the painting leans in on the building that just rose. */
const REWARD_ZOOM = 1.85;

/**
 * The return from a session, in ms from arrival: lean in on the spot, bring the card up, put
 * everything back. About five seconds, once per session, never on a plain visit.
 */
const REWARD_TIMING = { zoom: 250, card: 1300, done: 5200 } as const;
const CREST_SIZE = 56;
/** The crest in the home's strip. */
const HUD_CREST = 48;
/** Under this height a villager stops reading as a figure and stays home (as `cameoBand`). */
const FIGURE_FLOOR = 96;
/** The loading preview is 62 px wide, upscaled about 6x: this much blur keeps it a painting, not a grid of pixels. */
const PREVIEW_BLUR = 10;
/** The name's line height: `TitleText` and the row that centres it share it. */
const TITLE_LINE = 32;

/**
 * The village's name, as the hero title; loading and loaded draw it through here, so it never
 * moves. Android never breaks a word after its hyphen, so a long name was cut mid-word
 * ("Rochebrune-sur-La / nde"): a zero-width space after each one gives it somewhere to wrap.
 */
function TitleText({ children }: { children: string }) {
  return (
    <Text
      shrink={1}
      fontFamily="heading"
      fontWeight="700"
      fontSize={30}
      lineHeight={`${TITLE_LINE}px`}
      color="text"
      numberOfLines={2}
    >
      {children.replace(/-/g, "-\u200B")}
    </Text>
  );
}

/**
 * Two bone-coloured eyes in the dark, before the 8th session: still, no halo, no animation. They
 * sit in the crest's own slot, same place and same size, so the name beside them is where it will
 * be when the crest comes, and where the skeleton put it.
 */
function Glow() {
  return (
    <YStack
      testID="village-glow-slot"
      {...crestFootprint(CREST_SIZE, true)}
      items="center"
      justify="center"
    >
      {/* Upright ovals, well apart: flat dashes read as "- -", a missing value. */}
      <XStack testID="village-glow" gap={16} accessible={false}>
        <YStack width={6} height={10} rounded={999} bg="text" />
        <YStack width={6} height={10} rounded={999} bg="text" />
      </XStack>
    </YStack>
  );
}

/** The title block's own box: the loaded header and its skeleton share it, so nothing slides. */
const TITLE_BLOCK_STYLE = { px: "4", pb: 28, gap: 6 } as const;
/** G8L-81: the bottom scrim's height under the folded one-line title: its padding, its line and the fade above. */
const WALK_SCRIM = 28 + 28 + 24;
/** A line of the header's small text: its height at the current font scale, for the skeleton. */
const TEXT_LINE = 17;
/** Stands where the level's number goes while the line is translated. */
const LEVEL_MARK = "\u0001";
/**
 * The name's line is centred on the crest at its own height, from the row's top. The row is
 * top-aligned, so a chip that wraps under the name (or is not there) cannot move the name: it
 * only makes the row taller.
 */
const nameRow = () =>
  ({
    flex: 1,
    minW: 0,
    flexWrap: "wrap",
    items: "center",
    columnGap: 10,
    rowGap: 4,
    pt: (crestFootprint(CREST_SIZE, true).height - TITLE_LINE) / 2,
  }) as const;
/** The flame chip: about 118 wide and 24 high at 100 %, 14 dp icon and 11.5 text plus padding. */
const CHIP_W = 118;
const CHIP_H = 24;

const LEAN = { duration: 900, easing: Easing.bezier(0.2, 0.7, 0.2, 1) } as const;

/** The phone the stored level belongs to (SPEC "Choosing the quality level" 8; model as src/crashLog.ts reads it). */
function thisDevice(fallback: QualityLevel): VillageQualityLevel["device"] {
  const c = Platform.constants as Record<string, unknown> | undefined;
  return {
    model: [c?.Brand, c?.Model].filter(Boolean).join(" "),
    ramClass: fallback === "lite" ? "low" : "normal",
  };
}

const writeQuality = (value: VillageQualityLevel): void => {
  Promise.resolve()
    .then(() => setVillageQualityLevel(value))
    .catch((error) => reportError("village.quality", error));
};

// Required on render, not imported: the engine map drags in the generated content (the image table),
// which must stay unevaluated while the flag is off.
function VillageMapLazy(props: ComponentProps<typeof VillageMap>) {
  const { VillageMap: Carte } = require("@/components/village/engine/VillageMap") as {
    VillageMap: typeof VillageMap;
  };
  return <Carte {...props} />;
}

// The dev screen's forced light (app/dev.tsx, legacy names) in the engine's words.
const DEV_LIGHT = { nuit: "night", jour: "day" } as const;
type ClaimRequest = Extract<VillageEvent, { type: "claimRequested" }>;

/**
 * The scene as the app's home (app/(tabs)/index.tsx): the map runs to the tab bar, one strip over it
 * (`VillageHud`) stands in for the title block and the foot strip, and the page lays its own dock at
 * the foot.
 */
export type VillageHome = {
  /** The Sage is speaking at the foot: no strip yet. */
  tour: boolean;
  /** What the journal lets the screen show; null while it is read. */
  disclosed: Disclosure | null;
  /** Bumped to bring the map back to the village (`VillageMap`). */
  recentre: number;
  /** True while a building's panel or a growth is the subject: the page takes its dock away. */
  onBusy: (busy: boolean) => void;
  /** True while the map is pinched closer than its opening view: the hero is looking around. */
  onWalk: (walking: boolean) => void;
};

/** `iso` shows the iso map instead of the tier's painting; it defaults to the production flag, and only the dev route (app/dev-iso.tsx) overrides it. */
export function VillageScene({
  iso = INTEGRATION,
  home,
}: {
  iso?: boolean;
  home?: VillageHome;
} = {}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const language = useSettingsStore((s) => s.language);
  const lang = language;
  const villageName = useUserStore((s) => s.villageName);
  const sectionAnim = useAnimationProps("bouncy", { opacity: 0, y: 12 });
  const haptics = useHaptics();
  const hapticsEnabled = useSettingsStore((s) => s.hapticsEnabled);
  const soundEnabled = useSettingsStore((s) => s.soundEnabled);
  const reducedMotion = useReducedMotion();
  // TalkBack plays nothing either (useGrowth's `noMoment`): a played arrival would be told as an
  // evolution. Null until read, so the arrival waits for the answer.
  const [screenReader, setScreenReader] = useState<boolean | null>(null);
  useEffect(() => {
    let heard = false;
    AccessibilityInfo.isScreenReaderEnabled().then(
      (on) => {
        if (!heard) setScreenReader(on);
      },
      () => {
        if (!heard) setScreenReader(true); // as useGrowth: unknown reads as a reader on
      },
    );
    const sub = AccessibilityInfo.addEventListener("screenReaderChanged", (on) => {
      heard = true;
      setScreenReader(on);
    });
    return () => sub.remove();
  }, []);

  // The painting lags the page as it scrolls away. Written and read entirely on the UI thread:
  // `scrollY` is never touched from JS (docs/architecture/performance.md).
  const scrollY = useSharedValue(0);
  const zoom = useSharedValue(1);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
  });

  // The pinned status scrim comes in over the distance the painting's own top scrim takes to
  // scroll away (`insets.top + 48`, below), so the clock always has one of the two behind it and
  // the painting runs full-bleed under the status bar at rest. UI thread only, like the parallax.
  const statusScrimFade = insets.top + 48;
  const statusScrimStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [0, statusScrimFade], [0, 1], Extrapolation.CLAMP),
  }));

  // Written by the victory screen's "View Village" (formatGrown). A plain tab visit has none, so
  // the reward and the "Risen" marks only ever answer a session.
  const { grown } = useLocalSearchParams<{ grown?: string }>();
  const growth = parseGrown(grown);
  const risen = new Set(growth.map((g) => g.code));

  const [scene, setScene] = useState<VillageSceneData | null>(null);
  const [feeds, setFeeds] = useState<RecentFeeds | null>(null);
  // Read with the scene, in the same focus: one answer for the whole header, so the glow is never
  // drawn for a hero whose crest has simply not arrived yet.
  // `undefined` is a crest that could not be read: the slot stays empty and nothing is said.
  const [crest, setCrest] = useState<CrestData | null | undefined>(null);
  // Whether any visit has read the crest: only then is a failed read allowed to keep the last one.
  const crestRead = useRef(false);
  const loadId = useRef(0);
  // How tall the title block really is: at a large font the crest, the wrapped name and the two
  // lines outgrow the painting's band, and the block must not climb under the status bar.
  const [titleHeight, setTitleHeight] = useState(0);
  // G8L-81: the player pinched in from the opening (VillageMap onWalk): the title folds to one line
  const [walk, setWalk] = useState(false);
  const measureTitle = (e: LayoutChangeEvent) =>
    setTitleHeight(Math.round(e.nativeEvent.layout.height));
  // The screen's own area (the tab bar and the content column excluded), which the iso map is laid
  // out in; the window until the first layout.
  const [area, setArea] = useState<{ w: number; h: number } | null>(null);
  const measureArea = (e: LayoutChangeEvent) =>
    setArea({
      w: Math.round(e.nativeEvent.layout.width),
      h: Math.round(e.nativeEvent.layout.height),
    });
  const [loadFailed, setLoadFailed] = useState(false);
  // Read-only: a tap explains what earned the building, it never unlocks anything.
  const [selected, setSelected] = useState<VillageSelection | null>(null);
  // The stages claimed so far (iso map on), and the claim whose site is playing: its new levels
  // show on the map from the first frame, and are written only when the site is over.
  const [claimed, setClaimed] = useState<ClaimedStages>({});
  // Rule B: the base rank each upgrade was last claimed at (iso map on; empty otherwise).
  const [bases, setBases] = useState<ClaimedBases>({});
  // False when the bases read failed (`bases` is then `{}` as before): the kept gags are not decided from it.
  const [basesRead, setBasesRead] = useState(false);
  const [pending, setPending] = useState<ClaimedStages | null>(null);
  // Whether the stages were read this visit: the automatic evolution waits for them.
  const [claimedRead, setClaimedRead] = useState(false);
  // The codes a saved session built for the first time (villageNewBuilt), each kept until the map has shown it.
  const [newBuilt, setNewBuilt] = useState<readonly BuildingId[]>([]);
  const toast = useOptionalToast();
  // The level the map opens at: unknown until the stored one is read (the map waits, so it never opens at another level first).
  const [quality, setQuality] = useState<{
    level: QualityLevel;
    device: VillageQualityLevel["device"];
  } | null>(null);
  useEffect(() => {
    if (!iso) return;
    const fallback = initialLevel(deviceMemory());
    const device = thisDevice(fallback);
    // a reader that throws (or a suite that mocks db/preferences without it) lands in the error arm
    Promise.resolve()
      .then(() => getVillageQualityLevel(device))
      .then(
        (stored) => {
          setQuality({ level: stored?.level ?? fallback, device });
          // an unidentified phone reads nothing back, so writing would only repeat on every open
          if (!stored && device.model !== "")
            writeQuality({ level: fallback, source: "device", appVersion, device });
        },
        (error) => {
          // A failed read opens at the device's level for this visit and writes nothing: the stored setting stays.
          reportError("village.quality", error);
          setQuality({ level: fallback, device });
        },
      );
  }, [iso]);
  // The tab stays mounted: a level picked in Settings reaches the map when the screen refocuses.
  useFocusEffect(
    useCallback(() => {
      if (!iso) return;
      const device = thisDevice(initialLevel(deviceMemory()));
      Promise.resolve()
        .then(() => getVillageQualityLevel(device))
        .then(
          (stored) => {
            if (!stored) return;
            setQuality((q) => (q && q.level !== stored.level ? { ...q, level: stored.level } : q));
          },
          (error) => reportError("village.quality", error),
        );
    }, [iso]),
  );
  // The session key whose automatic write is done (the end-of-session panel waits for it).
  const [amorceePour, setAmorceePour] = useState<string | undefined>(undefined);
  // The journal's first session seeds the map's layout; read with the scene.
  // The practice of the last session, for the trade that walks first; null unread or none.
  const [practice, setPractice] = useState<string | null>(null);
  const [firstSession, setFirstSession] =
    useState<Awaited<ReturnType<typeof getFirstSession>>>(null);
  const focused = useIsFocused();
  // The day the village was opened with, re-read at each band edge and on the return to the app: its inhabitants and
  // gags are drawn from it and do not re-roll at midnight while the screen stays on (the guardian's own pin is
  // useWave's `opened`). The same clock re-renders the screen so the band below follows the hour.
  const openedDay = useDayTurn();
  const fige = useContext(FigeContext);
  // The claim the map was asked to play, until it reports it through onClaim: one at a time.
  const [request, setRequest] = useState<ClaimRequest | undefined>(undefined);
  const [inFlight, setInFlight] = useState(false);
  // The map has revealed (onReady, once per mount): the end-of-session panel opens on a map the hero sees.
  const [mapReady, setMapReady] = useState(false);
  const forceDev = useAmbianceDev((s) => s.force);
  // The sheet (portal, overlay, frame) is dead weight behind the scene until the first tap,
  // and has to outlive the selection afterwards or it would vanish instead of sliding shut.
  const [sheetMounted, setSheetMounted] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);
  // The iso page's drawer (T45): the list and the tier, behind the strip at the foot of the map.
  // Mounted at the first opening only, like the detail sheet, and kept to slide shut.
  const [drawerMounted, setDrawerMounted] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [rewardOpen, setRewardOpen] = useState(false);
  const [crestView, setCrestView] = useState<CrestView | null>(null);
  // Stones and banners, replayed from the journal: read after the scene (its XP keys the memo)
  // and never failing it, like the crest. Unread, the Seasons and the stones are simply absent.
  const [yearsView, setYearsView] = useState<VillageYearsView | null>(null);

  // Stable: the sheet subscribes to hardware back on it, and a fresh identity every render
  // would resubscribe every render.
  const closeDetail = useCallback(() => setSelected(null), []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  const openDrawer = () => {
    haptics.selection();
    setDrawerMounted(true);
    setDrawerOpen(true);
  };
  // The iso map's bubble: the building it is about (its forms mount at first use).
  const [bulle, setBulle] = useState<BuildingCode | null>(null);
  // Stable: the bubble subscribes to hardware back on it.
  const fermerBulle = useCallback(() => setBulle(null), []);
  // The villager's bubble, and where the map view's top left lies in the window (its anchor is relative to the map).
  const [villager, setVillager] = useState<BubbleVillager | null>(null);
  // The day the open villager was tapped on: its line holds all day, and the render never reads the clock.
  const [villagerDay, setVillagerDay] = useState(0);
  const fermerVillageois = useCallback(() => setVillager(null), []);
  const mapBox = useRef<ComponentRef<typeof View>>(null);
  const mapOrigin = useRef<readonly [number, number]>([0, 0]);

  const openBuilding = (building: VillageBuilding) => {
    // `selection` is the lightest tick, not a reward buzz.
    haptics.selection();
    setSheetMounted(true);
    setSelected({ kind: "building", building });
  };

  // Refetch on focus: the whole point of this screen is "what changed since I trained",
  // and a tab screen stays mounted, so a mount-only effect would show yesterday forever. Only when
  // something was written since (`useReloadOnChange`): it is the opening screen, and these reads
  // walk the whole journal. Resolves to false when a part could not be read: the next visit tries again.
  const loadScene = useCallback((): Promise<boolean> => {
    let whole = true;
    const unread = (context: string, error: unknown) => {
      whole = false;
      reportError(context, error);
    };
    // Two focuses in a row can be answered in the wrong order; only the last one may apply.
    const mine = ++loadId.current;
    // The crest never fails the screen: only the scene does. An unreadable crest leaves its slot
    // empty (no eyes, no sentence: nothing asserted) and the next visit tries again.
    // The last session's practice rides on the crest's read (one pass over the journal) and only the map's trade
    // wants it; unread, the trades keep their plain order.
    const readCrest = getCrest(
      undefined,
      iso
        ? (last) => {
            if (mine === loadId.current) setPractice(last && practiceOf(last));
          }
        : undefined,
    ).catch((error) => {
      unread("village.crest", error);
      return undefined;
    });
    // Like the crest, the estimates never fail the screen: unread, the cards say no sentence.
    // Only the map's layout seed: the painting's page never reads it.
    const readFirst = iso
      ? getFirstSession().catch((error) => {
          unread("village.firstSession", error);
          return null;
        })
      : Promise.resolve(null);
    const readFeeds = getRecentFeeds().catch((error) => {
      unread("village.feeds", error);
      return null;
    });
    const reads: Promise<unknown>[] = [];
    // Flag off: the claimed stages are neither read nor written, the village is as it was.
    if (iso) {
      // Both keys land together: with the stages and no bases yet, an upgrade would read as ready.
      const readClaims = Promise.all([
        getClaimedStages(),
        getClaimedBases().catch((error) => {
          unread("village.claimedBases", error);
          return null;
        }),
      ])
        .then(([stages, seen]) => {
          if (mine !== loadId.current) return;
          setClaimed(stages);
          setBases(seen ?? {});
          setBasesRead(seen !== null);
          setClaimedRead(true);
        })
        .catch((error) => unread("village.claimed", error));
      const readNewBuilt = getNewBuilt()
        .then((codes) => {
          if (mine === loadId.current) setNewBuilt(codes);
        })
        .catch((error) => unread("village.newBuilt", error));
      reads.push(readClaims, readNewBuilt);
    }
    const readScene = Promise.all([getVillageScene(), readCrest, readFeeds, readFirst])
      .then(([data, crestData, feedsData, first]) => {
        if (mine !== loadId.current) return;
        setScene(data);
        setFirstSession(first);
        if (feedsData !== null) setFeeds(feedsData);
        // An unreadable crest after a drawn one keeps the drawn one, like the scene keeps yesterday's.
        if (crestData !== undefined) crestRead.current = true;
        if (crestData !== undefined || !crestRead.current) setCrest(crestData);
        setLoadFailed(false);
        return loadVillageYears(data.totalXp, crestData?.animal ?? null)
          .then((view) => {
            if (mine === loadId.current) setYearsView(view);
          })
          .catch((error) => unread("village.years", error));
      })
      .catch((error) => {
        if (mine !== loadId.current) return;
        // This is the tab's only fetch: without the failed flag, a first-load failure
        // left the skeleton on screen forever. Later failures keep yesterday's scene.
        unread("village.scene", error);
        setLoadFailed(true);
      });
    reads.push(readScene);
    // Overtaken by a later load, its answer was thrown away: nothing to vouch for.
    return Promise.all(reads).then(() => whole && mine === loadId.current);
  }, [iso]);

  // Tab screens stay mounted, so a revisit inherited whatever offset the last visit left. The
  // scene *is* the screen, so a fresh visit starts at the top. Safe: the detail sheet and viewer
  // are modals, not routes, so focus only changes when actually leaving the tab.
  const scrollRef = useAnimatedRef<Animated.ScrollView>();

  // The village screen may turn (L6-T21), with the iso map only and the flag on: every other screen,
  // and this one without the map, stays in the portrait app.json asks for.
  const turns = INTEGRATION && iso;
  useFocusEffect(
    useCallback(() => {
      if (!turns) return;
      unlockAsync().catch((error) => reportError("village.orientation", error));
      return () => {
        lockAsync(OrientationLock.PORTRAIT_UP).catch((error) => {
          // Back on the home closes the app: the window is gone, and there is nothing left to lock.
          if (AppState.currentState === "active") reportError("village.orientation", error);
        });
      };
    }, [turns]),
  );

  useReloadOnChange("village.load", loadScene);
  useFocusEffect(
    useCallback(() => {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
      scrollY.set(0);
    }, [scrollRef, scrollY]),
  );

  const crestLine = useCrestLine(
    crest ?? null,
    villageName,
    crest != null && revealedToday(crest.revealedAt, new Date()),
  );
  const ready = scene !== null;
  // Where the painting leans in. Nothing is drawn there: the gold dots that used to mark every
  // building were taken off the painting, and the anchors only say which part of it to zoom on.
  // The iso map frames the building itself, so the painting does not also lean in.
  const focus =
    scene && !iso ? VILLAGE_ANCHORS[scene.tier].find((a) => risen.has(a.code)) : undefined;
  const hasFocus = focus !== undefined;
  // Read when the lean fires, not a dependency: the tab can still hold yesterday's scene when
  // `grown` arrives, and the fresh one flipping this used to cancel the reward mid-play.
  const hasFocusRef = useRef(hasFocus);
  useEffect(() => {
    hasFocusRef.current = hasFocus;
  });

  // Played once per `grown` value. The tab stays mounted and keeps its params, so a revisit
  // carries the same string and must not replay it; the next session writes a different one,
  // since a level only ever rises.
  const playedFor = useRef<string | undefined>(undefined);
  useEffect(() => {
    // Iso: the map plays the growth itself (camera, site, caption) and the golden card stays away.
    if (iso || !ready || parseGrown(grown).length === 0 || playedFor.current === grown) return;
    playedFor.current = grown;
    // The iso map plays its own growth (camera, cross-fade, spring) and drops this when done.
    // Iso map on: the "ready to improve" signal replaces the growth that played on return.
    const lean = (to: number) => {
      zoom.set(withTiming(to, LEAN));
    };
    const timers = [
      setTimeout(
        () => {
          if (hasFocusRef.current && !reducedMotion) lean(REWARD_ZOOM);
        },
        reducedMotion ? 0 : REWARD_TIMING.zoom,
      ),
      setTimeout(() => setRewardOpen(true), reducedMotion ? 0 : REWARD_TIMING.card),
      setTimeout(() => {
        setRewardOpen(false);
        lean(1);
      }, REWARD_TIMING.done),
    ];
    return () => {
      for (const timer of timers) clearTimeout(timer);
      zoom.set(1);
      setRewardOpen(false);
    };
  }, [iso, ready, grown, reducedMotion, zoom]);

  // The engine's content, required on render with the map: the flag off never evaluates it.
  const content = iso
    ? (require("@/components/village/engine/content") as typeof import("@/components/village/engine/content"))
    : null;
  const ritual = useChangeRitual({
    on: RITUEL && iso,
    focused,
    level: scene?.tier ?? null,
  });
  // A first construction (0 -> 1) plays on opening without a tap, VI-29's one exception (docs/screens/village.md).
  // Reduced motion and TalkBack have no plot to play on: everything is said aloud. A level celebration due shows the buildings itself.
  const arrivals =
    content && scene
      ? planArrivals(
          newBuilt,
          (id) => !reducedMotion && !screenReader && id in content.mapAt(scene.tier).layout.plots,
          ritual.levelChange !== null,
        )
      : null;
  // The played ones stand at rank 0 until their claim, so the map raises them as a tapped claim does.
  // Only once this visit's stages are written, the gate of the effect below: a key that failed to read or write
  // would otherwise draw the building absent for the whole visit, with no play to raise it.
  const arriving = Object.fromEntries(
    (claimedRead && amorceePour === (grown ?? "") ? (arrivals?.play ?? []) : []).map((id) => [
      id,
      0,
    ]),
  );
  const shownStages = { ...claimed, ...arriving, ...pending };
  const levels = Object.fromEntries(
    (scene?.buildings ?? []).map((b) => [b.code, b.level]),
  ) as Record<BuildingId, number>;
  // G8L-90: the roof coins' order, a tie kept by the ones shown last (training.ts shownBest)
  const training = trainingOf(drawnLevels(levels, shownStages), shownBest.ids);
  useEffect(() => {
    rememberShownBest(training.best.slice(0, BEST_MAX));
  });
  const upgrades: Partial<Record<BuildingId, BuildingId>> = {};
  for (const b of scene?.buildings ?? []) {
    const base = baseOf(b.code);
    if (base) upgrades[b.code] = base;
  }
  // The rank-9 gags the hero keeps (db/village.ts villageGagKept), read by the scene and by claimableIds.
  const gagFloor = useGagKept({
    levels: scene ? levels : null,
    claimed: claimedRead ? claimed : null,
    bases: basesRead ? bases : null,
    upgrades,
    amorceDone: amorceePour === (grown ?? ""),
  });
  const claimable: readonly BuildingId[] =
    content && scene
      ? claimableIds({
          levels,
          claimed: shownStages,
          bases,
          upgrades,
          content,
          ...(gagFloor && { gagFloor }),
        }).filter(
          // A building whose claim is in flight waits for nothing: no Evolve on its row or bubble.
          (id) => !(inFlight && request?.ids.includes(id)),
        )
      : [];
  const upgradable: readonly BuildingCode[] = claimable;
  const readySet = new Set(upgradable);
  // The ladder stage a building shows at a rank over a base (rule B); the one reading of the ladder.
  const stageAt = (id: BuildingId, rank: number, base: number) =>
    (content?.buildingOf(id).ladder ?? []).findLast(
      (r) => r.from.rank <= rank && base >= (r.from.base ?? 0),
    )?.stage;
  const baseNow = (id: BuildingId) => {
    const baseId = upgrades[id];
    return baseId === undefined ? 0 : (levels[baseId] ?? 0);
  };
  // The ids whose look changes by stage between the drawn rank and the level (the same rule as claimableIds).
  const stagesOf = (ids: readonly BuildingId[]) =>
    ids.filter((id) => {
      const seen = upgrades[id] === undefined ? 0 : (bases[id] ?? 0);
      return (
        stageAt(id, drawnLevels(levels, shownStages)[id], seen) !==
        stageAt(id, levels[id], baseNow(id))
      );
    });
  const visualStages = new Map(
    (Object.keys(levels) as BuildingId[]).flatMap((id) => {
      const stage = stageAt(id, levels[id], baseNow(id));
      return stage ? [[id, stage] as const] : [];
    }),
  );
  // The language's file, not `t()`: a block is not a leaf key, and the file is one stable object.
  const captions = captionLengths(LOCALES[language].village.iso.legende);
  // The one door to a claim, from the bubble, the sheet and the list: the map plays it and reports
  // through onGrown, which is the only writer.
  const claimRequested = (ids: readonly BuildingId[], via: ClaimRequest["via"]) => {
    if (!scene || inFlight || ids.length === 0) return;
    if (via !== "arrival") haptics.selection();
    setDrawerOpen(false);
    setBulle(null);
    setInFlight(true);
    setRequest({ type: "claimRequested", ids, via, stages: stagesOf(ids) });
  };
  const onGrown = (items: readonly GrowthItem[]) => {
    setInFlight(false);
    setRequest(undefined);
    // An arrival is shown once its growth is over, however it ended: only then is its code forgotten. Any claim
    // forgets its codes from the key, read or not by this visit (idempotent): a building shown never replays.
    forgetArrivals(items.map((i) => i.id));
    if (!scene || items.length === 0) return;
    const rows = items.map(({ id }) => ({ code: id, level: levels[id] ?? 0 }));
    setPending(Object.fromEntries(rows.map((r) => [r.code, r.level])));
    claimBases(rows.map((r) => ({ code: r.code, base: baseRankOf(scene.buildings, r.code) })))
      .then(setBases)
      .catch((error) => reportError("village.claimBases", error));
    claimStage(rows)
      .then(setClaimed)
      .catch((error) => reportError("village.claim", error))
      .finally(() => setPending(null));
  };

  const forgetArrivals = (ids: readonly BuildingId[]) => {
    if (ids.length === 0) return;
    setNewBuilt((now) => now.filter((c) => !ids.includes(c)));
    forgetNewBuilt(ids).catch((error) => reportError("village.forgetNewBuilt", error));
  };
  // The arrival, once the map is revealed and this visit's stages are written: the said ones are forgotten at once,
  // the played ones go through the claim's own door, and are forgotten when the map reports them.
  useEffect(() => {
    if (!arrivals || arrivals.forget.length === 0 || !focused || !mapReady || !ritual.read) return;
    if (screenReader === null) return;
    if (!claimedRead || amorceePour !== (grown ?? "") || inFlight || request) return;
    // A claim closes the drawer and the bubble: not under the finger that opened them (the panel's `free`).
    if (bulle || villager || drawerOpen || crestView) return;
    if (arrivals.announce.length > 0) {
      const names = arrivals.announce.map((id) => t(`village.buildings.${id}`));
      const line = t("village.arrival_built", { names: formatList(names, language) });
      // The toast is a polite live region, so TalkBack reads it: announcing too said it twice.
      if (toast) toast.showInfo(line);
      else AccessibilityInfo.announceForAccessibility(line);
    }
    forgetArrivals(arrivals.forget.filter((id) => !arrivals.play.includes(id)));
    claimRequested(arrivals.play, "arrival");
  });

  // Keeps the claimed stages true to what was on screen (VI-29), in one write. Nothing evolves by
  // itself: a building that was ready stays ready until the player taps it. A building the key does not know yet is
  // written at the level it stood at before the session, so what the session earned becomes ready;
  // and the very first time (an empty key) every built building is written at its present level,
  // so switching the flag on changes nothing on screen. Once per `grown`, marked after the write.
  const autoFor = useRef<string | undefined>(undefined);
  const autoBusy = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `grown` stands for the session
  useEffect(() => {
    if (!(iso && scene && claimedRead) || autoBusy.current || autoFor.current === (grown ?? "")) {
      return;
    }
    const key = grown ?? "";
    const before = new Map(growth.map((g) => [g.code, g.oldLevel]));
    const previous = scene.buildings.map((b) => ({
      code: b.code,
      level: before.get(b.code) ?? b.level,
    }));
    const items = amorce(previous, claimed, { avant: new Set(before.keys()) });
    if (items.length === 0) {
      autoFor.current = key;
      setAmorceePour(key);
      return;
    }
    autoBusy.current = true;
    claimStage(items)
      .then((stages) => {
        autoFor.current = key;
        setClaimed(stages);
        setAmorceePour(key);
      })
      .catch((error) => reportError("village.autoEvolve", error))
      .finally(() => {
        autoBusy.current = false;
      });
  }, [iso, scene, claimedRead, grown]);

  const dismissReward = () => {
    setRewardOpen(false);
    zoom.set(withTiming(1, LEAN));
  };

  // The column, not the window. The tab scene is capped at CONTENT_MAX_WIDTH and
  // `useWindowDimensions` cannot see that: on a tablet it reports 800 where the painting has 520
  // to fill, which both cuts the square off at the column edge and trips the compact band for a
  // window that does not need it.
  const columnWidth = Math.min(width, CONTENT_MAX_WIDTH);
  // The iso map is the whole page less the drawer's strip, in both orientations (T45); the list is
  // in the drawer. The window turns before the area's onLayout comes back: an area that no longer
  // fits in the window is the last orientation's, and laying the map out in it kept the old layout
  // ~0.5 s (qa).
  const areaFits = area !== null && area.w <= width + 1 && area.h <= height + 1;
  const aire = areaFits ? area : aireDepuisFenetre(width, height, HAUTEUR_BARRE, insets.bottom);
  const layout = dispositionIso(aire.w, aire.h, home ? 0 : undefined);
  const landscape = iso && layout.paysage;

  const { ask, dialog } = useConfirmDialog();
  const openCrestWhy = () => {
    haptics.selection();
    setCrestView("why");
  };
  // The one tap handler: the map's own taps, and a list row or the end of a session as if tapped.
  // A building opens its bubble (no anchor: the map owns its hit test); the statue has no door, so no tap reaches it.
  const onTap = (target: PickTarget | null, anchor?: readonly [number, number]) => {
    const owner = target ? parseEntityId(target.ownerId) : null;
    if ((target?.kind === "trader" || target?.kind === "inhabitant") && owner && anchor) {
      haptics.selection();
      setBulle(null);
      setVillagerDay(jourDe(Date.now(), new Date().getTimezoneOffset()));
      const [ox, oy] = mapOrigin.current;
      setVillager({
        id: target.ownerId,
        // a villager speaks its own lines, `villagers.<role>`; an extra (lines: null) is never picked (pick.ts)
        role:
          target.kind === "trader"
            ? ((
                content?.actorsConfig() as
                  | Record<string, { lines: string | null } | undefined>
                  | undefined
              )?.[owner.configId]?.lines?.split(".")[1] ?? owner.configId)
            : owner.configId,
        habitant: target.kind === "inhabitant",
        anchor: [anchor[0] + ox, anchor[1] + oy],
      });
      return;
    }
    setVillager(null);
    // G8L-48: a rankless building (the monument, G8L-68's keep) is the village level's reward: it opens the village's panel
    if (
      target?.kind === "building" &&
      owner &&
      !buildingCodes.includes(owner.configId as BuildingCode)
    ) {
      setBulle(null);
      openDrawer();
    } else if (target?.kind === "building" && owner) {
      haptics.selection();
      setBulle(owner.configId as BuildingCode);
    } else setBulle(null);
  };

  // The end of a session (G8): the panel opens by itself, only if nothing else is up by then; the
  // player's tap on Evolve remains the only thing that upgrades.
  useSessionPanel({
    // The write of this session's stages is done: only then is "ready" true (see the autoFor effect).
    // ...and the scene read is the one that holds this session: a tab still mounted has the last visit's until its own lands.
    // ...and the map is revealed, the ritual's read is done and no level change is due (its ritual comes first; the 3 s start over).
    armed:
      iso &&
      growth.length > 0 &&
      !!scene &&
      growth.every((g) => (levels[g.code] ?? 0) >= g.newLevel) &&
      amorceePour === (grown ?? "") &&
      mapReady &&
      ritual.read &&
      !ritual.levelChange &&
      // a first construction waiting for its arrival plays first
      newBuilt.length === 0,
    sessionKey: grown,
    reducedMotion,
    ready: upgradable,
    risen,
    free: focused && !bulle && !villager && !drawerOpen && !crestView && !inFlight && !pending,
    open: (code) => onTap({ kind: "building", ownerId: entityId("building", code) }),
  });

  const paintingMotion = useAnimatedStyle(() => ({
    transform: [
      { translateY: reducedMotion ? 0 : scrollY.value * PARALLAX_FACTOR },
      { scale: zoom.value },
    ],
  }));
  // The iso hero spans the screen's measured width (no 520 column on the Village tab, flag on).
  const sceneWidth = iso ? layout.carteW : columnWidth;
  const slot = villageHeroSlot(columnWidth, height);
  const bandHeight = iso ? layout.carteH : slot.heroHeight;
  const { paintingTop } = slot;
  // The name is pinned from the top, so what sits under it (a Focus line that day one lacks, a
  // two-line animal sentence) can only push the hero longer, never move the name.
  // Iso: the map has its own box, so a title taller than the usual block climbs instead of growing it.
  const titleTop = home
    ? Math.max(insets.top + 8, bandHeight - PIED_ACCUEIL)
    : iso
      ? Math.max(insets.top + 8, bandHeight - Math.max(titleHeight, TITLE_BLOCK))
      : villageTitleTop(bandHeight, insets.top);
  // The map is the subject while a building's panel is up or a claim's growth plays: whatever lies
  // over it gives way (and TalkBack skips it), then comes back.
  const titreCache = iso && (scene?.buildings.some((b) => b.code === bulle) === true || inFlight);
  const onBusy = home?.onBusy;
  useEffect(() => onBusy?.(titreCache), [onBusy, titreCache]);
  const onWalk = home?.onWalk;
  useEffect(() => onWalk?.(walk), [onWalk, walk]);
  const heroHeight = iso ? bandHeight : Math.max(bandHeight, titleTop + titleHeight);
  if (!scene) {
    if (home && !loadFailed) {
      return (
        <YStack testID="village-screen" flex={1} bg="background" onLayout={measureArea}>
          <Skeleton width="100%" height={heroHeight} radius={0} />
        </YStack>
      );
    }
    if (loadFailed) {
      return (
        <YStack
          testID="village-screen"
          flex={1}
          bg="background"
          items="center"
          justify="center"
          gap="4"
          p="4"
        >
          <Text fontSize={16} fontWeight="700" color="text" style={{ textAlign: "center" }}>
            {t("village.load_error")}
          </Text>
          <AppButton fullWidth={false} onPress={loadScene}>
            {t("common.retry")}
          </AppButton>
          {/* The strip that holds the way to Settings is not drawn here, and Settings is where the
              backup is: a hero whose village cannot be read needs it most. */}
          {home ? <SettingsButton /> : null}
        </YStack>
      );
    }
    // The loaded header's own layout, bar for bar: the name stays where it will be, the lines
    // under it are held at their height. The block's height goes into `titleHeight` too, so the
    // hero is already its final height when the data arrives.
    const lineHeight = Math.round(TEXT_LINE * PixelRatio.getFontScale());
    return (
      <YStack testID="village-screen" flex={1} bg="background" onLayout={measureArea}>
        <YStack testID="village-hero-loading" width="100%" height={heroHeight}>
          <YStack position="absolute" t={0} l={0} r={0} b={0}>
            <Skeleton width="100%" height={heroHeight} radius={0} />
          </YStack>
          <YStack
            testID="village-title"
            position="absolute"
            t={titleTop}
            l={0}
            r={0}
            {...TITLE_BLOCK_STYLE}
            onLayout={measureTitle}
          >
            <XStack items="flex-start" gap={10}>
              <Skeleton
                testID="village-crest-skeleton"
                bg="surface2"
                {...crestFootprint(CREST_SIZE, true)}
              />
              <XStack testID="village-name-row" {...nameRow()}>
                {villageName ? <TitleText>{villageName}</TitleText> : null}
                {/* The flame chip's room (a streak is the common case): where it wraps under
                    the name, the name is already as high as it will be. */}
                <Skeleton
                  testID="village-chip-skeleton"
                  width={CHIP_W}
                  height={CHIP_H}
                  radius={999}
                />
              </XStack>
            </XStack>
            <Skeleton height={lineHeight} width="55%" />
            <Skeleton height={lineHeight} width="85%" />
            <Skeleton height={20} width="40%" />
          </YStack>
        </YStack>
        <YStack gap="3" p="4">
          <Skeleton height={28} width="60%" />
          <Skeleton height={16} width="40%" />
        </YStack>
      </YStack>
    );
  }

  const tierName = TIER_NAMES[scene.tier][lang];
  // The tier only needs saying separately once the village has its own name.
  // The level's number is bold. Translated with a marker and split on it, so each language
  // keeps its own word order ("Level 5", "Nivel 5") and nothing is concatenated around a number.
  const [beforeLevel = "", afterLevel = ""] = t("village.level_line", { level: LEVEL_MARK }).split(
    LEVEL_MARK,
  );
  const dayOne = isDayOne(scene.buildings);
  const complete = isVillageComplete(scene.tier, scene.buildings);
  const families = groupFamilies(scene.buildings, complete);
  const next = pickNextToRise(scene.buildings, feeds);
  const openDeeds = scene.buildings.filter((b) => b.tier === 4 && b.nextTarget !== null).length;
  // Weather, not a stat. It used to sit under the name, above the fold, in the place "Next to
  // rise" needed; Home's village band that took it next was removed with the Home redesign, so it
  // closes the page instead. Seeded by day *and* tier: it turns over at midnight and reads
  // differently once the village has grown.
  const weather = pickDailyVariant(VILLAGE_FLAVOUR[lang], `${dayKey(new Date())}:${scene.tier}`);

  const villageTitle = villageName || tierName;
  // The level line's parts, shown with the level in bold and spoken whole.
  const levelHead = `${villageName ? `${tierName} · ` : ""}${beforeLevel}`;
  const levelTail = `${afterLevel} · ${scene.title[lang]}`;
  const chip = scene.flameChip;
  const flameLine =
    chip.kind === "lit"
      ? `${t(`village.flame_${scene.flame}`)} · ${t("village.flame_days", { days: formatCount(language, chip.count) })}`
      : chip.kind === "total"
        ? `${formatCount(language, chip.count)} ${t("journal.flame_total", { count: chip.count })}`
        : chip.count === null
          ? t("village.flame_banked_bare")
          : t("village.flame_banked", { days: formatCount(language, chip.count) });
  const focusLine = scene.dominantSport
    ? t("village.focus_line", { muscle: MUSCLE_LABELS[scene.dominantSport.muscle][lang] })
    : null;
  const titleContent = (
    <>
      <XStack items="flex-start" gap={10}>
        {crest === undefined ? (
          <YStack testID="village-crest-empty" {...crestFootprint(CREST_SIZE, true)} />
        ) : crest === null ? (
          <Glow />
        ) : (
          // The shield wins its own press over the hero's "see the scene"; the plate is at
          // least 44 on both sides (56 plus its padding).
          <Pressable
            testID="village-crest"
            accessibilityRole="button"
            accessibilityLabel={t(`village.crest_why_title_${crest.animal}`)}
            onPress={openCrestWhy}
          >
            <Crest crest={crest} size={CREST_SIZE} onPainting />
          </Pressable>
        )}
        {/* The chip wraps under the name when the row is full: a long name takes two
            lines and nothing is cut. */}
        <XStack testID="village-name-row" {...nameRow()}>
          {iso ? (
            // The BD caption box over the map (T04): never cut, a long name wraps inside it.
            <YStack shrink={1} minW={0}>
              {/* One word: Android would split it mid-word at 200 % font, so it shrinks. */}
              <Recitatif
                testID="village-name-cartouche"
                numberOfLines={/[\s-]/.test(villageTitle.trim()) ? undefined : 1}
                adjustsFontSizeToFit={!/[\s-]/.test(villageTitle.trim())}
              >
                {villageTitle.replace(/-/g, "-\u200B")}
              </Recitatif>
            </YStack>
          ) : (
            <TitleText>{villageTitle}</TitleText>
          )}
          <XStack
            items="center"
            gap={5}
            px={9}
            py={3}
            rounded={999}
            bg="glassBg"
            borderWidth={1}
            borderColor="glassBorder"
          >
            <FlameFlicker size={14} />
            <Text fontSize={11.5} fontWeight="600" color="text" numberOfLines={1}>
              {flameLine}
            </Text>
          </XStack>
        </XStack>
      </XStack>
      <Text fontSize={13} lineHeight={`${TEXT_LINE}px`} fontWeight="500" color="textSecondary">
        {levelHead}
        <Text fontWeight="700">{scene.level}</Text>
        {levelTail}
      </Text>
      {crest === undefined ? null : (
        <Text testID="village-crest-line" fontSize={13} lineHeight={`${TEXT_LINE}px`} color="text">
          {crestLine}
        </Text>
      )}
      {scene.dominantSport ? (
        <XStack items="center" gap={8}>
          <Image
            source={getSportSpriteAsset(scene.dominantSport.muscle)}
            style={{ width: 20, height: 20 }}
            contentFit="contain"
          />
          <Text fontSize={11.5} color="textSecondary">
            {focusLine}
          </Text>
        </XStack>
      ) : null}
    </>
  );
  const forced = forceEnDev(__DEV__, forceDev);
  // one band, and the light read from it, so the scene and its waves never disagree on the hour
  const band = forced ? DEV_LIGHT[forced] : bandAt(new Date(), { dayOnly: false });
  const input: Omit<SceneInput, "quality"> = {
    village: villageState({ scene, crest: crest ?? null, firstSession }),
    drawn: drawnLevels(levels, shownStages),
    growth: null,
    // G8L-90: the roof coins on the hero's best buildings, a tie kept by the ones shown last (shownBest)
    training,
    light: lightOf(band),
    band,
    // the campfire's lights follow the flame tier (resolveEffects); nothing else reads it
    flame: scene.flame,
    ...(gagFloor && { gagFloor }),
    season: null,
    event: null,
    biome: "default",
    // the new map's painted layers are on (G8-04); constants/isoPoc.ts ALENTOURS stays the legacy map's until G9
    layers: { paintedGround: true, paintedForest: true, paintedDecor: true },
    mode: "map",
    ...(practice && { practice }),
    day: openedDay,
    // The map owns the party: it gathers on a new `session` key (reduced motion) and overwrites this.
    partyGathering: false,
  };
  // the map itself, blurred, while its sprites decode (the flame read as the streak, alone on an empty field)
  const preview = previewAt(input.village.villageLevel, input.light === "night" ? "night" : "day");
  const isoMap = () =>
    quality === null ? null : (
      <ReducedMotionContext.Provider value={reducedMotion}>
        {/* shortcut: a context, not a prop, because VillageMap was outside this task; make it a prop when VillageMap is next touched. */}
        <ClaimedBasesContext.Provider value={bases}>
          <VillageMapLazy
            input={{ ...input, quality: quality.level }}
            moment={MOMENT_CONTRE_JOUR || RITUEL}
            ritual={RITUEL}
            levelChange={ritual.levelChange}
            onLevelSeen={ritual.onLevelSeen}
            claimable={claimable}
            // paused: the drawer hides the map; a growth in flight and a level ritual due play on under it
            life={{
              focused,
              reducedMotion,
              fige,
              e2e: false,
              paused: drawerOpen && !inFlight && !ritual.levelChange,
            }}
            growth={{
              request,
              onClaim: onGrown,
              ctx: {
                hapticsEnabled,
                soundEnabled,
                fontScale: PixelRatio.getFontScale(),
                captions,
                visualStages,
              },
            }}
            onTap={onTap}
            tapsOff={bulle !== null || villager !== null}
            // the two scrims of heroLayers: the status bar's, and the title block's at the foot
            band={
              home
                ? { top: insets.top + HUD_HEIGHT, bottom: PIED_ACCUEIL, walk: WALK_SCRIM }
                : { top: insets.top + 48, bottom: heroHeight - titleTop + 24, walk: WALK_SCRIM }
            }
            onWalk={setWalk}
            onReady={() => setMapReady(true)}
            waiting={
              preview === null ? null : (
                <Image
                  source={preview}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                  blurRadius={PREVIEW_BLUR}
                />
              )
            }
            selected={bulle}
            recentre={home?.recentre ?? 0}
            // G8L-53: the panel docks at the foot over the tab bar, at most hauteurMaxPanneau tall; the title gives way while it is open
            free={{
              top: insets.top + 12,
              bottom: Math.max(
                0,
                layout.carteH -
                  (height - insets.bottom - HAUTEUR_BARRE - hauteurMaxPanneau(height)) +
                  12,
              ),
            }}
            session={grown}
            onQualityChange={(level) =>
              writeQuality({ level, source: "setting", appVersion, device: quality.device })
            }
          />
        </ClaimedBasesContext.Provider>
      </ReducedMotionContext.Provider>
    );
  // The bottom 14 is what the panel below overlaps (painting). The focus line comes last, where the
  // scrim is darkest: above the name it sat on the bright top of the painting (an aurora on tier 12),
  // secondary text on pale turquoise. The flame shares the name's line, which gives the panel back
  // a whole row. Its box is the skeleton's.
  // G8L-81: walking (pinched in from the opening), the block gives way to one line, name and level. The full block stays
  // laid out, so its measured height, and the band the opening frames in, do not move with the pinch.
  const plie = iso && walk && !titreCache;
  const heroTitle = (
    <YStack
      testID="village-title"
      // The map under the title keeps its drags; the crest keeps its press. Iso: spoken in reading
      // order, after the drawer's strip, which comes first in the tree.
      pointerEvents={titreCache || plie ? "none" : "box-none"}
      importantForAccessibility={titreCache || plie ? "no-hide-descendants" : "auto"}
      accessibilityElementsHidden={titreCache || plie}
      opacity={titreCache || plie ? 0 : 1}
      transition={iso && !reducedMotion ? "quick" : undefined}
      position="absolute"
      t={titleTop}
      l={0}
      r={landscape ? "50%" : 0}
      {...TITLE_BLOCK_STYLE}
      onLayout={measureTitle}
    >
      {titleContent}
    </YStack>
  );
  const heroTitleLine = plie ? (
    <XStack
      testID="village-title-line"
      position="absolute"
      b={0}
      l={0}
      r={landscape ? "50%" : 0}
      px="4"
      pb={TITLE_BLOCK_STYLE.pb}
      items="baseline"
      gap={8}
      pointerEvents="none"
      accessible
    >
      <Text
        fontFamily="heading"
        fontWeight="700"
        fontSize={20}
        color="text"
        numberOfLines={1}
        shrink={1}
      >
        {villageTitle}
      </Text>
      {/* G8L-87: the village's own rank (its tier's name), not the hero's level beside the drawer's "palier": two
          levels side by side read as two competing ones. Unnamed, the title already is the tier's name. */}
      {villageName ? (
        <Text fontSize={13} fontWeight="500" color="textSecondary" numberOfLines={1}>
          {tierName}
        </Text>
      ) : null}
    </XStack>
  ) : null;
  const levelStart = getXpForLevel(scene.level);
  // The home's own layers: a scrim under the strip, the embers, the strip, the villager over the dock.
  const cameoTop = insets.top + HUD_HEIGHT + 8;
  // The word and the number say nothing to a new hero: what the flame is, for who asks.
  const explainFlame = () => {
    haptics.selection();
    getWeeklyQuota()
      .then((quota) =>
        ask({
          title: flameLine,
          // The hero's own bar, in the words the reminders use.
          body: `${t("village.flame_why")}\n\n${t("reminders.flame_gap", { count: quota })}`,
          confirmLabel: t("onboarding.tour_rule_cta"),
        }),
      )
      .catch((error: unknown) => reportError("village.flameWhy", error));
  };
  const homeLayers = home ? (
    <>
      {dialog}
      <LinearGradient
        pointerEvents="none"
        colors={[rawColors.bgOverlaySoft, "transparent"]}
        style={{ position: "absolute", top: 0, left: 0, right: 0, height: cameoTop + 24 }}
      />
      <VillageEmbers heroHeight={titleTop} heroWidth={sceneWidth} tier={scene.tier} />
      {home.tour || titreCache ? null : (
        <VillageHud
          name={villageTitle}
          level={
            home.disclosed?.level
              ? {
                  value: scene.level,
                  title: t("village.level_line", { level: scene.level }),
                  progress:
                    ((scene.totalXp - levelStart) / (getXpForLevel(scene.level + 1) - levelStart)) *
                    100,
                }
              : null
          }
          flame={
            home.disclosed?.level && chip.kind === "lit"
              ? { days: formatCount(language, chip.count), label: flameLine, onPress: explainFlame }
              : null
          }
          crest={
            crest ? (
              <Pressable
                testID="village-crest"
                accessibilityRole="button"
                accessibilityLabel={t(`village.crest_why_title_${crest.animal}`)}
                onPress={openCrestWhy}
              >
                <Crest crest={crest} size={HUD_CREST} />
              </Pressable>
            ) : null
          }
          // The plate is one button: what it shows is only heard if its label says it.
          villageLabel={[
            villageTitle,
            home.disclosed?.level ? t("village.level_line", { level: scene.level }) : null,
            t("village.drawer_open", { tier: scene.tier }),
          ]
            .filter(Boolean)
            .join(". ")}
          onOpenVillage={openDrawer}
        />
      )}
      <VillagerCameo
        band={
          home.tour || titreCache || titleTop - cameoTop < FIGURE_FLOOR
            ? null
            : {
                top: cameoTop,
                height: titleTop - cameoTop,
                figureHeight: Math.min(titleTop - cameoTop, Math.round(columnWidth * 0.45), 200),
              }
        }
      />
    </>
  ) : null;
  // What lies over the painting or the map, in the hero: scrims, embers, title, the villager.
  const heroLayers = homeLayers ?? (
    <>
      {/* Top scrim so the status bar stays readable over bright artwork */}
      <LinearGradient
        pointerEvents="none"
        colors={[rawColors.bgOverlaySoft, "transparent"]}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: insets.top + 48,
        }}
      />

      {/* Bottom scrim dissolves the artwork into the page; the title sits over it, further
      down this list. */}
      <LinearGradient
        pointerEvents="none"
        colors={["transparent", rawColors.bgOverlay, rawColors.bgDark]}
        locations={iso ? [0, 0.8, 1] : [0, 0.66, 0.94]}
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          // Iso: the title's part only, so the map stays lit under a light overlay.
          height: iso
            ? plie
              ? WALK_SCRIM
              : heroHeight - titleTop + 24
            : Math.max(Math.round(heroHeight * 0.62), heroHeight - titleTop + 24),
          // Gone with the title (no fade: a gradient has no opacity transition of its own).
          opacity: titreCache ? 0 : 1,
        }}
      />

      {/* Handed only the part of the hero above the title: a mote that started inside the
      title block fell on the status line and read as a full stop ("Divin ."). */}
      {/* Under the title, over the scrim: the scrim is near-opaque over the lower half of the
      hero, so embers drawn before it would simply not be there, and one drawn over the
      title fell on the crest and read as a ring. */}
      <VillageEmbers heroHeight={titleTop} heroWidth={sceneWidth} tier={scene.tier} />

      {heroTitle}
      {heroTitleLine}

      {/* The one floating villager in the app: part of the painting, above the title, so it
      scrolls with it and the cards below are never under it. Its zone is this band. */}
      <VillagerCameo band={titreCache ? null : villageCameoBand(width, height, insets.top)} />
    </>
  );

  // What the list showed, in one place: the painting's page scrolls it under the scene, the iso page
  // keeps it in the drawer. Leaving the drawer first lets the map show what the tap does.
  const openFromList = (building: VillageBuilding) => {
    setDrawerOpen(false);
    // Iso: the building's panel on the map, not the old sheet.
    if (iso) onTap({ kind: "building", ownerId: entityId("building", building.code) });
    else openBuilding(building);
  };
  const claimAll = () => claimRequested(upgradable, "list");
  const panel = (
    <>
      {home?.disclosed ? <OathStrip swornOnly={!home.disclosed.oathStrip} /> : null}
      <VillageTier
        progress={getTierProgress(scene.level, scene.totalXp)}
        name={villageName || tierName}
        complete={complete}
        openDeeds={openDeeds}
        language={language}
      />
      {upgradable.length >= 2 ? (
        <AppButton
          testID="village-claim-all"
          variant="outline"
          onPress={claimAll}
          accessibilityRole="button"
          accessibilityLabel={t("village.claim_all")}
        >
          {t("village.claim_all")}
        </AppButton>
      ) : null}
      <NextToRise
        building={next}
        dayOne={dayOne}
        language={language}
        feeds={feeds}
        onOpen={openFromList}
      />
      {growth.length > 0 ? (
        <SinceLastQuest growth={growth} buildings={scene.buildings} language={language} />
      ) : null}
      <Families
        families={families}
        risen={risen}
        next={next?.code ?? null}
        language={language}
        stones={yearsView?.years.stones.length ?? 0}
        ready={readySet}
        onClaim={(building) => claimRequested([building.code], "list")}
        onOpen={openFromList}
      />
      {yearsView ? (
        <Banners banners={yearsView.years.banners} names={yearsView.names} language={lang} />
      ) : null}
      <YStack gap={6}>
        <Text fontSize={12} lineHeight="17px" color="textSecondary" fontStyle="italic">
          {weather}
        </Text>
        <Text fontSize={11.5} lineHeight="17px" color="textSecondary" opacity={0.75}>
          {t("village.foot")}
        </Text>
      </YStack>
    </>
  );

  return (
    <YStack testID="village-screen" flex={1} bg="background" onLayout={measureArea}>
      {iso ? (
        <>
          {/* The strip comes first in the tree, so TalkBack reads it before anything else; map and
              strip do not overlap, so no zIndex is needed to draw them (Fabric reads zIndex order). */}
          {home ? null : (
            <View
              style={{
                position: "absolute",
                bottom: 0,
                left: 0,
                right: 0,
                flexDirection: "column-reverse",
              }}
            >
              <VillageBandeau
                tier={scene.tier}
                line={next ? quietMilestoneLine(next, feeds, t, language, true) : null}
                onPress={openDrawer}
              />
            </View>
          )}
          <View
            ref={mapBox}
            onLayout={() => mesurerFenetre(mapBox.current, (x, y) => (mapOrigin.current = [x, y]))}
            testID={landscape ? "village-map-side" : "village-hero"}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: layout.carteW,
              height: layout.carteH,
              overflow: "hidden",
            }}
          >
            {isoMap()}
            {heroLayers}
          </View>
        </>
      ) : (
        <XStack flex={1}>
          <Animated.ScrollView
            ref={scrollRef}
            testID="village-scroll"
            style={{ flex: 1 }}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
            onScroll={onScroll}
            scrollEventThrottle={16}
          >
            {/* The scene is the screen: edge to edge, its own title, nothing framing it.
              `overflow="hidden"` is what keeps the parallaxed painting inside its own band
              instead of riding down over the list. */}
            <YStack
              testID="village-hero"
              width="100%"
              height={heroHeight}
              position="relative"
              overflow="hidden"
              onPress={() => {
                haptics.selection();
                setViewerOpen(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={t("village.open_scene")}
            >
              {/* Only the painting moves: it parallaxes, and leans in on the building that just rose.
              The scrims and the title stay anchored. */}
              <Animated.View
                style={[
                  {
                    position: "absolute",
                    top: paintingTop,
                    left: 0,
                    width: sceneWidth,
                    height: columnWidth,
                    transformOrigin: focus ? `${focus.x}% ${focus.y}%` : "50% 50%",
                  },
                  paintingMotion,
                ]}
              >
                <Image
                  source={getVillageTierAsset(scene.tier)}
                  style={{ width: "100%", height: "100%" }}
                  contentFit="cover"
                  transition={300}
                />
              </Animated.View>
              {heroLayers}
            </YStack>

            {/* The panel rides up over the painting's last 14 dp, so the list reads as the scene's
              own ground rather than a second screen stacked under it. */}
            <YStack
              bg="bgDark"
              borderTopWidth={1}
              borderColor="glassBorder"
              borderTopLeftRadius={16}
              borderTopRightRadius={16}
              px="4"
              pt="4"
              gap={18}
              mt={-14}
              {...sectionAnim}
            >
              {panel}
            </YStack>
          </Animated.ScrollView>
        </XStack>
      )}

      {/* Pinned outside the scroll: the status bar is transparent, so without this the list slid
          under the clock and the two read as one line. The scrim inside the painting only covers
          the painting, and it scrolls away with it. Iso: no scroll, the map's own top scrim does it. Invisible at rest (`statusScrimStyle`): drawn
          always, it was an opaque band across the top of a painting meant to run full-bleed. */}
      {iso ? null : (
        <Animated.View
          testID="village-status-scrim"
          pointerEvents="none"
          style={[
            {
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              height: insets.top,
              zIndex: 2,
            },
            statusScrimStyle,
          ]}
        >
          {/* Opaque: at 0.92 the list still read as ghost text behind the clock. */}
          <View style={{ flex: 1, backgroundColor: rawColors.bgDark }} />
        </Animated.View>
      )}

      {rewardOpen ? (
        <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
          <VillageReward
            growth={growth}
            buildings={scene.buildings}
            language={language}
            // Under the shield and the name, never over them: on a small screen half the hero
            // is still inside the title block.
            top={Math.max(Math.round(heroHeight * 0.5), titleTop + titleHeight + 8)}
            onDismiss={dismissReward}
          />
        </View>
      ) : null}

      {viewerOpen ? (
        <VillageSceneViewer
          tier={scene.tier}
          title={villageName || tierName}
          onClose={() => setViewerOpen(false)}
        />
      ) : null}

      {drawerMounted ? (
        <VillageDrawer open={drawerOpen} onClose={closeDrawer}>
          {panel}
        </VillageDrawer>
      ) : null}

      <CrestSheet
        view={crestView}
        crest={crest ?? null}
        onView={setCrestView}
        onClose={() => setCrestView(null)}
        onChanged={loadScene}
      />

      {iso && scene ? (
        <BuildingBubble
          code={bulle}
          buildings={scene.buildings}
          ready={readySet}
          language={language}
          feeds={feeds}
          years={yearsView}
          baseRankOf={(code) => baseRankOf(scene.buildings, code)}
          zone={{ w: layout.carteW, h: layout.carteH }}
          onClose={fermerBulle}
          onClaim={(code) => claimRequested([code], "map")}
          onFollow={(code) => onTap({ kind: "building", ownerId: entityId("building", code) })}
        />
      ) : null}

      {iso ? (
        <VillagerBubble
          villager={villager}
          day={villagerDay}
          zone={{ w: layout.carteW, h: layout.carteH }}
          onClose={fermerVillageois}
        />
      ) : null}

      {sheetMounted ? (
        <VillageDetailSheet
          selected={selected}
          onClose={closeDetail}
          language={language}
          feeds={feeds}
          years={yearsView}
          ready={readySet}
          onClaim={(building) => claimRequested([building.code], "sheet")}
          bottomInset={insets.bottom}
        />
      ) : null}
    </YStack>
  );
}
