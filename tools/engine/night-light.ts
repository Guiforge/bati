// G8L-51: the night's firelight, baked. Every fire, brazier, torch, ground pool and window a scene seats by night is an
// emitter on the ground below it; its light is a soft painted falloff (an iso ellipse, its edge broken by two slow
// waves and a grain), summed over emitters and laid on a night raster as the day ground lit by fire: inside a pool the
// player sees the day's own earth and grass in a warm light, outside it the night land, darker. The ground raster
// takes every emitter of the level's standing scene, each yard (skirt) its own building's, by the same function, so a
// pool runs from the ground onto the yard without a seam. It replaces the vector discs the app drew for `pool` and
// `blaze` (motion.ts BAKED_LIGHTS) and the additive spills the yards had (G8L-15c).
import * as content from "@/content/village/generated/index.node";
import { project, unproject } from "@/src/engine/core/projection";
import { LIGHT_TOKEN } from "@/src/engine/lighting/lights";
import type { Entity, Rect } from "@/src/engine/scene/types";
import { boxBlur } from "./decor-recede";
import { loadGroundPaint } from "./ground-paint";
import { colour, type Raster } from "./png/draw";

type Rgb = [number, number, number];
/** One emitter on the ground: its centre in map dp, radius (dp across the ground), power, colour (0 to 1, gain in), and
 * the footprint [x, y, w, h] of the building it hangs on, which its light never reaches behind. */
export type Emitter = {
  x: number;
  y: number;
  r: number;
  p: number;
  tint: Rgb;
  seed: number;
  /** G8L-79: the entity it belongs to: one source's emitters light as one pool (their strongest), not summed. */
  src: string;
  fp?: readonly [number, number, number, number];
};

/**
 * The light each effect preset throws on the ground, by preset id: radius in dp and power for one point (G8L-79: each
 * point at the full power, its source lighting with its strongest). Cold lights (crystal, glyph, beam) and particles
 * that are not flames cast none.
 */
export const EMITS: Readonly<Record<string, { r: number; p: number }>> = {
  "light.blaze": { r: 75, p: 1 },
  "light.pool": { r: 62, p: 0.8 },
  // G8L-79: 0.9 -> 1.2 (and the window's 0.5 -> 0.8): with a source's strongest emitter in place of the sum, the
  // statue's braziers lit almost no grass and the windmill's windows no ground at 4
  brazier: { r: 70, p: 1.2 },
  "brazier.small": { r: 48, p: 0.7 },
  torch: { r: 42, p: 0.7 },
  "torch.post": { r: 42, p: 0.7 },
  "fx.flame": { r: 44, p: 0.7 },
  "light.fire": { r: 36, p: 0.55 },
  // G8L-79: r 30 -> 38, p 0.5 -> 0.6, a window a small weak source (about 20 % at the wall's foot on grass, x0.55):
  // the campfire stays the one strong pool, the forge the second (r 45, p 0.8 floodlit the hamlet at 4)
  "light.window": { r: 38, p: 0.6 },
};

/** Lights that stand in the open (a pool, a brazier, a post) and the hosts that are open fires: nothing hides them. */
const OPEN = new Set(["light.pool", "light.blaze", "brazier", "brazier.small", "torch.post"]);
const OPEN_HOSTS = new Set(["campfire", "monument"]);

/** One warm family per trophy, amber to orange, and its strength (G8L-15c's table, now the firelight's); any building or
 * decor not named takes LIGHT_TOKEN at DEFAULT_LIGHT.gain. */
