// Pure camera maths for the village map. Functions returning an object run on the JS thread
// (layout change, tap, double tap); only the scalar ones are worklets, so a gesture frame allocates nothing.
import type { Opening, Scene } from "../scene/types";
import type { Point, Rect } from "./projection";

/** x, y: the map dp point at the centre of the area. */
export type Camera = { zoom: number; x: number; y: number };
export type Area = { w: number; h: number };
export type ZoomSteps = { readonly steps: readonly number[]; readonly hysteresis: number };
/** frameMargin: the share of the binding axis the opening box fills (layout.json zoom.frameMargin). */
export type FrameZoom = ZoomSteps & { readonly frameMargin: number };
/** G8L-87: the town the walking camera keeps in view (townInto): the built hull, the opening zoom, the title's dp at the foot while walking. */
export type Town = { box: Rect; opening: number; bottom: number };
/** world: the painted rows the whole view stays inside (the outer rows are another hand, owner's phone audit 2026-11-30). */
export type CameraLimits = {
  island: Rect;
  area: Area;
  zmin: number;
  zmax: number;
  town?: Town;
  world?: Rect;
};
/**
 * The dp of the area the app's interface covers: the top scrim and the title block at the foot. The opening frame fits
 * and centres in the rest. G8L-87: `walk`, the foot's dp once the title folds to one line (pinched in).
 */
export type Band = { readonly top: number; readonly bottom: number; readonly walk?: number };
const NO_BAND: Band = { top: 0, bottom: 0 };
/** How far below the band's middle the opening box's middle may sit, as a share of the band. */
export const DROP_MAX = 0.15;
/**
 * G8L-38: the opening never frames further out than this: it is the closest zoom, down to this floor, where no
 * trophy is cut (openingRule). Chosen from the sweep in tracks/g8l-38 (0.7); G8L-52 lowered it to 0.69 so the whole
 * village of levels 7 to 12 still fits with OPENING_INSET at 12 dp (its width needs 0.692).
 */
export const OPENING_FLOOR = 0.69;
/** The dp a whole trophy keeps from the screen's sides and the band's edges at the opening: 6 in G8L-38, 12 since G8L-52 (at 6 the level 12 statue read as touching the screen's edge). */
const OPENING_INSET = 12;
const ZOOM_STEP = 0.005;

// Same level two steps closer than this are one: absorbs float noise on a step boundary.
const STEP_EPS = 1e-6;

const cam = (zoom: number, x: number, y: number): Camera => ({ zoom, x, y });

// The layout schema guarantees at least two steps, so the fallback never runs on valid content.
const lastStep = (steps: readonly number[]): number => steps[steps.length - 1] ?? 0;

// The playable box is the middle half of the island: the rim of the diamond stays out of reach.
export function cameraLimits(
  island: Rect,
  area: Area,
  steps: readonly number[],
  floor: number,
  frameZoom: number,
  town?: Town,
  world?: Rect,
): CameraLimits {
  const box = {
    x: island.x + island.w / 4,
    y: island.y + island.h / 4,
    w: island.w / 2,
    h: island.h / 2,
  };
  return {
    island: box,
    area,
    zmin: Math.min(floor, frameZoom),
    zmax: lastStep(steps),
    ...(town && { town }),
    ...(world && { world }),
  };
}

export function clampZoom(z: number, zmin: number, zmax: number): number {
  "worklet";
  return Math.min(zmax, Math.max(zmin, z));
}

// Half the view (`share` of it) stays on the span, or the whole span when the view is wider.
export function clampAxis(
  pos: number,
  lo: number,
  span: number,
  view: number,
  share = 0.5,
): number {
  "worklet";
  const m = Math.min(view * share, span);
  return Math.min(lo + span - m + view / 2, Math.max(lo + m - view / 2, pos));
}

/** The map dp at the view's start on one axis: the camera's centre less half the area's span at the zoom. */
export function viewStart(pos: number, span: number, zoom: number): number {
  "worklet";
  return pos - span / (2 * zoom);
}

