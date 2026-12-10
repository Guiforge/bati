/**
 * One-rep max, estimated: Epley.
 *
 * Pure, no store, no database: the same calculator-only shape as `src/plates.ts`, because
 * Bati records reps and seconds, never a load, so nothing here is saved either.
 *
 * The rule, stated once: 1RM = weight x (1 + reps / 30). A single rep at a weight is that
 * weight: a one-rep lift is a measurement, not an estimate, so the formula starts at two
 * reps and each rep past the first adds a thirtieth of the weight. The estimate gets less
 * reliable past about ten reps, so a set of twenty says more about endurance than about
 * a max: the formula still answers, and the sheet says "estimated" for that reason.
 *
 * There is deliberately no series here, and no graph over past sessions: a series would
 * need a load per session, and Bati records reps and seconds, never a load, so there is
 * nothing to plot. The estimate lives only in the plate calculator, where the hero types
 * the load and the reps by hand.
 */

/**
 * The estimated one-rep max for a set of `reps` at `weight`.
 *
 * Returns null when there is nothing to estimate: a load that is not a positive number,
 * or a rep count that is not a whole number of at least one. A set has whole reps; a
 * half rep typed by accident shows nothing rather than a wrong max.
 */
export function estimateOneRepMax(weight: number, reps: number): number | null {
  if (!Number.isFinite(weight) || weight <= 0) return null;
  if (!Number.isInteger(reps) || reps < 1) return null;
  // A single rep is the max itself: Epley would answer weight x 1.033, which is a
  // formula artefact, not a lift the hero has not done.
  if (reps === 1) return weight;
  return weight * (1 + reps / 30);
}

/**
 * The inverse: the weight to lift for `reps` at a known one-rep max.
 *
 * Returns null on the same inputs the estimate refuses: a max that is not a positive
 * number, or a rep count that is not a whole number of at least one.
 */
export function weightForReps(oneRepMax: number, reps: number): number | null {
  if (!Number.isFinite(oneRepMax) || oneRepMax <= 0) return null;
  if (!Number.isInteger(reps) || reps < 1) return null;
  if (reps === 1) return oneRepMax;
  return oneRepMax / (1 + reps / 30);
}
