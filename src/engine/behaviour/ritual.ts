// The change ritual (G8L-24): the one moment of the village where too much is allowed (WOW-CHECKLIST rule 8).
// One clock in ms drives every pose; the app reads it on the UI thread, the film tool in Node. Nothing slides: art
// fades, swells or is uncovered in place (rule 5); only the camera moves.
// A rank: the camera eases to the old building and holds it clean (the "before"); a timber frame rises from the
// ground and its canvas drops over it; dust beats at its foot; the dust swells to cover it all, the new body is
// swapped unseen, the dust falls and uncovers it sharp in a warm light, a glint passes once over it, its caption,
// then the camera eases back.
// A level: the camera goes to each new piece in turn (minor ones grouped, at most three beats), each landing under its
// own dust, then to the main new thing for the longest beat and the warm burst, then out to the whole village and a
// held second of the new village.
import type { Camera } from "../core/camera";
import { CELL_DP, type Point, project } from "../core/projection";
import type { DiscLook } from "../effects/motion";
import { resolveEffects } from "../effects/resolve";
import { drawnDef } from "../scene/buildings";
import type { Content, Entity } from "../scene/types";

/** `rank`: a building's whole ritual. `piece`: a minor piece of a level. `main`: a level's main new thing. */
export type RitualKind = "rank" | "piece" | "main";

/** A rank's beats, ms from its start. */
export const RANK = {
  glide: 900,
  /** The old building held clean until here. */
  before: 1500,
  polesUp: 2000,
  canvasIn: 1850,
  canvasDown: 2300,
  build: 2350,
  /** The new body is drawn here, under the dust, fully opaque over the whole site. */
  reveal: 3450,
  /** The dust has dissipated: the new body stands sharp. */
  clear: 4150,
  /** The peak: its windows light one after the other, a glint crosses it, warm light on its yard and neighbours. */
  windows: 3900,
  glint: 4350,
  glintEnd: 4950,
  /** The caption comes (the growth's hold step). */
  hold: 4300,
  /** The light starts to fall; the camera eases back at `back`. */
  fall: 5500,
  back: 6300,
  end: 7100,
} as const;

/** Each kind's own beats (a level's pieces): `reveal` is the piece drawn, under its dust. */
export const RITUAL = {
  rank: { reveal: RANK.reveal, end: RANK.end },
  piece: { reveal: 300, end: 1100 },
  main: { reveal: 900, end: 2700 },
} as const;

/** Build puffs (at the foot, one after another) then the cover puffs (all over the site, opaque at the reveal). */
export const PUFFS = 10;
const BUILD = 3;
const PUFF_LIFE = 1100;
/** The painted dust shapes (dust_<v>_<k>.*.webp): three sheets of three moments each. */
export const DUST_SHAPES = 3;

/** Which painted shape puff `i` draws, and whether it is mirrored: no two neighbours alike. */
export function puffLook(i: number): { v: number; flip: boolean } {
  return { v: (i * 2 + 1) % DUST_SHAPES, flip: i % 2 === 1 };
}

const ramp = (t: number, a: number, b: number): number => {
  "worklet";
  return Math.min(1, Math.max(0, (t - a) / (b - a)));
};
const smooth = (k: number): number => {
  "worklet";
  return k * k * (3 - 2 * k);
};
/** A fixed spread in 0..1 per index, so each cover puff dissipates at its own pace. */
const spread = (i: number): number => {
  "worklet";
  return (((i * 0.618034) % 1) + 1) % 1;
};

/** How much of the bare frame has risen from the ground, 0..1 (a bottom-up uncovering, not a slide). */
export function polesAt(t: number, kind: RitualKind): number {
  "worklet";
  if (kind !== "rank") return 0;
  return smooth(ramp(t, RANK.before, RANK.polesUp)) * (1 - ramp(t, RANK.reveal - 20, RANK.reveal));
}

/** The canvas over the frame, 0..1: it drops in last, and goes with the frame behind the cover. */
export function canvasAt(t: number, kind: RitualKind): number {
  "worklet";
  if (kind !== "rank") return 0;
  return ramp(t, RANK.canvasIn, RANK.canvasDown) * (1 - ramp(t, RANK.reveal - 20, RANK.reveal));
}

