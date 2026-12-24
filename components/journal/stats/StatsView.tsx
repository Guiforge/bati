import { useRouter } from "expo-router";
import type { TFunction } from "i18next";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { XStack, YStack } from "tamagui";
import { InkGauge } from "@/components/common/InkGauge";
import { ChevronRight, Clock, Medal, Share2, Skull, Target, TrendingUp } from "@/components/icons";
import {
  ageOf,
  formatHoursMinutes,
  formatShare,
  shortDate,
  withHandMark,
} from "@/components/journal/journalFormat";
import {
  NBlock,
  NButton,
  NHeaderRow,
  NImage,
  NKickerQuiet,
  NMuted,
  NNum,
  NRule,
  NText,
  NTitle,
} from "@/components/journal/nocturne";
import { getExerciseThumb } from "@/constants/assetMap";
import { getDateTimeFormat } from "@/constants/dateFormatters";
import { formatDistance } from "@/constants/distanceFormat";
import { rawColors } from "@/constants/rawColors";
import { dayKey } from "@/db/dates";
import type { DayActivity, WallEntry } from "@/db/journal";
import { MUSCLE_LABELS } from "@/db/labels";
import { behindMuscles } from "@/db/muscleBalance";
import { PATTERN_LABELS } from "@/db/patterns";
import { toBeat } from "@/db/progress";
import { formatCount, formatTargetValue, perSideLabel } from "@/db/targets";
import { localizedName, localizedTitle } from "@/src/i18n/localized";
import { type AppLanguage, useSettingsStore } from "@/stores/settings";
import { FlameLine } from "./FlameLine";
import { MonthCard } from "./MonthCard";
import { ComebackCard, ProgressCard } from "./ProgressCard";
import type { JournalStats } from "./useJournalStats";
import { wallSub } from "./wall";
import { workVerdict } from "./workVerdict";

const fmt = (language: AppLanguage, options: Intl.DateTimeFormatOptions, date: Date) =>
  getDateTimeFormat(language, options).format(date);
const monthName = (language: AppLanguage, date: Date) => fmt(language, { month: "long" }, date);
const number = formatCount;
/** The caption may shrink and wrap on its own line once it has been pushed there. */
const CAPTION_STYLE = { textAlign: "right", flexShrink: 1 } as const;

/** The number on the right of a row: tonight's target, or after a break the last result. */
function rightFigure(
  t: TFunction,
  language: AppLanguage,
  entry: WallEntry,
  now: Date,
  showTarget: boolean,
  comeback: boolean,
): { figure: number | null; unit: string } {
  if (comeback) return { figure: entry.last, unit: t("journal.wall_last_time") };
  const unit = entry.type === "time" ? t("journal.unit_hold") : t("journal.unit_reps");
  // A movement never logged has nothing to beat: "1 reps" under "Never logged" read as a dare
  // to do one rep. The first try sets the record, which the card's caption says.
  const figure = entry.best == null || !showTarget ? null : toBeat(entry, now);
  return { figure, unit: perSideLabel(unit, entry.perSide, language) };
}

