// The typed reader of constants/isoSpec.json, the one source of the iso grammar (the Python
// pipeline reads the same file), and of content/village/map/ambiances.json, which holds the
// ambiances, the biomes and the life by ambiance under English keys. JSON imports widen every string, so names are checked here
// at load and a bad spec throws on import instead of drawing something wrong.

import { buildingOf } from "@/components/village/engine/content";
import { buildingCeiling, buildingStage } from "@/constants/buildingLevels";
import raw from "@/constants/isoSpec.json";
import { rawColors } from "@/constants/rawColors";
import ambiancesJson from "@/content/village/map/ambiances.json";
import {
  type BuildingCode,
  type BuildingTier,
  buildingCodes,
  buildingDefinitions,
} from "@/db/schema";
import type { Masque } from "./tapBatiment";

export type Ambiance = "nuit" | "jour";
/** `defautNuit` is `defaut` with the vector ground's night tokens (rawColors `<token>Nuit`): the tiles take it by night. */
export type Biome = "defaut" | "defautNuit";
export type Stade = "rough" | "solid" | "grand";
export type CoucheBatiment =
  | "sol"
  | "ombre"
  | "flaques"
  | "sprite"
  | "decorSaison"
  | "effets"
  | "ui";
export type Effet = "flamme" | "fumee" | "ailes" | "banniere";
export type ExportStade =
  | "volumes"
  | "masqueEmissif"
  | "pointsAccroche"
  | "masqueToit"
  | "ombre"
  | "flaques"
  | "masqueTap"
  | "ancrage";
export type NomAccroche = "faite" | "porte" | "cheminee" | "avantToits";
export type TokenCouleur = keyof typeof rawColors;

/** A point in sprite pixels, origin at the sprite's top left. */
export type PointSprite = readonly [x: number, y: number];
/** A point in grid units relative to the footprint's back corner, z up. */
export type PointGrille = readonly [gx: number, gy: number, z: number];

/** One form of a stage's anchor points: null when the stage has no such part (sails have none). */
type Accroches<P> = {
  faite: P | null;
  porte: P | null;
  cheminee: P | null;
  avantToits: readonly P[];
};

/** `pointsAccroche` of a stage's .anchor.json export, in sprite px and in grid units. */
export type PointsAccroche = {
  px: Accroches<PointSprite>;
  grid: Accroches<PointGrille>;
  /** Flame base: the hearth's top-face middle, half its width in px. Null without a fire or ember. */
  foyer: { px: PointSprite; grid: PointGrille; demiLargeur: number } | null;
  /** Lit windows the camera sees; `gauche` faces +gy, `droite` faces +gx. Sizes in px. */
  fenetres: readonly {
    px: PointSprite;
    grid: PointGrille;
    largeur: number;
    hauteur: number;
    face: "gauche" | "droite";
  }[];
};

/** One primitive of a stage's `volumes` export: convex, so its shadow is the hull of its vertices' shadows. */
export type Volume = {
  vertices: readonly PointGrille[];
  emissive: boolean;
  noShadow: boolean;
};

/**
 * An image the map poses (mock-up from blender, then the painted sprite under the same name),
 * with what the app needs from its sidecar and exports. Listed in maquettes.ts.
 */
