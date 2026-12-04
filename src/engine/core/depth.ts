// Draw order of footprints, back to front: a topological sort of "lies behind".

import { behind, type Footprint, farCorner } from "./footprint";

/** One thing to draw: `kindOrder` comes from the kind registry, `configId` names its configuration. */
export type DepthItem = {
  readonly id: string;
  readonly kindOrder: number;
  readonly configId: string;
  readonly footprint: Footprint;
};

/** (farCorner, kindOrder, configId, gx, gy) ascending; configId by plain code-unit `<`; 0 when all equal (ids never compared). */
export function tieBreak(a: DepthItem, b: DepthItem): number {
  return (
    farCorner(a.footprint) - farCorner(b.footprint) ||
    a.kindOrder - b.kindOrder ||
    (a.configId < b.configId ? -1 : a.configId > b.configId ? 1 : 0) ||
    a.footprint.corner[0] - b.footprint.corner[0] ||
    a.footprint.corner[1] - b.footprint.corner[1]
  );
}

/** Back to front over `behind`, free items chosen by tieBreak; independent of input order except for fully equal tuples. */
export function depthOrder<T extends DepthItem>(items: readonly T[]): T[] {
  // Stable `sort` on a copy, not `toSorted`: Hermes lacks it.
  const sorted = [...items].sort(tieBreak);
  // The "lies behind" edges, counted once (n^2).
  const rest = sorted.map((item) => ({ item, count: 0, front: [] as { count: number }[] }));
  for (const a of rest)
    for (const b of rest)
      if (a !== b && behind(a.item.footprint, b.item.footprint)) {
        b.count++;
        a.front.push(b);
      }
  const order: T[] = [];
  // On a cycle (overlapping footprints) every item left competes; the first is the tie-break's.
  const pick = () =>
    rest.splice(
      Math.max(
        rest.findIndex((n) => n.count === 0),
        0,
      ),
      1,
    )[0];
  for (let next = pick(); next; next = pick()) {
    for (const n of next.front) n.count--;
    order.push(next.item);
  }
  return order;
}

/**
 * Keep the items of `order` whose id is in `shown`, in order, less those also in `inserts` (they
 * take an insert's rank instead); then insert `inserts` (taken in
 * depthOrder) each at the first rank after every item behind it. With no valid rank for an insert,
 * the result is depthOrder(shown items + inserts).
 */
export function filterThenInsert<T extends DepthItem>(
  order: readonly T[],
  shown: ReadonlySet<string>,
  inserts: readonly T[],
): T[] {
  const insertIds = new Set(inserts.map((i) => i.id));
  const kept = order.filter((i) => shown.has(i.id) && !insertIds.has(i.id));
  const out = [...kept];
  for (const ins of depthOrder(inserts)) {
    // No `findLastIndex`: Hermes may lack it.
    const lo = out.reduce((n, o, k) => (behind(o.footprint, ins.footprint) ? k + 1 : n), 0);
    if (out.slice(0, lo).some((o) => behind(ins.footprint, o.footprint)))
      return depthOrder([...kept, ...inserts]);
    out.splice(lo, 0, ins);
  }
  return out;
}
