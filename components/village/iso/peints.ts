// The painted buildings of the buildings track: the sprites of every stage (legendary and mythic
// included), the elements (teasers, gag beats) and the engine's data, one entry per building, built from
// content/village/buildings/<id>/masks.json and the generated index (building.json parsed, hand.json over the export's points). A building whose flag (constants/isoPoc.ts BLD_PEINTS) is off is not
// listed here, so every reader sees the map of today.

import type { BuildingData } from "@/components/village/iso/buildingData";
import { donneesDepuisContenu } from "@/components/village/iso/donneesContenu";
import { ELEMENTS_PEINTS } from "@/components/village/iso/elementsPeints";
import type { VisualStage } from "@/constants/buildingStages";
import { BLD_PEINTS } from "@/constants/isoPoc";
import archery_rangeMasks from "@/content/village/buildings/archery_range/masks.json";
import armoryMasks from "@/content/village/buildings/armory/masks.json";
import barnMasks from "@/content/village/buildings/barn/masks.json";
import campfireMasks from "@/content/village/buildings/campfire/masks.json";
import castle_wallMasks from "@/content/village/buildings/castle_wall/masks.json";
import champion_arenaMasks from "@/content/village/buildings/champion_arena/masks.json";
import dragon_lairMasks from "@/content/village/buildings/dragon_lair/masks.json";
import druid_groveMasks from "@/content/village/buildings/druid_grove/masks.json";
import farmMasks from "@/content/village/buildings/farm/masks.json";
import forgeMasks from "@/content/village/buildings/forge/masks.json";
import fountainMasks from "@/content/village/buildings/fountain/masks.json";
import heroes_hallMasks from "@/content/village/buildings/heroes_hall/masks.json";
import high_roadMasks from "@/content/village/buildings/high_road/masks.json";
import observatoryMasks from "@/content/village/buildings/observatory/masks.json";
import quarryMasks from "@/content/village/buildings/quarry/masks.json";
import tentMasks from "@/content/village/buildings/tent/masks.json";
import training_dummyMasks from "@/content/village/buildings/training_dummy/masks.json";
import watchtowerMasks from "@/content/village/buildings/watchtower/masks.json";
import wellMasks from "@/content/village/buildings/well/masks.json";
import windmillMasks from "@/content/village/buildings/windmill/masks.json";
import wizard_towerMasks from "@/content/village/buildings/wizard_tower/masks.json";
import { art, buildingOf } from "@/content/village/generated/index.dev";
import { type BuildingCode, buildingCodes } from "@/db/schema";
import type { Ambiance, SpriteIso } from "./isoSpec";
import type { Masque } from "./tapBatiment";

export type PeintBld = {
  stades: Readonly<Partial<Record<VisualStage, Record<Ambiance, SpriteIso>>>>;
  /** By the data's sprite path (`elements/teaser_r2`): the image by light and its size, canvas px. */
  elements: Readonly<
    Record<string, { jour: number; nuit: number; size: readonly [w: number, h: number] }>
  >;
  /** A windmill's sail sheet by stage (anchor on the hub): the sprite's `ailes` pivot says where it turns. */
  ailes?: Readonly<Partial<Record<VisualStage, Record<Ambiance, SpriteIso>>>>;
  donnees: BuildingData;
};

/** Each folder's masks.json: the silhouettes, the contact and the export's points. */
const MASQUES = {
  campfire: campfireMasks,
  observatory: observatoryMasks,
  training_dummy: training_dummyMasks,
  wizard_tower: wizard_towerMasks,
  high_road: high_roadMasks,
  archery_range: archery_rangeMasks,
  watchtower: watchtowerMasks,
  forge: forgeMasks,
  armory: armoryMasks,
  barn: barnMasks,
  quarry: quarryMasks,
  castle_wall: castle_wallMasks,
  dragon_lair: dragon_lairMasks,
  heroes_hall: heroes_hallMasks,
  champion_arena: champion_arenaMasks,
  windmill: windmillMasks,
  tent: tentMasks,
  druid_grove: druid_groveMasks,
  farm: farmMasks,
  well: wellMasks,
  fountain: fountainMasks,
};

/** Every building as the generated dev index holds it: building.json parsed, its defaults applied (feux.ts reads it too). */
export const BATIMENTS = Object.fromEntries(
  buildingCodes.map((code) => [code, buildingOf(code)]),
) as Record<BuildingCode, ReturnType<typeof buildingOf>>;

const ETAPES = ["rough", "solid", "grand", "legendary", "mythic"] as const;

type Lumiere = { anchor: readonly number[]; h: number; src: number; w: number };
const INDEX = art.buildings as Record<
  BuildingCode,
  Partial<Record<VisualStage, { day: Lumiere; night: Lumiere }>>
>;

const peintDeCode = (code: BuildingCode): PeintBld => {
  const masks = MASQUES[code];
  // The export's points with hand.json's over them, as the generator merges them.
  const { hand } = BATIMENTS[code];
  const stades: Partial<Record<VisualStage, Record<Ambiance, SpriteIso>>> = {};
  for (const stade of ETAPES) {
    const lights = INDEX[code][stade];
    if (!lights) continue;
    const pivot = (hand.points as Record<string, readonly number[] | undefined>)[`hub_${stade}`];
    const sprite = (l: Lumiere): SpriteIso => ({
      image: l.src,
      anchor: [l.anchor[0] ?? 0, l.anchor[1] ?? 0],
      size: [l.w, l.h],
      ombre: [],
      masque: (masks.masks as Partial<Record<VisualStage, Masque>>)[stade],
      ...(pivot
        ? { ailes: { pivot: [pivot[0] ?? 0, pivot[1] ?? 0], pivotGrille: [0, 0, 0], echelle: 1 } }
        : {}),
    });
    stades[stade] = { jour: sprite(lights.day), nuit: sprite(lights.night) };
  }
  return {
    stades,
    ...ELEMENTS_PEINTS[code],
    donnees: donneesDepuisContenu(BATIMENTS[code], hand, masks),
  };
};

/** Every painted building, flag on or off: what the tests and the capture tools read. */
export const PEINTURES = Object.fromEntries(
  (Object.keys(MASQUES) as BuildingCode[]).map((code) => [code, peintDeCode(code)]),
) as Record<BuildingCode, PeintBld>;

/** The painted buildings that are switched on. */
export const PEINTS: Partial<Record<BuildingCode, PeintBld>> = Object.fromEntries(
  Object.entries(PEINTURES).filter(([code]) => BLD_PEINTS[code]),
);

/** The painted sprite of a stage in a light, when the building is painted and on. */
export const peintDe = (code: BuildingCode, stade: VisualStage, vie: Ambiance) =>
  PEINTS[code]?.stades[stade]?.[vie];

/** The painted sail sheet of a stage in a light (a windmill), when the building is painted and on. */
export const ailesPeintes = (code: BuildingCode, stade: VisualStage, vie: Ambiance) =>
  PEINTS[code]?.ailes?.[stade]?.[vie];
