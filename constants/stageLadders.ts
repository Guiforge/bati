/**
 * The rank-to-painting ladders, the one copy: constants/buildingStages.ts (the app) and tools/engine/stages.ts (the
 * content bake, a node script that cannot load buildingStages' expo imports) both read them here. Imports types only.
 * G8L-77: the ten-rank map is rough 1-2, solid 3-4, grand 5-6, legendary 7-8, mythic 9-10 (was legendary 7-9,
 * mythic 10); an upgrade's base follows it.
 */
import type { BuildingCode } from "../db/schema";

/** Internal ids only. "Mythic" is already a rank label in the locales: never show these. */
export type VisualStage = "rough" | "solid" | "grand" | "legendary" | "mythic";

/** Each stage with the first rank that shows it. Below the first entry: rough (rank 0 included). */
export type Ladder = readonly (readonly [VisualStage, number])[];

/** Muscles, styles, High Road, foundations: the twelve ten-rank buildings. */
export const TEN_RANK_LADDER: Ladder = [
  ["rough", 1],
  ["solid", 3],
  ["grand", 5],
  ["legendary", 7],
  ["mythic", 9],
];

/** The three deeds, ranks 1 to 5, no legendary. */
export const DEED_LADDER: Ladder = [
  ["rough", 1],
  ["solid", 3],
  ["grand", 4],
  ["mythic", 5],
];

/** The six upgrades by their own rank, 1 to 3. Rule A stops here. */
export const UPGRADE_LADDER: Ladder = [
  ["rough", 1],
  ["solid", 2],
  ["grand", 3],
];

/** Rule B, once the upgrade's own rank is 3: the rank of the building it extends decides, on its own ladder. */
export const UPGRADE_BASE_LADDER: Ladder = TEN_RANK_LADDER.filter(
  ([s]) => s === "legendary" || s === "mythic",
);

export const DEEDS = [
  "dragon_lair",
  "heroes_hall",
  "champion_arena",
] as const satisfies readonly BuildingCode[];
