// G8L-40: one light for every trophy. `npm run content` bakes, from each trophy painting (every stage and crown of
// every building but the high road, day and night), a toned copy under content/village/generated/lit/, and the
// generator points the building's image at it (generate.ts litImages). The owner's pick of the light spike (G8L-37,
// variant L3): each painting pulled toward the family's value and colour cast, then a soft lit side on the left and a
// shade side on the right, so every trophy is lit from the same side. The measure is recomputed from the paintings on
// every run, never written per building, so a painting repainted later is corrected the same way. Alpha is never
// touched (night alpha stays day alpha); painted lights (windows, fires: bright and warm) keep their colour.
import fs from "node:fs";
import path from "node:path";
import { rawColors } from "@/constants/rawColors";
import { bakeJobs, bakeKey, cached, codecInChildren, fileDigest } from "./bake-cache";
import { DAY_LOOK } from "./day-look";
import { opaqueMean, RECEDE, recede } from "./decor-recede";
import { ROOT } from "./format";
import { provenanceText } from "./provenance";

export const LIT_DIR = "content/village/generated/lit";
const BUILDINGS = "content/village/buildings";
/** Not a trophy: the road is ground, its paint is the road's. */
const UNLIT = new Set(["high_road"]);

/** The spike's L3 values. */
export const ONE_LIGHT = {
  /** share of the gap to the family's median luminance closed (as a power of the ratio) */
  value: 0.6,
  /** share of the painting's colour cast replaced by the family's, by day and by night */
  // G8L-56 pass 4: day 0.7 -> 0.4, the family's grey cast washed every trophy to the same beige
  // G8L-79: night 0.4 -> 0.2, the night family's blue cast made neighbours one blue at the map's edges
  cast: { day: 0.4, night: 0.2 },
  /** G8L-51: a night painting painted as bright as its day (the statue's) may drop to half */
  gain: { day: [0.75, 1.5], night: [0.5, 1.5] },
  /** G8L-83: by night the material (not its painted lights) x `night` after the family's gain: off the square the
   * buildings merged with the moonlit grass into one blue-violet mass; about 10 % over the ground they stand on */
  nightLift: 1.1,
  /** lit-side lift and shade-side drop at the body's edges, and the same for a painting measured as lit from the right */
  side: 0.1,
  sideFix: 0.18,
  /** G8L-56: by day the material's pop, the flames' knee and the split tone, from the day look (day-look.ts) */
  pop: DAY_LOOK.trophy.pop,
  dayKnee: DAY_LOOK.trophy.dayKnee,
  split: DAY_LOOK.trophy.split,
} as const;

type Light = "day" | "night";
type Rgb = [number, number, number];
export type Measure = {
  lum: number;
  sat: number;
  cast: Rgb;
  /** left half's mean luminance over the right half's */
  leftOverRight: number;
  x0: number;
  x1: number;
  /** opaque pixels counted */
  n: number;
};

const lum = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;
const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The opaque body's leftmost and rightmost columns. */
function bodyColumns(d: Uint8Array, w: number): [number, number] {
  let [x0, x1] = [w, 0];
  for (let p = 0; p < d.length / 4; p++)
    if ((d[p * 4 + 3] ?? 0) > 128) {
      x0 = Math.min(x0, p % w);
      x1 = Math.max(x1, p % w);
    }
  return [x0, x1];
}

/** One opaque pixel's colour, read once. */
const rgbAt = (d: Uint8Array, i: number): Rgb => [d[i] ?? 0, d[i + 1] ?? 0, d[i + 2] ?? 0];

/** A painting's measure over its opaque pixels (alpha over 128). */
export function measure(d: Uint8Array, w: number): Measure {
  const [x0, x1] = bodyColumns(d, w);
  const mid = (x0 + x1) / 2;
  const side: Record<"left" | "right", [number, number]> = { left: [0, 0], right: [0, 0] };
  const cast: Rgb = [0, 0, 0];
  let [ss, ts, n] = [0, 0, 0];
  for (let p = 0; p < d.length / 4; p++) {
    if ((d[p * 4 + 3] ?? 0) <= 128) continue;
    const c = rgbAt(d, p * 4);
    const l = lum(...c);
    const half = p % w < mid ? side.left : side.right;
    half[0] += l;
    half[1] += 1;
    ss += saturation(c);
    ts += l;
    cast[0] += c[0] - l;
    cast[1] += c[1] - l;
    cast[2] += c[2] - l;
    n++;
  }
  const k = Math.max(1, n);
  const mean = ([s, c]: [number, number]) => s / Math.max(1, c);
  return {
    lum: ts / k,
    sat: ss / k,
    cast: [cast[0] / k, cast[1] / k, cast[2] / k],
    leftOverRight: side.right[1] ? mean(side.left) / Math.max(1e-6, mean(side.right)) : 1,
    x0,
    x1,
    n,
  };
}

/** HSV saturation. */
function saturation([r, g, b]: Rgb): number {
  const mx = Math.max(r, g, b, 1);
  return (mx - Math.min(r, g, b)) / mx;
}

/** One measure for paintings drawn side by side (the rampart's pieces): their pixels pooled. */
export function pooled(ms: readonly Measure[]): Measure {
  const n = ms.reduce((a, m) => a + m.n, 0) || 1;
  const avg = (f: (m: Measure) => number) => ms.reduce((a, m) => a + f(m) * m.n, 0) / n;
  return {
    lum: avg((m) => m.lum),
    sat: avg((m) => m.sat),
    cast: [0, 1, 2].map((c) => avg((m) => m.cast[c] ?? 0)) as Rgb,
    leftOverRight: 1,
    x0: 0,
    x1: 0,
    n,
  };
}

