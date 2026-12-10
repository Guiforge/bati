/**
 * Plate calculator: what goes on a barbell for a target load.
 *
 * Pure, no store, no database: Bati records reps and seconds, never a load, so this
 * answers a question during a rest without inventing a weight field to store the answer
 * in. All money is integer hundredths, so 2.5 kg plates never leave a 0.30000000000000004
 * behind: the greedy pass is exact on the cents, and the remainder is what the plates
 * cannot make, never a float artefact.
 *
 * Greedy largest-first is minimal here: every plate is a multiple of the next smaller
 * one in both sets (25/20/15/10/5/2.5/1.25 kg, 45/35/25/10/5/2.5 lb), so taking the
 * biggest plate that fits can never strand a remainder a smaller plate could have
 * covered better.
 */

export type PlateUnit = "kg" | "lb";

export type PlateCount = {
  /** One plate's weight, in the unit of the calculation. */
  weight: number;
  /** How many of that plate go on one side. */
  count: number;
};

export type PlateResult = {
  /** The load the hero asked for. */
  total: number;
  barWeight: number;
  unit: PlateUnit;
  /** The load one side actually carries, plates only. */
  perSide: number;
  /** Plates on one side, heaviest first. */
  plates: PlateCount[];
  /** Bar plus both sides: the closest load the plates can make. */
  achievableTotal: number;
  /** What the requested load exceeds the achievable one by, 0 when exact. */
  remainder: number;
};

/** Standard plates, heaviest first. */
export const KG_PLATES: readonly number[] = [25, 20, 15, 10, 5, 2.5, 1.25];
export const LB_PLATES: readonly number[] = [45, 35, 25, 10, 5, 2.5];

/** The bar a hero starts from when they have not said otherwise. */
export const DEFAULT_BAR_WEIGHT: Record<PlateUnit, number> = { kg: 20, lb: 45 };

export function platesFor(unit: PlateUnit): readonly number[] {
  return unit === "kg" ? KG_PLATES : LB_PLATES;
}

function toCents(value: number): number {
  return Math.round(value * 100);
}

function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

/**
 * Plates for one side of `total`, on a bar of `barWeight`.
 *
 * Returns null when there is nothing to calculate: a load that is not a positive
 * number, a negative bar, or a load the bar alone already meets or beats. The caller
 * owns the message for that last case (a load lighter than the bar), this function
 * only refuses to invent plates for it.
 */
export function calculatePlates(
  total: number,
  barWeight: number,
  unit: PlateUnit,
): PlateResult | null {
  if (!Number.isFinite(total) || !Number.isFinite(barWeight)) return null;
  if (total <= 0 || barWeight < 0) return null;
  if (total <= barWeight) return null;

  const plates = platesFor(unit);
  const totalCents = toCents(total);
  const barCents = toCents(barWeight);
  // Half the load left after the bar, floored to whole cents: a load whose cents are
  // odd leaves one cent unloaded on each side, and the remainder below says so.
  let remainingCents = Math.floor((totalCents - barCents) / 2);
  const perSideCents = remainingCents;
  const counts: PlateCount[] = [];
  for (const weight of plates) {
    const plateCents = toCents(weight);
    const count = Math.floor(remainingCents / plateCents);
    if (count > 0) {
      counts.push({ weight, count });
      remainingCents -= count * plateCents;
    }
  }
  const loadedPerSideCents = perSideCents - remainingCents;
  const achievableTotal = fromCents(barCents + loadedPerSideCents * 2);
  return {
    total,
    barWeight,
    unit,
    perSide: fromCents(loadedPerSideCents),
    plates: counts,
    achievableTotal,
    remainder: fromCents(totalCents - toCents(achievableTotal)),
  };
}
