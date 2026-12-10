import type { Exercise } from "@/db/exercises";
import { PULL_PATTERNS, PUSH_PATTERNS } from "@/db/patterns";
import {
  ADMIN_CREATOR,
  type DifficultyCode,
  type EquipmentCode,
  type ExerciseStyle,
  type MovementPattern,
  type MuscleCode,
} from "@/db/schema";
import { NON_REP_STYLE } from "@/db/workUnits";
import { localizedName } from "@/src/i18n/localized";
import type { AppLanguage } from "@/stores/settings";

/**
 * What the catalogue can narrow by. Same shape of rules as `questFilters`, different facets —
 * an exercise has no duration and no archetype, and a quest has no ladder.
 */
export type ExerciseFilters = {
  muscles: Set<MuscleCode>;
  equipment: Set<EquipmentCode>;
  difficulties: Set<DifficultyCode>;
  patterns: Set<MovementPattern>;
  styles: Set<ExerciseStyle>;
  /** Only movements that keep both feet on the ground. */
  lowImpactOnly: boolean;
  /** Only movements that lead somewhere — the variation ladder, as a facet. */
  ladderOnly: boolean;
  /** Only what the hero wrote themselves. */
  mine: boolean;
  /** Retired movements are out of every list until this is on — this is how they come back. */
  retired: boolean;
  search: string;
};

export const NO_EXERCISE_FILTERS: ExerciseFilters = {
  muscles: new Set(),
  equipment: new Set(),
  difficulties: new Set(),
  patterns: new Set(),
  styles: new Set(),
  lowImpactOnly: false,
  ladderOnly: false,
  mine: false,
  retired: false,
  search: "",
};

/**
 * `prerequisite → the movement built on it`, for every rung of the ladder.
 *
 * Derived from the list rather than queried: `listExercises()` already carries
 * `prerequisiteExerciseId` and is promise-cached, so "what does this lead to" costs one pass
 * over ~66 rows instead of one seek per row.
 */
export function buildLeadsTo(exercises: Exercise[]): Map<number, Exercise> {
  const leadsTo = new Map<number, Exercise>();
  for (const e of exercises) {
    if (e.prerequisiteExerciseId !== null) leadsTo.set(e.prerequisiteExerciseId, e);
  }
  return leadsTo;
}

/**
 * Union (OR) inside a dimension, intersection (AND) across them, exactly as `matchesFilters`
 * does for quests: "(chest OR back) AND (no equipment) AND on a ladder". An empty dimension
 * matches everything.
 *
 * The search runs on the *localized* name — a French hero typing "tirage" has to find the row
 * that reads "Tirage", not miss it because the needle was compared against `enName`.
 */
/** An empty dimension matches everything; a null value never matches a non-empty one. */
const matchesOne = <T>(set: Set<T>, value: T | null): boolean =>
  set.size === 0 || (value !== null && set.has(value));

/** Same, for a value that is itself a list — one overlap is enough. */
const matchesAny = <T>(set: Set<T>, values: T[]): boolean =>
  set.size === 0 || values.some((v) => set.has(v));

export function filterExercises(
  exercises: Exercise[],
  filters: ExerciseFilters,
  language: AppLanguage,
  leadsTo: ReadonlyMap<number, unknown>,
): Exercise[] {
  const needle = filters.search.trim().toLowerCase();

  return exercises.filter(
    (e) =>
      (!needle || localizedName(e, language).toLowerCase().includes(needle)) &&
      // Retired movements leave every list you pick from; the facet is how they come back.
      // Written as an equality rather than a ternary: the lint plugin that rejects identical
      // ternary arms cannot tell `!== null` from `=== null`, and this reads better anyway.
      (e.retiredAt !== null) === filters.retired &&
      (!filters.mine || e.creator !== ADMIN_CREATOR) &&
      (!filters.ladderOnly || leadsTo.has(e.id)) &&
      matchesAny(filters.muscles, e.muscles) &&
      matchesOne(filters.equipment, e.equipment) &&
      matchesOne(filters.difficulties, e.difficulty) &&
      // A movement that never declared impact predates `0070`, when every movement was low
      // impact; only an explicit `true` is a jump.
      (!filters.lowImpactOnly || e.impact !== true) &&
      matchesOne(filters.patterns, e.pattern) &&
      matchesOne(filters.styles, e.style),
  );
}

/**
 * Why a movement is being offered as a replacement. `null` means "nothing in common" — the tail
 * of the list, reachable but never explained.
 */
export type SwapReason = "easier" | "harder" | "same_pattern" | "same_family";

export type SwapCandidate = { exercise: Exercise; reason: SwapReason | null };

const DIFFICULTY_RANK: Record<DifficultyCode, number> = { easy: 0, medium: 1, hard: 2 };