export const median = (xs: readonly number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)] ?? 0;
};

/** The family a light's paintings are pulled to: the median luminance and the median cast of all of them. */
export function familyOf(ms: readonly Measure[]): { lum: number; cast: Rgb } {
  return {
    lum: median(ms.map((m) => m.lum)),
    cast: [0, 1, 2].map((c) => median(ms.map((m) => m.cast[c] ?? 0))) as Rgb,
  };
}

/** Tones one straight-alpha RGBA painting in place toward `family`, lit from the left. */
export function oneLight(
  d: Uint8Array,
  w: number,
  m: Measure,
  family: { lum: number; cast: Rgb },
  light: Light,
  sided = true,
): void {
  const L = ONE_LIGHT;
  const [lo, hi] = L.gain[light];
  const gain = Math.max(lo, Math.min(hi, (family.lum / Math.max(1, m.lum)) ** L.value));
  const pull = (c: 0 | 1 | 2) => L.cast[light] * (family.cast[c] - m.cast[c]);
  const shift: Rgb = [pull(0), pull(1), pull(2)];
  const side = m.leftOverRight < 1 ? L.sideFix : L.side;
  const half = Math.max(1, (m.x1 - m.x0) / 2);
  for (let p = 0; p < d.length / 4; p++) {
    if ((d[p * 4 + 3] ?? 0) === 0) continue;
    const u = Math.max(-1, Math.min(1, ((p % w) - (m.x0 + half)) / half)); // -1 left edge, 1 right edge
    tonePixel(d, p * 4, gain, shift, sideTint(sided ? side * u : 0, light), light);
  }
}

/** One pixel toned: cast shifted, gained, sided; a painted light (bright and warm) keeps its colour, the cast and the
 * side touch only the material. */
function tonePixel(
  d: Uint8Array,
  i: number,
  gain: number,
  shift: Rgb,
  lit: Rgb,
  light: Light,
): void {
  const c0 = rgbAt(d, i);
  const warm = c0[0] - c0[2];
  const l = lum(...c0);
  const keep = light === "night" ? nightLight(c0) : smooth(30, 80, warm) * smooth(70, 130, l);
  // by night a painted light keeps its value too (a bright sprite's gain under 1 would dim its windows); by day the
  // key also catches sunlit straw and yellow stone, which the gain must reach
  const g = light === "night" ? 1 + (1 - keep) * (gain * ONE_LIGHT.nightLift - 1) : gain;
  const tone = (v0: number, sh: number, li: number) =>
    (v0 + (1 - keep) * sh * Math.min(1, v0 / 60)) * g * (1 + (1 - keep) * (li - 1));
  const t: Rgb = [
    tone(c0[0], shift[0], lit[0]),
    tone(c0[1], shift[1], lit[1]),
    tone(c0[2], shift[2], lit[2]),
  ];
  const { value, sat } = ONE_LIGHT.pop;
  const [pv, ps] =
    light === "day" ? [1 + (1 - keep) * (value - 1), 1 + (1 - keep) * (sat - 1)] : [1, 1];
  const tl = lum(...t);
  const { from, keep: kk } = ONE_LIGHT.dayKnee;
  const knee = light === "day" && tl > from ? 1 - keep * (1 - (from + (tl - from) * kk) / tl) : 1;
  const S = ONE_LIGHT.split;
  const st = light === "day" ? (1 - keep) * ((tl - S.mid) / (tl < S.mid ? S.mid : 255 - S.mid)) : 0;
  const tone2 = st < 0 ? S.cool : S.warm;
  for (let c = 0; c < 3; c++)
    d[i + c] = clamp((tl + ((t[c] ?? 0) - tl) * ps) * pv * knee + (tone2[c] ?? 0) * Math.abs(st));
}

/** G8L-51: how much a night pixel is a painted light (a flame, a lit window): bright, saturated and warm. A cream
 * plinth (pale) or a red sail (dark) is material and takes the night; the old key (warm over 12, value over 45) kept
 * both at their day value. */
function nightLight(c: Rgb): number {
  return (
    smooth(0.35, 0.6, saturation(c)) * smooth(95, 160, lum(...c)) * smooth(20, 60, c[0] - c[2])
  );
}

/** The side's multiplier at `s` (negative on the left): left lifted and warm (cool by night: the moon), right dropped and cool. */
function sideTint(s: number, light: Light): Rgb {
  if (s >= 0) return [1 - s * 0.95, 1 - s * 0.85, 1 - s * 0.6];
  return light === "night"
    ? [1 - s * 0.7, 1 - s * 0.85, 1 - s * 1.0]
    : [1 - s * 1.0, 1 - s * 0.85, 1 - s * 0.55];
}

/**
 * G8L-51: the moon's rim by night, from the same side as the day's sun (upper left): the painting's edges that face it
 * catch a cool light `width` of the body's width deep, `strength` of isoNuitLune added at the very edge, so a roof and a
 * wall's lit side part from the dark land. A rampart piece takes its top edge only (its sides meet the next piece).
 */
