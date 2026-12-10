import { calculatePlates, type PlateCount, type PlateUnit } from "./plates";

/**
 * Warm-up ramp: the sets before a working weight.
 *
 * Pure, no store, no database: the same calculator-only shape as `src/plates.ts`, because
 * Bati records reps and seconds, never a load, so nothing here is saved either.
 *
 * The rule, stated once: three sets at 40% x 8, 60% x 5, 80% x 3 of the working weight.
 * That is the standard ramp (a light set for blood flow, a middle set for groove, a heavy
 * single-digit set that primes without tiring), and the percentages are the whole rule:
 * nothing here is tuned per exercise, per hero, or per day. Each set's load is rounded to
 * the nearest load the plates can make (2.5 kg, 5 lb: the smallest plate a side, doubled),
 * and the plates for it come from `calculatePlates`, so a warm-up set never asks for a
 * plate the gym does not have. A set whose rounded load falls on or under the bar is the
 * bar alone: the ramp does not go below what is already on it.
 */

/** One step of the ramp: a share of the working weight, for that many reps. */
export type WarmupRampStep = {
  percent: number;
  reps: number;
};

export const WARMUP_RAMP: readonly WarmupRampStep[] = [
  { percent: 40, reps: 8 },
  { percent: 60, reps: 5 },
  { percent: 80, reps: 3 },
];

/** The smallest total step the plates make: the smallest plate, one a side. */
export function warmupStepFor(unit: PlateUnit): number {
  return unit === "kg" ? 2.5 : 5;
}

/** A weight rounded to the nearest load the plates can make. */
export function roundToWarmupStep(weight: number, unit: PlateUnit): number {
  const step = warmupStepFor(unit);
  return Math.round(weight / step) * step;
}

export type WarmupSet = {
  /** The ramp step this set is. */
  percent: number;
  reps: number;
  unit: PlateUnit;
  /** The load to put on the bar: the closest the plates can make to the ramp share. */
  weight: number;
  /** Plates on one side, heaviest first; empty when the set is the bar alone. */
  plates: PlateCount[];
  /** True when the ramp share fell on or under the bar, so the set is the bar alone. */
  barOnly: boolean;
};

/**
 * The ramp for `workingWeight` on a bar of `barWeight`.
 *
 * Returns null when there is nothing to calculate: a load that is not a positive number,
 * or a negative bar. A working weight the bar alone already meets or beats is not null:
 * every set is the bar alone then, which is the honest answer for a light working weight.
 */
export function calculateWarmupSets(
  workingWeight: number,
  barWeight: number,
  unit: PlateUnit,
): WarmupSet[] | null {
  if (!Number.isFinite(workingWeight) || !Number.isFinite(barWeight)) return null;
  if (workingWeight <= 0 || barWeight < 0) return null;

  return WARMUP_RAMP.map(({ percent, reps }) => {
    const rounded = roundToWarmupStep((workingWeight * percent) / 100, unit);
    const plates = calculatePlates(rounded, barWeight, unit);
    if (plates === null) {
      return { percent, reps, unit, weight: barWeight, plates: [], barOnly: true };
    }
    return {
      percent,
      reps,
      unit,
      weight: plates.achievableTotal,
      plates: plates.plates,
      barOnly: false,
    };
  });
}
