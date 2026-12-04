/**
 * The building stage table of the buildings track (docs/designs/village-buildings/PROMPT.md §6):
 * visual data only. Ranks, thresholds, XP and unlock rules never move.
 *
 * Nothing in the app reads this yet. `buildingStageFor()` answers with the old mapping
 * (`buildingStage()` in constants/buildingLevels.ts, an upgrade clamped to `solid`) while
 * `BUILDING_STAGES_RULE` is "old", so wiring it in later is a change of one constant per rule.
 */
import { type BuildingCode, buildingDefinitions } from "@/db/schema";
import { buildingCeiling, buildingStage } from "./buildingLevels";
import { BATIMENT_MOTEUR } from "./isoPoc";
import {
  DEED_LADDER,
  DEEDS,
  type Ladder,
  TEN_RANK_LADDER,
  UPGRADE_BASE_LADDER,
  UPGRADE_LADDER,
  type VisualStage,
} from "./stageLadders";

export {
  DEED_LADDER,
  DEEDS,
  TEN_RANK_LADDER,
  UPGRADE_BASE_LADDER,
  UPGRADE_LADDER,
  type VisualStage,
} from "./stageLadders";

/** "old" is today's rank to rough/solid/grand; A and B are the two upgrade rules of §6. */
export type StageRule = "old" | "A" | "B";

// Guillaume chose B (rank of the base building decides an upgrade's last stages). It rides with the
// engine flag: off in every published build, so the old mapping is what ships until the engine does.
export const BUILDING_STAGES_RULE: StageRule = BATIMENT_MOTEUR ? "B" : "old";

function lookup(ladder: Ladder, rank: number, fallback: VisualStage): VisualStage {
  let stage = fallback;
  for (const [s, from] of ladder) if (rank >= from) stage = s;
  return stage;
}

/** The building an upgrade extends, read from the unlock rule so the pairing has one source. */
export function baseOf(code: BuildingCode): BuildingCode | null {
  const def = buildingDefinitions[code];
  return def.tier === 3 ? def.prerequisiteBuilding : null;
}

export function isDeed(code: BuildingCode): boolean {
  return (DEEDS as readonly string[]).includes(code);
}

/** The old look: the rank mapping, an upgrade (two paintings) never past `solid`. */
function oldStage(code: BuildingCode, rank: number): VisualStage {
  const stage = buildingStage(rank);
  return baseOf(code) !== null && stage === "grand" ? "solid" : stage;
}

/**
 * The stage a building shows at `rank`. `baseRank` is the rank of the building an upgrade extends
 * (rule B only; left out it counts as 0, so the upgrade stays at its own stage).
 * A rank past the ceiling counts as the ceiling: today's data never goes past it.
 */
export function buildingStageFor(
  code: BuildingCode,
  rank: number,
  baseRank = 0,
  rule: StageRule = BUILDING_STAGES_RULE,
): VisualStage {
  if (rule === "old") return oldStage(code, rank);
  const r = Math.min(rank, buildingCeiling({ tier: buildingDefinitions[code].tier, code }));
  if (baseOf(code) !== null) {
    const own = lookup(UPGRADE_LADDER, r, "rough");
    return rule === "B" && own === "grand" ? lookup(UPGRADE_BASE_LADDER, baseRank, "grand") : own;
  }
  return lookup(isDeed(code) ? DEED_LADDER : TEN_RANK_LADDER, r, "rough");
}
