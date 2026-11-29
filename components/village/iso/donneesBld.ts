import type { BuildingData } from "@/components/village/iso/buildingData";
import type { BuildingCode } from "@/db/schema";
import { PEINTS } from "./peints";

/**
 * The buildings that go through the engine. The data comes from `PEINTS[code].donnees`, built from
 * building.json + hand.json.
 */
export const DONNEES_BLD: Partial<Record<BuildingCode, BuildingData>> = Object.fromEntries(
  Object.entries(PEINTS).map(([code, p]) => [code, p.donnees]),
);
