import type { AppLanguage, Localized } from "@/src/i18n/deviceLanguage";
import type { DifficultyCode, ExerciseStyle, QuestTargetType } from "./schema";
import { NON_REP_STYLE } from "./workUnits";

// A plain object rather than an `enum`: `erasableSyntaxOnly` keeps every TS construct strippable
// by tools that only erase types (Metro's Babel handles enums, oxc/Node type-stripping do not).
// The values are the very codes the schema stores, so `Difficulty` the type *is* `DifficultyCode`
// — no `toDifficultyEnum()` conversion at the DB boundary.
export const Difficulty = {
  Easy: "easy",
  Medium: "medium",
  Hard: "hard",
} as const satisfies Record<string, DifficultyCode>;
export type Difficulty = DifficultyCode;

export type UserLevel = Difficulty;

export type Target = {
  type: QuestTargetType;
  value: number;
};

/**
 * What the app prescribed on a slot: its target, unless the hero set their own number over it
 * (`QuestExercise.prescribed`, `0070`). Rung credit, crit odds and the damage cap read this.
 */
export function prescribedValue(slot: { target: Target; prescribed?: number }): number {
  return slot.prescribed ?? slot.target.value;
}

/** What a slot starts at when nothing better is known — the quest editor's defaults too. */
export const DEFAULT_TARGET_VALUE: Record<QuestTargetType, number> = { reps: 10, time: 30 };

/**
 * Where a first Dead Hang starts. It is served in the place of a pull-up, so its length comes from
 * here and not from a quest, and 30 s at full bodyweight stops a beginner on that rung.
 */
const FIRST_DEAD_HANG_SECONDS = 20;

/**
 * What a target, a round count and a rest may be, and the clamp every writer runs them through.
 *
 * Here rather than in `questConfig`, which is where they used to live, because `db/quests` needs
 * them to write a quest and `questConfig` needs `db/quests` to read one: a cycle that fallow
 * names and that this repo has already been bitten by. `store-session.test.ts` failed to load
 * with "Cannot read properties of undefined (reading 'TARGET_RANGE')" - the two modules were
 * initialising each other, and whichever lost the race saw the other as `undefined`. Nothing in
 * this file imports anything that could close a loop; that is the point of it.
 */
/** What a rep target may be. Seconds have their own ceiling below. */
export const TARGET_RANGE = { min: 1, max: 999 };

export const ROUNDS_RANGE = { min: 1, max: 10 };
export const REST_RANGE = { min: 0, max: 300 };

/**
 * Exported because the ranges above were UI-only for a long time: the steppers refused to go past
 * them and every writer below `db/` took whatever it was handed. A quest saved by an editor that
 * skipped its own stepper — or by a future screen that forgets one — reached SQLite unbounded, and
 * the schema has no CHECK on any of these columns. Writers clamp with this now.
 */
export function clampToRange(value: number, range: { min: number; max: number }): number {
  if (!Number.isFinite(value)) return range.min;
  return Math.min(range.max, Math.max(range.min, Math.round(value)));
}

/**
 * A time target's ceiling, and it is not `TARGET_RANGE.max`.
 *
 * 999 is a generous rep count and sixteen minutes thirty-nine. Every seeded expedition targets
 * more than that at hard (`drizzle/0042_three_doors_out.sql` reaches 1200 s), so the shared range
 * silently shortened the quest on the way into SQLite, and the stepper could not be pushed back
 * up: an hour-long walk was one edit away and the edit did not exist.
 *
 * It is no longer what a *set* may record. `clampResultValue` in `stores/session.ts` bounds an
 * expedition by `OUTING_RESULT_MAX_SECONDS` instead, because an hour is a hold's ceiling and a
 * two-hour ride was being written down as one. This stays the ceiling of a target a hero can
 * *set*, which is a different question and still answered here.
 */
export const TIME_TARGET_MAX = 3600;

/**
 * Whether a logged hold looks like a clock left running rather than a feat: past three targets
 * and past the target plus two minutes. The one definition, read by the rest screen that asks
 * and by the store that settles an unanswered question.
 */
export function isSuspiciousHold(value: number, target: number): boolean {
  return value > Math.max(3 * target, target + 120);
}

