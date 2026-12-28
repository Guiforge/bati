import { and, count, desc, eq, gte, inArray, isNull, lt, ne, or, sql } from "drizzle-orm";
import type { Localized } from "@/src/i18n/deviceLanguage";
import { db, schema } from "./client";
import { isWorkout } from "./completed";
import { MUSCLE_LABELS } from "./labels";
import {
  isMovementPattern,
  PATTERN_LABELS,
  PULL_DEFICIT_RATIO,
  PULL_PATTERNS,
  PUSH_PATTERNS,
  WEAK_SHARE_OF_IDEAL,
} from "./patterns";
import { preferences } from "./preferences";
import { shortLivedQuery } from "./queryCache";
import { getEligibleQuestIds, questTrainingLevel } from "./quests";
import {
  type DifficultyCode,
  type MovementPattern,
  type MuscleCode,
  movementPatterns,
  muscleCodes,
} from "./schema";
import { toRepEquivalent } from "./workUnits";

const { completedQuest, completedExercises, exercises, exerciseMuscles, quests, questExercises } =
  schema;

export type BalancePeriod = "7d" | "30d" | "90d" | "all";

const PERIOD_DAYS: Record<Exclude<BalancePeriod, "all">, number> = {
  "7d": 7,
  "30d": 30,
  "90d": 90,
};

/** Start of the window, shared by both balance views so they can never drift apart. */
function periodStart(period: BalancePeriod, now = new Date()): Date {
  if (period === "all") return new Date(0); // Unix epoch
  return new Date(now.getTime() - PERIOD_DAYS[period] * 24 * 60 * 60 * 1000);
}

export type MuscleVolume = {
  muscle: MuscleCode;
  label: Localized;
  volume: number; // Total work units — seconds converted to rep-equivalents (./workUnits)
  percentage: number; // Percentage of total training
  sessionCount: number; // Number of sessions that included this muscle
};

export type MuscleBalance = {
  period: BalancePeriod;
  startDate: Date;
  endDate: Date;
  totalVolume: number;
  totalSessions: number;
  muscles: MuscleVolume[];
  weakAreas: MuscleCode[]; // Muscles below average
  strongAreas: MuscleCode[]; // Muscles above average
  /**
   * Results whose exercise carries no muscle tag — hero-authored movements where the hero left
   * the editor's fold closed. The join above is an inner one, so they are in no bar and in no
   * total. The card prints this rather than reporting a smaller number and looking confident
   * about it: a screen that cannot know must not assert.
   */
  unclassifiedResults: number;
};

/**
 * Calculate muscle balance based on workout history.
 * Returns volume per muscle group and identifies weak/strong areas.
 */
