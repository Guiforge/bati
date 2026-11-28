/**
 * @jest-environment node
 */
import assert from "node:assert/strict";
import { rngFromKey } from "@/src/engine/core/rng";
import {
  type Blocks,
  blocksAt,
  buildOccupancy,
  canCross,
  canStop,
} from "@/src/engine/nav/occupancy";

const entries = [
  { footprint: { corner: [-1, -1], size: [2, 2] }, blocks: "stop" },
  { footprint: { corner: [0, 0], size: [2, 1] }, blocks: "cross" },
  { footprint: { corner: [3, 2], size: [1, 1] }, blocks: "none" },
] as const;

describe("engine occupancy", () => {
  test("each footprint writes its blocks on its cells, cross beating stop", () => {
    const g = buildOccupancy([-2, -2], [8, 8], entries);
    expect(
      [
        [-1, -1],
        [-1, 0],
        [0, 0],
        [1, 0],
        [0, -1],
        [1, 1],
        [3, 2],
        [-2, -2],
      ].map(([x, y]) => blocksAt(g, [x ?? 0, y ?? 0])),
    ).toEqual(["stop", "stop", "cross", "cross", "stop", "none", "none", "none"]);
  });

  test("canStop is false on stop and cross, canCross is false on cross only", () => {
    const g = buildOccupancy([-2, -2], [8, 8], entries);
    expect([
      canStop(g, [-1, -1]),
      canCross(g, [-1, -1]),
      canStop(g, [0, 0]),
      canCross(g, [0, 0]),
      canStop(g, [5, 5]),
      canCross(g, [5, 5]),
    ]).toEqual([false, true, false, false, true, true]);
  });

  test("a cell outside the grid blocks as cross", () => {
    const g = buildOccupancy([0, 0], [2, 2], []);
    expect([blocksAt(g, [2, 0]), blocksAt(g, [-1, 0]), canCross(g, [0, 5])]).toEqual([
      "cross",
      "cross",
      false,
    ]);
  });

  test("a footprint partly outside the grid writes only its inside cells", () => {
    const g = buildOccupancy(
      [0, 0],
      [2, 2],
      [{ footprint: { corner: [1, 1], size: [3, 3] }, blocks: "cross" }],
    );
    expect(Array.from(g.data)).toEqual([0, 0, 0, 2]);
  });
});

test.each([
  ["corner", { corner: [0.5, 0], size: [1, 1] }],
  ["size", { corner: [0, 0], size: [1.5, 1] }],
] as const)("buildOccupancy throws on a non-integer footprint %s", (_n, footprint) => {
  expect(() => buildOccupancy([0, 0], [4, 4], [{ footprint, blocks: "stop" }])).toThrow();
});

type Entry = { footprint: { corner: [number, number]; size: [number, number] }; blocks: Blocks };

const KINDS: Blocks[] = ["none", "stop", "cross"];
const RANK = { none: 0, stop: 1, cross: 2 } as const;
const OX = -3;
const OY = -2;
const W = 8;
const H = 6;

function randomEntries(rng: () => number): Entry[] {
  const pick = (n: number, lo: number) => lo + Math.floor(rng() * n);
  return Array.from({ length: pick(8, 8) }, () => ({
    footprint: {
      corner: [pick(11, -5), pick(9, -4)],
      size: [pick(3, 1), pick(3, 1)],
    },
    blocks: KINDS[pick(3, 0)] ?? "none",
  }));
}

function covering(list: Entry[], x: number, y: number): Blocks[] {
  return list
    .filter(
      ({ footprint: f }) =>
        x >= f.corner[0] &&
        x < f.corner[0] + f.size[0] &&
        y >= f.corner[1] &&
        y < f.corner[1] + f.size[1],
    )
    .map((e) => e.blocks);
}

/** Per in-grid cell, the kinds of footprint covering it. */
function overlapCounts(list: Entry[]) {
  const c = { "stop+cross": 0, "none+stop": 0, "none+cross": 0 };
  for (let y = OY; y < OY + H; y++)
    for (let x = OX; x < OX + W; x++) {
      const k = new Set(covering(list, x, y));
      c["stop+cross"] += Number(k.has("stop") && k.has("cross"));
      c["none+stop"] += Number(k.has("none") && k.has("stop"));
      c["none+cross"] += Number(k.has("none") && k.has("cross"));
    }
  return c;
}

function cellFaults(list: Entry[], g: ReturnType<typeof buildOccupancy>): string[] {
  const faults: string[] = [];
  for (let y = OY - 2; y < OY + H + 2; y++)
    for (let x = OX - 2; x < OX + W + 2; x++) {
      const inside = x >= OX && x < OX + W && y >= OY && y < OY + H;
      const strongest = covering(list, x, y).reduce<Blocks>(
        (a, k) => (RANK[k] > RANK[a] ? k : a),
        "none",
      );
      const at = blocksAt(g, [x, y]);
      const want = inside ? strongest : "cross";
      const got = [at, canStop(g, [x, y]), canCross(g, [x, y])];
      const exp = [want, want === "none", want !== "cross"];
      if (got.join() !== exp.join()) faults.push(`${x},${y} got ${got} want ${exp}`);
    }
  return faults;
}

describe("engine occupancy properties on seeded footprints", () => {
  const SEEDS = [1, 2, 3, 4, 5, 6];
  const lists = SEEDS.map((seed) => randomEntries(rngFromKey(`occ-${seed}`)));

  test.each(SEEDS.map((seed, i) => [seed, lists[i]] as const))(
    "seed %i: cells hold the strongest covering footprint",
    (_seed, list) => {
      assert(list);
      const g = buildOccupancy([OX, OY], [W, H], list);
      const reversed = buildOccupancy([OX, OY], [W, H], [...list].reverse());
      expect(Array.from(reversed.data)).toEqual(Array.from(g.data));
      expect(cellFaults(list, g)).toEqual([]);
    },
  );

  test("the seeds overlap every pair of kinds on in-grid cells", () => {
    const total = { "stop+cross": 0, "none+stop": 0, "none+cross": 0 };
    for (const list of lists)
      for (const [k, n] of Object.entries(overlapCounts(list))) total[k as keyof typeof total] += n;
    // Names the pair of kinds the seeds stopped overlapping, if any.
    expect(Object.entries(total).filter(([, n]) => n === 0)).toEqual([]);
  });
});