/** Owned, or free, or the question was never asked — `null` means "allow everything". */
function isAffordable(exercise: Exercise, owned: ReadonlySet<EquipmentCode> | null): boolean {
  return owned === null || exercise.equipment === "none" || owned.has(exercise.equipment);
}

/**
 * Every rung of `current`'s ladder, in both directions, transitively.
 *
 * Transitively, and this is the part that decides whether the feature works at all. Verified
 * against the seeded catalogue: `pull_vertical` holds 6 movements and **all 6 need a bar**, so a
 * hero without one has no same-pattern option whatsoever on a Pull-ups slot. The ladder is the
 * way out — but only walked to its end, because it takes six rungs to reach the first
 * equipment-free movement, and it crosses into `pull_horizontal` on the way (Dead Hang's
 * prerequisite is an Inverted Row). A one-step walk returns another movement on a bar.
 *
 * `seen` guards a seed cycle rather than trusting the data: a prerequisite loop would hang the
 * app on a screen, which is a bad place to discover a content mistake.
 */
function ladderOf(
  exercises: Exercise[],
  current: Exercise,
): Map<number, Extract<SwapReason, "easier" | "harder">> {
  const byId = new Map(exercises.map((e) => [e.id, e] as const));
  const leadsTo = buildLeadsTo(exercises);
  const found = new Map<number, Extract<SwapReason, "easier" | "harder">>();
  const seen = new Set<number>([current.id]);

  let down = byId.get(current.prerequisiteExerciseId ?? -1);
  while (down && !seen.has(down.id)) {
    seen.add(down.id);
    found.set(down.id, "easier");
    down = byId.get(down.prerequisiteExerciseId ?? -1);
  }

  let up = leadsTo.get(current.id);
  while (up && !seen.has(up.id)) {
    seen.add(up.id);
    found.set(up.id, "harder");
    up = leadsTo.get(up.id);
  }

  return found;
}

function familyOf(pattern: MovementPattern | null): readonly MovementPattern[] | null {
  if (pattern === null) return null;
  if (PUSH_PATTERNS.includes(pattern)) return PUSH_PATTERNS;
  if (PULL_PATTERNS.includes(pattern)) return PULL_PATTERNS;
  return null;
}

/**
 * What the hero can put in this slot instead, best first.
 *
 * Four tiers — the ladder, then the same pattern, then the same push/pull family, then the rest —
 * and **nothing is ever removed**. Equipment the hero does not own sinks to the bottom of its tier
 * rather than disappearing: `getOwnedEquipment()` returns `null` until the question is answered,
 * a kitchen table is not fitness gear, and the hero is the only one who knows what is in the room.
 */
export function rankSwapCandidates(
  exercises: Exercise[],
  current: Exercise,
  owned: ReadonlySet<EquipmentCode> | null,
): SwapCandidate[] {
  const ladder = ladderOf(exercises, current);
  const family = familyOf(current.pattern);

  const tier = (e: Exercise): number => {
    if (ladder.has(e.id)) return 0;
    if (current.pattern !== null && e.pattern === current.pattern) return 1;
    if (family !== null && e.pattern !== null && family.includes(e.pattern)) return 2;
    return 3;
  };

  const reason = (e: Exercise): SwapReason | null => {
    const rung = ladder.get(e.id);
    if (rung) return rung;
    if (current.pattern !== null && e.pattern === current.pattern) return "same_pattern";
    if (family !== null && e.pattern !== null && family.includes(e.pattern)) return "same_family";
    return null;
  };

  return (
    exercises
      .filter((e) => e.id !== current.id)
      // An outing and a set of push-ups are never substitutes for each other, in either direction.
      // Swapping a walk into a boss quest's slot gave the hero a thirty-second stroll worth one
      // damage, no volume and no muscle balance, with no warning; swapping push-ups into an
      // expedition's only slot left a session whose foreground service and GPS had already
      // started tracking a workout happening indoors.
      .filter((e) => (e.style === NON_REP_STYLE) === (current.style === NON_REP_STYLE))
      .map((e) => ({ exercise: e, tier: tier(e), reason: reason(e) }))
      .sort((a, b) => {
        if (a.tier !== b.tier) return a.tier - b.tier;

        // A hold offered for a rep slot runs in its own unit now, but the slot was written for
        // reps: the movements measured the same way are the closer substitutes.
        const sameUnit =
          Number(b.exercise.measure === current.measure) -
          Number(a.exercise.measure === current.measure);
        if (sameUnit !== 0) return sameUnit;

        const affordable =
          Number(isAffordable(b.exercise, owned)) - Number(isAffordable(a.exercise, owned));
        if (affordable !== 0) return affordable;

        const closeness =
          Math.abs(DIFFICULTY_RANK[a.exercise.difficulty] - DIFFICULTY_RANK[current.difficulty]) -
          Math.abs(DIFFICULTY_RANK[b.exercise.difficulty] - DIFFICULTY_RANK[current.difficulty]);
        if (closeness !== 0) return closeness;

        // Last resort so the order is stable between renders rather than dependent on input order.
        return a.exercise.id - b.exercise.id;
      })
      .map(({ exercise, reason: why }) => ({ exercise, reason: why }))
  );
}