export const MOON_RIM = {
  token: "isoNuitLune",
  // G8L-56: 0.42 -> 0.6 -> 0.75, width 1/110 -> 1/80: the roofs catch the moon
  // G8L-79: 0.75 -> 0.95, width 1/80 -> 1/60: the archery range, the quarry and the arms hall stood blue-grey on the
  // blue-grey grass at the map's edge
  strength: 0.95,
  width: 1 / 60,
  dir: [-0.45, -0.9],
} as const;
/**
 * G8L-63: a fountain's water by night catches the moon and its own glow: where the day painting is water (blue and
 * green over red by `key`), `sheen` of the moon's colour scaled by the day's value is added, and on its bright strokes
 * (day value over `from`: falls, foam, ripples) `glint` more, `warm` of it in isoLueur (the fountain's lamps).
 */
export const WATER_NIGHT = {
  ids: ["fountain"],
  key: [12, 30],
  sheen: 0.7,
  from: 140,
  glint: 1,
  warm: 0.3,
} as const;

/** Adds the water's moonlight to a night painting in place, read from its day painting of the same size. */
export function waterNight(night: Uint8Array, day: Uint8Array): void {
  const W = WATER_NIGHT;
  const [moon, glow] = [rgbOf(MOON_RIM.token), rgbOf("isoLueur")];
  for (let i = 0; i < night.length; i += 4) {
    if (!(night[i + 3] ?? 0) || !(day[i + 3] ?? 0)) continue;
    const c = rgbAt(day, i);
    const water = smooth(W.key[0], W.key[1], Math.min(c[1], c[2]) - c[0]);
    if (water <= 0) continue;
    const l = lum(...c) / 255;
    const g = W.glint * smooth(W.from, 230, l * 255);
    for (let k = 0; k < 3; k++) {
      const light = (moon[k] ?? 0) * (1 - g * W.warm) + (glow[k] ?? 0) * g * W.warm;
      night[i + k] = clamp((night[i + k] ?? 0) + water * light * (W.sheen * l + g));
    }
  }
}

/** G8L-51: a painted light's value over `from` keeps `keep` of the rest, so a near-white glow (the armory's round door)
 * reads as warm lamplight, not a disc; the firelight on the ground carries the brightness now. */
export const LIGHT_KNEE = { from: 175, keep: 0.4 } as const;

/** The moon rim's added share per pixel of a `w`-wide straight-alpha painting: lit from (vx, vy), `reach` px deep. */
function rimShare(
  d: Uint8Array,
  w: number,
  reach: number,
  vx: number,
  vy: number,
  strength: number = MOON_RIM.strength,
): Float32Array {
  const h = d.length / 4 / w;
  const alpha = (x: number, y: number) =>
    x < 0 || y < 0 || x >= w || y >= h ? 0 : (d[(y * w + x) * 4 + 3] ?? 0);
  const edge = (x: number, y: number) => {
    for (let k = 1; k <= reach; k++)
      if (alpha(Math.round(x + k * vx), Math.round(y + k * vy)) < 64)
        return strength * (1 - (k - 1) / reach) ** 1.5;
    return 0;
  };
  const add = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) if (alpha(x, y) > 128) add[y * w + x] = edge(x, y);
  return add;
}

/**
 * R2-GLI-03: takes the moon's rim back off a night painting's pixel `p` (`share` of 0 to 1 of it). The rim lights every
 * opaque pixel with an empty upper-left neighbour, a pad's ragged painted outline too, and plate-light then fades only
 * their alpha, so the pale rim stayed as snow-like specks on the dark ground. plate-light calls it on the plate's
 * ground-level pixels (its groundLine test), before it fades them.
 */
export function unrimGround(d: Uint8Array, w: number, share: (p: number) => number): void {
  const m = measure(d, w);
  const reach = Math.max(2, Math.round((m.x1 - m.x0) * MOON_RIM.width));
  const add = rimShare(d, w, reach, MOON_RIM.dir[0], MOON_RIM.dir[1]);
  const moon = rgbOf(MOON_RIM.token);
  for (let p = 0; p < add.length; p++) {
    const a = (add[p] ?? 0) * share(p);
    if (a > 0)
      for (let c = 0; c < 3; c++) d[p * 4 + c] = clamp((d[p * 4 + c] ?? 0) - a * (moon[c] ?? 0));
  }
}

/** A painted light's highlight kneed at LIGHT_KNEE, then `a` of `moon` added, on the pixel at `i`. */
function kneeAndRim(d: Uint8Array, i: number, a: number, moon: Rgb): void {
  const l = lum(d[i] ?? 0, d[i + 1] ?? 0, d[i + 2] ?? 0);
  const f =
    l > LIGHT_KNEE.from ? (LIGHT_KNEE.from + (l - LIGHT_KNEE.from) * LIGHT_KNEE.keep) / l : 1;
  for (let c = 0; c < 3; c++)
    d[i + c] = clamp((d[i + c] ?? 0) * f + Math.max(0, a) * (moon[c] ?? 0));
}

/** Adds the moon's rim to one straight-alpha night painting in place, its painted lights' highlights kneed first. */
export function moonRim(d: Uint8Array, w: number, m: Measure, piece: boolean): void {
  const reach = Math.max(2, Math.round((m.x1 - m.x0) * MOON_RIM.width));
  const [vx, vy] = piece ? [0, -1] : MOON_RIM.dir;
  const moon = rgbOf(MOON_RIM.token);
  const add = rimShare(d, w, reach, vx, vy);
  for (let p = 0; p < add.length; p++) kneeAndRim(d, p * 4, add[p] ?? 0, moon);
}

/**
 * G8L-56 pass 4: the day's sun on every trophy from the upper left, from the painting's own alpha: edges facing the sun
 * (`dir`) catch `warm` of `token` a `width` of the body deep, edges facing away (-`dir`) darken by up to `cool`, bluer.
 */
