// The drawn effects (G8L-19): a building's night lights and its particles, as pure functions of the shared clock.
// The app's hosts read them in worklets, png draws the same discs at its `t`. Every period divides cycleMs (5 s), so a
// rest pose (a multiple of it) is one frame, the same in the app, png and film, and never an empty one: the particles
// of an effect are spread over their loop.
import type { EffectsContent } from "@/content/village/generated/types";
import { rngFromKey } from "../core/rng";
import { CONTACT_SHADOW, SOFT_CONTACT } from "../scene/art";
import type { EffectCandidate } from "../scene/types";
import type { RigMotion } from "./registry";

/** A soft disc in dp, as the app's View draws it (a disc of `size`, a box shadow `blur` and `spread` around it); `len` stretches it into a vertical capsule, `flat` squashes it to a ground ellipse (its height against its width). */
export type DiscLook = {
  size: number;
  blur: number;
  spread: number;
  token: string;
  len?: number;
  flat?: number;
};

export type LightKind =
  "window" | "fire" | "crystal" | "beam" | "glyph" | "pool" | "blaze" | "hearth";
/** All warm (G8L-19 judge, A10: cool dots read as UI beacons) but the glyph. A pool is firelight cast on the ground before a
 * hearth, wide and flat. Tokens name constants/rawColors.ts. */
export const LIGHT_LOOKS: Record<LightKind, DiscLook> = {
  window: { size: 2.5, blur: 6, spread: 1.5, token: "isoFlammeCoeur" },
  fire: { size: 4, blur: 11, spread: 3, token: "isoLueur" },
  crystal: { size: 2.5, blur: 7, spread: 1.5, token: "isoFlammeCoeur" },
  beam: { size: 2.5, blur: 6, spread: 1, token: "isoFlammeCoeur", len: 12 },
  glyph: { size: 3, blur: 7, spread: 2, token: "isoRune" },
  // mostly blur: firelight spilt on the ground, no edge and no core to read as a marker
  pool: { size: 8, blur: 30, spread: 16, token: "isoLueur", flat: 0.42 },
  // a great fire's light thrown round it (G8L-19c: the mythic forge's tower lit nothing, the hall's torches): round, wide, soft
  blaze: { size: 2, blur: 64, spread: 30, token: "isoLueur" },
  // a great hearth's light breathing on the paving round it, live over the baked pool and blaze (which never move):
  // flat on the ground, wide and faint, so it reads as light rising and falling, never as a disc
  hearth: { size: 4, blur: 70, spread: 34, token: "isoLueur", flat: 0.55 },
};

export type ParticleKind =
  | "smoke"
  | "sparks"
  | "embers"
  | "drops"
  | "falls"
  | "spout"
  | "runes"
  | "star"
  | "magic"
  | "fireflies"
  | "flame"
  | "tongue"
  | "tongueTip";
/** A particle's look; `periodMs` its loop, `rise` and `drift` how far it travels up and right over it, `night` drawn by night only. */
export type ParticleLook = Omit<DiscLook, "size"> & {
  periodMs: number;
  rise: number;
  drift: number;
  /** The disc's size at the end of the loop against its start (smoke grows as it rises). */
  grow: number;
  /** Peak opacity. */
  alpha: number;
  /** The disc's share of the preset's size, the rest is blur (a smoke puff is mostly blur). A painted cell (`art`) ignores it. */
  core?: number;
  /** What changes by night: pale ash smoke would glow in the dark. */
  byNight?: { token: string; alpha: number };
  night?: true;
};
export const PARTICLE_LOOKS: Record<ParticleKind, ParticleLook> = {
  // a small core in a wide blur: a puff, never a bubble
  smoke: {
    blur: 10,
    spread: 0,
    token: "isoCendreClaire",
    periodMs: 5000,
    rise: 40,
    drift: 12,
    grow: 2.4,
    alpha: 0.7,
    core: 0.6,
    byNight: { token: "isoFumee", alpha: 0.32 },
  },
  // G8L-25b (A2): a thin warm streak, never a round blurred ball
  sparks: {
    blur: 1.2,
    spread: 0.3,
    len: 2.4,
    core: 0.4,
    token: "isoFlammeCoeur",
    periodMs: 1250,
    rise: 20,
    drift: 3,
    grow: 0.6,
    alpha: 1,
  },
  embers: {
    blur: 3,
    spread: 0.5,
    token: "isoLueur",
    periodMs: 2500,
    rise: 16,
    drift: 4,
    grow: 0.7,
    alpha: 0.95,
  },
  drops: {
    blur: 2,
    spread: 0.5,
    token: "isoCendreClaire",
    periodMs: 1250,
    rise: 0,
    drift: 6,
    grow: 1,
    alpha: 0.7,
  },
  // foam sliding down a painted waterfall: a rising field run downward, no wobble across
  falls: {
    blur: 2,
    spread: 0.5,
    // pale blue, so it reads moving down a jet painted near white (G8 life pass: a pale disc vanished on it)
    token: "isoEcumeVive",
    len: 2.5,
    periodMs: 1250,
    rise: -22,
    drift: 0,
    grow: 1.3,
    alpha: 0.6,
    byNight: { token: "isoEcumePaleNuit", alpha: 0.6 },
  },
  // the same foam down a fountain's short jet: a third of a waterfall's drop, a little quicker
  spout: {
    blur: 1.6,
    spread: 0.4,
    token: "isoEcumeVive",
    len: 1.6,
    periodMs: 1000,
    rise: -9,
    drift: 0,
    grow: 1.2,
    alpha: 0.6,
    byNight: { token: "isoEcumePaleNuit", alpha: 0.6 },
  },
  runes: {
    blur: 4,
    spread: 1,
    token: "isoRune",
    periodMs: 5000,
    rise: 22,
    drift: 0,
    grow: 1,
    alpha: 0.9,
  },
  star: {
    blur: 3,
    spread: 1,
    token: "isoCendreClaire",
    periodMs: 2500,
    rise: 0,
    drift: 0,
    grow: 1,
    alpha: 0.95,
    night: true,
  },
  magic: {
    blur: 4,
    spread: 1,
    token: "isoLuciole",
    periodMs: 5000,
    rise: 10,
    drift: 0,
    grow: 1,
    alpha: 0.8,
  },
  fireflies: {
    blur: 4,
    spread: 1,
    token: "isoLucioleVerte",
    periodMs: 5000,
    rise: 0,
    drift: 0,
    grow: 1,
    alpha: 0.9,
    night: true,
  },
  // a painted flame (G8L-19c): in place, its sheet's cells cut in turn (FLAME_FRAME_MS), a faint breath in size
  flame: {
    blur: 0,
    spread: 0,
    token: "isoFlammeCoeur",
    periodMs: 5000,
    rise: 0,
    drift: 0,
    grow: 1,
    alpha: 1,
  },
  // a great fire's own painted flame cut from its painting (the mythic campfire), swaying about its foot (greatFlame)
  tongue: {
    blur: 0,
    spread: 0,
    token: "isoFlammeCoeur",
    periodMs: 5000,
    rise: 0,
    drift: 0,
    grow: 1,
    alpha: 1,
  },
  tongueTip: {
    blur: 0,
    spread: 0,
    token: "isoFlammeCoeur",
    periodMs: 5000,
    rise: 0,
    drift: 0,
    grow: 1,
    alpha: 1,
  },
};