export function getMuscleBalance(period: BalancePeriod = "30d"): Promise<MuscleBalance> {
  // Dedupes the journal-open burst: the balance card and the suggested-quests pipeline
  // both run this 4-table join within the same mount.
  return shortLivedQuery(`muscleBalance:${period}`, () => computeMuscleBalance(period));
}

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: Muscle balance analysis requires aggregating and comparing multiple muscle groups
async function computeMuscleBalance(period: BalancePeriod = "30d"): Promise<MuscleBalance> {
  const endDate = new Date();
  const startDate = periodStart(period, endDate);

  // Get all completed exercises with their muscles in the time period
  const whereClause = period === "all" ? undefined : gte(completedQuest.performedAt, startDate);

  const rows = await db
    .select({
      sessionId: completedQuest.id,
      exerciseId: completedExercises.exerciseId,
      resultValue: completedExercises.resultValue,
      resultType: completedExercises.resultType,
      sides: completedExercises.sides,
      muscle: exerciseMuscles.muscle,
      performedAt: completedQuest.performedAt,
      style: exercises.style,
    })
    .from(completedQuest)
    .innerJoin(completedExercises, sql`${completedExercises.sessionId} = ${completedQuest.id}`)
    .innerJoin(exercises, sql`${exercises.id} = ${completedExercises.exerciseId}`)
    .innerJoin(exerciseMuscles, sql`${exerciseMuscles.exerciseId} = ${exercises.id}`)
    .where(whereClause)
    .orderBy(desc(completedQuest.performedAt));

  // The same window, over the results the join above cannot see: an exercise with no muscle row.
  const unclassified = await db
    .select({ n: count() })
    .from(completedQuest)
    .innerJoin(completedExercises, sql`${completedExercises.sessionId} = ${completedQuest.id}`)
    .innerJoin(exercises, sql`${exercises.id} = ${completedExercises.exerciseId}`)
    .leftJoin(exerciseMuscles, sql`${exerciseMuscles.exerciseId} = ${exercises.id}`)
    // `isWorkout` because an expedition carries no muscle rows on purpose (`drizzle/0041`), so
    // every walk fell into this count and reported the balance card a growing pile of work it
    // was not counting. It is right that it is not counted; it is wrong to call it unclassified.
    .where(and(whereClause, isNull(exerciseMuscles.muscle), isWorkout()));

  // Aggregate volume by muscle
  const muscleVolumes = new Map<MuscleCode, { volume: number; sessions: Set<number> }>();

  // Initialize all muscles with 0
  for (const muscle of muscleCodes) {
    muscleVolumes.set(muscle, { volume: 0, sessions: new Set() });
  }

  // Count unique sessions
  const allSessions = new Set<number>();

  for (const row of rows) {
    if (!row.muscle) continue;
    const muscle = row.muscle as MuscleCode;
    const data = muscleVolumes.get(muscle);
    if (data) {
      data.volume += toRepEquivalent(row.resultValue, row.resultType, row.style, row.sides);
      data.sessions.add(row.sessionId);
    }
    allSessions.add(row.sessionId);
  }

  // Calculate total volume and build result
  let totalVolume = 0;
  for (const [, data] of muscleVolumes) {
    totalVolume += data.volume;
  }

  const muscleResults: MuscleVolume[] = [];
  for (const muscle of muscleCodes) {
    const data = muscleVolumes.get(muscle);
    if (!data) continue;
    muscleResults.push({
      muscle,
      label: MUSCLE_LABELS[muscle],
      volume: data.volume,
      percentage: totalVolume > 0 ? (data.volume / totalVolume) * 100 : 0,
      sessionCount: data.sessions.size,
    });
  }

  // Sort by volume descending
  muscleResults.sort((a, b) => b.volume - a.volume);

  // Identify weak and strong areas
  // A balanced distribution would be ~16.7% per muscle (6 muscles)
  const idealPercentage = 100 / muscleCodes.length;
  const weakThreshold = idealPercentage * WEAK_SHARE_OF_IDEAL; // Less than 50% of ideal
  const strongThreshold = idealPercentage * 1.5; // More than 150% of ideal

  const weakAreas: MuscleCode[] = [];
  const strongAreas: MuscleCode[] = [];

  for (const m of muscleResults) {
    if (m.percentage < weakThreshold && totalVolume > 0) {
      weakAreas.push(m.muscle);
    } else if (m.percentage > strongThreshold && totalVolume > 0) {
      strongAreas.push(m.muscle);
    }
  }

  return {
    period,
    startDate,
    endDate,
    totalVolume,
    totalSessions: allSessions.size,
    muscles: muscleResults,
    weakAreas,
    strongAreas,
    unclassifiedResults: unclassified[0]?.n ?? 0,
  };
}

/**
 * The muscles worked since `from`, in `muscleCodes` order: the week's armour. A stretch forges
 * nothing, as on the quest screen (`questMuscles`).
 */
