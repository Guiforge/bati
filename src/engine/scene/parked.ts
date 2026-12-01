// G8L-33 quiet village: what the composer leaves out of the picture (compose.ts, after each part is built, so the
// parts' own functions and their tests stay whole) (owner, 2026-11-26: props, gags and small extra
// animations wait for the end-of-project pass, the village must look good without them first). Nothing here is
// deleted: the art files, the decor.json rows, the district quotas, the dressing kits, the presets and the terrain
// stamps all stay in content. Un-park one piece: delete its line here, then `npm run content` (the generated draw
// order is composed with this list). __tests__/engine-scene-parked.test.ts holds every name to something content has.
import type { Point } from "../core/projection";
import type { Entity } from "./types";

/** decor.json props by id (G8L-69: six street lanterns of the outer streets, 18 -> 12 at 11 and 12, the ones by
 * the square, the main streets and the gates kept; G8L-79: six more, 11 -> 5, a second lamp at each gate, the
 * avenue's (it stood on the south gate's lamp on screen) and the outer ones, those at the gates and the crossings kept;
 * wave 18: 11,16 too, R2-ART-02: 15,11 (gatehouse), 11,16 and 13,15 (rampart) back, a level-tied lamp on a rampart cell, 5 -> 4; round 7: 19,15, which lit a dead end at the closed south-east corner,
 * the market's own three lamps standing among its stalls from 8): the small props and the GROWTH scenery that reads as buildings (the monument is the campfire's crown since G8L-35, never parked). */
const props = [
  "decor:bottes_de_foin_1@-2,5",
  "decor:bottes_de_foin_2@1,3",
  "decor:caisses_1@16,19",
  "decor:caisses_2@6,9",
  "decor:charrette_1@-8,1",
  "decor:charrette_1@18,22",
  "decor:chat_1@-2,6",
  "decor:cloture_1@-8,-3",
  "decor:epouvantail_2@-3,5",
  "decor:etal_1@1,-1",
  "decor:etal_1@10,9",
  "decor:etal_1@9,12",
  "decor:lanterne_1@9,11",
  "decor:lanterne_2@-1,-7",
  "decor:lanterne_2@-2,-5",
  "decor:lanterne_2@-3,8",
  "decor:lanterne_2@1,-2",
  "decor:lanterne_2@1,-3",
  "decor:lanterne_2@1,0",
  "decor:lanterne_2@1,4",
  "decor:lanterne_2@13,18",
  "decor:lanterne_2@19,15",
  "decor:lanterne_2@19,5",
  "decor:lanterne_2@2,3",
  "decor:lanterne_2@2,8",
  "decor:lanterne_2@4,-2",
  "decor:lanterne_2@6,-3",
  "decor:lanterne_2@7,11",
  "decor:linge_1@4,14",
  "decor:pecheur_1@2,13",
  "decor:piece_a1b@-12,-16",
  "decor:piece_a1b@-17,-17",
  "decor:piece_a1b@-20,-17",
  "decor:piece_a1b@-6,13",
  "decor:piece_a1b@-7,15",
  "decor:piece_a1b@-9,-14",
  "decor:piece_bourg_f_v1@-11,-8",
  "decor:piece_ferme3_f_v1@-12,-2",
  "decor:piece_ferme3_f_v2@-15,0",
  "decor:poteau_indicateur_1@0,11",
  "decor:potager_1@-3,4",
  "decor:poulailler_2@-3,6",
  "decor:ratelier_1@15,14",
  "decor:renard_1@1,5",
  "decor:sacs_de_grain_1@-6,0",
  "decor:sacs_de_grain_2@5,11",
  "decor:sacs_de_grain_3@-2,6",
  "decor:tas_de_bois_2@4,11",
  "decor:tonneaux_1@6,8",
  "decor:tonneaux_3@-4,-7",
];

export const PARKED = {
  props: new Set<string>(props),
  /** Life files (content/village/life) the wave plans no actor for. birds: the crossing shadow read as a flat bird on the
   * phone (owner, 2026-11-30); real painted birds are queued. Un-park by deleting the line. */
  life: new Set<string>(["birds"]),
  /** District genres (square.ts): the hamlet's houses, shops, workshops and walls, their cottage smoke with them. */
  districts: new Set<string>(["house", "shop", "wall", "workshop"]),
  /** Yard props (`skirtPiece`) by the art name dressing.json's kits draw. */
  yardProps: new Set<string>(["menhir_1", "rochers_a"]),
  /** Effect presets that read as vector (no painting, no glow); painted flames and smoke, sails, rigs and glows stay. */
  effects: new Set<string>([
    "banner",
    // the motion budget (G8 life pass): the high road's falls and the fountain's splash specks, the least seen
    "drops",
    "embers",
    "falls",
    "motes",
    "runes",
    "sparks",
    "star",
  ]),
  /** layout.json terrain stamps that only gave the parked off-island pieces of 10 to 12 a footprint and a shadow (G8L-11b). */
  terrain: new Set<string>([
    "terrain_10.t10",
    "terrain_10.t11",
    "terrain_11.t10",
    "terrain_11.t11",
    "terrain_11.t12",
    "terrain_21.t12",
  ]),
} as const;

/** False for an entity the list parks: a decor prop, a district piece, a yard prop. */
export const shown = (e: Entity) =>
  !PARKED.props.has(e.id) &&
  !(
    e.configId.startsWith("district.") && PARKED.districts.has(e.configId.slice("district.".length))
  ) &&
  !(e.kind === "skirtPiece" && PARKED.yardProps.has(String(e.traits.piece)));

/** The entity without its parked effects (a building's sparks, a ribbon's shimmer). */
export function unparked(e: Entity): Entity {
  const effects = e.traits.effects;
  if (!effects?.some((f) => PARKED.effects.has(f.use))) return e;
  return {
    ...e,
    traits: { ...e.traits, effects: effects.filter((f) => !PARKED.effects.has(f.use)) },
  };
}

const footOf = (r: { x: number; y: number; w: number; h: number }): Point => [
  r.x + r.w / 2,
  r.y + r.h,
];

/** The building whose painting's foot is nearest `p` (map dp): the one a resting figure there belongs to. */
export function hostOf(p: Point, objects: readonly Entity[]): string | undefined {
  let best: string | undefined;
  let d = Number.POSITIVE_INFINITY;
  for (const b of objects) {
    if (b.kind !== "building") continue;
    const [x, y] = footOf(b.pose);
    const dd = (x - p[0]) ** 2 + (y - p[1]) ** 2;
    if (dd < d) [d, best] = [dd, b.configId];
  }
  return best;
}

/** The buildings `inhabitants` already rest by (a pair's quiet half draws nothing and counts for none). */
export const restingHosts = (inhabitants: readonly Entity[], objects: readonly Entity[]) =>
  new Set(
    inhabitants
      .filter((e) => e.kind === "inhabitant" && e.slot.length > 0)
      .map((e) => hostOf(footOf(e.pose), objects)),
  );

/** G8L-33: at most one resting figure per building, the first placed; a pair's quiet half stays with its painter. */
export function oneResidentPerBuilding(
  placed: readonly Entity[],
  objects: readonly Entity[],
): Entity[] {
  const taken = new Set<string | undefined>();
  const pairs = new Set<string>();
  const pair = (e: Entity) => `${e.footprint.corner}+${e.footprint.size}`;
  return placed.filter((e) => {
    if (e.slot.length === 0) return pairs.has(pair(e));
    const host = hostOf(footOf(e.pose), objects);
    if (taken.has(host)) return false;
    taken.add(host);
    pairs.add(pair(e));
    return true;
  });
}
