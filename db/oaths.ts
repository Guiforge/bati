import { differenceInCalendarWeeks, getUnixTime, isSameWeek, startOfWeek } from "date-fns";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { getWeekStart } from "@/constants/dateFormatters";
import { DEFAULT_WEEKLY_TARGET } from "@/constants/weeklyTargets";
import { type AppLanguage, type Localized, resolveAppLanguage } from "@/src/i18n/deviceLanguage";
import { db, schema, type TransactionTx, transactionOrFallback } from "./client";
import { addBonusXpToSession, countsAsSession } from "./completed";
import { METRES_PER_LEAGUE, totalLeaguesM } from "./gps";
import { isFrozenFor } from "./pause";
import { getPreference, preferences, setPreference } from "./preferences";
import { getStreakInfo, invalidateStreakInfo } from "./streaks";
import { repEquivalentSql } from "./workUnits";

const { completedQuest, completedExercises, exercises } = schema;

const OATH_KEY = "oath";

/**
 * An Oath is the user's own target, expressed as a predicate over the session
 * journal. Nothing about progress is stored: only the target itself, plus the
 * timestamp of the moment it was reached (so the victory screen fires once).
 */
export const oathMetrics = [
  "exercise_pr", // best single result on one exercise ("10 pull-ups in a row")
  "exercise_volume", // cumulated reps/seconds on one exercise ("1000 push-ups")
  "sessions", // total sessions logged
  "streak", // best flame ever reached
  "weekly_sessions", // weeks that hit a session quota ("3 a week, for 8 weeks")
  "leagues", // ground covered beyond the walls, lifetime ("50 leagues")
] as const;

export type OathMetric = (typeof oathMetrics)[number];

// Defined in `constants/weeklyTargets.ts` beside the chips it must be one of, where a test can
// read it without SQLite.
export { DEFAULT_WEEKLY_TARGET };

export type Oath = {
  metric: OathMetric;
  exerciseId: number | null; // required by the exercise_* metrics, null otherwise
  target: number;
  /** Sessions per week that make a week count. Only read by `weekly_sessions`. */
  weeklyTarget?: number;
  /**
   * Which weekday the oath's weeks turn over on, frozen at swear time from the hero's
   * language (`getWeekStart`). Stored rather than resolved live so switching language
   * mid-oath cannot re-bucket eight weeks of history under the hero's feet.
   */
  weekStartsOn?: 0 | 1;
  swornAt: string; // ISO
  fulfilledAt: string | null; // ISO once reached, null while in progress
};

export type OathProgress = {
  oath: Oath;
  current: number;
  target: number;
  progress: number; // 0-100, clamped
  isFulfilled: boolean;
  // Only set for the exercise_* metrics — the UI needs it to label the oath.
  exerciseName: Localized | null;
};

export function oathNeedsExercise(metric: OathMetric): boolean {
  return metric === "exercise_pr" || metric === "exercise_volume";
}

/** Metrics measured in weeks rather than reps, sessions or days. */
export function oathNeedsWeeklyTarget(metric: OathMetric): boolean {
  return metric === "weekly_sessions";
}

/**
 * Ready-made oaths so swearing is a tap, not a guessed target number. Exercise
 * presets reference the seed exercise by `enName` (stable content); the swear
 * screen resolves it to an id and drops any preset whose exercise is missing.
 */
export type OathPreset = {
  id: string;
  metric: OathMetric;
  target: number;
  weeklyTarget?: number; // only for `weekly_sessions`
  exerciseName?: string; // matches Exercise.enName for the exercise_* metrics
};

export const OATH_PRESETS: OathPreset[] = [
  // The process goal leads the deck: habit forms over ~2-3 months, and a week you miss costs
  // one week instead of resetting anything (docs/raw/bodyweight-app-research.md §5).
  { id: "weekly_3x_8w", metric: "weekly_sessions", target: 8, weeklyTarget: 3 },
  // A 30-day flame no longer means 30 days of training in a row: the flame counts days of
  // consistency (db/streaks.ts), so this asks for a month of holding the line, rest included.
  { id: "streak_30", metric: "streak", target: 30 },
  { id: "sessions_50", metric: "sessions", target: 50 },
  // The one oath a hero who only walks can keep. Lifetime, like `sessions`: the road is paid
  // the same way, and an oath that started counting at zero would disagree with it.
  { id: "leagues_50", metric: "leagues", target: 50 },
  { id: "pushups_1000", metric: "exercise_volume", target: 1000, exerciseName: "Push-ups" },
  // Equipment-free pull, so a hero without a bar has a back oath they can actually chase.
  { id: "table_rows_15", metric: "exercise_pr", target: 15, exerciseName: "Table Row" },
  { id: "pullups_15", metric: "exercise_pr", target: 15, exerciseName: "Pull-ups" },
  // The top of the skill ladder authored in the content plan (§2.3).
  { id: "lsit_30", metric: "exercise_pr", target: 30, exerciseName: "L-Sit" },
];

