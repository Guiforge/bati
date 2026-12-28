// The claim overlay (a marker per ready building, a glow on the first few) and the building site.
import type { MasksOf } from "../behaviour/placements";
import { OPENING_FLOOR } from "../core/camera";
import { type Point, project } from "../core/projection";
import { entityId } from "./ids";
import { KINDS, SLOT_PARTS } from "./kinds";
import { diamondPose } from "./poses";
import { round3 } from "./round";
import type { BuildingId, Content, Entity, Rect, SceneInput } from "./types";

const fmt = (n: number) => String(Math.round(n * 1000) / 1000);

const GLOWS_MAX = 4;
/** How far a glow breathes past its box (Overlay.tsx), and its body's opacity by light; png draws it at mid breath. G8L-57: by day 0.62 hid it on the olive land. */
export const GLOW_BREATH = 0.06;
export const GLOW_ALPHA = { day: 0.88, night: 0.62 } as const;
/** The glow's radial profile, [offset, share of GLOW_ALPHA]: a held core, then a soft tail (no disc edge reads). */
export const GLOW_STOPS = [
  [0, 1],
  [0.35, 1],
  [0.7, 0.28],
  [1, 0],
] as const;
/** [offset, value] stops read linearly at d, as an SVG gradient reads them; 0 past the last. */
export function stopsAt(stops: readonly (readonly [number, number])[], d: number): number {
  for (let i = 1; i < stops.length; i++) {
    const [o0, a0] = stops[i - 1] ?? [0, 0];
    const [o1, a1] = stops[i] ?? [1, 0];
    if (d <= o1) return a0 + ((a1 - a0) * (Math.max(d, o0) - o0)) / (o1 - o0 || 1);
  }
  return 0;
}
/** The glow's alpha at d, its distance from the centre over the radius (0..1): GLOW_STOPS, linear between stops as an SVG gradient is. */
export function glowAlpha(d: number, light: "day" | "night" = "night"): number {
  return GLOW_ALPHA[light] * stopsAt(GLOW_STOPS, d);
}
/**
 * G8L-53: the glow is a warm light that hugs the building, drawn under every object (in the ambiance layer), so only
 * its rim round the silhouette and its pool on the ground show: an ellipse on the painted box, its centre this low
 * in the box, its radii these shares of the box.
 */
const HALO = { cy: 0.72, rx: 0.75, ry: 0.52 } as const;

/**
 * G8L-53: the ready marker, a pin badge of MARKER_DP screen dp whatever the zoom: its pose is that size in map dp,
 * bottom centre on the painted roof's top centre, and the app and png scale it by 1 / zoom about that point, then
 * lift it MARKER_GAP_DP screen dp (plus a MARKER_BOB_DP bob in the app). G8L-61: 32 -> 36, the player found the pins
 * small by day at level 12 on a phone.
 */
export const MARKER_DP = 36;
export const MARKER_GAP_DP = 2;
export const MARKER_BOB_DP = 2;
/** G8L-57: the pin swells this share on the breath (app only, about its tip; png draws it at rest). */
export const MARKER_PULSE = 0.08;

/**
 * G8L-74: the ready pin is a braise teardrop with two rising chevrons ("go, it can rank up now"), drawn MARKER_DP tall,
 * its tip on the pose's bottom centre, pointing into its building. G8L-70's dark shield carried the muscle's glyph the
 * medal carries too, and a player read the two as one mark: the medal is a round metal disc that says which muscle and
 * how far, the pin a hot pointed drop that says go. Its width over its height.
 */
export const MARKER_ASPECT = 100 / 130;
/** The pin's colours: its ink rim, its braise body, its pale chevrons. */
export const PIN_INK = { rim: "isoInk", body: "primary", mark: "onPrimary" } as const;

/** A teardrop in a 100 x 130 box: a circle of radius `r` about (50, 47), its tip at (50, `tip`), as points. */
function drop(r: number, tip: number): [number, number][] {
  const [cx, cy] = [50, 47];
  // the tangents from the tip touch the circle at +-a from straight down
  const a = Math.acos(r / (tip - cy));
  const steps = 28;
  const arc = Array.from({ length: steps + 1 }, (_, i): [number, number] => {
    const t = a + ((2 * Math.PI - 2 * a) * i) / steps;
    return [cx + r * Math.sin(t), cy + r * Math.cos(t)];
  });
  return [[50, tip], ...arc];
}

/** The pin's paths in a w x h box (M and L only, for png's flatten): its rim, its body, its two chevrons. */
export function pinShape(w: number, h: number) {
  const path = (pts: readonly (readonly [number, number])[]) =>
    `M${pts.map(([x, y]) => `${fmt((x * w) / 100)} ${fmt((y * h) / 130)}`).join(" L")} Z`;
  const chevron = (y: number) =>
    path([
      [27, y + 20],
      [50, y],
      [73, y + 20],
      [73, y + 32],
      [50, y + 12],
      [27, y + 32],
    ]);
  return {
    rim: path(drop(44, 128)),
    body: path(drop(37, 117)),
    marks: [chevron(16), chevron(42)],
  };
}

/**
 * A building's painted box: its entry's opaque box of the stage mask the pick reads; the pose without one. G8L-52:
 * widened to its turning parts' boxes (a windmill's sails reach past the body), so the opening never puts them
 * under the top scrim. G8L-53: the ready marker and the glow sit on it too.
 */
export function paintedBox(e: Entity, content: Content): Rect {
  const p = e.pose;
  const key = e.traits.tap ?? e.slot.find((s) => s.part === "body")?.visual;
  const o = key === undefined ? undefined : content.buildingOf(e.configId).opaque?.[key];
  const u = o ? p.w / o[4] : 0;
  const body = o
    ? { x: p.x + o[0] * u, y: p.y + o[1] * u, w: (o[2] - o[0]) * u, h: (o[3] - o[1]) * u }
    : p;
  const turns = e.slot.flatMap((s) => (s.pivot && s.box ? [s.box] : []));
  if (turns.length === 0) return body;
  const boxes = [body, ...turns];
  const [x0, y0] = [Math.min(...boxes.map((b) => b.x)), Math.min(...boxes.map((b) => b.y))];
  return {
    x: x0,
    y: y0,
    w: Math.max(...boxes.map((b) => b.x + b.w)) - x0,
    h: Math.max(...boxes.map((b) => b.y + b.h)) - y0,
  };
}

/** The glow's ellipse box on a painted box (HALO). */
export function haloPose(b: Rect): Rect {
  const [rx, ry] = [b.w * HALO.rx, b.h * HALO.ry];
  const [cx, cy] = [b.x + b.w / 2, b.y + b.h * HALO.cy];
  return { x: round3(cx - rx), y: round3(cy - ry), w: round3(2 * rx), h: round3(2 * ry) };
}

/** The marker's pose at zoom 1: MARKER_DP square, bottom centre on the painted box's middle at `top` (G8L-64: its top, the building's highest painted point, never its roof). */
export function markerPose(b: Rect, top = b.y): Rect {
  return {
    x: round3(b.x + b.w / 2 - MARKER_DP / 2),
    y: round3(top - MARKER_DP),
    w: MARKER_DP,
    h: MARKER_DP,
  };
}

