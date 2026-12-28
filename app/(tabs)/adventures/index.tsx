import { LegendList } from "@legendapp/list/react-native";
import { Image } from "expo-image";
import { useFocusEffect, useRouter } from "expo-router";
import type { TFunction } from "i18next";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { XStack, YStack } from "tamagui";
import { coverOf, leadOf, weeksOf } from "@/components/adventures/adventureWords";
import { bossArt } from "@/components/adventures/bossOf";
import { DoneToday } from "@/components/adventures/DoneToday";
import {
  gallerySections,
  isProgramme,
  newHeadline,
  type Picked,
  posterHeadline,
  posterWords,
  type SectionId,
  seriesOf,
  seriesTotal,
} from "@/components/adventures/galleryRules";
import { loadNextSession, type NextSession } from "@/components/adventures/nextSession";
import { ProgrammePoster } from "@/components/adventures/ProgrammePoster";
import { starsFor } from "@/components/adventures/replayStars";
import { GoalPosters, Painting } from "@/components/adventures/seriesParts";
import { useLeaveAdventure } from "@/components/adventures/useLeaveAdventure";
import { startLabel, useStartAdventure } from "@/components/adventures/useStartAdventure";
import { useAmbientVisit, useScreenGuide } from "@/components/chorus/screenCues";
import { VillagerLine } from "@/components/chorus/VillagerLine";
import { AppButton } from "@/components/common/AppButton";
import { Button } from "@/components/common/Button";
import { Card } from "@/components/common/Card";
import { Chip } from "@/components/common/Chip";
import { dragCancelsPress } from "@/components/common/dragCancelsPress";
import { GameIcon } from "@/components/common/GameIcon";
import { Paragraph } from "@/components/common/Paragraph";
import { Skeleton } from "@/components/common/Skeleton";
import { Text } from "@/components/common/Text";
import { TrainSwitch } from "@/components/common/TrainSwitch";
import { useConfirmDialog } from "@/components/common/useConfirmDialog";
import { ForgeButton } from "@/components/forge/ForgeButton";
import { Check, MoreHorizontal, Play } from "@/components/icons";
import { COVERS, GOAL_FILTERS, goalOf, SOON, stacksRow } from "@/constants/adventureShelves";
import {
  type ActiveRunProgress,
  type Adventure,
  activeRunAdventureIds,
  activeRunProgress,
  getFinishedRunCountsByAdventure,
  getRecentSessionHistory,
  listAdventures,
  listExercises,
  suggestDifficultyFromSessions,
} from "@/db";
import { type Chapter, listChapters } from "@/db/chapters";
import { formatDurationEstimate } from "@/db/estimate";
import type { Exercise } from "@/db/exercises";
import { preferences } from "@/db/preferences";
import { startingDifficulty } from "@/db/questConfig";
import { USER_QUEST_AUTHOR } from "@/db/quests";
import type { EquipmentCode } from "@/db/schema";
import { useReminderPace } from "@/hooks/useReminderPace";
import { formatList } from "@/src/i18n/list";
import { reportError } from "@/src/reportError";
import { keepIfSame } from "@/src/sameContent";
import { type AppLanguage, useSettingsStore } from "@/stores/settings";

/** What the gallery reads on each focus. */
type GalleryData = {
  adventures: Adventure[];
  exercisesById: Record<number, Exercise>;
  /** The level a run would start its next session at. */
  level: "easy" | "medium" | "hard";
  owned: EquipmentCode[] | null;
  /** The latest workouts, ten at most: enough to tell a new hero. */
  sessions: number;
};

type LoadState =
  | ({ status: "loading" } & GalleryData)
  | ({ status: "ready" } & GalleryData)
  | ({ status: "error" } & GalleryData);

const ANDROID_MIN_BOTTOM_INSET = 24;

type Row = {
  adventure: Adventure;
  lead: string;
  /** Plain facts under the title: how long, which chapter, what to own, where the run is. */
  facts: { text: string; strong?: boolean }[];
  finishedCount: number;
};

