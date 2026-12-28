import { Image } from "expo-image";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import type { TFunction } from "i18next";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { BackHandler, ScrollView, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type ColorTokens, H2, XStack, YStack } from "tamagui";
import { DoneToday } from "@/components/adventures/DoneToday";
import { NarrativeModal } from "@/components/adventures/NarrativeModal";
import { AppButton, AppIconButton } from "@/components/common/AppButton";
import { Card } from "@/components/common/Card";
import { MuscleKnight } from "@/components/common/MuscleKnight";
import { Paragraph } from "@/components/common/Paragraph";
import { Skeleton, SkeletonCard } from "@/components/common/Skeleton";
import { StatusBand } from "@/components/common/StatusBand";
import { Tag } from "@/components/common/Tag";
import { Text } from "@/components/common/Text";
import { useToast } from "@/components/common/Toast";
import { LightWeekNote } from "@/components/home/LightWeekNote";
import { ChevronLeft, Pencil, Repeat, Sparkles } from "@/components/icons";
import { ExercisePickerSheet } from "@/components/quests/ExercisePickerSheet";
import { levelLabel } from "@/components/quests/levelLabel";
import { QuestConfigCard } from "@/components/quests/QuestConfigCard";
import { QuestExerciseRow } from "@/components/quests/QuestExerciseRow";
import { ShareQuestButton } from "@/components/quests/QuestFileButtons";
import { restsBetweenExercises } from "@/components/quests/questShape";
import { SetAsideToggle } from "@/components/quests/SetAsideToggle";
import { WarmupPreview } from "@/components/quests/WarmupPreview";
import { goalOf } from "@/constants/adventureShelves";
import { type ArtSource, getQuestAsset } from "@/constants/assetMap";
import { rankSwapCandidates, type SwapReason } from "@/constants/exerciseFilters";
import { questHeaderHeight } from "@/constants/layout";
import { DIFFICULTY_TEXT_TOKENS } from "@/constants/rawColors";
import {
  applyQuestConfig,
  Difficulty,
  estimateQuestSeconds,
  estimateQuestXp,
  formatDurationEstimate,
  getQuestById,
  getQuestConfig,
  indexExercises,
  isUserQuest,
  type QuestConfig,
  saveQuestConfig,
  withoutSlotSwap,
} from "@/db";
import { getAdventureStepNarrative, getRunStepPlace } from "@/db/adventures-narrative";
import { type Exercise, listExercises, pickableExercises } from "@/db/exercises";
import {
  estimateDistanceSeconds,
  hasOutdoorSlot,
  isMountedOuting,
  isOutingSession,
  outingGoal,
  pricedLocomotion,
} from "@/db/expeditions";
import { isLightWeekRunning, lightenRounds } from "@/db/lightWeek";
import { preferences } from "@/db/preferences";
import { getCached } from "@/db/queryCache";
import { loadDefaultLevels, loadSwapJournal, type SwapJournal } from "@/db/questConfig";
import { questMuscles } from "@/db/questMuscles";
import type { Quest } from "@/db/quests";
import type { DifficultyCode, EquipmentCode } from "@/db/schema";
import { formatCount, formatTargetValue } from "@/db/targets";
import { outingXpPerMinute } from "@/db/xp";
import { useSetAside } from "@/hooks/useSetAside";
import { adventureHref, parseAdventureOrigin } from "@/src/adventureOrigin";
import { localizedText, localizedTitle } from "@/src/i18n/localized";
import { reportError } from "@/src/reportError";
import { keepIfSame } from "@/src/sameContent";
import { useSessionStore } from "@/stores/session";
import { useSettingsStore } from "@/stores/settings";

/**
 * The quest on screen, and the level it was built at.
 *
 * The level rides with it because the two must be read together: `config.level` flips the instant
 * a chip is tapped, the quest at that level arrives later, and pricing one against the other
 * showed a number that belonged to no session. A hero tapping Hard on Chop Wood watched "+126 XP"
 * for about 270 ms before "+104" (device audit 2026-09-15, §2.5).
 */
type LoadState =
  | { status: "loading"; quest: Quest | null; questLevel: Difficulty }
  | { status: "ready"; quest: Quest; questLevel: Difficulty }
  | { status: "error"; quest: Quest | null; questLevel: Difficulty; message: string };

/** No path means no cover — the header simply does not render. Every other form, bundled key or
 *  a hero's `data:` photo, `getQuestAsset` resolves. */
function resolveQuestImage(path?: string | null): ArtSource | null {
  return path ? getQuestAsset(path) : null;
}

/**
 * An outing's XP, priced at the same estimate the duration tag shows rather than at its slots'
 * own targets.
 *
 * Duration and distance mode both produce an estimate, and only one of them — the duration
 * branch, when the slots' seconds are left untouched — happens to already agree with what the
 * slots themselves are worth. Scaling every slot's target to the estimate makes both modes true
 * by construction instead of by coincidence, which is what let the distance branch drift: "≈ 36
 * min" for 3 km while the XP tag still priced whatever the slot's seconds happened to be.
 */
function estimateOutingXp(quest: Quest, level: DifficultyCode, estimatedSeconds: number): number {
  const targetSeconds = quest.exercises.reduce((sum, qex) => sum + qex.target.value, 0);
  const scale = targetSeconds > 0 ? estimatedSeconds / targetSeconds : 1;
  const exercises = quest.exercises.map((qex) => ({
    exercise: qex.exercise,
    target: { ...qex.target, value: qex.target.value * scale },
  }));
  return estimateQuestXp({ rounds: quest.rounds, exercises }, level);
}

/** Stable empty list, so the sheet's props do not change identity on every render. */
const EMPTY_CANDIDATES: ReturnType<typeof rankSwapCandidates> = [];

