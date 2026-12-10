import { estimateQuestSeconds } from "@/db/estimate";
import type { Exercise } from "@/db/exercises";
import { ADMIN_CREATOR, type EquipmentCode, type QuestTargetType } from "@/db/schema";
import { DEFAULT_TARGET_VALUE } from "@/db/targets";
import { NON_REP_STYLE } from "@/db/workUnits";

/**
 * "Surprise me": a workout dealt from the catalogue, filtered by the time the hero has and
 * the kit in the room.
 *
 * A pure module on purpose: the dealing is the part that has to be right, and it is the part
 * a screen cannot test. The screen only asks, saves the answer as a hero quest, and opens it.
 *
 * The filters are the ones the rest of the app already applies, read here rather than
 * re-decided: the equipment the hero owns (`getOwnedEquipment`, null until the question was
 * answered), the movements set aside (painful ones ride in that list with reason "pain", so
 * the one exclusion covers both), and the strict-substitute rule's seed-only line — a movement
 * the hero wrote is theirs to put in a quest, not ours to deal them (`setAsideReplacement`
 * draws the same line). An outing is never a station, and a retired row is never dealt.
 *
 * The clock is `estimateQuestSeconds`, the same estimate the gallery prices a quest with, so
 * "15 minutes" deals a workout the gallery would price at 15 minutes. Three rounds first,
 * then two, then one: a short workout with rounds beats a long list done once.
 */

export type RandomWorkoutOptions = {
  /** Minutes the hero has, wall to wall including rests. */
  minutesAvailable: number;
  /** Equipment the hero owns; null when the question was never asked — everything is allowed. */
  owned: ReadonlySet<EquipmentCode> | null;
  /** Movements never served: set aside, and painful ones with them. */
  excludedIds: ReadonlySet<number>;
  /** Seed for the shuffle: the same seed over the same catalogue deals the same workout. */
  seed: number;
};

export type GeneratedSlot = {
  exercise: Exercise;
  type: QuestTargetType;
  value: number;
};

export type GeneratedWorkout = {
  slots: GeneratedSlot[];
  rounds: number;
  restSeconds: number;
  roundRestSeconds: number;
  estimatedSeconds: number;
};

/** A quest the hero builds holds four to six movements; a dealt one holds no more. */
export const RANDOM_WORKOUT_MAX_MOVEMENTS = 6;
/** The rest the editor starts a quest at (`DEFAULT_REST` in the quest editor). */
export const RANDOM_WORKOUT_REST_SECONDS = 30;
/** The time choices the sheet offers, in minutes. */
export const RANDOM_WORKOUT_MINUTES = [10, 15, 20, 30] as const;

/** Rounds tried in order: depth first, then breadth. */
const ROUNDS_TO_TRY = [3, 2, 1] as const;

/**
 * mulberry32: a small seeded generator, so a test deals the same workout twice and the app
 * deals a different one each tap. `Math.random` would make the dealing untestable; the
 * catalogue shuffle is the only randomness here, and it stays inside this module.
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The target the editor starts a slot at: the movement's own unit, its default number. */
function slotFor(exercise: Exercise): GeneratedSlot {
  const type = exercise.measure ?? "reps";
  return { exercise, type, value: DEFAULT_TARGET_VALUE[type] };
}

function isEligible(
  exercise: Exercise,
  owned: ReadonlySet<EquipmentCode> | null,
  excludedIds: ReadonlySet<number>,
): boolean {
  if (exercise.retiredAt !== null) return false;
  if (exercise.style === NON_REP_STYLE) return false;
  if (exercise.creator !== ADMIN_CREATOR) return false;
  if (excludedIds.has(exercise.id)) return false;
  // Unasked (`null`) means everything is allowed: a kitchen table is not fitness gear, and
  // the hero is the only one who knows what is in the room (`rankSwapCandidates`).
  if (owned !== null && exercise.equipment !== "none" && !owned.has(exercise.equipment)) {
    return false;
  }
  return true;
}

function estimateSeconds(slots: GeneratedSlot[], rounds: number): number {
  return estimateQuestSeconds({
    rounds,
    restSeconds: RANDOM_WORKOUT_REST_SECONDS,
    roundRestSeconds: RANDOM_WORKOUT_REST_SECONDS,
    exercises: slots.map((s) => ({
      exercise: s.exercise,
      target: { type: s.type, value: s.value },
    })),
  });
}

/**
 * One pass over the shuffled pool at `rounds`, taking movements while the estimate still fits
 * the budget. The first movement that would overflow ends the pass rather than being skipped
 * for a cheaper one later: skipping would deal a workout whose shape depends on catalogue
 * order after the shuffle, and the shuffle already decided the order.
 */
function tryBuild(pool: Exercise[], rounds: number, budgetSeconds: number): GeneratedSlot[] {
  const slots: GeneratedSlot[] = [];
  for (const exercise of pool) {
    if (slots.length >= RANDOM_WORKOUT_MAX_MOVEMENTS) break;
    const slot = slotFor(exercise);
    if (estimateSeconds([...slots, slot], rounds) > budgetSeconds) break;
    slots.push(slot);
  }
  return slots;
}

/**
 * A workout that fits `minutesAvailable`, or null when nothing can: no eligible movement at
 * all, or even the shortest single movement at one round overflows the time given. Null is
 * the sheet's "nothing fits" message, not a workout dealt over budget.
 */
export function generateRandomWorkout(
  exercises: Exercise[],
  options: RandomWorkoutOptions,
): GeneratedWorkout | null {
  const budgetSeconds = Math.max(0, Math.floor(options.minutesAvailable * 60));
  const pool = exercises.filter((e) => isEligible(e, options.owned, options.excludedIds));
  if (pool.length === 0) return null;

  const rng = mulberry32(options.seed);
  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const a = shuffled[i];
    const b = shuffled[j];
    if (a === undefined || b === undefined) continue;
    shuffled[i] = b;
    shuffled[j] = a;
  }

  for (const rounds of ROUNDS_TO_TRY) {
    const slots = tryBuild(shuffled, rounds, budgetSeconds);
    if (slots.length === 0) continue;
    return {
      slots,
      rounds,
      restSeconds: RANDOM_WORKOUT_REST_SECONDS,
      roundRestSeconds: RANDOM_WORKOUT_REST_SECONDS,
      estimatedSeconds: estimateSeconds(slots, rounds),
    };
  }
  return null;
}
