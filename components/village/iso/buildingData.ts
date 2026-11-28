/**
 * The per-building data of the buildings track (PROMPT.md §6), read from building.json + hand.json (donneesContenu.ts): rank add-ons, the gag slot,
 * light anchors and the clan mark position. One folder per building in content/village/buildings/, so two
 * buildings can be worked on in parallel. Nothing in the app reads these yet.
 *
 * Coordinates are px in the building's own canvas (constants/isoSpec.json), origin top left.
 */

import type { VisualStage } from "@/constants/buildingStages";
import type { BuildingCode } from "@/db/schema";

export type Point = readonly [x: number, y: number];

/** The clan mark's form by stage: pennant, banner, carved crest, glowing crest. Decor houses have none. */
export type Marque = "fanion" | "banniere" | "blasonSculpte" | "blasonLumineux";

/**
 * Rule B (an upgrade's look follows its base): any element can wait for the base building's rank
 * too. Left out, only the building's own rank counts.
 */
export interface DepuisBase {
  fromBase?: number;
}

/** True when `item` shows at `rang` for a base of rank `base`: the one test every data element goes through. */
export function atteint(
  item: DepuisBase & ({ rank: number } | { fromRank: number }),
  rang: number,
  base: number,
): boolean {
  const depuis = "rank" in item ? item.rank : item.fromRank;
  return rang >= depuis && base >= (item.fromBase ?? 0);
}

export interface AddOn extends DepuisBase {
  /** First rank that shows it. Add-ons add up within a stage and are never removed, except by `untilRank`. */
  rank: number;
  /**
   * The rank where a bigger piece replaces it (excluded). The three-overlay rule: at most three
   * overlays stand on a building, so an old piece leaves when the next one is painted over its place.
   */
  untilRank?: number;
  /** Sprite path under assets/images/village/iso/, or null while it is not painted. */
  sprite: string | null;
  /** Offset from the building's anchor, px. */
  anchorOffset: Point;
  /**
   * `sousAiles` stands in front of the tower and behind the sails (the map's `couches`), the one
   * layer between the two; `front` is in front of everything the map draws on the body.
   */
  layer: "behind" | "sousAiles" | "front";
  /** Name of a drawn animation, or null for a static piece. */
  animation: string | null;
}

/** One beat of the running gag. */
export interface GagBeat extends DepuisBase {
  rank: number;
  /** One sentence, as the card words it. */
  beat: string;
  sprite: string | null;
  /** Where this beat stands when it leaves the slot, canvas px. Left out: the slot. */
  at?: Point;
}

export interface LightAnchor extends DepuisBase {
  /**
   * `fire`, `crystal`, `beam` and `glyphe` breathe on the map's clock; `fenetre` is a window the
   * emissive pass cannot light (a fixed point, it never moves).
   */
  kind: "fire" | "crystal" | "beam" | "fenetre" | "glyphe";
  at: Point;
  fromRank: number;
  /** Breaths in a 5 s cycle, 1 to 3 (left out: 2), so a lamp, a crystal and a beam do not pulse together. */
  cycles?: 1 | 2 | 3;
  /** Also lit by day: the mythic stage's magic layer. Left out, the light is the night's. */
  parJour?: boolean;
}

/**
 * What will move in a later pass (smoke, lit windows, flags, wings, water, magic): the point is
 * posed now on the painting, nothing reads it yet. Canvas px, like the lights.
 */
export interface Ancre extends DepuisBase {
  kind: "smoke" | "fenetre" | "drapeau" | "aile" | "eau" | "magic";
  at: Point;
  fromRank: number;
}

/** A site teaser (PROMPT.md §6): the start of the next stage's element, on site from `fromRank` until `untilRank` (excluded), when the next painting paints it finished. */
export interface Teaser extends DepuisBase {
  fromRank: number;
  untilRank: number;
  /** Rule B: it also leaves when the base building reaches this rank (`untilRank` counts the own rank, capped at 3). */
  untilBase?: number;
  sprite: string | null;
  /** Offset from the building's anchor, px. */
  anchorOffset: Point;
}

/** The one object that only exists at night (a low moon, an aurora), keyed. */
export interface NightSprite extends DepuisBase {
  fromRank: number;
  sprite: string | null;
  anchorOffset: Point;
}

/** Where the keeper stands. It reacts to a show; it has no name and no lines. */
export interface GuardianSlot extends DepuisBase {
  fromRank: number;
  at: Point;
  sprite: string | null;
  /** The sprite by stage, when the keeper changes with the building (otherwise `sprite`). */
  sprites?: Partial<Record<VisualStage, string | null>>;
  /** Where it stands, by stage, when it moves house with the building (otherwise `at`). */
  poses?: Partial<Record<VisualStage, Point>>;
}

/** The site's scaffold of a stage being built, and where the build gag stands, by stage. */
export interface ChantierStade {
  /** The scaffold's anchor, offset from the building's anchor, px. Left out: the anchor itself. */
  echafaudage?: { anchorOffset: Point; sprite: string | null };
  /** The build gag's own slot while the scaffold stands. Left out: the gag slot. */
  gag?: { at: Point; sprite: string | null };
}

