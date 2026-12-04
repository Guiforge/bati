// The growth moment's clock and pose (SPEC § Growth): a pure port of the iso film's `poseMoment`.
// Time 0 is the moment step's start; one clock (ms) drives every pose.
import { project } from "@/src/engine/core/projection";
import type { BuildingId, Entity, Scene } from "@/src/engine/scene/types";

export const STADE_MS = 1000;
export const RANG_MS = 450;
export const ECHANGE_MS = 270;
export const LUMIERES_MS = 450;

export type MomentKind = "stage" | "rank";

export type MomentPose = {
  light: number;
  lightScale: number;
  ink: number;
  old: boolean;
  scale: number;
  lights: number;
  dust: number;
  dustScale: number;
};

export const momentMs = (kind: MomentKind): number => (kind === "stage" ? STADE_MS : RANG_MS);

/** When the old body gives way to the new one: a rank has no old body to give way. */
export const swapAt = (kind: MomentKind): number => (kind === "stage" ? ECHANGE_MS : 0);

const ramp = (t: number, a: number, b: number): number => {
  "worklet";
  return Math.min(1, Math.max(0, (t - a) / (b - a)));
};

// One worklet per value: a style callback reads only the scalars it draws, nothing allocates per frame.

/** The light behind the body, 0..1. */
export function lightAt(t: number, kind: MomentKind): number {
  "worklet";
  if (kind === "rank") return t >= RANG_MS ? 0 : ramp(t, 0, 100) * (1 - ramp(t, 300, 450));
  return t >= STADE_MS ? 0 : ramp(t, 0, 100) - ramp(t, 500, 760);
}

export function lightScaleAt(t: number, kind: MomentKind): number {
  "worklet";
  return kind === "rank" || t >= STADE_MS ? 1 : 0.6 + 0.4 * ramp(t, 0, 200);
}

/** The ink over the colour: 0 colour, 1 flat ink. */
export function inkAt(t: number, kind: MomentKind): number {
  "worklet";
  if (kind === "rank") return t < 300 ? 1 : 1 - ramp(t, 300, 450);
  return lightAt(t, kind);
}

/** The old stage and its scaffold still stand (stage only). */
export function isOldAt(t: number, kind: MomentKind): boolean {
  "worklet";
  return kind === "stage" && t < ECHANGE_MS;
}

/** The new piece's scale, 0 while it is not there yet. */
export function scaleAt(t: number, kind: MomentKind): number {
  "worklet";
  if (kind === "rank") {
    return t < 100 ? 0 : t < 200 ? 1.1 * ramp(t, 100, 200) : 1.1 - 0.1 * ramp(t, 200, 300);
  }
  if (t >= STADE_MS) return 1;
  const s = t - ECHANGE_MS;
  return s < 0 ? 0 : s < 140 ? 0.88 + 0.18 * (s / 140) : 1.06 - 0.06 * ramp(s, 140, 220);
}

/** The lit windows, 0..1. */
export function lightsAt(t: number, kind: MomentKind): number {
  "worklet";
  return kind === "rank" || t >= STADE_MS ? 1 : ramp(t, LUMIERES_MS, 530);
}

export function dustAt(t: number, kind: MomentKind): number {
  "worklet";
  if (kind === "rank" || t >= STADE_MS) return 0;
  return t < ECHANGE_MS ? 0 : t < 760 ? 1 : 1 - ramp(t, 760, 960);
}

export function dustScaleAt(t: number, kind: MomentKind): number {
  "worklet";
  return kind === "rank" ? 1 : t >= STADE_MS ? 1.25 : 1 + 0.25 * (1 - dustAt(t, kind));
}

export function pose(t: number, kind: MomentKind): MomentPose {
  return {
    light: lightAt(t, kind),
    lightScale: lightScaleAt(t, kind),
    ink: inkAt(t, kind),
    old: isOldAt(t, kind),
    scale: scaleAt(t, kind),
    lights: lightsAt(t, kind),
    dust: dustAt(t, kind),
    dustScale: dustScaleAt(t, kind),
  };
}

/** The left, front and right corners of a footprint, in map dp (the dust puffs' centres). */
export function footprintCorners({ footprint }: Pick<Entity, "footprint">) {
  const [c0, c1] = footprint.corner;
  const [w, d] = footprint.size;
  return {
    left: project([c0, c1 + d]),
    front: project([c0 + w, c1 + d]),
    right: project([c0 + w, c1]),
  };
}

/** One building of a moment, placed (corners stay right through the swap: the footprint is per building, not per stage): its entity and its footprint corners, read once when the step starts. */
export type MomentDraw = {
  id: BuildingId;
  kind: MomentKind;
  entity: Entity;
  corners: ReturnType<typeof footprintCorners>;
};

/** The moment's items placed on the scene (the building's entity by configId, its corners); an item with no entity is dropped. */
export function placeMoment(
  scene: Scene,
  items: readonly { id: BuildingId; kind: MomentKind }[],
): readonly MomentDraw[] {
  return items.flatMap(({ id, kind }) => {
    const entity = scene.layers.objects.find((x) => x.kind === "building" && x.configId === id);
    return entity ? [{ id, kind, entity, corners: footprintCorners(entity) }] : [];
  });
}
