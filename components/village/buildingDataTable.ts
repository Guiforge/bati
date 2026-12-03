import type { BuildingData } from "@/components/village/buildingData";
import { PEINTS } from "@/components/village/paintedBuildings";
import type { BuildingCode } from "@/db/schema";

/**
 * The buildings that go through the engine. The data comes from `PEINTS[code].donnees`, built from
 * building.json + hand.json.
 */
export const DONNEES_BLD: Partial<Record<BuildingCode, BuildingData>> = Object.fromEntries(
  Object.entries(PEINTS).map(([code, p]) => [code, p.donnees]),
);
