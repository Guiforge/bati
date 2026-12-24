import {
  and,
  between,
  desc,
  eq,
  gt,
  gte,
  inArray,
  lt,
  max,
  ne,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import type { Localized } from "@/src/i18n/deviceLanguage";
import { db, schema, transactionOrFallback } from "./client";
import {
  isMeasured,
  isWorkout,
  markSessionWithNewRecords,
  nextEditStamp,
  parseRecords,
  type StoredRecord,
} from "./completed";
import { forgetEverEarned } from "./exercises";
import { hasGround } from "./expeditions";
import { SEASON_DAYS, type SessionMark, sessionBestsSql } from "./progress";
import { clearCached } from "./queryCache";
import { type DifficultyCode, type QuestTargetType, USER_EXERCISE_CREATOR } from "./schema";
import { targetRangeFor } from "./targets";
import { NON_REP_STYLE } from "./workUnits";

/** How many sessions `ExerciseGhost.recent` keeps: the comeback window needs three. */
const RECENT_SESSIONS = 3;
// ponytail: the comeback's inner gaps (s0-s1, s1-s2) are measured on seeded-quest sessions only,
// while the gap before tonight reads any quest. Ceiling: a hero who alternates own and seeded
// quests sees a false gap. Fix: carry any-quest session times in `recent`.

const { completedQuest, completedExercises, exercises } = schema;

/**
 * Personal Record types
 */
export type RecordType =
  | "longest_session" // Longest workout duration
  | "most_xp" // Most XP in a single session
  | "highest_streak" // Highest streak achieved
  | "exercise_max_reps" // Most reps for a specific exercise
  | "exercise_max_time" // Longest hold/time for a specific exercise
  | "longest_outing"; // Most ground covered in one outing, metres

export type NewRecordResult = {
  isNewRecord: boolean;
  recordType: RecordType;
  newValue: number;
  previousValue: number | null;
  exerciseId?: number;
  exerciseName?: Localized;
  /** A one-sided movement's record is one side's. False for a session record. */
  perSide: boolean;
};

/**
 * What the hero has already done on a movement, in that movement's own unit.
 *
 * `last` is the best set of the most recent session, not its last row: a 12/10/8 quest would
 * otherwise report 8 as the thing to beat — a floor the hero cleared twice on the way down. It is
 * the rule `checkForNewRecords` already applies below, so "what to beat" and "what the app
 * celebrates" name the same number.
 *
 * ponytail: the session's best set, not the same round's. Matching `roundIndex` would compare
 * round 3 against last time's round 3, which is truer and doubles the fold; do it if anyone
 * reports the round-1 number feeling unreachable.
 */
/**
 * `at` is when the *last* set was logged, in ms; `bestAt` is the evening the standing best was
 * first reached, the same question the record wall answers ("Record 1:00 · 10 months ago").
 */
export type ExerciseGhost = {
  last: number;
  best: number;
  at: number;
  bestAt: number;
  /** Best of the sessions whose last set falls in the last `SEASON_DAYS`; null when none does. */
  seasonBest: number | null;
  /**
   * The newest sessions on this movement in this unit, newest first, at most 3, with the sessions
   * of a hero-authored quest left out: their numbers are the hero's own and must not become the
   * app's. `last`, `at` and the records still read every session.
   */
  recent: SessionMark[];
  /**
   * Under a light week (`frozenAt`), when the last set was logged before the week began, in any
   * quest (ms). The comeback gap reads it once `at` falls inside the week: `recent` leaves the
   * hero's own quests out, so it would date their last session too early. Null when nothing is
   * frozen or nothing came before the week.
   */
  atBeforeFreeze?: number | null;
};

/**
 * Reps and seconds share `resultValue` and nothing in the column says which one it holds, so a
 * 60 s hold pooled with rep sets reports itself as a rep record. The unit rides in the key —
 * same composite `checkForNewRecords` folds on.
 */
export function ghostKey(exerciseId: number, type: QuestTargetType): string {
  return `${exerciseId}:${type}`;
}

/**
 * The journal's answer for a batch of movements, in one query and one row per (movement, unit).
 *
 * Opening a quest needs this for every exercise in it, and each read is a synchronous SQLite call
 * on the JS thread — duplicates are paid in dropped frames (same reasoning as `shortLivedQuery`).
 * Movements with nothing logged are simply absent from the map.
 *
 * Grouping by session first is what makes `last` mean "the best set of that evening": the two
 * aggregates are independent on purpose, `best` being the session's best value and `at` its last
 * set's time. A session whose best is 0 did not happen, for this purpose. The newest session wins
 * `last`, and two sessions finished in the same second share a timestamp, so the id breaks the tie
 * rather than row order.
 *
 * The fold runs in SQLite: it used to return one row per session per movement (835 for one quest
 * at five years of journal) and keep two numbers in JS (perf audit, 2026-09-15).
 *
 * `bestAt` is the *earliest* session that reached the standing best, which is the rule
 * `getRecordWall` already applies: a later equal value never took the record, because
 * `checkForNewRecords` decides one with a strict `>`. One more window function over the partition
 * that was already being built, rather than a second query per movement. It is a second sort, so
 * it is not free: on the five-year bench (`y5n.db`, 8 740 rows) it costs 0.25 ms on the one
 * movement the exercise page asks for and 0.8 ms on a six-movement quest, 2.0 ms to 2.8 ms.
 */
export async function getExerciseHistory(
  exerciseIds: number[],
  /** How many sessions `recent` keeps; the cap offer counts a run and needs more than three. */
  recentSessions: number = RECENT_SESSIONS,
  /**
   * A light week froze the targets at this instant (ms): the `recentSessions` kept are the newest
   * ones from before it, so a few sessions inside the week cannot push them all out of the window.
   */
  frozenAt?: number,
): Promise<Map<string, ExerciseGhost>> {
  if (exerciseIds.length === 0) return new Map();

  const ids = sql.join(
    exerciseIds.map((id) => sql`${id}`),
    sql`, `,
  );

  // `performedAt` is stored in seconds, and a raw read does not go through the column's mapper.
  const seasonCut = Math.floor((Date.now() - SEASON_DAYS * 24 * 60 * 60 * 1000) / 1000);
  // In-week sessions rank after every earlier one (`recent` is cut by rank, then filtered by time).
  const inWeek = frozenAt == null ? sql`0` : sql`(b.at >= ${Math.ceil(frozenAt / 1000)})`;
  const beforeFreeze =
    frozenAt == null ? sql`NULL` : sql`MAX(CASE WHEN NOT ${inWeek} THEN b.at END) OVER w * 1000`;
  const rows = await db.all<{
    exerciseId: number;
    resultType: QuestTargetType;
    sessionBest: number;
    best: number;
    at: number;
    bestAt: number;
    seasonBest: number | null;
    prescribed: number | null;
    met: number | null;
    userLevel: DifficultyCode;
    rn: number;
    rnOwn: number;
    heroQuest: number;
    atBeforeFreeze: number | null;
  }>(sql`
    SELECT exerciseId, resultType, sessionBest, best, at, bestAt, seasonBest, prescribed, met,
           userLevel, rn, rnOwn, heroQuest, atBeforeFreeze
    FROM (
      SELECT b.exerciseId, b.resultType, b.best AS sessionBest, b.at, b.prescribed, b.met,
             s.userLevel, (q.author IS ${USER_EXERCISE_CREATOR}) AS heroQuest,
             MAX(b.best) OVER w AS best,
             FIRST_VALUE(b.at) OVER (
               PARTITION BY b.exerciseId, b.resultType ORDER BY b.best DESC, b.at ASC
             ) AS bestAt,
             MAX(CASE WHEN b.at >= ${seasonCut} THEN b.best END) OVER w AS seasonBest,
             ${beforeFreeze} AS atBeforeFreeze,
             ROW_NUMBER() OVER (
               PARTITION BY b.exerciseId, b.resultType ORDER BY b.at DESC, b.sessionId DESC
             ) AS rn,
             ROW_NUMBER() OVER (
               PARTITION BY b.exerciseId, b.resultType, (q.author IS ${USER_EXERCISE_CREATOR})
               ORDER BY ${inWeek}, b.at DESC, b.sessionId DESC
             ) AS rnOwn
      FROM (
        SELECT * FROM (${sessionBestsSql(sql`exerciseId IN (${ids})`)})
        WHERE best > 0
      ) b
      JOIN completed_sessions s ON s.id = b.sessionId
      LEFT JOIN quests q ON q.id = s.questId
      WINDOW w AS (PARTITION BY b.exerciseId, b.resultType)
    )
    WHERE rn = 1 OR (heroQuest = 0 AND rnOwn <= ${recentSessions})
    ORDER BY exerciseId, resultType, rnOwn
  `);

  const ghosts = new Map<string, ExerciseGhost>();
  for (const r of rows) {
    const key = ghostKey(r.exerciseId, r.resultType);
    let ghost = ghosts.get(key);
    if (!ghost) {
      ghost = {
        last: r.sessionBest,
        best: r.best,
        at: r.at * 1000,
        bestAt: r.bestAt * 1000,
        seasonBest: r.seasonBest,
        recent: [],
        atBeforeFreeze: r.atBeforeFreeze,
      };
      ghosts.set(key, ghost);
    }
    if (r.rn === 1) {
      ghost.last = r.sessionBest;
      ghost.at = r.at * 1000;
    }
    if (r.heroQuest === 0) {
      ghost.recent.push({
        prescribed: r.prescribed,
        met: r.met === null ? null : r.met === 1,
        at: r.at * 1000,
        level: r.userLevel,
      });
    }
  }
  return ghosts;
}

/** One session's best set on one movement, for the movement's sheet. */
export type SessionBestPoint = { sessionId: number; best: number; at: Date };

/**
 * Every session of one movement in one unit, oldest first (the order a chart reads), each with its
 * best set. Same fold as `getExerciseHistory` (`sessionBestsSql`), so the chart's peak and the
 * page's record are the same number.
 */
export async function getExerciseSessionBests(
  exerciseId: number,
  type: QuestTargetType,
): Promise<SessionBestPoint[]> {
  const rows = await db.all<{ sessionId: number; best: number; at: number }>(sql`
    SELECT sessionId, best, at FROM (${sessionBestsSql(
      sql`exerciseId = ${exerciseId} AND resultType = ${type}`,
    )})
    WHERE best > 0
    ORDER BY at, sessionId
  `);
  return rows.map((r) => ({ sessionId: r.sessionId, best: r.best, at: new Date(r.at * 1000) }));
}

/** One movement's standing best, and what the hero last did on it. */
export type MovementRecord = {
  exerciseId: number;
  enName: string;
  frName: string;
  deName: string;
  esName: string;
  ruName: string;
  zhName: string;
  imagePath: string;
  perSide: boolean;
  /** Reps and seconds are different records on the same movement, so the unit is part of one. */
  type: QuestTargetType;
  best: number;
  last: number;
  /** When the last set was logged. */
  at: Date;
  /** The evening the standing best was first reached (the ghost's `bestAt`). */
  bestAt: Date;
  /** The last time it was reached, and that session: the date a screen writes. */
  lastHitAt: Date;
  lastHitSessionId: number | null;
  /** The best of the last `SEASON_DAYS`, null when the movement was not trained in them. */
  seasonBest: number | null;
};

/**
 * For each movement and unit, the last set that reached `best`, keyed by `ghostKey`. The one
 * answer to "when was this record last done", for the wall, the records page and the sheet.
 */
export async function getLastHits(
  records: readonly { exerciseId: number; type: QuestTargetType; best: number }[],
): Promise<Map<string, { sessionId: number; at: Date }>> {
  if (records.length === 0) return new Map();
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
  return new Map(hits.map((hit) => [ghostKey(hit.exerciseId, hit.type ?? "reps"), hit]));
}

/**
 * The movements with something to beat, most recently trained first.
 *
 * The six records this file computed before this were all about a *session*: its length, its XP,
 * the longest outing. A hero settles those in the first month and they are never beatable again,
 * which is how a journal with three years in it ends up with a records card nobody reads. A
 * movement's best is the opposite: there is one for every movement, it moves, and it names
 * something to do tomorrow.
 *
 * Two queries rather than one: this picks the movements and their bests, `getExerciseHistory`
 * says what the last session did on each, and it is already the tested answer to that question
 * for the session screen and for a quest about to start. One more grouped read on an indexed
 * column is cheaper than a second implementation of the same fold.
 */
export async function getMovementRecords(limit = 6): Promise<MovementRecord[]> {
  const rows = await db
    .select({
      exerciseId: completedExercises.exerciseId,
      type: completedExercises.resultType,
      best: max(completedExercises.resultValue),
      at: max(completedExercises.performedAt),
      enName: exercises.enName,
      frName: exercises.frName,
      deName: exercises.deName,
      esName: exercises.esName,
      ruName: exercises.ruName,
      zhName: exercises.zhName,
      imagePath: exercises.imagePath,
      perSide: exercises.perSide,
    })
    .from(completedExercises)
    .innerJoin(exercises, eq(exercises.id, completedExercises.exerciseId))
    // Never an outing. A walk's "record" is the seconds it happened to last, which is not a
    // number anyone set out to beat: it is the same reason the session screen keeps its ghost
    // line off an outing rather than printing "last time 900s" under a panel measuring ground.
    .where(ne(exercises.style, NON_REP_STYLE))
    .groupBy(completedExercises.exerciseId, completedExercises.resultType)
    .orderBy(desc(max(completedExercises.performedAt)))
    .limit(limit);

  const history = await getExerciseHistory(rows.map((r) => r.exerciseId));
  const hits = await getLastHits(
    rows.flatMap((r) =>
      r.best == null ? [] : [{ exerciseId: r.exerciseId, type: r.type, best: r.best }],
    ),
  );

  return rows.flatMap((row) => {
    const best = row.best;
    if (best == null || best <= 0) return [];
    const ghost = history.get(ghostKey(row.exerciseId, row.type));
    // An aggregate does not go through the column's timestamp mapper on every driver, so accept
    // both shapes rather than trusting one.
    const at = row.at instanceof Date ? row.at : new Date(Number(row.at ?? 0));
    return [
      {
        exerciseId: row.exerciseId,
        enName: row.enName,
        frName: row.frName,
        deName: row.deName,
        esName: row.esName,
        ruName: row.ruName,
        zhName: row.zhName,
        imagePath: row.imagePath,
        perSide: row.perSide,
        type: row.type,
        best,
        last: ghost?.last ?? best,
        at,
        bestAt: ghost ? new Date(ghost.bestAt) : at,
        lastHitAt: hits.get(ghostKey(row.exerciseId, row.type))?.at ?? at,
        lastHitSessionId: hits.get(ghostKey(row.exerciseId, row.type))?.sessionId ?? null,
        seasonBest: ghost?.seasonBest ?? null,
      },
    ];
  });
}

/** Where one movement of one session stands against every session that trained it before. */
export type SessionStanding = {
  exerciseId: number;
  exerciseName: Localized;
  /** Reps and seconds are separate records on one movement, so they are separate standings. */
  type: QuestTargetType;
  perSide: boolean;
  value: number;
  /** 2 or 3. Rank 1 is a record, and `checkForNewRecords` already owns that moment. */
  rank: number;
  /** Sessions that have trained this movement in this unit, this one included. */
  outOf: number;
  /**
   * Which claim this is. `lifetime` is second or third ever, and rare on purpose. `recent` is the
   * same placing over the last ten sessions on the movement, which is what an ordinary session
   * can actually reach: a hero a year in ranks second of forty about never, and the first run of
   * this on a device showed nothing at all.
   */
  scope: "lifetime" | "recent";
};

/** Below this a standing is arithmetic rather than news. Second and third place, nothing else. */
const STANDING_FLOOR = 3;

/** One session's best on one movement, in one unit. The shape the rank is counted over. */
type SessionBestRow = {
  exerciseId: number;
  type: QuestTargetType;
  sessionId: number;
  best: number | null;
  /** When that session trained it. Aggregates skip the column's mapper on some drivers. */
  at?: Date | number | null;
};

/**
 * How many recent sessions a "your best lately" claim is measured over.
 *
 * The lifetime placing is the rarer, better thing to say, and after a year of training a hero
 * ranks second of forty about never: the first run of this on a device showed nothing at all on
 * an ordinary session, which is the exact failure it was built to fix. Strava's own version of
 * this labels against a *window*, "2nd fastest this year", and that is what makes an ordinary
 * outing produce something.
 *
 * Ten, because it is a month or so of a movement for someone training three times a week: long
 * enough that beating it means something, short enough that it moves.
 */
const RECENT_WINDOW = 10;

/**
 * Where `value` places among the per-session bests in `rows`, for one movement and one unit.
 *
 * A tie counts against you: `>=` rather than `>`, so equalling a past session ranks behind it
 * rather than sharing its place. It is the reading that survives a hero checking the arithmetic,
 * and it is also what keeps rank 1 meaning "a record", which `checkForNewRecords` decides with
 * the same strict comparison.
 */
function placeAmongSessions(
  rows: readonly SessionBestRow[],
  key: string,
  value: number,
  sessionId: number,
): { rank: number; outOf: number; recentRank: number; recentOutOf: number } {
  const mine = rows.filter((row) => row.best != null && ghostKey(row.exerciseId, row.type) === key);

  let ahead = 0;
  for (const row of mine) {
    // Tonight never ranks ahead of itself.
    if (row.sessionId !== sessionId && (row.best ?? 0) >= value) ahead += 1;
  }

  // The same question over the last `RECENT_WINDOW` sessions on this movement, tonight included.
  // An aggregate does not go through the column's timestamp mapper on every driver, so accept
  // both shapes rather than trusting one.
  const at = (row: SessionBestRow) =>
    row.at instanceof Date ? row.at.getTime() : Number(row.at ?? 0);
  const recent = [...mine].sort((a, b) => at(b) - at(a) || b.sessionId - a.sessionId);
  const window = recent.slice(0, RECENT_WINDOW);

  let aheadRecently = 0;
  for (const row of window) {
    if (row.sessionId !== sessionId && (row.best ?? 0) >= value) aheadRecently += 1;
  }

  return {
    rank: ahead + 1,
    outOf: mine.length,
    recentRank: aheadRecently + 1,
    recentOutOf: window.length,
  };
}

/**
 * Best of a movement in a unit before a session, the record bar. Null when none. The one reader
 * of "the best before this session": it decides `records_json` (`checkForNewRecords`) and the
 * session page shows the same number (`movementRecordFell`). `before` is row-level: only sets
 * logged before that instant (the session's start), not whole sessions.
 */
export async function previousBest(
  exerciseId: number,
  type: QuestTargetType,
  sessionId: number,
  before?: Date,
): Promise<number | null> {
  const [row] = await db
    .select({ best: max(completedExercises.resultValue) })
    .from(completedExercises)
    .where(
      and(
        eq(completedExercises.exerciseId, exerciseId),
        eq(completedExercises.resultType, type),
        ne(completedExercises.sessionId, sessionId),
        before ? lt(completedExercises.performedAt, before) : undefined,
      ),
    );
  return row?.best ?? null;
}

/**
 * What this session was best at, when it broke nothing.
 *
 * A record is rare by construction: the hero beats a movement's best a handful of times and then
 * the curve flattens, and every session after that pays nothing. So the question this answers is
 * the weaker one Strava's Best Efforts asks of an ordinary run — not "did you win" but "where
 * does this sit" — and a second-best set is a true, dated, beatable result on a night that had
 * none.
 *
 * The rule it has to obey is the same one that makes the six lifetime counters useless: a standing
 * the hero cannot move next week is not worth printing. This one moves every session, in both
 * directions, and names a movement rather than a career.
 *
 * Honesty gates, in order, and `newRecords` is the first of them rather than a caller's business:
 * every one of these is the same judgement about when a placing is worth printing.
 * - a night that set a record has already been paid. A second-best set beside a record is the
 *   clutter, not the reward, and asking the question costs two grouped reads.
 * - rank 1 is not here either. It is a record, or a tie with one, and both belong to
 *   `checkForNewRecords` and the badge that lists it.
 * - `outOf > rank`, so the hero actually beat a past session. Second of two is second of nothing,
 *   and the second session a hero ever logs would otherwise always pay.
 *
 * ponytail: ranks whole sessions, not sets, because that is the granularity `getExerciseHistory`
 * already established for "last time" and the two must agree. Per-set ranking would need the
 * set index the journal does not store.
 */
export async function getSessionStanding(
  sessionId: number,
  newRecords: readonly NewRecordResult[],
): Promise<SessionStanding | null> {
  if (newRecords.length > 0) return null;

  // The session's own best per movement and unit. Multi-round quests write one row per round, so
  // this is the same fold `checkForNewRecords` runs for the same reason.
  const sessionRows = await db
    .select({
      exerciseId: completedExercises.exerciseId,
      type: completedExercises.resultType,
      value: max(completedExercises.resultValue),
      enName: exercises.enName,
      frName: exercises.frName,
      deName: exercises.deName,
      esName: exercises.esName,
      ruName: exercises.ruName,
      zhName: exercises.zhName,
      perSide: exercises.perSide,
    })
    .from(completedExercises)
    .innerJoin(exercises, eq(exercises.id, completedExercises.exerciseId))
    // Never an outing, the rule `getMovementRecords` documents above: a walk's seconds are not a
    // number anyone set out to beat.
    .where(and(eq(completedExercises.sessionId, sessionId), ne(exercises.style, NON_REP_STYLE)))
    .groupBy(completedExercises.exerciseId, completedExercises.resultType);

  if (sessionRows.length === 0) return null;

  // Every session's best on those same movements, one grouped read. The fold is in JS because the
  // rank is a count over the rows this already returns, and a correlated subquery per movement
  // would be one synchronous SQLite call each on the JS thread.
  //
  // ponytail: this reads one row per (movement, unit, session), so a hero three years in pays a
  // few thousand rows on the victory screen, after the save and off the set. Move the count into
  // SQL if that ever shows up in a frame.
  const historyIds = sql.join(
    sessionRows.map((r) => sql`${r.exerciseId}`),
    sql`, `,
  );
  // `at` comes back in raw seconds: `placeAmongSessions` only compares it.
  const historyRows = await db.all<SessionBestRow>(sql`
    SELECT exerciseId, resultType AS type, sessionId, best, at
    FROM (${sessionBestsSql(sql`exerciseId IN (${historyIds})`)})
  `);

  const standings = sessionRows.flatMap((row) => {
    const value = row.value;
    if (value == null || value <= 0) return [];

    const place = placeAmongSessions(
      historyRows,
      ghostKey(row.exerciseId, row.type),
      value,
      sessionId,
    );

    // Lifetime first, because it is the bigger thing to have done. The window is what an ordinary
    // session can reach, and a placing inside it is only worth saying when it is not already the
    // lifetime claim.
    const claim =
      place.rank >= 2 && place.rank <= STANDING_FLOOR && place.outOf > place.rank
        ? { rank: place.rank, outOf: place.outOf, scope: "lifetime" as const }
        : place.recentRank >= 1 &&
            place.recentRank <= STANDING_FLOOR &&
            place.recentOutOf > place.recentRank
          ? { rank: place.recentRank, outOf: place.recentOutOf, scope: "recent" as const }
          : null;
    if (!claim) return [];

    return [
      {
        exerciseId: row.exerciseId,
        exerciseName: {
          en: row.enName,
          fr: row.frName,
          de: row.deName,
          es: row.esName,
          ru: row.ruName,
          zh: row.zhName,
        },
        type: row.type,
        perSide: row.perSide,
        value,
        ...claim,
      },
    ];
  });

  // Best placing first, and behind that the claim with the most history: "2nd in 30 sessions" is
  // a bigger thing to have done than "2nd in 4", and only one of these reaches the screen.
  // A lifetime claim outranks any window one, then the better placing, then the deeper history:
  // "2nd in 30 sessions" is a bigger thing to have done than "2nd in 4", and only one of these
  // reaches the screen.
  standings.sort(
    (a, b) =>
      Number(b.scope === "lifetime") - Number(a.scope === "lifetime") ||
      a.rank - b.rank ||
      b.outOf - a.outOf,
  );

  return standings[0] ?? null;
}

/**
 * Check if a completed session set any new records.
 * Call this after saving a session to detect PRs.
 */
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: PR detection requires comparing current performance against historical bests
export async function checkForNewRecords(
  sessionId: number,
  // A session corrected after the fact is judged against what came before it, not against
  // sessions logged since: the same rule `getFallenRecords` reads the page by.
  { earlierOnly = false }: { earlierOnly?: boolean } = {},
): Promise<NewRecordResult[]> {
  const newRecords: NewRecordResult[] = [];

  // Get the session data
  const sessionRows = await db
    .select({
      id: completedQuest.id,
      durationSeconds: completedQuest.durationSeconds,
      xpEarned: completedQuest.xpEarned,
      leaguesM: completedQuest.leaguesM,
      outing: completedQuest.outing,
      performedAt: completedQuest.performedAt,
    })
    .from(completedQuest)
    .where(eq(completedQuest.id, sessionId))
    .limit(1);

  const session = sessionRows[0];
  if (!session) {
    return newRecords;
  }

  // Check longest session. An outing neither sets this record nor is compared against it: an
  // hour of walking is not a longer workout than forty minutes of training, and until 0049 the
  // journal had no way to say so. "Longest outing", below, is the record a walk can take.
  if (session.durationSeconds != null && session.outing === null) {
    const previousLongest = await db
      .select({
        maxDuration: max(completedQuest.durationSeconds),
      })
      .from(completedQuest)
      .where(and(sql`${completedQuest.id} != ${sessionId}`, isWorkout()));

    const prevMax = previousLongest[0]?.maxDuration ?? 0;
    if (session.durationSeconds > prevMax) {
      newRecords.push({
        isNewRecord: true,
        recordType: "longest_session",
        perSide: false,
        newValue: session.durationSeconds,
        previousValue: prevMax > 0 ? prevMax : null,
      });
    }
  }

  // Check most XP. Same rule and the same reason: this is the trophy `0037` reached backwards
  // to protect, and a walk taking it is the shape that migration was written about.
  if (session.xpEarned != null && session.outing === null) {
    const previousMostXp = await db
      .select({
        maxXp: max(completedQuest.xpEarned),
      })
      .from(completedQuest)
      .where(and(sql`${completedQuest.id} != ${sessionId}`, isWorkout()));

    const prevMax = previousMostXp[0]?.maxXp ?? 0;
    if (session.xpEarned > prevMax) {
      newRecords.push({
        isNewRecord: true,
        recordType: "most_xp",
        perSide: false,
        newValue: session.xpEarned,
        previousValue: prevMax > 0 ? prevMax : null,
      });
    }
  }

  // Check longest outing. Metres, from the reducer's credit; a workout has null here and skips.
  if (hasGround(session)) {
    const previousLongest = await db
      .select({ maxM: max(completedQuest.leaguesM) })
      .from(completedQuest)
      // A distance the hero typed is not a bar to clear (`0078`).
      .where(and(sql`${completedQuest.id} != ${sessionId}`, isMeasured()));

    const prevMax = previousLongest[0]?.maxM ?? 0;
    if (session.leaguesM > prevMax) {
      newRecords.push({
        isNewRecord: true,
        recordType: "longest_outing",
        perSide: false,
        newValue: session.leaguesM,
        previousValue: prevMax > 0 ? prevMax : null,
      });
    }
  }

  // Check exercise PRs. A quest round is per-exercise-per-round, so a multi-round quest
  // has one row per round for the same exercise — keep only the best round here, or the
  // same exercise would be flagged as a new record once per round.
  //
  // Reps and seconds are separate records for the same exercise, never one pooled max: a
  // 60 s hold is not "60 reps", and an exercise trained both ways would have had its rep PR
  // permanently buried under its own hold times.
  const exerciseResultRows = await db
    .select({
      exerciseId: completedExercises.exerciseId,
      resultType: completedExercises.resultType,
      resultValue: completedExercises.resultValue,
      enName: exercises.enName,
      frName: exercises.frName,
      deName: exercises.deName,
      esName: exercises.esName,
      ruName: exercises.ruName,
      zhName: exercises.zhName,
      perSide: exercises.perSide,
    })
    .from(completedExercises)
    .innerJoin(exercises, eq(exercises.id, completedExercises.exerciseId))
    // Never an outing, the rule `getMovementRecords` documents: the journal's badge names what
    // fell, and "Warden's Walk" is not a record anyone set out to break.
    .where(and(eq(completedExercises.sessionId, sessionId), ne(exercises.style, NON_REP_STYLE)));

  const bestByExercise = new Map<string, (typeof exerciseResultRows)[number]>();
  for (const row of exerciseResultRows) {
    const key = `${row.exerciseId}:${row.resultType}`;
    const best = bestByExercise.get(key);
    if (!best || row.resultValue > best.resultValue) {
      bestByExercise.set(key, row);
    }
  }

  for (const result of bestByExercise.values()) {
    // Get previous max for this exercise, in this unit, excluding the current session.
    const prevMax =
      (await previousBest(
        result.exerciseId,
        result.resultType,
        sessionId,
        earlierOnly ? session.performedAt : undefined,
      )) ?? 0;
    if (result.resultValue > prevMax) {
      newRecords.push({
        isNewRecord: true,
        recordType: result.resultType === "time" ? "exercise_max_time" : "exercise_max_reps",
        newValue: result.resultValue,
        previousValue: prevMax > 0 ? prevMax : null,
        exerciseId: result.exerciseId,
        exerciseName: {
          en: result.enName,
          fr: result.frName,
          de: result.deName,
          es: result.esName,
          ru: result.ruName,
          zh: result.zhName,
        },
        perSide: result.perSide,
      });
    }
  }

  return newRecords;
}

/**
 * Correct the value of one logged set, from the session page.
 *
 * Everything derived (records, the wall, work units, balance) reads `completed_exercises`, so it
 * follows the row. Two things are stored and are NOT touched: XP (`xpEarned`) and boss damage
 * (`boss_damage_log`), which were earned by what was done at the time. The one stored thing that
 * does have to follow is the session's `records_json`, re-decided for this movement by the same
 * `checkForNewRecords` the save path calls. An outing's sets are not editable: their value comes
 * from the trace. The value is clamped to the range the session itself allows.
 */
export async function correctLoggedSet(
  setId: number,
  value: number,
): Promise<"updated" | "refused"> {
  const [row] = await db
    .select({
      sessionId: completedExercises.sessionId,
      exerciseId: completedExercises.exerciseId,
      type: completedExercises.resultType,
      oldValue: completedExercises.resultValue,
      performedAt: completedExercises.performedAt,
      style: exercises.style,
      outing: completedQuest.outing,
      recordsJson: completedQuest.recordsJson,
    })
    .from(completedExercises)
    .innerJoin(exercises, eq(exercises.id, completedExercises.exerciseId))
    .innerJoin(completedQuest, eq(completedQuest.id, completedExercises.sessionId))
    .where(eq(completedExercises.id, setId));
  if (!row || row.outing !== null || row.style === NON_REP_STYLE) return "refused";

  const { min, max: ceiling } = targetRangeFor(row.type, row.style);
  const clamped = Math.min(ceiling, Math.max(min, Math.round(value)));
  // The stamp is what device sync reads to carry the correction (`0072`), so it goes first: a
  // value written without it would stay on this device for good.
  await transactionOrFallback(async (tx) => {
    await tx
      .update(completedQuest)
      .set({ setsEditedAt: nextEditStamp(completedQuest.setsEditedAt) })
      .where(eq(completedQuest.id, row.sessionId));
    await tx
      .update(completedExercises)
      .set({ resultValue: clamped })
      .where(eq(completedExercises.id, setId));
  });
  forgetEverEarned();
  await redecideAfterChange([
    {
      sessionId: row.sessionId,
      exerciseId: row.exerciseId,
      low: Math.min(row.oldValue, clamped),
      high: Math.max(row.oldValue, clamped),
    },
  ]);
  return "updated";
}

/** A movement of one saved session whose figures moved, somewhere between `low` and `high`. */
export type MovedMovement = { sessionId: number; exerciseId: number; low: number; high: number };

/**
 * The records a change of figures can have moved, decided again: the session's own entry for the
 * movement, and every later session judged against it. A later verdict can only have moved if
 * that session has a figure between the old one and the new one, so only those are asked again: a
 * correction from 362 s to 35 s gives a later 100 s its record back, and the reverse takes it
 * away. `correctLoggedSet` calls it for one set, `mergePeer` for the sets another device corrected.
 */
export async function redecideAfterChange(changes: readonly MovedMovement[]): Promise<void> {
  for (const { sessionId, exerciseId, low, high } of changes) {
    const [own] = await db
      .select({ performedAt: completedQuest.performedAt, recordsJson: completedQuest.recordsJson })
      .from(completedQuest)
      .where(eq(completedQuest.id, sessionId));
    if (!own) continue;
    const later = await sessionsWithMovement(
      exerciseId,
      ne(completedExercises.sessionId, sessionId),
      gt(completedQuest.performedAt, own.performedAt),
      between(completedExercises.resultValue, low, high),
    );
    for (const session of [{ id: sessionId, recordsJson: own.recordsJson }, ...later]) {
      await redecideMovementRecord(session.id, session.recordsJson, exerciseId);
    }
  }
  clearCached("quest:");
}

/** Every movement of `sessionIds`, its stored records decided again against what came before. */
export async function redecideSessions(sessionIds: readonly number[]): Promise<void> {
  if (sessionIds.length === 0) return;
  const movements = await db
    .selectDistinct({
      sessionId: completedExercises.sessionId,
      exerciseId: completedExercises.exerciseId,
    })
    .from(completedExercises)
    .where(inArray(completedExercises.sessionId, [...sessionIds]));
  for (const { sessionId, exerciseId } of movements) {
    // Read again each time: the previous movement just rewrote it.
    const [own] = await db
      .select({ recordsJson: completedQuest.recordsJson })
      .from(completedQuest)
      .where(eq(completedQuest.id, sessionId));
    await redecideMovementRecord(sessionId, own?.recordsJson ?? null, exerciseId);
  }
  clearCached("quest:");
}

/** The sessions with a set of `exerciseId` that also match `where`, with their stored records. */
function sessionsWithMovement(exerciseId: number, ...where: SQL[]) {
  return db
    .selectDistinct({ id: completedQuest.id, recordsJson: completedQuest.recordsJson })
    .from(completedExercises)
    .innerJoin(completedQuest, eq(completedQuest.id, completedExercises.sessionId))
    .where(and(eq(completedExercises.exerciseId, exerciseId), ...where));
}

/** One session's stored records for one movement, decided again against what came before it. */
async function redecideMovementRecord(
  sessionId: number,
  recordsJson: string | null,
  exerciseId: number,
): Promise<void> {
  const kept = parseRecords(recordsJson).filter((r) => r.e !== exerciseId);
  const fresh: StoredRecord[] = (await checkForNewRecords(sessionId, { earlierOnly: true }))
    .filter((r) => r.exerciseId === exerciseId)
    .map((r) => ({ t: r.recordType, e: exerciseId }));
  const records = [...kept, ...fresh];
  if (records.length > 0) await markSessionWithNewRecords(sessionId, records);
  // Nothing to clear when nothing was stored. A null under a raised flag is a row from before
  // 0051, whose badge may be for anything, and keeps it as that migration promised.
  else if (recordsJson !== null)
    await db
      .update(completedQuest)
      .set({ hasNewRecords: 0, recordsJson: null })
      .where(eq(completedQuest.id, sessionId));
}
