import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { daysUntil } from "@/components/journal/journalFormat";
import { type AchievementProgress, getAllAchievementsWithProgress } from "@/db/achievements";
import { type ChronicleWindow, chronicleToOpen, monthToOpen } from "@/db/chronicle";
import { gainsSinceStart } from "@/db/chroniclePanels";
import { dayKey } from "@/db/dates";
import { countHandEntriesSince } from "@/db/handEntries";
import {
  type DayActivity,
  getActivityDays,
  getBossKills,
  getJournalVersion,
  getLastSession,
  getOldestSessionAt,
  getPeriodFigures,
  getRecordWall,
  getStarterWall,
  monthWindows,
  nextOnShelf,
  type PeriodFigures,
  periodReps,
  type WallEntry,
} from "@/db/journal";
import { hardSetsByPattern, isLightWeekRunning } from "@/db/lightWeek";
import { getMuscleBalance, type MuscleBalance } from "@/db/muscleBalance";
import { COMEBACK_GAP_DAYS } from "@/db/progress";
import { type FlameDetail, type FlameSpan, getFlameWithSpan } from "@/db/streaks";
import { getUserLevelInfo, type UserLevelInfo } from "@/db/userLevel";
import { reportError } from "@/src/reportError";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Rows read for the wall, so three are left once the movements shown as gains are taken out. */
const WALL_READ = 6;
const WALL_SHOWN = 3;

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
  /** The last seven days, oldest first, today last. */
  week: (DayActivity | null)[];
  month: {
    current: PeriodFigures;
    previous: PeriodFigures;
    previousFrom: Date;
    previousTo: Date;
    days: number;
    activity: Map<string, DayActivity>;
    /** Days with a quest this month. */
    questDays: number;
  };
  firstSessionAt: Date | null;
  balance: MuscleBalance;
  /** Hard sets per movement pattern over the last seven days (D-30), most first. */
  hardSets: Awaited<ReturnType<typeof hardSetsByPattern>>;
  reps30: number;
  level: UserLevelInfo;
  shelf: { unlocked: number; total: number; next: AchievementProgress | null };
  bosses: number;
  /** The year the Journal's door offers, in December and January, when it holds a session. */
  chronicle: ChronicleWindow | null;
  /** The month just finished, for its first days after, when it holds enough to make a picture. */
  monthPicture: ChronicleWindow | null;
};

async function loadJournalStats(): Promise<JournalStats> {
  const now = new Date();
  const windows = monthWindows(now);
  const weekFrom = new Date(now);
  weekFrom.setHours(0, 0, 0, 0);
  weekFrom.setDate(weekFrom.getDate() - 6);
  const from = weekFrom < windows.current.from ? weekFrom : windows.current.from;

  const [
    wall,
    flameRead,
    current,
    previous,
    lastSession,
    progress,
    firstSessionAt,
    activity,
    balance,
    reps30,
    level,
    achievements,
    kills,
    chronicle,
    monthPicture,
    hardSets,
    handInWindow,
    lightWeek,
  ] = await Promise.all([
    getRecordWall(WALL_READ),
    getFlameWithSpan(now),
    getPeriodFigures(windows.current.from, now),
    getPeriodFigures(windows.previous.from, windows.previous.to),
    getLastSession(now),
    gainsSinceStart(now),
    getOldestSessionAt(),
    getActivityDays(from, now),
    getMuscleBalance("30d"),
    // The thirty days' reps alone: a whole `getPeriodFigures` here read five figures to show one.
    periodReps(new Date(now.getTime() - 30 * DAY_MS), now),
    getUserLevelInfo(),
    getAllAchievementsWithProgress(),
    getBossKills(),
    chronicleToOpen(now),
    monthToOpen(now),
    hardSetsByPattern(weekFrom),
    countHandEntriesSince(weekFrom),
    isLightWeekRunning(now),
  ]);

  const isFirstDay = firstSessionAt == null;

  let comeback: JournalStats["comeback"] = null;
  if (lastSession && -daysUntil(lastSession.at, now) >= COMEBACK_GAP_DAYS) {
    const all = await getPeriodFigures(null, now);
    comeback = { sessions: all.quests, outings: all.outings, imagePath: lastSession.imagePath };
  }
  // A movement shown as a gain is not asked for again on the wall.
  const gained = new Set(progress.gains.map((g) => `${g.exercise.id}:${g.unit}`));

  const week: (DayActivity | null)[] = [];
  for (let i = 6; i >= 0; i--) {
    const day = new Date(now);
    day.setDate(day.getDate() - i);
    week.push(activity.get(dayKey(day)) ?? null);
  }

  const monthPrefix = dayKey(windows.current.from).slice(0, 8);
  let questDays = 0;
  for (const [key, kind] of activity) {
    // A day with a quest and an outing is still a day trained: `"both"` counts, only a walk alone
    // does not.
    if (key.startsWith(monthPrefix) && kind !== "outing") questDays++;
  }

  return {
    now,
    isFirstDay,
    comeback,
    progress,
    lightWeek,
    wall:
      wall.length > 0
        ? wall.filter((e) => !gained.has(`${e.exerciseId}:${e.type}`)).slice(0, WALL_SHOWN)
        : await getStarterWall(),
    flame: flameRead.detail,
    flameSpan: flameRead.span,
    handInWindow,
    week,
    month: {
      current,
      previous,
      previousFrom: windows.previous.from,
      previousTo: windows.previous.to,
      days: windows.days,
      activity,
      questDays,
    },
    firstSessionAt,
    balance,
    hardSets,
    reps30,
    level,
    shelf: {
      unlocked: achievements.filter((a) => a.isUnlocked).length,
      total: achievements.length,
      next: nextOnShelf(achievements),
    },
    bosses: kills.length,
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
