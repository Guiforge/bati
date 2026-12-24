import { and, asc, eq, gt, inArray } from "drizzle-orm";
import { lastStrengthAt, readPractices, startOf } from "./chroniclePanels";
import { db, schema } from "./client";
import { periodWindow } from "./journal";
import {
  getExerciseHistory,
  getExerciseSessionBests,
  getLastHits,
  ghostKey,
  type SessionBestPoint,
} from "./personalRecords";
import { beatInputOf, isOldRecord, SEASON_DAYS } from "./progress";
import type { QuestTargetType } from "./schema";

const { completedExercises, exercises } = schema;
const DAY_MS = 24 * 60 * 60 * 1000;
/** As many sessions as the start is read from, plus one: below that there is nothing to compare. */
const MIN_COMPARED = 4;
const LAST_SESSIONS = 3;

/** One movement in one unit, as its sheet says it. Reps and seconds are never mixed. */
export type MovementUnit = {
  type: QuestTargetType;
  /** Every session's best set, oldest first. */
  points: SessionBestPoint[];
  /** The standing record, the number the wall and the set read. */
  record: number;
  /** The last session that reached it, and how many ever did. */
  lastHit: Date;
  hits: number;
  /** An old record not matched this season (`isOldRecord`). */
  held: boolean;
  /** Where the hero started, the Journal's own rule. Null with too few sessions to compare. */
  start: number | null;
  /** The best of the `SEASON_DAYS` ending at the hero's last session. */
  recent: number | null;
  /** Where the chart's windows end: the last strength session, or this movement's if later. */
  anchor: Date;
  /** The last sessions with every set, newest first. */
  last: { sessionId: number; at: Date; sets: number[] }[];
};

/** One unit of the sheet, null when the movement was never logged in it. */
async function readUnit(
  exerciseId: number,
  type: QuestTargetType,
  {
    history,
    practices,
    strengthAt,
    now,
  }: {
    history: Awaited<ReturnType<typeof getExerciseHistory>>;
    practices: Awaited<ReturnType<typeof readPractices>>;
    strengthAt: number | null;
    now: Date;
  },
): Promise<MovementUnit | null> {
  const ghost = history.get(ghostKey(exerciseId, type));
  if (!ghost) return null;
  const points = await getExerciseSessionBests(exerciseId, type);
  const newest = points.slice(-LAST_SESSIONS).reverse();
  const latest = newest[0];
  if (!latest) return null;
  const sets = await db
    .select({ sessionId: completedExercises.sessionId, value: completedExercises.resultValue })
    .from(completedExercises)
    .where(
      and(
        eq(completedExercises.exerciseId, exerciseId),
        eq(completedExercises.resultType, type),
        gt(completedExercises.resultValue, 0),
        inArray(
          completedExercises.sessionId,
          newest.map((p) => p.sessionId),
        ),
      ),
    )
    .orderBy(
      asc(completedExercises.roundIndex),
      asc(completedExercises.sortOrder),
      asc(completedExercises.id),
    );

  const practice = practices.find((p) => p.unit === type);
  const compared = practice && practice.sessions.length >= MIN_COMPARED ? practice : null;
  const anchor = Math.max(strengthAt ?? 0, latest.at.getTime());
  const seasonStart = (strengthAt ?? anchor) - SEASON_DAYS * DAY_MS;
  // Read off the dots, so the record, the chart and "lately" agree, typed sets included.
  const season =
    points.length >= MIN_COMPARED ? points.filter((p) => p.at.getTime() >= seasonStart) : [];
  const hits = await getLastHits([{ exerciseId, type, best: ghost.best }]);

  return {
    type,
    points,
    record: ghost.best,
    lastHit: hits.get(ghostKey(exerciseId, type))?.at ?? latest.at,
    hits: points.filter((p) => p.best >= ghost.best).length,
    held: isOldRecord(beatInputOf(ghost), now),
    start: compared ? startOf(compared) : null,
    recent: season.length > 0 ? Math.max(...season.map((p) => p.best)) : null,
    anchor: new Date(anchor),
    last: newest.map((p) => ({
      sessionId: p.sessionId,
      at: p.at,
      sets: sets.flatMap((s) => (s.sessionId === p.sessionId && s.value !== null ? [s.value] : [])),
    })),
  };
}

/** A movement's sheet, one entry per unit it was logged in, the last trained first. */
export async function getMovementSheet(exerciseId: number, now: Date): Promise<MovementUnit[]> {
  const [history, practices, strengthAt] = await Promise.all([
    getExerciseHistory([exerciseId]),
    readPractices(and(periodWindow(null, now), eq(exercises.id, exerciseId))),
    lastStrengthAt(now),
  ]);

  const read = { history, practices, strengthAt, now };
  const units = await Promise.all(
    (["reps", "time"] as const).map((type) => readUnit(exerciseId, type, read)),
  );

  return units
    .filter((u): u is MovementUnit => u !== null)
    .sort((a, b) => (b.last[0]?.at.getTime() ?? 0) - (a.last[0]?.at.getTime() ?? 0));
}

/**
 * The chart's window of `days` (null: all of it) ending at `anchor`. The record staircase is read
 * over the whole history before the window cuts it, so it starts at the record that stood then.
 */
export function chartWindow(
  points: readonly SessionBestPoint[],
  anchor: Date,
  days: number | null,
) {
  const cut = days === null ? Number.NEGATIVE_INFINITY : anchor.getTime() - days * DAY_MS;
  const dots = points.filter((p) => p.at.getTime() >= cut);
  const before = points.filter((p) => p.at.getTime() < cut).map((p) => p.best);
  const standing = before.length > 0 ? Math.max(...before) : (dots[0]?.best ?? 0);
  const rises: SessionBestPoint[] = [];
  let record = standing;
  for (const dot of dots) {
    if (dot.best > record) {
      record = dot.best;
      rises.push(dot);
    }
  }
  const first = points[0]?.at.getTime() ?? anchor.getTime();
  return { from: new Date(Math.max(cut, first)), to: anchor, dots, standing, rises };
}
