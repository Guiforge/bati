import { differenceInCalendarDays, startOfDay } from "date-fns";
import { and, desc, gte, sql } from "drizzle-orm";
import {
  ETERNAL_FLAME_DAYS,
  FLAME_DORMANT_DAYS,
  FLAME_PIVOT,
  FREEZE_COOLDOWN_DAYS,
  FREEZE_MAX_DAYS,
  type FreezePeriod,
  parseFreezePeriods,
  STREAK_FREEZE_KEY,
} from "@/constants/flame";
import { isPausedOn, PAUSE_KEY, type PausePeriod, parsePausePeriods } from "@/constants/pause";
import { weeklyGoal } from "@/constants/weeklyTargets";
import { db, schema } from "./client";
import { countsAsSession, getFirstSession } from "./completed";
import { dayKey } from "./dates";

const { completedQuest, userPreferences } = schema;

// Keys for streak cache in preferences
const STREAK_CURRENT_KEY = "streak_current";
const STREAK_BEST_KEY = "streak_best";
const STREAK_LAST_DATE_KEY = "streak_last_date";
const STREAK_CACHED_ON_KEY = "streak_cached_on";
const STREAK_QUOTA_KEY = "streak_quota";
/** Sessions in the trailing week, cached beside the flame it explains (added 2026-09-11). */
const STREAK_WINDOW_KEY = "streak_window";
/** The sleeping count, cached beside the flame it belongs to (added with the dormant flame). */
const STREAK_DORMANT_KEY = "streak_dormant";
/** The pauses the cached flame was walked under: a pause started today changes today's answer. */
const STREAK_PAUSE_KEY = "streak_pause";
/** The freezes the cached flame was walked under, same reason: a freeze applied now must show now. */
const STREAK_FREEZE_SIG_KEY = "streak_freeze_sig";

const WINDOW_DAYS = 7;

export type StreakInfo = {
  current: number;
  best: number;
  isActive: boolean;
  lastWorkoutDate: string | null;
  /**
   * Sessions in the trailing seven days, and the quota they are measured against.
   *
   * The number that decides whether the flame is lit tomorrow, which the journal's card could
   * not say: it printed "1092, best 1092", a number compared to itself, and never the bar. Both
   * are already in hand wherever the streak is computed.
   */
  inWindow: number;
  quota: number;
  /**
   * The count of a flame that is out today but not forgotten: 0 when it is lit, or when it has
   * been out 56 days with no session. `current` stays 0 meanwhile, so `isActive`, the village fire
   * and `litUntil` do not change.
   */
  dormant: number;
};

export type FlameLevel = 0 | 1 | 2 | 3 | 4 | 5;

// Matches the flame table in docs/gameplay/progression.md. The unit is days the flame stayed
// lit (see the docstring above), not days trained in a row — rest days count. Lives here rather
// than in db/village.ts so the headless widget task doesn't drag that 600-line module in for a
// six-line pure function.
export function getFlameLevel(streakDays: number): FlameLevel {
  if (streakDays >= ETERNAL_FLAME_DAYS) return 5;
  if (streakDays >= 30) return 4;
  if (streakDays >= 14) return 3;
  if (streakDays >= 7) return 2;
  if (streakDays >= 3) return 1;
  return 0;
}

/**
 * What the flame chip says, on every surface that has one (widget, Journal): never empty, never a
 * verdict. Lit from the first tier; banked ("the fire is banked") while a count sleeps or the live
 * count is 1 to 2 days, with that count; the total of lit days once the count is wiped; and
 * banked with no figure before the first lit day.
 */
export type FlameChip =
  | { kind: "lit"; count: number }
  | { kind: "banked"; count: number | null }
  | { kind: "total"; count: number };

