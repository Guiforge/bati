import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import Svg, { Circle, Path } from "react-native-svg";
import { XStack, YStack } from "tamagui";
import { formatHoursMinutes, shortDate } from "@/components/journal/journalFormat";
import { NBlock, NButton, NMuted, NNum, NText, NTitle } from "@/components/journal/nocturne";
import { getDateTimeFormat } from "@/constants/dateFormatters";
import { formatClock, formatDistance, formatRate } from "@/constants/distanceFormat";
import { rawColors } from "@/constants/rawColors";
import { preferences } from "@/db/preferences";
import {
  bestOfAll,
  byMonth,
  byYear,
  fillRunBests,
  measuredOf,
  prepareCooperRun,
  type RunBests,
  totalOf,
  yearsOf,
} from "@/db/runs";
import type { Locomotion } from "@/db/schema";
import { useRateKind } from "@/hooks/useRateKind";
import { BEST_METRES, vo2max } from "@/src/gps/trace";
import { reportError } from "@/src/reportError";
import { useSettingsStore } from "@/stores/settings";
import { type JournalStats, type Kind, kindOf } from "./useJournalStats";

/** How many past tests are listed under the latest. */
const TESTS_SHOWN = 5;
/** Two runs are a line between two points: no curve. */
const PACES_FROM = 3;

type Rows = JournalStats["practice"];

/** The figures of a practice, in words. Nothing measured, no pace. */
function useWords(kind: Kind) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const unit = useSettingsStore((s) => s.distanceUnit);
  const rate = useRateKind(kind === "session" ? null : kind);
  return {
    count: (count: number) =>
      t(kind === "session" ? "journal.cal_sessions" : "journal.fig_outings", { count }),
    ground: (metres: number) => formatDistance(metres, unit, language),
    time: (seconds: number) => formatHoursMinutes(t, seconds),
    rate: (metres: number, seconds: number) =>
      metres > 0 ? formatRate(metres, seconds * 1000, unit, language, rate) : null,
    speed: rate === "speed",
  };
}

/**
 * Each month of a year, or each year (`year` null): the ground covered as a bar, or the time when
 * nothing has a distance.
 */
function Bars({ rows, year, kind }: { rows: Rows; year: number | null; kind: Kind }) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const words = useWords(kind);
  const name = getDateTimeFormat(language, { month: "short" });
  const bars =
    year === null
      ? byYear(rows).map((y) => ({ ...y, label: String(y.year) }))
      : byMonth(rows, year).map((m) => ({ ...m, label: name.format(m.month) }));
  const far = bars.some((b) => b.metres > 0);
  const size = (b: (typeof bars)[number]) => (far ? b.metres : b.seconds);
  const top = Math.max(1, ...bars.map(size));
  return (
    <YStack mt={14} gap={6}>
      {bars.map((b) => (
        <XStack key={b.label} testID="journal-practice-bar" items="center" gap={8} accessible>
          <NMuted width={48} color="text">
            {b.label}
          </NMuted>
          <YStack flex={1}>
            <YStack
              width={`${(size(b) / top) * 100}%`}
              height={10}
              rounded={3}
              style={{ backgroundColor: rawColors.chartDone }}
            />
          </YStack>
          <NText fontSize={12} style={{ textAlign: "right", minWidth: 52 }}>
            {b.metres > 0 ? words.ground(b.metres) : words.time(b.seconds)}
          </NText>
          <NMuted fontSize={12} style={{ textAlign: "right", minWidth: 62 }}>
            {words.rate(b.moved.metres, b.moved.seconds) ?? words.count(b.count)}
          </NMuted>
        </XStack>
      ))}
      {kind === "run" ? <NMuted>{t("journal.run_pace_note")}</NMuted> : null}
    </YStack>
  );
}

const PACE_HEIGHT = 90;
const PAD = 6;

/**
 * Every measured outing of the year by its date, the quickest at the top. Over all years
 * (`monthly`), one point per month: hundreds of outings would be a scribble.
 */
