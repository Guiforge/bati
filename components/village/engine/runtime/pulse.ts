import { project } from "@/src/engine/core/projection";
import type { BuildingId, Entity, Scene } from "@/src/engine/scene/types";
import * as content from "../content";

export const IMPACT_MS = 240;
export const FRONT_MS = 480;
export const PORTEE_DP = 700;
export const FLARE_MS = 240;

export type PulseStop = { id: BuildingId; delay: number };

const centre = (e: Entity) =>
  project([
    e.footprint.corner[0] + e.footprint.size[0] / 2,
    e.footprint.corner[1] + e.footprint.size[1] / 2,
  ]);
const isRough = (e: Entity) =>
  e.slot.find((s) => s.part === "body")?.visual ===
  content.buildingOf(e.configId as BuildingId).stages.rough?.visual;

/** The improved buildings the pulse crosses, nearest the first improved one first. */
export function planPulse(scene: Scene, items: readonly { id: BuildingId }[]): PulseStop[] {
  const all = scene.layers.objects.filter((e) => e.kind === "building");
  const own = new Set<string>(items.map((i) => i.id));
  const first = items.map((i) => all.find((e) => e.configId === i.id)).find((e) => e);
  if (!first) return [];
  const [sx, sy] = centre(first);
  return all
    .filter((e) => !own.has(e.configId) && !isRough(e))
    .map((e) => {
      const [x, y] = centre(e);
      return { id: e.configId as BuildingId, d: Math.abs(x - sx) + 2 * Math.abs(y - sy) };
    })
    .filter((b) => b.d <= PORTEE_DP)
    .map((b) => ({ id: b.id, delay: Math.round(IMPACT_MS + (b.d / PORTEE_DP) * FRONT_MS) }))
    .sort((a, b) => a.delay - b.delay);
}

/** One building's flare at time t: 0 outside its window, a half sine inside. */
export function flare(t: number, delay: number): number {
  "worklet";
  const k = (t - delay) / FLARE_MS;
  return k > 0 && k < 1 ? Math.sin(Math.PI * k) : 0;
}

/** When the pulse has crossed the map: the last flare's end, 0 with no stop. */
export function pulseEnd(stops: readonly PulseStop[]): number {
  return stops.length === 0 ? 0 : Math.max(...stops.map((s) => s.delay)) + FLARE_MS;
}