// after clampAxis: a worklet is a const once the Reanimated plugin has run, so it is not hoisted
/** Keeps the whole view inside `l.world`, in place (the whole world when the view is wider). */
export function holdView(c: Camera, l: CameraLimits): Camera {
  "worklet";
  if (!l.world) return c;
  c.x = clampAxis(c.x, l.world.x, l.world.w, l.area.w / c.zoom, 1);
  c.y = clampAxis(c.y, l.world.y, l.world.h, l.area.h / c.zoom, 1);
  return c;
}

// The map point under the focal stays under it.
export function pinchCentre(pos: number, focal: number, z0: number, z1: number): number {
  "worklet";
  return pos + focal / z0 - focal / z1;
}

export function clampCamera(c: Camera, l: CameraLimits): Camera {
  const zoom = clampZoom(c.zoom, l.zmin, l.zmax);
  const out = cam(
    zoom,
    clampAxis(c.x, l.island.x, l.island.w, l.area.w / zoom),
    clampAxis(c.y, l.island.y, l.island.h, l.area.h / zoom),
  );
  return holdView(l.town ? townInto(out, l.town, l.area) : out, l);
}

/**
 * G8L-87: closer than the opening, the walking camera keeps the town on screen: the visible map (the area less
 * `Town.bottom`, the folded title) stays inside the built hull (townBox) grown `margin` of the visible map each way, on
 * each axis (`share` 1; a hull narrower than the view is kept whole), so the town fills far more than half of it. One
 * pinch on the keep left half the screen to the forest under the wall; asking only half the area (share 0.71 a side)
 * left it at 40 %, 0.85 at 34 %. The share ramps in from the opening zoom to `ramp` past it, so a pinch from a camera
 * panned off the town glides back instead of jumping; at the opening and below, only the island clamps.
 */
/**
 * G8L-93: `foot`, the town's lowest painted foot (townBox's bottom) never sits higher than this share of the area's
 * height, unless the north limit holds the camera: the margin alone let the south wall's foot rise to 71 to 76 % of the
 * area and left 30 to 40 % of the screen to the forest under it. 0.85 of the 775 dp map box is 72 % of the reference
 * phone's 915 dp screen (where the judges measured), about 36 dp above the folded title's scrim.
 */
const TOWN = { share: 1, margin: 0.15, ramp: 0.1, foot: 0.85 } as const;

/** Clamps `c` in place to the town (TOWN), at its zoom. */
export function townInto(c: Camera, t: Town, area: Area): Camera {
  "worklet";
  const k = TOWN.share * Math.min(1, Math.max(0, (c.zoom / t.opening - 1) / TOWN.ramp));
  if (!(k > 0)) return c;
  const vw = area.w / c.zoom;
  const vh = (area.h - t.bottom) / c.zoom;
  // the visible map's middle sits this far above the area's
  const off = t.bottom / (2 * c.zoom);
  const gx = TOWN.margin * vw;
  const gy = TOWN.margin * vh;
  c.x = clampAxis(c.x, t.box.x - gx, t.box.w + 2 * gx, vw, k);
  c.y = clampAxis(c.y - off, t.box.y - gy, t.box.h + 2 * gy, vh, k) + off;
  // the foot at TOWN.foot of the area down at most (ramped in with k), never past clampAxis' north limit
  const south = t.box.y + t.box.h - ((TOWN.foot - 0.5) * area.h) / c.zoom;
  const north = t.box.y - gy + Math.min(vh * k, t.box.h + 2 * gy) - vh / 2 + off;
  if (c.y > south) c.y = Math.max(north, c.y - k * (c.y - south));
  return c;
}

/** G8L-87: the built hull the walking camera keeps in view: the union of the standing buildings' painted boxes (Opening.trophies), else the opening box. */
export function townBox(box: Opening): Rect {
  const t = box.trophies;
  if (!t || t.length === 0) return { x: box.x, y: box.y, w: box.w, h: box.h };
  const [x0, y0] = [Math.min(...t.map((r) => r.x)), Math.min(...t.map((r) => r.y))];
  return {
    x: x0,
    y: y0,
    w: Math.max(...t.map((r) => r.x + r.w)) - x0,
    h: Math.max(...t.map((r) => r.y + r.h)) - y0,
  };
}