// shortcut: a table by configId; move it into each building's content (building.json) when a task may write the schema.
export const POOL_LIGHT: Record<string, { tint: string; gain: number }> = {
  armory: { tint: "isoFlamme", gain: 0.8 },
  campfire: { tint: "isoFlamme", gain: 1.2 },
  dragon_lair: { tint: "isoFlamme", gain: 0.85 },
  forge: { tint: "isoFlamme", gain: 0.85 },
  heroes_hall: { tint: "isoLueur", gain: 0.85 },
  // R2-COMP-01: the outer tower (default 0.65) lit the dark corner as hard as the heart; its windows are 3 emitters
  keep: { tint: "isoLueur", gain: 0.4 },
  // G8L-88: 0.8 -> 0.35, its braziers (brazier p 1.2) lit the plinth as hard as the heart's fire (0.96 against 1)
  monument: { tint: "isoLueur", gain: 0.35 },
  tent: { tint: "isoLueur", gain: 0.7 },
  champion_arena: { tint: "isoFlamme", gain: 0.6 },
  castle_wall: { tint: "isoFlamme", gain: 0.5 },
  high_road: { tint: "isoFlamme", gain: 0.5 },
  quarry: { tint: "isoFlamme", gain: 0.5 },
  watchtower: { tint: "isoFlamme", gain: 0.6 },
  // G8L-88: 0.55 -> 0.3, the fountain's basin glow (light.pool) lit the square's west rim at 12 like the brazier's
  // foot; it is the one neighbour every level has, so not lower (the hamlet's west side at 2 to 6)
  fountain: { tint: "isoFlamme", gain: 0.3 },
  well: { tint: "isoFlamme", gain: 0.55 },
  druid_grove: { tint: "isoLueur", gain: 0.55 },
  observatory: { tint: "isoLueur", gain: 0.55 },
  wizard_tower: { tint: "isoLueur", gain: 0.55 },
};
const DEFAULT_LIGHT = { tint: LIGHT_TOKEN, gain: 0.65 } as const;

/** How far behind its front faces, in cells inside the footprint, a trophy's light still reaches the ground. */
// G8L-63: soft 0.2 -> 0.45 cell, the occlusion edge behind a building fades over almost a cell, no line to trace
export const CAST_LIGHT = { under: 0.32, soft: 0.45 } as const;