/** The pin's drawn box in map dp at the farthest opening zoom (OPENING_FLOOR), where it is largest on the map. */
export function drawnPin(pose: Rect): Rect {
  const k = MARKER_DP / OPENING_FLOOR;
  const foot = pose.y + pose.h - MARKER_GAP_DP / OPENING_FLOOR;
  return { x: pose.x + pose.w / 2 - k / 2, y: foot - k, w: k, h: k };
}

/** Whether map point (x, y) is opaque in building `b`'s stage mask (pick.ts opaqueAt's sum). */
function opaque(b: Entity, masks: MasksOf | undefined, x: number, y: number): boolean {
  const key = b.traits.tap ?? b.slot.find((s) => s.part === "body")?.visual;
  const m = key === undefined ? undefined : masks?.(b.configId)[key];
  if (!m) return false;
  const cell = b.pose.w / m.w;
  const [c, r] = [Math.floor((x - b.pose.x) / cell), Math.floor((y - b.pose.y) / cell)];
  return c >= 0 && r >= 0 && c < m.w && r < m.h && m.bits[r * m.w + c] === 1;
}

/**
 * G8L-93: whether map point (x, y) is on wall piece `w`'s painting. Wall stretches ship no stage mask: a stretch is
 * read as its cell's diamond swept up to its art's top (a vertical prism), close enough for its crenels and turrets.
 */
function onWall(w: Entity, x: number, y: number): boolean {
  const d = diamondPose(w.footprint);
  const u = 1 - Math.abs(x - (d.x + d.w / 2)) / (d.w / 2);
  if (!(u >= 0)) return false;
  const mid = d.y + d.h / 2;
  return y <= mid + (u * d.h) / 2 && y >= mid - (u * d.h) / 2 - (d.y - w.pose.y);
}

/** G8L-93: whether map point (x, y) is on the painting of one of `others` (buildings by their stage masks, wall stretches by onWall). */
export function paintedAt(
  others: readonly Entity[],
  masks: MasksOf | undefined,
  x: number,
  y: number,
): boolean {
  return others.some((o) => (o.kind === "wall" ? onWall(o, x, y) : opaque(o, masks, x, y)));
}

/**
 * Owner, 2026-11-28: a ready pin keeps this many screen dp (at the farthest opening, as PIN_CROWD) of every other
 * pin and medal, not only off their boxes: at 12 with three ready the archery range's pin hung 13 map dp over the
 * well's medal and read as the well being ready. clearMark slides the pin along its ridge, footPin refuses a spot
 * that close, and a medal still that close steps aside until the claim (overlayEntities' `kept`).
 */
export const PIN_APART = 14 / OPENING_FLOOR;

/** Whether `a` comes within `m` of `b` (m = 0: they overlap). */
const within = (a: Rect, b: Rect, m: number) =>
  a.x < b.x + b.w + m && a.x + a.w + m > b.x && a.y < b.y + b.h + m && a.y + a.h + m > b.y;
const PIN_TRIES = { shift: [0, -0.15, 0.15, -0.3, 0.3] } as const;

/**
 * G8L-53: a pin (G8L-81: or a medal, with its own pose and drawn box) that would cover another building's painting or another pin moves to the nearest clear spot over its own
 * building: G8L-64, shifted along its top only (never lowered onto its roof; raised, it read as the pin of the building
 * behind at level 12); the spot covering least, then the nearest, wins. Sampled on a 5 x 5 grid of the pin's drawn box.
 */
function clearMark(
  e: Entity,
  box: Rect,
  buildings: readonly Entity[],
  placed: readonly Rect[],
  masks: MasksOf | undefined,
  poseAt: (b: Rect) => Rect = markerPose,
  drawn: (p: Rect) => Rect = drawnPin,
  apart = 0,
): Rect {
  const others = buildings.filter((b) => b.kind === "building" && b.id !== e.id);
  const cost = (p: Rect) => {
    const d = drawn(p);
    let hits = placed.some((q) => within(d, q, apart)) ? 25 : 0;
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 5; j++) {
        const [x, y] = [d.x + ((i + 0.5) * d.w) / 5, d.y + ((j + 0.5) * d.h) / 5];
        if (others.some((b) => opaque(b, masks, x, y))) hits++;
      }
    return hits;
  };
  let best = { pose: poseAt(box), score: Number.POSITIVE_INFINITY };
  for (const sx of PIN_TRIES.shift) {
    const p = poseAt({ ...box, x: box.x + sx * box.w });
    const score = cost(p) * 1000 + Math.abs(sx * box.w);
    if (score < best.score) best = { pose: p, score };
    if (score === 0) return p;
  }
  return best.pose;
}

/**
 * G8L-93: a ready pin whose tip stands within `dp` screen dp, at the farthest opening (OPENING_FLOOR), of another
 * building's painting in front of its building or beside it (not wholly behind) reads as that building's: at 12 two
 * judges could not tell the armory's from the archery range's or the hall's. Such a pin points at its own footprint's
 * middle (footPin) and its ring keeps to its footprint (ringPose `own`). Moving every pin to its roof ridge was tried in
 * G8L-90 and moved fifteen. Sampled every `step` map dp.
 */
export const PIN_CROWD = { dp: 24, step: 3 } as const;

/** The tip of a pin at `pose`, drawn at OPENING_FLOOR (drawnPin's foot). */
const tipOf = (pose: Rect): Point => [
  pose.x + pose.w / 2,
  pose.y + pose.h - MARKER_GAP_DP / OPENING_FLOOR,
];

/** The map dp from (x, y) to the nearest painting of `others`, up to `r` (Infinity past it). */
export function nearestPainting(
  others: readonly Entity[],
  masks: MasksOf | undefined,
  [x, y]: Point,
  r: number,
): number {
  const near = others.filter(
    (o) =>
      o.pose.x < x + r &&
      o.pose.x + o.pose.w > x - r &&
      o.pose.y < y + r &&
      o.pose.y + o.pose.h > y - r,
  );
  let best = Number.POSITIVE_INFINITY;
  const n = Math.ceil(r / PIN_CROWD.step);
  for (let i = -n; i <= n; i++)
    for (let j = -n; j <= n; j++) {
      const d = Math.hypot(i, j) * PIN_CROWD.step;
      if (
        d <= r &&
        d < best &&
        paintedAt(near, masks, x + i * PIN_CROWD.step, y + j * PIN_CROWD.step)
      )
        best = d;
    }
  return best;
}

/** Whether `b` stands wholly behind `e` (its footprint's front row before `e`'s back row, in depth gx + gy). */
const behind = (b: Entity, e: Entity) =>
  b.footprint.corner[0] + b.footprint.size[0] + b.footprint.corner[1] + b.footprint.size[1] <=
  e.footprint.corner[0] + e.footprint.corner[1];

function crowded(e: Entity, pose: Rect, buildings: readonly Entity[], masks: MasksOf | undefined) {
  const others = buildings.filter(
    (b) => b.kind === "building" && b.configId !== e.configId && !behind(b, e),
  );
  const r = PIN_CROWD.dp / OPENING_FLOOR;
  return nearestPainting(others, masks, tipOf(pose), r) <= r;
}

/** A pin whose tip stands on its building's footprint's middle. */
function footPin(e: Entity): Rect {
  const [x0, y0] = e.footprint.corner;
  const [sx, sy] = e.footprint.size;
  const [cx, cy] = project([x0 + sx / 2, y0 + sy / 2]);
  return markerPose({ x: cx, y: cy, w: 0, h: 0 }, cy + MARKER_GAP_DP / OPENING_FLOOR);
}