/** The built extent compose measured on the masks (Scene.opening), else the union of the poses of the shown buildings (wall stretches, bridges and decor are not buildings), or the scene bounds when none shows. */
export function openingBox(scene: Pick<Scene, "layers" | "bounds" | "opening">): Opening {
  if (scene.opening) return scene.opening;
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { kind, pose: p } of scene.layers.objects) {
    if (kind !== "building") continue;
    [x0, y0] = [Math.min(x0, p.x), Math.min(y0, p.y)];
    [x1, y1] = [Math.max(x1, p.x + p.w), Math.max(y1, p.y + p.h)];
  }
  return x0 === Infinity ? scene.bounds : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** The zoom at which the box just fits the area: the zoom floor uses it on the whole island. */
export function fitZoom(box: Rect, area: Area): number {
  return Math.min(area.w / box.w, area.h / box.h);
}

/**
 * The opening camera. A scene with a heart (Scene.opening, G8L-34) opens by the rule of G8L-38 (openingRule): the
 * closest zoom, from the third step down to OPENING_FLOOR, where every trophy is whole in the band or fully out of
 * it, the heart and the newest whole, and the built extent fills the band. Without a heart: the box fitted to the
 * margin in the area less the band, never closer than the third step; across centred, down its foot near the band's
 * foot, the drop below the band's middle stopping at DROP_MAX of the band (G8L-09b).
 */
export function frameScene(
  box: Opening,
  area: Area,
  zoom: FrameZoom,
  band: Band = NO_BAND,
): Camera {
  const bandH = Math.max(0, area.h - band.top - band.bottom);
  const cap = zoom.steps[2] ?? lastStep(zoom.steps);
  const z = Math.min(zoom.frameMargin * fitZoom(box, { w: area.w, h: bandH }), cap);
  // an unmeasured area frames at zoom 0, where an offset has no meaning
  if (!(z > 0)) return cam(z, box.x + box.w / 2, box.y + box.h / 2);
  if (box.heart) return openingRule(box, area, band, cap);
  const slack = bandH - box.h * z;
  const drop = Math.min(
    Math.max(0, slack / 2 - ((1 - zoom.frameMargin) / 2) * bandH),
    DROP_MAX * bandH,
  );
  // the box's middle lands at screen y band.top + bandH / 2 + drop
  const at = band.top + bandH / 2 + drop;
  return cam(z, box.x + box.w / 2, box.y + box.h / 2 - (at - area.h / 2) / z);
}

// VillageMap frames on every render: the search runs once per scene and area.
let last: { box: Opening; key: string; cam: Camera } | undefined;

/** G8L-38: the closest zoom down to the level's floor (Opening.floor, else OPENING_FLOOR) with no trophy cut (openingAt); at the floor, the fewest cuts. */
function openingRule(box: Opening, area: Area, band: Band, cap: number): Camera {
  const key = `${area.w} ${area.h} ${band.top} ${band.bottom} ${cap}`;
  if (last?.box === box && last.key === key) return last.cam;
  // closer than where the heart and the newest fit together, one of them is cut: start there
  const must = [box.heart ?? box, ...(box.newest ?? [])];
  const x0 = Math.min(...must.map((t) => t.x));
  const y0 = Math.min(...must.map((t) => t.y));
  const w = Math.max(...must.map((t) => t.x + t.w)) - x0;
  const h = Math.max(...must.map((t) => t.y + t.h)) - y0;
  const bandH = area.h - band.top - band.bottom;
  const fit = Math.min((area.w - 2 * OPENING_INSET) / w, (bandH - 2 * OPENING_INSET) / h);
  const floor = box.floor ?? OPENING_FLOOR;
  const start = Math.max(floor, Math.min(cap, Math.floor(fit / ZOOM_STEP) * ZOOM_STEP));
  let z = start;
  // shortcut: coarse steps of 5 ZOOM_STEPs, then back up the last one; a clean zoom between two coarse ones that are
  // not is missed (none on the shipped levels, measured in tracks/g8l-38); scan every step if one ever is
  const clean = (q: number) => openingAt(box, area, band, q, true).cuts === 0;
  while (!clean(z) && z - 5 * ZOOM_STEP >= floor - 1e-9) z -= 5 * ZOOM_STEP;
  if (!clean(z)) z = floor;
  while (z + ZOOM_STEP <= start + 1e-9 && clean(z + ZOOM_STEP)) z += ZOOM_STEP;
  const { cam: at } = openingAt(box, area, band, z);
  last = { box, key, cam: at };
  return at;
}