/**
 * The same ceiling for a movement that covers ground, which is a different question.
 *
 * An hour is a hold's ceiling and a walk is not a hold. It is also `clampResultValue`'s bound on
 * what an outing may *record* (`stores/session.ts`), and the two were the same number written
 * twice until a stepper that refused to pass an hour met a session that could log twelve: a hero
 * could walk for ninety minutes and not ask for it, and saving that walk as a quest
 * (`createQuestFromOuting`) silently cut it to sixty.
 *
 * Twelve hours is past any outing a person walks back from, and still short of a forgotten
 * phone. Nothing else is at risk from a large number here: an expedition converts to zero work
 * units (`db/workUnits.ts`), so muscle volume, boss damage and the village cannot be inflated by
 * it, and XP pays the ground's own witness rather than the target.
 */
export const OUTING_TARGET_MAX = 12 * 3600;

/**
 * A distance goal, in metres. Not a `QuestTargetType`: `0000_schema.sql` holds `targetType` and
 * `resultType` to `('reps','time')` with a CHECK, and a walk's distance is already written once,
 * on `completed_sessions.leaguesM`. So the goal lives in the hero's quest config and the session
 * still records seconds. See docs/designs/expeditions.md, "After the audit".
 *
 * ponytail: a seeded quest cannot ship a distance goal; if content ever needs one, that is the
 * table rebuild, not a fourth target type bolted on here.
 */
export const DISTANCE_GOAL_RANGE = { min: 500, max: 200_000 };
// The step and the default that used to sit here belonged to a stepper: 500 m at a time, starting
// at 3 km, which is how 21.1 km came to be off the grid entirely. The goal sheet offers the
// distances people actually name and a keyboard for the rest, so neither has a reader left.

/**
 * What a target may be, by what it counts and by what does the counting. Reps and seconds are not
 * the same magnitude, and neither are a plank's seconds and a walk's.
 *
 * `style` is optional because most callers hold a target and no movement, and because leaving it
 * out has to be the *narrow* answer: a writer that forgets it clamps an outing to an hour, which
 * is a shortened walk, while the other way round it would let a two-hour plank through.
 */
export function targetRangeFor(
  type: QuestTargetType,
  style?: ExerciseStyle,
): { min: number; max: number } {
  if (type !== "time") return TARGET_RANGE;
  return {
    min: TARGET_RANGE.min,
    max: style === NON_REP_STYLE ? OUTING_TARGET_MAX : TIME_TARGET_MAX,
  };
}

/**
 * The target a movement actually runs in when it lands in a slot written for another one.
 *
 * Every substitution — a hero swap, or the easier rung `getQuestById` serves — keeps the slot's
 * target and replaces the movement. Fine within a unit; across one it produced "22 reps of
 * Superman", and every consumer of the row written from that slot (records, volume, XP, ladder
 * progression) trusted it. So the movement's own `measure` outranks the slot: a unit flip lands
 * on that unit's default at the hero's level. `null` — a hero movement that never said — trusts
 * the slot, as before.
 *
 * Only a stand-in is retargeted, so the caller has to name the movement the slot holds: the
 * written movement runs in the unit its slot was written in, and a hero's Cat-Cow in reps is their
 * call (issue #163). The rule lived in one caller and #107 lost it while merging two of them; a
 * parameter cannot be forgotten that way.
 *
 * ponytail: a flipped unit gets the level-scaled default, not the movement's seeded band, and Dead
 * Hang is the one exception, by name. Add baseMin/baseMax on `exercises` at the second one.
 */
export function retargetForMovement(
  target: Target,
  replaced: { id: number },
  movement: { id: number; measure: QuestTargetType | null; enName: string },
  userLevel: UserLevel,
): Target {
  if (movement.id === replaced.id) return target;
  if (movement.measure === null || movement.measure === target.type) return target;
  const value =
    movement.enName === "Dead Hang" && movement.measure === "time"
      ? FIRST_DEAD_HANG_SECONDS
      : DEFAULT_TARGET_VALUE[movement.measure];
  return generateTarget({ type: movement.measure, min: value, max: value }, userLevel);
}

export type Band = { type: QuestTargetType; min: number; max: number };

/** A quest slot's band, with the one its easier rungs run in when the written one is too short. */
export type SlotBand = Band & { easier?: Pick<Band, "min" | "max"> };

/**
 * A hard movement is asked for a handful of seconds or reps, and the rung under it inherited that
 * number: five seconds against the wall for a free handstand, one pike push-up for a handstand
 * push-up. Keyed by the written movement, every one of them `hard` (`content-invariants`).
 * Pull-ups are left out on purpose: chin-ups and negatives are as heavy as the pull-up itself.
 */
