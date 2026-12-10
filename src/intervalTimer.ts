/**
 * Interval timer modes: EMOM, AMRAP, Tabata.
 *
 * Pure, no store, no database: the clock a rest can turn into. The rest timer already
 * counts a duration down and advances on zero (`stores/session.ts`, `RestView`), so a mode
 * is a preset total for that clock plus the round and phase the screen reads off the
 * elapsed seconds. Nothing here ticks: the caller reads `intervalStateAt` from the same
 * `useSessionTimer` elapsed seconds the rest already shows.
 *
 * The three presets, stated once:
 *
 * - **EMOM** (every minute on the minute): 5 rounds of a minute, 300 s in all. The minute
 *   is the work window and the hero paces it: the app cannot know when the work inside a
 *   minute stops, so the phase is the minute itself, and the screen says how long is left
 *   in it.
 * - **AMRAP** (as many rounds as possible): one 300 s block. The hero counts their own
 *   rounds, so there is no round number to read.
 * - **Tabata**: 8 rounds of 20 s work and 10 s rest, 240 s in all.
 *
 * Every total fits the rest ceiling (`REST_RANGE.max` = 300 s in `db/targets.ts`): the
 * store caps a rest at it, so a mode that ran longer would be cut short by the very clock
 * it runs on.
 *
 * A superset block (`supersetStateAt`) is the same state machine with a pair in it: each
 * round is A work, B work, then rest, and the state says which side of the pair the work
 * slice belongs to. It lives here rather than in `src/supersets.ts` because the shape, the
 * clamping and the `done` rule are this file's, and two copies of them would drift.
 */

import { type SupersetPlan, supersetShape } from "./supersets";

export type IntervalKind = "emom" | "amrap" | "tabata";

/** A mode is its kind: the rounds and seconds are the preset, not a choice. */
export type IntervalMode = { kind: IntervalKind };

/** EMOM: five rounds, a minute each. */
export const EMOM_ROUNDS = 5;
/** EMOM: one round is one minute. */
export const EMOM_ROUND_SECONDS = 60;
/** AMRAP: one block of five minutes. */
export const AMRAP_SECONDS = 5 * 60;
/** Tabata: eight rounds. */
export const TABATA_ROUNDS = 8;
/** Tabata: twenty seconds of work in a round. */
export const TABATA_WORK_SECONDS = 20;
/** Tabata: ten seconds of rest in a round. */
export const TABATA_REST_SECONDS = 10;

/** The whole block, in seconds: 5 minutes, 5 minutes, 4 minutes. */
export function intervalTotalSeconds(mode: IntervalMode): number {
  switch (mode.kind) {
    case "emom":
      return EMOM_ROUNDS * EMOM_ROUND_SECONDS;
    case "amrap":
      return AMRAP_SECONDS;
    case "tabata":
      return TABATA_ROUNDS * (TABATA_WORK_SECONDS + TABATA_REST_SECONDS);
  }
}

/** How many rounds the mode has; null for AMRAP, where the hero counts rounds. */
function totalRoundsOf(mode: IntervalMode): number | null {
  switch (mode.kind) {
    case "emom":
      return EMOM_ROUNDS;
    case "amrap":
      return null;
    case "tabata":
      return TABATA_ROUNDS;
  }
}

export type IntervalPhase = "work" | "rest";

export type IntervalState = {
  /** 1-based round the hero is in; null for AMRAP, where the hero counts rounds. */
  round: number | null;
  /** Total rounds; null for AMRAP. */
  totalRounds: number | null;
  /** What this slice of the block is: work, or the rest between Tabata rounds. */
  phase: IntervalPhase;
  /** Seconds left in this slice: the minute for EMOM, the work or rest slice for Tabata. */
  phaseRemainingSeconds: number;
  /** Seconds left in the whole block. */
  totalRemainingSeconds: number;
  /** True once the elapsed seconds have run the block out. */
  done: boolean;
};

/**
 * Where `elapsedSeconds` into the block puts the hero.
 *
 * The elapsed seconds are floored and clamped to the block: a fractional tick reads as the
 * second it is in, a negative one as the start, and anything past the end as done. At the
 * end the round stays on the last one with nothing left in it, rather than rolling past
 * the block.
 */