/** How many puffs a kind raises: a minor piece only its cover pair. */
export function puffsOf(kind: RitualKind): number {
  "worklet";
  return kind === "piece" ? 2 : PUFFS;
}

/** When puff `i` starts and ends. A minor piece's two puffs are both cover puffs. */
function puffStart(kind: RitualKind, i: number): number {
  "worklet";
  const cover = kind === "piece" || i >= BUILD;
  const r = RITUAL[kind].reveal;
  if (cover) return r - (kind === "piece" ? 260 : 520) - (kind === "piece" ? i : i - BUILD) * 45;
  return kind === "rank" ? RANK.build + i * 260 : i * 220;
}
function puffEnd(kind: RitualKind, i: number): number {
  "worklet";
  const cover = kind === "piece" || i >= BUILD;
  if (!cover) return puffStart(kind, i) + PUFF_LIFE;
  const r = RITUAL[kind].reveal;
  // each cover puff dissipates at its own pace: some curls linger, some go at once
  const clear = kind === "rank" ? RANK.clear - r : kind === "main" ? 800 : 600;
  return r + clear * (0.7 + 0.3 * spread(i));
}

/** A puff at `k` of its life peaking at `peak`: fully opaque there, then it dissipates (thins, opens out). */
function puffLife(
  k: number,
  peak: number,
  cover: boolean,
  what: "alpha" | "scale" | "stage0" | "stage1" | "stage2",
): number {
  "worklet";
  // a cover puff holds opaque a breath after the reveal, then thins out in its own curls
  const fade = cover ? peak + (1 - peak) * 0.18 : peak + 0.05;
  if (what === "alpha") return ramp(k, 0, Math.min(peak, 0.5)) * (1 - smooth(ramp(k, fade, 1)));
  if (what === "scale")
    return cover
      ? 0.6 + 0.5 * smooth(ramp(k, 0, peak * 0.75)) + 0.22 * smooth(ramp(k, peak, 1))
      : 0.55 + 0.4 * smooth(ramp(k, 0, peak)) - 0.08 * ramp(k, peak, 1);
  // the three moments: thrown, billowing (at the peak), thinning
  const s0 = 1 - ramp(k, peak * 0.4, peak * 0.8);
  const s2 = ramp(k, peak + (1 - peak) * 0.1, peak + (1 - peak) * 0.55);
  if (what === "stage0") return s0;
  if (what === "stage2") return s2;
  return Math.max(0, 1 - s0 - s2);
}

/**
 * Dust puff `i`: its alpha, its scale (from its foot), or the weight of one of its three painted moments. A cover
 * puff is fully opaque at the reveal and dissipates afterwards; nothing of the new body shows before.
 */
export function puffAt(
  t: number,
  kind: RitualKind,
  i: number,
  what: "alpha" | "scale" | "stage0" | "stage1" | "stage2",
): number {
  "worklet";
  if (i >= puffsOf(kind)) return what === "scale" ? 1 : 0;
  const a = puffStart(kind, i);
  const b = puffEnd(kind, i);
  const k = (t - a) / (b - a);
  if (k <= 0 || k >= 1) return what === "scale" ? 1 : 0;
  const cover = kind === "piece" || i >= BUILD;
  // a cover puff peaks where the reveal falls in its life
  return puffLife(k, cover ? (RITUAL[kind].reveal - a) / (b - a) : 0.35, cover, what);
}

/** The dust lit warm from inside, 0..1: the new building's light coming through it as the reveal comes. */
export function litAt(t: number, kind: RitualKind, night: boolean): number {
  "worklet";
  if (kind === "piece") return 0;
  const r = RITUAL[kind].reveal;
  // by night the dust stays darker: lit, never a lamp
  return (night ? 0.5 : 1) * smooth(ramp(t, r - 380, r + 60));
}

/**
 * The warm painted light the new building spills on itself, its yard and its neighbours' fronts, 0..1 of its
 * strength (screened, by day as by night). It rises inside the dust before the reveal and lies there through the
 * peak. A minor piece of a level has none.
 */
