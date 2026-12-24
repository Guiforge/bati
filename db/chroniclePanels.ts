import {
  and,
  asc,
  count,
  eq,
  inArray,
  isNotNull,
  isNull,
  max,
  ne,
  or,
  type SQL,
} from "drizzle-orm";
import { db, schema } from "./client";
import { isWorkout } from "./completed";
import type { MovementRef } from "./exercises";
import { type BossKill, periodWindow } from "./journal";
import { SEASON_DAYS, TARGET_STEP } from "./progress";
import { NON_REP_STYLE } from "./workUnits";

const { completedQuest, completedExercises, exercises } = schema;
const DAY_MS = 24 * 60 * 60 * 1000;

/** What the chronicle's panels tell, one fact each (`components/chronicle/`). */

export type ChronicleMonth = { start: Date; sessions: number };

/** The months from `since` to `to`, a month without a session kept in its place at zero. */
export function monthsBetween(sessions: readonly Date[], since: Date, to: Date): ChronicleMonth[] {
  const months: ChronicleMonth[] = [];
  for (let m = new Date(since.getFullYear(), since.getMonth(), 1); m <= to; ) {
    const next = new Date(m.getFullYear(), m.getMonth() + 1, 1);
    months.push({ start: m, sessions: sessions.filter((at) => at >= m && at < next).length });
    m = next;
  }
  return months;
}

/** The single best month, or null when two share the height: gold goes to one tower or to none. */
export function bestMonth(months: readonly ChronicleMonth[]): ChronicleMonth | null {
  const most = Math.max(...months.map((m) => m.sessions));
  const top = months.filter((m) => m.sessions === most);
  return top.length === 1 ? (top[0] ?? null) : null;
}

/** The tower Tiggy sits on: the highest, and the latest of them when several are. */
export function catMonth(months: readonly ChronicleMonth[]): ChronicleMonth | undefined {
  const most = Math.max(...months.map((m) => m.sessions));
  return months.findLast((m) => m.sessions === most);
}

export type ChronicleKill = Pick<BossKill, "adventureId" | "title" | "imagePath"> & {
  /** Rematches included. */
  times: number;
};

/** One portrait per boss, the latest victory first, under the name it last fell with. */
export function killsByBoss(kills: readonly BossKill[]): ChronicleKill[] {
  const byBoss = new Map<number, ChronicleKill>();
  for (const { adventureId, title, imagePath } of kills) {
    const seen = byBoss.get(adventureId);
    if (seen) seen.times++;
    else byBoss.set(adventureId, { adventureId, title, imagePath, times: 1 });
  }
  return [...byBoss.values()];
}

export type ChronicleExercise = {
  exercise: MovementRef;
  unit: keyof typeof TARGET_STEP;
  from: number;
  to: number;
  perSide: boolean;
};

/** Fewer sessions than this and the start and the end are the same few evenings. */
const MIN_SESSIONS = 6;
/** The start is the best of the first few: a target lowered to 1 on day one is not where the hero was. */
const FIRST_SESSIONS = 3;

type Practice = Omit<ChronicleExercise, "from" | "to"> & { sessions: { at: Date; best: number }[] };

/** The sets a practice is made of: a workout Bati measured, never an outing. */
const practised = (window: SQL | undefined) =>
  and(
    window,
    isWorkout(),
    ne(exercises.style, NON_REP_STYLE),
    isNotNull(completedExercises.resultValue),
  );

/** Each movement's best of each session in the window, oldest first, a unit apart from the other. */
export async function readPractices(window: SQL | undefined): Promise<Practice[]> {
  const rows = await db
    .select({
      id: exercises.id,
      type: completedExercises.resultType,
      best: max(completedExercises.resultValue),
      sides: max(completedExercises.sides),
      at: completedQuest.performedAt,
    })
    .from(completedExercises)
    .innerJoin(completedQuest, eq(completedQuest.id, completedExercises.sessionId))
    .innerJoin(exercises, eq(exercises.id, completedExercises.exerciseId))
    .where(practised(window))
    .groupBy(exercises.id, completedExercises.resultType, completedQuest.id)
    .orderBy(asc(completedQuest.performedAt), asc(completedQuest.id));

  // Apart, once per movement: a hero's own photo is held in `imagePath`, some 55 KB of text.
  const refs = await db
    .select({
      id: exercises.id,
      enName: exercises.enName,
      frName: exercises.frName,
      deName: exercises.deName,
      esName: exercises.esName,
      ruName: exercises.ruName,
      zhName: exercises.zhName,
      imagePath: exercises.imagePath,
    })
    .from(exercises)
    .where(inArray(exercises.id, [...new Set(rows.map((row) => row.id))]));
  const refById = new Map(refs.map((ref) => [ref.id, ref]));

  const practices = new Map<string, Practice>();
  for (const { id, type, best, sides, at } of rows) {
    const exercise = refById.get(id);
    if (!exercise) continue;
    // Null is a row from before the column: reps, as `toRepEquivalent` reads it.
    const unit = type ?? "reps";
    const key = `${id}:${unit}`;
    const practice = practices.get(key) ?? { exercise, unit, perSide: false, sessions: [] };
    practice.sessions.push({ at, best: best ?? 0 });
    practice.perSide ||= sides === 2;
    practices.set(key, practice);
  }
  return [...practices.values()];
}