export type SpriteIso = {
  /** Metro asset id. */
  image: number;
  /**
   * Canvas px of the point posed on the grid, by its canvas's `anchor` in isoSpec.json: the
   * footprint's bottom corner (`footprintBottom`), the canvas centre (`center`, sails and the
   * cascade's sheet), or the cell's centre (`cellCenter`, villagers).
   */
  anchor: readonly [x: number, y: number];
  size: readonly [w: number, h: number];
  /** Canvas px per grid px when the canvas is drawn larger (isoSpec.json `pxScale`, 2 for villagers): posed at 1 / pxScale. */
  pxScale?: number;
  /**
   * Export `ombre`: one convex ground polygon per part, flat `[gx, gy, gx, gy, …]` in grid units
   * from the footprint's back corner; a part whose shadow lies in another's is left out.
   */
  ombre: readonly (readonly number[])[];
  /**
   * A painted stage's own shadow on the top of its socle (ombres.ts `ombreSocle`, under the moon):
   * the socle's height in grid units, and disjoint convex pieces flat `[gx, gy, …]` in grid units
   * from the footprint's back corner. Painted sprites only: a mock-up's render carries it.
   * shortcut: baked for the moon, nothing re-lights it for `jour`; regenerate the index then, or
   * ship the volumes as the sails' are.
   */
  socle?: { hauteur: number; ombre: readonly (readonly number[])[] };
  /** The sidecar's tap mask (buildings' stages only), hex rows: tapBatiment.ts reads it. */
  masque?: Masque;
  /** A windmill stage: where the sails turn, in sprite px and in grid units, and their scale. */
  ailes?: { pivot: readonly [x: number, y: number]; pivotGrille: PointGrille; echelle: number };
  /** Sails only: their volumes about the hub, to recompute their shadow at any angle. */
  volumes?: readonly Volume[];
};

export type AmbianceSpec = {
  lumiere: typeof raw.moon;
  tons: typeof raw.tones;
  matieres: typeof raw.materials;
  emissifs: typeof raw.emissive;
  flaques: typeof raw.pools;
};

export type VarianteSol = { couleur: TokenCouleur; poids: number };
export type GenreDecal =
  | "touffe"
  | "fleur"
  | "caillou"
  | "feuille"
  | "buisson"
  | "herbeHaute"
  | "rocaille";
export type VariantesSpec = {
  graine: number;
  /** Size in cells of the lawn's soft patches (a value noise on a grid of this period). */
  tache: number;
  herbe: readonly VarianteSol[];
  chemin: readonly VarianteSol[];
  terre: readonly VarianteSol[];
  decals: Record<GenreDecal, VarianteSol & { surChemin: boolean; trait: number }>;
  chance: number;
  chanceBord: number;
  bordChemin: TokenCouleur;
  /** A path-edge pebble: half-axes and ink width, in dp. */
  galet: { rx: number; ry: number; trait: number };
  assombri: { couleur: TokenCouleur; opacites: readonly number[] };
};

// French keys of a biome's colours, each to the English key of ambiances.json that holds it.
const NOMS_SOL = {
  herbe: "grass",
  herbeAlt: "grassAlt",
  herbeOmbre: "grassShadow",
  chemin: "path",
  cheminOmbre: "pathShadow",
  falaise: "cliff",
  falaiseOmbre: "cliffShadow",
  flaque: "pool",
  encre: "ink",
  parcelle: "plot",
  socleOmbre: "plinthShadow",
  rueEmpierree: "stonedStreet",
  ruePave: "pavedStreet",
  lisiere: "forestEdge",
} as const;
const NOMS_FEU = {
  flamme: "flame",
  coeur: "core",
  lueur: "glow",
  fumee: "smoke",
  encre: "ink",
} as const;
const NOMS_FIERTE = {
  tissu: "cloth",
  lisere: "trim",
  hampe: "pole",
  eclat: "glint",
  fenetre: "window",
  encre: "ink",
} as const;
const NOMS_VIVANT = { luciole: "firefly" } as const;
const NOMS_DECORS = { arbre: "tree", bosquet: "grove", rochers: "rocks" } as const;
const NOMS_EAU = {
  eau: "water",
  eauOmbre: "waterShadow",
  coeur: "core",
  ecume: "foam",
  voile: "veil",
  berge: "bank",
  bergeOmbre: "bankShadow",
} as const;
const NOMS_MONDE = {
  foretLoin: "farForest",
  foretSol: "forestGround",
  arbreRond: "roundTree",
  arbreConifere: "conifer",
  arbreClair: "paleTree",
  tronc: "trunk",
  roche: "rock",
  voile: "veil",
  voileNul: "veilNone",
  encre: "ink",
} as const;

