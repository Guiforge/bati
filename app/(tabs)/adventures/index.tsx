import { LegendList } from "@legendapp/list/react-native";
import { Image } from "expo-image";
import { useFocusEffect, useRouter } from "expo-router";
import type { TFunction } from "i18next";
import { type ReactNode, useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { XStack, YStack } from "tamagui";
import { AdventureFooter } from "@/components/adventures/AdventureFooter";
import { BossMedallion } from "@/components/adventures/BossMedallion";
import { bossArt } from "@/components/adventures/bossOf";
import { focusLabel } from "@/components/adventures/focusLabel";
import { starsFor } from "@/components/adventures/replayStars";
import { StepTrack } from "@/components/adventures/StepTrack";
import { useAmbientVisit, useScreenGuide } from "@/components/chorus/screenCues";
import { VillagerLine } from "@/components/chorus/VillagerLine";
import { AppButton } from "@/components/common/AppButton";
import { Card } from "@/components/common/Card";
import { Chip } from "@/components/common/Chip";
import { dragCancelsPress } from "@/components/common/dragCancelsPress";
import { GameIcon } from "@/components/common/GameIcon";
import { Paragraph } from "@/components/common/Paragraph";
import { Recitatif } from "@/components/common/Recitatif";
import { Skeleton, SkeletonCard } from "@/components/common/Skeleton";
import { Text } from "@/components/common/Text";
import { ForgeButton } from "@/components/forge/ForgeButton";
import { CalendarDays, ChevronRight, Clock, Dumbbell, Sparkles, Zap } from "@/components/icons";
import {
  GOAL_FILTERS,
  type GoalFilter,
  goalOf,
  PROGRAMMES,
  SOON,
} from "@/constants/adventureShelves";
import { type ArtSource, getAdventureAsset } from "@/constants/assetMap";
import {
  type ActiveRunProgress,
  type Adventure,
  activeRunAdventureIds,
  activeRunProgress,
  adventureOrder,
  getFinishedRunCountsByAdventure,
  getRecentSessionHistory,
  listAdventures,
  listExercises,
  previewQuests,
  type QuestPreview,
  suggestDifficultyFromSessions,
} from "@/db";
import { threatRank } from "@/db/bossFights";
import { type Chapter, listChapters } from "@/db/chapters";
import { formatDurationEstimate } from "@/db/estimate";
import { preferences } from "@/db/preferences";
import { getAllQuestConfigs, startingDifficulty } from "@/db/questConfig";
import { USER_QUEST_AUTHOR } from "@/db/quests";
import { formatCount } from "@/db/targets";
import { adventureWeeksLabel, useReminderPace } from "@/hooks/useReminderPace";
import { formatList } from "@/src/i18n/list";
import { localizedText, localizedTitle } from "@/src/i18n/localized";
import { reportError } from "@/src/reportError";
import { keepIfSame } from "@/src/sameContent";
import { type AppLanguage, useSettingsStore } from "@/stores/settings";

function resolveCoverImage(path?: string | null): ArtSource | null {
  if (!path) return null;
  return getAdventureAsset(path);
}

/** The posters' data. The cover quests' chips are priced in one read: see `previewQuests`. */
type GalleryData = {
  adventures: Adventure[];
  previews: ReadonlyMap<number, QuestPreview>;
};

type LoadState =
  | ({ status: "loading" } & GalleryData)
  | ({ status: "ready" } & GalleryData)
  | ({ status: "error" } & GalleryData);

/** A poster whose cover quest was not in the last pricing draws its chips off zero, not a guess. */
const EMPTY_PREVIEW: QuestPreview = { seconds: 0, xp: 0, movements: [] };

const ANDROID_MIN_BOTTOM_INSET = 24;

// Precomputed once per data load — recomputing these in renderItem made every recycled
// row rebuild color maps and re-run the duration estimator while scrolling.
type AdventureRow = {
  adventure: Adventure;
  /** One of the game's twelve-session programmes, see `constants/adventureShelves.ts`. */
  programme: boolean;
  cover: ArtSource | null;
  title: string;
  /** "Vise ta première traction": what it is for. Null on one the hero wrote. */
  goalLabel: string | null;
  description: string;
  kindLabel: string;
  /** "Force · Bras · Dos" — what the campaign trains, so the poster answers it before the tap. */
  focusLabel: string;
  /** Null while the hero's days are still being read. */
  weeksLabel: string | null;
  stepsLabel: string;
  /** "≈ 15 min par séance", null when the cover quest could not be priced. */
  durationLabel: string | null;
  /** "Barre de traction", null when the body is enough. */
  kitLabel: string | null;
  xpLabel: string;
  finishedCount: number;
  /** "★", "★★", "★★★", then "★ ×n" — how many times this campaign was completed. */
  starsLabel: string | null;
  /** 1-4 bolts, null on a route: which of these has a monster worth the trip. */
  threat: 1 | 2 | 3 | 4 | null;
  /** Written by the hero: the card says so, quietly. */
  byHero: boolean;
  /** A programme's monster, by its painting only: its name waits for the fight. Null on a route. */
  boss: ArtSource | null;
  /** "≈ 15 min", beside a clock: one session, without the words. Null when unpriced. */
  durationShort: string | null;
  /** "Après le chapitre 1", on a chapter whose turn has not come. Null on every other. */
  afterLabel: string | null;
};

function buildAdventureRow(
  a: Adventure,
  finishedCount: number,
  language: AppLanguage,
  t: TFunction,
  preview: QuestPreview,
  pace: number | null | undefined,
  chapter: Chapter | undefined,
): AdventureRow {
  const q = a.coverQuest;
  // Same numbers as the quest detail and the quest gallery, off the same saved config, served
  // rung and records — priced off the cover quest, the one step the poster's XP chip advertises.
  const { seconds, xp } = preview;
  const goal = goalOf(a);
  const title = localizedTitle(a, language) || localizedTitle(q, language);

  return {
    adventure: a,
    programme: a.author !== USER_QUEST_AUTHOR && a.enTitle in PROGRAMMES,
    cover: resolveCoverImage(a.imagePath),
    title,
    goalLabel: goal && t(`adventures.goal_${goal.goal}`),
    description:
      localizedText(a, "description", language) || localizedText(q, "description", language),
    kindLabel:
      a.kind === "boss"
        ? t("adventures.kind_boss")
        : a.kind === "event"
          ? t("adventures.kind_event")
          : t("adventures.kind_route"),
    focusLabel: focusLabel(a.focus, language, t, goal),
    weeksLabel: adventureWeeksLabel(a.stepsCount, pace, t),
    stepsLabel: t("adventures.steps", {
      count: a.stepsCount,
    }),
    durationLabel:
      seconds > 0
        ? t("adventures.per_session", { duration: formatDurationEstimate(seconds, language) })
        : null,
    kitLabel: a.kit.map((code) => t(`equipment.${code}`)).join(" · ") || null,
    xpLabel: t("adventures.reward_xp_per_step", {
      count: formatCount(language, xp),
    }),
    finishedCount,
    starsLabel: starsFor(finishedCount),
    // The pool the content tunes, not the hero's scaled one: a browsing card compares campaigns
    // to each other, and threading a difficulty in would make the same monster read differently
    // on two heroes' screens for a reason neither of them chose.
    threat: a.bossTotalHp == null ? null : threatRank(a.bossTotalHp),
    byHero: a.author === USER_QUEST_AUTHOR,
    // A short adventure keeps its BOSS tag and bolts on the art instead.
    boss: a.enTitle in PROGRAMMES && a.author !== USER_QUEST_AUTHOR ? bossArt(a) : null,
    durationShort: seconds > 0 ? formatDurationEstimate(seconds, language) : null,
    afterLabel: chapter?.waiting
      ? t("adventures.chapter_after_number", { number: chapter.number - 1 })
      : null,
  };
}

const COVER_IMAGE_STYLE = { width: "100%", height: "100%" } as const;

/** threatRank is 1-4; identical glyphs still need stable keys. Same list as BossPanel's. */
const THREAT_KEYS = ["threat-1", "threat-2", "threat-3", "threat-4"] as const;

function posterMeta(row: AdventureRow, stepProgressLabel: string | null) {
  // The weeks join once the hero's days are read, never a guess in the meantime. They leave when a
  // run starts: "Étape 4/4 · ≈ 2 semaines" read as two weeks left.
  return [
    stepProgressLabel ?? row.weeksLabel,
    stepProgressLabel || row.programme ? null : row.stepsLabel,
    // Under way, the page prices the step to do next: another figure here was the cover quest's.
    stepProgressLabel ? null : row.durationLabel,
    row.kitLabel,
  ]
    .filter(Boolean)
    .join(" · ");
}

function KindTags({ row }: { row: AdventureRow }) {
  const { t } = useTranslation();
  return (
    <XStack position="absolute" t="3" l="3" items="center" gap="2">
      <Chip
        label={row.kindLabel}
        tone={row.adventure.kind === "boss" ? "primary" : undefined}
        icon={
          row.adventure.kind === "boss" ? (
            // The same `white` the chip writes its own label in. `bgDark` here was
            // 2.71:1 on the `primary` fill, under the 3:1 a meaningful icon needs, next
            // to a label sitting at 7.06:1.
            <GameIcon name="sword" size={14} color="white" accessible={false} />
          ) : undefined
        }
      />
      {/* The same bolts the boss panel draws inside the campaign, read the same way. The
    `BOSS` tag says a monster exists; this says whether it is the Golem's 278 or the
    Ranger's 1115, which is the question a browsing screen was not answering. */}
      {row.threat ? (
        <XStack
          items="center"
          gap={2}
          bg="bgLight"
          rounded="4"
          px="2"
          py="1"
          borderWidth={1}
          borderColor="borderStrong"
          accessibilityLabel={t("boss.threat", { rank: row.threat })}
        >
          {THREAT_KEYS.slice(0, row.threat).map((k) => (
            <Zap key={k} size={14} color="error" />
          ))}
        </XStack>
      ) : null}
    </XStack>
  );
}

/** The goal on the art, the loudest words of the poster. Astride its edge, the hero's feet show. */
function PosterTitle({ row, astride }: { row: AdventureRow; astride: boolean }) {
  if (!row.cover) return null;
  return (
    <YStack position="absolute" b={astride ? -TITLE_OVERHANG : "3"} l="3" r="3" z={1}>
      <Recitatif numberOfLines={2} testID="adventure-card-title">
        {row.goalLabel ?? row.title}
      </Recitatif>
    </YStack>
  );
}

/** One fact of a programme's poster: an icon and a few words. */
function Fact({ icon, label }: { icon?: ReactNode; label: string }) {
  return (
    <XStack items="center" gap="1">
      {icon}
      <Text fontSize={12} color="textSecondary">
        {label}
      </Text>
    </XStack>
  );
}

/**
 * Under a programme's title, before it is begun: how long, how long a session, what to own, each
 * behind an icon. Its kind is the filter's, its muscles wait for its page. Anything
 * else, or a programme under way, keeps the sentence and its XP.
 */
function PosterFacts({
  row,
  meta,
  underWay,
}: {
  row: AdventureRow;
  meta: string;
  underWay: boolean;
}) {
  if (!row.programme || underWay) {
    return (
      <>
        {row.focusLabel ? (
          <Text fontSize={12} color="textSecondary">
            {row.focusLabel}
          </Text>
        ) : null}
        <AdventureFooter meta={meta} xp={row.programme ? null : row.xpLabel} />
      </>
    );
  }
  return (
    <XStack
      testID="adventure-card-facts"
      flexWrap="wrap"
      columnGap="4"
      rowGap="1"
      accessible
      accessibilityLabel={meta}
    >
      {row.weeksLabel ? (
        <Fact icon={<CalendarDays size={13} color="textSecondary" />} label={row.weeksLabel} />
      ) : null}
      {row.durationShort ? (
        <Fact icon={<Clock size={13} color="textSecondary" />} label={row.durationShort} />
      ) : null}
      {row.kitLabel ? (
        <Fact icon={<Dumbbell size={13} color="textSecondary" />} label={row.kitLabel} />
      ) : null}
    </XStack>
  );
}

/** Top left of the art: where a series stands, or what kind of adventure this is. */
function PosterTags({ row, chapter }: { row: AdventureRow; chapter: SeriesChapter | undefined }) {
  const { t } = useTranslation();
  if (chapter) {
    return (
      <XStack position="absolute" t="3" l="3">
        <Chip
          testID="adventure-chapter-tag"
          label={t("adventures.chapter_of", { number: chapter.number, total: chapter.total })}
        />
      </XStack>
    );
  }
  // Not on a programme: each ends on a monster of the top rank, so the tag told none of them
  // apart, and four red bolts over a yoga programme read as its difficulty.
  return row.programme ? null : <KindTags row={row} />;
}

/**
 * A campaign poster: taller banner than a quest ticket, what it is for in plain words, then what it
 * asks. The step track shows up with the run: empty, it was the same twelve dashes on every card.
 */
function AdventureCard({
  row,
  progress,
  onPressAdventure,
  chapter,
  header,
  footer,
}: {
  row: AdventureRow;
  progress: ActiveRunProgress | null;
  onPressAdventure: (id: number) => void;
  /** "Chapitre 1 sur 2", on the art where a series' poster says where it stands. */
  chapter?: SeriesChapter;
  /** The series' chapters before and after this one, inside the same card. */
  header?: ReactNode;
  footer?: ReactNode;
}) {
  const { t } = useTranslation();
  const item = row.adventure;

  const stepProgressLabel = progress
    ? t("adventures.step_progress", {
        current: progress.currentIndex + 1,
        total: item.stepsCount,
      })
    : null;
  const metaLabel = posterMeta(row, stepProgressLabel);
  // The step track needs the art's bottom edge.
  const astride = Boolean(row.cover) && progress === null;

  return (
    <YStack px="5">
      <Card
        testID="adventures-adventure-card"
        p="0"
        overflow="hidden"
        onPress={() => onPressAdventure(item.id)}
      >
        {header}
        <YStack height={220}>
          {row.cover ? (
            <Image
              source={row.cover}
              recyclingKey={String(item.id)}
              style={COVER_IMAGE_STYLE}
              contentFit="cover"
              contentPosition={POSTER_POSITION}
              accessible={false}
            />
          ) : (
            <YStack flex={1} items="center" justify="center">
              <GameIcon name="scroll" size={44} color="textSecondary" />
            </YStack>
          )}
          <PosterTags row={row} chapter={chapter} />
          <PosterTitle row={row} astride={astride} />
          {row.boss && !row.starsLabel ? <BossMedallion art={row.boss} /> : null}
          {row.starsLabel ? (
            <XStack
              position="absolute"
              t="3"
              r="3"
              bg="bgLight"
              rounded="4"
              px="2"
              py="1"
              borderWidth={1}
              borderColor="borderStrong"
              accessibilityLabel={t("adventures.completed_times", { count: row.finishedCount })}
            >
              <Text fontSize={12} fontWeight="700" color="resourceGold">
                {row.starsLabel}
              </Text>
            </XStack>
          ) : null}
        </YStack>

        {progress ? (
          <StepTrack
            done={progress.completedCount}
            total={item.stepsCount}
            label={stepProgressLabel}
          />
        ) : null}

        <YStack gap="2" p="4" pt={astride ? TITLE_OVERHANG + 12 : "4"}>
          {/* Without a cover there is no art to carry it: the lead stays in the body. */}
          {row.cover ? null : (
            <Text
              fontFamily="heading"
              fontWeight="700"
              fontSize={18}
              color="text"
              numberOfLines={2}
            >
              {row.goalLabel ?? row.title}
            </Text>
          )}

          {row.byHero ? (
            <Text fontSize={12} color="textSecondary" testID="adventure-card-by-you">
              {t("adventures.by_you")}
            </Text>
          ) : null}

          {/* The story's name in place of the pitch, which waits on the adventure's page. */}
          {/* Quiet: the goal on the art is the lead, the story only its colour. */}
          {row.goalLabel ? (
            <Text fontSize={14} color="textSecondary">
              {row.title}
            </Text>
          ) : (
            <Paragraph color="text" size="3" numberOfLines={2}>
              {row.description}
            </Paragraph>
          )}

          {item.coverMissing ? (
            // Its preview is of an empty quest: no duration, no XP, and the way to the repair.
            <Text fontSize={13} color="textSecondary">
              {t("adventures.missing_quest_own")}
            </Text>
          ) : (
            <PosterFacts row={row} meta={metaLabel} underWay={progress !== null} />
          )}
        </YStack>
        {footer}
      </Card>
    </YStack>
  );
}

/**
 * A short or a finished adventure, as one row: the programmes keep the posters, so thirteen
 * adventures are not thirteen screens. Same shape as `ExerciseRow`.
 */
function AdventureLine({
  row,
  onPressAdventure,
}: {
  row: AdventureRow;
  onPressAdventure: (id: number) => void;
}) {
  const { t } = useTranslation();
  const meta = row.afterLabel ?? [row.stepsLabel, row.kitLabel].filter(Boolean).join(" · ");
  // The goal leads and the story's name follows. One the hero wrote has a name only.
  const [lead, second] = row.goalLabel ? [row.goalLabel, row.title] : [row.title, row.focusLabel];
  return (
    <XStack
      testID="adventures-adventure-line"
      mx="5"
      minH={72}
      items="center"
      gap="3"
      p="2"
      rounded="3"
      bg="surface"
      borderWidth={1}
      borderColor="borderStrong"
      opacity="press:0.92"
      accessibilityRole="button"
      accessibilityLabel={[
        lead,
        second,
        meta,
        row.finishedCount > 0
          ? t("adventures.completed_times", { count: row.finishedCount })
          : null,
      ]
        .filter(Boolean)
        .join(", ")}
      onPress={() => onPressAdventure(row.adventure.id)}
    >
      <YStack
        width={56}
        height={56}
        rounded="2"
        overflow="hidden"
        bg="background"
        items="center"
        justify="center"
      >
        {row.cover ? (
          <Image
            source={row.cover}
            recyclingKey={String(row.adventure.id)}
            style={COVER_IMAGE_STYLE}
            contentFit="cover"
            accessible={false}
          />
        ) : (
          <GameIcon name="scroll" size={24} color="textSecondary" />
        )}
      </YStack>
      <YStack flex={1} gap="1">
        <Text fontWeight="700" fontSize={15} color="text" numberOfLines={2}>
          {lead}
        </Text>
        {second ? (
          <Text fontSize={12} color="textSecondary" numberOfLines={1}>
            {second}
          </Text>
        ) : null}
        <Text fontSize={12} color="textSecondary" numberOfLines={1}>
          {meta}
        </Text>
      </YStack>
      {row.starsLabel ? (
        <Text fontSize={12} fontWeight="700" color="resourceGold">
          {row.starsLabel}
        </Text>
      ) : null}
      <ChevronRight size={16} color="textSecondary" />
    </XStack>
  );
}

/**
 * The chapter on the poster: the one under way, else the first not played. Always the same shape,
 * chapter 1 first, even when the journal already opened chapter 2: that one says so in its row.
 */
function leadIndex(chapters: SeriesChapter[], running: (id: number) => boolean) {
  const now = chapters.findIndex((c) => running(c.row.adventure.id));
  if (now >= 0) return now;
  const left = chapters.findIndex((c) => c.state !== "done");
  return left >= 0 ? left : chapters.length - 1;
}

/**
 * A programme in chapters, as one card: the chapter to play now on the poster, the others inside
 * the same frame under it. Not a sideways row (judged 21/12): its peek was unreadable, and a second
 * scroll axis over full-width posters is how a swipe opens one.
 */
function ChapterSeries({
  chapters,
  progressFor,
  onPressAdventure,
}: {
  chapters: SeriesChapter[];
  progressFor: (id: number) => ActiveRunProgress | null;
  onPressAdventure: (id: number) => void;
}) {
  const lead = leadIndex(chapters, (id) => progressFor(id) !== null);
  const leading = chapters[lead];
  if (!leading) return null;
  // In reading order: a chapter before the one to play sits above its poster, a later one under it.
  const rows = (list: SeriesChapter[], edge: "top" | "bottom") =>
    list.map((c) => (
      <ChapterRow
        key={c.row.adventure.id}
        chapter={c}
        edge={edge}
        onPressAdventure={onPressAdventure}
      />
    ));
  return (
    <AdventureCard
      row={leading.row}
      progress={progressFor(leading.row.adventure.id)}
      onPressAdventure={onPressAdventure}
      chapter={leading}
      header={rows(chapters.slice(0, lead), "bottom")}
      footer={rows(chapters.slice(lead + 1), "top")}
    />
  );
}

/** Another chapter of the series, past a hairline: muted, never locked, its own door. */
function ChapterRow({
  chapter,
  edge,
  onPressAdventure,
}: {
  chapter: SeriesChapter;
  /** Which side the hairline is on: the one facing the poster. */
  edge: "top" | "bottom";
  onPressAdventure: (id: number) => void;
}) {
  const { t } = useTranslation();
  const { row } = chapter;
  // Its place says the order: above the poster it came before, under it it comes after.
  const label = t("adventures.chapter_number", { number: chapter.number });
  const status = chapter.state === "after" ? row.afterLabel : null;
  return (
    <XStack
      testID="adventures-chapter-row"
      items="center"
      gap="3"
      px="4"
      py="3"
      borderTopWidth={edge === "top" ? 1 : 0}
      borderBottomWidth={edge === "bottom" ? 1 : 0}
      borderColor="borderStrong"
      opacity="press:0.92"
      accessibilityRole="button"
      accessibilityLabel={[
        label,
        row.goalLabel ?? row.title,
        status,
        chapter.state === "done" ? row.starsLabel : null,
      ]
        .filter(Boolean)
        .join(", ")}
      onPress={() => onPressAdventure(row.adventure.id)}
    >
      <YStack width={48} height={48} rounded="2" overflow="hidden" bg="background">
        {row.cover ? (
          <Image
            source={row.cover}
            recyclingKey={String(row.adventure.id)}
            style={COVER_IMAGE_STYLE}
            contentFit="cover"
            accessible={false}
          />
        ) : null}
      </YStack>
      <YStack flex={1} gap="1">
        <Text fontSize={12} fontWeight="700" color="textSecondary" numberOfLines={1}>
          {label}
        </Text>
        <Text fontSize={14} color="text" numberOfLines={2}>
          {row.goalLabel ?? row.title}
        </Text>
      </YStack>
      {chapter.state === "done" && row.starsLabel ? (
        <Text fontSize={12} fontWeight="700" color="resourceGold">
          {row.starsLabel}
        </Text>
      ) : null}
      <ChevronRight size={16} color="textSecondary" />
    </XStack>
  );
}

/** A section's title and what it holds, above its adventures. */
type HeaderRow = { header: string; title: string; hint?: string };
/** One chapter of a series, in the series' order, and where the hero stands on it. */
type SeriesChapter = {
  row: AdventureRow;
  number: number;
  total: number;
  /** Played to the end, open to play, or better after the chapter before. */
  state: "done" | "open" | "after";
};
type GalleryItem =
  | AdventureRow
  | { line: AdventureRow }
  | HeaderRow
  | { soon: string }
  | { series: SeriesChapter[] };

const adventureKey = (item: GalleryItem) => {
  if ("header" in item) return `header-${item.header}`;
  if ("soon" in item) return "soon";
  if ("series" in item) return `series-${item.series[0]?.row.adventure.id}`;
  return String(("line" in item ? item.line : item).adventure.id);
};
const itemType = (item: GalleryItem) => {
  if ("header" in item) return "header";
  if ("soon" in item) return "soon";
  if ("series" in item) return "series";
  return "line" in item ? "line" : "poster";
};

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
      {row.hint ? (
        <Text fontSize={13} color="textSecondary">
          {row.hint}
        </Text>
      ) : null}
    </YStack>
  );
}

