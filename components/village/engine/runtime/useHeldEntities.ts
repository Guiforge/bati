import { useState } from "react";
import type { Entity } from "@/src/engine/scene/types";

/**
 * An entity once seen stays mounted, hidden, when a lower input drops it: `shown` is scene order,
 * then the dropped ones at the back (keys move, nothing remounts).
 */
export function useHeldEntities(entities: readonly Entity[]): {
  shown: Entity[];
  isCurrent: (id: string) => boolean;
} {
  const [held, setHeld] = useState<{
    entities: readonly Entity[];
    all: ReadonlyMap<string, Entity>;
  }>(() => ({ entities, all: new Map(entities.map((e) => [e.id, e])) }));
  let all = held.all;
  if (held.entities !== entities) {
    const next = new Map(all);
    for (const e of entities) next.set(e.id, e);
    all = next;
    setHeld({ entities, all });
  }
  const current = new Set(entities.map((e) => e.id));
  const isCurrent = (id: string) => current.has(id);
  return {
    shown: [...entities, ...[...all.values()].filter((e) => !current.has(e.id))],
    isCurrent,
  };
}
