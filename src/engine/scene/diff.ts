import { LAYERS } from "./kinds";
import type { EntityId, Scene } from "./types";

export function diffScenes(
  a: Scene,
  b: Scene,
): { added: EntityId[]; removed: EntityId[]; restaged: EntityId[] } {
  const slots = (s: Scene) =>
    new Map(LAYERS.flatMap((l) => s.layers[l].map((e) => [e.id, JSON.stringify(e.slot)] as const)));
  const [sa, sb] = [slots(a), slots(b)];
  const ids = (m: Map<EntityId, string>, keep: (id: EntityId, v: string) => boolean) =>
    [...m]
      .filter(([id, v]) => keep(id, v))
      .map(([id]) => id)
      .sort();
  return {
    added: ids(sb, (id) => !sa.has(id)),
    removed: ids(sa, (id) => !sb.has(id)),
    restaged: ids(sb, (id, v) => sa.has(id) && sa.get(id) !== v),
  };
}
