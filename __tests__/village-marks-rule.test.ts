// G8L-90: the rules of the rank marks: who wears the opening's roof coins, a coin's colour on any ladder; G8L-93: its
// figure, and the paintings a coin keeps off.
import { bestOf } from "@/components/village/training";
import {
  coinFigure,
  coinTickPaths,
  coinTicks,
  markOf,
  numeralSize,
  PLAQUE,
  paintedAt,
  ticksReach,
  ticksShown,
} from "@/src/engine/scene/overlay";
import { diamondPose } from "@/src/engine/scene/poses";
import type { Entity } from "@/src/engine/scene/types";

describe("bestOf, the roof coins' order", () => {
  test("higher rank first, then the fixed order: trained buildings before starters", () => {
    expect(
      bestOf({ tent: 5, druid_grove: 5, windmill: 5, farm: 6, quarry: 4 }).slice(0, 3),
    ).toEqual(["farm", "windmill", "druid_grove"]);
  });

  test("only ten-rank buildings once three stand, every ladder before that (level 1)", () => {
    expect(bestOf({ fountain: 3, heroes_hall: 5, tent: 2, farm: 2, well: 2 })).toEqual([
      "well",
      "farm",
      "tent",
    ]);
    // two ten-rank buildings: the deeds fill in, deeds before starters
    expect(bestOf({ heroes_hall: 1, tent: 1, training_dummy: 1 })).toEqual([
      "heroes_hall",
      "tent",
      "training_dummy",
    ]);
  });

  test("a building held last keeps its coin while it is still tied for third", () => {
    // quarry comes before windmill in the fixed order, yet the windmill was shown and is still tied
    const ranks = { well: 7, farm: 7, quarry: 6, windmill: 6 };
    expect(bestOf(ranks).slice(0, 3)).toEqual(["well", "farm", "quarry"]);
    expect(bestOf(ranks, ["windmill", "well", "farm"]).slice(0, 3)).toEqual([
      "well",
      "farm",
      "windmill",
    ]);
    // overtaken, it gives way
    expect(bestOf({ ...ranks, quarry: 7 }, ["windmill", "well", "farm"]).slice(0, 3)).toEqual([
      "well",
      "farm",
      "quarry",
    ]);
  });

  test("the heart and the unbuilt wear none", () => {
    expect(bestOf({ campfire: 9, tent: 1, forge: 0 })).toEqual(["tent"]);
  });
});

describe("markOf, one colour rule for every ladder", () => {
  test.each([
    // [rank, gold from, ceiling, gold, laurel]: owner 2026-11-28, the laurel at 10 of 10 only; a completed short ladder
    // and 9 of 10 are plain gold
    [8, 9, 10, false, false],
    [9, 9, 10, true, false],
    [10, 9, 10, true, true],
    [4, 5, 5, false, false],
    [5, 5, 5, true, false],
    [2, 3, 3, false, false],
    [3, 3, 3, true, false],
  ])("rank %i, last painting from %i, ceiling %i", (rank, goldFrom, ceiling, gold, top) => {
    expect(markOf(rank, goldFrom, ceiling)).toEqual({
      rank,
      gold,
      top,
      ...(ceiling < 10 && { of: ceiling }),
    });
  });

  test("every coin says its bare rank at numeralSize (owner, 2026-11-28: no fraction)", () => {
    const d = 18;
    expect(coinFigure(markOf(2, 3, 3), d)).toEqual({ text: "2", size: numeralSize(2, d) });
    expect(coinFigure(markOf(5, 5, 5), d)).toEqual({ text: "5", size: numeralSize(5, d) });
    expect(coinFigure(markOf(9, 9, 10), d)).toEqual({ text: "9", size: numeralSize(9, d) });
  });

  test("a short ladder's length is ticks on an arc under the coin, filled up to the rank, left to right; none on ten ranks", () => {
    const d = 18;
    expect(coinTicks(markOf(2, 3, 3), d).map((t) => t.filled)).toEqual([true, true, false]);
    expect(coinTicks(markOf(5, 5, 5), d).map((t) => t.filled)).toEqual([
      true,
      true,
      true,
      true,
      true,
    ]);
    expect(coinTicks(markOf(9, 9, 10), d)).toEqual([]);
    const t = coinTicks(markOf(2, 3, 3), d);
    // below the coin's middle, and each tick clear of the rim (with its dark halo) by a visible gap
    expect(t.every((k) => k.y > d / 2)).toBe(true);
    for (const k of coinTicks(markOf(1, 5, 5), d)) {
      const rim = d / 2;
      expect(Math.hypot(k.x - d / 2, k.y - d / 2) - k.r * 1.4).toBeGreaterThan(rim + 0.1 * d);
    }
    // the middle tick of an odd ladder is straight under the numeral, below the disc
    expect(t[1]?.x).toBeCloseTo(d / 2, 2);
    expect(t[1]?.y).toBeGreaterThan(d);
    // filled from the left end of the arc, hollow ones at the right
    expect(t.map((k) => k.x)).toEqual([...t.map((k) => k.x)].sort((p, q) => p - q));
    expect([t[0]?.filled, t[1]?.filled, t[2]?.filled]).toEqual([true, true, false]);
    expect(coinTickPaths(markOf(5, 5, 5), d).hollow).toBe("");
    expect(coinTickPaths(markOf(2, 3, 3), d).hollow).not.toBe("");
    expect(coinTickPaths(markOf(9, 9, 10), d).halo).toBe("");
    expect(ticksReach(d)).toBeGreaterThan(Math.max(...t.map((k) => k.y)));
  });

  test("a coin drawn under PLAQUE.ticks.min dp drops its ticks; the walk's pinch keeps them", () => {
    // the smallest coin the opening shows (level 8 to 12: opening 0.69, full at 1.12 of it) and a pinch's (zoom 1.15)
    expect(ticksShown(PLAQUE.d * 0.69 * 1.12)).toBe(false);
    expect(ticksShown(PLAQUE.d * 1.15)).toBe(true);
    expect(ticksShown(PLAQUE.ticks.min)).toBe(true);
  });
});

describe("paintedAt, what a rank coin keeps off (G8L-93)", () => {
  // a wall stretch on cell (0, 0) whose art rises 40 dp above its diamond's top
  const footprint = { corner: [0, 0], size: [1, 1] } as const;
  const d = diamondPose(footprint);
  const wall = {
    id: "wall:castle_wall@0,0",
    kind: "wall",
    footprint,
    pose: { x: d.x, y: d.y - 40, w: d.w, h: d.h + 40 },
    configId: "castle_wall",
    slot: [{ part: "body", visual: "grand_run_gx" }],
    traits: {},
  } as unknown as Entity;
  const [cx, cy] = [d.x + d.w / 2, d.y + d.h / 2];

  test("a wall stretch is its cell swept up to its art's top", () => {
    expect(paintedAt([wall], undefined, cx, cy)).toBe(true);
    expect(paintedAt([wall], undefined, cx, d.y - 30)).toBe(true);
    expect(paintedAt([wall], undefined, cx, d.y - 45)).toBe(false);
    // below the diamond's front corner, and off its side
    expect(paintedAt([wall], undefined, cx, d.y + d.h + 2)).toBe(false);
    expect(paintedAt([wall], undefined, d.x - 2, cy)).toBe(false);
  });

  test("a building without a stage mask covers nothing", () => {
    expect(paintedAt([{ ...wall, kind: "building" } as Entity], undefined, cx, cy)).toBe(false);
  });
});
