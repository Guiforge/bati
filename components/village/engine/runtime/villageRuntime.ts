import { createContext, useSyncExternalStore } from "react";
import type { SharedValue } from "react-native-reanimated";
import type { WaveInput, WavePlan } from "@/src/engine/behaviour/plan";
import type { Camera } from "@/src/engine/core/camera";
import type { QualityLevel, SceneInput } from "@/src/engine/scene/types";

// State that outlives a remount of the map, as today's module-level `derniereCle` does
// (habitants.ts:427-436): the clock, so it never steps back, and the last session key celebrated.
// `camera` is the pose the map was last at rest on, so a remount or a rotation resumes it.
// `ends`, `waveSinceMount`, `plan` and `drawnInput` are the wave's (useWave.ts): the last plan's
// ends (no teleport at a boundary), the plans counted so far, the running plan, and the input the
// map is drawing (a change waits for a rest pose, so a remount mid-wave draws the held one).
// `facing` holds the view-only turns a tap gives an actor (faceActor, read by useFacing): never a plan change. `clock` is the live
// village clock, registered by PlanActor so a tap reads the time a walker is drawn at.
/** `at` = clock ms of the tap; `until` = absolute clock ms of the actor's next walk segment (Infinity when none). */
export type Facing = { sens: 1 | -1; at: number; until: number };
type Runtime = {
  t: number;
  lastCelebratedKey: string | undefined;
  camera: Camera | undefined;
  ends: WaveInput["start"];
  waveSinceMount: number;
  facing: Record<string, Facing | undefined>;
  clock: SharedValue<number> | null;
  plan: WavePlan | null;
  drawnInput: SceneInput | null;
  openQuality: QualityLevel | null;
  /** Dev-only measurement switches (dev-iso `probe=`): `noshadow`, `nofilter`, `nofar`, `blurshadow` (the blurred boxShadow instead of the default gradient shadows). Empty in production. */
  probe: ReadonlySet<string>;
};
const fresh = (): Runtime => ({
  t: 0,
  lastCelebratedKey: undefined,
  camera: undefined,
  ends: {},
  waveSinceMount: 0,
  facing: {},
  clock: null,
  plan: null,
  drawnInput: null,
  openQuality: null,
  probe: new Set(),
});
export const villageRuntime: Runtime = fresh();

/** Whether a dev-iso measurement switch is on. */
export const probeOn = (name: string): boolean => villageRuntime.probe.has(name);

/** The level of the process's first mount: kept until a reset, so a remount reads the same. */
export const openQualityAt = (requested: QualityLevel): QualityLevel =>
  (villageRuntime.openQuality ??= requested);

/** A map under the atelier bridge moves time by hand: when it goes, the next one starts again at 0, as a first mount. */
export const resetVillageRuntime = () => {
  Object.assign(villageRuntime, fresh());
  for (const l of listeners) l();
};

/**
 * For a second map, mounted over the tab's own (the chronicle's picture): it starts on a fresh
 * runtime, and the function returned puts the tab's back, camera and held village included.
 */
export const borrowVillageRuntime = (): (() => void) => {
  const kept = { ...villageRuntime };
  Object.assign(villageRuntime, fresh());
  return () => {
    Object.assign(villageRuntime, kept);
    for (const l of listeners) l();
  };
};

const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

// Two Facings per actor, written in turn: a tap allocates nothing (SPEC performance rule 5) once the
// actor has been tapped, yet useSyncExternalStore sees a new snapshot, and the previous one stays
// intact for the Mirror that compares against it. A Facing must never reach a worklet: copy its numbers out.
const buffers: Record<string, [Facing, Facing]> = {};

/** Turns an actor in the view only (never the plan) and tells the actors that read it. */
export function faceActor(id: string, sens: 1 | -1, at: number, until: number): void {
  // biome-ignore lint/suspicious/noAssignInExpressions: allocate the pair once, on the actor's first tap
  const pair = (buffers[id] ??= [
    { sens: 1, at: 0, until: 0 },
    { sens: 1, at: 0, until: 0 },
  ]);
  const f = villageRuntime.facing[id] === pair[0] ? pair[1] : pair[0];
  f.sens = sens;
  f.at = at;
  f.until = until;
  villageRuntime.facing[id] = f;
  for (const l of listeners) l();
}

/** Ends a hold: the entry goes (the buffers stay for the next tap) and the actors that read it hear of it. */
export function releaseActor(id: string): void {
  if (villageRuntime.facing[id] === undefined) return;
  delete villageRuntime.facing[id];
  for (const l of listeners) l();
}

export function useFacing(id: string): Facing | undefined {
  return useSyncExternalStore(subscribe, () => villageRuntime.facing[id]);
}

/** The screen's reduced-motion setting, read by a tapped actor: its turn snaps instead of swinging over 180 ms. */
export const ReducedMotionContext = createContext(false);