/** The particles that are a great fire's painted flame: one whole painting (a 1 x 1 sheet) standing on its point. */
export function isTongue(particle: string): boolean {
  "worklet";
  return particle === "tongue" || particle === "tongueTip";
}

/** How far above its point a painted flame's square is centred: a flame's cell a share of its size (its drawing's
 * foot a tenth above the cell's bottom), a great flame's half its size (its painting's foot is the square's bottom). */
const liftOf = (particle: string, size: number): number =>
  particle === "flame" ? FLAME_LIFT * size : isTongue(particle) ? size / 2 : 0;

/** A great fire's flame (the mythic campfire's, owner 2026-12-01: "the effects need to be redone"): its painting cut in
 * two, the body and the tall tip, each stretched, narrowed and leaned about its foot by sums of sines whose periods are
 * 5 s / n, so the loop is 5 s long and never reads as one; the tip whips harder, on quicker flicks of its own. At every
 * multiple of 5 s (reduced motion, fige) every sine is 0: the flame stands as painted. */
// shortcut: the two layers (assets/images/village/iso/effects/flame_great_*) were cut once from the lit mythic paintings,
// and the flame above the bowl's back rim (an ellipse, centre 451,748, radii 161 x 62 px) erased from both the source and
// the lit copies; a lit re-bake that moves the tone leaves the layers a shade off the bowl. Cut them in trophy-light.ts
// if the campfire's mythic is ever repainted or its tone drifts.
export const GREAT_FLAME = {
  body: { stretch: 0.06, narrow: 0.025, lean: 1.6 },
  tip: { stretch: 0.13, narrow: 0.05, lean: 4.5 },
} as const;

/** The body's swell at clock `t`, -1 to 1: the flame's breath, which the hearth's light on the paving follows. */
export function flameSwell(t: number): number {
  "worklet";
  // TAU is declared further down: a worklet captures what it reads when it is defined
  const s = (n: number) => Math.sin((2 * Math.PI * n * t) / 5000);
  return 0.5 * s(3) + 0.3 * s(7) + 0.2 * s(13);
}

/** A great flame's transform at clock `t`: `sx` and `sy` its scale about its foot, `skew` its lean in degrees. */
export function greatFlame(t: number, tip: boolean, field: "sx" | "sy" | "skew"): number {
  "worklet";
  const s = (n: number) => Math.sin((2 * Math.PI * n * t) / 5000);
  const g = tip ? GREAT_FLAME.tip : GREAT_FLAME.body;
  // the tip rides half the body's swell with quicker flicks of its own, and leans on a quicker sway
  const swell = tip ? 0.5 * flameSwell(t) + 0.3 * s(9) + 0.2 * s(17) : flameSwell(t);
  if (field === "sy") return 1 + g.stretch * swell;
  if (field === "sx") return 1 - g.narrow * swell;
  return g.lean * (tip ? 0.45 * s(4) + 0.35 * s(6) + 0.2 * s(11) : 0.6 * s(2) + 0.4 * s(5));
}

/** A painted sheet's cells (G8L-19c): 4 x 2, every effect sheet alike. */
export const SHEET_CELLS = { columns: 4, rows: 2 } as const;
/** A flame shows each cell this long: 56 cuts per 5 s cycle (seven turns of the eight drawings), so a rest pose is a cell. */
export const FLAME_FRAME_MS = 5000 / 56;
/** A flame's cell centre sits this share of its size above the point it burns on. */
export const FLAME_LIFT = 0.4;
/** The flame cell drawn at clock `t`: hand-drawn flicker, cut sharp, each fire its own start. */
export function flameCell(t: number, seed: number): number {
  "worklet";
  const f = Math.floor(t / FLAME_FRAME_MS + seed * 8) % 8;
  return f < 0 ? f + 8 : f;
}
/** Painted smoke reads by its shape, not its blur: its peak opacity by light (night smoke is pale against the dark). */
export const PAINTED_SMOKE_ALPHA = { day: 1.3, night: 1 } as const;
/** A field's opacity against its look's: painted smoke reaches PAINTED_SMOKE_ALPHA, everything else its look. */
export const paintedPeak = (
  particle: string,
  art: string | undefined,
  look: ParticleLook,
  light: "day" | "night",
): number => (art && particle === "smoke" ? PAINTED_SMOKE_ALPHA[light] / look.alpha : 1);

const TAU = 2 * Math.PI;

/** A quarter turn of the windmill's four sails takes this long: at a rest pose (a multiple of 5 s) they stand as painted. */
const SAIL_QUARTER_MS = 2500;
/** The sails turn in a plane seen at an angle: their disc drawn as an ellipse this wide against its height (A3). */
export const SAIL_SQUASH = 0.62;
/** ...and that plane is a wall of the iso grid, its level line climbing one in two on screen (G8L-19c: the judge's
 * "flat in the screen"): the turned disc is sheared down to the right by this skew, degrees, so it lies in the wall. */
export const SAIL_SKEW_DEG = (Math.atan(0.5) * 180) / Math.PI;
/** The sails' angle at clock `t`, in degrees: it falls from 90 to 0 each quarter (counter-clockwise on screen); 0 at every rest pose. */
export function sailTurn(t: number): number {
  "worklet";
  const q = (t / SAIL_QUARTER_MS) % 1;
  return 90 * ((1 - (q < 0 ? q + 1 : q)) % 1);
}