export const SUN_RIM = {
  token: "isoLueur",
  warm: DAY_LOOK.trophy.rim.warm,
  cool: DAY_LOOK.trophy.rim.cool,
  width: 1 / 45,
  dir: [-0.45, -0.9],
} as const;

/** Adds the sun's rim to one straight-alpha day painting in place (a rampart piece takes its top edge only). */
export function sunRim(d: Uint8Array, w: number, m: Measure, piece: boolean): void {
  const reach = Math.max(2, Math.round((m.x1 - m.x0) * SUN_RIM.width));
  const [vx, vy] = piece ? [0, -1] : SUN_RIM.dir;
  const lit = rimShare(d, w, reach, vx, vy, SUN_RIM.warm);
  const shade = piece
    ? new Float32Array(lit.length)
    : rimShare(d, w, reach, -vx, -vy, SUN_RIM.cool);
  const sun = rgbOf(SUN_RIM.token);
  for (let p = 0; p < lit.length; p++) {
    const [a, b] = [lit[p] ?? 0, shade[p] ?? 0];
    if (a <= 0 && b <= 0) continue;
    const i = p * 4;
    for (let c = 0; c < 3; c++)
      d[i + c] = clamp(
        (d[i + c] ?? 0) * (1 - b * ([1, 0.9, 0.6][c] ?? 1)) + a * (sun[c] ?? 0) * 0.6,
      );
  }
}

/**
 * G8L-51: by night a painted light (nightLight) throws a warm glow on the material around it, `reach` of the body's
 * width, so a brazier lights the statue and plinth beside it and a window its wall: the light's mask blurred (three box
 * passes), `strength` of the flame colour added at the blurred mask's peak, never on the light itself.
 */
// G8L-56: from a blurred glow round the flames to a light from below (the statue at 12 stood black, then pale all over)
// G8L-63: strength 0.8 -> 0.5 for its one user now, the campfire (its pad went cream)
export const FIRE_SPILL = { token: "isoLueur", strength: 0.5, dark: 0.3, full: 0.75 } as const;
/** Only where a fire stands in the open beside the body (the statue's braziers): on a wall's window or the armory's
 * painted door disc the spill only grew the glow. */
// wave 13: monument/monument left it, G8L-59's night paints its braziers' light from below; the spill blew the plinth out
// G8L-63: the campfire's stages, its painted pad lit from the fire above it (its dark pad was a cut-out in its own pool)
export const SPILLS = new Set<string>(
  ["rough", "solid", "grand", "legendary", "mythic"].map((v) => `campfire/${v}`),
);

/** Round 7: a painting that stands beside the great fire takes its light on that side: `strength` of the flame colour,
 * nothing left of `from` of its width and full at its right edge (the fountain stands left of the campfire at every
 * level, and came out icy blue beside it). */
export const FIRE_SIDE = { strength: 0.7, from: 0.3 } as const;
export const SIDE_LIT = new Set<string>(
  ["rough", "solid", "grand", "legendary", "mythic"].map((v) => `fountain/${v}`),
);

function fireSide(d: Uint8Array, w: number): void {
  const fire = rgbOf(FIRE_SPILL.token);
  for (let p = 0; p < d.length / 4; p++) {
    if (!(d[p * 4 + 3] ?? 0) || nightLight(rgbAt(d, p * 4)) > 0.5) continue;
    const a = FIRE_SIDE.strength * smooth(FIRE_SIDE.from, 1, (p % w) / w);
    if (a > 0.004) warm(d, p * 4, a, fire);
  }
}

/** G8L-56 pass 4: the statue lit from below by its braziers, `strength` of the flame colour, full from `full` of the
 * body's height (top 0, foot 1) down, nothing over `dark`: plinth and legs lit, shoulders, head and spear left bronze. */
export function fireSpill(d: Uint8Array, w: number): void {
  const n = d.length / 4;
  const h = n / w;
  let [y0, y1] = [h, 0];
  for (let p = 0; p < n; p++)
    if ((d[p * 4 + 3] ?? 0) > 128) {
      y0 = Math.min(y0, Math.floor(p / w));
      y1 = Math.max(y1, Math.floor(p / w));
    }
  const fire = rgbOf(FIRE_SPILL.token);
  for (let p = 0; p < n; p++) {
    if (!(d[p * 4 + 3] ?? 0) || nightLight(rgbAt(d, p * 4)) > 0.5) continue;
    const t = (Math.floor(p / w) - y0) / Math.max(1, y1 - y0);
    const a = FIRE_SPILL.strength * smooth(FIRE_SPILL.dark, FIRE_SPILL.full, t);
    if (a > 0.004) warm(d, p * 4, a, fire);
  }
}

/** The glow on the material at `i`: `a` of `fire` added in proportion to the material's own value, plus a floor. */
function warm(d: Uint8Array, i: number, a: number, fire: Rgb): void {
  for (let c = 0; c < 3; c++) {
    const v = d[i + c] ?? 0;
    d[i + c] = clamp(v + a * (fire[c] ?? 0) * (0.35 + v / 160));
  }
}

/**
 * G8L-51: night paintings painted in daylight (the statue's white plinth and sunlit bronze, the farm's orange sails):
 * every colour key reads them as lit, so they take a night grade first, everything but their fires darkened toward
 * the moon's blue and half desaturated. The windmill building's own sails (elements/) are night paintings already.
 */
