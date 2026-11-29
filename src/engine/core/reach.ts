// Pure reach maths: which map dp a camera can show. No React, no RN: the opening gate and the tests read it.

import type { EntityId, Scene } from "../scene/types";
import { type Area, type Camera, type CameraLimits, clampAxis, clampZoom } from "./camera";
import type { Rect } from "./projection";

/** The map dp a camera shows: its centre plus or minus half the viewport over the zoom. */
export function viewRect(c: Camera, viewport: Area): Rect {
  const [w, h] = [viewport.w / c.zoom, viewport.h / c.zoom];
  return { x: c.x - w / 2, y: c.y - h / 2, w, h };
}

/**
 * Every map dp a pan at `zoom` can bring on screen: the island clamp's extreme centres on each axis, grown by the
 * view. shortcut: the walking camera's town clamp (townInto) only narrows this, so the rect is a superset near
 * the opening; tighten it if a gate ever needs the town's reach.
 */
export function reachRect(limits: CameraLimits, viewport: Area, zoom: number): Rect {
  const z = clampZoom(zoom, limits.zmin, limits.zmax);
  const { island } = limits;
  const [w, h] = [viewport.w / z, viewport.h / z];
  const x0 = clampAxis(-Infinity, island.x, island.w, w);
  const x1 = clampAxis(Infinity, island.x, island.w, w);
  const y0 = clampAxis(-Infinity, island.y, island.h, h);
  const y1 = clampAxis(Infinity, island.y, island.h, h);
  return { x: x0 - w / 2, y: y0 - h / 2, w: x1 - x0 + w, h: y1 - y0 + h };
}

/** The rect grown by `share` of its own size on each side. */
export const grown = (r: Rect, share: number): Rect => ({
  x: r.x - r.w * share,
  y: r.y - r.h * share,
  w: r.w * (1 + 2 * share),
  h: r.h * (1 + 2 * share),
});

/** Whether the two rects overlap (touching edges do not). */
export const intersects = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** The ids of every entity, in every layer, whose pose meets the view grown by `margin` (a share of the view). */
export function visibleSet(
  scene: Scene,
  camera: Camera,
  viewport: Area,
  margin: number,
): Set<EntityId> {
  const view = grown(viewRect(camera, viewport), margin);
  const ids = new Set<EntityId>();
  for (const layer of Object.values(scene.layers))
    for (const e of layer) if (intersects(e.pose, view)) ids.add(e.id);
  return ids;
}