export type BiomeSpec = {
  variantes: VariantesSpec;
  sol: Record<keyof typeof NOMS_SOL, TokenCouleur>;
  /** The drawn fire and smoke (FeuxDessines.tsx): flame, core, ground glow, smoke, ink. */
  feu: Record<keyof typeof NOMS_FEU, TokenCouleur>;
  /** A last stage's pride (Fierte.tsx): banner cloth, gold trim, pole, glint, warm windows, ink. */
  fierte: Record<keyof typeof NOMS_FIERTE, TokenCouleur>;
  /** The small lives (petitsDetails.tsx): fireflies. */
  vivant: Record<keyof typeof NOMS_VIVANT, TokenCouleur>;
  decors: {
    /** The folder part of a decor image's key (pieces.ts). */
    famille: string;
    couleurs: Record<keyof typeof NOMS_DECORS, TokenCouleur>;
  };
  eau: {
    famille: string;
    couleurs: Record<keyof typeof NOMS_EAU, TokenCouleur>;
  };
  /** The world around the island (monde.ts): its seed and colours. */
  monde: {
    graine: number;
    couleurs: Record<keyof typeof NOMS_MONDE, TokenCouleur>;
  };
};

export type BatimentIso = {
  tier: BuildingTier;
  stades: readonly Stade[];
  /** Footprint in cells, set by L0-T03. */
  emprise: readonly [number, number] | null;
  /** What makes it recognisable at 30 % zoom (checklist item 7). */
  repere: string;
};

function unDe<T extends string>(permis: readonly T[], valeur: string, ou: string): T {
  const trouve = permis.find((p) => p === valeur);
  if (trouve === undefined) throw new Error(`${ou}: "${valeur}" not in ${permis.join(", ")}`);
  return trouve;
}

function liste<T extends string>(
  permis: readonly T[],
  valeurs: readonly string[],
  ou: string,
): T[] {
  return valeurs.map((v) => unDe(permis, v, ou));
}

// Checked at load; nothing reads the list yet.
liste(["night", "day"], ambiancesJson.allowed, "ambiances.json allowed");

export const NOM_IMAGE = raw.nomImage;

/** `nomImage` with any name in the stage's place: a piece is `<famille>/<nom>.<ambiance>.webp`. */
export function nomFichier(slug: string, nom: string, ambiance: Ambiance): string {
  return NOM_IMAGE.replaceAll("<slug>", slug)
    .replaceAll("<stade>", nom)
    .replaceAll("<ambiance>", ambiance);
}

/** The file of one painted stage: `<slug>/<stade>.<ambiance>.webp`. */
export const nomImage = (slug: string, stade: Stade, ambiance: Ambiance): string =>
  nomFichier(slug, stade, ambiance);

// shortcut: nuit's blocks live at the top level of isoSpec.json because scripts/iso/*.py read
// them there; ambiances.json `night` names them and this checks the names. Move them into
// ambiances.json when `jour` arrives.
function nuit(): AmbianceSpec {
  const refs = ambiancesJson.night;
  const attendu = {
    light: "moon",
    tones: "tones",
    materials: "materials",
    emissive: "emissive",
    pools: "pools",
  };
  for (const [champ, bloc] of Object.entries(attendu)) {
    if (refs[champ as keyof typeof refs] !== bloc)
      throw new Error(`ambiances.json night.${champ} must be "${bloc}"`);
  }
  return {
    lumiere: raw.moon,
    tons: raw.tones,
    matieres: raw.materials,
    emissifs: raw.emissive,
    flaques: raw.pools,
  };
}

const viePour = (l: typeof ambiancesJson.life.night): VieAmbiance => ({
  lucioles: l.fireflies,
  lueurFeux: l.fireGlow,
  animaux: l.animals,
  oiseaux: l.birds,
});