/** A stable 0 to 1 per effect id: its phase, so two buildings never breathe or puff in step. */
export function seedOf(id: string): number {
  return rngFromKey(`fx:${id}`)();
}

/** A window's breathing and a fire's flicker: a rest opacity plus waves of [amplitude, base period ms, phase]. */
export const LIGHT_RHYTHMS = {
  // windows hold still: the breathing swung a 2.5 dp disc 0.86 to 1, invisible on a phone, for an animated node each
  window: { rest: 0.86, waves: [] },
  fire: {
    rest: 0.72,
    waves: [
      [0.13, 590, 1],
      [0.09, 233, 2.1],
      [0.06, 1370, 3.7],
    ],
  },
} satisfies Record<string, { rest: number; waves: [number, number, number][] }>;

/** A light's opacity at clock `t`: a window breathes slowly, a fire flickers, a crystal and a glyph pulse, a beam shimmers. */
export function lightAlpha(kind: string, t: number, seed: number): number {
  "worklet";
  const s = seed * TAU;
  // each source its own periods (0.8 to 1.25 of the base) and phase, two incommensurate waves: no shared 2 s sine (A11)
  const k = 0.8 + 0.45 * seed;
  const w = (base: number, phase: number) => Math.sin((TAU * t) / (base * k) + phase * s);
  const sum = (r: (typeof LIGHT_RHYTHMS)["fire"]) => {
    let a = r.rest;
    for (let i = 0; i < r.waves.length; i++) {
      const v = r.waves[i];
      if (v) a += v[0] * w(v[1], v[2]);
    }
    return a;
  };
  const flame = sum(LIGHT_RHYTHMS.fire);
  if (kind === "fire") return flame;
  if (kind === "pool") return 0.8 * flame;
  if (kind === "blaze") return 0.7 * flame;
  // the great fire's light on the paving swells with its flame (flameSwell, the same clock, no seed), a little of the
  // fire's flicker on top: one rhythm for the flame and its light, never a disc pulsing on its own beat
  if (kind === "hearth") return 0.2 + 0.07 * flameSwell(t) + 0.08 * (flame - 0.72);
  // a crystal and a beam glint rarely and briefly, then rest dim
  if (kind === "crystal" || kind === "beam") return 0.35 + 0.6 * Math.max(0, w(4100, 1)) ** 8;
  if (kind === "glyph") return 0.65 + 0.22 * w(5300, 1) + 0.1 * w(1900, 2.3);
  return sum(LIGHT_RHYTHMS.window);
}

/** A stream reflection (the ribbon's shimmer): a pale, mostly blurred streak lying along the water, gliding downstream
 * while it swells in and out. One loop of `periodMs` (it divides the 5 s cycle, so a rest pose is a frame). */
export const REFLECTION_LOOK = {
  periodMs: 2500,
  /** How far a streak travels in a loop, in `reflections.course`: two, a whole cell, so the streaks hand over from
   * cell to cell and the water carries them (river pass: half a cell read as a blink in place at phone scale). */
  glide: 2,
  /** dp down the screen: onto the painted water, which sits south of the centre line the streaks are laid on. */
  nudge: 5,
  /** The streak's thickness, dp: its length is water.json's `reflections.length`. */
  size: 2,
  // a soft streak, mostly blur: a flat pill read as a stone on the water (round 7)
  blur: 3,
  spread: 0,
  day: { token: "isoEcumeVive", alpha: 0.85 },
  // moonlight: cool and bright, never the grey of the night's foam
  night: { token: "isoEcumeVive", alpha: 1 },
} as const;

/** White water at a bridge's piers (fun lot): still soft blobs across the stream where it comes out from under a deck,
 * whiter, shorter and denser than a glint, so the wake reads as foam, not as one more streak; never animated. `rows`:
 * each row's offset downstream (in `reflections.course` half-steps) and its blobs' offsets across the flow (dp). */
export const FOAM_LOOK = {
  // blobs closer than their size: they melt into one soft band, never a row of bubbles
  // across is laid on the water (the flow turned a quarter on the ground, then projected), so the band lies flat
  size: 5,
  blur: 3,
  spread: 0,
  rows: [
    { down: 0.25, across: [-10, -7.5, -5, -2.5, 0, 2.5, 5, 7.5, 10], alpha: 0.6 },
    { down: 0.75, across: [-6, -3, 0, 3, 6], alpha: 0.3 },
  ],
  // by night the pale foam on dark water read as a lamp: dimmer
  day: { token: "isoEcumePale", dim: 1 },
  night: { token: "isoEcumePaleNuit", dim: 0.55 },
} as const;

/** A reflection group's share of its glide (`u`, 0 to 1) or its opacity at clock `t`: group `g` of `delays` starts
 * that share of a loop late, so the stream never glints in step. */
export function reflectionAt(t: number, g: number, delays: number, field: "u" | "alpha"): number {
  "worklet";
  const p = (t / REFLECTION_LOOK.periodMs + g / delays) % 1;
  const u = p < 0 ? p + 1 : p;
  return field === "u" ? u : Math.sin(Math.PI * u) ** 2;
}

export type ParticleField = "dx" | "dy" | "scale" | "alpha";

// The helpers come before particleAt: a worklet captures what it calls when it is defined.
/** A glint thrown off the water and falling back. */
function glint(look: ParticleLook, u: number, n: number, field: ParticleField): number {
  "worklet";
  const arc = Math.sin(Math.PI * u);
  if (field === "dx") return (n % 2 === 0 ? 1 : -1) * look.drift * (u - 0.5);
  if (field === "dy") return -6 * arc;
  return field === "scale" ? 1 : look.alpha * arc;
}

/** A field that stands as painted: on its point, whole, opaque. */
function stillField(field: ParticleField): number {
  "worklet";
  return field === "dx" || field === "dy" ? 0 : 1;
}