export function lightAt(t: number, kind: RitualKind, night: boolean): number {
  "worklet";
  if (kind === "piece") return 0;
  const r = RITUAL[kind].reveal;
  const fall = kind === "rank" ? RANK.fall : r + 1100;
  const gone = kind === "rank" ? RANK.back : r + 1750;
  // by night it lies on dark paint, where a screen lifts much more: kept lower so it stays a glow, not a fog
  const top = night ? 0.4 : 0.85;
  return top * smooth(ramp(t, r - 300, r + 250)) * (1 - smooth(ramp(t, fall, gone)));
}

/** The light's scale: it opens out a little as it settles. */
export function lightScaleAt(t: number, kind: RitualKind): number {
  "worklet";
  const r = RITUAL[kind].reveal;
  return 0.9 + 0.15 * smooth(ramp(t, r - 300, r + 900));
}

/** A window lit at the peak: the night window's warm disc, larger and warmer so it reads by day too. */
export const PEAK_WINDOW: DiscLook = { size: 3, blur: 8, spread: 2, token: "isoLueur" };

/** Window `j` of `n` lighting up at the peak, 0..1, one after the other from the bottom; out again with the light. */
export function windowAt(t: number, kind: RitualKind, j: number, n: number): number {
  "worklet";
  if (kind === "piece" || n <= 0) return 0;
  const r = RITUAL[kind].reveal;
  const from = kind === "rank" ? RANK.windows : r + 250;
  const step = Math.min(170, 750 / n);
  const fall = kind === "rank" ? RANK.fall : r + 1100;
  const gone = kind === "rank" ? RANK.back : r + 1750;
  const on = from + j * step;
  return 0.85 * smooth(ramp(t, on, on + 160)) * (1 - smooth(ramp(t, fall + j * 40, gone)));
}

/** The glint crossing the new painting once, left to right: -1 when none, else 0..1 across. */
export function glintAt(t: number, kind: RitualKind): number {
  "worklet";
  if (kind === "piece") return -1;
  const a = kind === "rank" ? RANK.glint : RITUAL.main.reveal + 500;
  const b = kind === "rank" ? RANK.glintEnd : a + 600;
  return t <= a || t >= b ? -1 : smooth((t - a) / (b - a));
}

/** The glint's strength: on a night painting a full sheen reads as a pale cut-out, so it is held lower. */
export const glintPeak = (night: boolean): number => (night ? 0.4 : 1);

/** The caption's top in the map box, dp: above the building the camera centres, so it never hides it. */
export const CAPTION_TOP = 64;

/** The caption's opacity on a rank: in with the hold, out before the camera goes back. */
export function captionAt(t: number): number {
  "worklet";
  return (
    smooth(ramp(t, RANK.hold, RANK.hold + 300)) * (1 - smooth(ramp(t, RANK.back - 300, RANK.back)))
  );
}

/** 0 the old body (or no piece), 1 the new: a cut for a rank (under full cover), a short fade for a level's piece. */
export function revealAt(t: number, kind: RitualKind): number {
  "worklet";
  const r = RITUAL[kind].reveal;
  return kind === "rank" ? (t >= r ? 1 : 0) : ramp(t, r - 60, r + 80);
}

/** The cross-fade reduced motion plays instead of a ritual, ms. */
export const FADE_MS = 600;

/** Reduced motion: 0 the old, 1 the new, over FADE_MS. */
export function fadeAt(t: number): number {
  "worklet";
  return smooth(ramp(t, 0, FADE_MS));
}

type Box = { x: number; y: number; w: number; h: number };

/** The three painted scaffold classes and the footprints each covers: tall for one cell, wide for three. */
export type ScaffoldClass = "s" | "m" | "l";
export const scaffoldClass = ([w, d]: readonly [number, number]): ScaffoldClass =>
  w * d <= 1 ? "s" : w >= 3 && d >= 3 ? "l" : "m";

/** Each class's painting (assets/images/village/iso/rituel/scaffold_<c>.*.json): size and feet, px. */
export const SCAFFOLD_ART: Record<
  ScaffoldClass,
  { size: readonly [number, number]; feet: readonly [number, number] }
> = {
  s: { size: [295, 512], feet: [151, 511] },
  m: { size: [395, 512], feet: [196, 511] },
  l: { size: [455, 512], feet: [229, 511] },
};

