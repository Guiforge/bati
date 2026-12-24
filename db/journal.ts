import {
  and,
  count,
  desc,
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  lt,
  lte,
  ne,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { bossLocalizedName } from "@/constants/bosses";
import { FIRST_QUEST_TITLE } from "@/constants/onboarding";
import { PAUSE_KEY } from "@/constants/pause";
import type { Localized } from "@/src/i18n/deviceLanguage";
import type { AchievementProgress } from "./achievements";
import { type BossArt, parseBossArt } from "./bossVoice";
import { db, schema } from "./client";
import {
  type CompletedSession,
  isMeasured,
  isWorkout,
  parseRecords,
  type StoredRecord,
} from "./completed";
import { dayKey } from "./dates";
import { DEED_ADVENTURE } from "./deed";
import {
  fetchLadderRows,
  frozenBefore,
  recentMetFlagsBatch,
  successorsOf,
  type VariationStep,
} from "./exercises";
import { LIGHT_WEEK_RUNNING_KEYS } from "./lightWeek";
import { getMovementRecords, previousBest } from "./personalRecords";
import { PROGRESSION_SESSIONS_REQUIRED, rungProgress } from "./progress";
import { ADMIN_CREATOR, type Locomotion, type MuscleCode, type QuestTargetType } from "./schema";
import { NON_REP_STYLE, repEquivalentSql, toRepEquivalent } from "./workUnits";

/**
 * Everything the Journal reads that no other screen does.
 *
 * The Journal was redrawn on 2026-09-15 around one question per block: what to beat tonight,
 * whether the flame holds, what this month did against the last, where the work went. Most of the
 * numbers existed; what did not was their *date* and their *period*, which is what this file adds.
 * Nothing here writes.
 */

const {
  completedQuest,
  completedExercises,
  exercises,
  exerciseMuscles,
  quests,
  questExercises,
  adventures,
  adventureRuns,
  adventureRunSteps,
  bossFights,
  bossDamageLog,
} = schema;

const DAY_MS = 24 * 60 * 60 * 1000;

const nameOf = (r: {
  enName: string;
  frName: string;
  deName: string;
  esName: string;
  ruName: string;
  zhName: string;
}) => ({
  en: r.enName,
  fr: r.frName,
  de: r.deName,
  es: r.esName,
  ru: r.ruName,
  zh: r.zhName,
});

/** A left-joined exercise: all four names, or none. */
const joinedName = (r: {
  enName: string | null;
  frName: string | null;
  deName: string | null;
  esName: string | null;
  ruName: string | null;
  zhName: string | null;
}): Localized | null =>
  r.enName == null
    ? null
    : {
        en: r.enName,
        fr: r.frName ?? "",
        de: r.deName ?? "",
        es: r.esName ?? "",
        ru: r.ruName ?? "",
        zh: r.zhName ?? "",
      };

const titleOf = (r: {
  enTitle: string | null;
  frTitle: string | null;
  deTitle: string | null;
  esTitle: string | null;
  ruTitle: string | null;
  zhTitle: string | null;
}): Localized | null =>
  r.enTitle == null
    ? null
    : {
        en: r.enTitle,
        fr: r.frTitle ?? "",
        de: r.deTitle ?? "",
        es: r.esTitle ?? "",
        ru: r.ruTitle ?? "",
        zh: r.zhTitle ?? "",
      };

// ------------------------------------------------------------
// The wall: what to beat tonight
// ------------------------------------------------------------

export type WallEntry = {
  exerciseId: number;
  name: Localized;
  imagePath: string;
  type: QuestTargetType;
  /** Its figures are one side's, and say so. */
  perSide: boolean;
  /** Null on a movement never logged, which is what a first day's wall is made of. */
  best: number | null;
  last: number | null;
  /** When the standing best was first reached, which is what ages it. Null when never logged. */
  recordAt: Date | null;
  /** The last time it was reached, and that session: the date the wall writes and opens. */
  lastHitAt: Date | null;
  lastHitSessionId: number | null;
  /** The last session that trained the movement. */
  lastAt: Date | null;
  /**
   * The best of the last `SEASON_DAYS` (`db/progress.ts`), null when the movement was not trained in them. An old
   * record is beaten from here: a peak from two years ago is not a target for tonight.
   */
  seasonBest: number | null;
};

/**
 * The movements trained most recently, each with its record, the day it was set, and what the hero
 * did on it last time.
 *
 * The record's last date is not stored anywhere, and it does not need to be: it is the latest row
 * that reached the standing best. Its age is another question (`bestAt`, the first such row):
 * `checkForNewRecords` decides a record with a strict `>`, so a later equal value never took it.
 *
 * `seasonBest` is there for the hero whose records have aged: a veteran audit (2026-09-15) found a
 * wall of peaks from two years ago, none of them reachable tonight, and a hero who closed the tab.
 */
export async function getRecordWall(limit = 4): Promise<WallEntry[]> {
  const records = await getMovementRecords(limit);
  if (records.length === 0) return [];
  const key = (exerciseId: number, type: string) => `${exerciseId}:${type}`;

  // The last hit and its session come from one grouped read. The age and the season's best come
  // from the ghost (`getMovementRecords`), so the wall, the set and Home cut the season in one place.
  const hits = await db
    .select({
      exerciseId: completedExercises.exerciseId,
      type: completedExercises.resultType,
      // A bare column beside a lone MAX() is read from the row that holds the maximum: SQLite
      // documents this, and it is what names the session without a second, per-movement read.
      sessionId: completedExercises.sessionId,
      at: sql`MAX(${completedExercises.performedAt})`.mapWith(completedExercises.performedAt),
    })
    .from(completedExercises)
    .where(
      or(
        ...records.map((record) =>
          and(
            eq(completedExercises.exerciseId, record.exerciseId),
            eq(completedExercises.resultType, record.type),
            gte(completedExercises.resultValue, record.best),
          ),
        ),
      ),
    )
    .groupBy(completedExercises.exerciseId, completedExercises.resultType);
  const latest = new Map(hits.map((hit) => [key(hit.exerciseId, hit.type ?? "reps"), hit]));

  return records.map((record) => ({
    exerciseId: record.exerciseId,
    name: nameOf(record),
    imagePath: record.imagePath,
    type: record.type,
    perSide: record.perSide,
    best: record.best,
    last: record.last,
    recordAt: record.bestAt,
    lastHitAt: latest.get(key(record.exerciseId, record.type))?.at ?? null,
    lastHitSessionId: latest.get(key(record.exerciseId, record.type))?.sessionId ?? null,
    lastAt: record.at,
    seasonBest: record.seasonBest,
  }));
}

/**
 * What a first day's wall shows: the movements of the on-ramp quest, the one onboarding and Home
 * both offer, each with a target of one. The first rep of a movement is always a record, so an
 * empty wall is a promise rather than a blank. It used to be a fixed four (push-ups, squat, plank,
 * wall sit) that the first quest does not contain, and a new hero finished her first session
 * without beating a single thing on it. Seed rows only: a hero's own quest can share the title.
 */
export async function getStarterWall(limit = 4): Promise<WallEntry[]> {
  const rows = await db
    .select({
      id: exercises.id,
      enName: exercises.enName,
      frName: exercises.frName,
      deName: exercises.deName,
      esName: exercises.esName,
      ruName: exercises.ruName,
      zhName: exercises.zhName,
      imagePath: exercises.imagePath,
      perSide: exercises.perSide,
      type: questExercises.targetType,
    })
    .from(questExercises)
    .innerJoin(quests, eq(quests.id, questExercises.questId))
    .innerJoin(exercises, eq(exercises.id, questExercises.exerciseId))
    .where(and(eq(quests.enTitle, FIRST_QUEST_TITLE), eq(quests.author, ADMIN_CREATOR)))
    .orderBy(questExercises.sortOrder);

  const seen = new Set<number>();
  return rows
    .filter((row) => !seen.has(row.id) && seen.add(row.id))
    .slice(0, limit)
    .map((row) => ({
      exerciseId: row.id,
      name: nameOf(row),
      imagePath: row.imagePath,
      type: row.type,
      perSide: row.perSide,
      best: null,
      last: null,
      recordAt: null,
      lastHitAt: null,
      lastHitSessionId: null,
      lastAt: null,
      seasonBest: null,
    }));
}

// ------------------------------------------------------------
// A period's figures
// ------------------------------------------------------------

export type PeriodFigures = {
  quests: number;
  /** Outings, the ones written down included (`handOutings` of them). */
  outings: number;
  /** Of those, the outings the hero wrote down (`0078`): the Stats say so beside the count. */
  handOutings: number;
  /** Every result as reps, a held second at a third of one: the conversion the village uses. */
  reps: number;
  /** Seconds in quests. An outing's time is its own figure and not counted here. */
  questSeconds: number;
  /** Moving time on outings, or the clock where no fix gave a moving time. */
  outingSeconds: number;
  /** Ground from any session: a mixed quest that walked a stretch counts it too. */
  leaguesM: number;
  xp: number;
  records: number;
};

/** How many records a period's sessions set. */
function countRecords(rows: readonly { recordsJson: string | null }[]): number {
  let records = 0;
  for (const row of rows) {
    const parsed = parseRecords(row.recordsJson);
    // Movement records only, the ones the wall and Lifetime's "records standing" count. A first
    // session also sets "longest" and "most XP", and counting those put "6 records" beside a
    // wall showing four. A row from before `0051` has its flag and no detail: one record.
    records += parsed.length === 0 ? 1 : parsed.filter((record) => record.e != null).length;
  }
  return records;
}

/**
 * One period's figures, every one of them over the same `[from, to]`. `from` null is all time.
 *
 * One call per period rather than one screen's worth of scattered totals, so "September so far"
 * and "vs. August, same 15 days" are the same function over two windows and cannot count
 * differently. Two tiles on the old stats tab were both called "Ground covered" and summed
 * different rows, which is the thing this shape exists to make impossible.
 */
export async function getPeriodFigures(from: Date | null, to: Date): Promise<PeriodFigures> {
  const window = periodWindow(from, to);

  const [head] = await db
    .select({
      // A session written down is neither a quest nor, when it is not an outing, anything else
      // here: it is in the XP and nowhere in what was played (`0078`).
      quests: sql<number>`COALESCE(SUM(CASE WHEN ${completedQuest.outing} IS NULL AND ${completedQuest.byHand} IS NULL THEN 1 ELSE 0 END), 0)`,
      outings: sql<number>`COALESCE(SUM(CASE WHEN ${completedQuest.outing} IS NOT NULL THEN 1 ELSE 0 END), 0)`,
      handOutings: sql<number>`COALESCE(SUM(CASE WHEN ${completedQuest.outing} IS NOT NULL AND ${completedQuest.byHand} = 'session' THEN 1 ELSE 0 END), 0)`,
      questSeconds: sql<number>`COALESCE(SUM(CASE WHEN ${completedQuest.outing} IS NULL AND ${completedQuest.byHand} IS NULL THEN COALESCE(${completedQuest.durationSeconds}, 0) ELSE 0 END), 0)`,
      outingSeconds: sql<number>`COALESCE(SUM(CASE WHEN ${completedQuest.outing} IS NOT NULL THEN COALESCE(${completedQuest.movingSeconds}, ${completedQuest.durationSeconds}, 0) ELSE 0 END), 0)`,
      leaguesM: sql<number>`COALESCE(SUM(${completedQuest.leaguesM}), 0)`,
      xp: sql<number>`COALESCE(SUM(${completedQuest.xpEarned}), 0)`,
    })
    .from(completedQuest)
    .where(window);

  const reps = await periodReps(from, to);
  const records = countRecords(await recordRowsIn(from, to));

  return {
    quests: Number(head?.quests ?? 0),
    outings: Number(head?.outings ?? 0),
    handOutings: Number(head?.handOutings ?? 0),
    reps,
    questSeconds: Number(head?.questSeconds ?? 0),
    outingSeconds: Number(head?.outingSeconds ?? 0),
    leaguesM: Number(head?.leaguesM ?? 0),
    xp: Number(head?.xp ?? 0),
    records,
  };
}

/** `[from, to]`, both ends in: the one window every period figure, and the chronicle, reads. */
export const periodWindow = (from: Date | null, to: Date) =>
  and(
    from ? gte(completedQuest.performedAt, from) : undefined,
    lte(completedQuest.performedAt, to),
  );

/**
 * Reps over `[from, to]`, a held second at a third of one. `getPeriodFigures` reads its own through
 * here, so the stats page's thirty days can ask for this one number without the other five reads.
 */
export async function periodReps(from: Date | null, to: Date): Promise<number> {
  const [work] = await db
    .select({
      reps: sql<number>`COALESCE(SUM(${repEquivalentSql(completedExercises.resultValue, completedExercises.resultType, exercises.style, completedExercises.sides)}), 0)`,
    })
    .from(completedExercises)
    .innerJoin(completedQuest, eq(completedQuest.id, completedExercises.sessionId))
    .innerJoin(exercises, eq(exercises.id, completedExercises.exerciseId))
    .where(periodWindow(from, to));
  return Number(work?.reps ?? 0);
}

const recordRowsIn = (from: Date | null, to: Date) =>
  db
    .select({ recordsJson: completedQuest.recordsJson })
    .from(completedQuest)
    .where(and(periodWindow(from, to), eq(completedQuest.hasNewRecords, 1)));

/**
 * The latest session or outing up to `to`: its date, its quest's painting, and how many of each
 * there have been. What a comeback opens on.
 */
export async function getSinceLast(to: Date) {
  const [[last], [counts]] = await Promise.all([
    db
      .select({ at: completedQuest.performedAt, imagePath: quests.imagePath })
      .from(completedQuest)
      .leftJoin(quests, eq(quests.id, completedQuest.questId))
      .where(periodWindow(null, to))
      .orderBy(desc(completedQuest.performedAt))
      .limit(1),
    db
      .select({
        // The same two counts as `getPeriodFigures`: a session written down is no quest.
        sessions: sql<number>`COALESCE(SUM(${completedQuest.outing} IS NULL AND ${completedQuest.byHand} IS NULL), 0)`,
        outings: sql<number>`COALESCE(SUM(${completedQuest.outing} IS NOT NULL), 0)`,
      })
      .from(completedQuest)
      .where(periodWindow(null, to)),
  ]);
  if (!last) return null;
  return { ...last, sessions: Number(counts?.sessions), outings: Number(counts?.outings) };
}

/**
 * This month from its first day to now, and the previous month over the same number of days.
 *
 * "Same 15 days" rather than the whole previous month, because the whole month always wins on
 * the fifteenth. Whole days, to the end of the same date, because that is what the label says: a
 * window cut at the current hour dropped an evening session a hero could count. The previous
 * window stops at that month's last day when it is shorter: the thirty-first of March compares
 * against all of February, not against the third of March.
 */
export function monthWindows(now: Date): {
  current: { from: Date; to: Date };
  previous: { from: Date; to: Date };
  days: number;
} {
  const from = new Date(now.getFullYear(), now.getMonth(), 1);
  const previousFrom = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const previousEnd = new Date(from.getTime() - 1);
  const sameDayEnd =
    new Date(now.getFullYear(), now.getMonth() - 1, now.getDate() + 1).getTime() - 1;
  const previousTo = new Date(Math.min(sameDayEnd, previousEnd.getTime()));
  return {
    current: { from, to: now },
    previous: { from: previousFrom, to: previousTo },
    days: now.getDate(),
  };
}

/** What one day of the calendar held. */
export type JournalDay = {
  /** What a tap opens: the day's last quest, else its last session. */
  sessionId: number;
  /** The last quest played in Bati that day, whose cover the calendar shows. */
  quest: { imagePath: string | null; title: Localized | null } | null;
  /** Sessions, counted as `getPeriodFigures` counts them. */
  quests: number;
  outings: number;
  handOutings: number;
  /** A session written down. A distance typed on a timed outing is not one. */
  byHand: boolean;
};

/** What each day held, keyed by the local day. */
export async function getActivityDays(from: Date, to: Date): Promise<Map<string, JournalDay>> {
  const rows = await db
    .select({
      sessionId: completedQuest.id,
      performedAt: completedQuest.performedAt,
      outing: completedQuest.outing,
      byHand: completedQuest.byHand,
      questId: completedQuest.questId,
    })
    .from(completedQuest)
    .where(and(gte(completedQuest.performedAt, from), lte(completedQuest.performedAt, to)))
    .orderBy(completedQuest.performedAt, completedQuest.id);
  const covers = await questCovers(rows.flatMap((r) => (r.questId ? [r.questId] : [])));

  const days = new Map<string, JournalDay>();
  for (const row of rows) {
    const key = dayKey(row.performedAt);
    days.set(key, addToDay(days.get(key), row, covers.get(row.questId ?? 0)));
  }
  return days;
}

/** A day with one more of its sessions, in the order they were done. */
function addToDay(
  had: JournalDay | undefined,
  row: { sessionId: number; outing: string | null; byHand: string | null },
  cover: JournalDay["quest"] | undefined,
): JournalDay {
  const played = row.outing == null && row.byHand == null;
  const outing = row.outing != null;
  const written = row.byHand === "session";
  return {
    sessionId: played || !had?.quest ? row.sessionId : had.sessionId,
    quest: played ? (cover ?? NO_COVER) : (had?.quest ?? null),
    quests: (had?.quests ?? 0) + Number(played),
    outings: (had?.outings ?? 0) + Number(outing),
    handOutings: (had?.handOutings ?? 0) + Number(outing && written),
    byHand: written || (had?.byHand ?? false),
  };
}

/** A session whose quest is gone, or that had none. */
const NO_COVER = { imagePath: null, title: null };

/** Read once per quest, not once per session: a hero's cover is a photo carried in its row. */
async function questCovers(ids: readonly number[]) {
  if (ids.length === 0) return new Map<number, NonNullable<JournalDay["quest"]>>();
  const rows = await db
    .select({
      id: quests.id,
      imagePath: quests.imagePath,
      enTitle: quests.enTitle,
      frTitle: quests.frTitle,
      deTitle: quests.deTitle,
      esTitle: quests.esTitle,
      ruTitle: quests.ruTitle,
      zhTitle: quests.zhTitle,
    })
    .from(quests)
    .where(inArray(quests.id, [...new Set(ids)]));
  return new Map(rows.map((r) => [r.id, { imagePath: r.imagePath, title: titleOf(r) }]));
}

export type SessionReps = { at: Date; reps: number };

/** `periodReps`, one row per session: what the curve, the month bars and their mark add up. */
export async function repsBySession(from: Date, to: Date): Promise<SessionReps[]> {
  const rows = await db
    .select({
      at: completedQuest.performedAt,
      reps: sql<number>`COALESCE(SUM(${repEquivalentSql(completedExercises.resultValue, completedExercises.resultType, exercises.style, completedExercises.sides)}), 0)`,
    })
    .from(completedExercises)
    .innerJoin(completedQuest, eq(completedQuest.id, completedExercises.sessionId))
    .innerJoin(exercises, eq(exercises.id, completedExercises.exerciseId))
    .where(periodWindow(from, to))
    .groupBy(completedQuest.id)
    .orderBy(completedQuest.performedAt);
  return rows.map((r) => ({ at: r.at, reps: Number(r.reps) }));
}

/** Reps added up day after day, for the `days` days from the first of `month`. */
export function cumulativeByDay(rows: readonly SessionReps[], month: Date, days: number): number[] {
  const perDay: number[] = Array(days).fill(0);
  for (const { at, reps } of rows) {
    const day = at.getDate() - 1;
    const sameMonth =
      at.getFullYear() === month.getFullYear() && at.getMonth() === month.getMonth();
    if (sameMonth && day < days) perDay[day] = (perDay[day] ?? 0) + reps;
  }
  let total = 0;
  return perDay.map((reps) => (total += reps));
}

/** The twelve months of `year`, in reps. */
export function repsByMonth(rows: readonly SessionReps[], year: number): number[] {
  const months: number[] = Array(12).fill(0);
  for (const { at, reps } of rows) {
    if (at.getFullYear() === year) months[at.getMonth()] = (months[at.getMonth()] ?? 0) + reps;
  }
  return months;
}

// ------------------------------------------------------------
// Lifetime
// ------------------------------------------------------------

/** When the hero's history starts, for "three years" in the veteran's sentence. */
export async function getOldestSessionAt(): Promise<Date | null> {
  const [row] = await db
    .select({ at: completedQuest.performedAt })
    .from(completedQuest)
    .orderBy(completedQuest.performedAt)
    .limit(1);
  return row?.at ?? null;
}

/** Movement records standing: one per movement and unit with something logged. */
export async function getRecordsStanding(): Promise<number> {
  const rows = await db
    .select({ exerciseId: completedExercises.exerciseId })
    .from(completedExercises)
    .innerJoin(exercises, eq(exercises.id, completedExercises.exerciseId))
    .where(and(ne(exercises.style, NON_REP_STYLE), gt(completedExercises.resultValue, 0)))
    .groupBy(completedExercises.exerciseId, completedExercises.resultType);
  return rows.length;
}

export type SessionBest = {
  sessionId: number;
  value: number;
  at: Date;
  questTitle: Localized | null;
  /** How the ground was crossed, on the longest outing. */
  outing?: Locomotion | null;
};

async function bestSessionBy(
  metric: "duration" | "xp" | "ground",
  window?: SQL,
): Promise<SessionBest | null> {
  const column =
    metric === "duration"
      ? completedQuest.durationSeconds
      : metric === "xp"
        ? completedQuest.xpEarned
        : completedQuest.leaguesM;
  const [row] = await db
    .select({
      sessionId: completedQuest.id,
      value: column,
      at: completedQuest.performedAt,
      outing: completedQuest.outing,
      enTitle: quests.enTitle,
      frTitle: quests.frTitle,
      deTitle: quests.deTitle,
      esTitle: quests.esTitle,
      ruTitle: quests.ruTitle,
      zhTitle: quests.zhTitle,
    })
    .from(completedQuest)
    .leftJoin(quests, eq(quests.id, completedQuest.questId))
    // A quest's records are about quests; the longest outing is the one record about outings.
    .where(
      and(
        metric === "ground" ? and(isNotNull(completedQuest.outing), isMeasured()) : isWorkout(),
        gt(column, 0),
        window,
      ),
    )
    .orderBy(desc(column), desc(completedQuest.performedAt))
    .limit(1);
  if (!row || row.value == null) return null;
  return {
    sessionId: row.sessionId,
    value: row.value,
    at: row.at,
    questTitle: titleOf(row),
    outing: row.outing,
  };
}

async function mostRepsSession(): Promise<SessionBest | null> {
  const reps = sql<number>`SUM(${repEquivalentSql(completedExercises.resultValue, completedExercises.resultType, exercises.style, completedExercises.sides)})`;
  const [row] = await db
    .select({
      sessionId: completedQuest.id,
      value: reps,
      at: completedQuest.performedAt,
      enTitle: quests.enTitle,
      frTitle: quests.frTitle,
      deTitle: quests.deTitle,
      esTitle: quests.esTitle,
      ruTitle: quests.ruTitle,
      zhTitle: quests.zhTitle,
    })
    .from(completedQuest)
    .innerJoin(completedExercises, eq(completedExercises.sessionId, completedQuest.id))
    .innerJoin(exercises, eq(exercises.id, completedExercises.exerciseId))
    .leftJoin(quests, eq(quests.id, completedQuest.questId))
    .where(isWorkout())
    .groupBy(completedQuest.id)
    .orderBy(desc(reps), desc(completedQuest.performedAt))
    .limit(1);
  if (!row?.value) return null;
  return {
    sessionId: row.sessionId,
    value: Number(row.value),
    at: row.at,
    questTitle: titleOf(row),
  };
}

/** The records that belong to a session rather than a movement. They live in Lifetime. */
export async function getSessionBests(): Promise<{
  longest: SessionBest | null;
  mostXp: SessionBest | null;
  mostReps: SessionBest | null;
  longestOuting: SessionBest | null;
}> {
  const [longest, mostXp, mostReps, longestOuting] = await Promise.all([
    bestSessionBy("duration"),
    bestSessionBy("xp"),
    mostRepsSession(),
    bestSessionBy("ground"),
  ]);
  return { longest, mostXp, mostReps, longestOuting };
}

/** The longest outing Bati measured between two instants. */
export const longestOutingBetween = (from: Date, to: Date) =>
  bestSessionBy("ground", periodWindow(from, to));

export type BossKill = {
  adventureId: number;
  title: Localized;
  imagePath: string | null;
  felledAt: Date;
  /** The session that finished it, when one did. The report opens from it. */
  sessionId: number | null;
};

/**
 * Every boss campaign won, rematches included, newest first. A felled boss is a finished boss
 * run: `boss_fights.defeatedAt` is nulled when a rematch starts, and the run is never deleted.
 */
export async function getBossKills(): Promise<BossKill[]> {
  const runs = await db
    .select({
      runId: adventureRuns.id,
      adventureId: adventures.id,
      enTitle: adventures.enTitle,
      frTitle: adventures.frTitle,
      deTitle: adventures.deTitle,
      esTitle: adventures.esTitle,
      ruTitle: adventures.ruTitle,
      zhTitle: adventures.zhTitle,
      imagePath: adventures.imagePath,
      bossImagePath: adventures.bossImagePath,
      finishedAt: adventureRuns.finishedAt,
    })
    .from(adventureRuns)
    .innerJoin(adventures, eq(adventures.id, adventureRuns.adventureId))
    .where(
      and(
        eq(adventureRuns.status, "finished"),
        eq(adventures.kind, "boss"),
        // Deeds count the game's adventures only (R2).
        DEED_ADVENTURE,
        isNotNull(adventureRuns.finishedAt),
      ),
    )
    .orderBy(desc(adventureRuns.finishedAt));

  if (runs.length === 0) return [];

  const steps = await db
    .select({
      runId: adventureRunSteps.runId,
      stepIndex: adventureRunSteps.stepIndex,
      sessionId: adventureRunSteps.completedSessionId,
    })
    .from(adventureRunSteps)
    .where(
      inArray(
        adventureRunSteps.runId,
        runs.map((r) => r.runId),
      ),
    );

  return runs.flatMap((run) => {
    if (!run.finishedAt) return [];
    const last = steps
      .filter((s) => s.runId === run.runId)
      .sort((a, b) => b.stepIndex - a.stepIndex)[0];
    return [
      {
        adventureId: run.adventureId,
        // The boss's name at the tier it was fought at: the runs of this campaign before this one.
        title: bossLocalizedName(
          run.bossImagePath ?? run.imagePath,
          runs.filter((r) => r.adventureId === run.adventureId && r.runId < run.runId).length,
          {
            en: run.enTitle,
            fr: run.frTitle,
            de: run.deTitle,
            es: run.esTitle,
            ru: run.ruTitle,
            zh: run.zhTitle,
          },
        ),
        imagePath: run.bossImagePath ?? run.imagePath,
        felledAt: run.finishedAt,
        sessionId: last?.sessionId ?? null,
      },
    ];
  });
}

// ------------------------------------------------------------
// The quest log: one session
// ------------------------------------------------------------

/** Reps a session put into the world, the same conversion as everywhere else. */
export function sessionReps(session: Pick<CompletedSession, "exercises">): number {
  return session.exercises.reduce(
    (total, ex) =>
      total + toRepEquivalent(ex.result.value, ex.result.type, ex.exercise.style, ex.sides),
    0,
  );
}

export type QuestStanding = {
  /** 1 is the best run. Ties count against this one, the reading `getSessionStanding` uses. */
  rank: number;
  outOf: number;
  /** Every run's value, best first. */
  values: number[];
  mine: number;
  bestAt: Date;
  unit: "reps" | "metres";
};

/**
 * Where this run sits among every run of the same quest, by reps; an outing among every outing,
 * by ground. Null on a first run: second of one is not a place.
 */
export async function getQuestStanding(session: CompletedSession): Promise<QuestStanding | null> {
  let rows: { sessionId: number; value: number; at: Date }[];

  // A typed distance is not ground covered: it neither ranks nor is ranked.
  if (session.outing != null && session.byHand != null) return null;
  if (session.outing != null) {
    rows = (
      await db
        .select({
          sessionId: completedQuest.id,
          value: completedQuest.leaguesM,
          at: completedQuest.performedAt,
        })
        .from(completedQuest)
        .where(and(isNotNull(completedQuest.outing), gt(completedQuest.leaguesM, 0), isMeasured()))
    ).map((r) => ({ sessionId: r.sessionId, value: r.value ?? 0, at: r.at }));
  } else {
    if (session.questId == null) return null;
    const reps = sql<number>`SUM(${repEquivalentSql(completedExercises.resultValue, completedExercises.resultType, exercises.style, completedExercises.sides)})`;
    rows = (
      await db
        .select({ sessionId: completedQuest.id, value: reps, at: completedQuest.performedAt })
        .from(completedQuest)
        .innerJoin(completedExercises, eq(completedExercises.sessionId, completedQuest.id))
        .innerJoin(exercises, eq(exercises.id, completedExercises.exerciseId))
        .where(and(eq(completedQuest.questId, session.questId), isWorkout()))
        .groupBy(completedQuest.id)
        // A light week's session (every set `ladderNeutral`) has a round fewer by design: ranked,
        // it came last of its quest ("n° 16 sur 16") and said nothing true. It neither ranks nor is ranked.
        .having(sql`MIN(${completedExercises.ladderNeutral}) = 0`)
    ).map((r) => ({ sessionId: r.sessionId, value: Number(r.value ?? 0), at: r.at }));
  }

  return placeRun(rows, session.id, session.outing != null ? "metres" : "reps");
}

/** The ranking itself, apart from the reads, so it can be checked without a database. */
export function placeRun(
  rows: readonly { sessionId: number; value: number; at: Date }[],
  sessionId: number,
  unit: QuestStanding["unit"],
): QuestStanding | null {
  const mine = rows.find((r) => r.sessionId === sessionId);
  if (!mine || mine.value <= 0 || rows.length < 2) return null;

  const sorted = [...rows].sort((a, b) => b.value - a.value || a.at.getTime() - b.at.getTime());
  const ahead = rows.filter((r) => r.sessionId !== sessionId && r.value >= mine.value).length;
  const best = sorted[0] ?? mine;

  return {
    rank: ahead + 1,
    outOf: rows.length,
    values: sorted.map((r) => r.value),
    mine: mine.value,
    bestAt: best.at,
    unit,
  };
}

export type FallenRecord = {
  kind: StoredRecord["t"];
  exerciseId: number | null;
  name: Localized | null;
  imagePath: string | null;
  type: QuestTargetType | null;
  /** A one-sided movement's record is one side's. False for a session record. */
  perSide: boolean;
  value: number;
  /** The best before this session. Null when there was none: the first time is a record. */
  previous: number | null;
};

/**
 * The records this session broke, with the value it set and the one it beat.
 *
 * `records_json` says which records fell; what they were worth is still in the rows, and reading
 * it back rather than storing it keeps one writer for every result.
 */
export async function getFallenRecords(session: CompletedSession): Promise<FallenRecord[]> {
  const [row] = await db
    .select({ recordsJson: completedQuest.recordsJson })
    .from(completedQuest)
    .where(eq(completedQuest.id, session.id));
  const stored = parseRecords(row?.recordsJson ?? null);

  return await Promise.all(
    stored.map((record) =>
      record.e == null
        ? sessionRecordFell(session, record.t)
        : movementRecordFell(session, record.t, record.e),
    ),
  );
}

/** A movement's record: the session's best set on it, against every earlier session's best. */
async function movementRecordFell(
  session: CompletedSession,
  kind: StoredRecord["t"],
  exerciseId: number,
): Promise<FallenRecord> {
  const type: QuestTargetType = kind === "exercise_max_time" ? "time" : "reps";
  const mine = session.exercises.filter(
    (ex) => ex.exercise.id === exerciseId && ex.result.type === type,
  );
  const before = await previousBest(exerciseId, type, session.id, session.performedAt);
  const exercise = mine[0]?.exercise;
  return {
    kind,
    exerciseId,
    name: exercise ? nameOf(exercise) : null,
    imagePath: exercise?.imagePath ?? null,
    type,
    perSide: exercise?.perSide ?? false,
    value: Math.max(0, ...mine.map((ex) => ex.result.value)),
    previous: before,
  };
}

/**
 * A session's own record: its length, its XP or its ground, against the sessions before it that
 * could hold the same record. The quest records compare workouts only, the rule
 * `checkForNewRecords` wrote them under.
 */
async function sessionRecordFell(
  session: CompletedSession,
  kind: StoredRecord["t"],
): Promise<FallenRecord> {
  const outing = kind === "longest_outing";
  const column = outing
    ? completedQuest.leaguesM
    : kind === "most_xp"
      ? completedQuest.xpEarned
      : completedQuest.durationSeconds;
  const value = outing
    ? (session.leaguesM ?? 0)
    : kind === "most_xp"
      ? session.xpEarned
      : (session.durationSeconds ?? 0);
  const [before] = await db
    .select({ best: sql<number | null>`MAX(${column})` })
    .from(completedQuest)
    .where(
      and(
        ne(completedQuest.id, session.id),
        lt(completedQuest.performedAt, session.performedAt),
        outing ? isMeasured() : isWorkout(),
      ),
    );
  return {
    kind,
    exerciseId: null,
    name: null,
    imagePath: null,
    type: null,
    perSide: false,
    value,
    previous: before?.best ?? null,
  };
}

export type MuscleShift = { muscle: MuscleCode; before: number; after: number };

type MuscleRow = { sessionId: number; muscle: MuscleCode; volume: number };

/**
 * The muscle whose share of the last thirty days this session moved most, before and after it.
 * Whole percentages; null when nothing moved by a visible point.
 */
export function pickMuscleShift(rows: readonly MuscleRow[], sessionId: number): MuscleShift | null {
  const totals = (include: boolean) => {
    const byMuscle = new Map<MuscleCode, number>();
    let all = 0;
    for (const row of rows) {
      if (!include && row.sessionId === sessionId) continue;
      byMuscle.set(row.muscle, (byMuscle.get(row.muscle) ?? 0) + row.volume);
      all += row.volume;
    }
    return { byMuscle, all };
  };
  const before = totals(false);
  const after = totals(true);
  // With nothing before this session, every muscle it touched "moved" from 0 %: that is a first
  // session, not a shift.
  if (before.all === 0) return null;
  const share = (t: typeof before, m: MuscleCode) =>
    t.all > 0 ? Math.round(((t.byMuscle.get(m) ?? 0) / t.all) * 100) : 0;

  let best: MuscleShift | null = null;
  const mine = new Set(rows.filter((r) => r.sessionId === sessionId).map((r) => r.muscle));
  for (const muscle of mine) {
    const shift = { muscle, before: share(before, muscle), after: share(after, muscle) };
    if (shift.after <= shift.before) continue;
    if (!best || shift.after - shift.before > best.after - best.before) best = shift;
  }
  return best;
}

export async function getMuscleShift(session: CompletedSession): Promise<MuscleShift | null> {
  if (session.outing != null) return null;
  const from = new Date(session.performedAt.getTime() - 30 * DAY_MS);
  const rows = await db
    .select({
      sessionId: completedQuest.id,
      muscle: exerciseMuscles.muscle,
      value: completedExercises.resultValue,
      type: completedExercises.resultType,
      sides: completedExercises.sides,
      style: exercises.style,
    })
    .from(completedQuest)
    .innerJoin(completedExercises, eq(completedExercises.sessionId, completedQuest.id))
    .innerJoin(exercises, eq(exercises.id, completedExercises.exerciseId))
    .innerJoin(exerciseMuscles, eq(exerciseMuscles.exerciseId, exercises.id))
    .where(
      and(
        gte(completedQuest.performedAt, from),
        lte(completedQuest.performedAt, session.performedAt),
      ),
    );

  return pickMuscleShift(
    rows.map((r) => ({
      sessionId: r.sessionId,
      muscle: r.muscle as MuscleCode,
      volume: toRepEquivalent(r.value, r.type, r.style, r.sides),
    })),
    session.id,
  );
}

/** A later session exists: "toward level 9" is only true of the last one. */
export async function isLatestSession(session: CompletedSession): Promise<boolean> {
  const [row] = await db
    .select({ n: count() })
    .from(completedQuest)
    .where(
      and(ne(completedQuest.id, session.id), gte(completedQuest.performedAt, session.performedAt)),
    );
  return Number(row?.n ?? 0) === 0;
}

/**
 * The rung this session's movements are climbing toward, the one closest to earned.
 *
 * The ladder once and the flags of every movement in one query, where a `getNextProgression` per
 * movement re-read both for each. Same step as `getNextProgression` builds, down to the fork a
 * rung opens (`successorsOf`), and the same `rungProgress` over the window.
 */
export async function getSessionRung(session: CompletedSession): Promise<VariationStep | null> {
  const ids = [...new Set(session.exercises.map((ex) => ex.exercise.id))];
  if (ids.length === 0) return null;
  // Frozen by a running light week, like the exercise page's cards.
  const before = await frozenBefore();
  const [rows, flags] = await Promise.all([fetchLadderRows(), recentMetFlagsBatch(ids, before)]);
  const ref = ({ prerequisiteExerciseId: _, ...movement }: (typeof rows)[number]) => movement;
  let best: VariationStep | null = null;
  for (const id of ids) {
    const from = rows.find((r) => r.id === id);
    const fork = successorsOf(rows, id);
    if (!from || !fork) continue;
    // Counted the way `getNextProgression` counts it: the two must not disagree.
    const metTarget = rungProgress(flags.get(id) ?? []);
    if (best && metTarget <= best.metTarget) continue;
    best = {
      from: ref(from),
      next: ref(fork.next),
      alsoNext: fork.alsoNext,
      metTarget,
      required: PROGRESSION_SESSIONS_REQUIRED,
      isEarned: metTarget >= PROGRESSION_SESSIONS_REQUIRED,
    };
  }
  return best;
}

// ------------------------------------------------------------
// The kill report
// ------------------------------------------------------------

export type KillHurt = { exerciseId: number | null; name: Localized | null; damage: number };

export type KillReport = {
  adventureId: number;
  title: Localized;
  bossImagePath: string | null;
  /** The name the hero gave the boss, when it is theirs: words agree with it, not the painting. */
  bossName: string | null;
  /** The hero's own pictures of the boss, when it is theirs. */
  bossArt: BossArt;
  felledAt: Date;
  /** Steps in the campaign, and how many days it took from its start to the kill. */
  steps: number;
  days: number;
  /** The damage it took, which is the health it had. */
  pool: number;
  lastBlow: {
    exerciseId: number | null;
    name: Localized | null;
    imagePath: string | null;
    value: number | null;
    type: QuestTargetType | null;
    /** Zero-based. Null before `0061`, and on the campaign's closing blow. */
    roundIndex: number | null;
    healthBefore: number;
  } | null;
  hurt: KillHurt[];
  xpSession: number;
  xpRun: number;
  victories: number;
  /**
   * The next boss campaign never won, in gallery order; null when none is left. Its `name` is null
   * while the hero has not met it: the report says one still stands without naming it.
   */
  nextBoss: { name: Localized | null } | null;
};

type Hit = {
  id: number;
  sessionId: number | null;
  exerciseId: number | null;
  damage: number;
  roundIndex: number | null;
  enName: string | null;
  frName: string | null;
  deName: string | null;
  esName: string | null;
  ruName: string | null;
  zhName: string | null;
  imagePath: string | null;
};

/**
 * A run's hits, read as a report: the pool they emptied, who dealt what, and the blow that ended
 * it. The last blow is the killing session's last hit in log order, which is the order the session
 * landed them; the health it took is whatever the hits before it had left.
 */
export function readHits(
  hits: readonly Hit[],
  session: Pick<CompletedSession, "id" | "exercises">,
): { pool: number; hurt: KillHurt[]; lastBlow: KillReport["lastBlow"] } {
  const pool = hits.reduce((total, hit) => total + hit.damage, 0);

  const hurtBy = new Map<string, KillHurt>();
  for (const hit of hits) {
    const key = String(hit.exerciseId);
    const entry = hurtBy.get(key) ?? {
      exerciseId: hit.exerciseId,
      name: joinedName(hit),
      damage: 0,
    };
    entry.damage += hit.damage;
    hurtBy.set(key, entry);
  }

  const blow = hits.filter((hit) => hit.sessionId === session.id).at(-1);
  if (!blow) return { pool, hurt: sortedHurt(hurtBy), lastBlow: null };

  const dealtBefore = hits
    .filter((hit) => hit.id < blow.id)
    .reduce((total, hit) => total + hit.damage, 0);
  // Only a hit that kept its round can point at one set; before 0061 the movement is all there is.
  const set =
    blow.roundIndex == null
      ? null
      : (session.exercises.find(
          (ex) => ex.exercise.id === blow.exerciseId && ex.roundIndex === blow.roundIndex,
        ) ?? null);

  return {
    pool,
    hurt: sortedHurt(hurtBy),
    lastBlow: {
      exerciseId: blow.exerciseId,
      name: joinedName(blow),
      imagePath: blow.imagePath,
      value: set?.result.value ?? null,
      type: set?.result.type ?? null,
      roundIndex: blow.roundIndex,
      healthBefore: pool - dealtBefore,
    },
  };
}

const sortedHurt = (hurtBy: Map<string, KillHurt>) =>
  [...hurtBy.values()].sort((a, b) => b.damage - a.damage);

export type StandingBoss = {
  adventureId: number;
  /** Tier 0: never won, so never fought again. */
  title: Localized;
  imagePath: string | null;
  /**
   * Whether the hero has met it: its fight exists, created when any session of the campaign
   * starts, just before the countdown shows the boss. Unmet, its painting and name stay hidden.
   */
  met: boolean;
};

/**
 * Every boss campaign never won: the ones still standing. The ones the hero has met first, then
 * the rest, each group in gallery order, so the shelf leads with bosses that have a face and a name
 * and the kill report's next boss is one the hero knows whenever there is one.
 */
export async function getStandingBosses(): Promise<StandingBoss[]> {
  const won = await db
    .select({ adventureId: adventureRuns.adventureId })
    .from(adventureRuns)
    .where(eq(adventureRuns.status, "finished"));
  const wonIds = new Set(won.map((r) => r.adventureId));
  const bosses = await db
    .select({
      id: adventures.id,
      enTitle: adventures.enTitle,
      frTitle: adventures.frTitle,
      deTitle: adventures.deTitle,
      esTitle: adventures.esTitle,
      ruTitle: adventures.ruTitle,
      zhTitle: adventures.zhTitle,
      imagePath: adventures.imagePath,
      bossImagePath: adventures.bossImagePath,
      // One fight per adventure (a unique index), so the join never doubles a row.
      fightId: bossFights.id,
    })
    .from(adventures)
    .leftJoin(bossFights, eq(bossFights.adventureId, adventures.id))
    .where(and(eq(adventures.kind, "boss"), eq(adventures.isActive, 1), DEED_ADVENTURE))
    .orderBy(adventures.sortOrder, adventures.id);
  return bosses
    .filter((a) => !wonIds.has(a.id))
    .map((a) => ({
      adventureId: a.id,
      title: bossLocalizedName(a.bossImagePath ?? a.imagePath, 0, {
        en: a.enTitle,
        fr: a.frTitle,
        de: a.deTitle,
        es: a.esTitle,
        ru: a.ruTitle,
        zh: a.zhTitle,
      }),
      imagePath: a.bossImagePath ?? a.imagePath,
      met: a.fightId !== null,
    }))
    .sort((a, b) => Number(b.met) - Number(a.met));
}

/** The first boss still standing, a met one if any: named only once met. */
async function nextStandingBoss(): Promise<KillReport["nextBoss"]> {
  const next = (await getStandingBosses())[0];
  return next ? { name: next.met ? next.title : null } : null;
}

/**
 * The report for the session that felled a boss, or null when this session felled nothing.
 *
 * Built from the damage log, which has carried the session and the movement of every hit since
 * sessions started committing their damage at save time. A rematch reuses the same fight row, so
 * the log is scoped to the run the session belongs to: the pool is the damage that run dealt.
 */
export async function getKillReport(session: CompletedSession): Promise<KillReport | null> {
  const [step] = await db
    .select({
      runId: adventureRunSteps.runId,
      stepIndex: adventureRunSteps.stepIndex,
      adventureId: adventureRuns.adventureId,
      status: adventureRuns.status,
      startedAt: adventureRuns.startedAt,
      finishedAt: adventureRuns.finishedAt,
      kind: adventures.kind,
      enTitle: adventures.enTitle,
      frTitle: adventures.frTitle,
      deTitle: adventures.deTitle,
      esTitle: adventures.esTitle,
      ruTitle: adventures.ruTitle,
      zhTitle: adventures.zhTitle,
      imagePath: adventures.imagePath,
      bossImagePath: adventures.bossImagePath,
      heroBossUuid: adventures.heroBossUuid,
    })
    .from(adventureRunSteps)
    .innerJoin(adventureRuns, eq(adventureRuns.id, adventureRunSteps.runId))
    .innerJoin(adventures, eq(adventures.id, adventureRuns.adventureId))
    .where(eq(adventureRunSteps.completedSessionId, session.id))
    .limit(1);

  if (step?.kind !== "boss" || step.status !== "finished") return null;

  const runSteps = await db
    .select({
      stepIndex: adventureRunSteps.stepIndex,
      sessionId: adventureRunSteps.completedSessionId,
    })
    .from(adventureRunSteps)
    .where(eq(adventureRunSteps.runId, step.runId));

  const lastIndex = Math.max(...runSteps.map((s) => s.stepIndex));
  if (step.stepIndex !== lastIndex) return null;

  const runSessionIds = runSteps.flatMap((s) => (s.sessionId == null ? [] : [s.sessionId]));
  if (runSessionIds.length === 0) return null;

  const hits = await db
    .select({
      id: bossDamageLog.id,
      sessionId: bossDamageLog.completedSessionId,
      exerciseId: bossDamageLog.exerciseId,
      damage: bossDamageLog.damageDealt,
      roundIndex: bossDamageLog.roundIndex,
      enName: exercises.enName,
      frName: exercises.frName,
      deName: exercises.deName,
      esName: exercises.esName,
      ruName: exercises.ruName,
      zhName: exercises.zhName,
      imagePath: exercises.imagePath,
    })
    .from(bossDamageLog)
    .innerJoin(bossFights, eq(bossFights.id, bossDamageLog.bossFightId))
    .leftJoin(exercises, eq(exercises.id, bossDamageLog.exerciseId))
    .where(
      and(
        eq(bossFights.adventureId, step.adventureId),
        inArray(bossDamageLog.completedSessionId, runSessionIds),
      ),
    )
    .orderBy(bossDamageLog.id);

  const { pool, hurt, lastBlow } = readHits(hits, session);

  const [xp] = await db
    .select({ total: sql<number>`COALESCE(SUM(${completedQuest.xpEarned}), 0)` })
    .from(completedQuest)
    .where(inArray(completedQuest.id, runSessionIds));

  const [victories] = await db
    .select({ n: count() })
    .from(adventureRuns)
    .where(
      and(eq(adventureRuns.adventureId, step.adventureId), eq(adventureRuns.status, "finished")),
    );

  // The tier it was fought at: the finished runs of this campaign before this one.
  const [earlier] = await db
    .select({ n: count() })
    .from(adventureRuns)
    .where(
      and(
        eq(adventureRuns.adventureId, step.adventureId),
        eq(adventureRuns.status, "finished"),
        lt(adventureRuns.id, step.runId),
      ),
    );
  const foughtAtTier = Number(earlier?.n ?? 0);

  const next = await nextStandingBoss();

  // A boss the hero made speaks for the adventure: its name, its monster, its pictures.
  const [hero] = step.heroBossUuid
    ? await db
        .select()
        .from(schema.heroBosses)
        .where(eq(schema.heroBosses.uuid, step.heroBossUuid))
        .limit(1)
    : [];
  const bossName = hero?.name || null;
  const bossImagePath = hero?.monster ?? step.bossImagePath ?? step.imagePath;

  const felledAt = step.finishedAt ?? session.performedAt;
  const startedAt = step.startedAt ?? felledAt;

  return {
    adventureId: step.adventureId,
    title: bossName
      ? { en: bossName, fr: bossName, de: bossName, es: bossName, ru: bossName, zh: bossName }
      : bossLocalizedName(bossImagePath, foughtAtTier, {
          en: step.enTitle,
          fr: step.frTitle,
          de: step.deTitle,
          es: step.esTitle,
          ru: step.ruTitle,
          zh: step.zhTitle,
        }),
    bossImagePath,
    bossName,
    bossArt: parseBossArt(hero?.artJson),
    felledAt,
    steps: runSteps.length,
    days: Math.max(1, Math.ceil((felledAt.getTime() - startedAt.getTime()) / DAY_MS)),
    pool,
    lastBlow,
    hurt,
    xpSession: session.xpEarned,
    xpRun: Number(xp?.total ?? 0),
    victories: Number(victories?.n ?? 0),
    nextBoss: next,
  };
}

// ------------------------------------------------------------
// The shelf
// ------------------------------------------------------------

/**
 * The locked achievement closest to done. One already at its target is skipped: the unlock is
 * written when a session is saved, so "10 of 10" can sit locked until the next one, and naming it
 * as the next thing to earn would be naming something already earned.
 */
export function nextOnShelf(progress: readonly AchievementProgress[]): AchievementProgress | null {
  let best: AchievementProgress | null = null;
  for (const entry of progress) {
    if (entry.isUnlocked || entry.currentValue >= entry.targetValue) continue;
    if (!best || entry.progress > best.progress) best = entry;
  }
  return best;
}

/**
 * A fingerprint of everything the Journal shows, cheap enough to read on every focus.
 *
 * Coming back from a session, Lifetime or the shelf used to re-read the whole Journal: 42 queries
 * and a full re-render during the back animation, and the history dropped every page the hero had
 * scrolled to (perf audit, 2026-09-15). The sessions carry nearly all of it (a new one, a deleted
 * one, bonus XP, a record flag); the oath moves the flame's bar, the unlocks move the shelf, and the
 * day moves every window.
 */
export async function getJournalVersion(): Promise<string> {
  const [[sessions], preferences, [photos], [covers]] = await Promise.all([
    db
      .select({
        count: count(),
        last: sql<number | null>`MAX(${completedQuest.id})`,
        xp: sql<number | null>`SUM(${completedQuest.xpEarned})`,
        records: sql<number | null>`SUM(${completedQuest.hasNewRecords})`,
        // A note typed from the detail grows its stamp, so the list refreshes behind it (0075).
        notes: sql<number | null>`TOTAL(${completedQuest.notesEditedAt})`,
        // A session written down corrected, or a distance typed (0078).
        hand: sql<number | null>`TOTAL(${completedQuest.byHandEditedAt})`,
        // A set corrected: the reps, the wall and the balance move even when no record flag does.
        sets: sql<number | null>`TOTAL(${completedQuest.setsEditedAt})`,
      })
      .from(completedQuest),
    db
      .select({ value: schema.userPreferences.value })
      .from(schema.userPreferences)
      // A light week accepted or ended takes the targets off the wall or puts them back (D-125).
      .where(
        inArray(schema.userPreferences.key, [
          "oath",
          "unlocked_achievements",
          PAUSE_KEY,
          ...LIGHT_WEEK_RUNNING_KEYS,
        ]),
      )
      .orderBy(schema.userPreferences.key),
    // A photo added or removed moves the count or the sum of the stamps (a removal grows one).
    db
      .select({
        count: count(),
        stamps: sql<number | null>`TOTAL(${schema.sessionPhotos.updatedAt})`,
      })
      .from(schema.sessionPhotos),
    // A quest given another cover or title: the calendar draws both.
    db.select({ stamps: sql<number | null>`TOTAL(${quests.updatedAt})` }).from(quests),
  ]);
  return [
    sessions?.count,
    sessions?.last,
    sessions?.xp,
    sessions?.records,
    sessions?.notes,
    sessions?.hand,
    sessions?.sets,
    photos?.count,
    photos?.stamps,
    covers?.stamps,
    ...preferences.map((row) => row.value),
    dayKey(new Date()),
  ].join("|");
}