export async function getForgedMuscles(from: Date): Promise<MuscleCode[]> {
  const rows = await db
    .selectDistinct({ muscle: exerciseMuscles.muscle })
    .from(completedQuest)
    .innerJoin(completedExercises, eq(completedExercises.sessionId, completedQuest.id))
    .innerJoin(exercises, eq(exercises.id, completedExercises.exerciseId))
    .innerJoin(exerciseMuscles, eq(exerciseMuscles.exerciseId, exercises.id))
    .where(
      and(
        gte(completedQuest.performedAt, from),
        or(isNull(exercises.pattern), ne(exercises.pattern, "mobility")),
      ),
    );
  const forged = new Set(rows.map((row) => row.muscle));
  return muscleCodes.filter((code) => forged.has(code));
}

/** Sessions in thirty days before the balance is worth a verdict. */
export const MIN_BALANCE_SESSIONS = 3;

/**
 * The muscles the thirty days say are behind: the one answer the Journal's sentence, the Balance
 * page's list and the Home's offer all read. Below the session gate a share is one quest's shape,
 * so nothing is behind yet.
 */
export function behindMuscles(balance: MuscleBalance): MuscleCode[] {
  return balance.totalSessions < MIN_BALANCE_SESSIONS ? [] : balance.weakAreas;
}

/**
 * Muscles that are behind, per {@link behindMuscles}, most neglected first. Empty for a balanced
 * or too-new hero.
 */
export async function getSuggestedFocusAreas(limit = 2): Promise<MuscleCode[]> {
  // weakAreas follows `muscles`, biggest volume first.
  return [...behindMuscles(await getMuscleBalance("30d"))].reverse().slice(0, limit);
}

// ------------------------------------------------------------
// Movement-pattern balance
// ------------------------------------------------------------

export type PatternVolume = {
  pattern: MovementPattern;
  label: Localized;
  volume: number; // Same work units as MuscleVolume
  percentage: number;
};

export type PatternBalance = {
  period: BalancePeriod;
  totalVolume: number;
  patterns: PatternVolume[];
  pushVolume: number;
  pullVolume: number;
  /** Pull work units per unit of push. Null when the hero has pushed nothing. */
  pullPerPush: number | null;
};

/**
 * Volume per movement family — the balance the muscle taxonomy cannot express.
 *
 * The research is specific about why this view has to exist: pulling is the structural weak
 * point of training without equipment (§2, §10.2), because without a bar the vertical pull
 * nearly disappears, and the failure it produces is "your pulling volume is 4 sets vs 16
 * pushing" (§10.4). Muscles cannot say that — a row and a push-up both hit "arms".
 *
 * Its own query rather than a reuse of `computeMuscleBalance`'s rows: that one joins
 * `exercise_muscles`, so an exercise tagged with three muscles appears three times, and
 * summing its volume per pattern off those rows would triple-count it.
 *
 * Exercises with no pattern (user-authored content — the column is nullable on purpose) are
 * left out entirely rather than bucketed, so they dilute no percentage.
 */
export function getPatternBalance(period: BalancePeriod = "30d"): Promise<PatternBalance> {
  return shortLivedQuery(`patternBalance:${period}`, () => computePatternBalance(period));
}