export function intervalStateAt(mode: IntervalMode, elapsedSeconds: number): IntervalState {
  const total = intervalTotalSeconds(mode);
  const elapsed = Math.min(Math.max(0, Math.floor(elapsedSeconds)), total);
  const totalRemainingSeconds = total - elapsed;

  if (elapsed >= total) {
    return {
      round: totalRoundsOf(mode),
      totalRounds: totalRoundsOf(mode),
      phase: "work",
      phaseRemainingSeconds: 0,
      totalRemainingSeconds: 0,
      done: true,
    };
  }

  switch (mode.kind) {
    case "emom": {
      // The minute is the round: the first minute is round one, the fifth is round five.
      const round = Math.floor(elapsed / EMOM_ROUND_SECONDS) + 1;
      return {
        round,
        totalRounds: EMOM_ROUNDS,
        phase: "work",
        phaseRemainingSeconds: EMOM_ROUND_SECONDS - (elapsed % EMOM_ROUND_SECONDS),
        totalRemainingSeconds,
        done: false,
      };
    }
    case "amrap":
      return {
        round: null,
        totalRounds: null,
        phase: "work",
        phaseRemainingSeconds: totalRemainingSeconds,
        totalRemainingSeconds,
        done: false,
      };
    case "tabata": {
      // A round is thirty seconds: twenty of work, then ten of rest.
      const roundSeconds = TABATA_WORK_SECONDS + TABATA_REST_SECONDS;
      const round = Math.floor(elapsed / roundSeconds) + 1;
      const intoRound = elapsed % roundSeconds;
      const working = intoRound < TABATA_WORK_SECONDS;
      return {
        round,
        totalRounds: TABATA_ROUNDS,
        phase: working ? "work" : "rest",
        phaseRemainingSeconds: working ? TABATA_WORK_SECONDS - intoRound : roundSeconds - intoRound,
        totalRemainingSeconds,
        done: false,
      };
    }
  }
}

/** A superset block's state: the interval state, plus which side of the pair is working. */
export type SupersetState = IntervalState & {
  /** "a" or "b" while working, null in the rest after the pair. */
  side: "a" | "b" | null;
};

/**
 * Where `elapsedSeconds` into a superset block puts the hero.
 *
 * The same flooring, clamping and `done` rule as `intervalStateAt`: a fractional tick reads
 * as the second it is in, a negative one as the start, and anything past the end as done, the
 * round staying on the last one. A round is A work, then B work, then rest — no rest between
 * the two halves, because back-to-back is what makes it a superset rather than two sets.
 */
export function supersetStateAt(plan: SupersetPlan, elapsedSeconds: number): SupersetState {
  const { rounds, work, rest } = supersetShape(plan);
  const total = rounds * (2 * work + rest);
  const elapsed = Math.min(Math.max(0, Math.floor(elapsedSeconds)), total);
  const totalRemainingSeconds = total - elapsed;

  if (elapsed >= total) {
    return {
      round: rounds,
      totalRounds: rounds,
      phase: "work",
      phaseRemainingSeconds: 0,
      totalRemainingSeconds: 0,
      done: true,
      side: null,
    };
  }

  const roundSeconds = 2 * work + rest;
  const round = Math.floor(elapsed / roundSeconds) + 1;
  const intoRound = elapsed % roundSeconds;
  if (intoRound < work) {
    return {
      round,
      totalRounds: rounds,
      phase: "work",
      phaseRemainingSeconds: work - intoRound,
      totalRemainingSeconds,
      done: false,
      side: "a",
    };
  }
  if (intoRound < 2 * work) {
    return {
      round,
      totalRounds: rounds,
      phase: "work",
      phaseRemainingSeconds: 2 * work - intoRound,
      totalRemainingSeconds,
      done: false,
      side: "b",
    };
  }
  return {
    round,
    totalRounds: rounds,
    phase: "rest",
    phaseRemainingSeconds: roundSeconds - intoRound,
    totalRemainingSeconds,
    done: false,
    side: null,
  };
}