/** Movement families a spared zone's slot never falls back to: a stretch is not a strength slot. */
const NOT_A_STAND_IN: readonly MovementPattern[] = ["mobility", "locomotion"];

/**
 * The closest substitutes, by the strict rule: the same movement pattern, at least one muscle
 * in common, no equipment, and a difficulty within one step of the movement being replaced.
 *
 * `rankSwapCandidates` is built for a hero choosing, so it offers the whole ladder both ways
 * and everything else after it — a hero without a bar still gets offered one, sunk to the
 * bottom of its tier. This is the opposite question: what can stand in tonight, in this room,
 * for this muscle, at this difficulty. The session's Replace sheet leads with these, and the
 * rest of the ranking follows behind them.
 *
 * A movement with no pattern has no strict substitute: there is nothing to match it against.
 * Same-difficulty first, then one step either way, then id, so the order is stable.
 */
export function strictSubstitutes(exercises: Exercise[], current: Exercise): Exercise[] {
  if (current.pattern === null) return [];
  return (
    exercises
      .filter((e) => e.id !== current.id)
      .filter((e) => e.pattern === current.pattern)
      .filter((e) => e.muscles.some((m) => current.muscles.includes(m)))
      .filter((e) => e.equipment === "none")
      .filter(
        (e) => Math.abs(DIFFICULTY_RANK[e.difficulty] - DIFFICULTY_RANK[current.difficulty]) <= 1,
      )
      .filter((e) => e.retiredAt === null)
      // An outing and a set of push-ups are never substitutes for each other, in either direction.
      .filter((e) => (e.style === NON_REP_STYLE) === (current.style === NON_REP_STYLE))
      .sort((a, b) => {
        const closeness =
          Math.abs(DIFFICULTY_RANK[a.difficulty] - DIFFICULTY_RANK[current.difficulty]) -
          Math.abs(DIFFICULTY_RANK[b.difficulty] - DIFFICULTY_RANK[current.difficulty]);
        if (closeness !== 0) return closeness;
        return a.id - b.id;
      })
  );
}

/**
 * The ranked list with the strict substitutes first, the rest in their ranked order. The strict
 * ones are already inside the ranking (same pattern, tier one), so this only reorders — the
 * reasons stay the ones the sheet shows.
 */
export function strictFirst(ranked: SwapCandidate[], strict: Exercise[]): SwapCandidate[] {
  const strictIds = new Set(strict.map((e) => e.id));
  return [
    ...ranked.filter((c) => strictIds.has(c.exercise.id)),
    ...ranked.filter((c) => !strictIds.has(c.exercise.id)),
  ];
}

/**
 * What a quest serves in place of an exercise the hero set aside, or `null` to keep it as written.
 *
 * `rankSwapCandidates` is built for a hero choosing, so it offers every rung both ways and, last,
 * everything else. Chosen *for* them that is wrong twice: the harder rung of Squat is Jump Squat,
 * which is exactly what issue #145 sets aside, and a crunch is not a squat. So only an easier rung
 * or the same movement family, never what `unavailable` names (no kit, a rung not reached yet, set
 * aside too), never a retired row. Nothing close enough: the slot runs as written, where "Replace"
 * is one tap away, which beats a quest quietly turning into a different workout.
 */
export function setAsideReplacement(
  exercises: Exercise[],
  current: Exercise,
  unavailable: ReadonlySet<number>,
  /**
   * Set aside by a zone the hero is sparing (M-04), not by a "don't suggest": the slot must not run
   * as written, so with nothing close the best of the rest stands in, a strength movement of
   * another pattern, in the slot's own unit and nearest its difficulty. A zone is a promise the
   * quest breaks if it still serves the sore shoulder's push-up.
   */
  spared = false,
): Exercise | null {
  // Ranked on the whole catalogue, filtered after: the ladder is walked through prerequisites, so
  // removing a set-aside rung first cut the walk at the gap. Squat set aside left Jump Squat's
  // slot with no way down to Wall Sit, and it was served a Lunge instead.
  const pick = rankSwapCandidates(exercises, current, null).find(
    (c) =>
      (c.reason === "easier" ||
        c.reason === "same_pattern" ||
        c.reason === "same_family" ||
        (spared && c.reason === null && !NOT_A_STAND_IN.includes(c.exercise.pattern ?? "core"))) &&
      // Seed content only: a movement the hero wrote is theirs to put in a quest, not ours.
      c.exercise.creator === ADMIN_CREATOR &&
      c.exercise.retiredAt === null &&
      !unavailable.has(c.exercise.id),
  );
  return pick?.exercise ?? null;
}
