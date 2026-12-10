import { dayKey } from "./dates";
import { getPreference, setPreference } from "./preferences";

/**
 * The morning check-in: how the hero slept, and how sore they are. Two questions, asked on
 * Home, that move tonight's targets one step (`recoveryStep`).
 *
 * Stored the way the app already stores user state: one JSON preference, `recoveryCheckIn`,
 * holding today's answers only. Device-local (`DEVICE_LOCAL_PREFERENCES`): last night's sleep
 * is this phone's morning, and a restore must not answer tomorrow's question with yesterday's
 * night. No migration: a preference needs none.
 *
 * The check-in is a question, not a requirement: no answer is no adjustment, and the card
 * shows all day until it is answered — the question is about last night, and the answer is
 * useful any time before tonight's session, not only before noon.
 */

/** The one preference key. */
export const RECOVERY_KEY = "recoveryCheckIn";

/** Under this many hours of sleep, tonight eases one step. */
export const SLEEP_SHORT_HOURS = 6;
/** At this many hours with no soreness at all, tonight pushes one step. */
export const SLEEP_LONG_HOURS = 8;
/** At this soreness, tonight eases one step. */
export const SORENESS_HIGH = 2;
/** Soreness is a 0-3 scale: none, a little, sore, very sore. */
export const SORENESS_MAX = 3;
/** The sleep stepper moves in half hours, and nobody sleeps more than this. */
export const SLEEP_STEP_HOURS = 0.5;
export const SLEEP_MAX_HOURS = 12;

export type RecoveryCheckIn = {
  /** The day the answers are about, `yyyy-MM-dd` in the hero's timezone (`dayKey`). */
  date: string;
  /** Hours slept, in half hours. */
  sleepHours: number;
  /** Soreness, 0-3. */
  soreness: number;
};

export type RecoveryStep = -1 | 0 | 1;

/**
 * What today's check-in does to tonight's target, in steps of the progression's own step:
 * a short night lowers one, sore legs lower one, a long night with no soreness raises one,
 * and the total is clamped to one step either way — a short night and sore legs are one bad
 * night, not two. No check-in is no adjustment.
 */
export function recoveryStep(checkIn: RecoveryCheckIn | null): RecoveryStep {
  if (checkIn == null) return 0;
  const down =
    (checkIn.sleepHours < SLEEP_SHORT_HOURS ? 1 : 0) + (checkIn.soreness >= SORENESS_HIGH ? 1 : 0);
  if (down > 0) return -1;
  if (checkIn.sleepHours >= SLEEP_LONG_HOURS && checkIn.soreness === 0) return 1;
  return 0;
}

/** Read a stored check-in back, or null when the text is not one: a corrupt row answers nothing. */
export function parseRecoveryCheckIn(raw: string | null): RecoveryCheckIn | null {
  if (raw == null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;
  const { date, sleepHours, soreness, ...rest } = parsed as Record<string, unknown>;
  if (Object.keys(rest).length > 0) return null;
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  if (
    typeof sleepHours !== "number" ||
    !Number.isFinite(sleepHours) ||
    sleepHours < 0 ||
    sleepHours > SLEEP_MAX_HOURS ||
    sleepHours % SLEEP_STEP_HOURS !== 0
  ) {
    return null;
  }
  if (
    typeof soreness !== "number" ||
    !Number.isInteger(soreness) ||
    soreness < 0 ||
    soreness > SORENESS_MAX
  ) {
    return null;
  }
  return { date, sleepHours, soreness };
}

/** Today's check-in, or null when the hero has not answered today. */
export async function getRecoveryCheckIn(now: Date): Promise<RecoveryCheckIn | null> {
  const stored = parseRecoveryCheckIn(await getPreference(RECOVERY_KEY));
  return stored != null && stored.date === dayKey(now) ? stored : null;
}

/** Save (or overwrite) today's check-in. Returns what was stored. */
export async function saveRecoveryCheckIn(
  input: { sleepHours: number; soreness: number },
  now: Date,
): Promise<RecoveryCheckIn> {
  const checkIn: RecoveryCheckIn = { date: dayKey(now), ...input };
  // The parser is the validator: what cannot be read back is not stored.
  if (parseRecoveryCheckIn(JSON.stringify(checkIn)) == null) {
    throw new Error("A check-in needs 0-12 hours of sleep and soreness 0-3");
  }
  await setPreference(RECOVERY_KEY, JSON.stringify(checkIn));
  return checkIn;
}

/** Tonight's adjustment from today's check-in, or 0 when there is none. */
export async function getRecoveryStep(now: Date): Promise<RecoveryStep> {
  return recoveryStep(await getRecoveryCheckIn(now));
}
