import { z } from "zod";
import { rawColors } from "../../../constants/rawColors";

// Default 2: a colour is the name of a rawColors token, never a literal.
export const colour = z
  .string()
  .refine((t) => Object.hasOwn(rawColors, t), "a rawColors token name");
const weighted = z.array(z.strictObject({ colour, weight: z.int().nonnegative() }));
const hour = z.int().min(0).max(24);
const light = z.enum(["night", "day"]);
const flags = z.strictObject({
  animals: z.boolean(),
  birds: z.boolean(),
  fireGlow: z.boolean(),
  fireflies: z.boolean(),
});
const decal = z.strictObject({
  colour,
  onPath: z.boolean(),
  stroke: z.number().positive(),
  weight: z.int().nonnegative(),
});

// Light, by ambiance: every light listed must keep azimuth 225 deg and elevation 55 deg or higher.
// The master grid's spacing rule (content/village/map/layout.json) assumes shadows fall toward +gx and
// -gy and reach no further than heights.json says; __tests__/village-iso-layout.test.ts checks that the
// night light is the one the exports used.
export const ambiances = z.strictObject({
  allowed: z.array(light),
  // Ground, decor, water and world colours by biome, as rawColors token names. `decor` and
  // `water` give the piece family (folder part of the image key) and the vector ground's colours.
  biomes: z.strictObject({
    default: z.strictObject({
      decor: z.strictObject({
        colours: z.strictObject({ grove: colour, rocks: colour, tree: colour }),
        family: z.string(),
      }),
      // shortcut: fire, pride and smallLife are effect colours parked in the biome; move them to content/village/effects presets (appendices/C3.md) when a task may write there.
      fire: z.strictObject({
        core: colour,
        flame: colour,
        glow: colour,
        ink: colour,
        smoke: colour,
      }),
      ground: z.strictObject({
        cliff: colour,
        cliffShadow: colour,
        forestEdge: colour,
        grass: colour,
        grassAlt: colour,
        grassShadow: colour,
        ink: colour,
        path: colour,
        pathShadow: colour,
        pavedStreet: colour,
        plinthShadow: colour,
        plot: colour,
        pool: colour,
        stonedStreet: colour,
      }),
      pride: z.strictObject({
        cloth: colour,
        glint: colour,
        ink: colour,
        pole: colour,
        trim: colour,
        window: colour,
      }),
      smallLife: z.strictObject({ firefly: colour }),
      // Ground variants and decals of the vector tiles (solVarie.ts). Each cell draws one colour
      // per ground kind (grass, path, earth), picked by a hash of its coordinates and `seed`,
      // weighted by `weight`. `patch` is the cell size of the soft value-noise patches that pick
      // the variant (lists run dark to light). `decals` are small inked shapes: `chance` inside,
      // `edgeChance` within 1 cell of the island edge or a path; `onPath` lets one stand on the
      // path; `stroke` is its ink width (0 = solid, no outline). `pathEdge` is the pebble colour
      // on grass touching the path (`pebbleRing`: half-axes and ink width, dp); `darkening` is
      // the ink laid over cells 1, 2 and 3 from the island edge.
      variants: z.strictObject({
        chance: z.number().min(0).max(1),
        darkening: z.strictObject({ colour, opacities: z.array(z.number().min(0).max(1)) }),
        decals: z.strictObject({
          bush: decal,
          flower: decal,
          leaf: decal,
          pebble: decal,
          scree: decal,
          tallGrass: decal,
          tuft: decal,
        }),
        earth: weighted,
        edgeChance: z.number().min(0).max(1),
        grass: weighted,
        patch: z.int().positive(),
        path: weighted,
        pathEdge: colour,
        pebbleRing: z.strictObject({
          rx: z.number().positive(),
          ry: z.number().positive(),
          stroke: z.number().positive(),
        }),
        seed: z.int(),
      }),
      water: z.strictObject({
        colours: z.strictObject({
          bank: colour,
          bankShadow: colour,
          core: colour,
          foam: colour,
          veil: colour,
          water: colour,
          waterShadow: colour,
        }),
        family: z.string(),
      }),
      // The world around the island (monde.ts), drawn once behind it: forest of three species and
      // rocks, covering the whole frame (an iso view has no sky). `seed` fixes every tile; `veil`
      // and `veilNone` are the night's veil, fixed to the frame's edges.
      world: z.strictObject({
        colours: z.strictObject({
          conifer: colour,
          farForest: colour,
          forestGround: colour,
          ink: colour,
          paleTree: colour,
          rock: colour,
          roundTree: colour,
          trunk: colour,
          veil: colour,
          veilNone: colour,
        }),
        seed: z.int(),
      }),
    }),
  }),
  day: z.strictObject({
    veil: colour,
    vignette: colour,
    vignetteNone: colour,
    wash: colour,
    washOpacity: z.number().min(0).max(1),
  }),
  dayHours: z.tuple([hour, hour]).refine(([from, to]) => from < to, "from before to"),
  life: z.strictObject({ day: flags, night: flags }),
  night: z.strictObject({
    emissive: z.string(),
    light: z.string(),
    materials: z.string(),
    pools: z.string(),
    tones: z.string(),
    // A reference into the biome, never a second copy of the colour.
    veil: z.string().regex(/^biome:[a-z][A-Za-z]*(\.[a-z][A-Za-z]*)*$/, "a biome:<dotted path>"),
  }),
});