/** One goal at a time: a hero picks an adventure for one. "All" is the way back. */
function GoalFilters({
  picked,
  onPick,
}: {
  picked: GoalFilter | null;
  onPick: (goal: GoalFilter | null) => void;
}) {
  const { t } = useTranslation();
  return (
    // Wrapped, not scrolled: the last goal sat off the screen, where nobody looks for it.
    <XStack flexWrap="wrap" gap="2" px="5" pt="1" pb="4">
      {([null, ...GOAL_FILTERS] as const).map((goal) => (
        <Chip
          key={goal ?? "all"}
          testID={`adventures-filter-${goal ?? "all"}`}
          label={t(`adventures.filter_${goal ?? "all"}`)}
          tone={picked === goal ? "primary" : "default"}
          selected={picked === goal}
          onPress={() => onPick(goal)}
        />
      ))}
    </XStack>
  );
}

// Hoisted so the list doesn't get a fresh function identity on every parent render.
/** How far a poster's title hangs under its art. */
const TITLE_OVERHANG = 20;
/** The programmes' heroes stand in the upper two thirds of their picture, above the ground. */
const POSTER_POSITION = { top: "30%", left: "50%" } as const;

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
        <Card bg="surface">
          <YStack gap="3" items="center" py="2">
            <Text fontSize={32}>😵</Text>
            <Text fontWeight="700" fontSize={16} color="text">
              {t("quests.load_error")}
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
      <YStack px="5" gap="3">
        <SkeletonCard>
          <Skeleton height={280} />
        </SkeletonCard>
      </YStack>
    );
  }

  if (state.status !== "loading" && state.adventures.length === 0) {
    return (
      <YStack px="5">
        <Card bg="surface">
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

  const [state, setState] = useState<LoadState>({
    status: "loading",
    adventures: [],
    previews: new Map(),
  });
  // Every run under way, newest first: each poster reads its own.
  const [runProgress, setRunProgress] = useState<ActiveRunProgress[]>([]);
  const [goalFilter, setGoalFilter] = useState<GoalFilter | null>(null);
  const [finishedCounts, setFinishedCounts] = useState<Map<number, number>>(new Map());
  const [runningIds, setRunningIds] = useState<ReadonlySet<number>>(new Set());
  const [chapters, setChapters] = useState<Chapter[]>([]);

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
      getAllQuestConfigs(),
      getRecentSessionHistory(10),
      preferences.getTrainingLevel(),
      activeRunAdventureIds(),
      listChapters(),
    ])
      .then(
        ([
          adventures,
          exercises,
          progress,
          finished,
          questConfigs,
          history,
          answer,
          running,
          chapters,
        ]) => {
          // Same content, same identity: a focus with nothing new re-renders no poster.
          setRunProgress((previous) => keepIfSame(previous, progress));
          setFinishedCounts((previous) => keepIfSame(previous, finished));
          setRunningIds((previous) => keepIfSame(previous, running));
          setChapters((previous) => keepIfSame(previous, chapters));
          const exercisesById = Object.fromEntries(exercises.map((e) => [e.id, e] as const));
          // The cover quests, priced the way each one's own detail screen will price it, in one
          // read for the whole gallery: see `previewQuests`. At the level a campaign would run at,
          // which is the suggestion and not the hero's saved config: the poster said "up to +60 XP
          // per step" over a detail screen quoting +90 for the same step.
          const suggestion = suggestDifficultyFromSessions(history, {
            maxSessions: 10,
            defaultDifficulty: startingDifficulty(answer, history.length),
          });
          return previewQuests(
            adventures.filter((a) => !a.coverMissing).map((a) => a.coverQuest),
            exercisesById,
            questConfigs,
            suggestion.level,
          ).then((previews) => {
            setState((s) => ({
              status: "ready",
              adventures,
              previews: keepIfSame(s.previews, previews),
            }));
          });
        },
      )
      .catch((e: unknown) => {
        reportError("adventures.gallery", e);
        setState((s) => ({ ...s, status: "error" }));
      });
  }, []);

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
  const previews = state.previews;

  const rows = useMemo(() => {
    const build = (a: Adventure) =>
      buildAdventureRow(
        a,
        finishedCounts.get(a.id) ?? 0,
        language,
        t,
        previews.get(a.coverQuestId) ?? EMPTY_PREVIEW,
        pace,
        chapters.find((c) => c.adventure.id === a.id),
      );
    // Ordered before the rows are built, so the sort reads the adventures themselves rather
    // than the display strings derived from them.
    // Under way first (every run, not only the newest), then the rest in `adventureOrder`.
    const order = (list: Adventure[]) =>
      adventureOrder(list, runProgress[0]?.adventureId ?? null, finishedCounts).sort(
        (a, b) => Number(runningIds.has(b.id)) - Number(runningIds.has(a.id)),
      );
    const all = adventures.filter((a) => a.author !== USER_QUEST_AUTHOR);
    const chapterOf = (a: Adventure) => chapters.find((c) => c.adventure.id === a.id);
    const nextOf = (a: Adventure) => {
      const next = chapters.find((c) => c.after.id === a.id);
      return next ? all.find((b) => b.id === next.adventure.id) : undefined;
    };
    // Each series from its first chapter (the one that follows no other) to its last.
    const chains = all
      .filter((a) => !chapterOf(a) && nextOf(a))
      .map((first) => {
        const chain = [first];
        let next = nextOf(first);
        while (next && !chain.includes(next)) {
          chain.push(next);
          next = nextOf(next);
        }
        return chain;
      });
    const inSeries = new Set(chains.flat().map((a) => a.id));
    const game = all.filter((a) => !inSeries.has(a.id));
    // A hero adventure retired on another device stays while a run of it is active here, so that run
    // and its "Laisser la partie" are reachable from somewhere; it leaves when the run ends or is left.
    const own = adventures
      .filter((a) => a.author === USER_QUEST_AUTHOR && (a.isActive === 1 || runningIds.has(a.id)))
      .sort((a, b) => (b.updatedAt?.getTime() ?? 0) - (a.updatedAt?.getTime() ?? 0));
    // Writing one is the header's "Create" (the Forge), so the posters lead.
    // The game's: under way on top, then the programmes left to do, then the short adventures, and
    // the finished ones last, in sight with their stars and their rematch.
    // A filter never hides what is under way.
    const wanted = (a: Adventure) => goalFilter === null || goalOf(a)?.filter === goalFilter;
    const waiting = game.filter((a) => !runningIds.has(a.id) && wanted(a));
    const isPast = (a: Adventure) => (finishedCounts.get(a.id) ?? 0) > 0;
    const line = (a: Adventure) => ({ line: build(a) });
    // A series stays one block wherever it sits: under way, to do, or done to its last chapter.
    const seriesItem = (chain: Adventure[]): GalleryItem => ({
      series: chain.map((a, i) => ({
        row: build(a),
        number: i + 1,
        total: chain.length,
        state: isPast(a) ? "done" : chapterOf(a)?.waiting ? "after" : "open",
      })),
    });
    const running = (chain: Adventure[]) => chain.some((a) => runningIds.has(a.id));
    const restingChains = chains.filter((c) => !running(c) && c.some(wanted));
    const rows: GalleryItem[] = [
      ...order(game.filter((a) => runningIds.has(a.id))).map(build),
      ...chains.filter(running).map(seriesItem),
    ];
    if (rows.length > 0) {
      rows.unshift({
        header: "active",
        title: t("adventures.active_section"),
        hint: t("adventures.active_hint"),
      });
    }
    const left = waiting.filter((a) => !isPast(a));
    const short = left.filter((a) => !(a.enTitle in PROGRAMMES));
    const past = waiting.filter(isPast);
    const pastChains = restingChains.filter((c) => c.every(isPast));
    // A series takes its first chapter's place in the gallery's usual order.
    const rank = new Map(order(all).map((a, i) => [a.id, i]));
    const programmes = [
      ...left.filter((a) => a.enTitle in PROGRAMMES).map((a) => ({ a, item: build(a) })),
      ...restingChains
        .filter((c) => !c.every(isPast))
        .flatMap((c) => (c[0] ? [{ a: c[0], item: seriesItem(c) }] : [])),
    ];
    if (programmes.length > 0) {
      rows.push({
        header: "programmes",
        title: t("adventures.programmes_section"),
        hint: t("adventures.programmes_hint"),
      });
    }
    rows.push(
      // Nothing to buy first: the one that needs a bar was the first a new hero met.
      ...programmes
        .sort(
          (x, y) =>
            Number(x.a.kit.length > 0) - Number(y.a.kit.length > 0) ||
            (rank.get(x.a.id) ?? 0) - (rank.get(y.a.id) ?? 0),
        )
        .map((p) => p.item),
    );
    if (goalFilter === null) {
      rows.push({
        soon: t("adventures.soon", {
          goals: formatList(
            SOON.map((goal) => t(`adventures.soon_${goal}`)),
            language,
          ),
        }),
      });
    }
    if (short.length > 0) {
      rows.push(
        {
          header: "short",
          title: t("adventures.short_section"),
          hint: t("adventures.short_hint"),
        },
        ...short.map(line),
      );
    }
    // The app cannot say what a hero's own adventure is for, so it only shows unfiltered.
    const ownShown = goalFilter === null ? own : own.filter((a) => runningIds.has(a.id));
    if (ownShown.length > 0) {
      rows.push(
        { header: "yours", title: t("adventures.yours_section") },
        ...order(ownShown).map(build),
      );
    }
    if (past.length + pastChains.length > 0) {
      rows.push(
        { header: "past", title: t("adventures.past_section") },
        ...past.map(line),
        ...pastChains.map(seriesItem),
      );
    }
    return rows;
  }, [
    adventures,
    finishedCounts,
    runningIds,
    language,
    t,
    previews,
    runProgress,
    pace,
    goalFilter,
    chapters,
  ]);

  const title = t("adventures.gallery_title");

  const onPressAdventure = (id: number) => router.push(`/adventures/${id}` as never);
  const onWrite = () => router.push("/adventures/edit" as never);

  const renderItem = ({ item }: { item: GalleryItem }) => {
    if ("header" in item) return <SectionHeader row={item} />;
    if ("line" in item)
      return <AdventureLine row={item.line} onPressAdventure={onPressAdventure} />;
    if ("series" in item) {
      return (
        <ChapterSeries
          chapters={item.series}
          progressFor={(id) => runProgress.find((p) => p.adventureId === id) ?? null}
          onPressAdventure={onPressAdventure}
        />
      );
    }
    if ("soon" in item) {
      return (
        <Text testID="adventures-soon" px="5" fontSize={13} color="textSecondary">
          {item.soon}
        </Text>
      );
    }
    return (
      <AdventureCard
        row={item}
        progress={runProgress.find((p) => p.adventureId === item.adventure.id) ?? null}
        onPressAdventure={onPressAdventure}
      />
    );
  };

  return (
    <YStack testID="adventures-screen" flex={1} bg="background" {...dragCancelsPress}>
      <YStack bg="background" pt={insets.top + 12} px="5" pb="3" gap="1">
        {/* The title gives way, never the button: it wraps, since one line cut it to "Galerie des avent…" at 130 %. */}
        <XStack items="center" justify="space-between" gap="2">
          <XStack items="center" gap="2" flex={1} minW={0}>
            <Sparkles size={18} color="text" strokeWidth={2.5} />
            <Text
              flex={1}
              fontFamily="heading"
              fontWeight="700"
              fontSize={20}
              color="text"
              numberOfLines={2}
            >
              {title}
            </Text>
          </XStack>
          <ForgeButton section="adventures" />
        </XStack>
        <Text color="textSecondary" fontSize={13}>
          {t("adventures.gallery_subtitle")}
        </Text>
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
          // In the list, so it scrolls away: pinned, it held half of a 360x640 screen at 130 %.
          ListHeaderComponent={
            <>
              <VillagerLine owner="adventures" />
              <GoalFilters picked={goalFilter} onPick={setGoalFilter} />
            </>
          }
          renderItem={renderItem}
          keyExtractor={adventureKey}
          getItemType={itemType}
          ItemSeparatorComponent={ListGap}
          recycleItems
          estimatedItemSize={300}
          contentContainerStyle={{
            paddingTop: 8,
            paddingBottom:
              Math.max(insets.bottom, Platform.OS === "android" ? ANDROID_MIN_BOTTOM_INSET : 0) +
              30,
          }}
        />
      )}
    </YStack>
  );
}