/**
 * G8L-53: the selected building's painting is brightened this much (a brightness filter). G8L-61: it is drawn a second
 * time over the focus (Overlay.tsx Lifted, png's lift), brightened and ringed by SELECTED_RIM.
 */
export const SELECTED_BRIGHTNESS = 1.1;
/**
 * G8L-70: by night the lifted copy is the building's day painting at this brightness (lamplight on its own colours):
 * its night painting is blue-violet, and the selected forge read violet in the dimmed map.
 */
export const SELECTED_NIGHT_BRIGHTNESS = 0.82;
/** The light the lifted copy's painting is drawn in, and its brightness (Overlay.tsx Lifted, png's lift). */
export const liftLook = (light: "day" | "night") =>
  light === "night"
    ? ({ art: "day", brightness: SELECTED_NIGHT_BRIGHTNESS } as const)
    : ({ art: "day", brightness: SELECTED_BRIGHTNESS } as const);
/**
 * G8L-61: the selected building's warm rim, drop shadows chained in this order on its lifted copy (each also shadows
 * the ones before it): [blur radius in map dp, colour token]. A drop shadow's blur is two standard deviations.
 */
// G8L-70: wider and brighter (1.6 / 3 / 7 -> 2 / 4.5 / 11), the rim of light the judges asked for instead of the ellipse
export const SELECTED_RIM = [
  [2, "gold100"],
  [4.5, "resourceGold"],
  [11, "isoLueur"],
] as const;
/** The rim as the app's filter: brightness, then the drop shadows, on the lifted copy's host. */
export function liftFilter(
  colourOf: (token: (typeof SELECTED_RIM)[number][1]) => string,
  light: "day" | "night" = "day",
): string {
  return [
    `brightness(${liftLook(light).brightness})`,
    ...SELECTED_RIM.map(([blur, c]) => `drop-shadow(0 0 ${blur}px ${colourOf(c)})`),
  ].join(" ");
}
/** G8L-57: a ready building that carries a light column is brightened this much. */
export const READY_BRIGHTNESS = 1.06;

/**
 * G8L-57: the light column over a ready building, a painted shaft of warm light rising from its yard past its roof.
 * `w`: its width, a share of the painted box; `rise`: how far above its pin's foot it reaches, in pin heights (G8L-61,
 * was 1.05 painted box heights over the roof: two columns in a line read as one shaft with two pins);
 * `foot`: where it starts, a share down the painted box; `alpha` by light. Seven layers (outer to core), each a
 * little narrower with its own wobble, fade it softly to the sides; a few motes float in it. Only the first `max` ready
 * buildings carry one. G8L-61: it starts at the building's foot on the ground (`foot` 0.97), on a pool of light
 * (`base`: radii as shares of the column's width, its centre `base.ry` above the bottom; `share` of `alpha`), and holds
 * its strength down to it, so a pin over another roof is tied to its own building by the light under it.
 */
export const COLUMN = {
  max: 3,
  w: 0.46,
  rise: 1.3,
  foot: 0.97,
  // G8L-70: 1 / 0.66 -> 1.6 / 1.2 (a layer's opacity, alpha x share x stop, stays under 1): by day the shaft was
  // almost invisible on the olive land, by night too thin to tie a pin to its roof
  alpha: { day: 1.6, night: 1.2 },
  base: { rx: 0.5, ry: 0.19, share: 0.6 },
  // G8L-64: the shaft a third as wide as its box (the box keeps its width for the pool), drawn under every object
  // (Overlay.tsx Glows): only the pool round the yard and the shaft above the roofline show, the trophy is not washed out
  layers: [
    { half: 0.17, share: 0.2, colour: "isoLueur" },
    { half: 0.145, share: 0.2, colour: "isoLueur" },
    { half: 0.12, share: 0.2, colour: "isoLueur" },
    { half: 0.095, share: 0.2, colour: "isoLueur" },
    { half: 0.07, share: 0.22, colour: "gold100" },
    { half: 0.045, share: 0.24, colour: "gold100" },
    { half: 0.022, share: 0.26, colour: "gold100" },
  ],
} as const;
/** The column's vertical profile, [offset from its top, share of its alpha]: nothing at the top, full from the roof down to the foot. */
export const COLUMN_STOPS = [
  [0, 0],
  [0.25, 0.3],
  [0.5, 0.9],
  [0.85, 1],
  [1, 0.75],
] as const;
/** The base pool's radial profile, [offset, share]. */
export const COLUMN_BASE_STOPS = [
  [0, 1],
  [0.45, 0.75],
  [1, 0],
] as const;
/** The column's motes, [x share, y share, radius map dp, alpha]. */
const COLUMN_MOTES = [
  [0.42, 0.12, 1.3, 0.7],
  [0.6, 0.24, 1, 0.6],
  [0.36, 0.38, 1.5, 0.75],
  [0.56, 0.47, 1.1, 0.65],
  [0.47, 0.06, 0.9, 0.5],
  [0.64, 0.6, 1.3, 0.6],
] as const;

/**
 * The column's box: COLUMN.w of the painted box wide, centred on its pin, from COLUMN.rise pin heights (drawn at
 * OPENING_FLOOR, where it is largest on the map) over the pin's foot down to COLUMN.foot of the painted box.
 */
export function columnPose(b: Rect, pin: Rect): Rect {
  const w = b.w * COLUMN.w;
  const top = pin.y + pin.h - (COLUMN.rise * MARKER_DP) / OPENING_FLOOR;
  return {
    x: round3(pin.x + pin.w / 2 - w / 2),
    y: round3(top),
    w: round3(w),
    h: round3(b.y + b.h * COLUMN.foot - top),
  };
}

/** The column's layers (paths in its box's own coordinates, M and L only for png's flatten) and its motes, drawn in a w x h box. */
export function columnShape(w: number, h: number) {
  const rows = 12;
  const layers = COLUMN.layers.map((l, i) => {
    const side = (sign: -1 | 1) =>
      Array.from({ length: rows + 1 }, (_, j) => {
        const v = j / rows;
        const taper = 0.72 + 0.28 * v;
        const wob =
          0.06 * Math.sin(v * 7.3 + i * 1.9 + sign) + 0.035 * Math.sin(v * 17 + i * 0.7 - sign);
        return [w / 2 + sign * w * (l.half * taper + l.half * wob), v * h] as const;
      });
    const pts = [...side(-1), ...side(1).reverse()];
    return {
      d: `M${pts.map(([x, y]) => `${fmt(x)} ${fmt(y)}`).join(" L")} Z`,
      share: l.share,
      colour: l.colour,
    };
  });
  const motes = COLUMN_MOTES.map(([x, y, r, a]) => ({ x: x * w, y: y * h, r, a }));
  const base = {
    cx: w / 2,
    cy: h - COLUMN.base.ry * w,
    rx: COLUMN.base.rx * w,
    ry: COLUMN.base.ry * w,
  };
  return { layers, motes, base };
}

/**
 * G8L-57: the selected building's halo on the ground round its footprint: three soft elliptical bands (offset and scaled
 * a little, so its edge is uneven). G8L-61: drawn whole over the focus, then the lifted building over it. G8L-64: a
 * soft warm glow with no ring and no dust (the art director read the dotted gold disc as a sticker): `grow`, the base
 * ellipse over the footprint diamond's; `stops`, a band's radial profile, falling off from the middle to nothing;
 * `alpha`, isoLueur's opacity by light.
 */
