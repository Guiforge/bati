import type { BuildingId, Content } from "@/src/engine/scene/types";

export type Ranks = Readonly<Partial<Record<BuildingId, number>>>;

/** min(level, claimed ?? level) per building; a building never claimed is as derived. */
export function drawnLevels(
  levels: Readonly<Record<BuildingId, number>>,
  claimed: Ranks,
): Record<BuildingId, number> {
  return Object.fromEntries(
    Object.entries(levels).map(([id, level]) => [
      id,
      Math.min(level, claimed[id as BuildingId] ?? level),
    ]),
  ) as Record<BuildingId, number>;
}

export type ClaimInput = {
  levels: Readonly<Record<BuildingId, number>>;
  claimed: Ranks;
  bases: Ranks;
  upgrades: Readonly<Partial<Record<BuildingId, BuildingId>>>;
  content: Pick<Content, "buildingOf">;
  /** The same per-building floor as `SceneInput.gagFloor`: a kept gag is not an Evolve. */
  gagFloor?: Readonly<Partial<Record<BuildingId, number>>>;
};

type Gate = { base: number; rank: number; gag: boolean };
// shortcut: gates collected at runtime once per entry, move to a generator-emitted field when content regeneration is in scope.
const gatesOf = new WeakMap<object, Gate[]>();

const gateOf = (v: unknown, gag: ReadonlySet<unknown>): Gate | null => {
  const g = v as { base?: unknown; rank?: unknown } | null;
  return typeof g?.base === "number"
    ? { base: g.base, rank: typeof g.rank === "number" ? g.rank : 0, gag: gag.has(v) }
    : null;
};

// The `base` values of every `from`/`until` gate of a building, ladder included, with the rank they also ask and
// whether the gate is a gag beat's (the only one `gagFloor` lifts).
function collect(node: unknown, out: Gate[], gag: ReadonlySet<unknown>): Gate[] {
  if (Array.isArray(node)) for (const n of node) collect(n, out, gag);
  else if (node && typeof node === "object") {
    for (const [k, v] of Object.entries(node)) {
      const g = k === "from" || k === "until" ? gateOf(v, gag) : null;
      if (g) out.push(g);
      collect(v, out, gag);
    }
  }
  return out;
}

/** Ids waiting for a tap, in `levels` key order: ready by rank, plus rule B bases. */
export function claimableIds({
  levels,
  claimed,
  bases,
  upgrades,
  content,
  gagFloor,
}: ClaimInput): BuildingId[] {
  const drawn = drawnLevels(levels, claimed);
  return (Object.keys(levels) as BuildingId[]).filter((id) => {
    const level = levels[id];
    const rank = drawn[id];
    if (level <= 0) return false;
    if (level > rank) return true;
    const base = upgrades[id];
    if (base === undefined) return false;
    const now = levels[base] ?? 0;
    const seen = bases[id] ?? 0;
    if (now <= seen) return false; // claimBases is max-only, a lower base would never clear
    const entry = content.buildingOf(id);
    const stageAt = (b: number) =>
      entry.ladder.findLast((r) => r.from.rank <= rank && b >= (r.from.base ?? 0))?.stage;
    let gates = gatesOf.get(entry);
    if (!gates) {
      gates = collect(entry, [], new Set(entry.gag?.beats.map((b) => b.from)));
      gatesOf.set(entry, gates);
    }
    const floor = gagFloor?.[id] ?? 0;
    return (
      stageAt(now) !== stageAt(seen) ||
      gates.some(
        (g) =>
          g.rank <= rank &&
          seen < g.base &&
          g.base <= now &&
          // a kept gag is not an Evolve, from one step below its floor (as slots.ts lifts it)
          !(g.gag && g.base <= floor && seen >= floor - 1),
      )
    );
  });
}

/** The ranks to keep the gag at: 10 for each building drawn at rank 9 or more, and for each upgrade drawn at its last rank (3) over a claimed base of 9 or more. */
export function gagKeptOf({
  drawn,
  bases,
  upgrades,
}: {
  drawn: Ranks;
  bases: Ranks;
  upgrades: Readonly<Partial<Record<BuildingId, BuildingId>>>;
}): Ranks {
  return Object.fromEntries(
    Object.entries(drawn)
      .filter(([id, rank]) =>
        upgrades[id as BuildingId] === undefined
          ? rank >= 9
          : rank >= 3 && (bases[id as BuildingId] ?? 0) >= 9,
      )
      .map(([id]) => [id, 10]),
  );
}