/**
 * Where a building's ritual is drawn, in map dp. `top`: the highest painted row of the taller of its old and new
 * bodies; the scaffold stands on the footprint's front corner and reaches a little above it. The build puffs stand
 * along the front edges, the cover puffs over the whole body (they overlap, so it is fully hidden at the reveal); the
 * light on the body, its yard and the fronts around it; `focus` is the painted body, what the camera frames.
 * `grow` scales the puffs (a level's beats grow toward its main piece).
 */
export function ritualBoxes(
  { footprint, pose }: Pick<Entity, "footprint" | "pose">,
  top: number = pose.y + pose.h * 0.2,
  grow = 1,
): {
  scaffold: Box;
  scaffoldClass: ScaffoldClass;
  puffs: readonly Box[];
  light: Box;
  focus: Box;
  body: Box;
} {
  const [c0, c1] = footprint.corner;
  const [w, d] = footprint.size;
  const left = project([c0, c1 + d]);
  const front = project([c0 + w, c1 + d]);
  const right = project([c0 + w, c1]);
  const span = Math.max(CELL_DP, right[0] - left[0]);
  const cls = scaffoldClass([w, d]);
  const art = SCAFFOLD_ART[cls];
  const sw = (span * 1.2 * art.size[0]) / (art.size[0] * 0.92);
  const feetY = front[1] + 4;
  // as tall as the taller body plus a little, never squatter than the painting's own shape by more than a third
  const sh = Math.max((sw * art.size[1]) / art.size[0] / 1.33, (feetY - top) * 1.08);
  const scaffold = {
    x: front[0] - (art.feet[0] / art.size[0]) * sw,
    y: feetY - (art.feet[1] / art.size[1]) * sh,
    w: sw,
    h: sh,
  };
  const small = Math.max(CELL_DP * 1.1, span * 0.6) * grow;
  const bodyH = Math.max(feetY - top, span * 0.5);
  // the dust paintings are 192 x 174: a puff keeps that shape
  const big = Math.max(span * 1.15, bodyH * 0.85) * grow;
  const foot = [
    left,
    [(left[0] + front[0]) / 2, (left[1] + front[1]) / 2],
    [(front[0] + right[0]) / 2, (front[1] + right[1]) / 2],
  ] as const;
  const build = foot.map(([x, y]) => ({
    x: x - small / 2,
    y: y - small * 0.8,
    w: small,
    h: small * 0.8,
  }));
  // seven overlapping shapes of varied size: two at the foot's sides, one at the front, two at mid height, two on top
  const cover = (
    [
      [-0.4, 0, 0.95],
      [0.42, -0.04 * span, 0.9],
      [0, 0.1 * span, 1.15],
      [-0.2, -bodyH * 0.36, 1.0],
      [0.22, -bodyH * 0.44, 0.9],
      [0.02, -bodyH * 0.68, 0.85],
      [-0.08, -bodyH * 0.95, 0.7],
    ] as const
  ).map(([dx, dy, k]) => ({
    // spread across the wider of the footprint and the body's height: a tall narrow body gets a cloud, not a column
    x: front[0] + dx * Math.max(span, bodyH * 0.8) - (big * k) / 2,
    y: feetY + 6 + dy - big * k * 0.9,
    w: big * k,
    h: big * k * 0.9,
  }));
  // the light: wider than the body, down over its yard, reaching the fronts on either side
  const lw = Math.max(span * 3.2, bodyH * 2.2);
  const lh = (feetY - top) * 1.1 + span * 0.9;
  return {
    scaffold,
    scaffoldClass: cls,
    puffs: [...build, ...cover],
    light: { x: front[0] - lw / 2, y: top - bodyH * 0.05, w: lw, h: lh },
    focus: { x: front[0] - span * 0.55, y: top, w: span * 1.1, h: feetY - top },
    body: pose,
  };
}

/** A minor piece's two cover puffs, small, at either side of its base. */
export function piecePuffs(e: Pick<Entity, "footprint" | "pose">, grow = 1): readonly Box[] {
  const { puffs } = ritualBoxes(e, e.pose.y + e.pose.h * 0.5, grow);
  return [puffs[BUILD], puffs[BUILD + 2]].flatMap((b) =>
    b ? [{ x: b.x + b.w * 0.15, y: b.y + b.h * 0.4, w: b.w * 0.7, h: b.h * 0.6 }] : [],
  );
}