export function WallRow({
  entry,
  now,
  showTarget = true,
  comeback = false,
}: {
  entry: WallEntry;
  now: Date;
  /** False in a light week: the objective is lower than the record, so no target above it. */
  showTarget?: boolean;
  /** After a break: the last result and its date, nothing to beat. */
  comeback?: boolean;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const language = useSettingsStore((s) => s.language);
  const age = entry.recordAt ? ageOf(entry.recordAt, now).kind : null;
  // A record that fell today or yesterday is still news: tagged.
  const fresh = !comeback && (age === "today" || age === "yesterday");
  const sub = comeback
    ? { before: entry.lastAt ? shortDate(language, entry.lastAt, now) : "", when: "", after: "" }
    : wallSub(t, language, entry, now);
  const session = entry.lastHitSessionId;
  const { figure, unit } = rightFigure(t, language, entry, now, showTarget, comeback);
  return (
    <XStack
      testID="journal-wall-row"
      onPress={() => router.push(`/exercises/${entry.exerciseId}` as never)}
      accessibilityRole="button"
      items="center"
      gap={11}
      p={8}
      minH={48}
      rounded={8}
      bg="ink800"
      opacity={`${entry.best == null ? 0.8 : 1} press:0.85`}
    >
      <NImage source={getExerciseThumb(entry.imagePath)} size={44} />
      <YStack flex={1} minW={0}>
        <XStack items="center" gap={6}>
          <NText fontWeight="500" fontSize={16} numberOfLines={1} style={{ flexShrink: 1 }}>
            {localizedName(
              {
                enName: entry.name.en,
                frName: entry.name.fr,
                deName: entry.name.de,
                esName: entry.name.es,
                ruName: entry.name.ru,
                zhName: entry.name.zh,
              },
              language,
            )}
          </NText>
          {fresh ? (
            <YStack bg="gold800" rounded={6} px={7} py={1}>
              <NText fontSize={9.5} lineHeight="14px" letterSpacing={0.8} color="gold100">
                {t("journal.wall_new")}
              </NText>
            </YStack>
          ) : null}
        </XStack>
        {/* Never cut: the date is at the end of the line. */}
        <NMuted testID="journal-wall-sub">
          {sub.before}
          {/* The row opens the movement; the record's date opens that day. A veteran's question
              about a record is "what did I do that day", and History is hundreds of rows away from
              it. A link inside the line, because the row's own tap is taken. */}
          {sub.when && session != null ? (
            <NMuted
              testID="journal-wall-record-day"
              color="text"
              textDecorationLine="underline"
              accessibilityRole="link"
              onPress={() => router.push(`/journal/${session}` as never)}
            >
              {sub.when}
            </NMuted>
          ) : (
            sub.when
          )}
          {sub.after}
        </NMuted>
      </YStack>
      {figure == null ? null : (
        <YStack items="flex-end">
          <NNum fontSize={24} lineHeight="26px">
            {formatTargetValue({ type: entry.type, value: figure }, language)}
          </NNum>
          <NMuted fontSize={11}>{unit}</NMuted>
        </YStack>
      )}
    </XStack>
  );
}

function Wall({ stats }: { stats: JournalStats }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { isFirstDay, lightWeek } = stats;
  const comeback = stats.comeback !== null;
  // A beginner has nothing to beat yet: the card above shows what was done.
  if (stats.progress.firsts.length > 0 && !comeback) return null;
  // Every record shown as a gain above leaves no row, and the door to them all stays.
  const empty = stats.wall.length === 0;
  if (empty && stats.progress.gains.length === 0) return null;
  const title = isFirstDay
    ? "journal.wall_empty"
    : comeback
      ? "journal.wall_resume"
      : // A light week asks less than the record: a target above that would contradict the set.
        lightWeek
        ? "journal.wall_standing"
        : "journal.wall_tonight";

  return (
    <NBlock testID="journal-wall" mx="5">
      <NHeaderRow>
        {empty ? null : <NTitle>{t(title)}</NTitle>}
        {isFirstDay ? (
          <NMuted fontSize={11} style={CAPTION_STYLE}>
            {t("journal.wall_meta_first")}
          </NMuted>
        ) : null}
      </NHeaderRow>
      <YStack pt={8} gap={6}>
        {stats.wall.map((entry) => (
          <WallRow
            key={`${entry.exerciseId}:${entry.type}`}
            entry={entry}
            now={stats.now}
            showTarget={!lightWeek}
            comeback={comeback}
          />
        ))}
        {/* The wall shows the few worth beating; the rest of what stands is one tap away. */}
        {isFirstDay ? null : (
          <NButton
            testID="journal-wall-all-records"
            minH={44}
            onPress={() => router.push("/journal/records" as never)}
          >
            {t("journal.wall_all_records")}
          </NButton>
        )}
      </YStack>
    </NBlock>
  );
}

/**
 * Against the same days of last month, in words: "2 more than in August". A bare "-5" under a
 * count of reps was read as a percentage, and a drop is never painted as an alarm.
 */
function Delta({
  now,
  was,
  month,
  hidden,
}: {
  now: number;
  was: number;
  month: string;
  /** A hero who started after last month's window has nothing to be compared against. */
  hidden: boolean;
}) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  if (hidden) return null;
  const diff = Math.round(now - was);
  if (diff === 0) return <NMuted fontSize={11}>{t("journal.delta_same", { month })}</NMuted>;
  return (
    <NText fontSize={11} lineHeight="15px" color={diff > 0 ? "gold300" : "textSecondary"}>
      {t(diff > 0 ? "journal.delta_up" : "journal.delta_down", {
        value: number(language, Math.abs(diff)),
        month,
      })}
    </NText>
  );
}

function Figure({
  value,
  unit,
  children,
}: {
  value: string;
  unit?: string;
  children?: React.ReactNode;
}) {
  return (
    <YStack width="47%">
      <XStack items="baseline" gap={5}>
        <NNum fontSize={21} lineHeight="26px">
          {value}
        </NNum>
        {unit ? <NMuted fontSize={11.5}>{unit}</NMuted> : null}
      </XStack>
      {children}
    </YStack>
  );
}