/** In place, twinkling; a firefly also wanders `wander` dp round its point. */
function twinkle(
  look: ParticleLook,
  u: number,
  n: number,
  s: number,
  wander: number,
  field: ParticleField,
): number {
  "worklet";
  if (field === "dx") return wander * Math.sin(TAU * u + s) + (n % 2 === 0 ? 4 : -4) * (n % 3);
  if (field === "dy") return wander * 0.6 * Math.cos(TAU * u * 2 + s) - 3 * (n % 2);
  return field === "scale" ? 1 : look.alpha * (0.2 + 0.8 * Math.max(0, Math.sin(TAU * u)) ** 2);
}

/** Rising (smoke, sparks, embers, runes, magic): in and out softly, a wobble across. */
function rising(
  look: ParticleLook,
  u: number,
  s: number,
  smoke: boolean,
  field: ParticleField,
): number {
  "worklet";
  // smoke drifts as it climbs, u squared: a linear drift carried the old puff off before the new one showed
  if (field === "dx")
    return (
      look.drift * (smoke ? u * u : u) +
      (look.rise < 0 ? 0 : (2 + 3 * u) * Math.sin(TAU * u * 1.5 + s))
    );
  // smoke leaves its pot slowly, then climbs: with two layers half a loop apart, a linear climb left the lowest puff
  // up to half the rise above the pot (a detached column), and u squared parked a full puff there, a grey blob
  if (field === "dy") return -look.rise * (smoke ? 0.3 * u + 0.7 * u * u : u);
  // a puff is born at half its size and unseen, so the pot shows a wisp, never a blob; it fades in over a sixth of a loop
  if (field === "scale") return smoke ? 0.5 + (look.grow - 0.5) * u : 1 + (look.grow - 1) * u;
  return look.alpha * Math.min(1, 6 * u) * (1 - u);
}

/** One field of particle `n` of `count` at clock `t`: its offset from the effect's point in dp, its size factor, or its opacity (0 to 1). A number per call: a worklet allocates nothing. */
export function particleAt(
  look: ParticleLook,
  particle: string,
  t: number,
  n: number,
  count: number,
  seed: number,
  field: ParticleField,
): number {
  "worklet";
  const p = (t / look.periodMs + (n + seed) / count) % 1;
  const u = p < 0 ? p + 1 : p;
  const s = (seed + n * 0.37) * TAU;
  if (particle === "drops") return glint(look, u, n, field);
  if (particle === "flame")
    return field === "alpha" ? 1 : field === "scale" ? 1 + 0.05 * Math.sin(TAU * u * 7 + s) : 0;
  // a great flame's sway is its host's transform (greatFlame): as a field it stands still
  if (isTongue(particle)) return stillField(field);
  if (particle === "star" || particle === "fireflies")
    return twinkle(look, u, n, s, particle === "fireflies" ? 6 : 0, field);
  return rising(look, u, s, particle === "smoke", field);
}

type Candidate = Pick<EffectCandidate, "id" | "use" | "kind" | "at" | "points" | "count" | "post">;
type Presets = Readonly<Record<string, EffectsContent | undefined>>;

/** G8L-51: the ground lights baked into the night ground and yards (tools/engine/night-light.ts), never drawn as discs. */
const BAKED_LIGHTS: ReadonlySet<string> = new Set(["pool", "blaze"]);

/** The light kind a glow preset draws (`light.window`), or null for a glow that is not a building light or is baked. */
export function lightKindOf(preset: EffectsContent | undefined): LightKind | null {
  return preset?.kind === "glow" &&
    preset.light &&
    preset.light in LIGHT_LOOKS &&
    !BAKED_LIGHTS.has(preset.light)
    ? (preset.light as LightKind)
    : null;
}

/** A particle preset's look in this light, or null when its particle has none. */
export function particleLookOf(
  preset: EffectsContent | undefined,
  light: "day" | "night",
): ParticleLook | null {
  if (preset?.kind !== "particles" || !(preset.particle in PARTICLE_LOOKS)) return null;
  const look = PARTICLE_LOOKS[preset.particle as ParticleKind];
  return light === "night" && look.byNight ? { ...look, ...look.byNight } : look;
}

/** A field's layers: a rising field is two clusters of discs half a loop apart, so one always rises while the other
 * fades; glints, stars and fireflies twinkle in place, one cluster is enough. */
export const layersOf = (particle: string): number =>
  particle === "drops" ||
  particle === "star" ||
  particle === "fireflies" ||
  particle === "flame" ||
  isTongue(particle)
    ? 1
    : 2;

/** Each particle candidate's layer `n` of its field (the candidates of one point and preset), and the field's seed. */
export function particleSlots(
  cands: readonly Candidate[],
): Map<string, { n: number; count: number; seed: number }> {
  const groups = new Map<string, string[]>();
  for (const c of cands) {
    const k = `${c.use}@${c.at[0]},${c.at[1]}`;
    groups.set(k, [...(groups.get(k) ?? []), c.id]);
  }
  const out = new Map<string, { n: number; count: number; seed: number }>();
  for (const [k, ids] of groups)
    for (const [n, id] of ids.entries()) out.set(id, { n, count: ids.length, seed: seedOf(k) });
  return out;
}

/** The still discs of one layer, around its origin: a cluster the layer's host moves, grows and fades as one. */
export function fieldDiscs(
  particle: string,
  look: ParticleLook,
  size: number,
  count: number,
  id: string,
): { dx: number; dy: number; size: number; alpha: number; cell: number }[] {
  const rng = rngFromKey(`field:${id}`);
  if (particle === "flame" || isTongue(particle))
    return [{ dx: 0, dy: 0, size, alpha: 1, cell: 0 }];
  const rising = particle !== "drops" && particle !== "star" && particle !== "fireflies";
  // a painted puff's cell of the sheet: consecutive puffs of a layer never repeat one
  const first = Math.floor(rng() * 8);
  // a rising cluster stands half its climb tall; an in-place one is spread round its point
  const tall = rising ? look.rise / 2 : 3;
  const wide = particle === "smoke" ? 3 : particle === "falls" || particle === "spout" ? 1.5 : 6;
  return Array.from({ length: count }, (_, k) => ({
    dx: (rng() - 0.5) * 2 * wide,
    dy: rising ? (-k / Math.max(1, count)) * tall : (rng() - 0.5) * 2 * tall,
    // a smoke puff higher in the cluster is bigger and paler
    size: size * (particle === "smoke" ? 0.8 + (0.6 * k) / Math.max(1, count) : 0.7 + 0.6 * rng()),
    alpha: particle === "smoke" ? 1 - (0.4 * k) / Math.max(1, count) : 0.6 + 0.4 * rng(),
    cell: (first + 3 * k) % 8,
  }));
}