// G8L-70: the two judges still read G8L-64's glow (grow 2.1, held to 0.55) as a flat yellow ellipse, a sticker: now a
// smaller warm light under the building's foot that falls off from its centre (no held plateau, so no edge to trace)
export const SELECT = {
  grow: 1.55,
  alpha: { day: 0.7, night: 0.6 },
  stops: [
    [0, 1],
    [0.3, 0.62],
    [0.6, 0.22],
    [1, 0],
  ],
  bands: [
    [0, 0, 1, 1],
    [0.03, -0.025, 0.86, 0.5],
    [-0.035, 0.03, 1.08, 0.4],
  ],
} as const;
/**
 * G8L-61: while a panel is open the rest of the map is put in shade, whatever its light: desaturated by `desat`
 * (luminosity kept, the app's saturation blend at that opacity), then under isoInk at `dim` by light. One layer over the
 * whole scene, under the halo and the lifted building.
 */
export const FOCUS = {
  desat: 0.6,
  dim: { day: 0.5, night: 0.36 },
} as const;

/** The selected building's halo (its base ellipse, its bands), map dp. */
export type Selection = {
  id: string;
  halo: { cx: number; cy: number; rx: number; ry: number };
  bands: { cx: number; cy: number; rx: number; ry: number; share: number }[];
};

/** The tapped building's halo (while its panel is open); null when it does not stand. */
export function selectionOf(objects: readonly Entity[], id: BuildingId | null): Selection | null {
  const e = id === null ? undefined : objects.find((o) => o.id === entityId("building", id));
  if (!e) return null;
  const f = diamondPose(e.footprint);
  const [cx, cy, rx, ry] = [
    f.x + f.w / 2,
    f.y + f.h / 2,
    (f.w / 2) * SELECT.grow,
    (f.h / 2) * SELECT.grow,
  ];
  const bands = SELECT.bands.map(([dx, dy, s, share]) => ({
    cx: cx + dx * rx,
    cy: cy + dy * ry,
    rx: rx * s,
    ry: ry * s,
    share,
  }));
  return { id: e.id, halo: { cx, cy, rx, ry }, bands };
}

/**
 * G8L-74: a ranked building's rank on the map, a small coin standing at its foot, so the walking view (one pinch) says
 * whose and how far. A thing of the world: `d` map dp wide, it scales with the map, and its foot's centre sits on the
 * front corner of its footprint, raised `sink` of `d` into its own yard (or on the painting's foot when that is
 * lower), on a contact shadow (`shadow`: radii and opacity, shares of `d`). Drawn over the buildings with the medals
 * (Overlay.tsx), so its own yard never hides it; it leaves while a panel is open. `numeral`: the number's em, a share
 * of `d`, for one digit and two, in Noto Sans Bold (lining figures; Alegreya's are old-style).
 * G8L-81: one rule the player reads at a glance (coinLook): every coin is the same painted iron disc with a light
 * engraved numeral, and only a building showing its top painting (mythic: ranks 9 and 10 of ten) wears a gold piece with
 * a dark one. The five painted materials read as grey and gold with no logic. A building whose ladder is shorter than
 * ten (an upgrade's 3, a deed's 5) shows no number, where a bare "3" read as a low rank next to a 9: only a star at
 * its own last rank (coinFace). Always opaque: a coin that shows is whole, by day and by night.
 * G8L-87: one family, the coin with its rank. A short ladder's star read as "best" (a fountain at 3 of 3 beside
 * buildings at 9): an upgrade or a deed carries nothing on the map at any rank, its painting is its reward and its
 * sheet says "Rang 3 sur 3". Iron for ranks 1 to 8, gold for 9 and 10 (coinLook), the laurel round every rank 10 coin.
 * G8L-90: every tappable building wears one again, its rank on its own ladder (markOf): half the town wore nothing and
 * the finest building read as decor. Colour by the ladder's last painting, not by the figure (markOf).
 */
export const PLAQUE = {
  d: 18,
  sink: 0.2,
  /** G8L-81 pass 2: a soft drop shadow, an ellipse falling off from its middle, `dy` of `d` under the disc's foot. */
  shadow: { rx: 0.5, ry: 0.17, alpha: 0.55, dy: 0.02 },
  numeral: { one: 0.6, two: 0.5 },
  /**
   * Owner, 2026-11-28 (G8L-93 revised): a short ladder's length as ticks on an arc under the coin, `r` the tick's
   * radius, `at` its distance from the middle, `step` the angle between two (degrees), `outline` the dark halo's
   * width, all of the disc's width; `min`: the coin's screen dp under which it drops them.
   */
  ticks: { r: 0.1, at: 0.82, step: 22, outline: 0.04, min: 16 },
  /** The stages a rank earns. */
  stages: ["rough", "solid", "grand", "legendary", "mythic"],
  /**
   * G8L-81: the coins' opacity ramps in with the camera zoom, from `from` to `full` times the level's own opening zoom:
   * none at the opening of every level (the three medals and the ready pins speak there), whole a pinch closer. An
   * absolute ramp (0.85 to 1.05) fell in the middle of the opening of level 3 (0.965), where the coins read as ghosts,
   * and past it at levels 1 and 2 (1.36, 1.75). `walking` names the same threshold for the title (VillageScene).
   * G8L-90: 1.1 to 1.3 caught one pinch half way, two half-faded coins a building; the hand-over ends by 1.12 now.
   */
  zoom: { from: 1.04, full: 1.12 },
  /** G8L-90: under the folded title's scrim a coin fades out, gone when its foot is this share of the scrim deep. */
  under: 0.5,
} as const;
/** The font the rank's number is drawn in: Overlay.tsx's fontFamily, png's file (index.ts). */
export const NUMERAL_FONT = "NotoSans_700Bold";

/**
 * The coins' opacity at camera zoom `z`, for a level that opens at `opening`: 0 below PLAQUE.zoom.from of it, 1 from
 * `full`; reduced motion: on or off at the middle.
 */
export function plaqueFade(z: number, opening: number, reduced = false): number {
  "worklet";
  const from = PLAQUE.zoom.from * opening;
  const full = PLAQUE.zoom.full * opening;
  if (reduced) return z >= (from + full) / 2 ? 1 : 0;
  return Math.min(1, Math.max(0, (z - from) / (full - from)));
}
/** G8L-81: whether the player has pinched in from the opening (the coins start there): the title folds to one line. */
export function walking(z: number, opening: number): boolean {
  "worklet";
  return z >= PLAQUE.zoom.from * opening;
}
export type PlaqueStage = (typeof PLAQUE.stages)[number];

/** The number's em on a coin `d` wide: smaller for two digits. */
export const numeralSize = (rank: number, d: number) =>
  d * (rank >= 10 ? PLAQUE.numeral.two : PLAQUE.numeral.one);

/**
 * G8L-90: a coin on any ladder (10 ranks, a deed's 5, an upgrade's 3). Owner, 2026-11-28: the laurel only at 10 of 10
 * (G8L-93 put it on every completed ladder, and at 12 six short ones were the loudest marks); a completed short ladder
 * (3 of 3, 5 of 5) and a ten-rank ladder's last painting short of its top (9 of 10, `goldFrom`) are plain gold; iron
 * everywhere else. A gold "3" beside an iron "8" said neither top nor high. A short
 * ladder carries its length (`of`), so its coin wears one tick per rank (coinTicks).
 */