/** A view at the opening, in map dp: half its width, half the band's height, the inset of a whole trophy. */
type View = { hw: number; hb: number; m: number; mx: number };
const E = 1e-6;
/** Whether `t` is whole at the camera centre x and the band's middle y. */
const isWhole = (t: Rect, x: number, y: number, { hw, hb, m, mx }: View) =>
  t.x + t.w - hw + mx <= x + E &&
  x <= t.x + hw - mx + E &&
  t.y + t.h - hb + m <= y + E &&
  y <= t.y + hb - m + E;
/** Whether `t` is wholly outside the screen across or the band down. */
const isOut = (t: Rect, x: number, y: number, { hw, hb }: View) =>
  x <= t.x - hw + E || x >= t.x + t.w + hw - E || y <= t.y - hb + E || y >= t.y + t.h + hb - E;
/** Along one axis, where each span's whole range (inset `m`) and out range start and end, for a view `2 * half` long. */
const edges = (spans: readonly (readonly [number, number])[], half: number, m: number): number[] =>
  spans.flatMap(([p, l]) => [p + l - half + m, p + half - m, p - half, p + l + half]);
/** The distinct values in [lo, hi], with float slack. */
const within = (vs: readonly number[], lo: number, hi: number): number[] => [
  ...new Set(vs.filter((v) => v >= lo - E && v <= hi + E)),
];

/**
 * The placements openingAt tries: every edge of a trophy's whole or out range, and the target (the built extent's middle), down within
 * [ylo, yhi]. When some place has the heart and the newest all whole, only that place (`fits`).
 */
function candidates(
  all: readonly Rect[],
  must: readonly Rect[],
  v: View,
  t: Point,
  [ylo, yhi]: Point,
) {
  const { hw, hb, m, mx } = v;
  const xs = [
    t[0],
    ...edges(
      all.map((r) => [r.x, r.w]),
      hw,
      mx,
    ),
  ];
  const ys = [
    t[1],
    ylo,
    yhi,
    ...edges(
      all.map((r) => [r.y, r.h]),
      hb,
      m,
    ),
  ];
  const [xa, xb, ya, yb] = must.reduce(
    ([a, b, c, d], r) => [
      Math.max(a, r.x + r.w - hw + mx),
      Math.min(b, r.x + hw - mx),
      Math.max(c, r.y + r.h - hb + m),
      Math.min(d, r.y + hb - m),
    ],
    [-Infinity, Infinity, ylo, yhi],
  );
  const fits = xa <= xb + E && ya <= yb + E;
  return fits
    ? { fits, px: within(xs, xa, xb), py: within(ys, ya, yb) }
    : { fits, px: xs, py: within(ys, ylo, yhi) };
}

/**
 * G8L-38: the best placement of the opening at zoom `z`. A trophy is whole (inside the screen across and the band
 * down, OPENING_INSET in), fully out of the band, or cut. Down, the built extent covers the band (a shorter one stays
 * inside it). Among placements: the heart and the newest whole first, then the fewest cut, then the most whole, then
 * the built extent's middle nearest the band's middle (G8L-52). The best of each kind lies on an edge of some trophy's
 * whole or out range, or at that target, so those are the only placements tried.
 */