async function computePatternBalance(period: BalancePeriod): Promise<PatternBalance> {
  const startDate = periodStart(period);

  const rows = await db
    .select({
      pattern: exercises.pattern,
      resultValue: completedExercises.resultValue,
      resultType: completedExercises.resultType,
      sides: completedExercises.sides,
      style: exercises.style,
    })
    .from(completedQuest)
    .innerJoin(completedExercises, eq(completedExercises.sessionId, completedQuest.id))
    .innerJoin(exercises, eq(exercises.id, completedExercises.exerciseId))
    .where(period === "all" ? undefined : gte(completedQuest.performedAt, startDate));

  const volumes = new Map<MovementPattern, number>();
  for (const pattern of movementPatterns) volumes.set(pattern, 0);

  let totalVolume = 0;
  for (const row of rows) {
    if (!isMovementPattern(row.pattern)) continue;
    const units = toRepEquivalent(row.resultValue, row.resultType, row.style, row.sides);
    volumes.set(row.pattern, (volumes.get(row.pattern) ?? 0) + units);
    totalVolume += units;
  }

  const sumOf = (family: readonly MovementPattern[]) =>
    family.reduce((acc, p) => acc + (volumes.get(p) ?? 0), 0);

  const pushVolume = sumOf(PUSH_PATTERNS);
  const pullVolume = sumOf(PULL_PATTERNS);

  const patterns: PatternVolume[] = movementPatterns
    .map((pattern) => ({
      pattern,
      label: PATTERN_LABELS[pattern],
      volume: volumes.get(pattern) ?? 0,
      percentage: totalVolume > 0 ? ((volumes.get(pattern) ?? 0) / totalVolume) * 100 : 0,
    }))
    .sort((a, b) => b.volume - a.volume);

  return {
    period,
    totalVolume,
    patterns,
    pushVolume,
    pullVolume,
    pullPerPush: pushVolume > 0 ? pullVolume / pushVolume : null,
  };
}

/** Enough push volume that the ratio means something — one warm-up's worth would not. */
const MIN_PUSH_VOLUME_TO_JUDGE = 100;

export function getPullDeficit(
  balance: PatternBalance,
): { pullVolume: number; pushVolume: number } | null {
  if (balance.pushVolume < MIN_PUSH_VOLUME_TO_JUDGE) return null;
  if (balance.pullPerPush == null || balance.pullPerPush >= PULL_DEFICIT_RATIO) return null;
  return { pullVolume: balance.pullVolume, pushVolume: balance.pushVolume };
}

export type SuggestedQuest = {
  id: number;
  enTitle: string;
  frTitle: string;
  deTitle: string;
  esTitle: string;
  ruTitle: string;
  zhTitle: string;
  matchingMuscles: MuscleCode[];
  matchScore: number; // Higher = better match for weak areas
};

/** Muscles worked during yesterday's sessions — used to demote, never to exclude. */
async function getMusclesTrainedYesterday(): Promise<Set<MuscleCode>> {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  start.setDate(start.getDate() - 1);

  const rows = await db
    .select({ muscle: exerciseMuscles.muscle })
    .from(completedQuest)
    .innerJoin(completedExercises, eq(completedExercises.sessionId, completedQuest.id))
    .innerJoin(exerciseMuscles, eq(exerciseMuscles.exerciseId, completedExercises.exerciseId))
    .where(and(gte(completedQuest.performedAt, start), lt(completedQuest.performedAt, end)));

  return new Set(rows.map((r) => r.muscle as MuscleCode));
}

/** When the hero last trained on each quest they have done, in epoch seconds. */
export async function getLastWorkoutByQuest(): Promise<Map<number | null, number>> {
  const rows = await db
    .select({
      questId: completedQuest.questId,
      lastAt: sql<number>`max(${completedQuest.performedAt})`,
    })
    .from(completedQuest)
    .where(isWorkout())
    .groupBy(completedQuest.questId);
  return new Map(rows.map((r) => [r.questId, Number(r.lastAt)]));
}

/** Quests written for an advanced hero, read on every slot and not only the weak-area ones. */
export async function getAdvancedQuestIds(): Promise<Set<number>> {
  const rows = await db
    .select({ questId: questExercises.questId, difficulty: exercises.difficulty })
    .from(questExercises)
    .innerJoin(exercises, eq(exercises.id, questExercises.exerciseId));
  const byQuest = new Map<number, DifficultyCode[]>();
  for (const row of rows) {
    byQuest.set(row.questId, [...(byQuest.get(row.questId) ?? []), row.difficulty]);
  }
  return new Set(
    [...byQuest].filter(([, d]) => questTrainingLevel(d) === "advanced").map(([id]) => id),
  );
}

/**
 * Get quests that focus on weak muscle areas.
 *
 * Ranked by how many weak-area muscles they target, then by rotation: 8 to 21 seeded quests tie on
 * that score, and breaking the tie by id put the same quest on Home night after night.
 */