export function flameChip({
  current,
  dormant,
  litDays,
}: {
  current: number;
  dormant: number;
  litDays: number;
}): FlameChip {
  if (getFlameLevel(current) >= 1) return { kind: "lit", count: current };
  if (dormant > 0) return { kind: "banked", count: dormant };
  if (current > 0) return { kind: "banked", count: current };
  if (litDays > 0) return { kind: "total", count: litDays };
  return { kind: "banked", count: null };
}

function shiftDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

/**
 * The flame's bar, read straight from the stored oath rather than through `db/oaths.ts`: oaths
 * already import this module for the `streak` metric, and a cycle between the two is not worth
 * the tidiness. Any oath shape other than `weekly_sessions` leaves the baseline alone.
 */
export async function getWeeklyQuota(): Promise<number> {
  const rows = await db
    .select({ value: userPreferences.value })
    .from(userPreferences)
    .where(sql`${userPreferences.key} = 'oath'`)
    .limit(1);

  return weeklyGoal(rows[0]?.value);
}

/** Every pause the hero declared (M-04), read from the preference the way the quota reads the oath. */
export async function getPausePeriods(): Promise<PausePeriod[]> {
  const rows = await db
    .select({ value: userPreferences.value })
    .from(userPreferences)
    .where(sql`${userPreferences.key} = ${PAUSE_KEY}`)
    .limit(1);
  return parsePausePeriods(rows[0]?.value);
}

/** Every freeze the hero applied (M-04's repair: a pause for days already past). */
export async function getStreakFreezes(): Promise<FreezePeriod[]> {
  const rows = await db
    .select({ value: userPreferences.value })
    .from(userPreferences)
    .where(sql`${userPreferences.key} = ${STREAK_FREEZE_KEY}`)
    .limit(1);
  return parseFreezePeriods(rows[0]?.value);
}

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** A day key as a local midnight, so calendar-day maths never crosses a clock change. */
function parseDayKey(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y ?? 0, (m ?? 1) - 1, d ?? 1);
}

/** Why a freeze cannot be applied, in the words the screen shows for it. */
export type FreezeRejection =
  | "too-long"
  | "not-past"
  | "overlap"
  | "too-soon"
  | "nothing-to-repair";

export type FreezeResult =
  | { ok: true; freeze: FreezePeriod }
  | { ok: false; reason: FreezeRejection };

/**
 * Whether `[from, until)` can be frozen, against the freezes and pauses already on the
 * timeline. Pure: the caller owns the reads, so the rule is testable without a database.
 *
 * The order is the order the hero hears about: a stretch that is not all past yet is told
 * so before its length is judged, and a stretch already excused is told so before the
 * cooldown is counted. `from` and `until` are well-formed day keys with `from` before
 * `until`; anything else is a caller bug, and it throws rather than inventing a reason.
 */
export function validateFreeze(
  freezes: readonly FreezePeriod[],
  pauses: readonly PausePeriod[],
  from: string,
  until: string,
  now: Date = new Date(),
): FreezeRejection | null {
  if (!DAY_KEY.test(from) || !DAY_KEY.test(until) || from >= until) {
    throw new Error("A freeze covers past days, from before until");
  }
  const today = dayKey(now);
  if (until > today) return "not-past";
  if (differenceInCalendarDays(parseDayKey(until), parseDayKey(from)) > FREEZE_MAX_DAYS) {
    return "too-long";
  }
  const overlaps = (p: { from: string; until: string }) => from < p.until && p.from < until;
  if (freezes.some(overlaps) || pauses.some(overlaps)) return "overlap";
  // The list is oldest first, so the last one is the most recent: a freeze inside its
  // thirty days waits.
  const lastApplied =
    freezes.length === 0 ? null : (freezes[freezes.length - 1]?.appliedOn ?? null);
  if (
    lastApplied !== null &&
    differenceInCalendarDays(parseDayKey(today), parseDayKey(lastApplied)) < FREEZE_COOLDOWN_DAYS
  ) {
    return "too-soon";
  }
  return null;
}