export const FIRELIGHT = {
  /** A light's colour (its POOL_LIGHT tint) pulled `white` toward white, times `gain`. */
  white: 0,
  // G8L-63: 0.6 -> 0.65, every family closer to isoLueur (amber), less of the flame's orange
  amber: 0.6,
  gain: 2.4,
  /** The night land outside the pools, darkened to this share of itself; light takes the darkening back. */
  ambient: 0.88,
  /** G8L-60: the light is added to the night ground, which stays under it at `under` of itself where the light is full
   * (stones and grass show inside the pool). */
  // G8L-63: 0.35 -> 0.28, the moonlit paths' paleness weighs less inside a pool
  under: 0.28,
  /** Share of the day ground's own colour kept under the light, the rest its value. */
  // G8L-69: 0.1 -> 0.2, the lit ground tells grass from earth by hue, no longer by value
  // G8L-83: 0.2 -> 0.6, grass reads green and earth ochre inside a pool, the orange no longer replaces them
  hue: 0.6,
  /** The lit ground's value: `floor` plus `albedo` of the day ground's broad value (blurred `blurDp`), plus `detail` of
   * its fine texture (the day value less that blur): a pool is set by distance, not by the roads under it, and the
   * ground's grain shows in it. */
  // G8L-63: albedo 0.3 -> 0.2 and the detail capped at `detailCap` (a soft clip, tanh): a road's or a yard's edge was
  // x1.4 a 4 dp step, so lit earth blazed and lit grass went black, and the pool read as a cut-out of the paths
  // G8L-69: albedo 0.2 -> 0.06 over a 24 dp blur (was 12), plus `mid` of the shapes between that and the fine blur: the
  // detail was the value less a 12 dp blur, capped at 24, so a 30 dp grass lobe beside a path still went -24 against
  // +24 x bright 2.6 and the pool took the paths' shape. Now only the grain under `fineDp` is detail; a path and the
  // grass beside it are lit nearly alike, the grass a warm olive, the earth ochre (`hue`)
  albedo: 0.06,
  floor: 110,
  mid: 0.08,
  detail: 1.3,
  detailCap: 20,
  fineDp: 3,
  blurDp: 24,
  /** G8L-69: the night ground's own shapes between `fineDp` and `blurDp` (a moonlit path paler than the grass beside it)
   * flattened by `share` where the light reaches `1 / k` of full: inside a pool the paths no longer show as a bright
   * cut-out, the grain stays. */
  flatten: { share: 0.85, k: 2.5 },
  /** G8L-83: past the land's outline the light falls on a copy of the countryside tiles under it (their night and
   * day paintings), lit by the very function that lights the land, so a pool has no outline there. The copy is laid
   * opaque where the light reaches `fade` of full and faded in below it; where no light reaches the tiles show as
   * they are. G8L-79's glaze (a flat colour at the light's strength, answering as grass) left the outline in the pool. */
  beyond: { fade: 0.03 },
  /** How bright the added light is (x the ground's value and the light's colour, gain divided out). */
  // G8L-69: kept at 2.6 (2.1 tried: the night lost its glow at phone size); the knee rolls the core off
  // G8L-83: 2.6 -> 3.4, with the focused falloff (pool.focus) the flame's ground keeps its glow, the rest falls off
  bright: 3.4,
  /** G8L-60: the light's colour raised to this power (normalised to its brightest channel): amber, not beige over the
   * cool night. */
  // G8L-63: 1.8 -> 1.55, amber rather than a saturated orange decal
  // G8L-83: 1.65 -> 1.4, a warm tint over the ground's colour rather than an orange fill
  sat: 1.4,
  /** Values over `from` roll off toward 255 instead of clipping (a flat orange plateau). */
  knee: { from: 170 },
  /**
   * G8L-79: one emitter's light is min(1, p x `amp`) x (1 - q)^`pow`, q its squared distance over (its radius x `reach`)
   * squared: full at the flame, about 40 % at half the radius, nothing at it, no plateau and no edge. A source (an
   * entity) lights with its strongest emitter, and sources join as 1 - the product of (1 - each). G8L-60 to 69 summed
   * every emitter and saturated it (1 - exp(-I k)): the campfire's six emitters made one flat amber plateau that ended
   * steeply, so its pool read as the sandy crossing's outline.
   */
  // G8L-83: divided by 1 + `focus` x the distance's share of the radius (sqrt q): the flame is the one hottest point and
  // the square's edge takes about a third of it; (1 - q)^pow alone was flat near the flame and the knee clipped it
  // G8L-88: kept. A steeper tail (pow 5, reach 2.45, focus 1.2) cured the carpet at 12 but shrank every pool at 1 to 6;
  // the carpet came from the neighbours' pools adding up on the square, so the drop is taken there (`others`, the
  // fountain, the monument, LAMP)
  pool: { amp: 1, pow: 3, reach: 2.2, focus: 1 },
  /** G8L-83: every source but the strongest joins at `others` of its strength (1 - prod(1 - w v)): a second source
   * adds a local bump, several near sources no longer raise a flat floor across the square. */
  // G8L-88: 0.5 -> 0.2, the square's neighbours (fountain, keep, monument, lamps) raised a floor across it at 12
  others: 0.2,
  /** G8L-79: the ground's answer to the light, from its day colour: earth and stone 1, grass `grass` (green over red by
   * `green` levels), blurred `blurDp` so it is continuous, never a mask. */
  // G8L-83: grass 0.55 -> 0.85, the street lit and the grass beside it black at 4: earth and grass differ by colour
  surface: { grass: 0.85, green: [0, 28], blurDp: 4 },
  /** The edge's two waves (share of the radius) and the grain (dp across, share of the light). */
  wobble: 0.16,
  grain: { dp: 7, share: 0.22 },
  /** An emitter on a building's face drops to the footprint's front edge, at most this many dp. */
  drop: 60,
  /** The ground is foreshortened: a distance's vertical part counts this many times. */
  squash: 2,
} as const;

/** The footprint's front edge (its two lower sides on screen) at map x, or null past its corners. */
export function frontEdgeY(fp: Entity["footprint"], x: number): number | null {
  const [cx, cy] = fp.corner;
  const [sx, sy] = fp.size;
  const left = project([cx, cy + sy]);
  const bottom = project([cx + sx, cy + sy]);
  const right = project([cx + sx, cy]);
  const on = (a: readonly number[], b: readonly number[]) => {
    const [ax = 0, ay = 0, bx = 0, by = 0] = [...a, ...b];
    return ax <= x && x <= bx ? ay + ((x - ax) / (bx - ax || 1)) * (by - ay) : null;
  };
  return on(left, bottom) ?? on(bottom, right);
}

const seedOf = (text: string) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0) / 0xffffffff;
};

/** A token's colour pulled toward white and scaled by `gain`, 0 to 1 per channel. */
function tintOf(token: string, gain: number): Rgb {
  const amber = colour("isoLueur").c;
  const c = colour(token).c.map(
    (v, k) => v * (1 - FIRELIGHT.amber) + (amber[k] ?? 0) * FIRELIGHT.amber,
  );
  const w = FIRELIGHT.white;
  return c.map((v) => ((v / 255) * (1 - w) + w) * gain) as Rgb;
}