/**
 * Where the hero already stands on a ready-made oath, and the target still ahead of them.
 *
 * The deck was eight fixed numbers, and on a journal three years deep every one of them was a
 * promise already kept: "50 sessions" offered to a hero at 547, fulfilled by the tap that swore
 * it. The preset now names the shape of the promise and the journal names its size. A target
 * already passed climbs to the next multiple of the preset's own step, so a deck written in
 * fifties stays written in fifties and never offers a finish line behind the hero, nor one
 * within a tenth of them.
 */
export type PresetStanding = {
  /** Current value of the metric. Null for `weekly_sessions`, whose weeks start at the swear. */
  current: number | null;
  /** What to swear: the preset's own target, or the next step above where the hero is. */
  target: number;
};

export async function standingForPreset(
  preset: OathPreset,
  exerciseId: number | null,
): Promise<PresetStanding> {
  // Nothing to stand on: `countQualifyingWeeks` counts weeks since the oath was sworn, so every
  // hero is at zero of eight until they swear it. A "0 / 8" on the row would say the opposite.
  if (preset.metric === "weekly_sessions") {
    return { current: null, target: preset.target };
  }

  const current = await measure({
    metric: preset.metric,
    exerciseId,
    target: preset.target,
    swornAt: new Date().toISOString(),
    fulfilledAt: null,
  });

  // Next step of the preset's own size above the hero, then past any finish line within a tenth
  // of them: "550 sessions, now at 547" is a promise kept the day it is sworn.
  let target =
    current < preset.target
      ? preset.target
      : Math.ceil((current + 1) / preset.target) * preset.target;
  // ponytail: one step on, not a loop: a long deck of ever-further lines would never be reachable.
  // Ceiling: a `current` more than ten times a preset target still lands short of 90%. Loop then.
  if (current * 10 >= target * 9) target += preset.target;

  return { current, target };
}

// ponytail: flat bonus, tune if oaths ever get tiers. A mini-boss-sized reward for the
// user's biggest commitment — worth a few sessions so fulfilling it visibly moves the level.
export const OATH_XP_BONUS = 250;

/**
 * Only a metric the switch in `measure` actually handles. Accepting any string let a blob
 * through to a switch with no `default`, which returned `undefined` and turned every downstream
 * number into `NaN` — a progress bar with no value and no error.
 */
function isOathMetric(value: unknown): value is OathMetric {
  return oathMetrics.includes(value as OathMetric);
}

function isOath(value: unknown): value is Oath {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const o = value as Partial<Oath>;
  return (
    isOathMetric(o.metric) &&
    typeof o.target === "number" &&
    Number.isFinite(o.target) &&
    o.target > 0 &&
    typeof o.swornAt === "string"
  );
}

/**
 * The single active oath, or null. One oath at a time: a list of targets is a todo list.
 *
 * The two `?? null` are load-bearing, not defensive noise. A stored blob missing `fulfilledAt`
 * reads back as `undefined`, and `undefined !== null` is true — which made `checkOathFulfilled`
 * treat the oath as already fulfilled and return early on every call, for good. The oath stayed
 * on screen, progressed, reached its target, and never fired. Same shape for `exerciseId`:
 * `undefined` slips past an `=== null` guard and reaches the query as a bound `undefined`.
 */
export async function getOath(): Promise<Oath | null> {
  const raw = await getPreference(OATH_KEY);
  if (!raw) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isOath(parsed)) {
      return null;
    }
    return {
      ...parsed,
      exerciseId: parsed.exerciseId ?? null,
      fulfilledAt: parsed.fulfilledAt ?? null,
    };
  } catch {
    return null;
  }
}

/**
 * Whether the oath stands still today (M-04): during a pause, and during a zone if its exercise
 * works that zone. An oath has no deadline to push back: what freezes is what would nag. Home does
 * not offer it, the reminders do not count its week down, and the exercise it names is set aside
 * anyway. Sessions the hero logs meanwhile still count, as ever.
 */
export function isOathFrozen(oath: Oath, now = new Date()): Promise<boolean> {
  return isFrozenFor(oath.exerciseId, now);
}

