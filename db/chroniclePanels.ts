import { and, asc, eq, isNotNull, max, ne } from "drizzle-orm";
import { db, schema } from "./client";
import { isWorkout } from "./completed";
import type { MovementRef } from "./exercises";
import { type BossKill, periodWindow } from "./journal";
import { TARGET_STEP } from "./progress";
import { NON_REP_STYLE } from "./workUnits";

const { completedQuest, completedExercises, exercises } = schema;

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

type Practice = Omit<ChronicleExercise, "from" | "to"> & { bests: number[] };

const progressOf = ({ bests, ...practice }: Practice) => {
  const from = Math.max(...bests.slice(0, FIRST_SESSIONS));
  // Reached twice: a stopwatch left running once is not a result.
  const to = [...bests].sort((a, b) => b - a)[1] ?? 0;
  return {
    ...practice,
    from,
    to,
    steps: (to - from) / TARGET_STEP[practice.unit],
    sessions: bests.length,
  };
};

/**
 * The movement that gained the most over the window, in steps of the progression (a rep, or five
 * seconds) and not in percent, where one rep to three would beat everything. Within a step of the
 * best gain, the steepest climb wins, then the most practised. Null when nothing gained a step.
 */
export async function exerciseOfTheYear(from: Date, to: Date): Promise<ChronicleExercise | null> {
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
      type: completedExercises.resultType,
      best: max(completedExercises.resultValue),
      sides: max(completedExercises.sides),
    })
    .from(completedExercises)
    .innerJoin(completedQuest, eq(completedQuest.id, completedExercises.sessionId))
    .innerJoin(exercises, eq(exercises.id, completedExercises.exerciseId))
    .where(
      and(
        periodWindow(from, to),
        isWorkout(),
        ne(exercises.style, NON_REP_STYLE),
        isNotNull(completedExercises.resultValue),
      ),
    )
    .groupBy(exercises.id, completedExercises.resultType, completedQuest.id)
    .orderBy(asc(completedQuest.performedAt), asc(completedQuest.id));

  const practices = new Map<string, Practice>();
  for (const { type, best, sides, ...exercise } of rows) {
    // Null is a row from before the column: reps, as `toRepEquivalent` reads it.
    const unit = type ?? "reps";
    const key = `${exercise.id}:${unit}`;
    const practice = practices.get(key) ?? { exercise, unit, perSide: false, bests: [] };
    practice.bests.push(best ?? 0);
    practice.perSide ||= sides === 2;
    practices.set(key, practice);
  }

  const gained = [...practices.values()]
    .filter((p) => p.bests.length >= MIN_SESSIONS)
    .map(progressOf)
    .filter((p) => p.steps >= 1);
  const most = Math.max(...gained.map((p) => p.steps));
  const [winner] = gained
    .filter((p) => p.steps >= most - 1)
    .sort((a, b) => b.to / b.from - a.to / a.from || b.sessions - a.sessions);
  if (!winner) return null;
  const { steps: _, sessions: __, ...rest } = winner;
  return rest;
}
