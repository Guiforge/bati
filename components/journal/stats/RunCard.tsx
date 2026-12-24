import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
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
import { bestOfAll, fillRunBests, paceByMonth, prepareCooperRun } from "@/db/runs";
import { BEST_METRES, type Bests, vo2max } from "@/src/gps/trace";
import { reportError } from "@/src/reportError";
import { useSettingsStore } from "@/stores/settings";
import { YearStep } from "./Step";
import type { JournalStats } from "./useJournalStats";

/** How many past tests are listed under the latest. */
const TESTS_SHOWN = 5;

/** Each month of a year: the ground covered as a bar, and the pace it was run at. */
function RunMonths({ runs, year }: { runs: JournalStats["runs"]; year: number }) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const unit = useSettingsStore((s) => s.distanceUnit);
  const months = paceByMonth(runs, year);
  const top = Math.max(...months.map((m) => m.metres));
  const name = getDateTimeFormat(language, { month: "short" });
  return (
    <YStack mt={8} gap={6}>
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

/**
 * The best times, read from the traces after the block is on screen, one run at a time, and only
 * while the page has the focus. Until they are all read, nothing is said.
 */
function BestTimes({ runs }: { runs: JournalStats["runs"] }) {
  const { t } = useTranslation();
  const [bests, setBests] = useState<Bests | null>(null);

  useFocusEffect(
    useCallback(() => {
      let left = false;
      fillRunBests(runs, () => left)
        .then((all) => {
          if (all) setBests(bestOfAll(all));
        })
        .catch((e: unknown) => reportError("journal.runBests", e));
      return () => {
        left = true;
      };
    }, [runs]),
  );

  const shown = BEST_METRES.flatMap((metres, i) => {
    const seconds = bests?.[i];
    return seconds == null ? [] : [{ km: metres / 1000, seconds }];
  });
  if (bests && shown.length === 0) return null;

  return (
    // The height is held while the traces are read, so nothing below jumps.
    <YStack mt={11} minH={66}>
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
  );
}

/** The confirmed tests, then the door to the next one, behind its warning. */
function CooperBlock({ stats }: { stats: JournalStats }) {
  const { t } = useTranslation();
  const router = useRouter();
  const language = useSettingsStore((s) => s.language);
  const unit = useSettingsStore((s) => s.distanceUnit);
  // Closed until tapped; once open, what the GPS setting was, so the warning can say it.
  const [asking, setAsking] = useState<{ gpsOff: boolean } | null>(null);
  // Runs are newest first, so the tests read newest first; a deleted session takes its test along.
  const tests = stats.runs.flatMap((run) => {
    const test = stats.cooperTests.find((c) => c.uuid === run.uuid);
    return test ? [{ ...test, at: run.performedAt }] : [];
  });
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

/** Running, for a hero who runs: all of it, then month by month, best times, the 12 minute test. */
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
  const sum = (of: (run: (typeof runs)[number]) => number) =>
    runs.reduce((total, run) => total + of(run), 0);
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
      <NText testID="journal-run-total">
        {[
          t("journal.run_count", { count: runs.length }),
          formatDistance(
            sum((run) => run.metres),
            unit,
            language,
          ),
          formatHoursMinutes(
            t,
            sum((run) => run.movingSeconds),
          ),
        ].join(" · ")}
      </NText>
      <RunMonths runs={runs} year={year} />
      <BestTimes runs={runs} />
      <YStack mt={11}>
        <NButton testID="journal-runs-all" minH={44} onPress={onSeeRuns}>
          {t("journal.run_see_all")}
        </NButton>
      </YStack>
      <CooperBlock stats={stats} />
    </NBlock>
  );
}