/** The best of the first few sessions: where the hero was. */
export const startOf = ({ sessions }: Practice) =>
  Math.max(...sessions.slice(0, FIRST_SESSIONS).map((s) => s.best));
/** Reached twice: a stopwatch left running once is not a result. */
const secondBest = (sessions: Practice["sessions"]) =>
  sessions.map((s) => s.best).sort((a, b) => b - a)[1] ?? 0;
const stepsOf = ({ unit, from, to }: ChronicleExercise) => (to - from) / TARGET_STEP[unit];

/**
 * The movement that gained the most over the window, in steps of the progression (a rep, or five
 * seconds) and not in percent, where one rep to three would beat everything. Within a step of the
 * best gain, the steepest climb wins, then the most practised. Null when nothing gained a step.
 */
export async function exerciseOfTheYear(from: Date, to: Date): Promise<ChronicleExercise | null> {
  const gained = (await readPractices(periodWindow(from, to)))
    .filter((p) => p.sessions.length >= MIN_SESSIONS)
    .map(({ sessions, ...practice }) => ({
      ...practice,
      from: startOf({ ...practice, sessions }),
      to: secondBest(sessions),
      count: sessions.length,
    }))
    .filter((p) => stepsOf(p) >= 1);
  const most = Math.max(...gained.map(stepsOf));
  const [winner] = gained
    .filter((p) => stepsOf(p) >= most - 1)
    .sort((a, b) => b.to / b.from - a.to / a.from || b.count - a.count);
  if (!winner) return null;
  const { count: _, ...rest } = winner;
  return rest;
}

/** Strength up to `now`: no yoga and no mobility. */
const strength = (now: Date) =>
  and(
    periodWindow(null, now),
    ne(exercises.style, "yoga"),
    or(isNull(exercises.pattern), ne(exercises.pattern, "mobility")),
  );

/** The hero's last strength session, in ms: where "lately" ends, so a break takes nothing away. */
export async function lastStrengthAt(now: Date): Promise<number | null> {
  const [row] = await db
    .select({ at: max(completedQuest.performedAt) })
    .from(completedExercises)
    .innerJoin(completedQuest, eq(completedQuest.id, completedExercises.sessionId))
    .innerJoin(exercises, eq(exercises.id, completedExercises.exerciseId))
    .where(practised(strength(now)));
  return row?.at?.getTime() ?? null;
}

/** A gain worth a tile: a tenth at least, and two reps or five seconds. */
const MIN_GAIN = { reps: 2, time: 5 } as const;
const TILES = 3;
/** Past this many sessions and outings, a hero is not starting, whatever they trained. */
const BEGINNER_SESSIONS = 2 * MIN_SESSIONS;

/**
 * The Journal's "you progressed", over the whole journal: from the first sessions to the second
 * best of the `SEASON_DAYS` ending at the last strength session, not at today nor at a walk, so a
 * break takes nothing away. Stricter than the chronicle's rule: no yoga and no mobility either.
 *
 * `firsts` is what a beginner gets instead, while no movement has `MIN_SESSIONS`: the first result
 * of the first movements trained (`from` and `to` are both it).
 */
export async function gainsSinceStart(
  now: Date,
): Promise<{ gains: ChronicleExercise[]; firsts: ChronicleExercise[] }> {
  const [practices, [all], lastTrained] = await Promise.all([
    readPractices(strength(now)),
    db.select({ sessions: count() }).from(completedQuest).where(periodWindow(null, now)),
    lastStrengthAt(now),
  ]);

  if (
    (all?.sessions ?? 0) < BEGINNER_SESSIONS &&
    practices.every((p) => p.sessions.length < MIN_SESSIONS)
  ) {
    const firsts = practices.slice(0, TILES).map(({ sessions, ...practice }) => {
      const first = sessions[0]?.best ?? 0;
      return { ...practice, from: first, to: first };
    });
    return { gains: [], firsts };
  }

  const seasonStart = (lastTrained ?? 0) - SEASON_DAYS * DAY_MS;
  const gains = practices
    .filter((p) => p.sessions.length >= MIN_SESSIONS)
    .map((p) => {
      const { sessions, ...practice } = p;
      const season = sessions.filter((s) => s.at.getTime() >= seasonStart);
      return { ...practice, from: startOf(p), to: secondBest(season) };
    })
    .filter((g) => g.to - g.from >= MIN_GAIN[g.unit] && (g.to - g.from) * 10 >= g.from)
    .sort((a, b) => stepsOf(b) - stepsOf(a) || b.to / b.from - a.to / a.from)
    .slice(0, TILES);
  return { gains, firsts: [] };
}