export const EASIER_RUNG_BAND: Readonly<Record<string, Band>> = {
  "Handstand Push-Up": { type: "reps", min: 6, max: 10 },
  "Pistol Squat": { type: "reps", min: 8, max: 12 },
  "Free Handstand": { type: "time", min: 20, max: 30 },
  "One-Arm Handstand": { type: "time", min: 20, max: 30 },
};

export function slotBand(
  base: Band,
  written: { enName: string; difficulty: DifficultyCode | null },
): SlotBand {
  const easier = EASIER_RUNG_BAND[written.enName];
  return easier?.type === base.type && written.difficulty === "hard"
    ? { ...base, easier: { min: easier.min, max: easier.max } }
    : { ...base };
}

/**
 * A first balance is a few seconds whatever slot serves it: the frog under a Planche Lean was asked
 * for that slot's 20 to 30 s, past its own ceiling. Keyed by the movement served.
 */
const OWN_BAND: Readonly<Record<string, Band>> = {
  "Frog Stand": { type: "time", min: 5, max: 10 },
  // From the shortest hold: at 10 s the first evening would already be the milestone.
  "Weight-Shift Handstand": { type: "time", min: 5, max: 5 },
  "Fingertip Handstand": { type: "time", min: 5, max: 5 },
  // Under a push-up asked once: near-failure reps on the shoulders, so few of them.
  "Elevated Pike Push-Up": { type: "reps", min: 5, max: 8 },
  "Negative Handstand Push-Up": { type: "reps", min: 2, max: 4 },
};

/** The band `movement` runs in. A hard one, the written movement included, keeps the slot's own. */
export function bandFor(
  band: SlotBand,
  movement: { enName: string; difficulty: DifficultyCode | null },
): Band {
  const first = OWN_BAND[movement.enName];
  if (first?.type === band.type) return first;
  const { easier, ...own } = band;
  return easier && movement.difficulty !== "hard" ? { ...own, ...easier } : own;
}

/**
 * A target as the hero reads it, and the one rule for a hold or a count anywhere in the app. It
 * lives here rather than on a screen because the session, the quest screen, the exercise sheet
 * and the Journal all show the same numbers, and copies drift (see `localizedTitle()` in
 * AGENTS.md, "one source per value"). There were four until 2026-09-15, and one 60 s hold read
 * "60s", "1:00" or "1 min" depending on the screen.
 *
 * - A hold under a minute is seconds: "45s" in English, "45 s" in the other languages.
 * - From 60 s it is a clock: "1:00", "1:01", "60:00" at the hour a hold may not pass
 *   (`TIME_TARGET_MAX`). "90s" has to be converted, "1:30" does not.
 * - A count takes the language's thousands separator: "1,000", "1 000", "1.000".
 *
 * The rep word follows the language: "reps" in English, French and Spanish (the `session.reps` key
 * says the same), "Wdh." in German. It was English only until a German audit read "12 reps" under
 * "Letztes Mal" (2026-09-15).
 *
 * A session's or an outing's length is not a hold and keeps `formatDuration` ("15 min", in
 * `db/estimate.ts`), which borrows `SECONDS_SUFFIX` so the two agree on the space.
 */
const REPS_WORD: Localized = {
  en: "reps",
  fr: "reps",
  de: "Wdh.",
  es: "reps",
  ru: "повт.",
  zh: "次",
};
export const SECONDS_SUFFIX: Localized = {
  en: "s",
  fr: "\u00a0s",
  de: "\u00a0s",
  es: "\u00a0s",
  ru: "\u00a0с",
  zh: "秒",
};
/**
 * The minute word, for the two functions in `db/estimate.ts` that write one. German abbreviates
 * with a full stop, which `journal.duration_m` has said since the locales were written while the
 * code beside it wrote "min" on every surface outside the Journal.
 */
export const MINUTES_WORD: Localized = {
  en: "min",
  fr: "min",
  de: "Min.",
  es: "min",
  ru: "мин",
  zh: "分钟",
};

// Built once per language: Intl constructors are among the costliest calls on Hermes (see
// constants/dateFormatters.ts), and a ghost line formats on every render.
const countFormats = new Map<string, Intl.NumberFormat>();

/** A count with the language's own thousands separator: "2,936", "2 936", "2.936". Reps and XP. */
export function formatCount(language: string, value: number): string {
  let format = countFormats.get(language);
  if (!format) {
    format = new Intl.NumberFormat(language);
    countFormats.set(language, format);
  }
  return format.format(Math.round(value));
}

/**
 * A target's figure without the rep word, for a column of sets: "12", "1,000", "45s", "1:00".
 * A null type is a count, as it was on every row that predates the unit.
 */