/**
 * The windows and fires of a building at `rank`, in map dp, bottom first then left to right: the points its night
 * lights stand on (resolveEffects by night), which the peak lights one after the other by day as by night.
 */
export function windowsOf(
  entity: Entity,
  content: Pick<Content, "buildingOf" | "effectsConfig">,
  rank: number,
): Point[] {
  if (entity.kind !== "building" || !entity.configId) return [];
  const def = drawnDef(content.buildingOf(entity.configId), entity);
  // shortcut: base 0, so a light gated on a claimed base is left out; upgrade when a based building's peak looks dark.
  return resolveEffects(entity, def, { rank, base: 0 }, content.effectsConfig(), "night")
    .filter((c) => c.use === "light.window" || c.use === "light.fire")
    .flatMap((c) => c.points ?? [c.at])
    .sort((p, q) => q[1] - p[1] || p[0] - q[0]);
}

/** The top of a stage mask's painted rows, in map dp, for the entity's pose. */
export function maskTop(
  pose: Entity["pose"],
  m: { pas: number; w: number; h: number; bits: ArrayLike<number> } | undefined,
): number | undefined {
  if (!m) return undefined;
  for (let r = 0; r < m.h; r++)
    for (let c = 0; c < m.w; c++) if (m.bits[r * m.w + c] === 1) return pose.y + (r / m.h) * pose.h;
  return undefined;
}

/** A camera move: from `at`, over `ms`, to `to`. */
export type Shot = { at: number; ms: number; to: Camera };

/** Where the camera is at t, starting from `from` and taking each shot in turn, eased in and out. */
export function cameraAt(t: number, from: Camera, shots: readonly Shot[]): Camera {
  let c = from;
  for (const s of shots) {
    if (t <= s.at) break;
    const k = smooth(ramp(t, s.at, s.at + s.ms));
    if (k >= 1) {
      c = s.to;
      continue;
    }
    c = {
      zoom: c.zoom + (s.to.zoom - c.zoom) * k,
      x: c.x + (s.to.x - c.x) * k,
      y: c.y + (s.to.y - c.y) * k,
    };
  }
  return c;
}

/** The zoom that makes `box` fill `fill` of the area (its tighter side), between the opening zoom and `most` times it. */
export function shotZoom(
  box: Box,
  area: { w: number; h: number },
  fill: number,
  opening: number,
  most = 2.6,
): number {
  const z = Math.min((area.w * fill) / Math.max(1, box.w), (area.h * fill) / Math.max(1, box.h));
  return Math.min(opening * most, Math.max(opening, z));
}

/** A rank's camera: in to the building's painted body (`ritualBoxes().focus`), centred on it, back to where it was. */
export function rankShots(focus: Box, area: { w: number; h: number }, opening: Camera): Shot[] {
  const to = {
    zoom: shotZoom(focus, area, 0.62, opening.zoom, 3.4),
    x: focus.x + focus.w / 2,
    y: focus.y + focus.h / 2,
  };
  return [
    { at: 0, ms: RANK.glide, to },
    { at: RANK.back, ms: RANK.end - RANK.back, to: opening },
  ];
}

/** One piece of a level's change: the entities the new level adds that are one thing (a wall's segments). */
export type LevelPiece = {
  key: string;
  ids: readonly string[];
  area: number;
  centre: readonly [number, number];
};

/** The minor beats, quicker and quicker toward the main piece; their puffs grow. */
const BEATS = [900, 750, 600] as const;
const BEAT_GROW = [0.85, 1.05, 1.25] as const;
const MOVE = 450;
const LAND = 300;
const MAIN_MOVE = 550;
const MAIN_LAND = 300;
const MAIN_GROW = 1.15;
/** After the main reveal: its peak, then out. */
const MAIN_PEAK = 1450;
const OUT_MS = 800;
const STILL = 1000;
/** A beat's camera comes at least this much closer than the opening: never a wide shot in the middle. */
const BEAT_ZOOM = 1.5;
/** Within a piece (a wall's segments), nearest the centre first. */
const SEGMENT_STEP = 45;

