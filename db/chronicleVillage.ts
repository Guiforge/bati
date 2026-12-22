import { deviceMemory } from "@/modules/bati-save";
import { initialLevel } from "@/src/engine/quality/levels";
import type { SceneInput } from "@/src/engine/scene/types";
import { drawnLevels } from "@/src/village/drawn";
import { villageState } from "@/src/village/state";
import { getFirstSession } from "./completed";
import { getCrest } from "./crest";
import { getClaimedStages, getVillageBuildings, type VillageTier } from "./village";

/** The hero's village as the map draws it, by day, rebuilt as it stood at an instant. */
export async function chronicleVillage(at: Date, tier: VillageTier): Promise<SceneInput> {
  const [buildings, crest, firstSession, claimed] = await Promise.all([
    getVillageBuildings(at),
    getCrest(),
    getFirstSession(),
    getClaimedStages(),
  ]);
  const village = villageState({
    scene: { tier, buildings },
    // shortcut: the guardian is absent or as it is today, never younger; replay the crest at `at`
    // if a hero says January's picture shows a grown one.
    crest: crest && crest.revealedAt <= at ? crest : null,
    firstSession,
  });
  return {
    village,
    drawn: drawnLevels(village.buildings, claimed),
    growth: null,
    light: "day",
    band: "day",
    season: null,
    event: null,
    biome: "default",
    layers: { paintedGround: true, paintedForest: true, paintedDecor: true },
    mode: "map",
    day: 0,
    partyGathering: false,
    quality: initialLevel(deviceMemory()),
  };
}