export function formatTargetValue(
  target: { type: QuestTargetType | null; value: number },
  language: AppLanguage,
): string {
  if (target.type !== "time") return formatCount(language, target.value);
  const s = Math.max(0, Math.round(target.value));
  if (s < 60) return `${s}${SECONDS_SUFFIX[language]}`;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function formatTarget(target: Target, language: AppLanguage): string {
  const value = formatTargetValue(target, language);
  return target.type === "time" ? value : `${value} ${REPS_WORD[language]}`;
}

export const PER_SIDE: Localized = {
  en: "per side",
  fr: "par côté",
  de: "pro Seite",
  es: "por lado",
  ru: "на сторону",
  zh: "每侧",
};

/**
 * A slot's target, with "per side" when its movement is done one side then the other (`0068`).
 * The figure is per side either way: that is what the session counts and what the Journal logs.
 */
export function formatSlotTarget(
  slot: { target: Target; exercise: { perSide: boolean } },
  language: AppLanguage,
): string {
  return perSideLabel(formatTarget(slot.target, language), slot.exercise.perSide, language);
}

/**
 * Any figure logged against a per-side movement, said as one: "26 s per side". Every surface that
 * prints such a result goes through here, so the same number never reads per side on one screen
 * and as a total on the next.
 */
export function perSideLabel(text: string, perSide: boolean, language: AppLanguage): string {
  return perSide ? `${text} ${PER_SIDE[language]}` : text;
}

/**
 * How much of a quest's prescribed range the hero actually gets. Also what a boss's HP pool is
 * scaled by — damage *is* the work you did, so a pool tuned at one level is unreachable at
 * another. One multiplier, both sides. See `db/bossFights.ts`.
 */
export const USER_LEVEL_MULTIPLIER: Record<DifficultyCode, number> = {
  easy: 0.75,
  medium: 1.0,
  hard: 1.25,
};

/**
 * Where a hold is prescribed from, when the hero has a record for it.
 *
 * Isometrics are the one place the research gives a formula instead of a range: find the max
 * hold, then work at 60-75% of it. Holding to failure every set is named as *the* classic
 * mistake — it buries the hero in fatigue and breaks the exact position the hold trains. See
 * `docs/content/workout-best-practices.md`, "Holds are prescribed submaximally".
 *
 * 0.67 is the middle of that window, not a tuned constant.
 */
export const HOLD_FRACTION_OF_MAX = 0.67;

/**
 * @param personalBestSeconds The hero's longest logged hold for this exercise, when one exists.
 *   Ignored for rep targets — reps have no equivalent rule, and 67% of a rep PR is just a
 *   smaller set. The function stays pure and synchronous: the caller reads the journal.
 */
export function generateTarget(
  base: { type: QuestTargetType; min: number; max: number },
  userLevel: UserLevel,
  personalBestSeconds?: number | null,
): Target {
  const min = Math.min(base.min, base.max);
  const max = Math.max(base.min, base.max);
  const m = USER_LEVEL_MULTIPLIER[userLevel];

  const scaledMin = Math.max(1, Math.round(min * m));
  const scaledMax = Math.max(1, Math.round(max * m));

  // Time targets land on the same five-second grid the stepper moves in. Without it the
  // generator produced values the hero could not have chosen and could not return to - a
  // 13-minute outing was prescribed as 781 s, shown as "13 min 1s", and one tap on the stepper
  // moved it to 786. Reps are already whole and are left alone.
  const grid = (value: number) =>
    base.type === "time" ? Math.max(1, Math.round(value / 5) * 5) : value;

  if (base.type === "time" && personalBestSeconds != null && personalBestSeconds > 0) {
    // Clamped to the quest's own window on both ends. Down, because `resultValue` records what
    // the hero *did*, which is usually the target they were given rather than their ceiling —
    // an unclamped 67% would ratchet the prescription down a little every session. Up, because
    // one heroic hold should not turn a warm quest into a ladder nobody finishes.
    const fromRecord = Math.round(personalBestSeconds * HOLD_FRACTION_OF_MAX);
    const value = Math.min(scaledMax, Math.max(scaledMin, fromRecord));
    return { type: base.type, value: grid(value) };
  }

  const value = Math.max(1, Math.round((scaledMin + scaledMax) / 2));
  return { type: base.type, value: grid(value) };
}

/** Where `value` stands between two ends, 0-100. The one reading every bar shares. */
export const percent = (value: number, from: number, to: number) =>
  to > from ? Math.max(0, Math.min(100, ((value - from) / (to - from)) * 100)) : 0;