const boxOf = (es: readonly Pick<Entity, "pose">[]): Box => {
  const x0 = Math.min(...es.map((e) => e.pose.x));
  const y0 = Math.min(...es.map((e) => e.pose.y));
  const x1 = Math.max(...es.map((e) => e.pose.x + e.pose.w));
  const y1 = Math.max(...es.map((e) => e.pose.y + e.pose.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
};

/** An entity as a level sees it: a building's new crown (G8L-35, the campfire's monument stages) is a new thing. */
const seenAs = (e: Entity) => (e.traits.crown ? `${e.id}#${e.traits.crown}` : e.id);

/** The pieces a level adds: the entities of `after` not in `before` that the player sees as things, by config. */
export function levelPieces(
  before: { layers: { objects: readonly Entity[] } },
  after: { layers: { objects: readonly Entity[] } },
): LevelPiece[] {
  const had = new Set(before.layers.objects.map(seenAs));
  const groups = new Map<string, Entity[]>();
  for (const e of after.layers.objects) {
    if (had.has(seenAs(e)) || !PIECE_KINDS.has(e.kind)) continue;
    const key = e.configId || e.id;
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  return [...groups].map(([key, es]) => ({
    key,
    ids: es.map((e) => e.id),
    area: es.reduce((s, e) => s + Math.max(1, e.footprint.size[0] * e.footprint.size[1]) + 0.5, 0),
    centre: [
      es.reduce((s, e) => s + e.pose.x + e.pose.w / 2, 0) / es.length,
      es.reduce((s, e) => s + e.pose.y + e.pose.h, 0) / es.length,
    ],
  }));
}

const PIECE_KINDS = new Set<string>(["building", "wall", "decor", "statue", "monument", "trophy"]);

/** One entity's part in a level: its delay on the ritual's clock, its kind, and its puffs' size. */
type LevelStart = { delay: number; kind: RitualKind; grow: number };

export type LevelPlan = {
  starts: Map<string, LevelStart>;
  shots: Shot[];
  end: number;
  /** The main piece's head (the entity its peak plays on) and when its caption shows, ms. */
  main: { id: string; at: number; ms: number } | null;
};

/**
 * A view centred on (x, y) at `zoom` kept over the village (`town`, its buildings' box): a shot never frames mostly
 * grass, fields or the map's edge. Where the town is narrower than the view, the view is centred on it.
 */
function keepOnTown(c: Camera, town: Box, area: { w: number; h: number }): Camera {
  const [hw, hh] = [area.w / (2 * c.zoom), area.h / (2 * c.zoom)];
  const within = (v: number, lo: number, hi: number) =>
    lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v));
  // at most a fifth of the view past the town's edge
  return {
    zoom: c.zoom,
    x: within(c.x, town.x + hw * 0.6, town.x + town.w - hw * 0.6),
    y: within(c.y, town.y + hh * 0.6, town.y + town.h - hh * 0.6),
  };
}

/**
 * A level ritual's plan from the two levels' scenes: the minor pieces large enough to be seen in at most three
 * beats, nearest the opening frame's centre first, each beat quicker than the last and its dust larger; then the
 * main thing (the largest piece) with the rank's peak (lit dust, light, windows, glint, caption); the small pieces
 * land with it. Every shot stays over the town and closer than the opening. Then out to the whole new village, held
 * a second. Under 7 s.
 */
export function levelPlan(
  before: { layers: { objects: readonly Entity[] } },
  after: { layers: { objects: readonly Entity[] } },
  opening: Camera,
  area: { w: number; h: number },
): LevelPlan {
  const pieces = levelPieces(before, after);
  const starts = new Map<string, LevelStart>();
  if (pieces.length === 0) return { starts, shots: [], end: 0, main: null };
  const byId = new Map(after.layers.objects.map((e) => [e.id, e]));
  const of = (ids: readonly string[]) => ids.flatMap((id) => byId.get(id) ?? []);
  // the town: its buildings' painted bodies (a pose's top third is mostly air above the roofs)
  const town = boxOf(
    after.layers.objects
      .filter((e) => e.kind === "building")
      .map((e) => ({ pose: { ...e.pose, y: e.pose.y + e.pose.h * 0.3, h: e.pose.h * 0.7 } })),
  );
  const dist = ([x, y]: readonly [number, number]) =>
    Math.abs(x - opening.x) + 2 * Math.abs(y - opening.y);
  const size = (id: string) => {
    const e = byId.get(id);
    return e ? e.footprint.size[0] * e.footprint.size[1] : 0;
  };
  const lead = (ids: readonly string[]) => ids.reduce((a, b) => (size(b) > size(a) ? b : a));
  // a building wins over decor whatever their sizes (G8L-35: the heart's monument stage over a district's hamlet)
  const rankOf = (p: LevelPiece) =>
    (p.ids.some((id) => byId.get(id)?.kind === "building") ? 1e6 : 0) + p.area;
  const main = pieces.reduce((a, b) => (rankOf(b) > rankOf(a) ? b : a));
  const others = pieces.filter((p) => p !== main).sort((a, b) => dist(a.centre) - dist(b.centre));
  // a shot is earned by a building or a wall's run; a district's house, a lantern or a stall is too small to read in
  // a shot of its own (it framed grass), so it lands with the main piece
  const seen = others.filter(
    (p) => p.ids.some((id) => byId.get(id)?.kind === "building") || p.ids.length >= 3,
  );
  const small = others.filter((p) => !seen.includes(p));
  const per = Math.ceil(seen.length / BEATS.length);
  const beats = Array.from({ length: Math.ceil(seen.length / Math.max(1, per)) }, (_, i) =>
    seen.slice(i * per, (i + 1) * per).flatMap((p) => p.ids),
  );
  const shots: Shot[] = [];
  // the camera frames a beat's first (nearest) thing over the town, so it fills its share of the frame
  const shotOn = (ids: readonly string[], at: number, ms: number, fill: number, close: number) => {
    const box = boxOf(of([ids[0] ?? lead(ids)]));
    const zoom = Math.max(opening.zoom * close, shotZoom(box, area, fill, opening.zoom));
    const to = keepOnTown({ zoom, x: box.x + box.w / 2, y: box.y + box.h / 2 }, town, area);
    shots.push({ at, ms, to });
  };
  let at = 0;
  beats.forEach((ids, b) => {
    const ms = BEATS[b] ?? 600;
    shotOn(ids, at, MOVE, 0.45, BEAT_ZOOM + 0.2 * b);
    ids.forEach((id, i) => {
      starts.set(id, { delay: at + LAND + i * 50, kind: "piece", grow: BEAT_GROW[b] ?? 1 });
    });
    at += ms;
  });
  shotOn([lead(main.ids)], at, MAIN_MOVE, 0.5, BEAT_ZOOM + 0.2 * BEATS.length);
  const ids = [...main.ids].sort((a, b) => {
    const [ea, eb] = [byId.get(a), byId.get(b)];
    return dist(ea ? [ea.pose.x, ea.pose.y] : [0, 0]) - dist(eb ? [eb.pose.x, eb.pose.y] : [0, 0]);
  });
  const head = lead(ids);
  const mainAt = at + MAIN_LAND;
  starts.set(head, { delay: mainAt, kind: "main", grow: MAIN_GROW });
  const reveal = mainAt + RITUAL.main.reveal;
  // its other parts (a wall's segments) rise around that reveal, and the small pieces land with it
  const rest = [...ids.filter((id) => id !== head), ...small.flatMap((p) => p.ids)];
  const from = reveal - RITUAL.piece.reveal - (rest.length * SEGMENT_STEP) / 2;
  rest.forEach((id, i) => {
    starts.set(id, {
      delay: Math.max(mainAt - 200, from + i * SEGMENT_STEP),
      kind: "piece",
      grow: 1,
    });
  });
  const out = reveal + MAIN_PEAK;
  // the last image: the whole new village, its buildings filling the frame
  const whole = {
    zoom: Math.max(opening.zoom, shotZoom(town, area, 1, opening.zoom)),
    x: town.x + town.w / 2,
    y: town.y + town.h / 2,
  };
  shots.push({ at: out, ms: OUT_MS, to: whole });
  return {
    starts,
    shots,
    end: out + OUT_MS + STILL,
    main: { id: head, at: reveal + 400, ms: MAIN_PEAK - 400 + OUT_MS / 2 },
  };
}
