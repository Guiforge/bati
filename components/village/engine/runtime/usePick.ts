import { useEffect, useRef } from "react";
import type { SharedValue } from "react-native-reanimated";
import type { WaveActor, WavePlan } from "@/src/engine/behaviour/plan";
import { coordAt } from "@/src/engine/behaviour/plan";
import type { Area, Camera } from "@/src/engine/core/camera";
import { CELL_DP } from "@/src/engine/core/projection";
import { type PickTarget, type PickView, pick } from "@/src/engine/pick/pick";
import type { Scene } from "@/src/engine/scene/types";
import { maskOf } from "../content";
import { faceActor, villageRuntime } from "./villageRuntime";

// Reused per tap: a tap allocates nothing (SPEC performance rule 5). Valid only during the synchronous pick call.
const point: [number, number] = [0, 0];
const view: PickView = { zoom: 1, masks: maskOf };

export type PickArgs = {
  scene: Scene;
  camera: SharedValue<Camera>;
  area: Area;
  /** The camera transform adds this to translateY, so a tap subtracts it. */
  shakeY: SharedValue<number>;
  /** VillageMap's `loaded`: masks preload when it turns true. */
  ready: boolean;
  // shortcut: the anchor stays optional because village-scene and village-engine-bubble tests call the prop with one argument (outside R-25), so a forward that drops it still compiles; make it required when those tests are next touched (questions/R-25.md).
  onTap?: (target: PickTarget | null, anchor?: readonly [number, number]) => void;
};

// Scratch for the tapped actor, and the anchor handed to onTap (the screen copies it into state).
const feet = { x: 0, y: 0, until: Number.POSITIVE_INFINITY, walking: false };
const anchor: [number, number] = [0, 0];

function walksOf(actor: WaveActor, startMs: number, now: number) {
  for (let i = 0; i < actor.segments.length; i++) {
    const sg = actor.segments[i];
    if (sg?.state !== "walk") continue;
    const at = startMs + sg.t0;
    if (now >= at && now < at + sg.durationMs) feet.walking = true;
    else if (at > now && at < feet.until) feet.until = at;
  }
}

/** Writes to `feet` where the tapped actor stands at `now`, the clock ms of its next walk (Infinity when none) and whether it walks now. */
function feetOf(target: PickTarget, plan: WavePlan | null, now: number, scene: Scene) {
  feet.until = Number.POSITIVE_INFINITY;
  feet.walking = false;
  let actor: WaveActor | undefined;
  for (let i = 0; plan && i < plan.actors.length; i++)
    if (plan.actors[i]?.id === target.ownerId) actor = plan.actors[i];
  if (target.kind === "trader" && plan && actor) {
    feet.x = coordAt(actor.segments, now - plan.startMs, 0);
    feet.y = coordAt(actor.segments, now - plan.startMs, 1);
  } else {
    const objs = scene.layers.objects;
    for (let i = 0; i < objs.length; i++) {
      const e = objs[i];
      if (e?.id !== target.ownerId) continue;
      feet.x = e.pose.x + e.pose.w / 2;
      feet.y = e.pose.y + e.pose.h;
    }
  }
  if (plan && actor) walksOf(actor, plan.startMs, now);
}

/** `tap(x, y)` takes screen dp relative to the map view. */
export function usePick({ scene, camera, shakeY, area, ready, onTap }: PickArgs) {
  const loaded = useRef<Scene | null>(null);
  // Preloads every building's mask once per scene, so the first pick decodes nothing.
  const preload = () => {
    if (loaded.current === scene) return;
    loaded.current = scene;
    const ids = new Set<string>();
    for (const e of scene.layers.objects) if (e.kind === "building") ids.add(e.configId);
    for (const id of ids) maskOf(id);
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: preload reads the scene when it runs
  useEffect(() => {
    if (ready) preload();
  }, [ready, scene]);
  return {
    tap: (x: number, y: number) => {
      // Before pick, which returns early on an actor: the first tap must still have loaded the masks.
      preload();
      const c = camera.get();
      point[0] = c.x + (x - area.w / 2) / c.zoom;
      point[1] = c.y + (y - shakeY.get() - area.h / 2) / c.zoom;
      view.zoom = c.zoom;
      // The live clock when a PlanActor registered it: the store's `t` is where the map last rendered, not where a walker is drawn.
      const now = villageRuntime.clock?.get() ?? villageRuntime.t;
      const plan = villageRuntime.plan;
      const target = pick(point, scene, plan, now, scene.layers.overlay, view);
      if (target?.kind !== "trader" && target?.kind !== "inhabitant")
        return onTap?.(target, undefined);
      feetOf(target, plan, now, scene);
      // Already walking: its next walk is now, so it does not turn.
      if (!feet.walking) faceActor(target.ownerId, point[0] >= feet.x ? 1 : -1, now, feet.until);
      // the head: the feet's box is 0.9 cell tall; screen dp relative to the map view
      anchor[0] = (feet.x - c.x) * c.zoom + area.w / 2;
      anchor[1] = (feet.y - CELL_DP * 0.9 - c.y) * c.zoom + area.h / 2 + shakeY.get();
      onTap?.(target, anchor);
    },
  };
}