export async function getSuggestedQuestsForWeakAreas(limit = 3): Promise<SuggestedQuest[]> {
  const focusAreas = await getSuggestedFocusAreas(3);

  if (focusAreas.length === 0) {
    return [];
  }

  // Get all quests with their exercises and muscles
  const rows = await db
    .select({
      questId: quests.id,
      enTitle: quests.enTitle,
      frTitle: quests.frTitle,
      deTitle: quests.deTitle,
      esTitle: quests.esTitle,
      ruTitle: quests.ruTitle,
      zhTitle: quests.zhTitle,
      muscle: exerciseMuscles.muscle,
    })
    .from(quests)
    .innerJoin(questExercises, eq(questExercises.questId, quests.id))
    .innerJoin(exercises, eq(exercises.id, questExercises.exerciseId))
    .innerJoin(exerciseMuscles, eq(exerciseMuscles.exerciseId, exercises.id))
    .where(inArray(exerciseMuscles.muscle, focusAreas));

  // Group by quest and count matching muscles
  const questMap = new Map<
    number,
    {
      enTitle: string;
      frTitle: string;
      deTitle: string;
      esTitle: string;
      ruTitle: string;
      zhTitle: string;
      muscles: Set<MuscleCode>;
    }
  >();

  for (const row of rows) {
    if (!questMap.has(row.questId)) {
      questMap.set(row.questId, {
        enTitle: row.enTitle,
        frTitle: row.frTitle,
        deTitle: row.deTitle,
        esTitle: row.esTitle,
        ruTitle: row.ruTitle,
        zhTitle: row.zhTitle,
        muscles: new Set(),
      });
    }
    const muscle = row.muscle as MuscleCode;
    if (focusAreas.includes(muscle)) {
      questMap.get(row.questId)?.muscles.add(muscle);
    }
  }

  // Build result and sort by match score
  const results: SuggestedQuest[] = [];
  for (const [id, data] of questMap) {
    results.push({
      id,
      enTitle: data.enTitle,
      frTitle: data.frTitle,
      deTitle: data.deTitle,
      esTitle: data.esTitle,
      ruTitle: data.ruTitle,
      zhTitle: data.zhTitle,
      matchingMuscles: [...data.muscles],
      matchScore: data.muscles.size,
    });
  }

  // Never suggest a quest the hero cannot actually train: no bar, no bar quest, and no
  // handstand push-ups for someone who just told us they are starting out.
  const eligible = await getEligibleQuestIds();
  const trainable = results.filter((r) => eligible.has(r.id));
  const pool = trainable.length > 0 ? trainable : results;

  // Muscles trained yesterday are demoted rather than excluded — the 48 h guidance is about
  // recovery, but a hard filter here could empty a list that is already down to weak areas.
  const restingMuscles = await getMusclesTrainedYesterday();
  const score = (r: SuggestedQuest) =>
    r.matchScore - r.matchingMuscles.filter((m) => restingMuscles.has(m)).length;

  const [lastWorkout, advanced, trainingLevel] = await Promise.all([
    getLastWorkoutByQuest(),
    getAdvancedQuestIds(),
    preferences.getTrainingLevel(),
  ]);
  // On a tie, an advanced quest the hero has never done waits behind the others, unless they said
  // they are advanced: "never done first" alone would walk everyone into the skill trials.
  const isLeap = (id: number) =>
    trainingLevel !== "advanced" && advanced.has(id) && !lastWorkout.has(id);
  pool.sort(
    (a, b) =>
      score(b) - score(a) ||
      Number(isLeap(a.id)) - Number(isLeap(b.id)) ||
      // Never done first, then the one left longest.
      (lastWorkout.get(a.id) ?? 0) - (lastWorkout.get(b.id) ?? 0) ||
      a.id - b.id,
  );

  return pool.slice(0, limit);
}