/** Swear a new oath, replacing any existing one. */
export async function swearOath(input: {
  metric: OathMetric;
  target: number;
  exerciseId?: number | null;
  weeklyTarget?: number;
}): Promise<Oath> {
  if (!Number.isFinite(input.target) || input.target <= 0) {
    throw new Error("Oath target must be a positive number");
  }
  const exerciseId = input.exerciseId ?? null;
  if (oathNeedsExercise(input.metric) && exerciseId === null) {
    throw new Error(`Oath metric "${input.metric}" requires an exerciseId`);
  }

  await settleOath();

  const oath: Oath = {
    metric: input.metric,
    exerciseId,
    target: Math.floor(input.target),
    swornAt: new Date().toISOString(),
    fulfilledAt: null,
  };

  if (oathNeedsWeeklyTarget(input.metric)) {
    oath.weeklyTarget = Math.max(1, Math.floor(input.weeklyTarget ?? DEFAULT_WEEKLY_TARGET));
    oath.weekStartsOn = getWeekStart(resolveAppLanguage(await preferences.getLanguage()));
  }
  await setPreference(OATH_KEY, JSON.stringify(oath));
  // The oath sets the flame's weekly quota — a memoized streak would be stale.
  invalidateStreakInfo();
  return oath;
}

/**
 * Abandon the current oath. Written empty, not deleted: a preference has no tombstone, so a deleted
 * row lost to the other device's older oath at the next merge, and the broken oath came back.
 */
export async function breakOath(): Promise<void> {
  await settleOath();
  await setPreference(OATH_KEY, "");
  invalidateStreakInfo();
}

/** Current value of the metric, read straight from the journal. */
async function measure(oath: Oath): Promise<number> {
  switch (oath.metric) {
    case "exercise_pr": {
      if (oath.exerciseId === null) {
        return 0;
      }
      // A PR target is written in the exercise's own unit — `lsit_30` means 30 seconds,
      // `pullups_15` means 15 reps — so this one must NOT convert to rep-equivalents, or the
      // L-Sit oath would report 10 of 30 for a hold that already met it. It only has to stop
      // comparing across units: the type the exercise is logged in most is its real unit, and
      // a stray set logged the other way can no longer outrank every honest attempt.
      const rows = await db
        .select({
          resultType: completedExercises.resultType,
          best: sql<number>`COALESCE(MAX(${completedExercises.resultValue}), 0)`,
          logged: sql<number>`COUNT(*)`,
        })
        .from(completedExercises)
        .where(eq(completedExercises.exerciseId, oath.exerciseId))
        .groupBy(completedExercises.resultType);

      return rows.sort((a, b) => b.logged - a.logged)[0]?.best ?? 0;
    }
    case "exercise_volume": {
      if (oath.exerciseId === null) {
        return 0;
      }
      // Summed, so seconds have to become rep-equivalents first — see ./workUnits. The join to
      // `exercises` is what carries the style: cardio work is measured in leagues and converts
      // to nothing here, so an oath sworn on an expedition would sit at zero. That is a real
      // gap in the swear screen's exercise picker, not in this sum — see
      // docs/designs/expeditions.md, open question 6.
      const rows = await db
        .select({
          value: sql<number>`COALESCE(SUM(${repEquivalentSql(completedExercises.resultValue, completedExercises.resultType, exercises.style, completedExercises.sides)}), 0)`,
        })
        .from(completedExercises)
        .innerJoin(exercises, eq(exercises.id, completedExercises.exerciseId))
        .where(eq(completedExercises.exerciseId, oath.exerciseId));
      return rows[0]?.value ?? 0;
    }
    case "sessions": {
      // The same definition `weekly_sessions` below uses, and the same one the flame uses. Two
      // presets sit on one swear screen: a hero who walks daily must not watch one of them tick
      // while the other stands still.
      const rows = await db
        .select({ value: sql<number>`COUNT(*)` })
        .from(completedQuest)
        .where(countsAsSession());
      return rows[0]?.value ?? 0;
    }
    case "streak": {
      // `best`, not `current`: a flame that goes out does not undo the oath's progress. That
      // was an accident of the old implementation; it is kept on purpose.
      const info = await getStreakInfo();
      return info.best;
    }
    case "leagues":
      // Whole leagues, the unit the target is written in. Same column the road reads.
      return Math.floor((await totalLeaguesM()) / METRES_PER_LEAGUE);
    case "weekly_sessions":
      return await countQualifyingWeeks(oath);
  }
}

