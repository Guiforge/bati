import type { QuestTargetType } from "./schema";
import { TARGET_STEP } from "./targets";

/**
 * The deload week: every 4th week of training, or a movement stalled on its last three
 * sessions, the suggested load drops by about 40%. Not a punishment and not a rest week:
 * the hero still trains, on lighter numbers, and the next week is back to the progression.
 *
 * Back, not down: the deloaded number is what the hero is asked, and the number it was cut
 * from is carried as the slot's `prescribed` (`deloadCut`), the same split a hero-lowered
 * target uses (`0070`). The next session anchors on the prescribed value, and the deloaded
 * sets read as neutral — a careful week is neither a failure nor a step earned — so the
 * progression resumes where it left off instead of ratcheting down a step every four weeks.
 *
 * Pure: no database, no client. The week is counted from the first workout
 * (`getFirstWorkoutAt` in `db/completed.ts`), and the stall is read from the movement's own
 * recent window (`missedStreak` in `db/progress.ts`), so a restore or a new phone counts the
 * same weeks. Nothing is stored: no migration, no preference.
 *
 * This is not the light week (`db/lightWeek.ts`): that one is opt-in, offered after two
 * under-target sessions or five busy weeks, and takes one round off. The deload is
 * automatic, and lightens the load itself — the number per set — by about 40%.
 */

/** The load a deload week asks, as a share of the target the progression would have asked. */
export const DELOAD_FACTOR = 0.6;
/** Every this-many weeks of training is a deload week. */
export const DELOAD_EVERY_WEEKS = 4;

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Which week of training `now` sits in, counting seven-day weeks from the first workout.
 * Week 1 is the first seven days. A first workout in the future is bad data, not a deload:
 * it reads as week 1.
 */
export function trainingWeekNumber(firstAtMs: number, nowMs: number): number {
  return Math.max(1, Math.floor((nowMs - firstAtMs) / WEEK_MS) + 1);
}

/** Whether `now` sits in a deload week: week 4, 8, 12, ... No first workout is no deload. */
export function isDeloadWeek(firstAtMs: number | null, nowMs: number): boolean {
  if (firstAtMs == null) return false;
  return trainingWeekNumber(firstAtMs, nowMs) % DELOAD_EVERY_WEEKS === 0;
}

/**
 * The target a deload week asks: the progression's number times 0.6, rounded to the step
 * grid — whole reps, five seconds for a hold — never below one step itself.
 */
export function deloadValue(value: number, type: QuestTargetType): number {
  const unit = type === "time" ? "time" : "reps";
  const scaled = value * DELOAD_FACTOR;
  return unit === "time"
    ? Math.max(TARGET_STEP.time, Math.round(scaled / TARGET_STEP.time) * TARGET_STEP.time)
    : Math.max(TARGET_STEP.reps, Math.round(scaled));
}

/**
 * The deload cut, and what it was cut from. `preDeload` is the anchor the next session
 * resumes on (`prescribed` on the slot): present only when the cut actually lowered the
 * number, so a target already at the floor carries no prescribed of its own.
 */
export function deloadCut(
  value: number,
  type: QuestTargetType,
): { value: number; preDeload?: number } {
  const cut = deloadValue(value, type);
  return cut === value ? { value } : { value: cut, preDeload: value };
}