/** "Pull-ups, Sep 14", or the date alone for a record saved before it kept its name (0051). */
function recordLine(
  t: TFunction,
  language: AppLanguage,
  record: JournalStats["month"]["current"]["latestRecord"],
): string {
  if (!record) return t("journal.fig_no_record");
  const date = shortDate(language, record.at);
  const name = record.exerciseName
    ? record.exerciseName[language] || record.exerciseName.en
    : t(`journal.record_${record.kind}`, { defaultValue: "" });
  return name ? t("journal.fig_record_latest", { name, date }) : date;
}

export function MonthBlock({ stats }: { stats: JournalStats }) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const distanceUnit = useSettingsStore((s) => s.distanceUnit);
  const { month, now } = stats;
  const { current, previous } = month;
  const previousName = monthName(language, month.previousFrom);
  const newThisMonth =
    stats.firstSessionAt != null && stats.firstSessionAt.getTime() > month.previousTo.getTime();

  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const todayKey = dayKey(now);

  return (
    <NBlock testID="journal-month" mx="5" mt={6}>
      <NHeaderRow>
        <NKickerQuiet>
          {t("journal.month_so_far", { month: monthName(language, now) })}
        </NKickerQuiet>
        <NMuted fontSize={11} style={CAPTION_STYLE}>
          {t("journal.month_vs", { month: previousName, count: month.days })}
        </NMuted>
      </NHeaderRow>

      <XStack flexWrap="wrap" rowGap={11} columnGap="6%" mt={11}>
        <Figure
          value={number(language, current.quests)}
          unit={t("journal.fig_quests", { count: current.quests })}
        >
          <Delta
            now={current.quests}
            was={previous.quests}
            month={previousName}
            hidden={newThisMonth}
          />
        </Figure>
        <Figure value={number(language, current.reps)} unit={t("journal.fig_reps")}>
          <Delta
            now={current.reps}
            was={previous.reps}
            month={previousName}
            hidden={newThisMonth}
          />
        </Figure>
        <Figure value={formatHoursMinutes(t, current.questSeconds)}>
          <NMuted fontSize={11}>
            {/* Over the quests that kept a duration: a row with none would pull the average down. */}
            {/* An average of one quest is that quest: "4 min each" beside a single run. */}
            {current.timedQuests > 1
              ? t("journal.fig_time_each", {
                  avg: formatHoursMinutes(t, current.questSeconds / current.timedQuests),
                })
              : t("journal.fig_time")}
          </NMuted>
        </Figure>
        <Figure
          value={
            current.leaguesM > 0
              ? formatDistance(current.leaguesM, distanceUnit, language)
              : distanceUnit === "imperial"
                ? "0 mi"
                : "0 km"
          }
        >
          <NMuted fontSize={11}>
            {current.outings > 0
              ? withHandMark(
                  t,
                  t("journal.fig_outings", { count: current.outings }),
                  current.handOutings,
                )
              : t("journal.fig_no_outings")}
          </NMuted>
        </Figure>
        <Figure value={number(language, current.xp)} unit={t("journal.fig_xp")}>
          <Delta now={current.xp} was={previous.xp} month={previousName} hidden={newThisMonth} />
        </Figure>
        <Figure
          value={number(language, current.records)}
          unit={t("journal.fig_records", { count: current.records })}
        >
          <NMuted fontSize={11} numberOfLines={1}>
            {recordLine(t, language, current.latestRecord)}
          </NMuted>
        </Figure>
      </XStack>

      <NRule />

      {/* One row, always: each mark takes its share of the width, up to its 9 dp. Fixed at 9 with a
          wrap, a 31-day month dropped its last day onto a line of its own on a phone. */}
      <XStack gap={3} accessibilityElementsHidden>
        {Array.from({ length: daysInMonth }, (_, index) => {
          const day = new Date(now.getFullYear(), now.getMonth(), index + 1);
          const key = dayKey(day);
          return (
            <DayMark
              key={key}
              kind={month.activity.get(key)}
              today={key === todayKey}
              future={day.getTime() > now.getTime()}
            />
          );
        })}
      </XStack>
      <NMuted fontSize={11} mt={8} lineHeight="16px">
        {t("journal.frieze_legend")}
      </NMuted>
    </NBlock>
  );
}

/**
 * One day's mark: filled for a quest, hollow for an outing, pierced for both, dark for what is still
 * to come. Today wears a light frame, a colour no other mark uses: a gold ring read as an outing.
 */