// shortcut: a list by painting; drop an entry when that painting is repainted as a night.
// wave 13: monument/monument left the list, G8L-59 repainted its night (mon.py night) and the grade darkened it twice
// G8L-60: farm/mythic left too, its night is a night painting now and the grade made it a near-black silhouette
export const DAY_PAINTED = new Set<string>();
export const NIGHT_GRADE = { mul: [0.46, 0.5, 0.66], grey: 0.5 } as const;

/** Grades one day-lit painting to night in place; a flame (bright, saturated, warm) keeps its colour. */
export function nightGrade(d: Uint8Array): void {
  const [mr, mg, mb] = NIGHT_GRADE.mul;
  for (let i = 0; i < d.length; i += 4) {
    if ((d[i + 3] ?? 0) === 0) continue;
    const c = rgbAt(d, i);
    const fire = smooth(0.4, 0.65, saturation(c)) * smooth(165, 215, lum(...c));
    const l = lum(...c);
    const grey = (v: number) => v + NIGHT_GRADE.grey * (l - v);
    const mix = (v: number, m: number) => clamp(v * fire + grey(v) * m * (1 - fire));
    d[i] = mix(c[0], mr);
    d[i + 1] = mix(c[1], mg);
    d[i + 2] = mix(c[2], mb);
  }
}

/** A rawColors hex as 0 to 255 channels. */
function rgbOf(token: string): Rgb {
  const hex = (rawColors as Record<string, string>)[token];
  if (!hex) throw new Error(`trophy-light: no rawColors token ${token}`);
  return [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as Rgb;
}

/**
 * `group`: paintings measured as one (a rampart stretch's pieces, drawn edge to edge, so one gain and no seam);
 * `piece`: a rampart piece, pulled to the family but not counted in it and never given a side (a per-piece gradient
 * would saw-tooth along a wall), as the spike did with walls.
 */
export type LitJob = {
  id: string;
  visual: string;
  light: Light;
  source: string;
  out: string;
  group: string;
  piece: boolean;
};

const SQUARE = "content/village/map/square.json";

/** The rampart pieces square.json names (the castle wall's runs, corners and ends), both lights. */
function rampartJobs(): LitJob[] {
  const sq = JSON.parse(fs.readFileSync(path.join(ROOT, SQUARE), "utf8")) as {
    rampart: { pieces: Record<string, Record<string, { day: string; night: string }>> };
  };
  return Object.entries(sq.rampart.pieces).flatMap(([stretch, pieces]) =>
    Object.entries(pieces).flatMap(([name, e]) =>
      (["day", "night"] as const).map((light) => ({
        id: "rampart",
        visual: `${stretch}_${name}`,
        light,
        source: e[light],
        out: `${LIT_DIR}/rampart/${path.basename(e[light]).replace(/\.webp$/, light === "day" ? ".jour.webp" : ".webp")}`,
        group: `rampart:${stretch}:${light}`,
        piece: true,
      })),
    ),
  );
}

/** Every trophy painting the bake lights: each building's stage and crown visuals and the rampart's pieces, both lights, sorted. */
export function litJobs(): LitJob[] {
  const jobs: LitJob[] = [];
  for (const id of fs.readdirSync(path.join(ROOT, BUILDINGS)).sort()) {
    const file = path.join(ROOT, BUILDINGS, id, "building.json");
    if (UNLIT.has(id) || !fs.existsSync(file)) continue;
    const b = JSON.parse(fs.readFileSync(file, "utf8")) as {
      stages?: Record<string, { visual: string }>;
      crowns?: { visual: string }[];
    };
    const visuals = new Set([
      ...Object.values(b.stages ?? {}).map((s) => s.visual),
      ...(b.crowns ?? []).map((c) => c.visual),
    ]);
    for (const visual of [...visuals].sort())
      for (const [light, t] of [
        ["day", "jour"],
        ["night", "nuit"],
      ] as const) {
        const source = `${BUILDINGS}/${id}/${visual}.${t}.webp`;
        if (fs.existsSync(path.join(ROOT, source)))
          jobs.push({
            id,
            visual,
            light,
            source,
            out: `${LIT_DIR}/${id}/${visual}.${t}.webp`,
            group: source,
            piece: false,
          });
      }
  }
  return [...jobs, ...rampartJobs()];
}

/**
 * G8L-79: a night painting's own colour: its material's departure from the night family's cast (each channel's distance
 * from its value, less that shared cast) times `sat`, a painted light (nightLight) left as it is. The shared moonlit blue
 * is not raised (a chroma lift from grey made the rampart violet), only what tells a roof, a wall and a neighbour apart.
 * (A share of the day painting's chroma was tried and dropped: it tinted the paintings' ground plates salmon, the farm's
 * garden and the training ring cut sharp at their edges.)
 */
export const NIGHT_LOCAL = { sat: 1.3 } as const;

/**
 * The great fire's crowns are painted lit by their own fire by night. The family pull (a gain under 1, a cool cast) and
 * NIGHT_LOCAL turned that lit cream stone green, so these keys skip both: only their bright pixels (value over `from`,
 * full at `full`) take the channel gains `mul`, cream to amber.
 */
export const FIRE_PAINTED = {
  keys: ["campfire/great_fire_10", "campfire/great_fire_11", "campfire/great_fire_12"],
  from: 130,
  full: 235,
  mul: [0.94, 0.8, 0.62],
} as const;
const firePainted = (job: { id: string; visual: string; light: Light }) =>
  job.light === "night" &&
  (FIRE_PAINTED.keys as readonly string[]).includes(`${job.id}/${job.visual}`);

export function fireAmber(d: Uint8Array): void {
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const c = rgbAt(d, i);
    const k = smooth(FIRE_PAINTED.from, FIRE_PAINTED.full, lum(...c));
    for (let n = 0; n < 3; n++)
      d[i + n] = clamp((c[n] ?? 0) * (1 + k * ((FIRE_PAINTED.mul[n] ?? 1) - 1)));
  }
}