export function markOf(rank: number, goldFrom: number, ceiling: number) {
  const done = rank >= ceiling;
  const top = done && ceiling >= MEDAL.top;
  return {
    rank,
    gold: done || (ceiling >= MEDAL.top && rank >= goldFrom),
    top,
    ...(ceiling < MEDAL.top && { of: ceiling }),
  };
}

/**
 * Owner, 2026-11-28: what a coin `d` wide says: the bare rank at numeralSize, short ladder or not (two judges could not
 * read "2/3" in smaller figures at one pinch; the ladder's length is coinTicks').
 */
export function coinFigure(mark: { rank: number; of?: number }, d: number) {
  return { text: String(mark.rank), size: numeralSize(mark.rank, d) };
}

/**
 * The ladder's length on a short ladder's coin (owner, 2026-11-28: inside the coin, judges read "4" + dots as "4°°"
 * and black dots on gold as a paw print): one tick per rank on a small arc under the coin, clear of its rim and its
 * shadow, centred under the numeral, filled up to the current rank, left to right. Centres in the coin's own box
 * (0..d, the arc reaching below d); none on a ten-rank ladder.
 */
export function coinTicks(mark: { rank: number; of?: number }, d: number) {
  const n = mark.of ?? 0;
  const { r, at, step } = PLAQUE.ticks;
  return Array.from({ length: n }, (_, i) => {
    const a = ((90 - (i - (n - 1) / 2) * step) * Math.PI) / 180;
    return {
      x: round3(d / 2 + at * d * Math.cos(a)),
      y: round3(d / 2 + at * d * Math.sin(a)),
      r: round3(r * d),
      filled: i < mark.rank,
    };
  });
}

/**
 * The camera's zoom as a coin or a medal reads it: before the map's first layout the camera is still the raw frame, whose
 * zoom is 0 (useCamera), and a medal's 1 / zoom and the fades would reach the native side as Infinity and NaN. Absent, 0
 * or not a number, zoom 1.
 */
export function liveZoom(zoom: number | undefined): number {
  "worklet";
  return zoom !== undefined && zoom > 0 ? zoom : 1;
}

/** Whether a coin drawn `screen` dp wide carries its ticks: below PLAQUE.ticks.min they are mush (the pinch's coin keeps them). */
export function ticksShown(screen: number): boolean {
  "worklet";
  return screen >= PLAQUE.ticks.min;
}

/** The lowest edge of the ticks under a coin `d` wide, from the coin's top: what a renderer's box must reach. */
export const ticksReach = (d: number) =>
  d * (0.5 + PLAQUE.ticks.at + PLAQUE.ticks.r + PLAQUE.ticks.outline);

/** How far the ticks and their halo pass the coin's sides: a renderer that clips to its box widens it by this on both. */
export const ticksSide = (mark: { rank: number; of?: number }, d: number) =>
  Math.max(0, ...coinTicks(mark, d).map((t) => t.r + PLAQUE.ticks.outline * d - t.x));

/** The box a plaque's coin covers as Overlay.tsx Coin draws it: the laurel round a top coin, the ticks under a short ladder's. */
export function coinDrawn({ pose: { x, y, w }, traits: { mark } }: Entity): Rect {
  const l = mark?.top ? w * MEDAL.laurel : w;
  const top = y + (w - l) / 2;
  const bottom = Math.max(top + l, mark?.of ? y + ticksReach(w) : y + w);
  return { x: x + (w - l) / 2, y: top, w: l, h: bottom - top };
}

/**
 * coinTicks as three paths (M and L only, for png's flatten, nonzero): `halo`, every tick grown by PLAQUE.ticks.outline
 * (dark, so the light ticks read on bright ground), the `filled` ticks' discs and the `hollow` ones' rings (outer
 * circle, inner reversed). The renderers fill halo with isoInk, the others with gold100.
 */
export function coinTickPaths(mark: { rank: number; of?: number }, d: number) {
  const circle = (c: { x: number; y: number }, r: number, dir: 1 | -1) =>
    `M${Array.from({ length: 12 }, (_, i) => {
      const a = (dir * 2 * Math.PI * i) / 12;
      return `${fmt(c.x + r * Math.cos(a))} ${fmt(c.y + r * Math.sin(a))}`;
    }).join(" L")} Z`;
  const ticks = coinTicks(mark, d);
  return {
    halo: ticks.map((t) => circle(t, t.r + PLAQUE.ticks.outline * d, 1)).join(" "),
    filled: ticks
      .filter((t) => t.filled)
      .map((t) => circle(t, t.r, 1))
      .join(" "),
    hollow: ticks
      .filter((t) => !t.filled)
      .map((t) => `${circle(t, t.r, 1)} ${circle(t, t.r * 0.5, -1)}`)
      .join(" "),
  };
}

/** G8L-90: under the folded title, a coin whose foot is `foot` screen dp from the map's top, on a map `h` tall whose last `scrim` dp the title's scrim covers: 1 above the scrim, 0 from PLAQUE.under of it deep. */
export function underTitle(foot: number, h: number, scrim: number): number {
  "worklet";
  if (!(scrim > 0)) return 1;
  return Math.min(1, Math.max(0, 1 - (foot - (h - scrim)) / (scrim * PLAQUE.under)));
}

/**
 * G8L-81: a coin's look. Two materials and no third: dark iron (G8L-70's painted `medal-solid`, a dark field in a thin
 * lighter rim) with a light number, and a gold piece (`coin-gold`, re-toned from `medal-mythic`, tracks/g8l-81/coin.py)
 * with a dark one (G8L-90: `gold`, markOf). The number is engraved: drawn once in `edge`, `dy` of the disc lower or
 * higher (a shade above a light mark, a highlight under a dark one), then in `ink`.
 */
export function coinLook(gold: boolean | undefined) {
  return gold
    ? ({ art: "coin-gold", ink: "isoInk", edge: "gold100", dy: 0.04 } as const)
    : ({ art: "medal-solid", ink: "text", edge: "isoInk", dy: -0.04 } as const);
}
/** The painted discs coinLook names. */
export const COIN_ARTS = ["medal-solid", "coin-gold"] as const;

/**
 * G8L-87: by night the iron coins sank into the blue: every coin wears a thin light rim, a ring from `inner` to `outer`
 * of the disc's width from its middle (over the painted rim's edge), in `colour` at `alpha`. A rim, not a glow: twenty
 * coins at one pinch stay marks, not lamps. Nothing by day.
 */
export const COIN_RIM = { inner: 0.46, outer: 0.53, colour: "gold100", alpha: 0.8 } as const;

/** The night rim's ring on a disc `d` wide, as one path (M and L only, for png's flatten): the outer circle, then the inner one reversed, so nonzero winding leaves the disc open. */
export function coinRim(d: number): string {
  const steps = 40;
  const circle = (r: number, dir: 1 | -1) =>
    `M${Array.from({ length: steps }, (_, i) => {
      const a = (dir * 2 * Math.PI * i) / steps;
      return `${fmt(d / 2 + r * d * Math.cos(a))} ${fmt(d / 2 + r * d * Math.sin(a))}`;
    }).join(" L")} Z`;
  return `${circle(COIN_RIM.outer, 1)} ${circle(COIN_RIM.inner, -1)}`;
}

