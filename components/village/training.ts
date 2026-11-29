// G8L-70: what the map's marks say about the hero's training, one reading for the app and the png tool.
import { buildingCeiling } from "@/constants/buildingLevels";
import {
  type BuildingCode,
  buildingCodes,
  buildingDefinitions,
  type MuscleCode,
  muscleCodes,
  muscleToBuilding,
} from "@/db/schema";
import { MEDAL } from "@/src/engine/scene/overlay";
import type { BuildingId, SceneInput } from "@/src/engine/scene/types";

/** How many roof coins the opening view carries: the hero's best, never one per building. */
export const BEST_MAX = MEDAL.most;

/**
 * The muscle a building stands for: a muscle building's own, an upgrade's through its base (its unlock rule, as
 * constants/buildingStages.ts baseOf reads it: that module pulls expo-file-system, which the png tool cannot load).
 */
export function muscleOf(code: BuildingCode): MuscleCode | null {
  const def = buildingDefinitions[code];
  const base = (def.tier === 3 ? def.prerequisiteBuilding : null) ?? code;
  return muscleCodes.find((m) => muscleToBuilding[m] === base) ?? null;
}

/**
 * G8L-90: the fixed order that breaks a tie of ranks when nothing else does: the trained buildings (tier 2), then the
 * deeds (4), the starters (1), the upgrades (3), each in db/schema's order. The app keeps no date a rank was reached at.
 */
const TIE_TIERS = [2, 4, 1, 3] as const;
const tieOrder = (id: BuildingCode) =>
  TIE_TIERS.indexOf(buildingDefinitions[id].tier as (typeof TIE_TIERS)[number]) * 100 +
  buildingCodes.indexOf(id);

const ceilingOf = (id: BuildingCode) =>
  buildingCeiling({ tier: buildingDefinitions[id].tier, code: id });

/**
 * G8L-90: every ranked building that can wear a roof coin, best first: the higher rank, then one in `held` (the three
 * the opening showed last), then the fixed order (TIE_TIERS). A building keeps its roof coin while it is still tied for
 * third. The heart (the campfire, on the fire place at every level: overlay.ts heartOf) wears no mark, so it is left out.
 * Pass 2: only ten-rank buildings, a "3" on a roof beside a "9" would lie, unless fewer than BEST_MAX stand (level 1).
 */
export function bestOf(
  ranks: Readonly<Partial<Record<BuildingId, number>>>,
  held: readonly BuildingId[] = [],
): BuildingId[] {
  const all = (Object.keys(ranks) as BuildingId[]).filter(
    (id) =>
      id !== "campfire" &&
      (buildingCodes as readonly string[]).includes(id) &&
      (ranks[id] ?? 0) >= 1,
  );
  const tens = all.filter((id) => ceilingOf(id as BuildingCode) >= MEDAL.top);
  return (tens.length >= BEST_MAX ? tens : all).sort(
    (a, b) =>
      (ranks[b] ?? 0) - (ranks[a] ?? 0) ||
      Number(held.includes(b)) - Number(held.includes(a)) ||
      tieOrder(a as BuildingCode) - tieOrder(b as BuildingCode),
  );
}

/**
 * The overlay's training input (SceneInput.training): every standing building's muscle and last rank, and the hero's
 * best buildings in bestOf's order (the overlay shows the first BEST_MAX it can place).
 */
export function trainingOf(
  ranks: Readonly<Partial<Record<BuildingId, number>>>,
  held: readonly BuildingId[] = [],
): NonNullable<SceneInput["training"]> {
  const muscle: Partial<Record<BuildingId, MuscleCode>> = {};
  const ceiling: Partial<Record<BuildingId, number>> = {};
  for (const id of Object.keys(ranks) as BuildingId[]) {
    const m = muscleOf(id as BuildingCode);
    if (m) muscle[id] = m;
    const def = buildingDefinitions[id as BuildingCode];
    if (def) ceiling[id] = buildingCeiling({ tier: def.tier, code: id });
  }
  return { best: bestOf(ranks, held), muscle, ceiling };
}

/**
 * G8L-90: the roof coins the opening showed last, read back as `held` on the next composition, so a building tied for
 * third keeps its coin after a session. shortcut: in memory only, so a cold start falls back to the fixed order; persist
 * it with the village state if a player reads a hop at launch.
 */
export const shownBest: { ids: readonly BuildingId[] } = { ids: [] };

/** Remembers the roof coins just shown. A function, not a write in the screen: the React Compiler refuses a component that assigns to an import. */
export function rememberShownBest(ids: readonly BuildingId[]): void {
  shownBest.ids = ids;
}
