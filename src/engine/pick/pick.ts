// Picking: the target under a tap, actors first, then claim markers, then masks front to back.
// A miss is tried again with every target grown to MIN_HIT_DP (a masked building by its opaque
// box), and the nearest centre wins, so padding never takes a tap that landed on painted pixels.
import { coordAt, type WaveActor, type WavePlan } from "../behaviour/plan";
import { CELL_DP, type Point } from "../core/projection";
import { entityId } from "../scene/ids";
import { type EntityKind, MIN_HIT_DP } from "../scene/kinds";
import type { Entity, EntityId, Scene } from "../scene/types";

/** A stage mask as the app decodes it: one byte per cell of `pas` art px, 1 where the art is opaque. */
export type StageMask = { pas: number; w: number; h: number; bits: Uint8Array };
export type PickView = {
  /** Screen dp per map dp. */
  zoom: number;
  masks: (configId: string) => Readonly<Record<string, StageMask>>;
};
export type PickTarget = { kind: EntityKind; ownerId: EntityId; partId?: string };

const NO_ACTORS: readonly WaveActor[] = [];
const ACTOR_W = CELL_DP / 2;
const ACTOR_H = CELL_DP * 0.9;

// Scratch for the best candidate so far: a tap allocates only its result.
const best = {
  key: Number.NEGATIVE_INFINITY,
  actor: null as WaveActor | null,
  ent: null as Entity | null,
  marker: undefined as string | undefined,
  fx: 0,
  fy: 0,
};

/**
 * Squared distance from the point to the rect's centre, or -1 when the point is outside the rect
 * grown by `minDp` screen dp (a dimension under minDp / zoom map dp grows to it, centred).
 */
function near(px: number, py: number, r: Entity["pose"], minDp: number, zoom: number): number {
  const dx = Math.max(r.x - px, 0, px - r.x - r.w);
  const dy = Math.max(r.y - py, 0, py - r.y - r.h);
  const gx = Math.max(minDp / zoom - r.w, 0) / 2;
  const gy = Math.max(minDp / zoom - r.h, 0) / 2;
  if (dx > gx || dy > gy) return -1;
  const cx = px - r.x - r.w / 2;
  const cy = py - r.y - r.h / 2;
  return cx * cx + cy * cy;
}

const box = { x: 0, y: 0, w: ACTOR_W, h: ACTOR_H };
function feetBox(fx: number, fy: number): Entity["pose"] {
  box.x = fx - ACTOR_W / 2;
  box.y = fy - ACTOR_H;
  return box;
}

/** The trader's feet at `t` into the plan, written to `best.fx/fy`; false for an actor without segments. */
function traderFeet(a: WaveActor, t: number): boolean {
  if (a.segments.length === 0) return false;
  best.fx = coordAt(a.segments, t, 0);
  best.fy = coordAt(a.segments, t, 1);
  return true;
}

/** Offers a candidate; keeps it when it beats the best (first pass: `key`, second: nearest). */
function offer(
  px: number,
  py: number,
  r: Entity["pose"],
  minDp: number,
  zoom: number,
  second: boolean,
  key: number,
): boolean {
  const d = near(px, py, r, second ? minDp : 0, zoom);
  if (d < 0) return false;
  const k = second ? -d : key;
  if (k <= best.key) return false;
  best.key = k;
  return true;
}