function DayMark({
  kind,
  today,
  future,
}: {
  kind: DayActivity | undefined;
  today: boolean;
  future: boolean;
}) {
  const filled = kind === "quest" || kind === "both";
  let bg: "resourceGold" | "ink900" | "ink800" | undefined = "ink800";
  if (filled) bg = "resourceGold";
  else if (kind === "outing") bg = undefined;
  else if (future) bg = "ink900";
  return (
    <YStack
      // Its share of the row's width, never wider than 9 dp.
      flex={1}
      maxW={9}
      aspectRatio={1}
      rounded={2}
      bg={bg}
      borderWidth={today || kind === "outing" ? 1.5 : 0}
      borderColor={today ? "text" : "gold600"}
      items="center"
      justify="center"
    >
      {kind === "both" ? <YStack width={3} height={3} rounded={1} bg="surface2" /> : null}
    </YStack>
  );
}

const WORK_FILLS = ["resourceGold", "gold600", "gold700", "gold800"] as const;

function WorkBlock({ stats }: { stats: JournalStats }) {
  const { t } = useTranslation();
  const router = useRouter();
  const language = useSettingsStore((s) => s.language);
  // A label is drawn only where its segment holds it with room to spare: by share alone,
  // "Shoulders 21%" was judged to fit and ran into "Legs 18%" with no gap. The verdict below
  // names the muscles that are behind, with their share, so a dropped label loses nothing.
  const [rowWidth, setRowWidth] = useState(0);
  const { balance } = stats;
  if (balance.totalVolume === 0) return null;
  const verdict = workVerdict(t, language, balance);
  const shown = balance.muscles.filter((m) => m.percentage > 0);
  const label = (code: keyof typeof MUSCLE_LABELS) => MUSCLE_LABELS[code][language];
  const total = shown.reduce((sum, m) => sum + m.percentage, 0) || 1;
  // ponytail: glyphs estimated at 0.56 em of the 10 px label (read off a phone capture), no text
  // measuring, and 6 dp of air before the next label; measure with
  // onTextLayout if names start being dropped while they visibly fit.
  const fits = (text: string, pct: number) =>
    text.length * 5.6 + 6 <= ((rowWidth - 2 * (shown.length - 1)) * pct) / total;

  return (
    <NBlock testID="journal-work" mx="5" mt={6}>
      <NHeaderRow>
        <NKickerQuiet>{t("journal.work_title")}</NKickerQuiet>
        <NMuted fontSize={11} style={CAPTION_STYLE}>
          {t("journal.work_meta", { reps: number(language, stats.reps30) })}
        </NMuted>
      </NHeaderRow>
      <XStack height={32} items="flex-end" gap={2} mt={11}>
        {shown.map((m, index) => {
          const weak = behindMuscles(balance).includes(m.muscle);
          return (
            <YStack
              key={m.muscle}
              flex={m.percentage}
              height={`${Math.max(16, (m.percentage / (shown[0]?.percentage || 1)) * 100)}%`}
              bg={weak ? "ink800" : (WORK_FILLS[index] ?? "gold800")}
              borderWidth={weak ? 1 : 0}
              borderColor="resourceGold"
              borderTopLeftRadius={2}
              borderTopRightRadius={2}
            />
          );
        })}
      </XStack>
      <XStack gap={2} mt={5} onLayout={(e) => setRowWidth(e.nativeEvent.layout.width)}>
        {shown.map((m) => {
          const text = `${label(m.muscle)} ${formatShare(language, m.percentage)}`;
          return (
            <NMuted
              key={m.muscle}
              flex={m.percentage}
              fontSize={10}
              lineHeight="13px"
              numberOfLines={1}
            >
              {fits(text, m.percentage) ? text : ""}
            </NMuted>
          );
        })}
      </XStack>
      <XStack mt={11} flexWrap="wrap" items="baseline" gap={6}>
        <NText fontSize={12.5} lineHeight="18px">
          {verdict.text}
        </NText>
        <NText
          testID="journal-work-link"
          fontSize={12.5}
          lineHeight="18px"
          color="resourceGold"
          onPress={() => router.push("/journal/balance" as never)}
          accessibilityRole="link"
        >
          {verdict.behind ? t("journal.work_fix") : t("journal.work_see")} →
        </NText>
      </XStack>
    </NBlock>
  );
}