/**
 * Lot H: the late stages that read like a mobile game by day (the barn's red roof and orange walls, the observatory's
 * gold dome), by key, after the family pull so no family median moves (R6). The loud pixels (saturation over 0.25,
 * full past 0.6) lose up to `desat` of their saturation and `value` of their value, tilted by `tilt` (reds to brick,
 * gold to brass); a muted pixel is untouched. A value of 0 puts the paintings back, the sources are untouched.
 */
export const DAY_MUTE = {
  keys: ["barn/mythic", "observatory/mythic"],
  desat: 0.25,
  value: 0.06,
  tilt: [0.96, 1, 1.04],
} as const;

const HOW = `one light for every trophy, by tools/engine/trophy-light.ts (G8L-40), run by npm run content: the source painting pulled ${ONE_LIGHT.value * 100} % toward the family's median luminance (gain ${ONE_LIGHT.gain.day.join(" to ")}, night ${ONE_LIGHT.gain.night.join(" to ")}), its colour cast ${ONE_LIGHT.cast.day * 100} % (night ${ONE_LIGHT.cast.night * 100} %) toward the family's, a ${ONE_LIGHT.side * 100} % lit side on the left, by day its material ${Math.round((ONE_LIGHT.pop.value - 1) * 100)} % brighter and ${Math.round((ONE_LIGHT.pop.sat - 1) * 100)} % more saturated (G8L-56) (${ONE_LIGHT.sideFix * 100} % on a painting lit from the right), painted lights kept, by night the daylit paintings (${[...DAY_PAINTED].join(", ") || "none"}) graded to night after the family pull, the warm spill of the open fires of ${[...SPILLS].join(", ") || "none"} on the material around them and a cool moon rim on the edges facing the upper left (G8L-51), the water of ${WATER_NIGHT.ids.join(", ")} catching the moon and its lamps (G8L-63), the material's departure from the night family's cast x${NIGHT_LOCAL.sat} (G8L-79); by day a warm sun rim on the edges facing the upper left, a cool shade on those facing away, the material's lights toward gold and its darks toward violet (G8L-56), the rampart's pieces by day receded as scenery, ${RECEDE.desat * 100} % of their saturation and ${RECEDE.contrast * 100} % of their contrast taken out (G8L-63), the loud colours of ${DAY_MUTE.keys.join(", ")} by day up to ${DAY_MUTE.desat * 100} % less saturated and ${DAY_MUTE.value * 100} % darker, reds to brick and gold to brass (lot H), alpha kept, no model call; the painting is the source's`;
const HOW_FIRE = `by tools/engine/trophy-light.ts, run by npm run content: a night painting already lit by its own fire, left out of the family pull; its pixels over ${FIRE_PAINTED.from} of value toward amber (x${FIRE_PAINTED.mul.join(", x")} at ${FIRE_PAINTED.full}), a cool moon rim on the edges facing the upper left, alpha kept, no model call; the painting is the source's`;

/**
 * R2-COMP-01: the outer pair (the keep's round tower and the monument's statue, outside the wall) by night: the same
 * warm windows and gold as the core, but alone in a dark corner they outweighed the heart's campfire. Their painted
 * lights x `lights` and their material x `material`, so they stay lit and read below the fire (bake-time effect: a
 * value of 1 puts the paintings back, the sources are untouched).
 */
export const OUTER_NIGHT = { ids: ["keep", "monument"], lights: 0.72, material: 0.88 } as const;

function outerNight(d: Uint8Array): void {
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const k = nightLight(rgbAt(d, i));
    const f = OUTER_NIGHT.material + (OUTER_NIGHT.lights - OUTER_NIGHT.material) * k;
    for (let c = 0; c < 3; c++) d[i + c] = clamp((d[i + c] ?? 0) * f);
  }
}

/** A night painting's last steps: the daylit grade, the fire spill, the water's moon and the moon rim. */
/**
 * G8L-69: a veil the night leaves near its day value (the monument's red cloth at 11, the brightest cloth on the map by
 * night): by key, the red cloth above `below` of the image's height (fading out over `fade`, so the banners and the
 * plinth by the braziers keep their fire), its value x `value` and `mix` of the way to that value in the moon's tilt.
 */
export const VEIL_NIGHT = {
  keys: ["monument/monument_chantier"],
  below: 0.6,
  fade: 0.08,
  value: 0.6,
  mix: 0.45,
  tilt: [0.8, 0.92, 1.25],
} as const;

function veilNight(d: Uint8Array, w: number): void {
  const V = VEIL_NIGHT;
  const h = d.length / 4 / w;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const [r, g, b] = [d[i] ?? 0, d[i + 1] ?? 0, d[i + 2] ?? 0];
    const red = Math.max(0, Math.min(1, (r - Math.max(g, b)) / Math.max(r, 1) / 0.4));
    const y = Math.floor(i / 4 / w) / h;
    const k = red * Math.max(0, Math.min(1, (V.below - y) / V.fade));
    if (k <= 0) continue;
    const l = (0.299 * r + 0.587 * g + 0.114 * b) * V.value;
    [r, g, b].forEach((c, n) => {
      const dim = c * V.value;
      const moon = l * (V.tilt[n] ?? 1);
      d[i + n] = Math.round(c + k * (dim + (moon - dim) * V.mix - c));
    });
  }
}