/** Where a light at (x, y) lands on the ground: a pool is on the ground already, a post's flame stands `pole` over its
 * foot, anything else drops to the building's front edge (`front`), at most FIRELIGHT.drop. */
function groundY(use: string, y: number, pole: number | undefined, front: number | null): number {
  if (use === "light.pool") return y;
  if (pole) return y + pole;
  return front !== null && front > y ? Math.min(front, y + FIRELIGHT.drop) : y + 4;
}

type Presets = Record<string, { pole?: number } | undefined>;

/** The emitters of a night scene's entities (buildings and decor that carry effects), on the ground under each light,
 * and, given the scene's level, the lamps painted into the ground (ground-paint.json `lamps`, G8L-83). */
export function emittersOf(entities: readonly Entity[], level?: number): Emitter[] {
  const presets = content.effectsConfig() as Presets;
  return [
    ...entities.flatMap((e) => [...entityEmitters(e, presets), ...lampEmitters(e)]),
    ...(level === undefined ? [] : paintedLamps(level)),
  ];
}

/** G8L-83: the lamps a level's ground paint declares (the market's, painted with no sprite): a street lamp's pool. */
function paintedLamps(level: number): Emitter[] {
  return (loadGroundPaint().lamps ?? [])
    .filter((l) => l.from <= level && level <= l.until)
    .map(({ at: [x, y] }) => ({
      x,
      y,
      r: PAINTED_LAMP.r,
      p: PAINTED_LAMP.p,
      tint: tintOf(DEFAULT_LIGHT.tint, FIRELIGHT.gain),
      seed: seedOf(`lamp:${x}:${y}`),
      src: `lamp:${x},${y}`,
    }));
}

/** G8L-55: street lamps (decor props, which carry no effects) and the ground under their lamp, as a share of the prop's
 * canvas; each throws a small pool there (LAMP). */
// R2-ART-02: lanterne_1 (the heart's post) lit nothing, no entry; its foot taken where lanterne_2's is
const LAMPS: Readonly<Record<string, readonly [number, number]>> = {
  lanterne_1: [0.42, 0.96],
  lanterne_2: [0.42, 0.96],
};
/** R1-ART-07: a roof beacon's (fanal_1) flame, as a share of its canvas: a small pool where it stands, so the tower and
 * the ground round its pole take its light (the painting carries only a halo of its own). */
const BEACON = { at: [0.5, 0.58], r: 34, p: 0.5 } as const;
/** A lamp's pool: small, so the street reads as a row of warm points rather than one wash. Wave 13: p 1.8 -> 0.8 and
 * r 34 -> 30 under G8L-56's firelight (gain 2.4, amber, short tail), between a lit window and a torch. */
// G8L-60: p 0.8 -> 1.3, the additive light was too faint to show a lamp's pool
// G8L-63: p 1.3 -> 1.7, a lamp's pool still a warm point at phone size under the softer, less saturated firelight
// G8L-69: p 1.7 -> 2.2, the lit grass no longer adds the paths' blaze to a lamp's pool
// G8L-79: p 2.2 -> 0.6, a lamp's pool is its own source now (min(1, p) at the post), no longer summed under a cap
// G8L-88: p 0.6 -> 0.4, the two lamps at the heart's gates (11 and 12) lit its rim as much as the fire's foot
// R2-ART-02: r 30 -> 37, p 0.4 -> 0.5, halfway to PAINTED_LAMP. G8L-88's cut was for the two lamps at the heart's gates;
// the gate, rampart and market lamps then lit nothing a phone could see, so the wall had no source at night
// R3: r 37 -> 44, p 0.5 -> 0.6, the full PAINTED_LAMP: a blind check found the halfway pool still invisible at the gates
/** G8L-88: a lamp hung among the market's stalls (ground-paint `lamps`): wider and stronger than a street lamp, so its
 * pool takes in the awning over it and the stall under it; a street lamp's three small ovals left the stalls black. */
const PAINTED_LAMP = { r: 44, p: 0.6 } as const;
const LAMP = PAINTED_LAMP;

