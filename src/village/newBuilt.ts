import type { BuildingId } from "@/src/engine/scene/types";

export type Arrivals = {
  /** Built for the first time and drawn with its scaffold and dust, two at most. */
  play: readonly BuildingId[];
  /** Said aloud only: no plot at the drawn level, or past the two. */
  announce: readonly BuildingId[];
  /** Every code seen once: each is removed from `villageNewBuilt` after this. */
  forget: readonly BuildingId[];
};

const PLAYED = 2;

/**
 * What a first construction does on the map's opening. A level celebration due shows the building itself, so the
 * codes are only forgotten; otherwise the first two with a plot at the drawn level play and the rest are announced.
 */
export function planArrivals(
  codes: readonly BuildingId[],
  hasPlot: (id: BuildingId) => boolean,
  levelDue: boolean,
): Arrivals {
  const forget = [...new Set(codes)];
  if (levelDue) return { play: [], announce: [], forget };
  const play = forget.filter(hasPlot).slice(0, PLAYED);
  return { play, announce: forget.filter((id) => !play.includes(id)), forget };
}