/**
 * Weeks since the oath was sworn in which the hero logged at least `weeklyTarget` sessions.
 *
 * This is the one metric that measures a habit rather than a result, and the counting is the
 * whole point: a missed week costs that week and nothing else. Nothing resets, nothing is
 * forfeited, and last week's miss cannot undo the eight weeks before it — the forgiveness a
 * strict consecutive-day streak cannot offer, expressed as a promise instead of a punishment.
 *
 * A week is the hero's **calendar** week, the one the journal already draws. It used to be a
 * rolling 7-day window anchored on the swear instant, which is a week no surface in the app
 * shows: three sessions on Monday, Tuesday and Saturday split 2+1 across two of those windows
 * and neither reached the quota, so the journal said "3 sessions this week" while the oath said
 * 0/8 — for the oath's whole life, since the offset never moves (issue #65). Five of the seven
 * possible swear weekdays made the lead preset unfulfillable that way.
 *
 * The window opens at the start of the week the oath was sworn in, not at the instant: swearing
 * on Wednesday evening keeps the Monday and Tuesday the hero had already logged, which is what
 * "this week" means to them and to every chart they can look at.
 */
async function countQualifyingWeeks(oath: Oath): Promise<number> {
  const weeklyTarget = Math.max(1, oath.weeklyTarget ?? DEFAULT_WEEKLY_TARGET);
  const sworn = new Date(oath.swornAt);
  if (Number.isNaN(sworn.getTime())) return 0;

  const weekStartsOn = oathWeekStart(oath, resolveAppLanguage(await preferences.getLanguage()));

  const rows = await db
    .select({ performedAt: completedQuest.performedAt })
    .from(completedQuest)
    .where(
      and(gte(completedQuest.performedAt, startOfWeek(sworn, { weekStartsOn })), countsAsSession()),
    );

  const sessionsByWeek = new Map<number, number>();

  for (const row of rows) {
    const week = differenceInCalendarWeeks(row.performedAt, sworn, { weekStartsOn });
    sessionsByWeek.set(week, (sessionsByWeek.get(week) ?? 0) + 1);
  }

  let qualifying = 0;
  for (const count of sessionsByWeek.values()) {
    if (count >= weeklyTarget) qualifying++;
  }

  return qualifying;
}

async function exerciseName(oath: Oath): Promise<Localized | null> {
  if (oath.exerciseId === null) {
    return null;
  }
  const rows = await db
    .select({
      en: exercises.enName,
      fr: exercises.frName,
      de: exercises.deName,
      es: exercises.esName,
      ru: exercises.ruName,
      zh: exercises.zhName,
    })
    .from(exercises)
    .where(eq(exercises.id, oath.exerciseId))
    .limit(1);
  return rows[0] ?? null;
}

async function toProgress(oath: Oath): Promise<OathProgress> {
  const [current, name] = await Promise.all([measure(oath), exerciseName(oath)]);
  return {
    oath,
    current,
    target: oath.target,
    progress: Math.min(100, (current / oath.target) * 100),
    isFulfilled: oath.fulfilledAt !== null || current >= oath.target,
    exerciseName: name,
  };
}

/**
 * The weekday an oath's weeks turn over on: frozen at swear time. An oath sworn before the field
 * existed, or carrying a value from a hand-edited blob, falls back to the week the journal is
 * drawing right now. One rule for the oath's count and the reminders' weekly line.
 */
export function oathWeekStart(oath: Oath, language: AppLanguage): 0 | 1 {
  return oath.weekStartsOn === 0 || oath.weekStartsOn === 1
    ? oath.weekStartsOn
    : getWeekStart(language);
}

/** Derived progress for the active oath. Nothing is written. */
export async function getOathProgress(): Promise<OathProgress | null> {
  const oath = await getOath();
  return oath ? await toProgress(oath) : null;
}

/**
 * When the last oath bonus was paid, and on which session: `<ISO date> <session uuid>`. Its own
 * preference, not a field of the oath: breaking or replacing an oath would erase it and reopen
 * the week. Synced like the oath (`MERGED_PREFERENCES`).
 */
const OATH_BONUS_AT_KEY = "oathBonusAt";

/**
 * One oath bonus per calendar week. Nothing stops a hero from swearing an oath one session away
 * and another the session after: at 547 sessions "548" paid 250 XP, then "549" did. A minimum
 * gap does not close it (a movement never done accepts "1 rep", then 2, then 3); a ceiling in
 * time closes it for every metric at once. Calendar and not rolling, so a weekly oath kept on a
 * Friday and again the next Thursday is paid both times.
 *
 * Two known limits, both left open on purpose:
 * - two devices that each keep an oath offline are each paid before they merge. The merge copies
 *   sessions with their XP, and `oathBonusAt` keeps the newer stamp only;
 * - for an oath that is not weekly, the week starts on the day the *current* language says
 *   (`oathWeekStart`), so changing language between Sunday and Monday moves the boundary.
 *
 * The session that carried the bonus has to still be in the journal: its 250 XP left with it, so
 * a session the hero discards gives the week back, on this device and on the ones it syncs to.
 */
