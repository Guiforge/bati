import { Image } from "expo-image";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import type { TFunction } from "i18next";
import { memo, useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { BackHandler, ScrollView, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type ColorTokens, H2, XStack, YStack } from "tamagui";
import { AdventureFooter } from "@/components/adventures/AdventureFooter";
import { BossLine } from "@/components/adventures/BossLine";
import { BossPanel } from "@/components/adventures/BossPanel";
import { bossOf } from "@/components/adventures/bossOf";
import { DoneToday } from "@/components/adventures/DoneToday";
import { focusLabel } from "@/components/adventures/focusLabel";
import { RunGains } from "@/components/adventures/RunGains";
import { starsFor } from "@/components/adventures/replayStars";
import { ShareAdventureButton } from "@/components/adventures/ShareAdventureButton";
import { StepTrack } from "@/components/adventures/StepTrack";
import { AppButton, AppIconButton } from "@/components/common/AppButton";
import { Card } from "@/components/common/Card";
import { Paragraph } from "@/components/common/Paragraph";
import { Recitatif } from "@/components/common/Recitatif";
import { Skeleton, SkeletonCard } from "@/components/common/Skeleton";
import { StatusBand } from "@/components/common/StatusBand";
import { Tag } from "@/components/common/Tag";
import { Text } from "@/components/common/Text";
import { useToast } from "@/components/common/Toast";
import { useConfirmDialog } from "@/components/common/useConfirmDialog";
import { ChevronLeft, Pencil, Sparkles } from "@/components/icons";
import { goalOf, PROGRAMMES } from "@/constants/adventureShelves";
import { type ArtSource, getAdventureAsset, getStepArt } from "@/constants/assetMap";
import { DIFFICULTY_TEXT_TOKENS } from "@/constants/rawColors";
import type {
  ActiveAdventureRun,
  AdventureDetails,
  AdventureStepTemplate,
  TrainingFocus,
} from "@/db";
import {
  Difficulty,
  getActiveAdventureRun,
  getAdventureDetails,
  getFinishedRunCountsByAdventure,
  getRecentSessionHistory,
  leaveAdventureRun,
  listExercises,
  missingStepQuests,
  offeredFirstStep,
  previewQuest,
  type QuestPreview,
  sparedExerciseIds,
  startAdventureRun,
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

const EMPTY_FOCUS: TrainingFocus = { archetype: null, muscles: [] };

function levelLabel(level: Difficulty, t: TFunction) {
  if (level === Difficulty.Easy) return t("quests.level_easy");
  if (level === Difficulty.Hard) return t("quests.level_hard");
  return t("quests.level_medium");
}

/** From this font scale (120 %) up a step's painting sits above its text. */
const STACK_STEP_FROM_SCALE = 1.2;

/** The step's own painting, at a size that reads as art rather than as a favicon. */
const STEP_ART = 88;
/** The road's node, and the width of the column that draws it. */
const NODE = 12;
const RAIL = 20;

const STEP_ART_STYLE = { width: STEP_ART, height: STEP_ART, borderRadius: 12 } as const;
/** A step still to come is a place the hero has not been: the art reads, dimmed rather than hidden. */
const FOLDED_ART_STYLE = { width: 56, height: 56, borderRadius: 8 } as const;
const LOCKED_ART_STYLE = { ...FOLDED_ART_STYLE, opacity: 0.55 } as const;

function artStyle(locked: boolean, folded: boolean) {
  if (locked) return LOCKED_ART_STYLE;
  return folded ? FOLDED_ART_STYLE : STEP_ART_STYLE;
}

const STATUS_COLOR: Record<"locked" | "active" | "completed", ColorTokens> = {
  completed: "resourceGold",
  active: "primaryText",
  locked: "borderStrong",
};

/** How many times it was finished, readable on the art and off it. */
function Stars({ count }: { count: number }) {
  const { t } = useTranslation();
  const stars = starsFor(count);
  if (!stars) return null;
  return (
    <XStack bg="bgLight" rounded="4" px="2" py="1" borderWidth={1} borderColor="borderStrong">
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
  // The gold node says it; the word goes to a screen reader (`stepLabel`), not across the title.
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
      <Text {...(stacked ? {} : { flex: 1 })} fontWeight="700" color="text">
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

/**
 * The road. Drawn as three pieces rather than one line behind the rows, because a
 * background line has to know the row heights and these vary with the narrative.
 */
function RoadNode({
  status,
  isFirst,
  isLast,
}: {
  status: "locked" | "active" | "completed";
  isFirst: boolean;
  isLast: boolean;
}) {
  const color = STATUS_COLOR[status];
  return (
    <YStack width={RAIL} items="center" accessible={false} pointerEvents="none">
      <YStack width={2} height={10} bg={`${isFirst ? "transparent" : "borderStrong"}`} />
      <YStack
        width={NODE}
        height={NODE}
        rounded={NODE / 2}
        borderWidth={2}
        borderColor={color}
        bg={status === "locked" ? "transparent" : color}
      />
      <YStack flex={1} width={2} bg={`${isLast ? "transparent" : "borderStrong"}`} />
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
}: {
  index: number;
  narrative: string;
  movements: string | null;
  works: string;
  zone: boolean;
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
        <Text testID="adventure-first-movements" fontSize={13} fontWeight="700" color="text">
          {movements}
        </Text>
      ) : works ? (
        <Text testID={`adventure-step-${index}-works`} fontSize={13} color="textSecondary">
          {works}
        </Text>
      ) : null}
      {zone ? (
        <Text testID={`adventure-step-${index}-zone`} fontSize={12} color="textSecondary">
          {t("adventures.zone_step")}
        </Text>
      ) : null}
    </>
  );
}

/**
 * One station on the campaign's road.
 *
 * It was a settings row: a 44 px thumbnail, a truncated line of story, and the sentence "Finish
 * the previous step to unlock it" repeated verbatim under every locked step, while the cover above
 * took 450 px of the same screen (UX audit 2026-09-10). The sentence is gone because the road says
 * it: a step sits below the ones that unlock it, on a line the eye follows, and its node is hollow
 * until it is walked. A locked step says the word to a screen reader only: the hollow node and the
 * small dimmed art already show it, and eleven "Locked" tags broke the titles over three lines.
 */
const AdventureStepRow = memo(function AdventureStepRow({
  step,
  status,
  adventureId,
  origin,
  isFirst,
  isLast,
  started,
  boss,
  movements,
  works,
  onContinue,
  zone,
}: {
  step: AdventureStepTemplate;
  status: "locked" | "active" | "completed";
  adventureId: number;
  origin: AdventureOrigin | null;
  isFirst: boolean;
  isLast: boolean;
  /** A run is under way: without one, the first step is not "in progress", it is only next. */
  started: boolean;
  /** The last step of a campaign that ends on a monster. */
  boss: boolean;
  /** What the first session is made of, for a hero who has not started: at their own rung. */
  movements: string | null;
  /** What a session trains, "Back · Arms": by then its movements may have moved up a rung. */
  works: string;
  onContinue: () => void;
  /** The hero's own quest here would work the zone they are sparing. */
  zone: boolean;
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

  return (
    <XStack gap="3">
      <RoadNode status={status} isFirst={isFirst} isLast={isLast} />

      <XStack
        // The status in the id, so an end-to-end flow can assert where the campaign stands
        // rather than only that a session opened (`.maestro/adventure-journey.yaml`).
        testID={`adventure-step-${step.stepIndex}-${status}`}
        flex={1}
        flexDirection={stacked ? "column" : "row"}
        items="flex-start"
        gap="3"
        pb="4"
        opacity={openQuest ? "press:0.6" : undefined}
        onPress={openQuest}
        accessibilityRole={openQuest ? "button" : undefined}
        accessible={locked || undefined}
        accessibilityLabel={
          folded ? stepLabel(heading, locked, { boss, zone, works }, t) : undefined
        }
      >
        {stepImage ? (
          <Image
            source={stepImage}
            style={artStyle(locked, folded)}
            contentFit="cover"
            accessible={false}
          />
        ) : null}

        <YStack {...(stacked ? { self: "stretch" } : { flex: 1 })} gap="1">
          <StepHeading heading={heading} tag={tag && t(tag)} stacked={stacked} />
          <StepDetails
            index={step.stepIndex}
            narrative={folded ? "" : narrative}
            movements={movements}
            works={works}
            zone={zone}
          />
        </YStack>
      </XStack>
    </XStack>
  );
});

/**
 * What "Continue" opens, on the first screen: the hero had to scroll past the monster to read the
 * name of the session, and its movements stood nowhere. No kit here: it is the whole road's, as
 * written, and a hero served a table row does not need the bar tonight.
 */
function NextSession({
  step,
  movements,
  preview,
}: {
  step: AdventureStepTemplate;
  movements: string | null;
  preview: QuestPreview | null;
}) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  return (
    <YStack testID="adventure-next-session" gap="1">
      <Text fontFamily="heading" fontWeight="700" fontSize={20} color="text">
        {t("adventures.step_title", {
          step: t("adventures.step_label", { count: step.stepIndex + 1 }),
          title: localizedTitle(step.quest, language),
        })}
      </Text>
      {movements ? (
        <Text testID="adventure-next-movements" fontSize={14} color="text">
          {movements}
        </Text>
      ) : null}
      {preview ? (
        <AdventureFooter
          meta={preview.seconds > 0 ? `≈ ${formatDurationEstimate(preview.seconds, language)}` : ""}
          xp={t("quests.reward_xp", { count: formatCount(language, preview.xp) })}
        />
      ) : null}
    </YStack>
  );
}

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
  const { showError } = useToast();
  const { ask, dialog } = useConfirmDialog();
  const reducedMotion = useReducedMotion();
  const [isStarting, setIsStarting] = useState(false);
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

  // On focus, not on mount: this screen stays on the stack under the quest and the session,
  // so a mount-only load showed stale step statuses, boss HP and CTA on the way back. Focus
  // is also what un-sticks `isStarting` after a successful start.
  useFocusEffect(
    useCallback(() => {
      if (!adventureId) return;
      let ignore = false;
      setIsStarting(false);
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
  const chapter = state.chapters.find((c) => c.adventure.id === adventureId);
  const nextChapter = state.chapters.find((c) => c.after.id === adventureId && !c.begun);
  const following = state.chapters.find((c) => c.after.id === adventureId);
  // "Chapitre 1 sur 2": the series' length, counted from this chapter to the last.
  let seriesTotal = chapter?.number ?? 1;
  for (let c = following; c; ) {
    seriesTotal = c.number;
    const id = c.adventure.id;
    c = state.chapters.find((n) => n.after.id === id);
  }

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
  const weeksLabel = adventureWeeksLabel(effectiveSteps.length, pace, t);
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
  const focusText = focusLabel(details?.adventure.focus ?? EMPTY_FOCUS, language, t, goal);
  const heroImage = resolveImage(details?.adventure.imagePath, getAdventureAsset);
  // Done, and nobody walking it again: the page says what it brought and leads on to the next one.
  const finished = !run && finishedCount > 0;
  const doneToday = run !== null && stepDoneToday(run.steps);
  const isProgramme = details != null && !isOwn && details.adventure.enTitle in PROGRAMMES;
  const bossAhead = details && isProgramme ? bossOf(details.adventure, langKey) : null;
  // Undefined while the hero's days are read; no pace for a road shorter than its first week.
  const perWeek = pace === undefined ? 0 : (pace ?? SESSIONS_PER_WEEK);
  const showPace = !finished && perWeek > 0 && effectiveSteps.length > perWeek;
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

  const preview = useMemo(() => {
    if (!activeTemplateStep) return null;
    // At the run's difficulty, not at whatever the hero last saved on that quest: the CTA passes
    // this level in its own URL. The journal is what the quest screen also reads, so the step
    // card and the screen it opens no longer quote two rewards for one session.
    return previewQuest(
      activeTemplateStep.quest,
      state.exercisesById,
      null,
      state.journal,
      effectiveDifficulty,
    );
  }, [activeTemplateStep, state.exercisesById, state.journal, effectiveDifficulty]);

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
  const xpLabel = preview
    ? t("adventures.reward_xp_per_step", { count: formatCount(language, preview.xp) })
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

  const handleStartOrContinue = useCallback(async () => {
    if (!details || adventureId == null || isStarting) return;

    setIsStarting(true);
    // `run` or a new one, then its step: a promise chain rather than `try`, see `load`.
    await (run ? Promise.resolve(run) : startAdventureRun({ adventureId }))
      .then((nextRun) => {
        const step =
          nextRun.activeStep ??
          nextRun.steps.find((s) => s.status === "active") ??
          nextRun.steps[0] ??
          null;

        if (!step) {
          setIsStarting(false);
          return;
        }

        const level = nextRun.run.difficultyOverride ?? suggestedDifficulty;
        router.push(
          `/quests/${step.questId}?level=${encodeURIComponent(level)}&runStepId=${step.id}&adventureId=${adventureId}${questOriginQuery(origin)}` as never,
          { withAnchor: true },
        );
      })
      .catch((e: unknown) => {
        setIsStarting(false);
        reportError("adventure.start", e);
        showError(t("adventures.start_error"));
      });
  }, [adventureId, details, isStarting, origin, router, run, showError, suggestedDifficulty, t]);

  const onStart = () => {
    const start = () => {
      handleStartOrContinue().catch(() => {
        // Error already handled via showError above
      });
    };
    // A hint, never a gate, and only before the adventure begins.
    // A waiting chapter already asked "start anyway?" on its button, and says the kit on the page:
    // one question, not two in a row.
    if (run || missingKit.length === 0 || chapter?.waiting) return start();
    ask({
      title: t("adventures.kit_title"),
      body: t("adventures.kit_body", {
        kit: formatList(
          missingKit.map((code) => t(`equipment.${code}`)),
          language,
        ),
      }),
      cancelLabel: t("common.cancel"),
      confirmLabel: t("adventures.kit_confirm"),
      onConfirm: start,
    });
  };

  const startButton = (
    <AppButton
      testID="adventure-start"
      onPress={onStart}
      disabled={isStarting}
      opacity={isStarting ? 0.6 : 1}
      variant={finished || doneToday || chapter?.waiting ? "outline" : "primary"}
      fullWidth
      height={finished || chapter?.waiting ? 48 : 60}
      {...(finished || doneToday || chapter?.waiting ? {} : { borderWidth: 0 })}
    >
      {isStarting
        ? t("quests.starting")
        : isNextStepBossFight
          ? t("adventures.fight_boss")
          : run?.activeStep
            ? t("adventures.continue")
            : finishedCount > 0
              ? t("adventures.cta_replay")
              : chapter?.waiting
                ? t("adventures.kit_confirm")
                : t("adventures.start")}
    </AppButton>
  );

  const statusOf = (index: number) =>
    stepStatusByIndex.get(index) ??
    (finished || (offered && index === 0)
      ? "completed"
      : index === firstOpenIndex
        ? "active"
        : "locked");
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

  return (
    <YStack flex={1} bg="background">
      {/* A second button in the bar below (48 and its gap) must not cover the end of the page. */}
      <ScrollView contentContainerStyle={{ paddingBottom: run || chapter?.waiting ? 160 : 100 }}>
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
            <Card bg="surface">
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
              <SkeletonCard>
                <Skeleton height={180} />
                <Skeleton height={24} width="60%" />
                <Skeleton height={16} width="80%" />
              </SkeletonCard>
              <SkeletonCard>
                <Skeleton height={160} />
              </SkeletonCard>
            </YStack>
          ) : null}

          {details ? (
            <Card
              p="0"
              overflow="hidden"
              transition={reducedMotion ? undefined : "bouncy"}
              opacity={reducedMotion ? undefined : "enter:0"}
              scale={reducedMotion ? undefined : "enter:0.96"}
              y={reducedMotion ? undefined : "enter:10px"}
            >
              {heroImage ? (
                <YStack height={180}>
                  <Image
                    source={heroImage}
                    style={{ width: "100%", height: "100%" }}
                    contentFit="cover"
                    transition={200}
                    accessible={false}
                  />
                  {titleOnArt ? (
                    <YStack position="absolute" b="3" l="3" r="3">
                      <Recitatif numberOfLines={2}>{bannerText}</Recitatif>
                    </YStack>
                  ) : null}
                  {titleOnArt ? (
                    <YStack position="absolute" t="3" r="3">
                      <Stars count={finishedCount} />
                    </YStack>
                  ) : null}
                </YStack>
              ) : null}

              {run ? (
                <StepTrack
                  done={run.steps.filter((s) => s.status === "completed").length}
                  total={effectiveSteps.length}
                  label={t("adventures.step_progress", {
                    current: (run.activeStep?.stepIndex ?? 0) + 1,
                    total: effectiveSteps.length,
                  })}
                />
              ) : null}

              {bareCard ? null : (
                <YStack gap="2" p="4">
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

                  {(chapter || following) && !finished ? (
                    <Text
                      testID="adventure-chapter-number"
                      fontSize={13}
                      fontWeight="700"
                      color="textSecondary"
                    >
                      {t("adventures.chapter_of", {
                        number: chapter?.number ?? 1,
                        total: seriesTotal,
                      })}
                    </Text>
                  ) : null}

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
                    <Paragraph color="text" size="4" lineHeight="22px">
                      {description}
                    </Paragraph>
                  ) : null}

                  {focusText && !finished && !run ? (
                    <Text fontSize={13} color="textSecondary">
                      {focusText}
                    </Text>
                  ) : null}

                  {/* The pitch sold the road; once on it, the next session comes first. */}
                  {run && activeTemplateStep ? (
                    <NextSession
                      step={activeTemplateStep}
                      movements={nextMovements}
                      preview={preview}
                    />
                  ) : finished ? null : (
                    <AdventureFooter meta={metaLabel} xp={xpLabel} />
                  )}

                  {/* Before the first swing there is no fight to show: its face and name, the
                      programme's promise. */}
                  {bossFight || finished || !bossAhead ? null : <BossLine boss={bossAhead} />}

                  {/* Who waits at the end, how far through it you are, and what it is weak to. */}
                  {bossFight ? (
                    <YStack pt="2">
                      <BossPanel fight={bossFight} language={language} />
                    </YStack>
                  ) : null}
                </YStack>
              )}
            </Card>
          ) : null}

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
            <Card bg="surface">
              <YStack gap="3">
                <Text fontWeight="700" fontSize={16} color="text">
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

                <YStack>
                  {effectiveSteps.map((s, i) => (
                    <AdventureStepRow
                      key={s.stepIndex}
                      step={s}
                      status={statusOf(s.stepIndex)}
                      adventureId={adventureId}
                      origin={origin}
                      zone={worksSparedZone(s.quest, state.spared)}
                      isFirst={i === 0}
                      isLast={i === effectiveSteps.length - 1}
                      boss={isBoss && i === effectiveSteps.length - 1}
                      started={!finished && (run !== null || offered !== null)}
                      movements={!run && s.stepIndex === firstOpenIndex ? nextMovements : null}
                      works={focusLabel(
                        trainingFocus([s.quest], state.exercisesById),
                        language,
                        t,
                        goal,
                      )}
                      // The button's own door, so it asks about the missing bar too.
                      onContinue={onStart}
                    />
                  ))}
                </YStack>
              </YStack>
            </Card>
          ) : null}

          {/* A rare way out: at the end of the road, not under the thumb that continues. */}
          {run && adventureId != null && !isStarting ? (
            <AppButton
              testID="adventure-leave"
              variant="outline"
              fullWidth
              height={48}
              onPress={() =>
                ask({
                  title: t("adventures.leave_title"),
                  body: t(isBoss ? "adventures.leave_body_boss" : "adventures.leave_body"),
                  cancelLabel: t("common.cancel"),
                  confirmLabel: t("adventures.leave_confirm"),
                  onConfirm: () => {
                    leaveAdventureRun(adventureId)
                      .then(() => load(adventureId))
                      .catch((e) => {
                        reportError("adventure.leave", e);
                        showError(t("adventures.leave_error"));
                      });
                  },
                })
              }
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
              height={60}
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
                  height={60}
                  borderWidth={0}
                  onPress={() => router.push(`/adventures/${chapter.after.id}` as never)}
                >
                  {t("adventures.chapter_previous", { number: chapter.number - 1 })}
                </AppButton>
              ) : null}
              {startButton}
              {/* Opened from Home, the back arrow goes Home: this is the way to the other adventures. */}
              {run ? (
                <AppButton
                  testID="adventure-see-all"
                  variant="outline"
                  fullWidth
                  height={48}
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
