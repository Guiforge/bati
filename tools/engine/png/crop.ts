// Scene to PNG: the canvas of one entity, its pose and its slot parts.
import type { Content, Entity, Scene } from "@/src/engine/scene/types";
import { partRefs } from "./resolve";

/** The scene with its bounds cut to the union of the entity's pose and its slot-part boxes, or null when it is not in the scene. */
export function cropTo(
  scene: Scene,
  id: string,
  light: "day" | "night",
  content: Content,
): Scene | null {
  const found: Entity | undefined = Object.values(scene.layers)
    .flat()
    .find((e) => e.id === id);
  if (!found) return null;
  const boxes = [found.pose, ...partRefs(found, light, content).map((p) => p.box)];
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const w = Math.max(...boxes.map((b) => b.x + b.w)) - x;
  const h = Math.max(...boxes.map((b) => b.y + b.h)) - y;
  return { ...scene, bounds: { x, y, w, h } };
}
