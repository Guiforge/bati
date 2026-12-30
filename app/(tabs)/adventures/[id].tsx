import { Image } from "expo-image";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import type { TFunction } from "i18next";
import { memo, useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { BackHandler, ScrollView, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { H2, XStack, YStack } from "tamagui";
import { AdventureFooter } from "@/components/adventures/AdventureFooter";
import { BossPanel } from "@/components/adventures/BossPanel";
import { bossArt } from "@/components/adventures/bossOf";
import { DoneToday } from "@/components/adventures/DoneToday";
import { focusLabel } from "@/components/adventures/focusLabel";
import {
  newHeadline,
  posterHeadline,
  posterWords,
  seriesTotal,
} from "@/components/adventures/galleryRules";
import { ProgrammePoster } from "@/components/adventures/ProgrammePoster";
import { RhythmLines } from "@/components/adventures/RhythmLines";
import { RunGains } from "@/components/adventures/RunGains";
import { starsFor } from "@/components/adventures/replayStars";
import { ShareAdventureButton } from "@/components/adventures/ShareAdventureButton";
import { useLeaveAdventure } from "@/components/adventures/useLeaveAdventure";
import { startLabel, useStartAdventure } from "@/components/adventures/useStartAdventure";
import { AppButton, AppIconButton } from "@/components/common/AppButton";
import { Card } from "@/components/common/Card";
import { Paragraph } from "@/components/common/Paragraph";
import { Skeleton } from "@/components/common/Skeleton";
import { StatusBand } from "@/components/common/StatusBand";
import { Tag } from "@/components/common/Tag";
import { Text } from "@/components/common/Text";
import { useConfirmDialog } from "@/components/common/useConfirmDialog";
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Play,
  Sparkles,
} from "@/components/icons";
import { levelLabel } from "@/components/quests/levelLabel";
import { goalOf, PROGRAMMES } from "@/constants/adventureShelves";
import { type ArtSource, getAdventureAsset, getStepArt } from "@/constants/assetMap";
import { GOAL_SESSIONS, goalThemeOf } from "@/constants/goals";
import { DIFFICULTY_TEXT_TOKENS } from "@/constants/rawColors";
import type { ActiveAdventureRun, AdventureDetails, AdventureStepTemplate } from "@/db";
import {
  getActiveAdventureRun,
  getAdventureDetails,
  getFinishedRunCountsByAdventure,
  getRecentSessionHistory,
  listExercises,
  missingStepQuests,
  offeredFirstStep,
  previewQuest,
  sparedExerciseIds,
  suggestDifficultyFromSessions,
  worksSparedZone,
} from "@/db";
import { type BossFight, getBossFightByAdventure } from "@/db/bossFights";
import { type Chapter, listChapters } from "@/db/chapters";
import { stepDoneToday } from "@/db/dates";
import { canDo, kitOf } from "@/db/equipment";
import { formatDurationEstimate, SESSIONS_PER_WEEK } from "@/db/estimate";
import type { Exercise } from "@/db/exercises";
import { preferences } from "@/db/preferences";
import { getQuestConfig, type QuestConfig, startingDifficulty } from "@/db/questConfig";
import { loadSlotJournal, QUEST_AS_WRITTEN, type SlotJournal, trainingFocus } from "@/db/quests";
import { ADMIN_CREATOR, type EquipmentCode } from "@/db/schema";
import { formatCount } from "@/db/targets";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { adventureWeeksLabel, useReminderPace } from "@/hooks/useReminderPace";
import {
  type AdventureOrigin,
  originRoute,
  parseAdventureOrigin,
  questOriginQuery,
} from "@/src/adventureOrigin";
import { formatList } from "@/src/i18n/list";
import { localizedName, localizedText, localizedTitle } from "@/src/i18n/localized";
import { reportError } from "@/src/reportError";
import { useSettingsStore } from "@/stores/settings";

function resolveImage(
  path: string | null | undefined,
  getAsset: (id: string) => ArtSource,
): ArtSource | null {
  if (!path) return null;
  return getAsset(path);
}

/** What every branch of LoadState carries, so a new field cannot be added to only one of three. */
type LoadedData = {
  activeRun: ActiveAdventureRun | null;
  /** The first session already counts as step 1 (db `offeredFirstStep`): null when it does not. */
  offeredFirst: { performedAt: Date } | null;
  exercisesById: Record<number, Exercise>;
  suggestedDifficulty: "easy" | "medium" | "hard";
  /** Whether the hero's post-session feedback moved that suggestion off their own choices. */
  feedbackAdjusted: boolean;
  /** Null until the campaign's first session creates the fight, and for every non-boss adventure. */
  bossFight: BossFight | null;
  /**
   * The hero's ladder and records for every movement of every step, read with the rest.
   *
   * It is what lets the head card price a step the way the quest screen behind the CTA will. It
   * rides in the load rather than beside the estimate because the estimate also re-runs when the
   * hero moves the difficulty, which no journal read answers.
   */
  journal: SlotJournal;
  /** What the hero swapped in the next session's quest, so the page names what it will run. */
  swaps: QuestConfig["swaps"];
  /** Step indexes whose quest is gone: a run cannot start on them, and the page says why. */
  missing: number[];
  /** The exercises a zone is sparing now, for the line under a hero step that would work it. */
  spared: ReadonlySet<number>;
  /** What the hero said they own. Null: never asked, so nothing is missing. */
  owned: ReadonlySet<EquipmentCode> | null;
  /** The later chapters of the game, and whether each one's turn has come. */
  chapters: Chapter[];
};

type LoadState =
  | ({ status: "loading"; details: AdventureDetails | null } & LoadedData)
  | ({ status: "ready"; details: AdventureDetails } & LoadedData)
  | ({ status: "error"; details: AdventureDetails | null; message: string } & LoadedData);

/** From this font scale (120 %) up a step's painting sits above its text. */
const STACK_STEP_FROM_SCALE = 1.2;

const STEP_ART_STYLE = { width: 56, height: 48, borderRadius: 8 } as const;
/** A step still to come is a place the hero has not been: the art reads, dimmed rather than hidden. */
const LOCKED_ART_STYLE = { ...STEP_ART_STYLE, opacity: 0.55 } as const;

/** How many times it was finished, readable on the art and off it. */
function Stars({ count }: { count: number }) {
  const { t } = useTranslation();
  const stars = starsFor(count);
  if (!stars) return null;
  return (
    <XStack bg="bgLight" rounded="4" px="2" py="1">
      <Text
        fontSize={16}
        fontWeight="700"
        color="resourceGold"
        accessibilityLabel={t("adventures.completed_times", { count })}
      >
        {stars}
      </Text>
    </XStack>
  );
}

function stepTag(status: "locked" | "active" | "completed", started: boolean, boss: boolean) {
  // The check says it; the word goes to a screen reader (`stepLabel`), not across the title.
  if (status === "completed") return null;
  // The monster outranks the status: without it the last step read like any other one.
  if (boss) return "adventures.kind_boss";
  return status === "active" && started ? "adventures.step_active" : null;
}

function StepHeading({
  heading,
  tag,
  stacked,
}: {
  heading: string;
  tag: string | null;
  stacked: boolean;
}) {
  return (
    <XStack
      flexDirection={stacked ? "column" : "row"}
      items="flex-start"
      justify="space-between"
      gap="2"
    >
      <Text
        {...(stacked ? {} : { flex: 1 })}
        fontFamily="heading"
        fontWeight="700"
        fontSize={15}
        color="text"
      >
        {heading}
      </Text>
      {tag ? <Tag label={tag} tone="primary" /> : null}
    </XStack>
  );
}

/**
 * A folded row is read as one sentence, so everything it shows has to be in it. An open one is read
 * through its children, story included.
 */
function stepLabel(
  heading: string,
  locked: boolean,
  { boss, zone, works }: { boss: boolean; zone: boolean; works: string },
  t: TFunction,
) {
  return [
    heading,
    works,
    boss ? t("adventures.kind_boss") : null,
    t(locked ? "adventures.step_locked" : "adventures.step_completed"),
    zone ? t("adventures.zone_step") : null,
  ]
    .filter(Boolean)
    .join(", ");
}

/** Where a step stands, left of its painting: walked, next, or its number. */
function StepMarker({
  status,
  number,
}: {
  status: "locked" | "active" | "completed";
  number: number;
}) {
  return (
    <YStack width={24} self="center" items="center" accessible={false} pointerEvents="none">
      {status === "completed" ? <Check size={16} color="resourceGold" /> : null}
      {status === "active" ? <Play size={14} color="primaryText" fill="currentColor" /> : null}
      {status === "locked" ? (
        <Text fontSize={12} color="textSecondary">
          {number}
        </Text>
      ) : null}
    </YStack>
  );
}

/** Under a step's title: its story once open, what it is made of, and what the hero is sparing. */
function StepDetails({
  index,
  narrative,
  movements,
  works,
  zone,
  duration,
  xp,
}: {
  index: number;
  narrative: string;
  movements: string | null;
  works: string;
  zone: boolean;
  /** "≈ 15 min", empty when unpriced. */
  duration: string;
  /** On the next session only. */
  xp: string | null;
}) {
  const { t } = useTranslation();
  return (
    <>
      {/* The story of a step is told when it opens, never eleven steps early. */}
      {narrative ? (
        <Paragraph color="textSecondary" size="3">
          {narrative}
        </Paragraph>
      ) : null}
      {movements ? (
        <Text testID="adventure-next-movements" fontSize={13} fontWeight="700" color="text">
          {movements}
        </Text>
      ) : null}
      <XStack flexWrap="wrap" columnGap="2">
        {works && !movements ? (
          <Text testID={`adventure-step-${index}-works`} fontSize={12} color="textSecondary">
            {works}
          </Text>
        ) : null}
        {duration && !xp ? (
          <Text fontSize={12} color="textSecondary">
            {duration}
          </Text>
        ) : null}
      </XStack>
      {xp ? <AdventureFooter meta={duration} xp={xp} /> : null}
      {zone ? (
        <Text testID={`adventure-step-${index}-zone`} fontSize={12} color="textSecondary">
          {t("adventures.zone_step")}
        </Text>
      ) : null}
    </>
  );
}

/**
 * One session of the adventure.
 *
 * It was a settings row: a 44 px thumbnail, a truncated line of story, and the sentence "Finish
 * the previous step to unlock it" repeated verbatim under every locked step, while the cover above
 * took 450 px of the same screen (UX audit 2026-09-10). A step sits below the ones that unlock it
 * and carries its number: a locked step says the word to a screen reader only, eleven "Locked" tags
 * broke the titles over three lines.
 */
const AdventureStepRow = memo(function AdventureStepRow({
  step,
  status,
  adventureId,
  origin,
  started,
  boss,
  movements,
  works,
  onContinue,
  zone,
  duration,
  xp,
}: {
  step: AdventureStepTemplate;
  status: "locked" | "active" | "completed";
  adventureId: number;
  origin: AdventureOrigin | null;
  /** A run is under way: without one, the first step is not "in progress", it is only next. */
  started: boolean;
  /** The last step of a campaign that ends on a monster. */
  boss: boolean;
  /** What the next session is made of, at the hero's own rung. */
  movements: string | null;
  /** What a session trains, "Back · Arms": by then its movements may have moved up a rung. */
  works: string;
  onContinue: () => void;
  /** The hero's own quest here would work the zone they are sparing. */
  zone: boolean;
  duration: string;
  /** The next session's reward, null on every other row. */
  xp: string | null;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const langKey = useSettingsStore((s) => s.language);
  // Beside an 88 dp painting, the title column is ~120 dp wide at 130 % and "Étape 2 : La Route
  // de l'Ours" broke mid-word. Past the threshold the painting goes above and the title takes the
  // row. Same node, only its direction changes: no percentage below it measures a conditional parent.
  const stacked = useWindowDimensions().fontScale >= STACK_STEP_FROM_SCALE;

  const stepTitle = localizedTitle(step.quest, langKey);

  // Locked steps stay inert. The active one is the CTA by another door: the quest screen has a
  // Start button whatever opened it, and a session started without the run step's id is a plain
  // quest that never advances the campaign. A hero replayed "Couper du bois" on hard from this row
  // and stayed on it, step 2 locked, however many times they finished it.
  // A completed step opens its quest sheet, withAnchor so the hardware back has somewhere to pop,
  // adventureId so the quest screen's chevron can return here instead of the gallery.
  const openQuest = {
    locked: undefined,
    active: onContinue,
    completed: () =>
      router.push(
        `/quests/${step.questId}?adventureId=${adventureId}${questOriginQuery(origin)}` as never,
        {
          withAnchor: true,
        },
      ),
  }[status];

  const narrative = localizedText(step, "narrative", langKey);

  const stepImage = getStepArt(step.imagePath, step.quest.imagePath);
  const locked = status === "locked";
  const heading = t("adventures.step_title", {
    step: t("adventures.step_label", { count: step.stepIndex + 1 }),
    title: stepTitle,
  });
  const tag = stepTag(status, started, boss);
  // Walked steps fold during a run, so the one to do next is not a screen below the first.
  const folded = locked || (started && status === "completed");

  const next = status === "active";

  return (
    <XStack
      // The status in the id, so an end-to-end flow can assert where the campaign stands
      // rather than only that a session opened (`.maestro/adventure-journey.yaml`).
      testID={`adventure-step-${step.stepIndex}-${status}`}
      flexDirection={stacked ? "column" : "row"}
      items="flex-start"
      gap="2"
      p="2"
      rounded="3"
      bg={`${next ? "surface2" : "transparent"}`}
      opacity={openQuest ? "press:0.6" : undefined}
      onPress={openQuest}
      accessibilityRole={openQuest ? "button" : undefined}
      accessible={locked || undefined}
      accessibilityLabel={folded ? stepLabel(heading, locked, { boss, zone, works }, t) : undefined}
    >
      <XStack gap="2" items="center">
        <StepMarker status={status} number={step.stepIndex + 1} />
        {stepImage ? (
          <Image
            source={stepImage}
            style={locked ? LOCKED_ART_STYLE : STEP_ART_STYLE}
            contentFit="cover"
            accessible={false}
          />
        ) : null}
      </XStack>

      <YStack {...(stacked ? { self: "stretch" } : { flex: 1 })} gap="1">
        <StepHeading heading={heading} tag={tag && t(tag)} stacked={stacked} />
        <YStack testID={next ? "adventure-next-session" : undefined} gap="1">
          <StepDetails
            index={step.stepIndex}
            narrative={folded ? "" : narrative}
            movements={movements}
            works={works}
            zone={zone}
            duration={duration}
            xp={xp}
          />
        </YStack>
      </YStack>
    </XStack>
  );
});

// ponytail: 540-line screen — run state, step list, boss panel and narrative in one place.
//           Ceiling: same as the quest screen. Lift the step list out when it needs its own state.
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: see the ponytail note above
export default function AdventureDetailsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id?: string | string[]; from?: string | string[] }>();
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const pace = useReminderPace();
  const { ask, dialog } = useConfirmDialog();
  const reducedMotion = useReducedMotion();
  const { start, isStarting } = useStartAdventure(ask);
  // The walked sessions are folded away until asked for, so the next one is on screen.
  const [showDone, setShowDone] = useState(false);
  const [finishedCount, setFinishedCount] = useState(0);

  const adventureId = useMemo(() => {
    const raw = params.id;
    const v = Array.isArray(raw) ? raw[0] : raw;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }, [params]);

  // Home's "Continue the adventure" is a detour, not a visit to the Adventures list: back (the
  // chevron and the system one) returns to Home, like the quest screen does for `from=home`. The
  // tab is unwound first, so it does not reopen on this page (`popToTopOnBlur` does the rest).
  // The Journal's boss doors do the same with their own page (`adventureOrigin`).
  const origin = parseAdventureOrigin(params.from);
  const goBack = useCallback(() => {
    if (!origin) return router.back();
    router.dismissTo("/adventures");
    router.navigate(originRoute(origin) as never);
  }, [router, origin]);
  useFocusEffect(
    useCallback(() => {
      if (!origin) return;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        goBack();
        return true;
      });
      return () => sub.remove();
    }, [origin, goBack]),
  );

  const [state, setState] = useState<LoadState>({
    status: "loading",
    details: null,
    activeRun: null,
    offeredFirst: null,
    exercisesById: {},
    suggestedDifficulty: "medium",
    feedbackAdjusted: false,
    bossFight: null,
    journal: QUEST_AS_WRITTEN,
    swaps: undefined,
    missing: [],
    spared: new Set(),
    owned: null,
    chapters: [],
  });

  const load = useCallback(
    async (id: number, isStale: () => boolean = () => false) => {
      setState((s) => ({ ...s, status: "loading" }));

      // A promise chain rather than `try`: the React Compiler cannot lower a `??` inside one, and
      // skipped this whole screen over it.
      await Promise.all([
        getAdventureDetails(id),
        getActiveAdventureRun(id),
        offeredFirstStep(id),
        listExercises(),
        getRecentSessionHistory(10),
        getFinishedRunCountsByAdventure(),
        // Read-only: the fight is created by the session that first swings at it, so a
        // campaign never browsed and never started has nothing here and shows no panel.
        getBossFightByAdventure(id),
        preferences.getTrainingLevel(),
        missingStepQuests(id),
        sparedExerciseIds(),
        preferences.getOwnedEquipment(),
        listChapters(),
      ])
        .then(
          ([
            details,
            activeRun,
            offeredFirst,
            exercises,
            history,
            finishedCounts,
            bossFight,
            answer,
            missing,
            spared,
            owned,
            chapters,
          ]) => {
            if (isStale()) return;
            setFinishedCount(finishedCounts.get(id) ?? 0);

            if (!details) {
              setState({
                status: "error",
                details: null,
                activeRun: null,
                offeredFirst: null,
                exercisesById: {},
                suggestedDifficulty: "medium",
                feedbackAdjusted: false,
                bossFight: null,
                journal: QUEST_AS_WRITTEN,
                swaps: undefined,
                missing: [],
                spared: new Set(),
                owned: null,
                chapters: [],
                message: t("adventures.not_found"),
              });
              return;
            }

            const exercisesById = Object.fromEntries(exercises.map((e) => [e.id, e] as const));
            const suggestion = suggestDifficultyFromSessions(history, {
              maxSessions: 10,
              // A hero with no session yet starts a campaign where every other door starts them.
              defaultDifficulty: startingDifficulty(answer, history.length),
            });

            // One read for every movement of every step, so the head card can price the step at the
            // rung the hero actually works. A promise chain, like the load above it.
            const nextQuestId =
              activeRun?.activeStep?.questId ?? details.steps[offeredFirst ? 1 : 0]?.questId;
            return Promise.all([
              loadSlotJournal(
                details.steps.flatMap((s) => s.quest.exercises.map((qex) => qex.exerciseId)),
              ),
              nextQuestId === undefined ? undefined : getQuestConfig(nextQuestId),
            ]).then(([journal, config]) => {
              if (isStale()) return;
              setState({
                status: "ready",
                details,
                activeRun,
                offeredFirst,
                exercisesById,
                suggestedDifficulty: suggestion.level,
                feedbackAdjusted: suggestion.adjusted,
                bossFight,
                journal,
                swaps: config?.swaps,
                missing,
                spared,
                owned: owned && new Set(owned),
                chapters,
              });
            });
          },
        )
        .catch((e: unknown) => {
          if (isStale()) return;
          reportError("adventure.load", e);
          const message = t("errors.generic");
          setState((s) => ({ ...s, status: "error", message }));
        });
    },
    [t],
  );
  const leave = useLeaveAdventure(ask, load);

  // On focus, not on mount: this screen stays on the stack under the quest and the session,
  // so a mount-only load showed stale step statuses, boss HP and CTA on the way back.
  useFocusEffect(
    useCallback(() => {
      if (!adventureId) return;
      let ignore = false;
      // Guard against fast screen-switching: only the latest load commits state.
      load(adventureId, () => ignore).catch(() => {
        // Error already handled in load function
      });
      return () => {
        ignore = true;
      };
    }, [adventureId, load]),
  );

  const details = state.details;
  const run = state.activeRun;
  // A step whose quest is gone makes a run end at a false victory, so none starts (a run under way
  // copied its quests and carries on). Hero adventures can be repaired from the editor.
  const unplayable = state.missing.length > 0 && !run;
  const isOwn = details != null && details.adventure.author !== ADMIN_CREATOR;
  const suggestedDifficulty = state.suggestedDifficulty;
  const feedbackAdjusted = state.feedbackAdjusted;
  // `difficultyOverride` still pins a campaign when it is set, and runs started before the
  // feedback link shipped carry one — they finish at the level they began. Nothing writes it any
  // more: a fresh run follows the suggestion at every step, so answering "too hard" mid-campaign
  // eases the next one instead of waiting weeks for the next campaign.
  const effectiveDifficulty = run?.run.difficultyOverride ?? suggestedDifficulty;

  const langKey = language;

  const title = details
    ? localizedTitle(details.adventure, langKey) || t("adventures.details_title")
    : "";
  const chaptersTotal = seriesTotal(state.chapters, adventureId);
  const chapter = state.chapters.find((c) => c.adventure.id === adventureId);
  const nextChapter = state.chapters.find((c) => c.after.id === adventureId && !c.begun);
  const following = state.chapters.find((c) => c.after.id === adventureId);
  const goal = details ? goalOf(details.adventure) : null;
  // A chapter is named by its goal, as on the gallery's poster, not by its story.
  const goalTitle = (
    a: { author: string; enTitle: string } & Parameters<typeof localizedTitle>[0],
  ) => {
    const g = goalOf(a);
    return g ? t(`adventures.goal_${g.goal}`) : localizedTitle(a, langKey);
  };
  const description = details ? localizedText(details.adventure, "description", langKey) : "";

  const effectiveSteps = details?.steps ?? [];
  const kit = useMemo(
    () =>
      kitOf(
        (details?.steps ?? []).flatMap((s) => s.quest.exercises.map((qex) => qex.exerciseId)),
        state.exercisesById,
      ),
    [details, state.exercisesById],
  );
  const missingKit = kit.filter((code) => !canDo(code, state.owned));
  const activeStep = run?.activeStep ?? null;
  // With no run yet, the first session may already count as step 1: the list and the preview show
  // the step "Commencer" will really open, which is the second.
  const offered = run ? null : state.offeredFirst;
  const firstOpenIndex = offered ? 1 : 0;

  // One Map instead of a run.steps.find() per row (O(n²) over the step list).
  const stepStatusByIndex = useMemo(() => {
    const byIndex = new Map<number, "locked" | "active" | "completed">();
    for (const s of run?.steps ?? []) byIndex.set(s.stepIndex, s.status);
    return byIndex;
  }, [run]);
  const isBoss = details?.adventure.kind === "boss";
  const bossFight = state.bossFight;
  const heroImage = resolveImage(details?.adventure.imagePath, getAdventureAsset);
  // Done, and nobody walking it again: the page says what it brought and leads on to the next one.
  const finished = !run && finishedCount > 0;
  const doneToday = run !== null && stepDoneToday(run.steps);
  const isProgramme = details != null && !isOwn && details.adventure.enTitle in PROGRAMMES;
  const bossAhead = details && isProgramme ? bossArt(details.adventure) : null;
  // Undefined while the hero's days are read; no pace for a road shorter than its first week.
  const perWeek = pace === undefined ? 0 : (pace ?? SESSIONS_PER_WEEK);
  // Under way, the hero's days and oath say the rhythm (`RhythmLines`), not a number of ours.
  const rhythm = isProgramme && run !== null && !finished;
  const showPace = !rhythm && !finished && perWeek > 0 && effectiveSteps.length > perWeek;
  // The hero's own keeps its title beside the two buttons, off the art.
  const titleOnArt = heroImage !== null && !isOwn;
  // The goal on the art, the story under it: the gallery's poster reads the same way.
  const goalOnArt = titleOnArt && goal !== null && !finished;
  const goalText = goal ? t(`adventures.goal_${goal.goal}`) : "";
  const bannerText = goalOnArt ? goalText : title;
  const goalLine = goalOnArt ? title : goalText;
  // Finished without a fight on record, an event for one: the painting has said it all.
  const bareCard = finished && titleOnArt && !bossFight;

  const activeTemplateStep = useMemo(() => {
    if (!details) return null;
    if (activeStep) return effectiveSteps.find((s) => s.stepIndex === activeStep.stepIndex) ?? null;
    return effectiveSteps.find((s) => s.stepIndex === firstOpenIndex) ?? effectiveSteps[0] ?? null;
  }, [activeStep, details, effectiveSteps, firstOpenIndex]);

  // A "boss" adventure is a multi-step campaign that culminates in the boss fight, not a boss
  // fight from step one — the CTA should only read "Fight Boss" once that final step is next.
  const isNextStepBossFight =
    isBoss &&
    activeTemplateStep != null &&
    activeTemplateStep.stepIndex === effectiveSteps.length - 1;

  // Each session priced once, for its row; the next one's also feeds the card and the button.
  const previews = useMemo(
    () =>
      new Map(
        effectiveSteps.map((s) => [
          s.stepIndex,
          // At the run's difficulty, not at whatever the hero last saved on that quest: the CTA
          // passes this level in its own URL. The journal is what the quest screen also reads.
          previewQuest(s.quest, state.exercisesById, null, state.journal, effectiveDifficulty),
        ]),
      ),
    [effectiveSteps, state.exercisesById, state.journal, effectiveDifficulty],
  );
  const preview = previews.get(activeTemplateStep?.stepIndex ?? -1) ?? null;
  const durationOf = (index: number) => {
    const seconds = previews.get(index)?.seconds ?? 0;
    return seconds > 0 ? `≈ ${formatDurationEstimate(seconds, language)}` : "";
  };

  const xpLabel = preview
    ? t("quests.reward_xp", { count: formatCount(language, preview.xp) })
    : null;

  const nextMovements =
    finished || isOwn || !activeTemplateStep
      ? null
      : formatList(
          activeTemplateStep.quest.exercises
            .map(({ id: slot, exerciseId: id }) => {
              const { replaced, served } = state.journal;
              const swapped = state.swaps?.[slot];
              return state.exercisesById[swapped ?? replaced.get(id) ?? served.get(id) ?? id];
            })
            .filter((exercise) => exercise !== undefined)
            .map((exercise) => localizedName(exercise, language)),
          language,
        );

  const onStart = () => {
    if (!details || adventureId == null) return;
    start({
      adventureId,
      run,
      level: suggestedDifficulty,
      origin,
      missingKit,
      waiting: chapter?.waiting,
    });
  };

  // An accepted programme has a run before its first session: nothing to continue yet.
  const underWay =
    Boolean(run?.activeStep) && Boolean(run?.steps.some((s) => s.status === "completed"));
  const verb = startLabel(t, {
    bossNext: isNextStepBossFight,
    running: underWay,
    finished: finishedCount > 0,
    waiting: chapter?.waiting === true,
    start: t("adventures.start"),
    // Not on the first one: "Start the first session" and a duration took two lines, and the session's
    // own page, one tap away, opens on it.
    length: underWay && !finished ? durationOf(activeTemplateStep?.stepIndex ?? -1) : "",
  });
  const caption = isStarting ? String(t("quests.starting")) : verb;
  const startButton = (
    <AppButton
      testID="adventure-start"
      onPress={onStart}
      disabled={isStarting}
      opacity={isStarting ? 0.6 : 1}
      variant={finished || doneToday || chapter?.waiting ? "outline" : "primary"}
      fullWidth
      minH={finished || chapter?.waiting ? 48 : 60}
      {...(finished || doneToday || chapter?.waiting ? {} : { borderWidth: 0 })}
    >
      {caption}
    </AppButton>
  );

  const started = !finished && (run !== null || offered !== null);
  const walked = started
    ? effectiveSteps.filter((s) => statusOf(s.stepIndex) === "completed").length
    : 0;
  const words = posterWords({
    run,
    doneToday,
    index: run?.activeStep?.stepIndex ?? 0,
    done: run?.steps.filter((s) => s.status === "completed").length ?? 0,
    total: effectiveSteps.length,
  });
  // Not begun, a programme says what the gallery's card says, and the line under it keeps the rest.
  const head =
    isProgramme && !run && !finished ? newHeadline(t, effectiveSteps.length, pace) : null;
  const lines = posterHeadline(t, words) ?? head;
  const weeksLabel = head ? null : adventureWeeksLabel(effectiveSteps.length, pace, t);
  // What it asks, in the order a hero decides by: how long, then with what. Same line as the poster.
  const metaLabel = [
    weeksLabel,
    preview && preview.seconds > 0
      ? t("adventures.per_session", { duration: formatDurationEstimate(preview.seconds, language) })
      : null,
    ...kit.map((code) => t(`equipment.${code}`)),
  ]
    .filter(Boolean)
    .join(" · ");
  const chapterLabel =
    (chapter || following) && !finished
      ? t("adventures.chapter_of", { number: chapter?.number ?? 1, total: chaptersTotal })
      : null;

  function statusOf(index: number) {
    return (
      stepStatusByIndex.get(index) ??
      (finished || (offered && index === 0)
        ? "completed"
        : index === firstOpenIndex
          ? "active"
          : "locked")
    );
  }
  const missingLine = (
    <Text testID="adventure-missing-quest" fontSize={13} color="textSecondary">
      {t(isOwn ? "adventures.missing_quest_own" : "adventures.missing_quest")}
    </Text>
  );
  const rematch = unplayable ? missingLine : startButton;

  if (!adventureId) {
    return (
      <YStack flex={1} bg="background" justify="center" items="center" p="6" gap="3">
        <Text fontWeight="700" fontSize={18} color="text">
          {t("adventures.invalid_id")}
        </Text>
        <AppButton fullWidth={false} variant="outline" onPress={() => router.back()}>
          {t("quests.go_back")}
        </AppButton>
      </YStack>
    );
  }

  const goalTheme = details ? goalThemeOf(details.adventure.enTitle) : undefined;
  // The word the offer used for a session: two names for one lose the hero.
  const partOf = (quest: { enTitle: string }) => {
    const kind = goalTheme ? GOAL_SESSIONS[quest.enTitle] : undefined;
    return kind ? t(`adventures.goal_session_${kind}`) : null;
  };
  const worksOf = (quest: AdventureStepTemplate["quest"]) =>
    partOf(quest) ?? focusLabel(trainingFocus([quest], state.exercisesById), language, t, goal);
  const nextPart = activeTemplateStep ? partOf(activeTemplateStep.quest) : null;
  const nextWords =
    nextMovements && nextPart ? `${nextPart} · ${nextMovements}` : (nextMovements ?? null);

  return (
    <YStack flex={1} bg="background">
      {/* A second button in the bar below (48 and its gap) must not cover the end of the page. */}
      <ScrollView
        contentContainerStyle={{ paddingBottom: (run && origin) || chapter?.waiting ? 160 : 100 }}
      >
        <YStack p="5" pt={insets.top + 12} gap="4">
          <XStack items="center" justify="space-between" gap="2">
            {/* Same rule as the exercises header: only the title gives way. Yoga's flexShrink
                defaults to 0, so without this the level column kept its natural width and pushed
                its caption off the screen edge, across the title. */}
            <XStack items="center" gap="3" flex={1} minW={0}>
              <AppIconButton
                onPress={goBack}
                accessibilityRole="button"
                accessibilityLabel={t("quests.go_back")}
              >
                <ChevronLeft size={22} color="text" strokeWidth={2.5} />
              </AppIconButton>

              <XStack items="center" gap="2" flex={1} minW={0}>
                <Sparkles size={18} color="primaryText" />
                <Text
                  flex={1}
                  minW={0}
                  fontFamily="heading"
                  fontWeight="700"
                  fontSize={20}
                  color="text"
                  numberOfLines={1}
                >
                  {t("adventures.details_title")}
                </Text>
              </XStack>
            </XStack>

            {/* The level the next session starts at: a finished page leads elsewhere. */}
            {finished ? null : (
              <YStack items="flex-end" gap="1">
                <Tag
                  testID="adventure-level-tag"
                  label={levelLabel(effectiveDifficulty, t)}
                  textColor={DIFFICULTY_TEXT_TOKENS[effectiveDifficulty]}
                />
                {/* Whose level it is: bare, a red "Difficile" read as the adventure's own. Only when it
                 *is* the suggestion: a pinned run displays the level it started at. */}
                {run?.run.difficultyOverride ? null : (
                  <Text color="textSecondary" fontSize={11} numberOfLines={1}>
                    {t(
                      feedbackAdjusted
                        ? "adventures.level_from_feedback"
                        : "adventures.level_yours",
                    )}
                  </Text>
                )}
              </YStack>
            )}
          </XStack>

          {state.status === "error" ? (
            <Card bg="surface" borderWidth={0}>
              <YStack gap="2">
                <Text fontWeight="700" fontSize={16} color="text">
                  {t("adventures.load_error")}
                </Text>
                <Paragraph color="textSecondary" size="3">
                  {"message" in state ? state.message : ""}
                </Paragraph>
                <AppButton
                  fullWidth={false}
                  variant="outline"
                  onPress={() => {
                    load(adventureId).catch(() => {
                      // Error already handled
                    });
                  }}
                >
                  {t("quests.retry")} ↻
                </AppButton>
              </YStack>
            </Card>
          ) : null}

          {state.status === "loading" && !details ? (
            // This screen used to render a back button on an empty background while loading —
            // the worst loading state in the audit. Reserve the hero card and the step list.
            <YStack gap="4">
              <Skeleton height={240} />
              <Skeleton height={160} />
            </YStack>
          ) : null}

          {details ? (
            <YStack
              rounded="4"
              overflow="hidden"
              bg="surface"
              pb="3"
              transition={reducedMotion ? undefined : "bouncy"}
              opacity={reducedMotion ? undefined : "enter:0"}
              scale={reducedMotion ? undefined : "enter:0.96"}
              y={reducedMotion ? undefined : "enter:10px"}
            >
              <ProgrammePoster
                enTitle={details.adventure.enTitle}
                cover={heroImage}
                title={titleOnArt ? bannerText : null}
                headline={lines?.headline ?? null}
                unit={head?.unit ?? null}
                subline={lines?.subline ?? null}
                finishedCount={titleOnArt ? finishedCount : 0}
                chapterLabel={chapterLabel}
                boss={bossFight || finished ? null : bossAhead}
                progress={
                  finished
                    ? null
                    : {
                        done:
                          run?.steps.filter((s) => s.status === "completed").length ??
                          (offered ? 1 : 0),
                        total: effectiveSteps.length,
                      }
                }
              />

              {bareCard ? null : (
                <YStack gap="2" px="4" pt="3">
                  {titleOnArt ? null : (
                    <XStack items="center" gap="3">
                      <H2 flex={1} color="text" fontWeight="700" fontSize={26}>
                        {title}
                      </H2>
                      <Stars count={finishedCount} />
                      {/* Beside the adventure's own title, which wraps: in the header they squeezed
                      its label to "Ave…" at 130%. */}
                      {isOwn && adventureId !== null ? (
                        <>
                          <ShareAdventureButton adventureId={adventureId} ask={ask} />
                          <AppIconButton
                            testID="adventure-edit"
                            onPress={() =>
                              router.push(`/adventures/edit?id=${adventureId}` as never)
                            }
                            accessibilityRole="button"
                            accessibilityLabel={t("adventures.edit")}
                          >
                            <Pencil size={20} color="text" />
                          </AppIconButton>
                        </>
                      ) : null}
                    </XStack>
                  )}

                  {goal && !finished ? (
                    <Text
                      testID="adventure-goal"
                      fontFamily="heading"
                      fontWeight="700"
                      fontSize={20}
                      color="text"
                    >
                      {goalLine}
                    </Text>
                  ) : null}

                  {following && !finished ? (
                    <Text testID="adventure-chapter-then" fontSize={14} color="textSecondary">
                      {t("adventures.chapter_then", {
                        number: following.number,
                        goal: goalTitle(following.adventure),
                      })}
                    </Text>
                  ) : null}

                  {chapter?.waiting || chapter?.byJournal ? (
                    <Text testID="adventure-chapter" fontSize={15} color="text">
                      {chapter.waiting
                        ? t("adventures.chapter_advice", {
                            number: chapter.number - 1,
                            title: goalTitle(chapter.after),
                          })
                        : t("adventures.chapter_by_journal")}
                    </Text>
                  ) : null}

                  {/* A strong hero is not held back by the order: the sessions move them up
                      (`offersClimb`), so there is no test to pass first. */}
                  {chapter?.waiting ? (
                    <Text testID="adventure-chapter-strong" fontSize={14} color="textSecondary">
                      {t("adventures.chapter_strong")}
                    </Text>
                  ) : null}
                  {chapter?.waiting && missingKit.length > 0 ? (
                    <Text testID="adventure-chapter-kit" fontSize={14} color="textSecondary">
                      {t("adventures.chapter_kit", {
                        kit: formatList(
                          missingKit.map((code) => t(`equipment.${code}`)),
                          language,
                        ),
                      })}
                    </Text>
                  ) : null}

                  {description && !finished && !run ? (
                    <Paragraph color="textSecondary" size="3">
                      {description}
                    </Paragraph>
                  ) : null}

                  {run || finished ? null : <AdventureFooter meta={metaLabel} xp={null} />}

                  {finished && bossFight ? (
                    <YStack pt="2">
                      <BossPanel fight={bossFight} language={language} />
                    </YStack>
                  ) : null}
                </YStack>
              )}
            </YStack>
          ) : null}

          {rhythm ? <RhythmLines left={effectiveSteps.length - walked} /> : null}

          {/* The key re-reads them when another run finishes while this screen waits underneath. */}
          {finished ? (
            <>
              <RunGains key={finishedCount} adventureId={adventureId} />
              {nextChapter ? (
                <Text testID="adventure-next-chapter" fontSize={15} color="text">
                  {t("adventures.chapter_next", {
                    title: goalTitle(nextChapter.adventure),
                  })}
                </Text>
              ) : null}
              {rematch}
            </>
          ) : null}

          {effectiveSteps.length > 0 ? (
            <YStack gap="2">
              <Text fontFamily="heading" fontWeight="700" fontSize={18} color="text">
                {t("adventures.steps_title", { count: effectiveSteps.length })}
              </Text>
              {showPace ? (
                <Text testID="adventure-pace" fontSize={14} color="text">
                  {t("adventures.pace", { count: perWeek })}
                </Text>
              ) : null}
              {isProgramme && !finished ? (
                <Text fontSize={13} color="textSecondary">
                  {t("adventures.programme_loop")}
                </Text>
              ) : null}

              {walked > 0 ? (
                <XStack
                  testID="adventure-done-steps"
                  minH={44}
                  px="2"
                  gap="2"
                  items="center"
                  opacity="press:0.6"
                  accessibilityRole="button"
                  accessibilityState={{ expanded: showDone }}
                  accessibilityLabel={t("adventures.steps_done", { count: walked })}
                  onPress={() => setShowDone(!showDone)}
                >
                  <Check size={16} color="resourceGold" />
                  <Text flex={1} fontSize={14} color="text">
                    {t("adventures.steps_done", { count: walked })}
                  </Text>
                  {showDone ? (
                    <ChevronDown size={18} color="text" />
                  ) : (
                    <ChevronRight size={18} color="text" />
                  )}
                </XStack>
              ) : null}

              <YStack>
                {effectiveSteps.map((s, i) => {
                  const status = statusOf(s.stepIndex);
                  if (walked > 0 && !showDone && status === "completed") return null;
                  const next = !finished && s.stepIndex === activeTemplateStep?.stepIndex;
                  return (
                    <AdventureStepRow
                      key={s.stepIndex}
                      step={s}
                      status={status}
                      adventureId={adventureId}
                      origin={origin}
                      zone={worksSparedZone(s.quest, state.spared)}
                      boss={isBoss && i === effectiveSteps.length - 1}
                      started={started}
                      movements={next ? nextWords : null}
                      works={worksOf(s.quest)}
                      duration={durationOf(s.stepIndex)}
                      xp={next ? xpLabel : null}
                      // The button's own door, so it asks about the missing bar too.
                      onContinue={onStart}
                    />
                  );
                })}
              </YStack>
            </YStack>
          ) : null}

          {/* Who waits at the end, how far through it you are, and what it is weak to. */}
          {bossFight && !finished ? <BossPanel fight={bossFight} language={language} /> : null}

          {goalTheme && run && !finished ? (
            <AppButton
              testID="adventure-change-start"
              variant="outline"
              fullWidth
              minH={48}
              // Replaced: the answer may lead to another programme, which takes this page's place.
              onPress={() =>
                router.replace(`/adventures/series?theme=${goalTheme}&change=1` as never)
              }
            >
              {t("adventures.goal_change")}
            </AppButton>
          ) : null}

          {/* A rare way out: at the end of the road, not under the thumb that continues. */}
          {run && adventureId != null && !isStarting ? (
            <AppButton
              testID="adventure-leave"
              variant="outline"
              fullWidth
              minH={48}
              onPress={() => leave({ id: adventureId, kind: isBoss ? "boss" : "route" })}
            >
              {t("adventures.leave")}
            </AppButton>
          ) : null}
        </YStack>
      </ScrollView>

      {/* Content scrolls edge-to-edge; this keeps the status bar readable over it. */}
      <StatusBand />

      {details ? (
        <YStack
          p="4"
          bg="bgDark"
          borderTopWidth={1}
          borderColor="borderStrong"
          style={{ position: "absolute", bottom: 0, left: 0, right: 0 }}
        >
          {finished ? (
            // The last victory's "Continue" ends here: the next goal leads, the rematch waits above.
            <AppButton
              testID="adventure-choose-next"
              variant="primary"
              fullWidth
              minH={60}
              borderWidth={0}
              onPress={() => router.dismissTo("/adventures")}
            >
              {t("adventures.choose_next")}
            </AppButton>
          ) : unplayable ? (
            missingLine
          ) : (
            <YStack gap="3">
              {doneToday ? <DoneToday /> : null}
              {chapter?.waiting ? (
                <AppButton
                  testID="adventure-previous-chapter"
                  fullWidth
                  minH={60}
                  borderWidth={0}
                  onPress={() => router.push(`/adventures/${chapter.after.id}` as never)}
                >
                  {t("adventures.chapter_previous", { number: chapter.number - 1 })}
                </AppButton>
              ) : null}
              {startButton}
              {/* Opened from Home or the Journal the back arrow returns there: this is the only way on. */}
              {run && origin ? (
                <AppButton
                  testID="adventure-see-all"
                  variant="outline"
                  fullWidth
                  minH={48}
                  onPress={() => router.dismissTo("/adventures")}
                >
                  {t("adventures.see_all")}
                </AppButton>
              ) : null}
            </YStack>
          )}
        </YStack>
      ) : null}
      {dialog}
    </YStack>
  );
}
