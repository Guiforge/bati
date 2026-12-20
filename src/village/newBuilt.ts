import type { BuildingId } from "@/src/engine/scene/types";

export type Arrivals = {
  /** Built for the first time and drawn with its scaffold and dust, two at most. */
  play: readonly BuildingId[];
  /** Said aloud only: no plot at the drawn level, or past the two. */
  announce: readonly BuildingId[];
  /** Every code seen once: each is removed from `villageNewBuilt` after this. */
  forget: readonly BuildingId[];
};

/** Stub: filled in by the fix commit. */
export function planArrivals(
  _codes: readonly BuildingId[],
  _hasPlot: (id: BuildingId) => boolean,
  _levelDue: boolean,
): Arrivals {
  return { play: [], announce: [], forget: [] };
}