function lampEmitters(e: Entity): Emitter[] {
  const beacon = e.kind === "decor" && e.configId === "fanal_1";
  const at = beacon ? BEACON.at : e.kind === "decor" ? LAMPS[e.configId] : undefined;
  if (!at) return [];
  const [x, y] = [e.pose.x + at[0] * e.pose.w, e.pose.y + at[1] * e.pose.h];
  const pool = beacon ? BEACON : LAMP;
  return [
    {
      x,
      y,
      r: pool.r,
      p: pool.p,
      tint: tintOf(DEFAULT_LIGHT.tint, FIRELIGHT.gain),
      seed: seedOf(`${e.id}:${x}:${y}`),
      src: e.id,
    },
  ];
}

const footprintOf = (e: Entity) =>
  [...e.footprint.corner, ...e.footprint.size] as unknown as Emitter["fp"];

type Effect = NonNullable<Entity["traits"]["effects"]>[number];

/** One entity's emitters: each effect that casts light, each of its points. */
function entityEmitters(e: Entity, presets: Presets): Emitter[] {
  const family = POOL_LIGHT[e.configId] ?? DEFAULT_LIGHT;
  const tint = tintOf(family.tint, FIRELIGHT.gain);
  const building = e.kind === "building";
  const fp = building && !OPEN_HOSTS.has(e.configId) ? footprintOf(e) : undefined;
  const front = building ? e.footprint : null;
  return (e.traits.effects ?? []).flatMap((c) =>
    effectEmitters(c, family.gain, tint, presets, fp, front).map((m) => ({ ...m, src: e.id })),
  );
}

/** One effect's emitters, one per point, each at the preset's power times the family's gain. */
function effectEmitters(
  c: Effect,
  gain: number,
  tint: Rgb,
  presets: Presets,
  fp: Emitter["fp"],
  front: Entity["footprint"] | null,
): Omit<Emitter, "src">[] {
  const emit = EMITS[c.use];
  if (!emit) return [];
  const pts = c.points ?? [c.at];
  // G8L-79: a source lights with its strongest emitter, so a group no longer shares its power
  const p = gain * emit.p;
  const pole = presets[c.use]?.pole;
  const hidden = fp && !OPEN.has(c.use) ? { fp } : {};
  return pts.map(([x, y]) => ({
    x,
    y: groundY(c.use, y, pole, front && frontEdgeY(front, x)),
    r: emit.r,
    p,
    tint,
    seed: seedOf(`${c.id}:${x}:${y}`),
    ...hidden,
  }));
}