function actorsPhase(
  px: number,
  py: number,
  plan: WavePlan | null,
  tMs: number,
  scene: Scene,
  zoom: number,
  second: boolean,
) {
  const actors = plan ? plan.actors : NO_ACTORS;
  for (let i = 0; i < actors.length; i++) {
    const a = actors[i];
    // an extra is scenery: the tap goes to what stands behind it
    if (a?.kind !== "trader" || a.extra || !plan || !traderFeet(a, tMs - plan.startMs)) continue;
    if (offer(px, py, feetBox(best.fx, best.fy), MIN_HIT_DP, zoom, second, best.fy)) {
      best.actor = a;
      best.ent = null;
    }
  }
  const objs = scene.layers.objects;
  for (let i = 0; i < objs.length; i++) {
    const e = objs[i];
    if (e?.kind !== "inhabitant") continue;
    // project() inline: it returns a tuple, and a tap allocates nothing but its result.
    // The feet stand at the bottom centre of the pose: a pair shares one footprint, each figure has its own box.
    const fy = e.pose.y + e.pose.h;
    if (offer(px, py, feetBox(e.pose.x + e.pose.w / 2, fy), MIN_HIT_DP, zoom, second, fy)) {
      best.ent = e;
      best.actor = null;
    }
  }
}

function markersPhase(
  px: number,
  py: number,
  overlays: readonly Entity[],
  zoom: number,
  second: boolean,
) {
  for (let i = 0; i < overlays.length; i++) {
    const e = overlays[i];
    const part = e && uiVisual(e);
    if (!e || part === undefined) continue;
    if (offer(px, py, e.pose, e.traits.minHitDp ?? MIN_HIT_DP, zoom, second, e.pose.y + e.pose.h)) {
      best.ent = e;
      best.actor = null;
      best.marker = part;
    }
  }
}

/** The visual of the `ui` part (the hammer), undefined for an overlay that is no marker (a glow). */
function uiVisual(e: Entity): string | undefined {
  for (let i = 0; i < e.slot.length; i++) {
    const p = e.slot[i];
    if (p?.part === "ui") return p.visual;
  }
  return undefined;
}

function maskKey(e: Entity): string | undefined {
  let key = e.traits.tap;
  for (let i = 0; i < e.slot.length; i++) {
    const p = e.slot[i];
    if (key === undefined && p?.part === "body") key = p.visual;
  }
  return key;
}

export function opaqueAt(px: number, py: number, e: Entity, m: StageMask): boolean {
  const s = (m.w * m.pas) / e.pose.w;
  const c = Math.floor(((px - e.pose.x) * s) / m.pas);
  const r = Math.floor(((py - e.pose.y) * s) / m.pas);
  return c >= 0 && r >= 0 && c < m.w && r < m.h && m.bits[r * m.w + c] === 1;
}

// A mask is exact, a rect coarse: masks go front to back first, so a wall piece's transparent box
// never takes a tap from a building's art. ponytail: wall pieces ship no mask, so a tap on opaque
// wall art over a building's art goes to the building; wall masks from the mask generator fix it.
function staticsPhase(px: number, py: number, scene: Scene, view: PickView, second: boolean) {
  if (!second && masksPass(px, py, scene.layers.objects, view)) return;
  rectsPass(px, py, scene.layers.objects, view, second);
}

// Only a building folder ships masks; asking for another id would make maskOf allocate a `{}` per tap.
function maskOfEntity(e: Entity, view: PickView): StageMask | undefined {
  if (e.kind !== "building") return undefined;
  const key = maskKey(e);
  return key === undefined ? undefined : view.masks(e.configId)[key];
}

function take(e: Entity) {
  best.ent = e;
  best.actor = null;
  best.marker = undefined;
}

function masksPass(px: number, py: number, objs: readonly Entity[], view: PickView): boolean {
  for (let i = objs.length - 1; i >= 0; i--) {
    const e = objs[i];
    if (!e || !pickable(e)) continue;
    const m = maskOfEntity(e, view);
    if (m && opaqueAt(px, py, e, m)) {
      take(e);
      return true;
    }
  }
  return false;
}

function rectsPass(
  px: number,
  py: number,
  objs: readonly Entity[],
  view: PickView,
  second: boolean,
) {
  for (let i = objs.length - 1; i >= 0; i--) {
    const e = objs[i];
    const r = e && pickable(e) ? hitBox(e, view, second) : null;
    if (!e || !r || !offer(px, py, r, e.traits.minHitDp ?? MIN_HIT_DP, view.zoom, second, 0))
      continue;
    take(e);
    if (!second) return;
  }
}

