import type { Scene, SceneInput } from "@/src/engine/scene/types";
import { KIND_VIEWS } from "../kinds";
import { useHeldEntities } from "../runtime/useHeldEntities";

/** Trees once seen stay mounted, hidden, as the level rises (as Objects does); the flag off draws nothing. */
export function PaintedForest({
  scene,
  input,
  light,
}: {
  scene: Scene;
  input: SceneInput;
  light: "day" | "night";
}) {
  const { shown, isCurrent } = useHeldEntities(scene.layers.paintedForest);
  if (!input.layers.paintedForest) return null;
  return shown.map((e) => {
    const View = KIND_VIEWS[e.kind];
    return <View key={e.id} entity={e} light={light} hidden={!isCurrent(e.id)} />;
  });
}