/**
 * Why a substitute is offered, in one line under the muscles — the slot `ExerciseRow` already
 * keeps for the catalogue's ladder marker. One caption, never a row of badges: a difficulty chip
 * and a progress bar per row were both refused on this component for the catalogue, and a wall of
 * labels would be no kinder here.
 */
function swapReasonLabel(reason: SwapReason | null | undefined, t: TFunction): string | null {
  if (reason === "easier") return t("quests.swap_reason_easier");
  if (reason === "harder") return t("quests.swap_reason_harder");
  if (reason === "same_pattern") return t("quests.swap_reason_pattern");
  if (reason === "same_family") return t("quests.swap_reason_family");
  return null;
}

// The Journal's difficulty breakdown (components/journal/JournalStats.tsx) reads as "this colour
// means this level": easy success green, medium primary braise, hard error red. Success and error
// are light fills and take ink (rule 1 of the 2026-10 refresh); primary takes onPrimary.
// AppButton picks the label from the fill: bgDark on success/error, onPrimary on primary.
const LEVEL_CHIP_COLORS: Record<Difficulty, { bg: ColorTokens }> = {
  [Difficulty.Easy]: { bg: "success" },
  [Difficulty.Medium]: { bg: "primary" },
  [Difficulty.Hard]: { bg: "error" },
};

function LevelChip({
  value,
  level,
  onSelect,
}: {
  value: Difficulty;
  level: Difficulty;
  onSelect: (value: Difficulty) => void;
}) {
  const { t } = useTranslation();
  const active = value === level;
  const colors = LEVEL_CHIP_COLORS[value];

  return (
    <AppButton
      onPress={() => onSelect(value)}
      fullWidth={false}
      height={40}
      // 40 is under the 44×44 floor. Vertical only: these sit in a row, and widening them
      // sideways would make neighbouring chips fight over the same pixels.
      hitSlop={{ top: 4, bottom: 4 }}
      px="3"
      variant={active ? "primary" : "outline"}
      backgroundColor={active ? colors.bg : "surface"}
      borderColor={active ? colors.bg : "borderStrong"}
      borderWidth={1}
      fontSize={14}
    >
      {levelLabel(value, t)}
    </AppButton>
  );
}