/** The stage a building's rank earned, from its own ladder over its base: the material of its plaque and medal. */
function stageOf(content: Content, id: BuildingId, rank: number, base: number): PlaqueStage | null {
  const stage = content
    .buildingOf(id)
    .ladder.findLast((r) => rank >= r.from.rank && base >= (r.from.base ?? 0))?.stage;
  return (PLAQUE.stages as readonly string[]).includes(stage ?? "") ? (stage as PlaqueStage) : null;
}

/** The heart (the building on the fire place, as compose's opening reads it) carries no mark. */
function heartOf(input: SceneInput, content: Content): (id: string) => boolean {
  const places = content.mapAt(input.village.villageLevel).places.cells as Readonly<
    Record<string, { cells: readonly (readonly number[])[] } | undefined>
  >;
  const [fx0, fy0] = places.fire?.cells[0] ?? [];
  return (id) => places[id]?.cells.some(([x, y]) => x === fx0 && y === fy0) ?? false;
}

/**
 * G8L-74: how many of a coin's 4 x 4 samples, taken over its box grown COIN_REACH of its width each way, a neighbour's
 * painting or another coin covers: a coin beside the keep's roof, on no painted pixel of it, still read as the keep's.
 */
function coinHits(
  p: Rect,
  others: readonly Entity[],
  placed: readonly Rect[],
  masks: MasksOf | undefined,
): number {
  const m = p.w * COIN_REACH;
  const g = { x: p.x - m, y: p.y - m, w: p.w + 2 * m, h: p.h + 2 * m };
  let hits = 0;
  for (let i = 0; i < 16; i++) {
    const [x, y] = [g.x + (((i % 4) + 0.5) * g.w) / 4, g.y + ((Math.floor(i / 4) + 0.5) * g.h) / 4];
    const inCoin = placed.some((q) => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h);
    if (inCoin || paintedAt(others, masks, x, y)) hits++;
  }
  return hits;
}

/** G8L-74: where a coin may stand, shares along its footprint's two front edges from the front corner (0 first). */
const COIN_TRIES = [0, 0.25, 0.5, 0.75] as const;
/** The most of a coin's 16 samples a neighbour may cover before the building shows no coin: a coin over a neighbour's roof read as its. */
const COIN_COVER_MAX = 2;
/** How far round a coin a neighbour's painting still counts against it, a share of its width. */
const COIN_REACH = 0.35;

/**
 * G8L-74: a building's coin box: its foot on the footprint's front corner (raised PLAQUE.sink into its own yard, on the
 * painting's foot when that is lower), else slid up a front edge, the first spot no other building's painting and no
 * other coin covers (sampled 4 x 4), else the one covered least. Drawn over the buildings, a coin on a neighbour in
 * front read as that neighbour's: when the best spot is still covered past COIN_COVER_MAX, the building shows none.
 */
function clearCoin(
  e: Entity,
  content: Content,
  buildings: readonly Entity[],
  placed: readonly Rect[],
  masks: MasksOf | undefined,
): Rect | null {
  const d = PLAQUE.d;
  const [cx, cy] = e.footprint.corner;
  const [ox, oy] = content.buildingOf(e.configId as BuildingId).coin ?? [0, 0];
  const [x0, y0] = [cx + ox, cy + oy];
  const [sx, sy] = e.footprint.size;
  const b = paintedBox(e, content);
  // G8L-93: the wall's stretches too (the fountain's coin stood on the rampart's turret at 12)
  const others = buildings.filter(
    (o) => (o.kind === "building" || o.kind === "wall") && o.configId !== e.configId,
  );
  const cost = (p: Rect) => coinHits(p, others, placed, masks);
  // the front corner, then each try up both front edges
  const spots = COIN_TRIES.flatMap((t) =>
    t === 0
      ? [{ at: [x0 + sx, y0 + sy] as const, corner: true }]
      : [
          { at: [x0 + sx - t * sx, y0 + sy] as const, corner: false },
          { at: [x0 + sx, y0 + sy - t * sy] as const, corner: false },
        ],
  );
  let best: { pose: Rect; hits: number } | null = null;
  for (const { at, corner } of spots) {
    const [fx, fy] = project([at[0], at[1]]);
    const foot = (corner ? Math.max(fy, b.y + b.h) : fy) - d * PLAQUE.sink;
    const pose = { x: round3(fx - d / 2), y: round3(foot - d), w: d, h: d };
    const hits = cost(pose);
    if (hits === 0) return pose;
    if (!best || hits < best.hits) best = { pose, hits };
  }
  return best && best.hits <= COIN_COVER_MAX ? best.pose : null;
}

/** G8L-90: a building's mark (markOf): gold from its own last painting's first rank, the laurel at its ceiling (training's; none given reads as ten). */
function markIn(input: SceneInput, content: Content, id: BuildingId, rank: number) {
  const ceiling = input.training?.ceiling[id] ?? MEDAL.top;
  return markOf(rank, content.buildingOf(id).ladder.at(-1)?.from.rank ?? ceiling, ceiling);
}

/** Every ranked building's rank coin (PLAQUE), on a map (never a single building's still). */
function plaques(
  input: SceneInput,
  content: Content,
  buildings: readonly Entity[],
  bases: Readonly<Partial<Record<BuildingId, number>>>,
  make: (id: BuildingId, part: string, pose: Rect, slot: Entity["slot"]) => Entity,
  masks: MasksOf | undefined,
  walls: readonly Entity[],
): Entity[] {
  if (input.mode !== "map") return [];
  const heart = heartOf(input, content);
  const placed: Rect[] = [];
  // G8L-74: one coin a building: its main entity, else its first piece (a wall's stretches share its configId)
  const seen = new Set<string>();
  const main = buildings.filter(
    (e) => e.kind === "building" && e.id === entityId("building", e.configId),
  );
  const ones = [...main, ...buildings].filter((e) => {
    if (e.kind !== "building" || seen.has(e.configId)) return false;
    seen.add(e.configId);
    return true;
  });
  return ones.flatMap((e) => {
    const id = e.configId as BuildingId;
    const rank = input.drawn[id] ?? 0;
    // a crown is the village's level, not a rank
    if (rank < 1 || e.traits.crown || heart(id)) return [];
    const stage = stageOf(content, id, rank, bases[id] ?? 0);
    // G8L-90: every ladder carries a coin again (the short ones' painting alone read as decor)
    if (!stage) return [];
    const pose = clearCoin(e, content, [...buildings, ...walls], placed, masks);
    if (!pose) return [];
    placed.push(pose);
    // not a "ui" part: a tap on it is the building's, not a marker's
    const plaque = make(id, "plaque", pose, [{ part: "effects", visual: "plaque" }]);
    return [{ ...plaque, traits: { mark: { ...markIn(input, content, id, rank), stage } } }];
  });
}

