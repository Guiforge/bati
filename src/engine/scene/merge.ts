import { behind, type Footprint, farCorner, overlaps } from "../core/footprint";
import type { Entity, EntityId } from "./types";

export type ActorFootprint = {
  id: EntityId;
  rankRule: "perSegment" | "fixedSlot";
  /** A fixedSlot actor's is its home box, constant across its segments. */
  footprint: Footprint;
  partner?: EntityId;
};
export type ActorRank = { id: EntityId; rank: number };

/** [lo, hi] of `f` in the order: right after the last footprint behind it (or under it), to the first it is behind. */
function rankRange(
  order: readonly Pick<Entity, "id" | "footprint">[],
  f: Footprint,
  under: boolean,
): [number, number] {
  let lo = 0;
  let hi = order.length;
  for (let k = order.length - 1; k >= 0; k--) {
    const e = order[k];
    if (e && (behind(e.footprint, f) || (under && overlaps(e.footprint, f))) && lo === 0)
      lo = k + 1;
    if (e && behind(f, e.footprint)) hi = k;
  }
  return [lo, hi];
}

const box = (a: Footprint, b: Footprint): Footprint => {
  const x = Math.min(a.corner[0], b.corner[0]);
  const y = Math.min(a.corner[1], b.corner[1]);
  return {
    corner: [x, y],
    size: [
      Math.max(a.corner[0] + a.size[0], b.corner[0] + b.size[0]) - x,
      Math.max(a.corner[1] + a.size[1], b.corner[1] + b.size[1]) - y,
    ],
  };
};

const byId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Rank r = draw after staticOrder[r-1], before staticOrder[r]. */
export function mergeRanks(
  staticOrder: readonly Pick<Entity, "id" | "footprint">[],
  actors: readonly ActorFootprint[],
): ActorRank[] {
  const known = new Map(actors.map((a) => [a.id, a]));
  // A talking pair is one unit (its box); the unit is keyed by its smaller id.
  const units = actors.flatMap((a) => {
    const found = a.partner === undefined ? undefined : known.get(a.partner);
    // A link counts only when it goes both ways.
    const partner = found?.partner === a.id ? found : undefined;
    if (partner && byId(partner.id, a.id) < 0) return [];
    const members = (partner ? [a, partner] : [a]).sort(
      (x, y) => farCorner(x.footprint) - farCorner(y.footprint) || byId(x.id, y.id),
    );
    const fixed = a.rankRule === "fixedSlot" && (!partner || partner.rankRule === "fixedSlot");
    const footprint = partner ? box(a.footprint, partner.footprint) : a.footprint;
    return [{ id: a.id, members, fixed, footprint, rank: 0 }];
  });
  // A unit lies behind another when any of its members lies behind any of the other's.
  const before = units.map((x) =>
    units.map((y) =>
      x.members.some((m) => y.members.some((n) => behind(m.footprint, n.footprint))),
    ),
  );
  const near = (a: (typeof units)[number], b: (typeof units)[number]) =>
    farCorner(a.footprint) - farCorner(b.footprint) || byId(a.id, b.id);
  // Ranks: fixed slots first, so a walker never pushes one; each group topological, ties by far corner then id.
  const topo: typeof units = [];
  for (const fixed of [true, false]) {
    const rest = units.filter((u) => u.fixed === fixed).sort(near);
    while (rest.length > 0) {
      const free = rest.findIndex(
        (u) => !rest.some((o) => o !== u && before[units.indexOf(o)]?.[units.indexOf(u)]),
      );
      topo.push(...rest.splice(Math.max(free, 0), 1));
    }
  }
  const placed: typeof units = [];
  for (const u of topo) {
    u.rank = rankRange(staticOrder, u.footprint, true)[0];
    for (const p of placed)
      if (before[units.indexOf(p)]?.[units.indexOf(u)]) u.rank = Math.max(u.rank, p.rank);
    placed.push(u);
  }
  // Listing: by rank, then topological over the units of the same rank (fixed and walkers together).
  const rest = [...units].sort((a, b) => a.rank - b.rank || near(a, b));
  const out: ActorRank[] = [];
  while (rest.length > 0) {
    const free = rest.findIndex(
      (u) =>
        !rest.some(
          (o) => o !== u && o.rank === u.rank && before[units.indexOf(o)]?.[units.indexOf(u)],
        ),
    );
    const [u] = rest.splice(Math.max(free, 0), 1);
    if (u) out.push(...u.members.map(({ id }) => ({ id, rank: u.rank })));
  }
  return out;
}

/** Whether `rank` lies in [lo, hi] of the loop's footprint (a fixedSlot actor's is its home box, constant across segments). */
export function slotFits(
  staticOrder: readonly Pick<Entity, "id" | "footprint">[],
  rank: number,
  loop: Footprint,
): boolean {
  const [lo, hi] = rankRange(staticOrder, loop, true);
  return lo <= rank && rank <= hi;
}