/** `under`: a building light, drawn over the body but under its parts (the windmill's sails, A4). `art` and `cell`: a
 * painted cell of an effect sheet drawn in the disc's square (`size` across, centred on x, y; a flame stands on it). */
export type EffectDisc = DiscLook & {
  id: string;
  x: number;
  y: number;
  alpha: number;
  under?: true;
  art?: string;
  cell?: number;
  /** A standing torch's post under its flame, dp tall from the flame's foot, and its painting (an effect sheet). */
  pole?: number;
  post?: string;
  /** A rig's part (G8L-25): its painting (`art`, the pose `cell` of a row of them) in the `size` square centred on x, y, turned `deg`
   * clockwise about that centre, mirrored across when `flip`. */
  deg?: number;
  flip?: true;
};

/** The box of a torch's post about its flame's foot, dp: every post is painted on one 100 x 200 canvas at 16 px a dp, its
 * foot on the last row, set half a dp past the `pole` so it bites the ground; the cloth or the coals reach up into the flame. */
export const postBox = (pole: number) => ({ x: -3.125, y: pole - 12, w: 6.25, h: 12.5 });

/** Every disc a building's seated effects draw at clock `t`, in map dp: what png draws, what the app's hosts animate. */
export function discsAt(
  cands: readonly Candidate[],
  seated: ReadonlySet<string>,
  presets: Presets,
  t: number,
  light: "day" | "night",
): EffectDisc[] {
  const on = cands.filter((c) => seated.has(c.id));
  const slots = particleSlots(on);
  return on.flatMap((c): EffectDisc[] => {
    const preset = presets[c.use];
    const seed = seedOf(c.id);
    if (preset?.kind === "rig") return rigDiscs(c, preset, seed, t);
    const glow = lightKindOf(preset);
    // a light is a night's: by day its disc floated on a plinth with nothing lit (phone audit, 2026-11-30)
    if (glow && light === "day") return [];
    if (glow) {
      const look = LIGHT_LOOKS[glow];
      const alpha = lightAlpha(glow, t, seed);
      return (c.points ?? [c.at]).map((p, i) => ({
        ...look,
        id: `${c.id}/${i}`,
        x: p[0],
        y: p[1] - (look.len ?? 0) / 2,
        alpha,
      }));
    }
    const look = particleLookOf(preset, light);
    const slot = slots.get(c.id);
    if (!look || !slot || preset?.kind !== "particles") return [];
    const p = (f: ParticleField) =>
      particleAt(look, preset.particle, t, slot.n, slot.count, slot.seed, f);
    const [dx, dy, scale, alpha] = [p("dx"), p("dy"), p("scale"), p("alpha")];
    const art = preset.art;
    const core = preset.size * (art ? 1 : (look.core ?? 1));
    const peak = paintedPeak(preset.particle, art, look, light);
    // the app scales the layer's host about the point, its discs' box shadows with it
    return fieldDiscs(preset.particle, look, core, c.count ?? 1, c.id).map((d, k) => ({
      ...look,
      id: `${c.id}/${k}`,
      x: c.at[0] + dx + scale * d.dx,
      // a painted flame stands on its point
      y: c.at[1] + dy + scale * d.dy - liftOf(preset.particle, d.size),
      size: d.size * scale,
      blur: look.blur * scale,
      spread: look.spread * scale,
      alpha: Math.min(1, alpha * peak) * d.alpha,
      ...(art
        ? { art, cell: preset.particle === "flame" ? flameCell(t, seedOf(c.id)) : d.cell }
        : {}),
      ...(preset.pole && c.post ? { pole: preset.pole, post: c.post } : {}),
      // a whole painting, not a cell of a 4 x 2 sheet: png draws it as a rig's part, unturned at the rest pose
      ...(isTongue(preset.particle) ? { deg: 0 } : {}),
    }));
  });
}

/** A rig's parts and burst at clock `t`, in map dp, in drawing order: what the app's Rig mounts (G8L-25). */
function rigDiscs(
  c: Candidate,
  preset: Extract<EffectsContent, { kind: "rig" }>,
  seed: number,
  t: number,
): EffectDisc[] {
  const s = preset.flip ? -1 : 1;
  // a worker drawn at his preset's scale (G8L-36: his body at the residents' height), everything of him with him
  const S = preset.scale ?? 1;
  const K = RIG_K * S;
  const shadow = rigShadow(preset.parts);
  const ground: EffectDisc = {
    ...shadow,
    id: `${c.id}/shadow`,
    x: c.at[0],
    y: c.at[1],
    size: shadow.size * S,
    blur: shadow.blur * S,
    spread: shadow.spread * S,
    alpha: 1,
  };
  const parts = preset.parts.map((part, k): EffectDisc => {
    const dx = rigPose(preset.parts, k, t, seed, 0);
    const dy = rigPose(preset.parts, k, t, seed, 1);
    const deg = rigPose(preset.parts, k, t, seed, 2);
    return {
      id: `${c.id}/${k}`,
      x: c.at[0] + s * K * (part.at[0] + dx),
      y: c.at[1] + K * (part.at[1] + dy),
      size: part.px * K,
      blur: 0,
      spread: 0,
      token: "isoFlammeCoeur",
      alpha: 1,
      art: part.art,
      cell: rigCell(part.motion, t, seed),
      deg: s * deg,
      ...(preset.flip ? { flip: true as const } : {}),
    };
  });
  const burst = preset.burst;
  if (!burst) return [ground, ...parts];
  const loop = rigLoopOf(preset.parts);
  const alpha = rigBurst(loop, t, seed, "alpha");
  const scale = rigBurst(loop, t, seed, "scale");
  const sparks = burstDiscs(`${c.id}/burst`).map(
    (d, k): EffectDisc => ({
      ...d.look,
      id: `${c.id}/burst/${k}`,
      x: c.at[0] + s * S * (RIG_K * burst[0] + scale * d.dx),
      y: c.at[1] + S * (RIG_K * burst[1] + scale * d.dy),
      size: d.look.size * scale * S,
      ...(d.look.len === undefined ? {} : { len: d.look.len * scale * S }),
      blur: d.look.blur * scale * S,
      spread: d.look.spread * scale * S,
      alpha,
    }),
  );
  return [ground, ...parts, ...sparks];
}