/** The facts of a row: where the run is, or before one, what it asks. */
function rowFacts(
  a: Adventure,
  {
    t,
    finishedCount,
    progress,
  }: {
    t: TFunction;
    finishedCount: number;
    progress: ActiveRunProgress | undefined;
  },
): Row["facts"] {
  const facts: Row["facts"] = [];
  const add = (text: string | null, strong?: boolean) => {
    if (text) facts.push({ text, strong });
  };
  if (progress) {
    add(
      t("adventures.step_progress", {
        current: progress.currentIndex + 1,
        total: a.stepsCount,
      }),
      true,
    );
  } else if (finishedCount === 0) {
    add(a.kit.map((code) => t(`equipment.${code}`)).join(" · "));
  }
  add(a.author === USER_QUEST_AUTHOR ? t("adventures.by_you") : null);
  add(a.coverMissing ? t("adventures.missing_quest_own") : null);
  return facts;
}

/** One adventure in one row: the painting, what it is for, how many sessions. */
function AdventureLine({
  row,
  onPressAdventure,
}: {
  row: Row;
  onPressAdventure: (id: number) => void;
}) {
  const { t } = useTranslation();
  const { width, fontScale } = useWindowDimensions();
  const stacked = stacksRow(width, fontScale);
  const { adventure: a, lead, facts, finishedCount } = row;
  const cover = coverOf(a);
  const count = a.stepsCount;
  const sessions = t("adventures.steps", { count });
  const done = finishedCount > 0 ? t("adventures.completed_times", { count: finishedCount }) : null;

  return (
    <XStack
      testID="adventures-adventure-line"
      mx="5"
      minH={100}
      overflow="hidden"
      rounded="3"
      bg="surface"
      opacity="press:0.92"
      accessibilityRole="button"
      accessibilityLabel={[lead, ...facts.map((f) => f.text), done, sessions]
        .filter(Boolean)
        .join(", ")}
      onPress={() => onPressAdventure(a.id)}
    >
      <YStack width={stacked ? 80 : 104} bg="background" items="center" justify="center">
        {cover ? (
          <Image
            source={cover}
            recyclingKey={String(a.id)}
            // Absolute, so the painting follows the row's height and never sets it.
            style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
            contentFit="cover"
            contentPosition={COVERS[a.enTitle]?.thumb ?? "center"}
            accessible={false}
          />
        ) : (
          <GameIcon name="scroll" size={28} color="textSecondary" />
        )}
      </YStack>
      <YStack flex={1} justify="center" p="3" gap="1">
        <Text fontFamily="heading" fontWeight="700" fontSize={17} color="text">
          {lead}
        </Text>
        {facts.map((f) => (
          <Text key={f.text} fontSize={13} color={f.strong ? "text" : "textSecondary"}>
            {f.text}
          </Text>
        ))}
        {done ? (
          <Text fontSize={13} color="textSecondary">
            <Text fontSize={13} color="resourceGold">
              {starsFor(finishedCount)}
            </Text>{" "}
            {done}
          </Text>
        ) : null}
        {stacked ? (
          <Text fontSize={13} color="text">
            {sessions}
          </Text>
        ) : null}
      </YStack>
      {stacked ? null : (
        <YStack width={68} items="center" justify="center" pr="2">
          <Text fontFamily="heading" fontWeight="700" fontSize={30} color="text">
            {count}
          </Text>
          <Text fontSize={12} color="textSecondary">
            {t("adventures.unit_sessions", { count })}
          </Text>
        </YStack>
      )}
    </XStack>
  );
}

/** The two big lines of the card, and the words on its button. */
function cardWords(
  t: TFunction,
  a: Adventure,
  next: NextSession,
  pace: number | null | undefined,
  language: AppLanguage,
) {
  // A road not begun says its length.
  const lines = posterHeadline(t, posterWords(next)) ?? newHeadline(t, a.stepsCount, pace);
  const length = next.seconds > 0 ? `≈ ${formatDurationEstimate(next.seconds, language)}` : "";
  // Today's is done: the button names the one after, and stays quiet about starting.
  const label = next.doneToday
    ? [t("adventures.step_label", { count: next.index + 1 }), length].filter(Boolean).join(" · ")
    : startLabel(t, {
        bossNext: a.kind === "boss" && next.index === next.total - 1,
        running: next.run !== null,
        finished: false,
        waiting: false,
        start: t("adventures.start_short"),
        length,
      });
  return { ...lines, label };
}

