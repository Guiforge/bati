import type { getFirstSession } from "@/db/completed";
import type { Crest as DbCrest } from "@/db/crest";
import type { BuildingCode } from "@/db/schema";
import type { VillageScene } from "@/db/village";
import type { BuildingId, VillageState } from "@/src/engine/scene/types";

type Is<A extends B, B> = A;
// Both directions must hold: a building added on one side only fails to compile here.
type DbBuildingCode = Is<BuildingCode, BuildingId> & Is<BuildingId, BuildingCode>;

export const VILLAGE_STATE_VERSION = 1;

export type VillageStateInput = {
  scene: Pick<VillageScene, "tier"> & {
    buildings: readonly { code: DbBuildingCode; level: number }[];
  };
  crest: Pick<DbCrest, "animal" | "stage" | "evidence"> | null;
  /** The journal's first session, read through `getFirstSession`, the one reader of the seed. */
  firstSession: Awaited<ReturnType<typeof getFirstSession>>;
};

export function villageState({ scene, crest, firstSession }: VillageStateInput): VillageState {
  return {
    schemaVersion: VILLAGE_STATE_VERSION,
    villageLevel: scene.tier,
    // Object.fromEntries types keys as string; the keys are BuildingId by the equality above, and getVillageBuildings lists every code.
    buildings: Object.fromEntries(
      scene.buildings.map((b) => [b.code, b.level]),
    ) as VillageState["buildings"],
    crest: crest && { animal: crest.animal, stage: crest.stage },
    vocation: crest?.evidence.boarQuarters?.[0] ?? null,
    seed: seedOf(firstSession),
    earned: [],
    residents: [],
  };
}

export function seedOf(firstSession: VillageStateInput["firstSession"]): number {
  if (!firstSession) return 0;
  const text = firstSession.uuid ?? String(firstSession.performedAt.getTime());
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}