// G8L-25, villagers at work as cut-outs: one painted figure split into parts, each part a square centred on its joint,
// turned and slid by eased worklets of the clock. Every frame is the same paint, so nothing hops, and the motion is as
// smooth as the frame rate. Every loop's base period divides cycleMs, but rigPeriod stretches it by seed: a rig stands as
// painted at the clock's 0 (its phase falls inside the rest hold), and wherever its loop stands at any later rest pose.
// G8L-25b: a part may hang on a parent part (`parent`, an earlier part): the body leans about the hips and the arms and
// the tool go with it, so the whole person works, not only the tool.

/** dp per figure px: an actor's scale (CELL_DP / ART_CELL_PX). */
export const RIG_K = 48 / 384;

/** A loop's period and the share of it spent still, in the painted pose, at its start. Each worker its own period, so
 * no two beat in step (every period 5000 / n). */
export const RIG_LOOPS = {
  strike: { periodMs: 1250, hold: 0.2 },
  drill: { periodMs: 2500, hold: 0.2 },
  elder: { periodMs: 5000, hold: 0.3 },
  haul: { periodMs: 2500, hold: 0.1 },
  stir: { periodMs: 5000 / 3, hold: 0.1 },
  poke: { periodMs: 2500, hold: 0.3 },
  wrestle: { periodMs: 5000, hold: 0.05 },
  mow: { periodMs: 2500, hold: 0.25 },
  spar: { periodMs: 2500, hold: 0.2 },
} as const;
export type RigLoop = keyof typeof RIG_LOOPS;

/** Keys of one channel: flat triples [u, value, mode], u rising from the loop's hold (value 0) to 1 (value 0); mode 0
 * eases in and out, 1 accelerates into the key (a fall, a blow). */
type Keys = readonly number[];
/** A motion: its loop, and keys for its turn (degrees clockwise about the joint) and its slide (figure px, right and
 * down). `cells`: a part painted as a row of square poses shows one at a time, flat pairs [from u, pose]; pose 0 before
 * the first pair. */
type Curve = { loop: RigLoop; deg?: Keys; dx?: Keys; dy?: Keys; cells?: readonly number[] };

/** Every motion a part can play. A body leans into the work with a small dip at the knees; its tool turns in its fist. */
export const RIG_CURVES: Record<RigMotion, Curve> = {
  // the smith: the hammer raised behind, a fast fall onto the anvil with the shoulder and the body behind it, a small
  // rebound, then a slow lift; the body leans back as he raises it
  "strike.tool": {
    loop: "strike",
    deg: [0.2, 0, 0, 0.45, -25, 0, 0.58, 106, 1, 0.61, 96, 0, 0.64, 106, 0, 1, 0, 0],
  },
  "strike.body": {
    loop: "strike",
    deg: [0.2, 0, 0, 0.45, -8, 0, 0.58, 14, 1, 0.66, 11, 0, 1, 0, 0],
    dy: [0.2, 0, 0, 0.45, -3, 0, 0.58, 7, 1, 0.66, 6, 0, 1, 0, 0],
  },
  // the soldier: the blade raised slowly out and up, a lunge as it cuts down into the post, held, then he steps back
  "drill.tool": {
    loop: "drill",
    deg: [0.2, 0, 0, 0.55, -125, 0, 0.62, -60, 1, 0.75, -60, 0, 1, 0, 0],
  },
  "drill.body": {
    loop: "drill",
    deg: [0.2, 0, 0, 0.55, -8, 0, 0.62, 15, 1, 0.75, 13, 0, 0.88, -3, 0, 1, 0, 0],
    dy: [0.2, 0, 0, 0.55, -3, 0, 0.62, 8, 1, 0.75, 7, 0, 1, 0, 0],
  },
  // the elder: his weight onto the staff, a slow nod, the staff lifted and planted again
  "elder.body": { loop: "elder", deg: [0.3, 0, 0, 0.45, 7, 0, 0.7, 7, 0, 0.9, 0, 0, 1, 0, 0] },
  "elder.head": {
    loop: "elder",
    deg: [0.3, 0, 0, 0.45, 0, 0, 0.55, 16, 0, 0.68, 16, 0, 0.8, 0, 0, 1, 0, 0],
  },
  "elder.tool": {
    loop: "elder",
    deg: [0.3, 0, 0, 0.45, -5, 0, 0.7, -5, 0, 0.9, 0, 0, 1, 0, 0],
    dy: [0.3, 0, 0, 0.5, -16, 0, 0.56, 0, 1, 1, 0, 0],
  },
  // the woman at the well: she bends over the rim with the bucket, holds, and straightens with it; it swings a little
  "haul.body": { loop: "haul", deg: [0.1, 0, 0, 0.32, 24, 0, 0.48, 24, 0, 0.7, 0, 0, 1, 0, 0] },
  "haul.tool": {
    loop: "haul",
    deg: [0.1, 0, 0, 0.32, -24, 0, 0.48, -24, 0, 0.7, 6, 0, 0.8, -3, 0, 0.9, 1, 0, 1, 0, 0],
  },
  // the cook: rocks over the pot, the paddle sweeping through it the other way
  "stir.body": { loop: "stir", deg: [0.1, 0, 0, 0.35, 6, 0, 0.65, -4, 0, 0.9, 3, 0, 1, 0, 0] },
  "stir.tool": { loop: "stir", deg: [0.1, 0, 0, 0.35, -14, 0, 0.65, 12, 0, 0.9, -6, 0, 1, 0, 0] },
  // the man at the great fire: draws back, a thrust into the logs (embers fly), held, back
  "poke.body": {
    loop: "poke",
    deg: [0.3, 0, 0, 0.5, -6, 0, 0.6, 14, 1, 0.75, 12, 0, 1, 0, 0],
    dy: [0.3, 0, 0, 0.5, -2, 0, 0.6, 7, 1, 0.75, 6, 0, 1, 0, 0],
  },
  "poke.tool": { loop: "poke", deg: [0.3, 0, 0, 0.5, -8, 0, 0.6, 5, 1, 0.75, 5, 0, 1, 0, 0] },
  // the wrestlers: the locked pair heaves one way, the other, and back
  "wrestle.body": {
    loop: "wrestle",
    deg: [
      0.05, 0, 0, 0.22, 7, 0, 0.3, 6, 0, 0.5, -6, 0, 0.58, -5, 0, 0.72, 9, 1, 0.8, 8, 0, 1, 0, 0,
    ],
    dx: [
      0.05, 0, 0, 0.22, 6, 0, 0.3, 5, 0, 0.5, -6, 0, 0.58, -5, 0, 0.72, 7, 1, 0.8, 6, 0, 1, 0, 0,
    ],
  },
  // the soldier at his straw dummy: six painted poses (guard, raise, wound up, step, hit, recover), the hit on the
  // dummy's own first key; the dummy on its stake rocks back from the blow and settles
  "spar.blow": { loop: "spar", cells: [0.31, 1, 0.39, 2, 0.5, 3, 0.55, 4, 0.71, 5, 0.83, 0] },
  "spar.target": {
    loop: "spar",
    deg: [0.2, 0, 0, 0.55, 0, 0, 0.6, 16, 0, 0.7, -7, 0, 0.8, 3, 0, 0.9, -1, 0, 1, 0, 0],
  },
  // the mower: the blade swung back, a fast sweep through the grass with the whole body, a slow return
  "mow.body": { loop: "mow", deg: [0.25, 0, 0, 0.5, -9, 0, 0.62, 10, 1, 0.72, 9, 0, 1, 0, 0] },
  "mow.tool": { loop: "mow", deg: [0.25, 0, 0, 0.5, -18, 0, 0.62, 14, 1, 0.72, 12, 0, 1, 0, 0] },
};