function dayMute(d: Uint8Array): void {
  const M = DAY_MUTE;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const c = rgbAt(d, i);
    const loud = smooth(0.25, 0.6, saturation(c));
    if (loud <= 0) continue;
    const l = lum(...c);
    const s = 1 - M.desat * loud;
    const v = 1 - M.value * loud;
    for (let k = 0; k < 3; k++)
      d[i + k] = clamp((l + ((c[k] ?? 0) - l) * s) * v * (1 + ((M.tilt[k] ?? 1) - 1) * loud));
  }
}

/** A day painting's last steps: the sun rim, then lot H's mute on its keys. */
function dayFinish(
  im: { w: number; data: Uint8Array },
  key: string,
  m: Measure,
  piece: boolean,
): void {
  sunRim(im.data, im.w, m, piece);
  if ((DAY_MUTE.keys as readonly string[]).includes(key)) dayMute(im.data);
}

function nightLocal(d: Uint8Array, cast: Rgb): void {
  for (let i = 0; i < d.length; i += 4) if (d[i + 3]) nightLocalPixel(d, i, cast);
}

function nightLocalPixel(d: Uint8Array, i: number, cast: Rgb): void {
  const c = rgbAt(d, i);
  const l = lum(...c);
  const mat = 1 - nightLight(c);
  const s = 1 + (NIGHT_LOCAL.sat - 1) * mat;
  // the cast scaled to the pixel's value, as a pull adds it (tonePixel: x min(1, v / 60))
  const k0 = Math.min(1, l / 60);
  for (let k = 0; k < 3; k++) {
    const base = l + (cast[k] ?? 0) * k0;
    d[i + k] = clamp(base + ((c[k] ?? 0) - base) * s);
  }
}

function nightFinish(
  im: { w: number; data: Uint8Array },
  key: string,
  m: Measure,
  piece: boolean,
  waterDay: ReadonlyMap<string, Uint8Array>,
  cast: Rgb,
): void {
  if (DAY_PAINTED.has(key)) nightGrade(im.data);
  if ((VEIL_NIGHT.keys as readonly string[]).includes(key)) veilNight(im.data, im.w);
  if (SPILLS.has(key)) fireSpill(im.data, im.w);
  const day = waterDay.get(key);
  if (day?.length === im.data.length) waterNight(im.data, day);
  if (SIDE_LIT.has(key)) fireSide(im.data, im.w);
  nightLocal(im.data, cast);
  if ((OUTER_NIGHT.ids as readonly string[]).includes(key.split("/")[0] ?? "")) outerNight(im.data);
  moonRim(im.data, im.w, m, piece);
}

/** Re-bakes every lit painting from its source and writes its ledger row (the spread is measured by the G8L-40 track's spread.ts). */
export function bakeOneLight(): void {
  const jobs = litJobs();
  const cache = process.env.ENGINE_CACHE ?? path.join(ROOT, ".cache");
  fs.mkdirSync(cache, { recursive: true });
  const work = fs.mkdtempSync(path.join(cache, "lit-"));
  try {
    // G8L-73: a function of the jobs and their sources' bytes (and the code): kept whole, the family pull reads them all
    const key = bakeKey(
      "lit",
      jobs.map((j) => [j, fileDigest(j.source)]),
    );
    const { files: webps } = cached(key, () => {
      codecInChildren(
        ["decode", work],
        jobs.flatMap((j, i) => [path.join(ROOT, j.source), String(i)]),
        bakeJobs(),
        2,
      );
      const imgs = jobs.map((_, i) => {
        const b = fs.readFileSync(path.join(work, `${i}.rgba`));
        return {
          head: b.subarray(0, 8),
          w: b.readUInt32BE(0),
          data: new Uint8Array(b.subarray(8)),
        };
      });
      const before = imgs.map((im) => measure(im.data, im.w));
      // G8L-63: the day paintings the water's night reads, untoned
      const waterDay = new Map<string, Uint8Array>();
      jobs.forEach((j, i) => {
        if (j.light === "day" && (WATER_NIGHT.ids as readonly string[]).includes(j.id))
          waterDay.set(`${j.id}/${j.visual}`, new Uint8Array(imgs[i]?.data ?? []));
      });
      const counted = (light: Light) =>
        before.filter((_, i) => jobs[i]?.light === light && !jobs[i]?.piece);
      const families = { day: familyOf(counted("day")), night: familyOf(counted("night")) };
      const groups = new Map<string, Measure>();
      for (const g of new Set(jobs.map((j) => j.group)))
        groups.set(g, pooled(before.filter((_, i) => jobs[i]?.group === g)));
      jobs.forEach((job, i) => {
        const im = imgs[i];
        const m = before[i];
        if (!im || !m) throw new Error(`lit: ${job.source} not decoded`);
        const g = groups.get(job.group) ?? m;
        if (firePainted(job)) {
          fireAmber(im.data);
          moonRim(im.data, im.w, m, false);
          return;
        }
        oneLight(
          im.data,
          im.w,
          job.piece ? { ...m, lum: g.lum, cast: g.cast } : m,
          families[job.light],
          job.light,
          !job.piece,
        );
        if (job.light === "night")
          nightFinish(im, `${job.id}/${job.visual}`, m, job.piece, waterDay, families.night.cast);
        else dayFinish(im, `${job.id}/${job.visual}`, m, job.piece);
      });
      // G8L-63: the rampart by day is scenery (DAY_LOOK.scenery), receded toward its stretch's mean so no seam shows
      const sceneryMean = new Map<string, number>();
      for (const g of new Set(
        jobs.filter((j) => j.piece && j.light === "day").map((j) => j.group),
      )) {
        const ims = imgs.filter((_, i) => jobs[i]?.group === g);
        sceneryMean.set(
          g,
          ims.reduce((a, im) => a + opaqueMean(im.data), 0) / Math.max(1, ims.length),
        );
      }
      const files = jobs.map((job, i) => {
        const im = imgs[i];
        if (!im) throw new Error(`lit: ${job.source} not decoded`);
        const mean = sceneryMean.get(job.group);
        if (mean !== undefined) recede(im.data, undefined, mean);
        if (job.piece) wallFoot(im.data, im.w, job.light);
        const file = path.join(work, `${i}.rgba`);
        fs.writeFileSync(file, Buffer.concat([im.head, Buffer.from(im.data)]));
        return file;
      });
      codecInChildren(["webp-lossy", "90", work], files);
      return {
        meta: null,
        files: jobs.map((_, i) => fs.readFileSync(path.join(work, `${i}.webp`))),
      };
    });
    // no orphan: the folder holds what this run produced
    fs.rmSync(path.join(ROOT, LIT_DIR), { recursive: true, force: true });
    const ledgerPath = path.join(ROOT, "scripts/provenance.json");
    const ledger = JSON.parse(fs.readFileSync(ledgerPath, "utf8")) as Record<string, unknown>;
    for (const k of Object.keys(ledger)) if (k.startsWith(`${LIT_DIR}/`)) delete ledger[k];
    jobs.forEach((j, i) => {
      fs.mkdirSync(path.dirname(path.join(ROOT, j.out)), { recursive: true });
      fs.writeFileSync(path.join(ROOT, j.out), webps[i] as Buffer);
      ledger[j.out] = {
        provider: "engine",
        model: "trophy-light",
        derived_from: [j.source],
        how: firePainted(j) ? HOW_FIRE : HOW,
      };
    });
    fs.writeFileSync(
      ledgerPath,
      provenanceText(
        Object.fromEntries(Object.entries(ledger).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))),
      ),
    );
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

