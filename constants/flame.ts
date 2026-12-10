/**
 * Days of lit flame (pardon included) that make it Eternal: `getFlameLevel` 5, and the rare coat.
 * They are lit days, not calendar days: a flame that slept between two of them still counts both
 * (see `FLAME_DORMANT_DAYS`), so the Eternal can stretch over more than a hundred days.
 */
export const ETERNAL_FLAME_DAYS = 100;

/**
 * Days the flame may stay out, with no session on any of them, before its count is wiped. Until
 * then the count sleeps ("en veille") and the next lit day carries on from it. Any session that
 * counts resets the clock, lit or not.
 */
export const FLAME_DORMANT_DAYS = 56;

/**
 * The first day a gap in the flame may be bridged: a gap is only bridged when the day that
 * relights it falls after this date. Every gap closed before it stays a break, so no past
 * `current` or `best` moves and an update unlocks no burst of achievements (and the golden hero,
 * whose clock is frozen in March, does not move).
 *
 * Fixed at the v2.13.0 tag, the release that shipped the sleeping flame. Never move it: earlier
 * rewrites the past of heroes who updated that day, later turns gaps they already saw bridged
 * back into breaks.
 */
export const FLAME_PIVOT = new Date(2026, 9, 21);

/**
 * The freeze: a repair for a stretch of days already past, when a hero could not declare a
 * pause in advance (ill, injured, life in the way). A pause is prospective and removes days
 * from the timeline before they happen; a freeze is retroactive and removes days that already
 * happened, so the idle counter in `db/streaks.ts` never sees them and a run that would have
 * been wiped at `FLAME_DORMANT_DAYS` sleeps instead. The flame reads freezes exactly the way
 * it reads pauses: a frozen day is not on the timeline at all, so a session logged on one
 * lands on the day before it, and the days either side touch.
 *
 * The limits are the whole rule: at most seven days per freeze, only days already past, no
 * overlap with another freeze or a pause, and one freeze per thirty days. A freeze cannot
 * repair a run that was never lit, and it cannot make a lit day out of a frozen one: the
 * frozen days are never counted, only skipped.
 *
 * Like a pause, a freeze lives on this device only, and is not in `MERGED_PREFERENCES`: two
 * devices keep two repairs, and the flame differs between them until that is merged.
 */

/** The preference holding every freeze, oldest first. Never trimmed: the flame needs the past. */
export const STREAK_FREEZE_KEY = "streak_freezes";

/** The longest stretch one freeze repairs, in days. */
export const FREEZE_MAX_DAYS = 7;

/** Days between one freeze and the next, counted from the day the last one was applied. */
export const FREEZE_COOLDOWN_DAYS = 30;

/** Local days `yyyy-MM-dd`. The freeze covers `from` up to, not including, `until`. */
export type FreezePeriod = {
  from: string;
  until: string;
  /** The day the hero applied it, for the cooldown. */
  appliedOn: string;
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;

function isFreezePeriod(value: unknown): value is FreezePeriod {
  if (typeof value !== "object" || value === null) return false;
  const { from, until, appliedOn } = value as Record<string, unknown>;
  return (
    typeof from === "string" &&
    typeof until === "string" &&
    typeof appliedOn === "string" &&
    DAY.test(from) &&
    DAY.test(until) &&
    DAY.test(appliedOn)
  );
}

/** A missing or corrupt value is no freeze. */
export function parseFreezePeriods(raw: string | null | undefined): FreezePeriod[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isFreezePeriod) : [];
  } catch {
    return [];
  }
}