/**
 * G8L-70: the hero's best trained buildings (SceneInput.training.best, at most three), each wearing a medal at the
 * opening view: a disc with the muscle's glyph on it, `dp` screen dp wide whatever the zoom. A gold laurel (`laurel`,
 * its width over the medal's) rings the medal of a building at its last rank (`top`). Medals give way to the coins
 * close up (opacity 1 - plaqueFade), and leave while a panel is open (the lifted building and its panel speak then); a
 * ready pin keeps off them. Not on every building: twenty plaques at map scale were specks and noise (G8L-64).
 * G8L-81: the coins' look (coinLook: painted iron with a light glyph, the gold piece with a dark one). 34 -> 25 dp,
 * on a short `stem` (screen dp, `stemW` wide, in isoInk) whose foot stands on the top of the building's body (bodyTop:
 * the roof ridge, past sails, flags and smoke), scaled by 1 / zoom about that foot like the ready pin. Centred on the
 * painting at 78 % of its height it hid the windmill; over the painted box's top it floated in the fields above the
 * sails. Slid along the ridge off other buildings' paintings and other medals (clearMark, as a pin).
 * G8L-87: the medal is the same coin as one pinch in (coinLook, its rank's number, the laurel at 10), only larger:
 * 25 -> 27 dp, 1.3 times the plain coin at one pinch (PLAQUE.d at zoom 1.15). The muscle's glyph left the map (the
 * sheet names the muscle). Pinching in cross-fades it into the plain coin at the building's foot (medalFade).
 */
export const MEDAL = {
  dp: 27,
  stem: 4,
  stemW: 1.5,
  /** The laurel's width over the coin's, on a medal and on a plain coin. */
  laurel: 1.42,
  /** The rank that earns the laurel on a ten-rank ladder (a building with no ceiling given). */
  top: 10,
  /** G8L-90: the roof coins the opening shows, and none while fewer buildings can wear one. */
  most: 3,
  fewest: 2,
} as const;
/** The medals' opacity at camera zoom `z`: they leave as the rank coins come. */
export const medalFade = (z: number, opening: number, reduced = false): number => {
  "worklet";
  return 1 - plaqueFade(z, opening, reduced);
};

/** G8L-81: a medal's pose at zoom 1: MEDAL.dp wide, its stem's foot on `b`'s top middle (bodyTop's span). */
export function medalPose(b: Rect): Rect {
  return {
    x: round3(b.x + b.w / 2 - MEDAL.dp / 2),
    y: round3(b.y - MEDAL.dp - MEDAL.stem),
    w: MEDAL.dp,
    h: MEDAL.dp + MEDAL.stem,
  };
}

/** A body row whose longest run is shorter than this share of the body's longest is a thin part (a flag, a pole, smoke, a sail's arm). */
const RIDGE_SHARE = 0.4;

/**
 * G8L-81 pass 2: the top of a building's body, its roof ridge, as a span in map dp (x, w; y the ridge, h 0): the first
 * row of its stage mask, from the top, whose longest run of opaque cells is at least RIDGE_SHARE of the body's longest.
 * Runs, not counts: a windmill's sails are painted into its body, and a row crossing two sail arms counts wide but runs
 * short, so its first such row is the hub on the tower's top. Flags, poles and smoke run short too. Without a mask:
 * the top of the body's opaque box, turning parts left out.
 */
function bodyTop(e: Entity, content: Content, masks: MasksOf | undefined): Rect {
  const key = e.traits.tap ?? e.slot.find((s) => s.part === "body")?.visual;
  const m = key === undefined ? undefined : masks?.(e.configId)[key];
  if (!m) {
    const b = paintedBox({ ...e, slot: e.slot.filter((s) => !s.pivot) }, content);
    return { x: b.x, y: b.y, w: b.w, h: 0 };
  }
  const cell = e.pose.w / m.w;
  // each row's longest run of opaque cells: its start and length
  const runs = Array.from({ length: m.h }, (_, r) => {
    let best = { x0: 0, n: 0 };
    let start = -1;
    for (let c = 0; c <= m.w; c++) {
      const on = c < m.w && m.bits[r * m.w + c] === 1;
      if (on && start < 0) start = c;
      if (!on && start >= 0) {
        if (c - start > best.n) best = { x0: start, n: c - start };
        start = -1;
      }
    }
    return best;
  });
  const longest = Math.max(...runs.map((run) => run.n));
  const r = runs.findIndex((run) => run.n > 0 && run.n >= RIDGE_SHARE * longest);
  const run = runs[r];
  if (!run) return { ...paintedBox(e, content), h: 0 };
  return { x: e.pose.x + run.x0 * cell, y: e.pose.y + r * cell, w: run.n * cell, h: 0 };
}

/** A medal's drawn box in map dp at the farthest opening zoom (OPENING_FLOOR): its pose scaled about the stem's foot. */
export function drawnMedal(p: Rect): Rect {
  const k = 1 / OPENING_FLOOR;
  return { x: p.x + (p.w * (1 - k)) / 2, y: p.y + p.h * (1 - k), w: p.w * k, h: p.h * k };
}

/** The best buildings' medals, on a map. */
function medals(
  input: SceneInput,
  content: Content,
  buildings: readonly Entity[],
  bases: Readonly<Partial<Record<BuildingId, number>>>,
  make: (id: BuildingId, part: string, pose: Rect, slot: Entity["slot"]) => Entity,
  masks: MasksOf | undefined,
): Entity[] {
  const t = input.training;
  if (input.mode !== "map" || !t) return [];
  const heart = heartOf(input, content);
  const placed: Rect[] = [];
  // G8L-90: the first MEDAL.most of training's order that stand and carry a stage, from two such buildings on
  const best = t.best.flatMap((id) => {
    const e = buildings.find((b) => b.id === entityId("building", id));
    const rank = input.drawn[id] ?? 0;
    if (!e || rank < 1 || heart(id)) return [];
    const stage = stageOf(content, id, rank, bases[id] ?? 0);
    return stage ? [{ id, e, rank, stage }] : [];
  });
  if (best.length < MEDAL.fewest) return [];
  return best.slice(0, MEDAL.most).map(({ id, e, rank, stage }) => {
    const pose = clearMark(
      e,
      bodyTop(e, content, masks),
      buildings,
      placed,
      masks,
      medalPose,
      drawnMedal,
    );
    placed.push(drawnMedal(pose));
    const medal = make(id, "medal", pose, [{ part: "effects", visual: "medal" }]);
    return { ...medal, traits: { mark: { ...markIn(input, content, id, rank), stage } } };
  });
}

/**
 * G8L-70: a ring of light on the ground round a ready building's foot, under every object (the building hides its back
 * half, its front arc lies on the yard), breathing with the pin. `grow`: its box over the footprint diamond's; `pulse`:
 * how far it swells. G8L-74: the art director read G8L-70's even gradient ring as a flat yellow blob; it is laid in
 * brush strokes now, each a crescent that swells and tapers along its arc, crossing and parting round the yard:
 * `strokes` of [middle angle (degrees, 0 to the right, 90 to the front), span (degrees), radius and thickness (shares
 * of the box's radii), colour, opacity]. Warm light under the pin's braise, so ring and pin read as one sign.
 * `alpha` scales every stroke by light. Each stroke wavers a little off its ellipse (ringStrokes).
 */
export const RING = {
  grow: 1.35,
  alpha: { day: 0.9, night: 1 },
  pulse: 0.06,
  strokes: [
    [70, 150, 0.86, 0.11, "isoLueur", 0.55],
    [165, 110, 0.91, 0.08, "primaryText", 0.5],
    [-5, 105, 0.9, 0.07, "primaryText", 0.45],
    [105, 80, 0.95, 0.06, "gold100", 0.55],
    [240, 125, 0.87, 0.08, "isoLueur", 0.45],
    [325, 95, 0.83, 0.07, "isoLueur", 0.4],
    [30, 65, 0.79, 0.05, "gold100", 0.4],
    [130, 60, 0.8, 0.05, "primaryText", 0.35],
  ],
} as const;