/**
 * G8L-69: a rampart piece's foot: in each column, the lowest `band` of the image's height above its lowest opaque px
 * darkened to `mul` at the bottom (a smoothstep up), so the wall stands on the ground (the judges: "no foot"); by day
 * the piece also takes DAY_LOOK.scenery.wall of its value, under the decor's scenery grade (a rampart as light as the
 * buildings pulled the eye), and by night WALL_NIGHT.
 */
export const WALL_FOOT = { band: 0.09, mul: 0.5 } as const;
/** Round 7: by night a rampart piece takes this share of its value: the moonlit stone came out pale lilac, lighter than
 * the lit houses behind it, and pulled the eye off the fires. */
export const WALL_NIGHT = 0.7;

/** Column `x`'s lowest opaque row, -1 when it has none. */
function footRow(d: Uint8Array, w: number, h: number, x: number): number {
  let y = h - 1;
  while (y >= 0 && (d[(y * w + x) * 4 + 3] ?? 0) < 100) y--;
  return y;
}

function wallFoot(d: Uint8Array, w: number, light: Light): void {
  const h = d.length / 4 / w;
  const band = Math.max(1, Math.round(WALL_FOOT.band * h));
  const v = light === "day" ? DAY_LOOK.scenery.wall : WALL_NIGHT;
  for (let x = 0; x < w; x++) {
    const foot = footRow(d, w, h, x);
    for (let y = 0; y < h; y++) {
      const i = (y * w + x) * 4;
      if (!d[i + 3]) continue;
      const u = foot < 0 ? 1 : Math.max(0, Math.min(1, (foot - y) / band));
      const m = v * (WALL_FOOT.mul + (1 - WALL_FOOT.mul) * u * u * (3 - 2 * u));
      for (let c = 0; c < 3; c++) d[i + c] = Math.round((d[i + c] ?? 0) * m);
    }
  }
}

/** The baked copy of a rampart piece's painting, or the painting when there is none (generate.ts readSquareArt). */
export function litPiece(key: string): string {
  const m = /^assets\/images\/village\/iso\/rempart\/([^/]+?)(\.nuit)?\.webp$/.exec(key);
  const lit = m && `${LIT_DIR}/rampart/${m[1]}${m[2] ?? ".jour"}.webp`;
  return lit && fs.existsSync(path.join(ROOT, lit)) ? lit : key;
}

/** A building's images with each lit visual pointing at its baked copy (generate.ts readBuildings). */
export function litImages<T extends { key: string }>(
  id: string,
  images: Record<string, Partial<Record<Light, T>>>,
): Record<string, Partial<Record<Light, T>>> {
  return Object.fromEntries(
    Object.entries(images).map(([visual, im]) => [
      visual,
      Object.fromEntries(
        Object.entries(im).map(([light, img]) => {
          const key = `${LIT_DIR}/${id}/${visual}.${light === "day" ? "jour" : "nuit"}.webp`;
          return [light, img && fs.existsSync(path.join(ROOT, key)) ? { ...img, key } : img];
        }),
      ),
    ]),
  );
}