/** A cheap value noise in [0, 1] on a lattice of 1. */
function noise(x: number, y: number): number {
  const h = (i: number, j: number) => {
    let n = Math.imul(i, 374761393) + Math.imul(j, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 0xffffffff;
  };
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [x - i, y - j].map((t) => t * t * (3 - 2 * t)) as [number, number];
  return (
    (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) +
    (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v
  );
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** 0 behind a footprint's back sides (past CAST_LIGHT.under from its front faces), 1 elsewhere: the building hides it. */
function inFront(fp: NonNullable<Emitter["fp"]>, gx: number, gy: number): number {
  const [cx, cy, sx, sy] = fp;
  const u = CAST_LIGHT.under;
  // G8L-60: a soft shadow edge (0.4 cell), not a cut
  const w = CAST_LIGHT.soft;
  const sideX = Math.max(smooth(cx - w, cx + w, gx), smooth(cy + sy - u - w, cy + sy - u + w, gy));
  const sideY = Math.max(smooth(cy - w, cy + w, gy), smooth(cx + sx - u - w, cx + sx - u + w, gx));
  return Math.min(sideX, sideY);
}

/** One emitter's light at map dp (x, y), 0 to 1: min(1, p x amp) x (1 - q)^pow inside its wobbled radius, hidden
 * behind its building's footprint. */
function emitterLight(e: Emitter, x: number, y: number): number {
  const P = FIRELIGHT.pool;
  const dx = x - e.x;
  const dy = (y - e.y) * FIRELIGHT.squash;
  const d2 = dx * dx + dy * dy;
  const R = e.r * P.reach * (1 + FIRELIGHT.wobble);
  if (d2 >= R * R) return 0;
  const t = Math.atan2(dy, dx);
  const s = e.seed * 6.283;
  const r =
    e.r *
    P.reach *
    (1 + FIRELIGHT.wobble * (0.6 * Math.sin(3 * t + s) + 0.4 * Math.sin(5 * t + 2.3 * s)));
  const q = d2 / (r * r);
  if (q >= 1) return 0;
  // G8L-83: divided by 1 + focus x the distance's share of the radius: a peak at the flame, no flat top
  const v = (Math.min(1, e.p * P.amp) * (1 - q) ** P.pow) / (1 + P.focus * Math.sqrt(q));
  if (!e.fp) return v;
  const [gx = 0, gy = 0] = unproject([x, y]);
  return v * inFront(e.fp, gx, gy);
}

/** The light at map dp (x, y), as [t, r, g, b]: t from 0 to 1 (each source's strongest emitter, sources joined as
 * 1 - the product of their darks, all but the strongest at FIRELIGHT.others), r, g, b the lights' colour weighted by
 * their strength, times t. Edges broken by the wobble, the whole grained. */
export function lightAt(
  lights: readonly Emitter[],
  x: number,
  y: number,
): [number, number, number, number] {
  const bySrc = new Map<string, number>();
  const rgb = [0, 0, 0];
  let wsum = 0;
  for (const e of lights) {
    const v = emitterLight(e, x, y);
    if (v <= 0) continue;
    if (v > (bySrc.get(e.src) ?? 0)) bySrc.set(e.src, v);
    wsum += v;
    for (let c = 0; c < 3; c++) rgb[c] = (rgb[c] ?? 0) + v * (e.tint[c] ?? 0);
  }
  if (wsum <= 0) return [0, 0, 0, 0];
  const g = FIRELIGHT.grain;
  const n = 1 - g.share / 2 + g.share * noise(x / g.dp, y / g.dp);
  const T = Math.min(1, joined([...bySrc.values()]) * n);
  return [T, ...rgb.map((c) => (c / wsum) * T)] as [number, number, number, number];
}

/** G8L-83: sources' strengths joined: the strongest whole, the others at FIRELIGHT.others, as 1 - the product of their
 * darks (a second source is a bump, not a floor). */
function joined(vs: readonly number[]): number {
  const top = Math.max(...vs);
  const at = vs.indexOf(top);
  let dark = 1 - top;
  vs.forEach((v, i) => {
    if (i !== at) dark *= 1 - v * FIRELIGHT.others;
  });
  return 1 - dark;
}

/**
 * Lays the firelight on a night raster of `bounds` at `k` px per dp: each pixel is its night colour darkened to the
 * ambient, plus the light on the same pixel of `day` (the day ground, same size): the light's colour times the day
 * ground's value, its broad shapes calmed and its grain kept. Alpha untouched.
 */
export function layFirelight(
  r: Raster,
  day: Uint8Array,
  bounds: Rect,
  k: number,
  lights: readonly Emitter[],
  under?: Under,
): void {
  const near = nearLights(lights, bounds);
  const L = lightField(r, bounds, k, near, under !== undefined);
  lightRaster(r, day, k, L, FIRELIGHT.ambient);
  if (under && near.length) layUnder(r, k, L, under);
}

/** The light per pixel, [I, r, g, b], where something takes it: the land's pixels, and every pixel when a countryside
 * lies under them (`all`); empty when no light is near. */
function lightField(
  r: Raster,
  bounds: Rect,
  k: number,
  near: Emitter[],
  all: boolean,
): Float32Array {
  const L = new Float32Array(near.length ? r.w * r.h * 4 : 0);
  if (!near.length) return L;
  for (let n = 0; n < r.w * r.h; n++) {
    if (!all && !r.data[n * 4 + 3]) continue;
    const [x, y] = [bounds.x + ((n % r.w) + 0.5) / k, bounds.y + (Math.floor(n / r.w) + 0.5) / k];
    L.set(lightAt(near, x, y), n * 4);
  }
  return L;
}

/** G8L-83: the countryside under the land's thin and empty pixels, lit by the same function (no darkening where no
 * light reaches: the tiles are drawn as they are there), laid under the land where the light reaches it. */
function layUnder(r: Raster, k: number, L: Float32Array, under: Under): void {
  const world: Raster = { w: r.w, h: r.h, data: new Uint8Array(under.night.data) };
  lightRaster(world, under.day, k, L, 1);
  const fade = FIRELIGHT.beyond.fade;
  for (let n = 0; n < r.w * r.h; n++) {
    const i = n * 4;
    const a = (r.data[i + 3] ?? 0) / 255;
    const m = a < 1 ? smooth(0, fade, L[i] ?? 0) : 0;
    if (m <= 0) continue;
    const out = a + (1 - a) * m;
    for (let c = 0; c < 3; c++)
      r.data[i + c] = Math.round(
        ((r.data[i + c] ?? 0) * a + (world.data[i + c] ?? 0) * (1 - a) * m) / out,
      );
    r.data[i + 3] = Math.round(out * 255);
  }
}

/** G8L-83: the countryside tiles under a ground raster, resampled to it (opaque): their night painting, which the app
 * draws there, and the day painting it was graded from, which the light lights. */
export type Under = { night: Raster; day: Uint8Array };

/** Every pixel of `r` that has alpha, lit by `L` (the light per pixel, empty when none reaches) on `day`, the unlit
 * ground darkened to `ambient`. */
function lightRaster(
  r: Raster,
  day: Uint8Array,
  k: number,
  L: Float32Array,
  ambient: number,
): void {
  const F = FIRELIGHT;
  const lit = L.length > 0;
  const px = (dp: number) => (lit ? Math.max(1, Math.round(dp * k)) : 0);
  const fineR = px(F.fineDp);
  const broadR = px(F.blurDp);
  const dayV = layers(day, r.w, r.h, [0], fineR, broadR);
  const nightV = lit ? layers(r.data, r.w, r.h, [0, 1, 2], fineR, broadR) : null;
  const resp = lit ? surfaceOf(day, r.w, r.h, px(F.surface.blurDp)) : null;
  for (let n = 0; n < r.w * r.h; n++) {
    if (!r.data[n * 4 + 3]) continue;
    const at = lit ? L.subarray(n * 4, n * 4 + 4) : null;
    firePixel(r.data, day, n, dayV, nightV, at, resp?.[n] ?? 1, ambient);
  }
}

/** G8L-79: the ground's answer to the light per pixel (FIRELIGHT.surface): 1 on earth, stone and sand, `grass` where the
 * day ground is green, box-blurred twice `rad` px so it is a continuous field, never a cut. */
function surfaceOf(day: Uint8Array, w: number, h: number, rad: number): Float32Array {
  const S = FIRELIGHT.surface;
  const m = new Float32Array(w * h);
  for (let n = 0; n < m.length; n++) {
    const i = n * 4;
    m[n] = smooth(S.green[0], S.green[1], (day[i + 1] ?? 0) - (day[i] ?? 0));
  }
  boxBlur(m, w, h, rad);
  boxBlur(m, w, h, rad);
  for (let n = 0; n < m.length; n++) m[n] = 1 - (1 - S.grass) * (m[n] ?? 0);
  return m;
}

/** The light's colour per channel ([I, r, g, b] in), raised to FIRELIGHT.sat, its brightest channel kept at its level
 * with the gain divided out. */
function lightHue(L: ArrayLike<number>): number[] {
  const F = FIRELIGHT;
  const I = L[0] ?? 0;
  const raw = [1, 2, 3].map((c) => ((L[c] ?? 0) / Math.max(I, 1e-6)) ** F.sat);
  const top = Math.max(...raw, 1e-6) ** (1 / F.sat);
  return raw.map((v) => (v / top ** F.sat) * (top / F.gain));
}

/** The lights that reach `bounds`. G8L-69: a light reaches 3 radii stretched by its wobble (it was cut at 3, so a tile
 * past it lost the last of a pool). */
function nearLights(lights: readonly Emitter[], bounds: Rect): Emitter[] {
  const F = FIRELIGHT;
  const reach = (e: Emitter) => F.pool.reach * (1 + F.wobble) * e.r;
  return lights.filter(
    (e) =>
      e.x + reach(e) > bounds.x &&
      e.x - reach(e) < bounds.x + bounds.w &&
      e.y + reach(e) / F.squash > bounds.y &&
      e.y - reach(e) / F.squash < bounds.y + bounds.h,
  );
}

/** Per pixel and per wanted channel (0 to 2, or [0] for the value), the image's own value, its fine and its broad
 * blur (box-blurred `fineR` and `broadR` px twice, weighted by alpha so a yard's transparent rim does not pull its edge
 * dark). */
type Layers = { own: Float32Array; fine: Float32Array; broad: Float32Array; m: number };
function layers(
  img: Uint8Array,
  w: number,
  h: number,
  channels: readonly number[],
  fineR: number,
  broadR: number,
): Layers {
  const len = w * h;
  const m = channels.length;
  const alpha = new Float32Array(len);
  const own = new Float32Array(len * m);
  for (let n = 0; n < len; n++) {
    const a = (img[n * 4 + 3] ?? 0) / 255;
    alpha[n] = a;
    channels.forEach((c, j) => {
      own[j * len + n] =
        m === 1
          ? 0.299 * (img[n * 4] ?? 0) +
            0.587 * (img[n * 4 + 1] ?? 0) +
            0.114 * (img[n * 4 + 2] ?? 0)
          : (img[n * 4 + c] ?? 0);
    });
  }
  const blurred = (rad: number) => {
    const out = new Float32Array(len * m);
    if (rad <= 0) return out.fill(0).map((_, n) => own[n] ?? 0);
    const a = Float32Array.from(alpha);
    boxBlur(a, w, h, rad);
    boxBlur(a, w, h, rad);
    for (let j = 0; j < m; j++) {
      const v = new Float32Array(len);
      for (let n = 0; n < len; n++) v[n] = (own[j * len + n] ?? 0) * (alpha[n] ?? 0);
      boxBlur(v, w, h, rad);
      boxBlur(v, w, h, rad);
      for (let n = 0; n < len; n++) out[j * len + n] = (v[n] ?? 0) / Math.max(a[n] ?? 0, 1e-3);
    }
    return out;
  };
  return { own, fine: blurred(fineR), broad: blurred(broadR), m };
}

/** A value rolled off over FIRELIGHT.knee toward 255. */
function rollOff(v: number): number {
  const f = FIRELIGHT.knee.from;
  if (v <= f) return v;
  const room = 255 - f;
  return f + (room * (v - f)) / (room + (v - f));
}

/** Pixel `n`: its night colour darkened to the ambient and kept `under` where the light is full, its mid-scale shapes
 * (between the fine and the broad blur, `nightV`) flattened by `flatten` x the light, plus the light `L` ([I, r, g, b])
 * on the day ground's value (`dayV`: its value, fine and broad values), the light times the ground's answer `resp`. */
function firePixel(
  d: Uint8Array,
  day: Uint8Array,
  n: number,
  dayV: Layers,
  nightV: Layers | null,
  L: ArrayLike<number> | null,
  resp: number,
  ambient: number,
): void {
  const [d0, f0, b0] = [dayV.own[n] ?? 0, dayV.fine[n] ?? 0, dayV.broad[n] ?? 0];
  const F = FIRELIGHT;
  const i = n * 4;
  const I = L?.[0] ?? 0;
  // G8L-79: the light and the darkening under it both scaled by the ground's answer (grass takes less, never none)
  const t = I * resp;
  const amb = ambient + (1 - ambient) * Math.min(1, t * 2);
  const keep = amb * (1 - t * (1 - F.under));
  const value =
    F.floor +
    (b0 - F.floor) * F.albedo +
    (f0 - b0) * F.mid +
    F.detailCap * Math.tanh(((d0 - f0) * F.detail) / F.detailCap);
  const hue = lightHue(L ?? [0, 0, 0, 0]);
  const len = dayV.own.length;
  const flat = Math.min(1, t * F.flatten.k) * F.flatten.share;
  for (let c = 0; c < 3; c++) {
    const own = d[i + c] ?? 0;
    const mid = nightV ? (nightV.fine[c * len + n] ?? own) - (nightV.broad[c * len + n] ?? own) : 0;
    const night = (own - mid * flat) * keep;
    if (I <= 0) {
      d[i + c] = Math.max(0, Math.min(255, Math.round(night)));
      continue;
    }
    const ground = Math.max(0, value + F.hue * ((day[i + c] ?? 0) - d0));
    const tint = hue[c] ?? 0;
    d[i + c] = Math.max(
      0,
      Math.min(255, Math.round(rollOff(night + ground * tint * t * F.bright))),
    );
  }
}

/** What the digests hash for the firelight: its constants, the families' colours and the emitters. */
export const firelightInput = (lights: readonly Emitter[]) => [
  EMITS,
  FIRELIGHT,
  CAST_LIGHT,
  POOL_LIGHT,
  DEFAULT_LIGHT,
  [...OPEN, ...OPEN_HOSTS],
  lights.map((e) => [e.x, e.y, e.r, e.p, e.tint, e.seed, e.src, e.fp ?? null]),
];
