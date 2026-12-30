import type { QuestTargetType } from "@/db/schema";

/** The movements that put the head under the heart (seed `enName`). */
export const UPSIDE_DOWN: ReadonlySet<string> = new Set([
  "Wall Handstand",
  "Free Handstand",
  "Handstand Push-Up",
  "Elevated Pike Push-Up",
  "Negative Handstand Push-Up",
  "Weight-Shift Handstand",
  "Fingertip Handstand",
  "One-Arm Handstand",
]);

/** The time to put the hands down and kick up, before the clock of an upside-down hold starts. */
export const KICK_UP_SECONDS = 5;

type Slot = { exercise: { enName: string }; target: { type: QuestTargetType } };

/** The seconds a set waits before its clock counts. Never part of the hold, nor of a record. */
export const kickUpSeconds = (slot: Slot | undefined): number =>
  slot?.target.type === "time" && UPSIDE_DOWN.has(slot.exercise.enName) ? KICK_UP_SECONDS : 0;