/** A still villager's breath: its height swells by `amp` and settles over `periodMs`, about its feet; each id its own phase. */
// shortcut: 3.6 s does not divide cycleMs (5 s), so a rest pose freezes a figure at its id's phase (at most 1.5 % taller), never painted-exact; give it 5 s if a rest must read as painted.
export const BREATH = { periodMs: 3600, amp: 0.015 } as const;

/**
 * The breath's scaleY at clock `t` (ms) for a phase in [0, 1): 1 at the bottom of the breath, 1 + amp at the top. Its
 * amplitude grows over the first period, so the clock's 0 (the atelier and agree's still frame) draws every figure at rest.
 */
export function breathScale(t: number, phase: number): number {
  "worklet";
  const amp = BREATH.amp * Math.min(1, Math.max(0, t / BREATH.periodMs));
  return 1 + amp * (0.5 - 0.5 * Math.cos(2 * Math.PI * (t / BREATH.periodMs + phase)));
}

/**
 * A tug of war (the cook and Tiggy over the sausages): the whole painting leans about the feet, the cook's heave to the
 * left, then the cat's slower pull back. The period divides cycleMs, so a rest pose stands painted exact.
 */
export const TUG = { periodMs: 2500, deg: 5 } as const;

/** The tug's lean at clock `t` (ms), degrees of skewX: 0 at clock 0 and at each period, like breathScale's growth. */
export function tugLean(t: number): number {
  "worklet";
  const a = (2 * Math.PI * t) / TUG.periodMs;
  const amp = TUG.deg * Math.min(1, Math.max(0, t / TUG.periodMs));
  return amp * (0.8 * Math.sin(a) + 0.3 * Math.sin(2 * a));
}

/** The share of its loop where a blow lands: a burst's sparks start there. */
export const RIG_IMPACT: Partial<Record<RigLoop, number>> = {
  strike: 0.58,
  poke: 0.6,
  // the bucket reaches the water as she bends over the rim
  haul: 0.32,
};

/** Sparks and a flash at a blow (the anvil, the logs): `sparks` small warm streaks thrown `reach` dp up and out as the
 * burst's host grows; warm on any ground, by day and by night (A3: they read as black dots by night). */
export const RIG_BURST = {
  sparks: 6,
  reach: 6,
  spark: { size: 1.1, len: 2.6, blur: 1.5, spread: 0.3, token: "isoFlammeCoeur" },
  flash: { size: 2.5, blur: 8, spread: 2, token: "isoLueur" },
  /** Share of the loop the burst lives after the impact. */
  life: 0.2,
} as const;

/** A worker's contact shadow, dp at scale 1, centred on his feet: as wide as his legs' painting a little narrowed, soft
 * and squashed as a villager's (SOFT_CONTACT, isoShadowVeil). */
export function rigShadow(parts: readonly { px: number }[]): DiscLook {
  const w = (parts[0]?.px ?? 0) * RIG_K * 0.55;
  return {
    size: w * SOFT_CONTACT.core,
    blur: w * SOFT_CONTACT.blur,
    spread: w * SOFT_CONTACT.spread,
    flat: CONTACT_SHADOW.h,
    token: "isoShadowVeil",
  };
}

/** A part's moving chain: true when it or a part it hangs on has a motion. */
export function partMoves(
  parts: readonly { motion: string; parent?: number }[],
  k: number,
): boolean {
  for (let j: number | undefined = k; j !== undefined; j = parts[j]?.parent)
    if (parts[j]?.motion !== "still") return true;
  return false;
}

/** A rig's animated hosts (its moving parts and its burst) and its views (every part, a row of poses' clip, the burst host, its discs). */
export function rigHosts(preset: {
  parts: readonly { motion: string; parent?: number }[];
  burst?: unknown;
}): { hosts: number; views: number } {
  const moving = preset.parts.filter((_, k) => partMoves(preset.parts, k)).length;
  const burst = preset.burst ? 1 : 0;
  const curves = RIG_CURVES as Record<string, Curve | undefined>;
  const clips = preset.parts.filter((p) => curves[p.motion]?.cells).length;
  return {
    hosts: moving + burst,
    // its parts, the clip a row of poses slides behind, its contact shadow, the burst's host and discs
    views: preset.parts.length + clips + 1 + burst * (2 + RIG_BURST.sparks),
  };
}

/** A rig's own loop length: its loop's period, up to half again as long by seed (never shorter: a hammer would hop). A phase inside the hold alone kept two
 * women hauling water 300 px apart in step (round 7); a period of their own drifts them apart, and t = 0 stays the
 * painted pose. */
export function rigPeriod(loop: RigLoop, seed: number): number {
  "worklet";
  return RIG_LOOPS[loop].periodMs * (1 + 0.5 * seed);
}