/** Under the card: the button that opens the session, or why there is none. */
function FeaturedAction({
  next,
  label,
  onStart,
  isStarting,
}: {
  next: NextSession | null;
  label: string;
  onStart: (next: NextSession) => void;
  isStarting: boolean;
}) {
  const { t } = useTranslation();
  if (next === null) return <Skeleton height={48} />;
  if (next.unplayable) {
    return (
      <Text fontSize={13} color="textSecondary">
        {t("adventures.missing_quest_own")}
      </Text>
    );
  }
  const caption = isStarting ? String(t("quests.starting")) : label;
  return (
    <>
      {next.doneToday ? <DoneToday /> : null}
      <AppButton
        testID="adventures-start"
        variant={next.doneToday ? "outline" : "primary"}
        // A floor, never a height: a long label wraps and the button grows with it.
        minH={52}
        fontSize={18}
        disabled={isStarting}
        onPress={() => onStart(next)}
      >
        {/* Icon and label centred as one: beside a label that spans, the icon took its own column. */}
        <XStack flex={1} items="center" justify="center" gap="2">
          {next.doneToday ? null : <Play size={18} color="onPrimary" fill="currentColor" />}
          <Button.Text numberOfLines={0} style={{ flexShrink: 1, textAlign: "center" }}>
            {caption}
          </Button.Text>
        </XStack>
      </AppButton>
    </>
  );
}

/** The one big card: the run under way, or the programme to begin with. */
function FeaturedCard({
  adventure: a,
  next,
  chapterLabel,
  pace,
  language,
  onOpen,
  onStart,
  onLeave,
  isStarting,
  fresh,
}: {
  adventure: Adventure;
  /** Null while the session is being priced: the button keeps its place and says nothing. */
  next: NextSession | null;
  chapterLabel: string | null;
  pace: number | null | undefined;
  language: AppLanguage;
  onOpen: () => void;
  onStart: (next: NextSession) => void;
  onLeave: () => void;
  isStarting: boolean;
  /** Offered, not begun: the facts over its goal, and no empty bar. Null once a run is on. */
  fresh: string | null;
}) {
  const { t } = useTranslation();
  const boss = isProgramme(a) ? bossArt(a) : null;
  const words = next ? cardWords(t, a, next, pace, language) : null;

  return (
    <YStack testID="adventures-adventure-card" mx="5" rounded="4" overflow="hidden" bg="surface">
      {fresh !== null ? (
        // Small on purpose: at a poster's height it pushed the goals off the first screen.
        <XStack
          testID="adventure-poster-open"
          minH={96}
          opacity="press:0.92"
          accessibilityRole="button"
          onPress={onOpen}
        >
          <YStack width={112} bg="background">
            <Painting adventure={a} />
          </YStack>
          <YStack flex={1} p="3" gap="1" justify="center" testID="adventure-card-title">
            <Text
              accessibilityRole="header"
              fontFamily="heading"
              fontWeight="700"
              fontSize={20}
              color="text"
            >
              {leadOf(a, language, t)}
            </Text>
            <Text fontSize={13} color="textSecondary">
              {fresh}
            </Text>
          </YStack>
        </XStack>
      ) : (
        <ProgrammePoster
          enTitle={a.enTitle}
          cover={coverOf(a)}
          title={leadOf(a, language, t)}
          headline={words?.headline ?? null}
          unit={words && "unit" in words ? words.unit : null}
          subline={words?.subline ?? null}
          chapterLabel={chapterLabel}
          boss={boss}
          progress={next ? { done: next.done, total: next.total } : null}
          onPress={onOpen}
        />
      )}
      <XStack p="4" pt="3" gap="2" items="flex-end">
        <YStack flex={1} gap="3">
          <FeaturedAction
            next={next}
            label={words?.label ?? ""}
            onStart={onStart}
            isStarting={isStarting}
          />
        </YStack>
        {next?.run ? (
          <AppButton
            testID="adventures-leave"
            variant="outline"
            fullWidth={false}
            width={52}
            minH={52}
            px="0"
            disabled={isStarting}
            accessibilityLabel={t("adventures.leave")}
            onPress={onLeave}
          >
            <MoreHorizontal size={22} color="text" />
          </AppButton>
        ) : null}
      </XStack>
    </YStack>
  );
}

/** A section's title, above its adventures. */
type HeaderRow = { header: string; title: string };
type GalleryItem =
  | HeaderRow
  | { featured: Adventure }
  | { posters: ReturnType<typeof seriesOf> }
  | { line: Row }
  | { soon: string };

