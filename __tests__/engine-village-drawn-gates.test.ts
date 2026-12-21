/** @jest-environment node */
// src/village/drawn.ts claimableIds: an upgrade waits for its tap when the base it extends crosses a gate of its own
// content, and a gate that names a base but no rank asks no rank. Read on a made-up building entry.
import { type ClaimInput, claimableIds, gagKeptOf } from "@/src/village/drawn";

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

// SceneInput.gagFloor: a kept gag is not an Evolve. The upgrade's gag_10 waits for base 10; with its floor at 10 the
// gag already stands at base 9, so the step 9 to 10 changes nothing on screen, unless another gate of its own does.
describe("claimableIds, a kept gag", () => {
  const gagEntry = {
    ladder: [{ from: { rank: 1 }, stage: "rough" }],
    gag: { beats: [{ from: { rank: 3, base: 10 }, visual: "gag_10" }] },
  };
  const kept = (entry: object, gagFloor?: Record<string, number>, seen = 9): ClaimInput =>
    ({
      levels: { watch: 3, range: 10 },
      claimed: { watch: 3, range: 10 },
      bases: { watch: seen },
      upgrades: { watch: "range" },
      content: { buildingOf: () => entry },
      ...(gagFloor && { gagFloor }),
    }) as unknown as ClaimInput;

  test("no floor: the gag gate crossed at base 10 waits for its tap (as today)", () => {
    expect(claimableIds(kept(gagEntry))).toEqual(["watch"]);
    expect(claimableIds(kept(gagEntry, { range: 10 }))).toEqual(["watch"]); // another building's floor
  });

  test("a floor of 10 on the upgrade: nothing to evolve", () => {
    expect(claimableIds(kept(gagEntry, { watch: 10 }))).toEqual([]);
  });

  test("a floor keeps only the gag seen from base 9: a jump from base 5 to 10 still waits", () => {
    expect(claimableIds(kept(gagEntry, { watch: 10 }, 5))).toEqual(["watch"]);
  });

  test("a floor does not hide a change that is not the gag's: a teaser gated at base 10 still waits", () => {
    const withTeaser = { ...gagEntry, teasers: [{ from: { rank: 3, base: 10 }, visual: "t" }] };
    expect(claimableIds(kept(withTeaser, { watch: 10 }))).toEqual(["watch"]);
  });
});

describe("gagKeptOf", () => {
  // watchtower extends archery_range (db/village.ts baseOf)
  const upgrades = { watchtower: "archery_range" } as const;
  const kept = (drawn: object, bases: object = {}) =>
    gagKeptOf({ drawn, bases, upgrades } as Parameters<typeof gagKeptOf>[0]);

  test("10 for each building drawn at rank 9 or more, nothing under", () => {
    expect(kept({ forge: 9, farm: 10, well: 8, barn: 1 })).toEqual({ forge: 10, farm: 10 });
  });

  test("an upgrade drawn at rank 3 whose claimed base is 9 or more", () => {
    expect(kept({ watchtower: 3 }, { watchtower: 9 })).toEqual({ watchtower: 10 });
    expect(kept({ watchtower: 3 }, { watchtower: 10 })).toEqual({ watchtower: 10 });
  });

  test("an upgrade under rank 3, or over a claimed base under 9, or never claimed: nothing", () => {
    expect(kept({ watchtower: 2 }, { watchtower: 9 })).toEqual({});
    expect(kept({ watchtower: 3 }, { watchtower: 8 })).toEqual({});
    // the base is drawn at 9 but the hero never tapped it: the gag was not on screen
    expect(kept({ watchtower: 3, archery_range: 4 }, {})).toEqual({});
  });

  test("a claimed base on a building that is no upgrade counts for nothing", () => {
    expect(kept({ forge: 5 }, { forge: 9 })).toEqual({});
  });

  test("nobody qualifies: an empty object", () => {
    expect(kept({})).toEqual({});
  });
});