function PaceCurve({ rows, kind, monthly }: { rows: Rows; kind: Locomotion; monthly: boolean }) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const words = useWords(kind);
  const title = monthly
    ? t(words.speed ? "journal.month_speed" : "journal.month_pace")
    : t(words.speed ? "journal.each_speed" : "journal.each_pace");
  const [width, setWidth] = useState(0);
  // Oldest first, as a curve reads.
  const points = monthly
    ? yearsOf(rows)
        .flatMap((year) => byMonth(rows, year))
        .filter((m) => m.moved.metres > 0)
        .map((m) => ({ at: m.month.getTime(), pace: m.moved.seconds / m.moved.metres }))
    : measuredOf(rows, kind)
        .map((run) => ({ at: run.performedAt.getTime(), pace: run.movingSeconds / run.metres }))
        .reverse();
  const [first] = points;
  const last = points.at(-1);
  if (!first || !last || points.length < PACES_FROM) return null;
  const paces = points.map((p) => p.pace);
  const quick = Math.min(...paces);
  const slow = Math.max(...paces);
  const say = (pace: number) => words.rate(1000, pace * 1000) ?? "";
  const x = (at: number) =>
    PAD + ((at - first.at) / Math.max(1, last.at - first.at)) * (width - 2 * PAD);
  const y = (pace: number) =>
    PAD + ((pace - quick) / Math.max(0.001, slow - quick)) * (PACE_HEIGHT - 2 * PAD);
  const month = getDateTimeFormat(
    language,
    monthly ? { month: "short", year: "numeric" } : { month: "short" },
  );
  return (
    <YStack
      testID="journal-paces"
      mt={14}
      gap={4}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${title}. ${say(first.pace)} → ${say(last.pace)}`}
    >
      <NText fontWeight="500">{title}</NText>
      <NMuted>
        {t(monthly ? "journal.quickest_month" : "journal.quickest", { value: say(quick) })}
      </NMuted>
      <YStack height={PACE_HEIGHT} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 ? (
          <Svg width={width} height={PACE_HEIGHT}>
            <Path
              d={`M${points.map((p) => `${x(p.at).toFixed(1)} ${y(p.pace).toFixed(1)}`).join(" L")}`}
              fill="none"
              stroke={rawColors.chartPull}
              strokeWidth={2.5}
              strokeLinejoin="round"
            />
            <Circle cx={x(last.at)} cy={y(last.pace)} r={4.5} fill={rawColors.chartPull} />
          </Svg>
        ) : null}
      </YStack>
      <XStack justify="space-between">
        <NMuted>{month.format(first.at)}</NMuted>
        <NMuted>{month.format(last.at)}</NMuted>
      </XStack>
    </YStack>
  );
}

/**
 * The best times ever, and the year's VO2max, read from the traces after the block is on screen,
 * one run at a time, and only while the page has the focus. Until they are all read, nothing is said.
 */
function BestTimes({
  runs,
  year,
  tested,
}: {
  runs: JournalStats["runs"];
  year: number;
  /** A test stands: its figure is the better one, and the only one shown. */
  tested: boolean;
}) {
  const { t } = useTranslation();
  const [all, setAll] = useState<Record<string, RunBests> | null>(null);

  useFocusEffect(
    useCallback(() => {
      let left = false;
      fillRunBests(runs, () => left)
        .then((read) => {
          if (read) setAll(read);
        })
        .catch((e: unknown) => reportError("journal.runBests", e));
      return () => {
        left = true;
      };
    }, [runs]),
  );

  const bests = all && bestOfAll(all);
  const shown = BEST_METRES.flatMap((metres, i) => {
    const seconds = bests?.[i];
    return seconds == null ? [] : [{ km: metres / 1000, seconds }];
  });
  // An ordinary run is not flat out, so its best 12 minutes give a floor, and the line says so.
  const twelve = Math.max(
    0,
    ...runs
      .filter((run) => run.performedAt.getFullYear() === year)
      .map((run) => all?.[run.uuid]?.twelve ?? 0),
  );
  if (all && shown.length === 0 && twelve === 0) return null;

  return (
    <>
      {/* The height is held while the traces are read, so nothing below jumps. */}
      <YStack mt={14} minH={66}>
        <XStack gap={4}>
          {shown.map(({ km, seconds }) => (
            <YStack key={km} testID={`journal-best-${km}`} flex={1} items="center" accessible>
              <NNum fontSize={20} lineHeight="26px" color="resourceGold">
                {formatClock(seconds * 1000)}
              </NNum>
              <NMuted>{t("journal.run_km", { km })}</NMuted>
            </YStack>
          ))}
        </XStack>
        {shown.length > 0 ? (
          <NMuted style={{ textAlign: "center" }}>{t("journal.run_bests_note")}</NMuted>
        ) : null}
      </YStack>
      {twelve > 0 && !tested ? (
        <YStack testID="journal-vo2-floor" mt={11} accessible>
          <XStack items="baseline" flexWrap="wrap" columnGap={6}>
            <NNum fontSize={32} lineHeight="38px">
              {vo2max(twelve)}
            </NNum>
            <NMuted>{t("journal.vo2_least")}</NMuted>
          </XStack>
          <NText fontSize={13} lineHeight="19px">
            {t("journal.vo2_what")}
          </NText>
          <NMuted>{t("journal.vo2_floor", { year })}</NMuted>
        </YStack>
      ) : null}
    </>
  );
}

/** Runs are newest first, so the tests read newest first; a deleted session takes its test along. */
const testsOf = ({ runs, cooperTests }: JournalStats) =>
  runs.flatMap((run) => {
    const test = cooperTests.find((c) => c.uuid === run.uuid);
    return test ? [{ ...test, at: run.performedAt }] : [];
  });

/** The confirmed tests, then the door to the next one, behind its warning. */
function CooperBlock({ stats }: { stats: JournalStats }) {
  const { t } = useTranslation();
  const router = useRouter();
  const language = useSettingsStore((s) => s.language);
  const unit = useSettingsStore((s) => s.distanceUnit);
  // Closed until tapped; once open, what the GPS setting was, so the warning can say it.
  const [asking, setAsking] = useState<{ gpsOff: boolean } | null>(null);
  const tests = testsOf(stats);
  const [latest] = tests;

  const ask = () => {
    preferences
      .getOutingGps()
      .then((on) => setAsking({ gpsOff: !on }))
      .catch((e: unknown) => reportError("journal.cooper", e));
  };

  const start = () => {
    setAsking(null);
    prepareCooperRun()
      .then((id) => {
        if (id !== null) {
          router.push(`/quests/${id}?from=journal` as never, { withAnchor: true });
        }
      })
      .catch((e: unknown) => reportError("journal.cooper", e));
  };

  return (
    <YStack mt={11} gap={6}>
      {latest ? (
        <>
          <XStack testID="journal-vo2" items="baseline" flexWrap="wrap" columnGap={6} accessible>
            <NNum fontSize={32} lineHeight="38px" color="resourceGold">
              {vo2max(latest.metres)}
            </NNum>
            <NMuted>{t("journal.vo2")}</NMuted>
          </XStack>
          <NText fontSize={13} lineHeight="19px">
            {t("journal.vo2_what")}
          </NText>
          {tests.slice(0, TESTS_SHOWN).map((test) => (
            <XStack key={test.uuid} justify="space-between" flexWrap="wrap" columnGap={8}>
              <NMuted>{shortDate(language, test.at, stats.now)}</NMuted>
              <NMuted color="text">
                {`${formatDistance(test.metres, unit, language)} · ${vo2max(test.metres)}`}
              </NMuted>
            </XStack>
          ))}
        </>
      ) : null}
      {stats.canTest && !asking ? (
        <>
          <NMuted>{t("journal.cooper_why")}</NMuted>
          <NButton testID="journal-cooper-door" minH={44} onPress={ask}>
            {t("journal.cooper_door")}
          </NButton>
        </>
      ) : null}
      {stats.canTest && asking ? (
        <YStack testID="journal-cooper-warning" gap={8}>
          <NText fontSize={13} lineHeight="19px">
            {t("journal.cooper_warning")}
          </NText>
          <NText fontSize={13} lineHeight="19px">
            {t("journal.cooper_how")}
          </NText>
          <NMuted>{t("journal.cooper_goal_kept")}</NMuted>
          {asking.gpsOff ? <NMuted>{t("journal.cooper_gps")}</NMuted> : null}
          <NButton testID="journal-cooper-start" variant="primary" minH={44} onPress={start}>
            {t("journal.cooper_start")}
          </NButton>
        </YStack>
      ) : null}
    </YStack>
  );
}

/** One practice over a year, or since the start (`year` null): its figures and curves. Running adds its best times and its VO2max. */
export function PracticeCard({
  stats,
  kind,
  year,
  onSeeAll,
}: {
  stats: JournalStats;
  kind: Kind;
  year: number | null;
  onSeeAll: () => void;
}) {
  const { t } = useTranslation();
  const words = useWords(kind);
  const rows = stats.practice.filter((row) => kindOf(row.outing) === kind);
  const [newest] = rows;
  if (!newest) return null;
  const shown = year === null ? rows : rows.filter((r) => r.performedAt.getFullYear() === year);
  const total = totalOf(shown);
  const line = (parts: (string | null)[]) => parts.filter(Boolean).join(" · ");
  return (
    <NBlock testID="journal-practice" mx="5">
      <NTitle>{t(kind === "session" ? "home.sessions" : `home.kind_${kind}`)}</NTitle>
      <YStack testID="journal-practice-total" accessible>
        <NNum fontSize={32} lineHeight="38px">
          {total.metres > 0 ? words.ground(total.metres) : words.time(total.seconds)}
        </NNum>
        <NText>
          {line([
            words.count(total.count),
            total.metres > 0 ? words.time(total.seconds) : null,
            words.rate(total.moved.metres, total.moved.seconds),
          ])}
        </NText>
      </YStack>
      {kind === "session" ? null : <PaceCurve rows={shown} kind={kind} monthly={year === null} />}
      <Bars rows={shown} year={year} kind={kind} />
      {kind === "run" ? (
        <BestTimes
          runs={stats.runs}
          // Since the start, the floor is still the last year's: an old best says nothing of today.
          year={year ?? newest.performedAt.getFullYear()}
          tested={testsOf(stats).length > 0}
        />
      ) : null}
      {kind === "run" ? <CooperBlock stats={stats} /> : null}
      <YStack mt={11}>
        <NButton testID="journal-practice-all" minH={44} onPress={onSeeAll}>
          {t("journal.see_history")}
        </NButton>
      </YStack>
    </NBlock>
  );
}
