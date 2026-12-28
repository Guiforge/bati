import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { daysUntil } from "@/components/journal/journalFormat";
import { type AchievementProgress, getAllAchievementsWithProgress } from "@/db/achievements";
import { type ChronicleWindow, chronicleToOpen, monthToOpen } from "@/db/chronicle";
import { gainsSinceStart } from "@/db/chroniclePanels";
import type { HistoryKind } from "@/db/completed";
import { dayKey } from "@/db/dates";
import { countHandEntriesSince } from "@/db/handEntries";
import {
  getActivityDays,
  getBossKills,
  getJournalVersion,
  getOldestSessionAt,
  getPeriodFigures,
  getRecordWall,
  getSinceLast,
  getStarterWall,
  type JournalDay,
  monthWindows,
  nextOnShelf,
  type PeriodFigures,
  repsBySession,
  type SessionReps,
  type WallEntry,
} from "@/db/journal";
import { hardSetsByWeek, isLightWeekRunning } from "@/db/lightWeek";
import { getMuscleBalance } from "@/db/muscleBalance";
import { COMEBACK_GAP_DAYS } from "@/db/progress";
import {
  type CooperTest,
  canTakeCooperTest,
  getCooperTests,
  getPractice,
  type MeasuredRun,
  measuredOf,
  type Practice,
} from "@/db/runs";
import { type Locomotion, type MuscleCode, muscleCodes } from "@/db/schema";
import { type FlameDetail, type FlameSpan, getFlameWithSpan } from "@/db/streaks";
import { getUserLevelInfo, type UserLevelInfo } from "@/db/userLevel";
import { reportError } from "@/src/reportError";

/** Rows read for the wall, so three are left once the movements shown as gains are taken out. */
const WALL_READ = 6;
const WALL_SHOWN = 3;

/** A session, or one way of going out. */
export type Kind = Exclude<HistoryKind, "all">;
export const kindOf = (outing: Locomotion | null): Kind => outing ?? "session";

export type JournalStats = {
  now: Date;
  /** Nothing logged, ever: the first day's wall and sentence. */
  isFirstDay: boolean;
  /** `COMEBACK_GAP_DAYS` or more without a session or an outing: what has been done, ever. */
  comeback: { sessions: number; outings: number; imagePath: string | null } | null;
  progress: Awaited<ReturnType<typeof gainsSinceStart>>;
  /** A light week runs: the wall states what stands and sets no target (the set does the same). */
  lightWeek: boolean;
  wall: WallEntry[];
  flame: FlameDetail;
  /** The dates the flame's count can be checked against, null when nothing is lit or asleep. */
  flameSpan: FlameSpan | null;
  /** Of the flame's seven days, the sessions the hero wrote down (`0078`): said beside the count. */
  handInWindow: number;
  /** The last seven days, oldest first, today last: whether each held a session or an outing. */
  week: boolean[];
  /** The muscles the last seven days touched, in the armour's order: a runner's week has none. */
  armour: MuscleCode[];
  /** This month, and the last four weeks: what the calendar draws from. */
  calendar: Map<string, JournalDay>;
  month: {
    current: PeriodFigures;
    previous: PeriodFigures;
    previousFrom: Date;
    days: number;
  };
  /** Reps of every session, oldest first. */
  repsBySession: SessionReps[];
  firstSessionAt: Date | null;
  /** Hard sets per movement family over the last twelve weeks (D-30). */
  weeks: Awaited<ReturnType<typeof hardSetsByWeek>>;
  level: UserLevelInfo;
  shelf: { unlocked: number; total: number; next: AchievementProgress | null };
  bosses: number;
  /** Everything done, newest first: what the Stats tab is drawn from. */
  practice: Practice[];
  /** Measured runs, newest first: the best times and the 12 minute test read them. */
  runs: MeasuredRun[];
  cooperTests: CooperTest[];
  /** Whether the 12 minute test may be proposed. */
  canTest: boolean;
  /** The year the Journal's door offers, in December and January, when it holds a session. */
  chronicle: ChronicleWindow | null;
  /** The month just finished, for its first days after, when it holds enough to make a picture. */
  monthPicture: ChronicleWindow | null;
};

/** Whether a rep was ever logged: a walker's or a runner's history has none to chart. */
export const hasTrained = ({ repsBySession }: JournalStats) =>
  repsBySession.some((r) => r.reps > 0);

