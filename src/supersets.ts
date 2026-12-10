import type { Exercise } from "@/db/exercises";
import { NON_REP_STYLE } from "@/db/workUnits";

/**
 * A superset: two movements the rest clock alternates, for a number of rounds.
 *
 * Circuit-style, because the clock it runs on is timed: each round is A work, B work, then
 * rest (`supersetStateAt`, `src/intervalTimer.ts`). The work slices are stations, not sets —
 * nothing is logged from them, the way nothing is logged from an EMOM or Tabata block either.
 * The pair is what the clock names, so the hero always knows which movement the slice is.
 *
 * The pairing rule is deliberately small: two different movements, both counted (a walk is
 * not a station), neither retired. No muscle or pattern rule: a superset is a pair the hero
 * chose, antagonist or same muscle alike, and the timer does not second-guess it.
 */

/** Two movements, and the shape of the block they run. */
export type SupersetPlan = {
  a: Exercise;
  b: Exercise;
  /** How many times the pair runs. */
  rounds: number;
  /** Seconds of work on one movement. */
  workSeconds: number;
  /** Seconds of rest after the pair. */
  restSeconds: number;
};

/** The preset block: 3 rounds of 30 s work and 30 s rest, 270 s in all. */
export const SUPERSET_DEFAULTS = { rounds: 3, workSeconds: 30, restSeconds: 30 } as const;

/** A round and its slices, clamped to at least one: the clock and the state read the same shape. */
export function supersetShape(plan: Pick<SupersetPlan, "rounds" | "workSeconds" | "restSeconds">): {
  rounds: number;
  work: number;
  rest: number;
} {
  return {
    rounds: Math.max(1, plan.rounds),
    work: Math.max(1, plan.workSeconds),
    rest: Math.max(1, plan.restSeconds),
  };
}

/**
 * The whole block, in seconds: each round is A work, B work, then rest. The default block
 * fits the rest ceiling (`REST_RANGE.max` = 300 s in `db/targets.ts`): the store re-clocks
 * the rest to it, so a block that ran longer would be cut short by the very clock it runs on.
 */
export function supersetTotalSeconds(
  plan: Pick<SupersetPlan, "rounds" | "workSeconds" | "restSeconds">,
): number {
  const { rounds, work, rest } = supersetShape(plan);
  return rounds * (2 * work + rest);
}

/** Whether two movements can be paired: different, counted, and neither retired. */
export function canPairSuperset(a: Exercise, b: Exercise): boolean {
  return (
    a.id !== b.id &&
    a.retiredAt === null &&
    b.retiredAt === null &&
    a.style !== NON_REP_STYLE &&
    b.style !== NON_REP_STYLE
  );
}

/** A plan for a pair, at the preset shape. */
export function makeSupersetPlan(a: Exercise, b: Exercise): SupersetPlan {
  return { a, b, ...SUPERSET_DEFAULTS };
}