/** What the app draws by ambiance beyond the images (ambiances.json `life`). */
export type VieAmbiance = {
  lucioles: boolean;
  lueurFeux: boolean;
  /** The small animals walk a little in a wave. */
  animaux: boolean;
  /** Birds land on some roofs: by day only. */
  oiseaux: boolean;
};
const vie: Record<Ambiance, VieAmbiance> = {
  nuit: viePour(ambiancesJson.life.night),
  jour: viePour(ambiancesJson.life.day),
};
/** The night draws all of it; an ambiance without an entry draws none of it. */
export const vieDe = (ambiance: Ambiance): VieAmbiance => vie[ambiance];

export const ambiances: Partial<Record<Ambiance, AmbianceSpec>> = { nuit: nuit() };

const NOMS_DECAL = {
  touffe: "tuft",
  fleur: "flower",
  caillou: "pebble",
  feuille: "leaf",
  buisson: "bush",
  herbeHaute: "tallGrass",
  rocaille: "scree",
} as const;
export const GENRES_DECAL: readonly GenreDecal[] = Object.keys(NOMS_DECAL) as GenreDecal[];

/** A biome's `variants`, every token and every decal kind checked at load. */
function variantes(
  v: typeof ambiancesJson.biomes.default.variants,
  ici: string,
  tokens: readonly TokenCouleur[],
): VariantesSpec {
  const pesees = (l: readonly { colour: string; weight: number }[], nom: string) => {
    if (l.length === 0) throw new Error(`${ici}.${nom}: at least one variant`);
    return l.map((e, i) => ({
      couleur: unDe(tokens, e.colour, `${ici}.${nom}[${i}]`),
      poids: e.weight,
    }));
  };
  const decals = Object.fromEntries(
    GENRES_DECAL.map((g) => {
      const d = v.decals[NOMS_DECAL[g]];
      return [
        g,
        {
          couleur: unDe(tokens, d.colour, `${ici}.decals.${NOMS_DECAL[g]}`),
          poids: d.weight,
          surChemin: d.onPath,
          trait: d.stroke,
        },
      ];
    }),
  ) as VariantesSpec["decals"];
  if (v.darkening.opacities.length !== 3)
    throw new Error(
      `${ici}.darkening.opacities: 3 values expected (1, 2 and 3 cells from the edge)`,
    );
  return {
    graine: v.seed,
    tache: v.patch,
    herbe: pesees(v.grass, "grass"),
    chemin: pesees(v.path, "path"),
    terre: pesees(v.earth, "earth"),
    decals,
    chance: v.chance,
    chanceBord: v.edgeChance,
    bordChemin: unDe(tokens, v.pathEdge, `${ici}.pathEdge`),
    galet: { rx: v.pebbleRing.rx, ry: v.pebbleRing.ry, trait: v.pebbleRing.stroke },
    assombri: {
      couleur: unDe(tokens, v.darkening.colour, `${ici}.darkening`),
      opacites: v.darkening.opacities,
    },
  };
}

function biome(b: typeof ambiancesJson.biomes.default, ou: string): BiomeSpec {
  const tokens = Object.keys(rawColors) as TokenCouleur[];
  // French key to the English key of the same colour in ambiances.json.
  const couleurs = <S extends Record<string, string>, N extends Record<string, keyof S & string>>(
    c: S,
    // `never` when a key of `c` has no French name in `noms`: tsc fails the call.
    noms: N & (Exclude<keyof S, N[keyof N]> extends never ? unknown : never),
    ici: string,
  ) =>
    Object.fromEntries(
      Object.entries(noms).map(([fr, en]) => [fr, unDe(tokens, c[en] ?? "", `${ici}.${en}`)]),
    ) as Record<keyof N, TokenCouleur>;
  return {
    variantes: variantes(b.variants, `${ou}.variants`, tokens),
    sol: couleurs(b.ground, NOMS_SOL, `${ou}.ground`),
    feu: couleurs(b.fire, NOMS_FEU, `${ou}.fire`),
    fierte: couleurs(b.pride, NOMS_FIERTE, `${ou}.pride`),
    vivant: couleurs(b.smallLife, NOMS_VIVANT, `${ou}.smallLife`),
    decors: {
      famille: b.decor.family,
      couleurs: couleurs(b.decor.colours, NOMS_DECORS, `${ou}.decor.colours`),
    },
    eau: {
      famille: b.water.family,
      couleurs: couleurs(b.water.colours, NOMS_EAU, `${ou}.water.colours`),
    },
    monde: {
      graine: b.world.seed,
      couleurs: couleurs(b.world.colours, NOMS_MONDE, `${ou}.world.colours`),
    },
  };
}

