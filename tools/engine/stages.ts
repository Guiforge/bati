// The visual stage a building shows, rule B, as constants/buildingStages.ts buildingStageFor reads it (that module
// imports constants/isoPoc.ts, and that expo-file-system, so a node script cannot import it). The ladders are one
// copy, constants/stageLadders.ts; an equivalence test against buildingStageFor holds the lookup.

import { buildingCeiling, MAX_BUILDING_LEVEL } from "../../constants/buildingLevels";
import {
  DEED_LADDER as DEED,
  DEEDS as DEED_CODES,
  type Ladder,
  TEN_RANK_LADDER as TEN_RANK,
  UPGRADE_LADDER as UPGRADE,
  UPGRADE_BASE_LADDER as UPGRADE_BASE,
} from "../../constants/stageLadders";
import { type BuildingCode, buildingDefinitions } from "../../db/schema";
import { at0 } from "./at0";

export const STAGES = ["rough", "solid", "grand", "legendary", "mythic"] as const;
export type Stage = (typeof STAGES)[number];
const DEEDS: readonly string[] = DEED_CODES;

const lookup = (ladder: Ladder, rank: number, fallback: Stage): Stage =>
  ladder.reduce<Stage>((s, [stage, from]) => (rank >= from ? stage : s), fallback);

export function stageFor(code: BuildingCode, rank: number, base = 0): Stage {
  const def = buildingDefinitions[code];
  const r = Math.min(rank, buildingCeiling({ tier: def.tier, code }));
  if (def.tier === 3) {
    const own = lookup(UPGRADE, r, "rough");
    return own === "grand" ? lookup(UPGRADE_BASE, base, "grand") : own;
  }
  return lookup(DEEDS.includes(code) ? DEED : TEN_RANK, r, "rough");
}

/** The stages the ladder reaches over every rank and base rank. */
export function reachedStages(code: BuildingCode): Stage[] {
  if (!Object.hasOwn(buildingDefinitions, code)) return []; // G8L-48: the monument has no ladder, only crowns
  const seen = new Set<Stage>();
  for (let rank = 0; rank <= MAX_BUILDING_LEVEL; rank++)
    for (let base = 0; base <= MAX_BUILDING_LEVEL; base++) seen.add(stageFor(code, rank, base));
  return STAGES.filter((s) => seen.has(s));
}

/** The first rank of each stage on a ten-rank ladder, as `--stage-map` names it. */
export type StageMap = Readonly<Record<Stage, number>>;

/** The ten-rank map before G8L-77 (legendary 7-9, mythic 10), kept so "before" stills stay reproducible. */
export const OLD_STAGE_MAP = "2-4-6-9";

/**
 * G8L-77's `png --stage-map a-b-c-d`, a what-if for stills only: rough to rank a, solid to b, grand to c, legendary to
 * d, mythic above (the app's is 2-4-6-8; `old` names OLD_STAGE_MAP). Null when the value is not four rising ranks
 * under 10.
 */
export function stageMapOf(raw: string): StageMap | null {
  const value = raw === "old" ? OLD_STAGE_MAP : raw;
  const tops = value.split("-").map(Number);
  const ok =
    /^\d+-\d+-\d+-\d+$/.test(value) &&
    tops.every((t, i) => t >= (i === 0 ? 1 : at0(tops, i - 1) + 1) && t <= 9);
  return ok
    ? (Object.fromEntries(
        STAGES.map((s, i) => [s, i === 0 ? 1 : at0(tops, i - 1) + 1]),
      ) as StageMap)
    : null;
}

/**
 * The rank a ten-rank building is drawn at so that it shows the stage `map` gives `rank`: the rank itself when both maps
 * agree, else the app's first rank of that stage (its last, for a stage the what-if map lowers). Drawing the app's own
 * rank keeps every gate of the content (add-ons, effects, rigs, keyed on the same thresholds) with its painting, so no
 * ladder or content is touched. A deed's ladder and an upgrade's own three ranks are not ten-rank ladders: unchanged.
 * An upgrade's base is its prerequisite's rank: pass the prerequisite's code.
 */
export function drawnRank(code: string, rank: number, map: StageMap): number {
  if (!Object.hasOwn(buildingDefinitions, code) || DEEDS.includes(code)) return rank;
  if (buildingDefinitions[code as BuildingCode].tier === 3 || rank < 1) return rank;
  const app = lookup(TEN_RANK, rank, "rough");
  const want = lookup(
    STAGES.map((st) => [st, map[st]] as const),
    rank,
    "rough",
  );
  if (app === want) return rank;
  const at = STAGES.indexOf(want);
  const from = (st: Stage | undefined) =>
    TEN_RANK.find(([x]) => x === st)?.[1] ?? MAX_BUILDING_LEVEL + 1;
  return at > STAGES.indexOf(app) ? from(want) : from(STAGES[at + 1]) - 1;
}