// ponytail: 630-line screen — quest detail, boss preview, narrative gate and session start in
//           one component. Ceiling: every new branch is another path nobody can hold in their
//           head. Split the narrative gate out first if it grows again.
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: see the ponytail note above
export default function QuestDetails() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const { showError } = useToast();
  const params = useLocalSearchParams<{
    id?: string | string[];
    level?: string;
    runStepId?: string;
    adventureId?: string | string[];
    adventureFrom?: string | string[];
    from?: string | string[];
    session?: string | string[];
  }>();
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  // The action alone: this screen stays mounted under the session it starts, and a whole-store
  // subscription re-rendered it, unseen, on every set and every rest.
  const startSession = useSessionStore((s) => s.startSession);

  const questId = useMemo(() => {
    const raw = params.id;
    const v = Array.isArray(raw) ? raw[0] : raw;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }, [params]);

  const runStepId = useMemo(() => {
    const raw = params.runStepId;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }, [params.runStepId]);

  // Opened as a session of an adventure: which one it is, and what the adventure is for.
  const [place, setPlace] = useState<Awaited<ReturnType<typeof getRunStepPlace>>>(null);
  useFocusEffect(
    useCallback(() => {
      let stale = false;
      (runStepId ? getRunStepPlace(runStepId) : Promise.resolve(null))
        .then((next) => {
          if (!stale) setPlace(next);
        })
        .catch((error: unknown) => reportError("quest.adventurePlace", error));
      return () => {
        stale = true;
      };
    }, [runStepId]),
  );
  const placeGoal = place ? goalOf(place.adventure) : null;

  const initialLevel = useMemo((): Difficulty => {
    if (params.level === "easy") return Difficulty.Easy;
    if (params.level === "hard") return Difficulty.Hard;
    if (params.level === "medium") return Difficulty.Medium;
    return Difficulty.Medium;
  }, [params.level]);

  const [config, setConfig] = useState<QuestConfig>(() => ({ level: initialLevel }));
  const level = config.level;
  const [state, setState] = useState<LoadState>(() => {
    const cached = questId != null ? getCached<Quest>(`quest:${questId}:${initialLevel}`) : null;
    return cached
      ? { status: "ready", quest: cached, questLevel: initialLevel }
      : { status: "loading", quest: null, questLevel: initialLevel };
  });
  /**
   * Whether the hero's saved config has been read once.
   *
   * The quest load waits for it. Without the wait the two focus effects raced: the quest was
   * fetched at medium, the whole screen rendered, the saved level arrived, and everything was
   * fetched and rendered again. On a quest saved at hard that was two `getQuestById` and two full
   * renders of a 900-line screen for one open.
   */
  const [configRead, setConfigRead] = useState(false);
  // An accepted light week takes a round off a quest whose rounds the hero never set (db/lightWeek).
  const [lightWeek, setLightWeek] = useState(false);
  /**
   * Every slot is an outing, so the screen is presenting a way out rather than a workout.
   *
   * Read off the *unconfigured* quest, and that is what breaks the circle: the level decides which
   * template is fetched, so it cannot wait for the configured quest that the level builds. Only a
   * swap can change a slot's style, and one that swaps the last outdoor slot for push-ups is rare
   * enough to be worth a level that stays at medium until the next focus.
   */
  const isOuting = state.quest ? isOutingSession(state.quest) : false;
  /**
   * The level this screen loads, prices and starts at — one derivation for its three readers,
   * because they used to be three copies of `config.level` and a mismatch between any two of them
   * is a session that runs at a length the screen never showed.
   *
   * An outing has no level: it stretches the duration the hero set by hand (675 / 900 / 1125 s)
   * and multiplies the payout (×0.9 / ×1 / ×1.2) for a walk that is paid for its ground anyway.
   * The route's `?level=` is ignored with it — there is nothing for it to choose.
   */
  const effectiveLevel = isOuting ? Difficulty.Medium : config.level;

  // The catalogue and the hero's kit: what a substitution picks from, and how it is ordered.
  // Loaded with the quest rather than in their own effect, so a swapped slot never paints its
  // original movement for a frame first.
  const [catalogue, setCatalogue] = useState<Exercise[]>([]);
  // What a swapped-in movement is progressed on (`applyConfigToSlots`). Reloaded when the swaps
  // change, so it reads the same history `loadConfiguredQuest` reads for Home.
  // ponytail: a fresh swap renders on the slot's own number for one frame, until this lands. The
  // ceiling is one frame; the fix is to load the swap's history inside `applySwap`.
  const [swapJournal, setSwapJournal] = useState<SwapJournal>({ history: new Map() });
  const swaps = config.swaps;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `lightWeek` is the re-read trigger: the journal is read frozen while a week runs, and live once it ends.
  useEffect(() => {
    let live = true;
    loadSwapJournal({ swaps })
      .then((journal) => {
        if (live) setSwapJournal(journal);
      })
      .catch((e: unknown) => reportError("quest.swap_journal", e));
    return () => {
      live = false;
    };
  }, [swaps, lightWeek]);
  const [owned, setOwned] = useState<ReadonlySet<EquipmentCode> | null>(null);
  const [setAsideIds, setSetAsideIds] = useState<ReadonlySet<number>>(new Set());
  const [leaveOut, setLeaveOut] = useState(false);
  const { setAside, putBack } = useSetAside();
  /** The `quest_exercises` row whose picker is open, if any. */
  const [swapFor, setSwapFor] = useState<number | null>(null);
  const [narrative, setNarrative] = useState<string | null>(null);
  const [showNarrative, setShowNarrative] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  /** Height of the pinned start bar, so the scroll reserves exactly what the bar takes. */
  const [startBarHeight, setStartBarHeight] = useState(0);
  // Whether the route's level has already been applied once. A route level (an adventure step
  // picks one) should win on the first load, but not re-win on every later refocus — opening an
  // exercise sheet and coming back must not snap a hero's own choice back to it.
  const routeLevelConsumed = useRef(false);

  // The screen stays mounted under the session; without this, coming back would leave
  // the start button stuck on "Starting…" forever.
  const [outingGps, setOutingGps] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setIsStarting(false);
      // The goal sheet may have flipped it since the last visit.
      preferences
        .getOutingGps()
        .then(setOutingGps)
        .catch((e: unknown) => reportError("quest.outingGps", e));
    }, []),
  );

  const load = useCallback(
    (id: number, nextLevel: Difficulty) => {
      // What this screen last served at that level paints at once, and the read below only
      // revalidates it. A level chip used to blank the screen to a loading state and back, two
      // renders of the whole quest before the chip even lit.
      const cached = getCached<Quest>(`quest:${id}:${nextLevel}`);
      setState((s) =>
        cached
          ? { status: "ready", quest: cached, questLevel: nextLevel }
          : { status: "loading", quest: s.quest, questLevel: s.questLevel },
      );
      // A promise chain rather than `try`: the React Compiler cannot lower a conditional inside
      // one, and skipped this whole screen over it.
      return Promise.all([
        getQuestById(id, nextLevel),
        listExercises(),
        preferences.getOwnedEquipment(),
        preferences.getSetAsideExercises(),
      ])
        .then(([quest, exercises, ownedList, aside]) => {
          if (!quest) {
            setState({
              status: "error",
              quest: null,
              questLevel: nextLevel,
              message: t("quests.not_found"),
            });
            return;
          }
          setCatalogue(exercises);
          // null means the question was never answered — "allow everything", as everywhere else.
          setOwned(ownedList === null ? null : new Set(ownedList));
          setSetAsideIds(new Set(aside.map((e) => e.id)));
          setState({ status: "ready", quest, questLevel: nextLevel });
        })
        .catch((e: unknown) => {
          reportError("quest.load", e);
          const message = t("errors.generic");
          setState((s) => ({ ...s, status: "error", message }));
        });
    },
    [t],
  );

  // On focus, not on mount: coming back from the editor must show the edited quest.
  //
  // After the saved config, not beside it: the level decides which template is fetched, so
  // fetching before the answer is fetching the wrong one and doing it all again. It costs the
  // 0.3 ms of one preference read before the first paint.
  useFocusEffect(
    useCallback(() => {
      if (!questId || !configRead) return;
      // `effectiveLevel`, so an outing saved at hard is fetched at medium. On a cold cache that
      // costs a second read: the first load is what says this is an outing at all, and the effect
      // re-runs once on the answer. A flash of hard targets, then the level a walk actually runs.
      load(questId, effectiveLevel).catch(() => {
        // Error already handled
      });
    }, [questId, configRead, effectiveLevel, load]),
  );

  // What the hero last set on this quest. Re-read on focus, not just on mount: editing a quest
  // you wrote drops its overrides, and the screen underneath must not keep showing them.
  // A level passed in the route (an adventure step picks one) outranks the remembered one — but
  // only the first time this screen focuses. The route's level wins once — after that the hero's
  // own choice is the saved truth.
  useFocusEffect(
    useCallback(() => {
      if (!questId) return;
      let cancelled = false;

      // With nothing saved and no level in the route, the quest opens where Home would start it.
      Promise.all([
        getQuestConfig(questId),
        params.level ? null : loadDefaultLevels(),
        isLightWeekRunning(new Date()),
      ])
        .then(([saved, defaults, light]) => {
          if (cancelled) return;
          setLightWeek(light);
          const next = saved ?? { level: defaults?.(questId) ?? initialLevel };
          const applyRouteLevel = Boolean(params.level) && !routeLevelConsumed.current;
          if (params.level) routeLevelConsumed.current = true;
          // Same content, same identity: a refocus with nothing saved handed a fresh
          // `{ level }` every time, and the whole `derived` pipeline ran again behind it.
          setConfig((previous) =>
            keepIfSame(previous, applyRouteLevel ? { ...next, level: initialLevel } : next),
          );
          setConfigRead(true);
        })
        .catch((error) => {
          // A missing or corrupt config just means "run the quest as written" — but a corrupt
          // one silently discards the hero's saved rounds/rest/targets, so report it. The quest
          // still loads: the level it loads at is the route's, or medium.
          reportError("quest.config", error);
          setConfigRead(true);
        });

      return () => {
        cancelled = true;
      };
      // `level` is deliberately absent: it is written by this effect, and reading it back would
      // make the two focus effects chase each other.
    }, [questId, params.level, initialLevel]),
  );

  // Not router.back(): this screen is pushed from home, the journal and adventure steps as well
  // as from the gallery, so "back" used to land wherever you came from. A quest belongs to the
  // gallery, and dismissTo unwinds to it — it already sits at the bottom of this tab's stack.
  //
  // A quest opened from an adventure step is the exception: the hero thinks of the adventure as
  // "back", not a gallery they never visited. The chevron honors that richer intent; hardware
  // back still pops structurally to the gallery (anchored in 0b41d31) regardless of origin — the
  // asymmetry is deliberate, not a bug to unify. `navigate` is the honest expression of that intent
  // ("go to that screen", don't grow a stack) — it is not what stops duplicate adventure screens;
  // expo-router downgrades a cross-tab `push` to a `navigate` at the tab boundary regardless of
  // which call is used here, so `push` would behave identically. Not `dismissTo` either — the
  // adventure isn't on this tab's stack to begin with, it lives on the adventures tab's own stack.
  // Where the hero came from, when it changes where "back" means. Only the band's Set up
  // shortcut sets it; every other door leaves it absent and keeps the gallery.
  const fromParam = Array.isArray(params.from) ? params.from[0] : params.from;
  const fromHome = fromParam === "home";
  // The Journal's "do this again" doors (a session's detail, the Stats suggestions). `session`
  // names the detail to come back to; without it, the Journal's own landing page.
  const sessionParam = Array.isArray(params.session) ? params.session[0] : params.session;
  const journalBack =
    fromParam === "journal"
      ? Number.isFinite(Number(sessionParam)) && sessionParam
        ? `/journal/${Number(sessionParam)}`
        : "/journal"
      : null;

  const rawAdventure = Array.isArray(params.adventureId)
    ? params.adventureId[0]
    : params.adventureId;
  const fromAdventure = Boolean(rawAdventure) && Number.isFinite(Number(rawAdventure));

  const goToGallery = useCallback(() => {
    // Every door that leaves for another tab first unwinds this one to the gallery: left on the
    // stack, the quest was what the Quests tab reopened on, and its back jumped to that tab.
    const leaveTo = (href: string, withAnchor = false) => {
      router.dismissTo("/quests");
      if (withAnchor) router.navigate(href as never, { withAnchor });
      else router.navigate(href as never);
    };
    const raw = rawAdventure;
    const adventureId = Number(raw);
    // A malformed deep link (literal "undefined", non-numeric garbage) is truthy but not a real
    // id — Number.isFinite catches it, same guard as questId/adventureId above in this file.
    if (raw && Number.isFinite(adventureId)) {
      // Anchored: an adventures tab never opened would otherwise hold the page alone.
      leaveTo(adventureHref(adventureId, parseAdventureOrigin(params.adventureFrom)), true);
      return;
    }
    // The band's Set up shortcut: the hero was on Home a tap ago, and it is a detour on the way
    // out rather than a visit to a quest. Both backs agree, which is the rule `0b41d318` set;
    // only the destination changes, and only for this one door.
    if (fromHome) {
      // `navigate`, not `dismissTo`: Home is not on this tab's stack, so there is nothing here to
      // unwind to and `dismissTo` simply does nothing. Same reason the adventure case above uses
      // it, and the same mistake the comment there was already warning about.
      leaveTo("/");
      return;
    }
    // `navigate` for the same reason: the Journal is another tab's stack, and its detail (or
    // list) is already on it.
    if (journalBack) {
      leaveTo(journalBack);
      return;
    }
    router.dismissTo("/quests");
  }, [router, rawAdventure, params.adventureFrom, fromHome, journalBack]);

  // Hardware back, which is structural: the stack is anchored on the gallery
  // (`app/(tabs)/quests/_layout.tsx`), so popping lands there whatever the chevron does. Left
  // alone the two would disagree again, which is the exact bug the anchor was added to fix.
  // Only while focused: the screen stays mounted in its tab's stack after the hero leaves, and a
  // listener that outlives the focus captures back everywhere in the app.
  useFocusEffect(
    useCallback(() => {
      if (!fromHome && !journalBack && !fromAdventure) return;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        goToGallery();
        return true;
      });
      return () => sub.remove();
    }, [fromHome, journalBack, fromAdventure, goToGallery]),
  );

  const updateConfig = useCallback(
    (next: QuestConfig, replace?: "targets" | "all") => {
      setConfig(next);
      if (questId == null) return;
      saveQuestConfig(questId, next, { replace }).catch((error) => {
        // Persisting is best-effort: the session still runs with what is on screen. But the
        // config card promises "it comes back next time" — a failed write breaks that promise,
        // so it must at least be reported.
        reportError("quest.saveConfig", error);
      });
    },
    [questId],
  );

  const selectLevel = useCallback(
    (nextLevel: Difficulty) => {
      // A value tuned at one level is not a value for another — 22 stepped at Hard is not what
      // Easy should serve, and a hold pinned by hand stops following the hero's record. Swaps
      // are about the movement, not the level, and stay.
      const { targets: _tuned, ...rest } = config;
      updateConfig({ ...rest, level: nextLevel }, "targets");
    },
    [config, updateConfig],
  );

  const resetConfig = useCallback(() => {
    updateConfig({ level: config.level }, "all");
  }, [config.level, updateConfig]);

  const applySwap = useCallback(
    // `base` for the one caller whose config in state is already stale: setting an exercise
    // aside rewrites saved configs underneath this screen, and pinning on top of the old one
    // wrote back the swaps it had just dropped.
    (questExerciseId: number, exercise: Exercise, base: QuestConfig = config) => {
      // The target override goes with the movement it was tuned for: "20" carried from push-ups
      // onto a one-arm push-up is a bad prescription, and a swap is the hero saying this movement
      // is not right for them. Dropped here rather than in `applyQuestConfig`, which stays a pure
      // projection — `targets[id]` must never mean "a value for a movement no longer in this slot".
      // A filter rather than `{ [key]: _, ...rest }`: the React Compiler cannot lower a computed
      // key in a destructuring, and skipped this whole screen over it.
      const key = String(questExerciseId);
      const targets = Object.fromEntries(
        Object.entries(base.targets ?? {}).filter(([id]) => id !== key),
      );

      updateConfig({
        ...base,
        targets,
        swaps: { ...base.swaps, [key]: exercise.id },
      });
      setSwapFor(null);
    },
    [config, updateConfig],
  );

  // "I can already do this", and its way back. Pinning is the swap above with the movement the
  // quest wrote, so there is one writer of `swaps`; unpinning drops the entry and the target
  // tuned for that movement with it, the same pair `applySwap` keeps together.
  const pinWritten = useCallback(
    (questExerciseId: number, exerciseId: number | null) => {
      if (exerciseId !== null) {
        const written = catalogue.find((exercise) => exercise.id === exerciseId);
        if (written) applySwap(questExerciseId, written);
        return;
      }
      updateConfig(withoutSlotSwap(config, questExerciseId));
    },
    [applySwap, catalogue, config, updateConfig],
  );

  // Everything below — the estimate, the XP preview, the session that gets started — reads the
  // configured quest, so the numbers on screen are the numbers that will run. Memoized: this
  // used to run in the render body, so any unrelated re-render rebuilt the whole quest object
  // and re-ran the color/duration/XP pipeline.
  const derived = useMemo(() => {
    if (!state.quest) return null;
    // The level the loaded quest was *built at*, not the one the chip just flipped to.
    // `applyQuestConfig` reads `config.level` of its own to retarget a swapped movement, so
    // anything that outranks the config here has to outrank it in there too — otherwise an outing
    // generated at medium retargets a swap at hard. Reading `effectiveLevel` here instead priced
    // medium targets with hard's multiplier for the frame between the tap and the new quest.
    const applied = applyQuestConfig(
      state.quest,
      { ...config, level: state.questLevel },
      indexExercises(catalogue),
      swapJournal,
    );
    const quest = lightenRounds(applied, config, lightWeek, isUserQuest(applied));
    // A distance goal is estimated from a nominal pace; a duration is its own estimate. Either
    // way it is what the hero is about to run, so the XP tag below prices that same estimate
    // rather than the slot's own target — the two numbers on this screen must describe one
    // session, not two.
    const estimatedSeconds =
      config.distanceM !== undefined && isOuting
        ? estimateDistanceSeconds(config.distanceM, isMountedOuting(quest))
        : estimateQuestSeconds(quest);
    return {
      quest,
      // The rounds before a light week took one: the stepper edits these, never the lightened
      // figure, or one tap on "-" would save the week's number into the quest for good.
      baseRounds: applied.rounds,
      // The configured quest, so a swapped movement relights the knight.
      muscles: isOuting ? null : questMuscles(quest.exercises),
      questTitle: localizedTitle(quest, language),
      questDesc: localizedText(quest, "description", language),
      estimatedSeconds,
      estimate: formatDurationEstimate(estimatedSeconds, language),
      xpReward: isOuting
        ? estimateOutingXp(quest, state.questLevel, estimatedSeconds)
        : estimateQuestXp(quest, state.questLevel),
    };
  }, [
    state.quest,
    state.questLevel,
    config,
    language,
    isOuting,
    catalogue,
    lightWeek,
    swapJournal,
  ]);

  // The slot being replaced, and what can go in it. Ranked here rather than inside the sheet:
  // the sheet renders the order it is given, which is what lets the editor and this screen share
  // it without a mode flag.
  const swapSlot = derived?.quest.exercises.find((qex) => qex.id === swapFor) ?? null;
  // `pickableExercises` here and not on `catalogue`: the line above resolves the slot's current
  // movement by id, and a retired one still has to render as the thing you are replacing.
  const swapCandidates = swapSlot
    ? rankSwapCandidates(pickableExercises(catalogue), swapSlot.exercise, owned).filter(
        // After the ranking: a set-aside rung removed first would cut the ladder walk at the gap.
        (c) => !setAsideIds.has(c.exercise.id),
      )
    : EMPTY_CANDIDATES;
  const swapReasons = new Map(swapCandidates.map((c) => [c.exercise.id, c.reason] as const));

  if (!questId) {
    return (
      <YStack flex={1} bg="background" justify="center" items="center" p="6" gap="3">
        <Text fontWeight="700" fontSize={18} color="text">
          {t("quests.invalid_id")}
        </Text>
        <AppButton fullWidth={false} variant="outline" onPress={goToGallery}>
          {t("quests.go_back")}
        </AppButton>
      </YStack>
    );
  }

  const quest = derived?.quest ?? null;
  const questTitle = derived?.questTitle ?? "";
  const questDesc = derived?.questDesc ?? "";
  const estimate = derived?.estimate ?? null;
  const xpReward = derived?.xpReward ?? null;
  const muscles = derived?.muscles ?? null;
  // The tariff behind that number, when there is one. `pricedLocomotion` rather than the strict
  // predicate above: a mixed quest has no marker and still pays its walking at a walk's rate.
  const outingLoco = state.quest ? pricedLocomotion(state.quest) : null;
  const outingRate = outingLoco === null ? null : outingXpPerMinute(outingLoco);

  /**
   * Not `isOuting`. The notice answers "will Android ask me for my position", and what decides
   * that is `hasOutdoorSlot`, the generous predicate the session store starts the tracker on: a
   * quest that walks ten minutes and then does push-ups in the yard is measured, so it asks, so
   * it has to say so first. Gated on the strict predicate, that hero met the system dialog during
   * the countdown with nothing having warned them, which is the whole job this line has.
   */
  const willReadPosition = quest ? hasOutdoorSlot(quest) : false;

  const proceedToSession = async () => {
    // The isStarting guard is what stops a double-tap from starting two sessions while the
    // boss fight loads; it resets on the next focus (coming back from the session).
    if (!quest || isStarting) return;
    setIsStarting(true);

    // The body and its error path apart, for the React Compiler: see `load`.
    const begin = async () => {
      // `state.questLevel`, not `effectiveLevel`: the quest object is at that level, and a
      // session started with the other one is priced at a level its targets were never generated
      // for. They differ only while a level change is still in flight.
      //
      // Awaited on purpose: startSession loads the boss fight and the warm-up preference before it
      // populates the store, and the session screen redirects home if it mounts on an empty one.
      // The last "GPS : oui / non" (the chip on the goal sheet): an outing measured by GPS begins as
      // it always did, the other one asks for no position. A workout has no such choice, and
      // neither has a mixed quest: its row keeps no `outing`, so a typed distance has nowhere to go.
      const gps = isOutingSession(quest)
        ? await preferences.getOutingGps().catch((e: unknown) => {
            reportError("quest.outingGps", e);
            return true;
          })
        : true;
      await startSession(quest, state.questLevel, {
        gps,
        adventureRunStepId: runStepId,
        // Derived here rather than in the store: this screen is the one that just let the hero
        // edit the config, so it is the one that knows what they set out to do. The quick door
        // on Home passes `null` instead, which is the whole of "no number on it".
        goal: outingGoal(quest, config.distanceM ?? null),
      });
      router.push("/session" as never);
    };
    await begin().catch((error: unknown) => {
      setIsStarting(false);
      reportError("quest.startSession", error);
      showError(t("quests.start_error"));
    });
  };

  const handleStart = async () => {
    if (!quest) return;

    if (runStepId) {
      const text = await getAdventureStepNarrative(runStepId, language).catch((error: unknown) => {
        // Deliberate fall-through: no narrative is a fine session, so the hero still trains.
        reportError("quest.introNarrative", error);
        return null;
      });
      if (text) {
        setNarrative(text);
        setShowNarrative(true);
        return;
      }
    }

    await proceedToSession();
  };

  const headerImage = resolveQuestImage(quest?.imagePath);

  return (
    <YStack flex={1} bg="background">
      {/* Measured, not guessed. The bar below is taller on an outing (it carries the location
          notice) and taller again at a large system font size, and the hand-counted 140 it used
          to reserve left two pixels of margin. Same pattern as the editor's save bar. */}
      <ScrollView contentContainerStyle={{ paddingBottom: startBarHeight + 24 }}>
        <YStack p="5" pt={insets.top + 12} gap="4">
          <XStack items="center" justify="space-between">
            <XStack items="center" gap="3">
              <AppIconButton
                onPress={goToGallery}
                accessibilityRole="button"
                accessibilityLabel={t("quests.go_back")}
              >
                <ChevronLeft size={22} color="text" strokeWidth={2.5} />
              </AppIconButton>

              <XStack items="center" gap="2">
                <Sparkles size={18} color="text" />
                <Text fontFamily="heading" fontWeight="700" fontSize={20} color="text">
                  {place
                    ? t("adventures.step_progress", { current: place.current, total: place.total })
                    : t("quests.details_title")}
                </Text>
              </XStack>
            </XStack>

            <XStack items="center" gap="2">
              {/* Says whose quest this is before the pencil implies it. Same word the gallery
                card and the movement rows wear. */}
              {quest && isUserQuest(quest) ? (
                <Tag label={t("common.hero_badge")} tone="primary" />
              ) : null}
              {/* Nothing on an outing: it is started at medium and the chips below are gone
                  with it, so a badge naming a level would name a decision nobody made. */}
              {isOuting ? null : (
                <Tag
                  testID="quest-level-tag"
                  label={levelLabel(level, t)}
                  textColor={DIFFICULTY_TEXT_TOKENS[level]}
                />
              )}
              {/* Only quests written in the app may be edited: seed content is shared. */}
              {quest && isUserQuest(quest) ? (
                <AppIconButton
                  onPress={() => router.push(`/quests/edit?id=${quest.id}` as never)}
                  accessibilityRole="button"
                  accessibilityLabel={t("quests.edit_quest")}
                >
                  <Pencil size={18} color="text" strokeWidth={2.5} />
                </AppIconButton>
              ) : null}
            </XStack>
          </XStack>

          {place ? (
            <Text testID="quest-adventure-goal" fontSize={15} fontWeight="700" color="text">
              {placeGoal
                ? t(`adventures.goal_${placeGoal.goal}`)
                : localizedTitle(place.adventure, language)}
            </Text>
          ) : null}

          {headerImage ? (
            <YStack
              width="100%"
              height={questHeaderHeight(windowWidth, windowHeight)}
              bg="surface"
              borderWidth={1}
              borderColor="borderStrong"
              rounded="8"
              shadowColor="shadowColor"
              shadowRadius={6}
              shadowOffset={{ width: 0, height: 3 }}
              overflow="hidden"
            >
              <Image
                source={headerImage}
                style={{ width: "100%", height: "100%" }}
                contentFit="cover"
                transition={0}
              />
            </YStack>
          ) : null}

          {state.status === "error" ? (
            <Card bg="surface">
              <YStack gap="2">
                <Text fontWeight="700" fontSize={16} color="text">
                  {t("quests.load_error")}
                </Text>
                <Paragraph color="textSecondary" size="3">
                  {state.message}
                </Paragraph>
                <AppButton
                  fullWidth={false}
                  variant="outline"
                  onPress={() => {
                    load(questId, effectiveLevel).catch(() => {
                      // Error already handled
                    });
                  }}
                >
                  {t("quests.retry")} ↻
                </AppButton>
              </YStack>
            </Card>
          ) : null}

          {state.status === "loading" && !quest ? (
            // Hero image + title card + config card, held at height instead of popping in.
            <YStack gap="4">
              <Skeleton height={200} radius={16} />
              <SkeletonCard>
                <Skeleton height={24} width="60%" />
                <Skeleton height={16} width="80%" />
                <Skeleton height={16} width="40%" />
              </SkeletonCard>
              <SkeletonCard>
                <Skeleton height={120} />
              </SkeletonCard>
            </YStack>
          ) : null}

          {quest ? (
            <Card>
              <YStack gap="2">
                <H2 color="text" fontWeight="700" fontSize={26}>
                  {questTitle}
                </H2>

                <Paragraph color="textSecondary" size="4" lineHeight="22px">
                  {questDesc}
                </Paragraph>

                <XStack gap="2" flexWrap="wrap" pt="2">
                  {/* A count of one is not information. "1 round" and "1 exercise" were the
                      first two things an outing said about itself, and they said nothing: the
                      screen lists its one movement right below. Same knowledge the rest chips
                      below already act on (components/quests/questShape.ts), stated as counts
                      rather than as rests, which is why it is spelled out here and not reused
                      from there. */}
                  {quest.rounds > 1 ? (
                    <Tag
                      label={t("quests.rounds", {
                        count: quest.rounds,
                      })}
                    />
                  ) : null}
                  {/* The knight takes this chip's line: the list below shows how many there are. */}
                  {quest.exercises.length > 1 && !muscles ? (
                    <Tag
                      label={t("quests.exercises", {
                        count: quest.exercises.length,
                      })}
                    />
                  ) : null}
                  {/* One movement means every gap is a round boundary, so this rest is never
                      taken — components/quests/questShape.ts. */}
                  {restsBetweenExercises(quest) ? (
                    <Tag
                      label={t("quests.rest", {
                        // The unit belongs to `formatTargetValue`, not to four translations: the
                        // French one wrote "45s" with no space while every other second in the
                        // app read "45 s", and a 120 s rest read "120s" where a hold reads "2:00".
                        duration: formatTargetValue(
                          { type: "time", value: quest.restSeconds },
                          language,
                        ),
                      })}
                    />
                  ) : null}
                  {estimate ? (
                    <Tag
                      label={t("quests.estimate", {
                        duration: estimate,
                      })}
                    />
                  ) : null}
                  {xpReward != null ? (
                    <Tag
                      label={t("quests.reward_xp", { count: formatCount(language, xpReward) })}
                      textColor="resourceGold"
                    />
                  ) : null}
                  {/* What an outing adds to its number. The one above is what the
                      suggested duration pays; this is what a minute pays, so a hero who goes
                      further can see that further is worth more. */}
                  {outingRate === null ? null : (
                    <Tag label={t("quests.reward_xp_per_minute", { count: outingRate })} />
                  )}
                </XStack>

                {muscles ? <MuscleKnight muscles={muscles} language={language} /> : null}

                {/* No level on an outing. It has no honest effect on a walk — it stretches the
                    duration the hero set by hand and pays ×1.2 for the same ground — and the one
                    number that matters here is the goal, two cards down. */}
                {isOuting ? null : (
                  <>
                    <XStack gap="2" flexWrap="wrap" pt="2">
                      <Text fontWeight="700" color="textSecondary">
                        {t("quests.level")}
                      </Text>
                      <LevelChip value={Difficulty.Easy} level={level} onSelect={selectLevel} />
                      <LevelChip value={Difficulty.Medium} level={level} onSelect={selectLevel} />
                      <LevelChip value={Difficulty.Hard} level={level} onSelect={selectLevel} />
                    </XStack>
                    {/* What the selected level actually does — the chips above already re-derive
                        every number, but nothing said so (2026-08 audit, §06-C). The multipliers
                        are USER_LEVEL_MULTIPLIER (targets) and computeSessionXp (payout). */}
                    <Text fontSize={13} color="textSecondary" pt="1">
                      {level === Difficulty.Easy
                        ? t("quests.level_effect_easy")
                        : level === Difficulty.Hard
                          ? t("quests.level_effect_hard")
                          : t("quests.level_effect_medium")}
                    </Text>
                  </>
                )}
              </YStack>
            </Card>
          ) : null}

          {/* Only where the week really took a round: a quest whose rounds the hero set keeps them. */}
          {!isOuting && quest?.lightened ? (
            <LightWeekNote
              onHome={false}
              onEnded={() => {
                setLightWeek(false);
                // The rungs and targets on screen were read frozen: read them again live.
                load(questId, effectiveLevel).catch(() => {
                  // `load` reports its own errors.
                });
              }}
            />
          ) : null}

          {quest ? (
            <QuestConfigCard
              quest={quest}
              roundsShown={derived?.baseRounds}
              config={config}
              language={language}
              onChange={updateConfig}
              onReset={resetConfig}
              onSwap={setSwapFor}
              onGps={setOutingGps}
            />
          ) : null}

          {/* The configured quest, swaps included: it is what Start hands `startSession`, so
              the warm-up listed here is the one that plays. */}
          {/* Keyed on the set-aside list: the Replace sheet and a slot's "Put back" change it
              without a focus event, and the preview re-reads its context on mount and focus. */}
          {quest ? (
            <WarmupPreview
              key={[...setAsideIds].sort((a, b) => a - b).join(",")}
              quest={quest}
              catalogue={catalogue}
              language={language}
            />
          ) : null}

          {quest ? (
            <YStack gap="3">
              <Text fontWeight="700" fontSize={18} color="text">
                {t("quests.exercises_list")}
              </Text>

              {quest.exercises.map((qex, i) => (
                <QuestExerciseRow
                  key={qex.id}
                  qex={qex}
                  index={i}
                  language={language}
                  showTarget={!(isOuting && config.distanceM !== undefined)}
                  onOpenExercise={() => router.push(`/exercises/${qex.exercise.id}` as never)}
                  onReplace={setSwapFor}
                  onPin={pinWritten}
                  onPutBack={(exerciseId) => {
                    if (!questId) return;
                    putBack({ id: exerciseId })
                      .then(() => load(questId, effectiveLevel))
                      .catch(() => {
                        // Reported where it failed: `useSetAside` and `load` report their own.
                      });
                  }}
                />
              ))}
            </YStack>
          ) : null}

          {/* The hero's own quests only: a seed quest is already on every phone that has Bati.
              Under the list, where the hero has just read what they would be sending. */}
          {quest && isUserQuest(quest) ? <ShareQuestButton questId={quest.id} /> : null}
        </YStack>
      </ScrollView>

      {/* Content scrolls edge-to-edge; this keeps the status bar readable over it. */}
      <StatusBand />

      {quest ? (
        <YStack
          p="4"
          bg="bgDark"
          borderTopWidth={1}
          borderColor="borderStrong"
          gap="2"
          style={{ position: "absolute", bottom: 0, left: 0, right: 0 }}
          onLayout={(e) => setStartBarHeight(e.nativeEvent.layout.height)}
        >
          {/* The one promise made before the promise is needed. `stores/expedition` asks Android
              for the location permission during the countdown, which is the worst moment to meet
              a system dialog with no idea why it is there.

              In the pinned bar rather than in the page: it lived under the config panel, and on a
              Fairphone 6 that put it below the fold while this button stayed on screen the whole
              time. A hero who tapped straight away never read it, which is the entire job it had. */}
          {willReadPosition && (outingGps || !(quest && isOutingSession(quest))) ? (
            <Text testID="quest-location-notice" fontSize={13} color="textSecondary">
              {t("quests.location_notice")}
            </Text>
          ) : null}

          {place?.doneToday ? <DoneToday /> : null}

          <AppButton
            testID="quest-start"
            height={60}
            variant={place?.doneToday ? "outline" : "primary"}
            onPress={() => {
              handleStart().catch(() => {
                // Errors already surfaced via showError inside proceedToSession
              });
            }}
            disabled={isStarting}
            opacity={isStarting ? 0.6 : 1}
          >
            {isStarting
              ? t("quests.starting")
              : t(place ? "quests.start_session" : "quests.start_button")}
          </AppButton>
        </YStack>
      ) : null}

      {swapSlot ? (
        <ExercisePickerSheet
          exercises={swapCandidates.map((c) => c.exercise)}
          // The movement that is there now: the row wears the picker's "already picked" outline,
          // which reads correctly as "this is the one you have".
          pickedIds={[swapSlot.exercise.id]}
          language={language}
          open
          onOpenChange={(next) => {
            if (!next) {
              setSwapFor(null);
              setLeaveOut(false);
            }
          }}
          title={t("quests.swap_exercise")}
          header={
            <SetAsideToggle
              exercise={swapSlot.exercise}
              checked={leaveOut}
              onToggle={setLeaveOut}
            />
          }
          onPick={(exercise) => {
            if (!leaveOut || !questId) {
              applySwap(swapSlot.id, exercise);
              return;
            }
            // Set aside, then pin on the config as it now is on disk: setting aside drops saved
            // swaps and targets naming the exercise, here and in every other quest, and pinning
            // on the copy this screen read before would write them straight back. The reload
            // shows every other slot that served the exercise already replaced.
            const slotId = swapSlot.id;
            // An undo from the toast reloads too: every slot that stood in for it goes back.
            setAside(swapSlot.exercise, () => {
              load(questId, effectiveLevel).catch(() => {
                // `load` reports its own errors.
              });
            })
              .then(() => getQuestConfig(questId))
              .then((saved) => {
                applySwap(slotId, exercise, saved ?? { level: config.level });
                return load(questId, effectiveLevel);
              })
              .catch(() => {
                // Reported where it failed: `useSetAside` and `load` report their own.
              });
          }}
          closeOnPick
          pickAction={<Repeat size={20} color="primaryText" strokeWidth={2.5} />}
          captionFor={(exercise) => swapReasonLabel(swapReasons.get(exercise.id), t)}
          bottomInset={insets.bottom}
        />
      ) : null}

      <NarrativeModal
        visible={showNarrative}
        title={questTitle}
        image={headerImage}
        text={narrative ?? ""}
        onClose={() => {
          setShowNarrative(false);
          proceedToSession().catch(() => {
            // Non-blocking: the hero stays on the quest screen and can tap start again.
          });
        }}
        onDismiss={() => setShowNarrative(false)}
        type="intro"
      />
    </YStack>
  );
}