const DEFAUT = biome(ambiancesJson.biomes.default, "ambiances.json biomes.default");

/** A ground token's night twin (`isoPre` to `isoPreNuit`), the token itself when it has none. */
const nuitDe = (t: TokenCouleur): TokenCouleur => {
  const n = `${t}Nuit`;
  return n in rawColors ? (n as TokenCouleur) : t;
};
const teintes = (l: readonly VarianteSol[]) => l.map((e) => ({ ...e, couleur: nuitDe(e.couleur) }));
const SOL_NUIT = ["herbe", "herbeAlt", "chemin", "parcelle", "rueEmpierree", "ruePave"] as const;

export const biomes: Record<Biome, BiomeSpec> = {
  defaut: DEFAUT,
  // Only the lawn, the plots, the paths and the paving change: the rest of the spec is the day's.
  defautNuit: {
    ...DEFAUT,
    variantes: {
      ...DEFAUT.variantes,
      herbe: teintes(DEFAUT.variantes.herbe),
      chemin: teintes(DEFAUT.variantes.chemin),
      terre: teintes(DEFAUT.variantes.terre),
    },
    sol: {
      ...DEFAUT.sol,
      ...Object.fromEntries(SOL_NUIT.map((k) => [k, nuitDe(DEFAUT.sol[k])])),
    },
  },
};

/** The painted images that carry the building's shadow on their socle already (isoSpec.json `socle`). */
export const DEJA_PEINTE: ReadonlySet<string> = new Set(raw.socle.dejaPeinte);

export const NOMS_ACCROCHE = liste<NomAccroche>(
  ["faite", "porte", "cheminee", "avantToits"],
  raw.pointsAccroche.noms,
  "isoSpec.json pointsAccroche.noms",
);

export const EXPORTS_PAR_STADE = liste<ExportStade>(
  [
    "volumes",
    "masqueEmissif",
    "pointsAccroche",
    "masqueToit",
    "ombre",
    "flaques",
    "masqueTap",
    "ancrage",
  ],
  raw.exportsParStade,
  "isoSpec.json exportsParStade",
);

export const ORDRE_COUCHES = liste<CoucheBatiment>(
  ["sol", "ombre", "flaques", "sprite", "decorSaison", "effets", "ui"],
  raw.couches.ordre,
  "isoSpec.json couches.ordre",
);

// Checked at load; the effects layer reads it from lot 1.
liste<Effet>(
  ["flamme", "fumee", "ailes", "banniere"],
  raw.couches.effets,
  "isoSpec.json couches.effets",
);

type BatimentBrut = { repere: string };

// Typed on BuildingCode: a code missing from the JSON fails tsc; an extra one fails the test.
const batimentsBruts: Record<BuildingCode, BatimentBrut> = raw.batiments;

// The footprint is content, not spec: building.json is its one source, read parsed (defaults applied)
// through the generated index's door.
function batiment(b: BatimentBrut, code: BuildingCode): BatimentIso {
  const { tier } = buildingDefinitions[code];
  const stades = new Set<Stade>();
  for (let l = 0; l <= buildingCeiling({ tier, code }); l++) stades.add(buildingStage(l));
  const [w, h] = buildingOf(code).footprint;
  return { tier, stades: [...stades], emprise: [w, h], repere: b.repere };
}

export const batiments = Object.fromEntries(
  buildingCodes.map((code) => [code, batiment(batimentsBruts[code], code)]),
) as Record<BuildingCode, BatimentIso>;
