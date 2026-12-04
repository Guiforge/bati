// The fixture states' ranks, with the content handed in: the CLI passes its node index, the atelier's live page the app's.

import { buildingCeiling, T3_MAX_LEVEL } from "@/constants/buildingLevels";
import { buildingDefinitions } from "@/db/schema";
import { standingAt } from "@/src/engine/scene/ground";
import type { Content } from "@/src/engine/scene/types";
import { at0 } from "./at0";
import { HERO_RANKS } from "./heroRanks";

export const STATES = ["max", "player", "hero"] as const;
export type FixtureState = (typeof STATES)[number];

/**
 * The rank of every building standing at level n. `max` is rank n for all, each clamped by its ceiling. `player` assumes a hero who
 * trains unevenly: each building sits at the rank the level allows (n, clamped by its ceiling) minus one,
 * the buildings of the two latest unlock levels minus two, never under 1. A tier 3 upgrade follows the game
 * (prerequisite rank minus 2, at most T3_MAX_LEVEL), kept at 1 or more so its plot still draws. `hero` (G8L-77) reads
 * heroRanks.ts, the golden hero's volumes at the level's floor; a building it has not earned yet is left out (not
 * built), and deeds, which it has no data for, keep the `player` rule.
 */
export function ranksIn(
  content: Pick<Content, "mapAt">,
  n: number,
  state: FixtureState,
): Record<string, number> {
  const ids = standingAt(content, n);
  // G8L-81: clamped to each building's ceiling, as the app's ranks are (an upgrade stops at 3, a deed at 5): ranked n
  // unclamped, the max state's coins read "12" on a ten-rank scale while its panel said "Rang 10 sur 10"
  if (state === "max")
    return Object.fromEntries(
      ids.map((id) => {
        const def = buildingDefinitions[id as keyof typeof buildingDefinitions];
        return [id, def ? Math.min(n, buildingCeiling({ tier: def.tier, code: id })) : n];
      }),
    );
  const steps: Record<string, number> = content.mapAt(n).layout.steps;
  const recent = [...new Set(ids.map((id) => at0(steps, id)))].sort((a, b) => b - a).slice(0, 2);
  const rankOf = (id: string): number => {
    const def = buildingDefinitions[id as keyof typeof buildingDefinitions];
    const allowed = Math.min(n, buildingCeiling({ tier: def.tier, code: id }));
    const up = def.prerequisiteBuilding;
    if (def.tier === 3 && up && ids.includes(up))
      return Math.max(1, Math.min(rankOf(up) - 2, T3_MAX_LEVEL, allowed));
    return Math.max(1, allowed - (recent.includes(at0(steps, id)) ? 2 : 1));
  };
  if (state === "player") return Object.fromEntries(ids.map((id) => [id, rankOf(id)]));
  return Object.fromEntries(
    ids.flatMap((id) => {
      const rank = HERO_RANKS[id] ? (HERO_RANKS[id][n - 1] ?? 0) : rankOf(id);
      return rank > 0 ? [[id, rank]] : [];
    }),
  );
}