export function openingAt(
  box: Opening,
  area: Area,
  band: Band,
  z: number,
  /** Only whether a placement with nothing cut exists: the first one found is returned. */
  anyClean = false,
): { cam: Camera; cuts: number; whole: number } {
  const bandH = Math.max(0, area.h - band.top - band.bottom);
  const heart = box.heart ?? box;
  const trophies = box.trophies ?? [];
  const must = [heart, ...(box.newest ?? [])];
  // Owner, 2026-11-28 (observatory at (-6, 4)): at the floor, a hull wider than the screen less two insets cannot keep
  // them, so across the inset yields to the width, the spare shared evenly: nothing cut, none held back to 12 dp.
  const all = [...trophies, ...must];
  const hull = Math.max(...all.map((r) => r.x + r.w)) - Math.min(...all.map((r) => r.x));
  const inset =
    z <= (box.floor ?? OPENING_FLOOR) + E
      ? Math.max(0, Math.min(OPENING_INSET, (area.w - hull * z) / 2))
      : OPENING_INSET;
  const v: View = {
    hw: area.w / (2 * z),
    hb: bandH / (2 * z),
    m: OPENING_INSET / z,
    mx: inset / z,
  };
  // G8L-52: the built extent's middle at the screen's middle across and the band's middle down (G8L-38 put the heart at
  // 58 % of the band, which pushed every level's top trophy against the top scrim and left a dead band above the title)
  const tx = box.x + box.w / 2;
  // G8L-82: the lift moves the target down the map, so the town rises on screen; the candidates keep it from cutting
  const ty = box.y + box.h / 2 + (box.lift ?? 0) / z;
  const fill = [box.y + v.hb, box.y + box.h - v.hb].sort((a, b) => a - b) as [number, number];
  const target: Point = [tx, Math.min(fill[1], Math.max(fill[0], ty))];
  const { fits, px, py } = candidates([...trophies, ...must], must, v, target, fill);
  const [best, at] = bestOf(px, py, target, anyClean, (x, y, best) => {
    const miss = fits ? 0 : must.filter((t) => !isWhole(t, x, y, v)).length;
    // counting stops once it cannot win (for anyClean, at the first cut)
    const limit = anyClean ? 0 : miss < best[0] ? Infinity : best[1];
    const [cuts, n] = tally(trophies, x, y, v, limit);
    return [miss, cuts, -n, (x - tx) ** 2 + (y - ty) ** 2];
  });
  return {
    cam: cam(z, at[0], at[1] - (band.top + bandH / 2 - area.h / 2) / z),
    cuts: best[0] > 0 ? Infinity : best[1],
    whole: -best[2],
  };
}

/** The placement of px x py with the smallest key; with `stopClean`, the first one with nothing cut. */
function bestOf(
  px: readonly number[],
  py: readonly number[],
  fallback: Point,
  stopClean: boolean,
  keyOf: (x: number, y: number, best: Key) => Key,
): [Key, Point] {
  let best: Key = [Infinity, Infinity, 0, Infinity];
  let at = fallback;
  for (const x of px)
    for (const y of py) {
      const k = keyOf(x, y, best);
      if (before(k, best)) [best, at] = [k, [x, y]];
      if (stopClean && k[0] === 0 && k[1] === 0) return [best, at];
    }
  return [best, at];
}

/** The trophies cut and whole at (x, y); counting stops past `limit` cuts. */
function tally(trophies: readonly Rect[], x: number, y: number, v: View, limit: number) {
  let [cuts, n] = [0, 0];
  for (const t of trophies) {
    if (isWhole(t, x, y, v)) n++;
    else if (!isOut(t, x, y, v) && ++cuts > limit) break;
  }
  return [cuts, n] as const;
}

/** A placement's key: heart or newest cut, trophies cut, minus trophies whole, squared distance to the target. */
type Key = [number, number, number, number];
/** Whether key `a` sorts before `b`, element by element. */
const before = (a: Key, b: Key): boolean => {
  const i = a.findIndex((v, j) => v !== b[j]);
  return i >= 0 && (a[i] ?? 0) < (b[i] ?? 0);
};