/** Where in its loop a rig is at clock `t`: 0 to 1, each rig its phase inside the rest hold and its own period. */
export function rigU(loop: RigLoop, t: number, seed: number): number {
  "worklet";
  const p = (t / rigPeriod(loop, seed) + seed * RIG_LOOPS[loop].hold) % 1;
  return p < 0 ? p + 1 : p;
}

/** A channel's value at `u` between its keys; before the first key, the first value. */
export function keyed(keys: Keys | undefined, u: number, rest: number): number {
  "worklet";
  if (!keys || keys.length < 3) return rest;
  if (u <= (keys[0] ?? 0)) return keys[1] ?? rest;
  for (let k = 3; k < keys.length; k += 3) {
    const u1 = keys[k] ?? 1;
    if (u > u1) continue;
    const u0 = keys[k - 3] ?? 0;
    const v0 = keys[k - 2] ?? 0;
    const v1 = keys[k + 1] ?? 0;
    const f = Math.min(1, Math.max(0, (u - u0) / Math.max(1e-6, u1 - u0)));
    const e = keys[k + 2] === 1 ? f * f : f * f * (3 - 2 * f);
    return v0 + (v1 - v0) * e;
  }
  return keys[keys.length - 2] ?? rest;
}

/** A part's own motion at clock `t`, one channel: 0 its turn (degrees clockwise about its joint), 1 its slide right,
 * 2 its slide down (figure px). */
function moveOf(motion: string, t: number, seed: number, channel: 0 | 1 | 2): number {
  "worklet";
  const c = (RIG_CURVES as Record<string, Curve | undefined>)[motion];
  if (!c) return 0;
  const u = rigU(c.loop, t, seed);
  if (u < RIG_LOOPS[c.loop].hold) return 0;
  return keyed(channel === 0 ? c.deg : channel === 1 ? c.dx : c.dy, u, 0);
}

/** The painted pose a motion shows at clock `t`: 0 for a motion with one painting. */
export function rigCell(motion: string, t: number, seed: number): number {
  "worklet";
  const c = (RIG_CURVES as Record<string, Curve | undefined>)[motion];
  if (!c?.cells) return 0;
  const u = rigU(c.loop, t, seed);
  let cell = 0;
  for (let k = 0; k < c.cells.length && u >= (c.cells[k] ?? 1); k += 2) cell = c.cells[k + 1] ?? 0;
  return cell;
}

type PosePart = { at: readonly number[]; motion: string; parent?: number };

/** The part `up` steps above `k` on its chain (0 is k itself). */
function ancestor(parts: readonly PosePart[], k: number, up: number): number {
  "worklet";
  let j = k;
  for (let n = 0; n < up; n++) j = parts[j]?.parent ?? j;
  return j;
}

/** Part `k`'s pose at clock `t`, carried by the parts it hangs on, one field: 0 its joint's shift right, 1 its shift down
 * (figure px), 2 its turn (degrees clockwise about the joint). 0 is the painted pose. Scalars only, no allocation: a
 * chain is at most 8 parts deep, walked again for each of its links. */
export function rigPose(
  parts: readonly PosePart[],
  k: number,
  t: number,
  seed: number,
  field: 0 | 1 | 2,
): number {
  "worklet";
  let depth = 0;
  for (let j = parts[k]?.parent; j !== undefined && depth < 8; j = parts[j]?.parent) depth++;
  // the chain's map from painted to posed, root first: p -> R(th) p + (a, b)
  let th = 0;
  let a = 0;
  let b = 0;
  for (let up = depth; up >= 0; up--) {
    const part = parts[ancestor(parts, k, up)];
    if (!part) continue;
    const r = (moveOf(part.motion, t, seed, 0) * Math.PI) / 180;
    const px = part.at[0] ?? 0;
    const py = part.at[1] ?? 0;
    // this part's own move about its joint P: p -> P + m + R(r)(p - P), after the parent's map
    const qx = px + moveOf(part.motion, t, seed, 1) - (Math.cos(r) * px - Math.sin(r) * py);
    const qy = py + moveOf(part.motion, t, seed, 2) - (Math.sin(r) * px + Math.cos(r) * py);
    a += Math.cos(th) * qx - Math.sin(th) * qy;
    b += Math.sin(th) * qx + Math.cos(th) * qy;
    th += r;
  }
  if (field === 2) return (th * 180) / Math.PI;
  const px = parts[k]?.at[0] ?? 0;
  const py = parts[k]?.at[1] ?? 0;
  return field === 0
    ? Math.cos(th) * px - Math.sin(th) * py + a - px
    : Math.sin(th) * px + Math.cos(th) * py + b - py;
}

/** A blow's burst at clock `t`: its opacity (0 outside the burst) or its host's scale. */
export function rigBurst(loop: RigLoop, t: number, seed: number, field: "alpha" | "scale"): number {
  "worklet";
  const v = (rigU(loop, t, seed) - (RIG_IMPACT[loop] ?? 0.5)) / RIG_BURST.life;
  if (v < 0 || v >= 1) return field === "alpha" ? 0 : 0.4;
  return field === "alpha" ? (1 - v) ** 1.5 : 0.4 + 1.1 * v;
}

/** The loop of a rig's first moving part: its burst keeps that beat. */
export function rigLoopOf(parts: readonly { motion: string }[]): RigLoop {
  const m = parts.find((p) => p.motion !== "still")?.motion ?? "";
  return (RIG_CURVES as Record<string, Curve | undefined>)[m]?.loop ?? "strike";
}

/** The burst's still discs round the impact point, dp: the flash at the centre, then the sparks thrown up and out. */
export function burstDiscs(id: string): { dx: number; dy: number; look: DiscLook }[] {
  const rng = rngFromKey(`burst:${id}`);
  return [
    { dx: 0, dy: 0, look: RIG_BURST.flash },
    ...Array.from({ length: RIG_BURST.sparks }, (_, k) => {
      // a fan over the impact, never below it
      const a = Math.PI * (1.05 + (0.9 * (k + rng())) / RIG_BURST.sparks);
      const r = RIG_BURST.reach * (0.6 + 0.4 * rng());
      return { dx: r * Math.cos(a), dy: r * Math.sin(a), look: RIG_BURST.spark };
    }),
  ];
}