async function oathBonusPaidThisWeek(oath: Oath, now: Date): Promise<boolean> {
  const stamp = await getPreference(OATH_BONUS_AT_KEY);
  if (!stamp) return false;
  const weekStartsOn = oathWeekStart(oath, resolveAppLanguage(await preferences.getLanguage()));
  // An ISO date is 24 characters; the uuid follows a space, and is absent on a row without one.
  if (!isSameWeek(new Date(stamp.slice(0, 24)), now, { weekStartsOn })) return false;
  const sessionUuid = stamp.slice(25);
  return sessionUuid === "" || (await sessionInJournal(sessionUuid));
}

async function sessionInJournal(uuid: string): Promise<boolean> {
  const rows = await db
    .select({ id: completedQuest.id })
    .from(completedQuest)
    .where(eq(completedQuest.uuid, uuid))
    .limit(1);
  return rows.length > 0;
}

/**
 * What the fulfilment's transaction does about the bonus: pay it and stamp the week, or nothing.
 * `payBonus` returns the uuid of the session row it credited.
 */
async function oathBonusStep(
  oath: Oath,
  now: Date,
  payBonus?: (tx: TransactionTx) => Promise<string | null>,
): Promise<(tx: TransactionTx) => Promise<void>> {
  if (!payBonus || (await oathBonusPaidThisWeek(oath, now))) return () => Promise.resolve();
  return async (tx) => {
    const sessionUuid = await payBonus(tx);
    await setPreference(OATH_BONUS_AT_KEY, `${now.toISOString()} ${sessionUuid ?? ""}`.trim(), tx);
  };
}

/**
 * Call after a session is journaled. Returns the oath only on the transition to
 * fulfilled, so the victory screen celebrates it exactly once.
 *
 * `payBonus` (crediting the oath's XP bonus to the session) runs in the same transaction as the
 * fulfilledAt write: a crash between the two used to mark the oath fulfilled forever while the
 * bonus was never credited, since a fulfilled oath is a no-op on every later call. It is not
 * called when this week's bonus is already paid (`oathBonusPaidThisWeek`): the oath is fulfilled
 * and celebrated all the same, without the XP.
 */
export async function checkOathFulfilled(
  payBonus?: (tx: TransactionTx) => Promise<string | null>,
): Promise<OathProgress | null> {
  const oath = await getOath();
  if (!oath || oath.fulfilledAt !== null) {
    return null;
  }

  if ((await measure(oath)) < oath.target) {
    return null;
  }

  const now = new Date();
  const bonusStep = await oathBonusStep(oath, now, payBonus);
  const fulfilled: Oath = { ...oath, fulfilledAt: now.toISOString() };
  await transactionOrFallback(async (tx) => {
    await bonusStep(tx);
    await setPreference(OATH_KEY, JSON.stringify(fulfilled), tx);
  });
  return await toProgress(fulfilled);
}

/**
 * Pay an oath that is kept but was never settled, before it is replaced or abandoned.
 *
 * `isFulfilled` is derived, while `fulfilledAt` and the bonus are written only when something
 * calls `checkOathFulfilled` (saveSession, hand entries). An oath that tips over elsewhere (a
 * flame reaching its day on a rest day, a set corrected in the journal) reads "fulfilled" and was
 * then overwritten or erased unpaid. The bonus goes to the latest session, through the same
 * transaction, weekly limit and 2000 ceiling as any other.
 *
 * Only when a session was done under the oath. The form accepts a target already met, so without
 * this, swearing one and dropping it paid 250 XP every week to a hero who never trained.
 */
async function settleOath(): Promise<void> {
  const oath = await getOath();
  if (!oath) return;
  const [latest] = await db
    .select({ id: completedQuest.id, performedAt: completedQuest.performedAt })
    .from(completedQuest)
    .orderBy(desc(completedQuest.performedAt), desc(completedQuest.id))
    .limit(1);
  // The journal keeps whole seconds, the oath milliseconds.
  if (!latest || getUnixTime(latest.performedAt) < getUnixTime(new Date(oath.swornAt))) return;
  await checkOathFulfilled((tx) => addBonusXpToSession(latest.id, OATH_XP_BONUS, tx));
}