/** The mount in map dp at the opening frame, for callers that need the cover alone (png, agree's veil); VillageMap keeps the frame too and chains the same two calls. */
export function openingCover(
  scene: Pick<Scene, "layers" | "bounds" | "opening">,
  area: Area,
  zoom: FrameZoom,
  band: Band = NO_BAND,
): Rect {
  return coverOf(frameScene(openingBox(scene), area, zoom, band), area, scene.bounds);
}

/** The length of a band `w` wide, slanted by `deg`, whose rotated rectangle just fits a span `h` tall when centred in it. */
export function slantedBandLength(h: number, w: number, deg: number): number {
  const a = (deg * Math.PI) / 180;
  return Math.max(0, (h - w * Math.abs(Math.sin(a))) / Math.cos(a));
}

/** The mount in map dp at the framed camera; the bounds while the area is not measured yet. */
export function coverOf(frame: Camera, area: Area, bounds: Rect): Rect {
  if (!(area.w > 0 && area.h > 0)) return bounds;
  return {
    x: frame.x - area.w / (2 * frame.zoom),
    y: frame.y - area.h / (2 * frame.zoom),
    w: area.w / frame.zoom,
    h: area.h / frame.zoom,
  };
}

export function reframeTarget(c: Camera, frame: Camera, growing: boolean): Camera {
  return growing ? c : frame;
}

export function focusOn(c: Camera, pose: Rect, l: CameraLimits, zoom?: number): Camera {
  return clampCamera(cam(zoom ?? c.zoom, pose.x + pose.w / 2, pose.y + pose.h / 2), l);
}

/**
 * G8L-53: where the camera goes, zoom kept, so `box` (map dp) shows whole in the area less `band` (a building's open
 * panel at the foot): across only if it is cut at a side, and its middle at the rest's middle down. Null when it already
 * shows whole there.
 */
export function revealIn(
  c: Camera,
  box: Rect,
  area: Area,
  band: Band,
  l: CameraLimits,
): Camera | null {
  const z = c.zoom;
  const [x0, x1] = [(box.x - c.x) * z + area.w / 2, (box.x + box.w - c.x) * z + area.w / 2];
  const [y0, y1] = [(box.y - c.y) * z + area.h / 2, (box.y + box.h - c.y) * z + area.h / 2];
  const [top, bottom] = [band.top, area.h - band.bottom];
  const across = x0 >= 0 && x1 <= area.w;
  if (across && y0 >= top && y1 <= bottom) return null;
  const x = across ? c.x : box.x + box.w / 2;
  const y = box.y + box.h / 2 - ((top + bottom) / 2 - area.h / 2) / z;
  return clampCamera(cam(z, x, y), l);
}

export function zoomBy(c: Camera, focal: Point, k: number, l: CameraLimits): Camera {
  const zoom = clampZoom(c.zoom * k, l.zmin, l.zmax);
  return clampCamera(
    cam(zoom, pinchCentre(c.x, focal[0], c.zoom, zoom), pinchCentre(c.y, focal[1], c.zoom, zoom)),
    l,
  );
}

// Reanimated rigidDecay's slope factor (react-native-reanimated/src/animation/decay/utils).
const SLOPE_FACTOR = 0.1;

// Distance travelled after ms by a rigid decay, velocity in dp/s: v/1000 * (1 - e^(-k ms)) / k.
export function decayOffset(velocity: number, ms: number, decay: number): number {
  "worklet";
  const k = (1 - decay) * SLOPE_FACTOR;
  return ((velocity / 1000) * (1 - Math.exp(-k * ms))) / k;
}

export function zoomLevelOf(zoom: number, current: number, steps: ZoomSteps): number {
  "worklet";
  const s = steps.steps;
  const last = s.length - 1;
  if (current >= 0 && current <= last) {
    const lo = current === 0 ? -Infinity : (s[current - 1] ?? 0) * (1 - steps.hysteresis);
    const hi = (s[current] ?? 0) * (1 + steps.hysteresis);
    if (zoom > lo && zoom <= hi) return current;
  }
  for (let i = 0; i < last; i++) if (zoom <= (s[i] ?? 0) + STEP_EPS) return i;
  return last;
}
