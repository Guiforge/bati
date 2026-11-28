import { batimentEssai } from "@/components/village/iso/batimentEssai";
import type { BuildingData } from "@/components/village/iso/buildingData";
import { BATIMENT_MOTEUR } from "@/constants/isoPoc";
import type { BuildingCode } from "@/db/schema";
import { PEINTS } from "./peints";

/**
 * The buildings that go through the engine. The data comes from `PEINTS[code].donnees`, built from
 * building.json + hand.json.
 */
export const DONNEES_BLD: Partial<Record<BuildingCode, BuildingData>> = Object.fromEntries(
  Object.entries(PEINTS).map(([code, p]) => [code, p.donnees]),
);

/**
 * What BatimentSeul (the capture screen, never the village) serves for `code`: the listed data,
 * else the test building standing in for the windmill. Nothing at all while the engine flag is off.
 */
export function donneesSeul(code: BuildingCode): BuildingData | undefined {
  if (!BATIMENT_MOTEUR) return undefined;
  return DONNEES_BLD[code] ?? (code === batimentEssai.code ? batimentEssai : undefined);
}