/**
 * Repair a stretch of days already past: the flame never sees them, so the idle counter
 * stops where it would have wiped the run.
 *
 * Returns the reason instead of throwing when the rule says no, so the screen can say which
 * part of it failed; a database failure still throws, and the caller reports it. A freeze
 * that ends before the hero's first session repairs nothing: those days were never on the
 * timeline, and the cooldown must not be spent on them.
 */
export async function applyStreakFreeze(
  from: string,
  until: string,
  now: Date = new Date(),
): Promise<FreezeResult> {
  if (!DAY_KEY.test(from) || !DAY_KEY.test(until) || from >= until) {
    throw new Error("A freeze covers past days, from before until");
  }
  const [freezes, pauses, first] = await Promise.all([
    getStreakFreezes(),
    getPausePeriods(),
    getFirstSession(),
  ]);
  if (!first || until <= dayKey(first.performedAt)) {
    return { ok: false, reason: "nothing-to-repair" };
  }
  const rejected = validateFreeze(freezes, pauses, from, until, now);
  if (rejected !== null) return { ok: false, reason: rejected };

  const freeze: FreezePeriod = { from, until, appliedOn: dayKey(now) };
  const next = [...freezes, freeze];
  await db
    .insert(userPreferences)
    .values({ key: STREAK_FREEZE_KEY, value: JSON.stringify(next) })
    .onConflictDoUpdate({
      target: userPreferences.key,
      set: { value: sql`excluded.value` },
    });
  // The flame is memoised for the day: a freeze applied now must show now.
  invalidateStreakInfo();
  return { ok: true, freeze };
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** How far past today the flame is read, for "lit until". */
const LIT_FORECAST_DAYS = WINDOW_DAYS * 2;

/**
 * Every day from the first session to a fortnight past today, as a day index and a running total
 * of sessions, so any window is one subtraction.
 *
 * The flame used to walk a `Date` per day and count each window by stepping back seven more: at
 * five years of journal that was some fifty thousand `Date`s on the JS thread every time the
 * Journal opened (perf audit, 2026-09-15). Day indices are rounded, not floored, because a day
 * that crosses a clock change is 23 or 25 hours long.
 *
 * A paused day (M-04) is not on the timeline at all: the indices below count the days that are
 * not paused, so a week is seven of them, the days either side of a pause touch, and the idle
 * counter never sees it. A session logged on a paused day lands on the day before it. `realOf`
 * and `slotOf` convert between the two; with no pause both are the identity.
 */
function flameTimeline(
  performedAt: Date[],
  quota: number,
  now: Date,
  pauses: readonly PausePeriod[] = [],
) {
  let first = Number.POSITIVE_INFINITY;
  for (const date of performedAt) first = Math.min(first, date.getTime());
  const firstDay = startOfDay(new Date(first)).getTime();
  const rawIndexOf = (date: Date) => Math.round((startOfDay(date).getTime() - firstDay) / DAY_MS);

  // The first session's own day is never skipped: the timeline needs a day to start on.
  const paused = (raw: number) =>
    raw > 0 && pauses.length > 0 && isPausedOn(pauses, dayKey(shiftDays(new Date(firstDay), raw)));
  const slotOf: number[] = [];
  const realOf: number[] = [];
  const addDay = (raw: number) => {
    if (!paused(raw)) realOf.push(raw);
    slotOf.push(Math.max(realOf.length - 1, 0));
  };

  const rawToday = rawIndexOf(now);
  let raw = 0;
  for (; raw <= Math.max(rawToday, 0); raw++) addDay(raw);
  const today = rawToday < 0 ? rawToday : (slotOf[rawToday] ?? 0);
  const length = Math.max(today, 0) + LIT_FORECAST_DAYS + 1;
  // Ends: a pause is finite, so the forecast reaches `length` days that are not paused.
  while (realOf.length < length) addDay(raw++);

  const slotFor = (rawDay: number) =>
    rawDay < 0 ? rawDay : rawDay < slotOf.length ? (slotOf[rawDay] ?? 0) : rawDay - raw + length;
  const indexOf = (date: Date) => slotFor(rawIndexOf(date));

  const totals = new Int32Array(length + 1);
  for (const date of performedAt) {
    const day = indexOf(date);
    if (day < length) totals[day + 1] = (totals[day + 1] ?? 0) + 1;
  }
  for (let i = 1; i <= length; i++) totals[i] = (totals[i] ?? 0) + (totals[i - 1] ?? 0);

  /** Sessions in the seven days ending on `day`. */
  const inWindow = (day: number): number =>
    day < 0
      ? 0
      : (totals[Math.min(day, length - 1) + 1] ?? 0) -
        (totals[Math.max(0, day - WINDOW_DAYS + 1)] ?? 0);

  return {
    today,
    indexOf,
    inWindow,
    /** Did a session that counts fall on this day? */
    hasSession: (day: number) =>
      day >= 0 && day < length && (totals[day + 1] ?? 0) - (totals[day] ?? 0) > 0,
    /** Is the flame lit on this day? Either this week is over quota, or the week before it was. */
    isLit: (day: number) => inWindow(day) >= quota || inWindow(day - WINDOW_DAYS) >= quota,
    dateOf: (day: number) => shiftDays(new Date(firstDay), realOf[day] ?? day),
  };
}

type FlameTimeline = ReturnType<typeof flameTimeline>;

/** Days out with no session in a row, once `day` (which is out) is counted: a session resets it. */
function idleAfter(flame: FlameTimeline, day: number, idle: number): number {
  return flame.hasSession(day) ? 0 : idle + 1;
}

/** Lit days among the last thirty, today included, from `start` on. */
function litDaysLast30(flame: FlameTimeline, start: number): number {
  let count = 0;
  for (let day = Math.max(start, flame.today - 29, 0); day <= flame.today; day++) {
    if (flame.isLit(day)) count++;
  }
  return count;
}

/**
 * One pass from the first session to today: the runs, and where the best one ended. `start` skips
 * the days before it without changing whether a day is lit: a run that crosses it is cut, not
 * recomputed.
 *
 * An unlit day does not end the run: it falls asleep. `idle` counts the unlit days with no session
 * in a row, and the run is only wiped when it reaches `FLAME_DORMANT_DAYS`. A gap is bridged only
 * if the day that relights it is after `pivot`; a gap closed on or before it stays a break. The
 * gap's own days are never counted, so the run still counts lit days only.
 */
function walkFlame(flame: FlameTimeline, pivot: Date, start = 0) {
  const pivotDay = flame.indexOf(pivot);
  let run = 0;
  let idle = 0;
  let gap = false;
  let lastLit = -1;
  // The first lit day of the run in progress: where a hero can start counting it by hand.
  let runStart = Number.POSITIVE_INFINITY;
  let best = 0;
  let bestEnd = -1;
  let litDays = 0;
  for (let day = Math.max(start, 0); day <= flame.today; day++) {
    if (!flame.isLit(day)) {
      gap = true;
      idle = idleAfter(flame, day, idle);
      if (idle >= FLAME_DORMANT_DAYS) {
        run = 0;
        runStart = Number.POSITIVE_INFINITY;
      }
      continue;
    }
    if (gap && day <= pivotDay) {
      run = 0;
      runStart = Number.POSITIVE_INFINITY;
    }
    gap = false;
    idle = 0;
    runStart = Math.min(runStart, day);
    run++;
    litDays++;
    lastLit = day;
    // `>=` so a tie keeps the latest run: it is the one the hero remembers.
    if (run >= best) {
      best = run;
      bestEnd = day;
    }
  }
  const lit = flame.isLit(flame.today);
  // Nothing before the first session is lit, so the run still going today is the current one.
  const current = lit ? run : 0;
  // Before the pivot nothing sleeps: the relight would not be bridged either.
  const dormant = !lit && flame.today > pivotDay ? run : 0;
  return {
    current,
    dormant,
    best,
    bestEnd,
    lastLit,
    runStart,
    litDays,
    litDaysLast30: litDaysLast30(flame, start),
  };
}

export function calculateStreakFromSessions(
  performedAt: Date[],
  quota: number,
  now: Date = new Date(),
  pivot: Date = FLAME_PIVOT,
  pauses: readonly PausePeriod[] = [],
  freezes: readonly FreezePeriod[] = [],
): { current: number; best: number; isActive: boolean; inWindow: number; dormant: number } {
  if (performedAt.length === 0) {
    return { current: 0, best: 0, isActive: false, inWindow: 0, dormant: 0 };
  }

  // A freeze is a pause the hero applied after the fact: the timeline skips its days exactly
  // the way it skips a pause's, so the two lists merge here and nowhere else.
  const flame = flameTimeline(performedAt, quota, now, [...pauses, ...freezes]);
  const { current, best, dormant } = walkFlame(flame, pivot);

  // What today's flame is standing on, and what tomorrow's will be judged by. `isLit` reads the
  // same window, so this is the count behind the answer rather than a second opinion about it.
  return { current, best, dormant, isActive: current > 0, inWindow: flame.inWindow(flame.today) };
}

/**
 * The longest lit run between `since` and `now`, of the flame the hero saw: the days before
 * `since` light it as they always did and are not counted. Pass the sessions from two weeks
 * before `since` at least, the furthest back a day's flame looks.
 */
export function longestFlameSince(
  performedAt: Date[],
  quota: number,
  since: Date,
  now: Date,
  pivot: Date = FLAME_PIVOT,
  pauses: readonly PausePeriod[] = [],
  freezes: readonly FreezePeriod[] = [],
): number {
  if (performedAt.length === 0) return 0;
  const flame = flameTimeline(performedAt, quota, now, [...pauses, ...freezes]);
  return walkFlame(flame, pivot, flame.indexOf(since)).best;
}

/**
 * Get cached streak info from preferences. The cache is only trusted for the day it was written
 * and the quota it was written under: the flame now moves on days with no session at all, and
 * swearing an oath changes the bar it is measured against.
 */
export async function getCachedStreak(): Promise<StreakInfo | null> {
  const rows = await db.select().from(userPreferences);

  const cache: Record<string, string> = {};
  for (const row of rows) {
    cache[row.key] = row.value;
  }

  if (
    !cache[STREAK_CURRENT_KEY] ||
    !cache[STREAK_BEST_KEY] ||
    !cache[STREAK_CACHED_ON_KEY] ||
    // A cache written before the window key existed is a miss, not a partial hit. Serving it
    // with a missing figure meant the card stayed silent about the week until the hero logged
    // a session, which on a device with a same-day cache is the one thing they have not done.
    cache[STREAK_WINDOW_KEY] === undefined ||
    // Same for the sleeping count: a cache from before it existed would read "lit 0".
    cache[STREAK_DORMANT_KEY] === undefined
  ) {
    return null;
  }
  if (cache[STREAK_CACHED_ON_KEY] !== dayKey(new Date())) return null;
  if (cache[STREAK_QUOTA_KEY] !== String(await getWeeklyQuota())) return null;
  // Written under another set of pauses, or before there were any: a pause begun today moves it.
  if ((cache[STREAK_PAUSE_KEY] ?? "") !== pauseSignature(parsePausePeriods(cache[PAUSE_KEY]))) {
    return null;
  }
  // Same for freezes, and a cache from before freezes existed is a miss, not a partial hit:
  // serving it after a repair would keep showing the wiped flame.
  if (!freezeSignatureMatches(cache)) return null;

  const current = Number.parseInt(cache[STREAK_CURRENT_KEY], 10) || 0;

  return {
    current,
    best: Number.parseInt(cache[STREAK_BEST_KEY], 10) || 0,
    isActive: current > 0,
    lastWorkoutDate: cache[STREAK_LAST_DATE_KEY] || null,
    inWindow: Number.parseInt(cache[STREAK_WINDOW_KEY], 10) || 0,
    dormant: Number.parseInt(cache[STREAK_DORMANT_KEY], 10) || 0,
    // Guarded above: the cache is a miss unless this matches the quota in force right now.
    quota: Number.parseInt(cache[STREAK_QUOTA_KEY] ?? "", 10) || 0,
  };
}

const pauseSignature = (periods: readonly PausePeriod[]) =>
  periods.length === 0 ? "" : JSON.stringify(periods);

/** The freezes the cached flame was walked under, as the stored list reads them. */
const freezeSignature = (periods: readonly FreezePeriod[]) =>
  periods.length === 0 ? "" : JSON.stringify(periods);

/**
 * Whether the cache was written under the freezes on file now: a repair since then is a
 * miss, and a cache from before freezes existed has no signature to match. Kept out of
 * `getCachedStreak` so its reading stays under the complexity the linter allows.
 */
function freezeSignatureMatches(cache: Record<string, string>): boolean {
  if (cache[STREAK_FREEZE_SIG_KEY] === undefined) return false;
  return (
    (cache[STREAK_FREEZE_SIG_KEY] ?? "") ===
    freezeSignature(parseFreezePeriods(cache[STREAK_FREEZE_KEY]))
  );
}

async function saveStreakCache(
  current: number,
  best: number,
  lastDate: string | null,
  quota: number,
  inWindow: number,
  dormant: number,
  pauses: readonly PausePeriod[],
  freezes: readonly FreezePeriod[],
): Promise<void> {
  await db
    .insert(userPreferences)
    .values([
      { key: STREAK_CURRENT_KEY, value: String(current) },
      { key: STREAK_BEST_KEY, value: String(best) },
      { key: STREAK_LAST_DATE_KEY, value: lastDate ?? "" },
      { key: STREAK_CACHED_ON_KEY, value: dayKey(new Date()) },
      { key: STREAK_QUOTA_KEY, value: String(quota) },
      { key: STREAK_WINDOW_KEY, value: String(inWindow) },
      { key: STREAK_DORMANT_KEY, value: String(dormant) },
      { key: STREAK_PAUSE_KEY, value: pauseSignature(pauses) },
      { key: STREAK_FREEZE_SIG_KEY, value: freezeSignature(freezes) },
    ])
    .onConflictDoUpdate({
      target: userPreferences.key,
      set: { value: sql`excluded.value` },
    });
}

/**
 * Calculate streak from database and update cache
 */
export async function calculateAndCacheStreak(): Promise<StreakInfo> {
  const [quota, pauses, freezes, rows] = await Promise.all([
    getWeeklyQuota(),
    getPausePeriods(),
    getStreakFreezes(),
    db
      .select({ performedAt: completedQuest.performedAt })
      .from(completedQuest)
      // A walk holds the flame from ten minutes of moving. The flame is about showing up, and
      // going out is showing up; a walk to the letterbox is not.
      .where(countsAsSession())
      .orderBy(desc(completedQuest.performedAt)),
  ]);

  if (rows.length === 0) {
    return {
      current: 0,
      best: 0,
      isActive: false,
      lastWorkoutDate: null,
      inWindow: 0,
      quota,
      dormant: 0,
    };
  }

  const performedAt = rows.map((r) => r.performedAt);
  const result = calculateStreakFromSessions(
    performedAt,
    quota,
    new Date(),
    FLAME_PIVOT,
    pauses,
    freezes,
  );
  const lastDate = dayKey(new Date(Math.max(...performedAt.map((d) => d.getTime()))));

  await saveStreakCache(
    result.current,
    result.best,
    lastDate,
    quota,
    result.inWindow,
    result.dormant,
    pauses,
    freezes,
  );

  return { ...result, lastWorkoutDate: lastDate, quota };
}

// In-process memo: one journal open used to run this pipeline (prefs full scan + quota
// query, or the whole per-day walk) 3-4 times, once per stats card. Keyed on the day so
// it can't serve yesterday's flame after midnight.
let streakMemo: { day: string; promise: Promise<StreakInfo> } | null = null;

/** Drop the in-process memo — after a session write or an oath change. */
export function invalidateStreakInfo(): void {
  streakMemo = null;
}

/**
 * Get streak info - use cache if valid, otherwise recalculate
 */
export function getStreakInfo(): Promise<StreakInfo> {
  const today = dayKey(new Date());
  if (!streakMemo || streakMemo.day !== today) {
    const promise = (async () => (await getCachedStreak()) ?? (await calculateAndCacheStreak()))();
    promise.catch(() => {
      // don't cache a failure - let the next caller retry
      if (streakMemo?.promise === promise) streakMemo = null;
    });
    streakMemo = { day: today, promise };
  }
  return streakMemo.promise;
}

/**
 * Sessions in the flame's own trailing 7-day window, against the hero's quota: the weekly
 * widget's whole data source. The count is the flame's own `inWindow`, paused days (M-04) taken
 * off the timeline exactly as the flame takes them, so the two can never disagree about what
 * "this week" means.
 */
export async function getWeeklyProgress(
  now = new Date(),
): Promise<{ done: number; quota: number }> {
  const [quota, pauses, freezes, rows] = await Promise.all([
    getWeeklyQuota(),
    getPausePeriods(),
    getStreakFreezes(),
    db
      .select({ performedAt: completedQuest.performedAt })
      .from(completedQuest)
      .where(countsAsSession()),
  ]);

  const { inWindow } = calculateStreakFromSessions(
    rows.map((r) => r.performedAt),
    quota,
    now,
    FLAME_PIVOT,
    pauses,
    freezes,
  );
  return { done: inWindow, quota };
}

/**
 * Update streak after completing a session
 * Call this after saving a session to update the cache
 */
export function updateStreakAfterSession(): Promise<StreakInfo> {
  const promise = calculateAndCacheStreak();
  streakMemo = { day: dayKey(new Date()), promise };
  promise.catch(() => {
    if (streakMemo?.promise === promise) streakMemo = null;
  });
  return promise;
}

/** What the Journal says about the flame, beyond the three numbers the cache holds. */
export type FlameDetail = {
  current: number;
  best: number;
  /** The last lit day of the best run. Null with no run at all. */
  bestEndedOn: Date | null;
  /** The count asleep: see `StreakInfo.dormant`. */
  dormant: number;
  /**
   * True when the best run is the one still burning, or asleep: "ended" would be a lie about it.
   */
  bestIsCurrent: boolean;
  inWindow: number;
  quota: number;
  /**
   * The last day the flame stays lit if nothing more is logged. Null when it is out today.
   * It is what a rest day is allowed to say: "the flame holds until Thursday".
   */
  litUntil: Date | null;
  /** Every lit day since the first session. */
  litDays: number;
  /** Lit days among the last thirty, today included. */
  litDaysLast30: number;
};

/**
 * The whole flame, walked once from the first session to today.
 *
 * Built on the same timeline and walk as `calculateStreakFromSessions`, so the two cannot disagree
 * about which day burned: this only reads further (when the best run ended, when the current one
 * will) where that one stops at three numbers.
 */
export function describeFlame(
  performedAt: Date[],
  quota: number,
  now = new Date(),
  pivot: Date = FLAME_PIVOT,
  pauses: readonly PausePeriod[] = [],
  freezes: readonly FreezePeriod[] = [],
): FlameDetail {
  return readFlame(performedAt, quota, now, pivot, pauses, freezes).detail;
}

/**
 * Where the count on screen can be checked: the day it began and the last day it was lit. The
 * count is lit days, so it is not the gap between the two: the flame holds up to two weeks past the
 * last session, and a bridged gap is not counted. Kept apart from `FlameDetail` so the golden hero,
 * which freezes that whole object, does not move for a date no figure is computed from.
 */
export type FlameSpan = { from: Date; to: Date };

function readFlame(
  performedAt: Date[],
  quota: number,
  now: Date,
  pivot: Date,
  pauses: readonly PausePeriod[],
  freezes: readonly FreezePeriod[] = [],
): { detail: FlameDetail; span: FlameSpan | null } {
  if (performedAt.length === 0) {
    const detail: FlameDetail = {
      current: 0,
      dormant: 0,
      best: 0,
      inWindow: 0,
      quota,
      bestEndedOn: null,
      bestIsCurrent: false,
      litUntil: null,
      litDays: 0,
      litDaysLast30: 0,
    };
    return { detail, span: null };
  }

  const flame = flameTimeline(performedAt, quota, now, [...pauses, ...freezes]);
  const { current, dormant, best, bestEnd, lastLit, runStart, litDays, litDaysLast30 } = walkFlame(
    flame,
    pivot,
  );

  let litUntil: Date | null = null;
  if (current > 0) {
    // Future days hold no sessions, so this is the flame running on what is already banked.
    let last = flame.today;
    while (last < flame.today + LIT_FORECAST_DAYS && flame.isLit(last + 1)) last++;
    litUntil = flame.dateOf(last);
  }

  const detail: FlameDetail = {
    current,
    dormant,
    best,
    inWindow: flame.inWindow(flame.today),
    quota,
    bestEndedOn: bestEnd >= 0 ? flame.dateOf(bestEnd) : null,
    bestIsCurrent: (current > 0 && bestEnd === flame.today) || (dormant > 0 && bestEnd === lastLit),
    litUntil,
    litDays,
    litDaysLast30,
  };
  // `runStart` is infinite once the run is wiped: nothing is lit, nothing is asleep, nothing to date.
  // An unlit run that is not asleep either (up to the pivot day) has no count on screen to date.
  const span =
    (current > 0 || dormant > 0) && runStart < Number.POSITIVE_INFINITY
      ? { from: flame.dateOf(runStart), to: flame.dateOf(lastLit) }
      : null;
  return { detail, span };
}

/**
 * The Journal's flame, read fresh rather than from the day's cache: it is one screen, opened on
 * purpose, and the cache only knows three of the numbers it needs.
 */
export async function getFlameDetail(now = new Date()): Promise<FlameDetail> {
  const [quota, pauses, performedAt, freezes] = await readJournalFlameInputs();
  return describeFlame(performedAt, quota, now, FLAME_PIVOT, pauses, freezes);
}

/** `getFlameDetail` and the dates of the count it holds, from the one read of the journal. */
export async function getFlameWithSpan(
  now = new Date(),
): Promise<{ detail: FlameDetail; span: FlameSpan | null }> {
  const [quota, pauses, performedAt, freezes] = await readJournalFlameInputs();
  return readFlame(performedAt, quota, now, FLAME_PIVOT, pauses, freezes);
}

async function readJournalFlameInputs(): Promise<[number, PausePeriod[], Date[], FreezePeriod[]]> {
  const [quota, pauses, freezes, rows] = await Promise.all([
    getWeeklyQuota(),
    getPausePeriods(),
    getStreakFreezes(),
    db
      .select({ performedAt: completedQuest.performedAt })
      .from(completedQuest)
      .where(countsAsSession()),
  ]);
  return [quota, pauses, rows.map((r) => r.performedAt), freezes];
}

/** Sessions done since `since` (the start of the calendar week): what "the week is kept" counts. */
export async function countSessionsSince(since: Date): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`COUNT(*)` })
    .from(completedQuest)
    .where(and(gte(completedQuest.performedAt, since), countsAsSession()));
  return row?.n ?? 0;
}