/** The box a static is hit by: its pose, or for a masked building its opaque box, as padding only (never its canvas). */
function hitBox(e: Entity, view: PickView, second: boolean): Entity["pose"] | null {
  const m = maskOfEntity(e, view);
  if (!m) return e.pose;
  return second && opaqueBox(e, m) ? obox : null;
}

// The opaque cells' bounds per mask, [c0, r0, c1, r1], measured on its first padding test.
const bounds = new WeakMap<StageMask, Int32Array>();
function boundsOf(m: StageMask): Int32Array {
  const hit = bounds.get(m);
  if (hit) return hit;
  let c0 = m.w;
  let r0 = m.h;
  let c1 = -1;
  let r1 = -1;
  for (let i = 0; i < m.bits.length; i++) {
    if (m.bits[i] !== 1) continue;
    const c = i % m.w;
    const r = (i - c) / m.w;
    if (c < c0) c0 = c;
    if (c > c1) c1 = c;
    if (r < r0) r0 = r;
    r1 = r;
  }
  const b = Int32Array.of(c0, r0, c1, r1);
  bounds.set(m, b);
  return b;
}

const obox = { x: 0, y: 0, w: 0, h: 0 };
/** Writes the building's opaque box in map dp to `obox`; false for a mask with no opaque cell. */
function opaqueBox(e: Entity, m: StageMask): boolean {
  const b = boundsOf(m);
  const c0 = b[0] ?? 0;
  const r0 = b[1] ?? 0;
  const c1 = b[2] ?? -1;
  const r1 = b[3] ?? -1;
  if (c1 < c0) return false;
  // One cell is pose.w / m.w map dp on both axes, as in opaqueAt.
  const u = e.pose.w / m.w;
  obox.x = e.pose.x + c0 * u;
  obox.y = e.pose.y + r0 * u;
  obox.w = (c1 - c0 + 1) * u;
  obox.h = (r1 - r0 + 1) * u;
  return true;
}

/** Has an a11y door and is no actor: animals are never targets, actors go through actorsPhase. */
function pickable(e: Entity): boolean {
  return (
    e.traits.a11yDoor !== undefined &&
    e.kind !== "inhabitant" &&
    e.kind !== "trader" &&
    e.kind !== "animal"
  );
}

function result(): PickTarget | null {
  const { actor, ent } = best;
  if (actor) return { kind: actor.kind, ownerId: actor.id };
  if (!ent) return null;
  if (best.marker !== undefined)
    return { kind: "building", ownerId: entityId("building", ent.configId), partId: best.marker };
  if (ent.owner) return { kind: "building", ownerId: ent.owner, partId: ent.id };
  return { kind: ent.kind, ownerId: ent.id };
}

function scan(
  p: Point,
  scene: Scene,
  plan: WavePlan | null,
  tMs: number,
  overlays: readonly Entity[],
  view: PickView,
  second: boolean,
): PickTarget | null {
  best.key = Number.NEGATIVE_INFINITY;
  best.actor = null;
  best.ent = null;
  best.marker = undefined;
  actorsPhase(p[0], p[1], plan, tMs, scene, view.zoom, second);
  if (!second && (best.actor || best.ent)) return result();
  markersPhase(p[0], p[1], overlays, view.zoom, second);
  if (!second && best.ent) return result();
  staticsPhase(p[0], p[1], scene, view, second);
  return result();
}

export function pick(
  point: Point,
  scene: Scene,
  plan: WavePlan | null,
  tMs: number,
  overlays: readonly Entity[],
  view: PickView,
): PickTarget | null {
  return (
    scan(point, scene, plan, tMs, overlays, view, false) ??
    scan(point, scene, plan, tMs, overlays, view, true)
  );
}
