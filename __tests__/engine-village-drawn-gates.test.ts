/** @jest-environment node */
// src/village/drawn.ts claimableIds: an upgrade waits for its tap when the base it extends crosses a gate of its own
// content, and a gate that names a base but no rank asks no rank. Read on a made-up building entry.
import { type ClaimInput, claimableIds } from "@/src/village/drawn";

const entry = {
  ladder: [{ from: { rank: 1 }, stage: "rough" }],
  // a gate with a base and no rank, nested where the content puts its effects
  effects: [{ from: { base: 5 } }],
};
const input = (base: number, seen: number): ClaimInput =>
  ({
    levels: { watch: 3, range: base },
    claimed: { watch: 3, range: base },
    bases: { watch: seen },
    upgrades: { watch: "range" },
    content: { buildingOf: () => entry },
  }) as unknown as ClaimInput;

describe("claimableIds, a gate without a rank", () => {
  test("waits once the base crosses the gate's base, with the stage unchanged", () => {
    expect(claimableIds(input(6, 4))).toEqual(["watch"]);
  });

  test("an upgrade never claimed (no entry in the bases) counts from base 0", () => {
    expect(claimableIds({ ...input(6, 0), bases: {} })).toEqual(["watch"]);
    expect(claimableIds({ ...input(0, 0), bases: {} })).toEqual([]);
  });

  test("waits for nothing while the base stays on one side of the gate", () => {
    expect(claimableIds(input(4, 1))).toEqual([]);
    expect(claimableIds(input(7, 6))).toEqual([]);
  });
});