/** "Horizontal push: 9 hard sets this week", one line per movement pattern (E-03, D-30). */
function HardSetsBlock({ stats }: { stats: JournalStats }) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  if (stats.hardSets.length === 0) return null;

  return (
    <NBlock testID="journal-hard-sets" mx="5" mt={6}>
      <NKickerQuiet>{t("journal.hard_sets_title")}</NKickerQuiet>
      <YStack mt={9} gap={4}>
        {stats.hardSets.map(({ pattern, sets }) => (
          <NText key={pattern} fontSize={12.5} lineHeight="18px">
            {t("journal.hard_sets_line", {
              pattern: PATTERN_LABELS[pattern][language],
              count: sets,
            })}
          </NText>
        ))}
      </YStack>
    </NBlock>
  );
}

export function LevelRow({ stats }: { stats: JournalStats }) {
  const { t } = useTranslation();
  const router = useRouter();
  const language = useSettingsStore((s) => s.language);
  const { level, shelf } = stats;
  const count = t("journal.chip_achievements", { unlocked: shelf.unlocked, total: shelf.total });

  return (
    <NBlock
      testID="journal-level"
      mx="5"
      mt={6}
      onPress={() => router.push("/journal/achievements" as never)}
    >
      <XStack items="center" gap={11}>
        <Medal size={24} color="resourceGold" strokeWidth={2.5} />
        <YStack flex={1} minW={0} gap={6}>
          <NHeaderRow>
            <NText fontWeight="500">{t("journal.level_kicker", { level: level.level })}</NText>
            <NMuted testID="journal-level-xp">
              {t("journal.level_meta", {
                current: formatCount(language, level.currentLevelXp),
                total: formatCount(language, level.currentLevelXp + level.xpToNextLevel),
              })}
            </NMuted>
          </NHeaderRow>
          <InkGauge
            testIDPrefix="journal-level-gauge"
            progress={level.xpProgress / 100}
            fill="resourceGold"
            track="gold800"
            frame={rawColors.borderStrong}
          />
          <NMuted numberOfLines={1}>
            {[count, shelf.next && localizedTitle(shelf.next.definition, language)]
              .filter(Boolean)
              .join(" · ")}
          </NMuted>
        </YStack>
        <ChevronRight size={18} color="textSecondary" />
      </XStack>
    </NBlock>
  );
}

/** The other pages of the Journal, one tile each. */
function Links({ stats }: { stats: JournalStats }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { chronicle } = stats;
  const links = [
    {
      testID: "journal-chip-lifetime",
      Icon: Clock,
      label: "journal.chip_lifetime",
      to: "/journal/lifetime",
    },
    { testID: "journal-chip-paths", Icon: TrendingUp, label: "journal.link_paths", to: "/paths" },
    { testID: "journal-chip-oath", Icon: Target, label: "journal.link_oath", to: "/oath" },
    ...(stats.bosses > 0
      ? [
          {
            testID: "journal-chip-bosses",
            Icon: Skull,
            label: "journal.link_bosses",
            to: "/journal/bosses",
          },
        ]
      : []),
    ...(chronicle
      ? [
          {
            testID: "journal-chronicle",
            Icon: Share2,
            label: "journal.link_chronicle",
            to: "/chronicle",
          },
        ]
      : []),
  ];

  return (
    // Three a row at most, two where a long word needs the width (320 dp).
    <XStack mx="5" mt={11} flexWrap="wrap" gap={4}>
      {links.map(({ testID, Icon, label, to }) => (
        <YStack
          key={testID}
          testID={testID}
          minW={110}
          style={{ flexGrow: 1, flexBasis: "30%" }}
          minH={60}
          p={4}
          gap={4}
          rounded={8}
          bg="surface2 press:ink800"
          items="center"
          justify="center"
          accessibilityRole="button"
          onPress={() => router.push(to as never)}
        >
          <Icon size={20} color="text" />
          <NText fontSize={12} lineHeight="15px" style={{ textAlign: "center" }}>
            {t(label)}
          </NText>
        </YStack>
      ))}
    </XStack>
  );
}

/**
 * The stats page: the flame, what was gained, what to beat, the level, then the month and the
 * work. Detail is a tap away.
 */
export function StatsView({ stats }: { stats: JournalStats }) {
  return (
    <YStack testID="journal-stats" pb={17}>
      <FlameLine stats={stats} />
      {stats.monthPicture ? <MonthCard window={stats.monthPicture} /> : null}
      {stats.comeback ? <ComebackCard comeback={stats.comeback} /> : null}
      <ProgressCard progress={stats.progress} />
      <Wall stats={stats} />
      <LevelRow stats={stats} />
      {stats.isFirstDay ? null : <MonthBlock stats={stats} />}
      <WorkBlock stats={stats} />
      <HardSetsBlock stats={stats} />
      <Links stats={stats} />
    </YStack>
  );
}
