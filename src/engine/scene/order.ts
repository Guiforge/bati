import { type DepthItem, depthOrder, filterThenInsert } from "../core/depth";
import { behind } from "../core/footprint";
import { kindDef } from "./kinds";
import type { Entity, EntityId } from "./types";

/** The objects layer, back to front: `order` filtered to the shown, the rest inserted, onTop after its target. */
export function sortObjects(entities: readonly Entity[], order?: readonly EntityId[]): Entity[] {
  const items = entities.map((entity) => ({
    id: entity.id,
    kindOrder: kindDef(entity.kind).kindOrder,
    configId: entity.configId,
    footprint: entity.footprint,
    entity,
  }));
  type Item = (typeof items)[number];
  const base = items.filter((i) => i.entity.onTop === undefined);
  let out: Item[];
  if (order) {
    const byId = new Map(base.map((i) => [i.id, i]));
    const kept = order.flatMap((id) => byId.get(id) ?? []);
    const known = new Set(order);
    out = filterThenInsert<DepthItem & Item>(
      kept,
      new Set(byId.keys()),
      base.filter((i) => !known.has(i.id)),
    );
  }
  // the generated order comes from the branch below, so its pieces are already beside their bodies
  else out = beside(depthOrder(base));
  for (const top of depthOrder(items.filter((i) => i.entity.onTop !== undefined))) {
    const target = out.findIndex((o) => o.id === top.entity.onTop);
    // No `findLastIndex`: Hermes may lack it.
    const lo = out.reduce((n, o, k) => (behind(o.footprint, top.footprint) ? k + 1 : n), 0);
    const at = Math.max(target + 1, lo);
    const front = out.slice(0, at).find((o) => behind(top.footprint, o.footprint));
    if (front) throw new Error(`${top.id} is behind ${front.id} but must be drawn after it`);
    out.splice(at, 0, top);
  }
  return out.map((i) => i.entity);
}

/**
 * Each skirt piece moved toward its own building, past every entity it has no depth relation with: a piece's
 * zero-size footprint sorts as if it stood at the building's corner, which can put it ahead of a neighbour a walker
 * crosses (G8-04, skirtPiece:well@7,14/p0 ahead of district.wall@6,14). Every behind pair stays as it was.
 */
function beside<T extends { id: string; footprint: Entity["footprint"]; entity: Entity }>(
  list: T[],
): T[] {
  const out = [...list];
  for (const p of list) {
    if (p.entity.kind !== "skirtPiece" || p.entity.owner === undefined) continue;
    let k = out.indexOf(p);
    const body = out.findIndex((i) => i.id === p.entity.owner);
    if (body < 0) continue;
    const step = body > k ? 1 : -1;
    const free = (o: T | undefined) =>
      o !== undefined &&
      o.id !== p.entity.owner &&
      !behind(p.footprint, o.footprint) &&
      !behind(o.footprint, p.footprint);
    while (free(out[k + step])) {
      out[k] = out[k + step] as T;
      k += step;
      out[k] = p;
    }
  }
  return out;
}
