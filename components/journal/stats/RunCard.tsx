import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import Svg, { Circle, Path } from "react-native-svg";
import { XStack, YStack } from "tamagui";
import { formatHoursMinutes, shortDate } from "@/components/journal/journalFormat";
import {
  NBlock,
  NButton,
  NHeaderRow,
  NMuted,
  NNum,
  NText,
  NTitle,
} from "@/components/journal/nocturne";
import { getDateTimeFormat } from "@/constants/dateFormatters";
import { formatClock, formatDistance, formatPace } from "@/constants/distanceFormat";
import { rawColors } from "@/constants/rawColors";
import { preferences } from "@/db/preferences";
import { bestOfAll, fillRunBests, paceByMonth, prepareCooperRun, type RunBests } from "@/db/runs";
import { BEST_METRES, vo2max } from "@/src/gps/trace";
import { reportError } from "@/src/reportError";
import { useSettingsStore } from "@/stores/settings";
import { YearStep } from "./Step";
import type { JournalStats } from "./useJournalStats";

/** How many past tests are listed under the latest. */
const TESTS_SHOWN = 5;
/** Two runs are a line between two points: no curve. */
const PACES_FROM = 3;

/** Each month of a year: the ground covered as a bar, and the pace it was run at. */
function RunMonths({ runs, year }: { runs: JournalStats["runs"]; year: number }) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const unit = useSettingsStore((s) => s.distanceUnit);
  const months = paceByMonth(runs, year);
  const top = Math.max(...months.map((m) => m.metres));
  const name = getDateTimeFormat(language, { month: "short" });
  return (
    <YStack mt={14} gap={6}>
      {months.map(({ month, metres, seconds }) => (
        <XStack key={month.getTime()} testID="journal-run-month" items="center" gap={8} accessible>
          <NMuted width={48} color="text">
            {name.format(month)}
          </NMuted>
          <YStack flex={1}>
            <YStack
              width={`${(metres / top) * 100}%`}
              height={10}
              rounded={3}
              style={{ backgroundColor: rawColors.chartDone }}
            />
          </YStack>
          <NText fontSize={12} style={{ textAlign: "right", minWidth: 52 }}>
            {formatDistance(metres, unit, language)}
          </NText>
          <NMuted fontSize={12} style={{ textAlign: "right", minWidth: 62 }}>
            {formatPace(metres, seconds * 1000, unit, language)}
          </NMuted>
        </XStack>
      ))}
      <NMuted>{t("journal.run_pace_note")}</NMuted>
    </YStack>
  );
}

const PACE_HEIGHT = 90;
const PAD = 6;

/** Every run of the year by its date, the quickest pace at the top. */
function PaceCurve({ runs }: { runs: JournalStats["runs"] }) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const unit = useSettingsStore((s) => s.distanceUnit);
  const [width, setWidth] = useState(0);
  // Oldest first, as a curve reads.
  const points = runs
    .map((run) => ({ at: run.performedAt.getTime(), pace: run.movingSeconds / run.metres }))
    .reverse();
  const [first] = points;
  const last = points.at(-1);
  if (!first || !last || points.length < PACES_FROM) return null;
  const paces = points.map((p) => p.pace);
  const quick = Math.min(...paces);
  const slow = Math.max(...paces);
  const say = (pace: number) => formatPace(1000, pace * 1_000_000, unit, language);
  const x = (at: number) =>
    PAD + ((at - first.at) / Math.max(1, last.at - first.at)) * (width - 2 * PAD);
  const y = (pace: number) =>
    PAD + ((pace - quick) / Math.max(0.001, slow - quick)) * (PACE_HEIGHT - 2 * PAD);
  const month = getDateTimeFormat(language, { month: "short" });
  return (
    <YStack
      testID="journal-run-paces"
      mt={14}
      gap={4}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${t("journal.run_paces")}. ${say(first.pace)} → ${say(last.pace)}`}
    >
      <NText fontWeight="500">{t("journal.run_paces")}</NText>
      <NMuted>{t("journal.run_quickest", { pace: say(quick) })}</NMuted>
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
              {`≥ ${vo2max(twelve)}`}
            </NNum>
            <NMuted>{t("journal.vo2")}</NMuted>
          </XStack>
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
        if (id !== null) router.push(`/quests/${id}` as never);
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
        <NButton testID="journal-cooper-door" minH={44} onPress={ask}>
          {t("journal.cooper_door")}
        </NButton>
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

/** Running: the year's figures and curves, the best times, the VO2max, the 12 minute test. */
export function RunCard({ stats, onSeeRuns }: { stats: JournalStats; onSeeRuns: () => void }) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const unit = useSettingsStore((s) => s.distanceUnit);
  const { runs } = stats;
  const [picked, setPicked] = useState<number | null>(null);
  const [newest] = runs;
  if (!newest) return null;
  // The last year with a run, which may not be this one.
  const year = picked ?? newest.performedAt.getFullYear();
  const ofYear = runs.filter((run) => run.performedAt.getFullYear() === year);
  const total = (of: JournalStats["runs"]) => {
    const metres = of.reduce((sum, run) => sum + run.metres, 0);
    const seconds = of.reduce((sum, run) => sum + run.movingSeconds, 0);
    return {
      count: t("journal.run_count", { count: of.length }),
      ground: formatDistance(metres, unit, language),
      time: formatHoursMinutes(t, seconds),
      pace: formatPace(metres, seconds * 1000, unit, language),
    };
  };
  const now = total(ofYear);
  const ever = total(runs);
  return (
    <NBlock testID="journal-runs" mx="5">
      <NHeaderRow center>
        <NTitle>{t("journal.run_title")}</NTitle>
        <YearStep
          testID="journal-runs"
          dates={runs.map((run) => run.performedAt)}
          year={year}
          onPick={setPicked}
        />
      </NHeaderRow>
      <YStack testID="journal-run-year" accessible>
        <NNum fontSize={32} lineHeight="38px">
          {now.ground}
        </NNum>
        <NText>{[now.count, now.time, now.pace].join(" · ")}</NText>
      </YStack>
      {ofYear.length < runs.length ? (
        <NMuted testID="journal-run-total">
          {t("journal.run_ever", { value: [ever.count, ever.ground, ever.time].join(" · ") })}
        </NMuted>
      ) : null}
      <PaceCurve runs={ofYear} />
      <RunMonths runs={runs} year={year} />
      <BestTimes runs={runs} year={year} tested={testsOf(stats).length > 0} />
      <YStack mt={11}>
        <NButton testID="journal-runs-all" minH={44} onPress={onSeeRuns}>
          {t("journal.run_see_all")}
        </NButton>
      </YStack>
      <CooperBlock stats={stats} />
    </NBlock>
  );
}
