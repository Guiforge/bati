// The golden day (G8L-56's late-afternoon sun, G8L-60's quieter countryside) as one set of bake-time knobs, so it stays
// an effect over the paintings and never paint: each stage that makes it reads DAY_LOOK. `BATI_DAY_LOOK=neutral npm run
// content` bakes the day without it. The knobs, their stages and the ones that live elsewhere (the app's veil, wash and
// vignette tokens, the sun's shadow geometry): docs/architecture/engine/g8-look/LIGHT-KNOBS.md.

const golden = {
  /** The day land grade (day-land.ts DAY_LAND): ground raster, day yards, world tiles' and forest masses' `.recul`. */
  land: {
    /** Channel gains: olive khaki toward sap green, on grass only (red over green by less than `grass[0]`, fading out
     * by `grass[1]`): earth, paths and yards keep their warmth. */
    tilt: [0.98, 1.06, 0.72],
    grass: [6, 22] as const,
    /** Value contrast around `mid`. */
    contrast: 1.12,
    mid: 92,
    /** Added under `mid` (cool) and over it (warm), at full distance from it, in 0 to 255. */
    cool: [-2, 0, 3],
    warm: [18, 11, -10],
    /** Saturation and value on the island (1) and off it (0). */
    // G8L-60: wild 1.3 -> 1.05 and value 1 -> 1.04, then `haze`: the countryside quieter than the village
    // G8L-69: island 1.45 -> 1.27, the heart's lawn a saturated carpet beside the countryside (12 % less)
    sat: { island: 1.27, wild: 1.05 },
    value: { island: 1.15, wild: 1.04 },
    /** G8L-60: an atmospheric veil on the countryside, `a` of `c` at full wildness (none on the island). */
    haze: { c: [178, 188, 186], a: 0.1 },
    /** G8L-56 pass 4: a value curve (x^gamma) on the island, the sunlit grass lifted far more than its darks */
    gamma: 0.72,
    /** G8L-56 pass 4: the yards' earth warmed to straw (channel gains, day yards only) */
    // G8L-63: [1.1, 1.02, 0.8] -> beaten earth: the straw yards read as yellow airbrush stains at 1 to 3
    yard: [0.93, 0.84, 0.81],
    /** G8L-63: the yards' saturation after the land grade (whose island saturation, 1.45, is meant for grass). */
    yardSat: 0.95,
  },
  /** The trophies by day (trophy-light.ts ONE_LIGHT and SUN_RIM). */
  trophy: {
    /** G8L-56: a trophy's material value and saturation raised, painted lights kept */
    pop: { value: 1.12, sat: 1.25 },
    /** G8L-56: a painted flame's value over `from` keeps `keep` of the rest (the campfire's brazier at 12) */
    dayKnee: { from: 180, keep: 0.45 },
    /** G8L-56 pass 4: the material's lights toward gold, its darks toward violet, at full distance from `mid` */
    split: { mid: 110, warm: [24, 12, -18], cool: [-8, -7, 12] },
    /** G8L-56 pass 4: the alpha-edge sun rim, `warm` of isoLueur on edges facing the sun, `cool` shade on the others */
    // G8L-63: warm 0.6 -> 0.75, the trophies' sunlit edge over the quieter scenery
    rim: { warm: 0.75, cool: 0.35 },
  },
  /** G8L-63: the scenery by day (rampart pieces in trophy-light.ts, decor props' `.recul` in decor-recede.ts): `desat` of
   * its colour to grey, `contrast` of its value to its mean, so the trophies stand above walls, banners and lanterns. */
  scenery: {
    // G8L-63 pass 4: 0.22 / 0.1 / 0.94 -> 0.32 / 0.15 / 0.88, the rampart still pulled the eye at phone size
    desat: 0.32,
    contrast: 0.15,
    /** and its value, a touch under the trophies' (a pale rampart still pulled the eye) */
    value: 0.88,
    /** G8L-69: a rampart piece's value on top of `value` (trophy-light.ts wallFoot): the rampart a step under the
     * buildings by day, as the judges asked (15 to 20 % darker) */
    wall: 0.84,
    /** A lantern's teal metal to dark iron (`iron` of its value, grey), its warm glass to `glass` of its value. */
    lantern: { iron: 0.5, glass: 0.7 },
  },
  /** G8L-63: the day's cast shadow as a violet multiply (cast-shadows.ts shadeRgb): the ground x `mul` per channel at
   * full cover, so a shadow is always the ground darker and bluer, never a dark fill over a dark ground. */
  shadow: { mul: [0.46, 0.45, 0.52] },
  /** The heart's day grade (cast-shadows.ts HEART): its lift and warmth, and the sunlit island's contrast and colour. */
  heart: {
    lift: 0.18,
    warm: [1.08, 1.02, 0.86],
    sun: { contrast: 0.14, sat: 0.12, mid: 105 },
  },
};

type DayLook = typeof golden;

/** No golden day: every grade above at identity, the paintings as painted (the family pull of G8L-40 still runs). */
const neutral: DayLook = {
  land: {
    ...golden.land,
    tilt: [1, 1, 1],
    contrast: 1,
    cool: [0, 0, 0],
    warm: [0, 0, 0],
    sat: { island: 1, wild: 1 },
    value: { island: 1, wild: 1 },
    haze: { ...golden.land.haze, a: 0 },
    gamma: 1,
    yard: [1, 1, 1],
    yardSat: 1,
  },
  // the hierarchy and the shadow's colour are not the golden look: neutral keeps them
  scenery: golden.scenery,
  shadow: golden.shadow,
  trophy: {
    pop: { value: 1, sat: 1 },
    dayKnee: { from: 255, keep: 1 },
    split: { ...golden.trophy.split, warm: [0, 0, 0], cool: [0, 0, 0] },
    rim: { warm: 0, cool: 0 },
  },
  heart: { lift: 0, warm: [1, 1, 1], sun: { ...golden.heart.sun, contrast: 0, sat: 0 } },
};

const DAY_LOOKS = { golden, neutral } as const;

const chosen = process.env.BATI_DAY_LOOK ?? "golden";
if (chosen !== "golden" && chosen !== "neutral")
  throw new Error(`BATI_DAY_LOOK=${chosen}: golden | neutral`);
/** The look the bake uses: `golden` unless BATI_DAY_LOOK names another (read at bake time, never by the app). */
export const DAY_LOOK: DayLook = DAY_LOOKS[chosen];
