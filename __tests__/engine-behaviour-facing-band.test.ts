/** @jest-environment node */
// behaviour/facing.ts (which way a standing figure looks) and behaviour/band.ts (a config's byBand block and weights).

import * as content from "@/content/village/generated/index.node";
import { inBand, unequal, weightOf } from "@/src/engine/behaviour/band";
import { mirroredFor, sideOfInterest, twinsAt } from "@/src/engine/behaviour/facing";
import type { Cell } from "@/src/engine/core/grid";
import type { BuildingId, Content } from "@/src/engine/scene/types";

const c = content as unknown as Content;
const standing = Object.keys(content.mapAt(12).layout.steps) as BuildingId[];
// far off the map: on no place, so only a partner can give it something to look at
const lone: Cell = [-200, -200];

describe("sideOfInterest", () => {
  test("a cell on no place with nobody near looks straight ahead", () => {
    expect(sideOfInterest(c, 12, standing, lone)).toBe(0);
  });

  test("on no place, it looks at a partner within two cells: -gx is screen left, -gy screen right", () => {
    expect(sideOfInterest(c, 12, standing, lone, [[lone[0] - 2, lone[1]]])).toBe(-1);
    expect(sideOfInterest(c, 12, standing, lone, [[lone[0], lone[1] - 2]])).toBe(1);
    // straight above on screen: no side
    expect(sideOfInterest(c, 12, standing, lone, [[lone[0] - 1, lone[1] - 1]])).toBe(0);
  });

  test("a partner three cells off, or on the figure's own cell, is nobody", () => {
    expect(sideOfInterest(c, 12, standing, lone, [[lone[0] - 3, lone[1]]])).toBe(0);
    expect(sideOfInterest(c, 12, standing, lone, [lone])).toBe(0);
  });

  test("on the shipped village every place cell gives a side in -1, 0, 1, and some look each way", () => {
    const cells = Object.values(
      content.mapAt(12).places.cells as Record<string, { cells: number[][]; from: number }>,
    ).flatMap((p) => p.cells as unknown as Cell[]);
    const sides = new Set(cells.map((cell) => sideOfInterest(c, 12, standing, cell)));
    expect([...sides].every((s) => s === -1 || s === 0 || s === 1)).toBe(true);
    expect(sides.has(-1) && sides.has(1)).toBe(true);
  });
});

describe("mirroredFor", () => {
  test("a right-facing sheet mirrors to look left, a left-facing one to look right", () => {
    expect(mirroredFor(-1, {})).toBe(true);
    expect(mirroredFor(1, {})).toBe(false);
    expect(mirroredFor(1, { faces: "left" })).toBe(true);
    expect(mirroredFor(-1, { faces: "left" })).toBe(false);
  });

  test("never ahead, never a sheet that may not be mirrored", () => {
    expect(mirroredFor(0, {})).toBe(false);
    expect(mirroredFor(-1, { mirror: false })).toBe(false);
  });
});

test("twinsAt: within three cells on either axis", () => {
  expect(twinsAt([0, 0], [3, -3])).toBe(true);
  expect(twinsAt([0, 0], [4, 0])).toBe(false);
});

describe("band", () => {
  test("inBand reads the band's entry, undefined with no band, block or entry", () => {
    expect(inBand({ dusk: 2 }, "dusk")).toBe(2);
    expect(inBand({ dusk: 2 }, "day")).toBeUndefined();
    expect(inBand({ dusk: 2 }, undefined)).toBeUndefined();
    expect(inBand(undefined, "dusk")).toBeUndefined();
  });

  test("weightOf is 1 when the table or the key is absent", () => {
    expect(weightOf({ a: 3 }, "a")).toBe(3);
    expect(weightOf({ a: 3 }, "b")).toBe(1);
    expect(weightOf(undefined, "a")).toBe(1);
  });

  test("unequal: equal weights, whatever their value, are none", () => {
    expect(unequal(["a", "b"], { a: 2, b: 2 })).toBe(false);
    expect(unequal(["a", "b"], {})).toBe(false);
    expect(unequal(["a", "b"], { a: 2 })).toBe(true);
  });
});