/** The ring's strokes in a w x h box: each a crescent path (M and L only, for png's flatten), its colour and opacity. */
export function ringStrokes(w: number, h: number) {
  const steps = 16;
  return RING.strokes.map(([mid, span, k, t, colour, alpha], j) => {
    const side = (sign: 1 | -1) =>
      Array.from({ length: steps + 1 }, (_, i) => {
        const u = i / steps;
        const a = ((mid + (u - 0.5) * span) * Math.PI) / 180;
        // a hand's waver along the arc, its own for each stroke
        const r = k + 0.035 * Math.sin(2.3 * a + j * 1.7) + (sign * t * Math.sin(Math.PI * u)) / 2;
        return `${fmt(w / 2 + (w / 2) * r * Math.cos(a))} ${fmt(h / 2 + (h / 2) * r * Math.sin(a))}`;
      });
    const pts = [...side(1), ...side(-1).reverse()];
    return { d: `M${pts.join(" L")} Z`, colour, alpha };
  });
}

/** The ring's box round a footprint: the diamond's box grown RING.grow about its centre (G8L-93: `own`, on the footprint only, a crowded pin's). */
export function ringPose(f: Entity["footprint"], own = false): Rect {
  const d = diamondPose(f);
  const grow = own ? 1 : RING.grow;
  const [w, h] = [d.w * grow, d.h * grow];
  return {
    x: round3(d.x + d.w / 2 - w / 2),
    y: round3(d.y + d.h / 2 - h / 2),
    w: round3(w),
    h: round3(h),
  };
}

const footprintOf = (content: Content, villageLevel: number, id: BuildingId) => {
  const def = content.buildingOf(id);
  const plot = content.mapAt(villageLevel).layout.plots[id];
  return {
    corner: [plot[0], plot[1]],
    size: [def.footprint[0], def.footprint[1]],
  } as const;
};

/** Every ranked building's plaque (G8L-64) and the best ones' medals (G8L-70); the marker of every ready building, the glow of the first four and the light column of the first three (G8L-57), on its painted box (or its footprint box when none is drawn). */
export function overlayEntities(
  input: SceneInput,
  content: Content,
  buildings: readonly Entity[],
  masks?: MasksOf,
  bases: Readonly<Partial<Record<BuildingId, number>>> = {},
  /** G8L-93: the wall's stretches, which a rank coin keeps off. */
  walls: readonly Entity[] = [],
): Entity[] {
  const g = input.growth;
  const kind = KINDS.overlay;
  const make = (id: BuildingId, part: string, pose: Rect, slot: Entity["slot"]): Entity => ({
    id: entityId("overlay", id, undefined, part),
    kind: "overlay",
    layer: kind.layer,
    footprint: footprintOf(content, input.village.villageLevel, id),
    slot,
    rankRule: kind.rankRule,
    blocks: kind.blocks,
    cyclic: true,
    pose,
    configId: id,
    traits: {},
  });
  const best = medals(input, content, buildings, bases, make, masks);
  const marks = [...plaques(input, content, buildings, bases, make, masks, walls), ...best];
  if (!g) return marks;
  const boxOf = (id: BuildingId) => {
    const e = buildings.find((b) => b.id === entityId("building", id));
    return e
      ? paintedBox(e, content)
      : diamondPose(footprintOf(content, input.village.villageLevel, id));
  };
  const glows =
    g.phase === "idle"
      ? g.ready
          .slice(0, GLOWS_MAX)
          .map((id) => make(id, "glow", haloPose(boxOf(id)), [{ part: "effects", visual: "glow" }]))
      : [];
  // G8L-70: a pin keeps off the medals too (each at its largest on the map, OPENING_FLOOR)
  const placed: Rect[] = best.map((m) => drawnMedal(m.pose));
  const pins = g.ready.map((id) => {
    const e = buildings.find((b) => b.id === entityId("building", id));
    const box = boxOf(id);
    const pose = e
      ? clearMark(e, box, buildings, placed, masks, markerPose, drawnPin, PIN_APART)
      : markerPose(box);
    // G8L-93: a pin crowded by a neighbour in front or beside points at its own footprint's middle instead, unless a
    // medal or another pin stands there (a covered medal steps aside, and the roof coins would lose one)
    const foot = e && crowded(e, pose, buildings, masks) ? footPin(e) : null;
    const own = foot && !placed.some((q) => within(drawnPin(foot), q, PIN_APART)) ? foot : null;
    placed.push(drawnPin(own ?? pose));
    return { id, box, pose: own ?? pose, own: own !== null };
  });
  // G8L-61: a column rises from its building's foot through its own pin, wherever clearPin put it; G8L-70: on a ring
  const lit = g.phase === "idle" ? pins.slice(0, COLUMN.max) : [];
  const columns = lit.map(({ id, box, pose }) =>
    make(id, "column", columnPose(box, pose), [{ part: "effects", visual: "column" }]),
  );
  const rings = lit.map(({ id, own }) =>
    make(id, "ring", ringPose(footprintOf(content, input.village.villageLevel, id), own), [
      { part: "effects", visual: "ring" },
    ]),
  );
  // G8L-74: one pin for every ready building, no muscle glyph (that is the medal's)
  const hammers = pins.map(({ id, pose }) =>
    make(id, "hammer", pose, [{ part: "ui", visual: "hammer" }]),
  );
  // shortcut: a medal a pin still covers steps aside until the claim (dropped, not moved); move it if a judge misses it
  const kept = marks.filter(
    (m) =>
      m.slot[0]?.visual !== "medal" ||
      !pins.some(({ pose }) => within(drawnPin(pose), drawnMedal(m.pose), PIN_APART)),
  );
  return [...kept, ...rings, ...glows, ...columns, ...hammers];
}

/** Every building in `growth.sites` carries a site part: a scaffold over a drawn one, a heap entity at rank 0. */
export function withSites(buildings: Entity[], input: SceneInput, content: Content): Entity[] {
  const sites = input.growth?.sites ?? [];
  if (sites.length === 0) return buildings;
  const kind = KINDS.building;
  const has = (e: Entity) => e.slot.some((p) => p.part === "site");
  const at = SLOT_PARTS.indexOf("site");
  // The scaffold goes in SLOT_PARTS order, before the first part drawn above it.
  const scaffolded = (e: Entity): Entity => {
    const k = e.slot.findIndex((p) => SLOT_PARTS.indexOf(p.part) > at);
    const slot = [...e.slot];
    slot.splice(k < 0 ? slot.length : k, 0, { part: "site", visual: "scaffold" });
    return { ...e, slot };
  };
  const drawn = buildings.map((e) =>
    sites.includes(e.configId as BuildingId) && !has(e) ? scaffolded(e) : e,
  );
  const heaps = sites
    .filter((id) => (input.drawn[id] ?? 0) < 1)
    .map((id): Entity => {
      const footprint = footprintOf(content, input.village.villageLevel, id);
      return {
        id: entityId("building", id),
        kind: "building",
        layer: kind.layer,
        footprint,
        slot: [{ part: "site", visual: "heap" }],
        rankRule: kind.rankRule,
        blocks: "none",
        pose: diamondPose(footprint),
        configId: id,
        traits: { a11yDoor: kind.a11yDoor, minHitDp: kind.minHitDp },
      };
    });
  return [...drawn, ...heaps];
}