const adventureKey = (item: GalleryItem) => {
  if ("header" in item) return `header-${item.header}`;
  if ("soon" in item) return "soon";
  if ("featured" in item) return "featured";
  if ("posters" in item) return "posters";
  return String(item.line.adventure.id);
};
const itemType = (item: GalleryItem) => Object.keys(item)[0] ?? "header";

function SectionHeader({ row }: { row: HeaderRow }) {
  return (
    <YStack testID={`adventures-${row.header}-header`} px="5" pt="3">
      <Text
        accessibilityRole="header"
        fontFamily="heading"
        fontWeight="700"
        fontSize={18}
        color="text"
      >
        {row.title}
      </Text>
    </YStack>
  );
}

/** One at a time: a hero picks an adventure for one goal. "All" is the way back. */
function GoalFilters({
  picked,
  hasDone,
  onPick,
}: {
  picked: Picked;
  hasDone: boolean;
  onPick: (goal: Picked) => void;
}) {
  const { t } = useTranslation();
  const options = [null, ...GOAL_FILTERS, ...(hasDone ? (["done"] as const) : [])];
  return (
    // Wrapped, not scrolled: the last goal sat off the screen, where nobody looks for it.
    <XStack flexWrap="wrap" gap="2" px="5" pt="1" pb="4">
      {options.map((goal) => (
        <Chip
          key={goal ?? "all"}
          testID={`adventures-filter-${goal ?? "all"}`}
          label={t(`adventures.filter_${goal ?? "all"}`)}
          icon={goal === "done" ? <Check size={14} color="text" /> : undefined}
          tone={picked === goal ? "primary" : "default"}
          selected={picked === goal}
          onPress={() => onPick(goal)}
        />
      ))}
    </XStack>
  );
}

const ListGap = () => <YStack height={12} />;

function StatusMessage({
  state,
  onRetry,
  onBrowseQuests,
  onWrite,
}: {
  state: LoadState;
  onRetry: () => void;
  onBrowseQuests: () => void;
  onWrite: () => void;
}) {
  const { t } = useTranslation();

  if (state.status === "error") {
    return (
      <YStack px="5">
        <Card bg="surface" borderWidth={0}>
          <YStack gap="3" items="center" py="2">
            <Text fontSize={32}>😵</Text>
            <Text fontWeight="700" fontSize={16} color="text">
              {t("adventures.load_error")}
            </Text>
            <Paragraph color="textSecondary" size="3" style={{ textAlign: "center" }}>
              {t("errors.generic")}
            </Paragraph>
            <AppButton fullWidth={false} variant="outline" onPress={onRetry}>
              {t("quests.retry")} ↻
            </AppButton>
          </YStack>
        </Card>
      </YStack>
    );
  }

  if (state.status === "loading" && state.adventures.length === 0) {
    // Reserve a poster's height instead of a small "Loading…" card the list jumps from.
    return (
      <YStack px="5">
        <Skeleton height={280} />
      </YStack>
    );
  }

  if (state.status !== "loading" && state.adventures.length === 0) {
    return (
      <YStack px="5">
        <Card bg="surface" borderWidth={0}>
          <YStack gap="3" items="center" py="2">
            <Text fontWeight="700" fontSize={16} color="text">
              {t("adventures.empty_title")}
            </Text>
            <Paragraph color="textSecondary" size="3" style={{ textAlign: "center" }}>
              {t("adventures.empty_subtitle")}
            </Paragraph>
            {/* The hero can write one, and single quests are the way to train meanwhile. */}
            <AppButton fullWidth={false} onPress={onWrite}>
              {t("adventures.write")}
            </AppButton>
            <AppButton fullWidth={false} variant="outline" onPress={onBrowseQuests}>
              {t("quests.gallery_title")}
            </AppButton>
          </YStack>
        </Card>
      </YStack>
    );
  }

  return null;
}

