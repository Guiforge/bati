// The village's sound, ported from iso/useSonVillage: a reaction on a coarse key of the camera tells JS
// when to read the volumes again; nothing runs at rest. The sounds come from each building's content.

import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { type SharedValue, useAnimatedReaction } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
// shortcut: the levels table and the camera key live in iso/, they move here when G8 deletes iso/.
import { cleSon, type Niveaux, SILENCE } from "@/components/village/engine/runtime/villageSound";
import type { Area, Camera } from "@/src/engine/core/camera";
import { project } from "@/src/engine/core/projection";
import type { Entity, Scene } from "@/src/engine/scene/types";
import { setVillage } from "@/src/sounds";
import { buildingOf } from "../content";

const BED = 0.35;
// SPEC: a building is never louder than this.
const MAX = 0.7;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

// From the footprint's centre on the ground, not the sprite's: a tall sprite's box sits above it.
function distance({ corner, size }: Entity["footprint"], x: number, y: number): number {
  const [cx, cy] = project([corner[0] + size[0] / 2, corner[1] + size[1] / 2]);
  return Math.hypot(cx - x, cy - y);
}

// Beds are not a building's to play; an unknown loop is ignored.
const loopKey = (loop: string): keyof Niveaux | null =>
  Object.hasOwn(SILENCE, loop) && loop !== "jour" && loop !== "nuit"
    ? (loop as keyof Niveaux)
    : null;

function levelsOf(
  scene: Scene,
  { zoom, x, y }: Camera,
  limits: { zmin: number; zmax: number },
  area: Area,
  light: "day" | "night",
): Niveaux {
  const levels: Niveaux = {
    ...SILENCE,
    jour: light === "day" ? BED : 0,
    nuit: light === "day" ? 0 : BED,
  };
  const reach = Math.hypot(area.w / 2, area.h / 2);
  // Before layout (no area) or with a fixed zoom, a 0/0 would send NaN to the player.
  if (reach === 0) return levels;
  const zoomTerm =
    limits.zmax > limits.zmin ? clamp01((zoom - limits.zmin) / (limits.zmax - limits.zmin)) : 1;
  for (const e of scene.layers.objects) {
    if (e.kind !== "building") continue;
    const near = 1 - clamp01((distance(e.footprint, x, y) * zoom) / reach);
    for (const s of buildingOf(e.configId).sounds) {
      const key = loopKey(s.loop);
      if (!key) continue;
      levels[key] = Math.max(
        levels[key],
        Math.min(MAX, s.maxVolume) * (s.byZoom ? zoomTerm : 1) * near,
      );
    }
  }
  return levels;
}

export function useVillageSound({
  scene,
  camera,
  limits,
  area,
  light,
  soundEnabled,
  focused,
  fige,
}: {
  scene: Scene;
  camera: SharedValue<Camera>;
  limits: { zmin: number; zmax: number };
  area: Area;
  light: "day" | "night";
  soundEnabled: boolean;
  focused: boolean;
  fige: boolean;
}): void {
  const [front, setFront] = useState(AppState.currentState === "active");
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => setFront(s === "active"));
    return () => sub.remove();
  }, []);
  const read = () =>
    setVillage(
      !soundEnabled || !focused || !front || fige
        ? SILENCE
        : levelsOf(scene, camera.get(), limits, area, light),
    );
  // The reaction's callback is created once; it always calls the render's `read`.
  const latest = useRef(read);
  useEffect(() => {
    latest.current = read;
  });
  // The map leaving the tree silences the village, and a re-read the reaction already queued finds nothing to play.
  useEffect(
    () => () => {
      latest.current = () => setVillage(SILENCE);
      setVillage(SILENCE);
    },
    [],
  );
  // Named `relire`: iso-worklets allows only known names as scheduleOnRN targets.
  const relire = () => latest.current();

  // biome-ignore lint/correctness/useExhaustiveDependencies: `read` is called through `latest`
  useEffect(relire, [
    scene,
    limits.zmin,
    limits.zmax,
    area.w,
    area.h,
    light,
    soundEnabled,
    focused,
    front,
    fige,
  ]);
  useAnimatedReaction(
    () => {
      const c = camera.get();
      return cleSon(c.zoom, c.x, c.y);
    },
    (key, before) => {
      if (before !== null && key !== before) scheduleOnRN(relire);
    },
  );
}