/**
 * The magic layer of a high rank, drawn in code on the map's one clock (nothing tappable, nothing
 * counted, still with reduced motion). Rings and the breath show by day too; the beam, the
 * fireflies and the constellations are the night's.
 */
export interface Magie extends DepuisBase {
  fromRank: number;
  /** Rings round a ground point, `rayon` dp: the outer one turns `sens` once in 8 s, the inner one the other way once in 12 s. */
  glyphes?: readonly { at: Point; rayon: number; sens: 1 | -1 }[];
  /** A soft two-colour beam standing on `at`, `haut` dp tall. */
  faisceau?: { at: Point; haut: number };
  /** A 15 % breath of a disc at `at`, hidden outside `zone` (x, y, w, h, canvas px). */
  souffle?: { zone: readonly [x: number, y: number, w: number, h: number]; at: Point };
  /** Fireflies of 3 dp, each on its own small drift round its point. */
  lucioles?: readonly Point[];
  /** Stars joined by thin lines; `blason`: the group is a crest (closed outline). */
  constellations?: readonly { points: readonly Point[]; blason?: boolean }[];
}

/**
 * What was measured on the painting of a building (new art only; old art keeps its Blender specs
 * in heights.json). Read first when present: ombres.ts `zoneOmbre` and the headroom test.
 * Tap zones already come from the sprite's mask and the light anchors are `lights`.
 */
export interface MesurePeinture {
  /** Top of the silhouette, px from the top of the canvas (0 or more: it must fit). */
  sommet: number;
  /** Where the building touches the ground, a convex polygon in grid units from the footprint's back corner. */
  contact: readonly Point[];
}

export interface BuildingData {
  code: BuildingCode;
  /** Measured on the painting; absent for old art, which reads heights.json. */
  mesure?: MesurePeinture;
  /** True while the entries are empty or invented for the shape: no art exists yet. */
  placeholder: boolean;
  addOns: readonly AddOn[];
  gag: {
    /** Where the slot sits, null until the maquette fixes it. */
    slot: Point | null;
    /** One beat per rank at most, ascending: each beat replaces the previous one in the slot. */
    beats: readonly GagBeat[];
  };
  lights: readonly LightAnchor[];
  /** Pennant (solid) to glowing crest (mythic) share one position. Null until fixed. */
  clanMark: Point | null;
  /** The buildings engine's extra layers (components/village/iso/batiment.ts); absent means none. */
  teasers?: readonly Teaser[];
  /** The night-only object, as a list: the last entry whose rank is reached stands. */
  nightSprites?: readonly NightSprite[];
  guardian?: GuardianSlot;
  /** The clan mark's sprite by form; a form with no entry draws nothing (never a vector stand-in). */
  clanMarkSprites?: Partial<Record<Marque, string>>;
  /** By the stage being built (the one the tap raises the building to). */
  chantier?: Partial<Record<VisualStage, ChantierStade>>;
  /** The sails' sheet by first rank (ascending): the last entry reached stands. Left out: the map's by stage. */
  ailes?: readonly (DepuisBase & { fromRank: number; sheet: string })[];
  /** The magic layer of the top rank(s). */
  magie?: Magie;
  /** Where what moves later stands (static for now). */
  ancres?: readonly Ancre[];
}

/** The sails' sheet showing at `rank`, or null when the data has none (the map's own by-stage sheet then). */
export function ailesAuRang(data: BuildingData, rank: number, base: number): string | null {
  return data.ailes?.filter((a) => atteint(a, rank, base)).at(-1)?.sheet ?? null;
}

/** Base ranks (rule B) at which something of the building changes: each one is a tap of its own. */
export function rangsDeBase(data: BuildingData): number[] {
  const rangs = new Set<number>();
  const items: readonly { fromBase?: number; untilBase?: number }[] = [
    ...data.addOns,
    ...data.gag.beats,
    ...data.lights,
    ...(data.teasers ?? []),
    ...(data.nightSprites ?? []),
    ...(data.guardian ? [data.guardian] : []),
  ];
  for (const x of items) {
    for (const n of [x.fromBase, x.untilBase]) if (n !== undefined && n > 0) rangs.add(n);
  }
  return [...rangs].sort((a, b) => a - b);
}

/** The one beat showing at `rank`: the latest beat not past it, or null before the first. */
export function gagBeatAt(
  data: BuildingData,
  rank: number,
  base: number = Number.POSITIVE_INFINITY,
): GagBeat | null {
  let shown: GagBeat | null = null;
  for (const b of data.gag.beats) if (atteint(b, rank, base)) shown = b;
  return shown;
}

/** True when the beats are strictly ascending by rank, so the slot holds one beat at a time. */
export function gagIsOneAtATime(data: BuildingData): boolean {
  return data.gag.beats.every((b, i) => i === 0 || b.rank > (data.gag.beats[i - 1]?.rank ?? 0));
}