async function loadJournalStats(): Promise<JournalStats> {
  const now = new Date();
  const windows = monthWindows(now);
  const weekFrom = new Date(now);
  weekFrom.setHours(0, 0, 0, 0);
  weekFrom.setDate(weekFrom.getDate() - 6);
  // The calendar's widest view: the month, or four weeks ending with this one (a comeback).
  const fourWeeks = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 27);
  const calendarFrom = fourWeeks < windows.current.from ? fourWeeks : windows.current.from;

  const [
    wall,
    flameRead,
    current,
    previous,
    last,
    progress,
    firstSessionAt,
    calendar,
    reps,
    level,
    achievements,
    kills,
    chronicle,
    monthPicture,
    weeks,
    handInWindow,
    lightWeek,
    practice,
    cooperTests,
    canTest,
    sevenDays,
  ] = await Promise.all([
    getRecordWall(WALL_READ),
    getFlameWithSpan(now),
    getPeriodFigures(windows.current.from, now),
    getPeriodFigures(windows.previous.from, windows.previous.to),
    getSinceLast(now),
    gainsSinceStart(now),
    getOldestSessionAt(),
    getActivityDays(calendarFrom, now),
    repsBySession(null, now),
    getUserLevelInfo(),
    getAllAchievementsWithProgress(),
    getBossKills(),
    chronicleToOpen(now),
    monthToOpen(now),
    hardSetsByWeek(now),
    countHandEntriesSince(weekFrom),
    isLightWeekRunning(now),
    getPractice(),
    getCooperTests(),
    canTakeCooperTest(now),
    getMuscleBalance("7d"),
  ]);

  const isFirstDay = firstSessionAt == null;

  const comeback = last && -daysUntil(last.at, now) >= COMEBACK_GAP_DAYS ? last : null;
  // A movement shown as a gain is not asked for again on the wall.
  const gained = new Set(progress.gains.map((g) => `${g.exercise.id}:${g.unit}`));

  const week: boolean[] = [];
  for (let i = 6; i >= 0; i--) {
    const day = new Date(now);
    day.setDate(day.getDate() - i);
    week.push(calendar.has(dayKey(day)));
  }

  return {
    now,
    isFirstDay,
    comeback,
    progress,
    lightWeek,
    wall:
      wall.length > 0 || comeback
        ? wall.filter((e) => !gained.has(`${e.exerciseId}:${e.type}`)).slice(0, WALL_SHOWN)
        : // Never for a comeback: a walker would be handed movements "never done".
          await getStarterWall(),
    flame: flameRead.detail,
    flameSpan: flameRead.span,
    handInWindow,
    week,
    armour: muscleCodes.filter((code) =>
      sevenDays.muscles.some((m) => m.muscle === code && m.volume > 0),
    ),
    calendar,
    month: {
      current,
      previous,
      previousFrom: windows.previous.from,
      days: windows.days,
    },
    repsBySession: reps,
    firstSessionAt,
    weeks,
    level,
    shelf: {
      unlocked: achievements.filter((a) => a.isUnlocked).length,
      total: achievements.length,
      next: nextOnShelf(achievements),
    },
    bosses: kills.length,
    practice,
    runs: measuredOf(practice, "run"),
    cooperTests,
    canTest,
    chronicle,
    monthPicture,
  };
}

/**
 * Everything the stats page shows, read in one pass, and again only when something changed.
 *
 * One reader for the whole page rather than a fetch per card: the old tab mounted eight cards that
 * each fired their own query a frame apart, and a pull-to-refresh had to remount them all to be
 * sure. A focus reads `getJournalVersion` first and stops there when nothing moved since the last
 * read; `reload` (pull-to-refresh) always reads. Null until the first read lands; a failed read
 * keeps what was already on screen.
 */
export function useJournalStats(): { stats: JournalStats | null; reload: () => Promise<void> } {
  const [stats, setStats] = useState<JournalStats | null>(null);
  const shownVersion = useRef<string | null>(null);

  const load = useCallback(async (force: boolean) => {
    // The read and its error path apart: the React Compiler cannot lower the `&&` inside a `try`,
    // and skipped this hook over it.
    const read = async () => {
      const version = await getJournalVersion();
      if (!force && version === shownVersion.current) return;
      setStats(await loadJournalStats());
      shownVersion.current = version;
    };
    await read().catch((error: unknown) => reportError("journal.stats", error));
  }, []);

  const reload = useCallback(() => load(true), [load]);

  useFocusEffect(
    useCallback(() => {
      load(false).catch((error) => reportError("journal.stats", error));
    }, [load]),
  );

  return { stats, reload };
}