export default function AdventuresGallery() {
  useScreenGuide("guide_adventures");
  useAmbientVisit("menu_visit", { owner: "adventures" });

  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const pace = useReminderPace();
  const { ask, dialog } = useConfirmDialog();
  const { start, isStarting } = useStartAdventure(ask);

  const [state, setState] = useState<LoadState>({
    status: "loading",
    adventures: [],
    exercisesById: {},
    level: "medium",
    owned: null,
    sessions: 0,
  });
  // Every run under way, newest first.
  const [runProgress, setRunProgress] = useState<ActiveRunProgress[]>([]);
  const { width, fontScale } = useWindowDimensions();
  const [picked, setPicked] = useState<Picked>(null);
  const [finishedCounts, setFinishedCounts] = useState<Map<number, number>>(new Map());
  const [runningIds, setRunningIds] = useState<ReadonlySet<number>>(new Set());
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [next, setNext] = useState<NextSession | null>(null);

  const load = useCallback(async () => {
    // Only show the loading state on first load — on focus refetches we already have data.
    setState((s) => (s.adventures.length > 0 ? s : { ...s, status: "loading" }));

    // A promise chain rather than `try`: the React Compiler cannot lower a `?.` or a ternary
    // inside one, and skipped this whole screen over it.
    await Promise.all([
      listAdventures(),
      listExercises(),
      activeRunProgress(),
      getFinishedRunCountsByAdventure(),
      getRecentSessionHistory(10),
      preferences.getTrainingLevel(),
      activeRunAdventureIds(),
      listChapters(),
      preferences.getOwnedEquipment(),
    ])
      .then(
        ([
          adventures,
          exercises,
          progress,
          finished,
          history,
          answer,
          running,
          chapters,
          owned,
        ]) => {
          // Same content, same identity: a focus with nothing new re-renders no row.
          setRunProgress((previous) => keepIfSame(previous, progress));
          setFinishedCounts((previous) => keepIfSame(previous, finished));
          setRunningIds((previous) => keepIfSame(previous, running));
          setChapters((previous) => keepIfSame(previous, chapters));
          const exercisesById = Object.fromEntries(exercises.map((e) => [e.id, e] as const));
          const suggestion = suggestDifficultyFromSessions(history, {
            maxSessions: 10,
            defaultDifficulty: startingDifficulty(answer, history.length),
          });
          // A new object on each focus, so the big card's session is read again.
          setState({
            status: "ready",
            adventures,
            exercisesById,
            level: suggestion.level,
            owned,
            sessions: history.length,
          });
        },
      )
      .catch((e: unknown) => {
        reportError("adventures.gallery", e);
        setState((s) => ({ ...s, status: "error" }));
      });
  }, []);

  const leave = useLeaveAdventure(ask, load);

  // On focus, not on mount: progression and replay stars must be fresh when the hero
  // comes back from a finished session or campaign.
  useFocusEffect(
    useCallback(() => {
      load().catch(() => {
        // Error already handled
      });
    }, [load]),
  );

  const adventures = state.adventures;
  const {
    featured,
    hasDone,
    newcomer,
    soon,
    sections,
    picked: shown,
  } = gallerySections({
    adventures,
    runningIds,
    newestRun: runProgress[0]?.adventureId ?? null,
    finishedCounts,
    chapters,
    sessions: state.sessions,
    picked,
  });
  const chapterOf = (a: Adventure) => chapters.find((c) => c.adventure.id === a.id);
  const featuredId = featured?.id;

  const exercisesById = state.exercisesById;
  const level = state.level;
  const owned = state.owned;
  useEffect(() => {
    if (featuredId === undefined) return;
    let stale = false;
    loadNextSession(featuredId, exercisesById, level, owned)
      .then((session) => {
        if (!stale) setNext(session);
      })
      .catch((e: unknown) => reportError("adventures.next", e));
    return () => {
      stale = true;
    };
  }, [featuredId, exercisesById, level, owned]);

  const chapterLabel = (a: Adventure) => {
    const total = seriesTotal(chapters, a.id);
    return total > 1
      ? t("adventures.chapter_of", { number: chapterOf(a)?.number ?? 1, total })
      : null;
  };

  const line = (a: Adventure): GalleryItem => {
    const finishedCount = finishedCounts.get(a.id) ?? 0;
    const facts = rowFacts(a, {
      t,
      finishedCount,
      progress: runProgress.find((p) => p.adventureId === a.id),
    });
    return { line: { adventure: a, lead: leadOf(a, language, t), facts, finishedCount } };
  };

  const posters =
    shown === "done"
      ? []
      : seriesOf(adventures, chapters).filter(
          ({ steps }) => shown === null || steps.some((a) => goalOf(a)?.filter === shown),
        );
  const titles: Record<SectionId, string> = {
    active: t("adventures.active_section"),
    short: t(newcomer ? "adventures.newcomer_short_section" : "adventures.short_section"),
    yours: t("adventures.yours_section"),
    past: t("adventures.past_section"),
  };
  const listed = ({ id, list }: (typeof sections)[number]): GalleryItem[] => [
    { header: id, title: titles[id] },
    ...list.map(line),
  ];
  const rows: GalleryItem[] = [
    ...(featured && newcomer
      ? [{ header: "newcomer", title: t("adventures.newcomer_section") }]
      : []),
    ...(featured ? [{ featured }] : []),
    // What is under way stays above what could be begun.
    ...sections.filter(({ id }) => id === "active").flatMap(listed),
    ...(posters.length > 0
      ? [{ header: "goals", title: t("adventures.choose_goal") }, { posters }]
      : []),
    ...sections.filter(({ id }) => id !== "active").flatMap(listed),
    ...(soon
      ? [
          {
            soon: t("adventures.soon", {
              goals: formatList(
                SOON.map((goal) => t(`adventures.soon_${goal}`)),
                language,
              ),
            }),
          },
        ]
      : []),
  ];

  const onPressAdventure = (id: number) => router.push(`/adventures/${id}` as never);
  const onWrite = () => router.push("/adventures/edit" as never);

  const onOpenGoal = (theme: string, steps: Adventure[]) =>
    steps.length === 1 && steps[0]
      ? onPressAdventure(steps[0].id)
      : router.push(`/adventures/series?theme=${theme}` as never);

  const renderFeatured = (a: Adventure) => {
    return (
      <FeaturedCard
        adventure={a}
        next={next?.adventureId === a.id ? next : null}
        chapterLabel={chapterLabel(a)}
        pace={pace}
        language={language}
        onOpen={() => onPressAdventure(a.id)}
        onStart={(session) => start(session)}
        onLeave={() => leave(a)}
        isStarting={isStarting}
        fresh={newcomer ? (weeksOf([a], pace, t) ?? "") : null}
      />
    );
  };

  const renderItem = ({ item }: { item: GalleryItem }) => {
    if ("header" in item) return <SectionHeader row={item} />;
    if ("line" in item)
      return <AdventureLine row={item.line} onPressAdventure={onPressAdventure} />;
    if ("featured" in item) return renderFeatured(item.featured);
    if ("posters" in item)
      return (
        <GoalPosters
          groups={item.posters}
          pace={pace}
          stacked={stacksRow(width, fontScale)}
          onOpen={onOpenGoal}
        />
      );
    return (
      <Text testID="adventures-soon" px="5" fontSize={13} color="textSecondary">
        {item.soon}
      </Text>
    );
  };

  return (
    <YStack testID="adventures-screen" flex={1} bg="background" {...dragCancelsPress}>
      <YStack bg="background" pt={insets.top + 12} px="5" pb="3" gap="1">
        <XStack items="center" justify="space-between" gap="2">
          <TrainSwitch active="adventures" />
          <ForgeButton section="adventures" />
        </XStack>
      </YStack>

      <StatusMessage
        state={state}
        onRetry={() => {
          load().catch(() => {
            // Error already handled
          });
        }}
        onBrowseQuests={() => router.push("/quests" as never)}
        onWrite={onWrite}
      />

      {adventures.length > 0 && (
        <LegendList
          data={rows}
          // Rows are rebuilt each render; the big card also reads what is not in its item.
          extraData={[next, isStarting]}
          // In the list, so it scrolls away: pinned, it held half of a 360x640 screen at 130 %.
          ListHeaderComponent={
            <>
              <VillagerLine owner="adventures" />
              <GoalFilters picked={shown} hasDone={hasDone} onPick={setPicked} />
            </>
          }
          renderItem={renderItem}
          keyExtractor={adventureKey}
          getItemType={itemType}
          ItemSeparatorComponent={ListGap}
          recycleItems
          estimatedItemSize={120}
          contentContainerStyle={{
            paddingTop: 8,
            paddingBottom:
              Math.max(insets.bottom, Platform.OS === "android" ? ANDROID_MIN_BOTTOM_INSET : 0) +
              30,
          }}
        />
      )}
      {dialog}
    </YStack>
  );
}
