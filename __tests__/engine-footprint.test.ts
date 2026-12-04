/**
 * @jest-environment node
 */
import { behind, type Footprint, farCorner, overlaps } from "@/src/engine/core/footprint";
import { rngFromKey } from "@/src/engine/core/rng";

const f = (x: number, y: number, w: number, d: number): Footprint => ({
  corner: [x, y],
  size: [w, d],
});

describe("engine footprint", () => {
  test("a footprint ending where another begins along gx is behind it", () => {
    expect([behind(f(0, 0, 2, 2), f(2, 0, 1, 1)), behind(f(2, 0, 1, 1), f(0, 0, 2, 2))]).toEqual([
      true,
      false,
    ]);
  });

  test("a footprint ending where another begins along gy is behind it", () => {
    expect([behind(f(0, 0, 1, 3), f(0, 3, 1, 1)), behind(f(0, 3, 1, 1), f(0, 0, 1, 3))]).toEqual([
      true,
      false,
    ]);
  });

  test("footprints separated both ways are side by side, neither behind", () => {
    const a = f(0, 3, 1, 1);
    const b = f(3, 0, 1, 1);
    expect([behind(a, b), behind(b, a)]).toEqual([false, false]);
  });

  test("overlapping footprints are never behind each other", () => {
    expect([behind(f(0, 0, 2, 2), f(1, 1, 2, 2)), behind(f(1, 1, 2, 2), f(0, 0, 2, 2))]).toEqual([
      false,
      false,
    ]);
  });

  test("overlaps is true for a shared cell and false for touching edges", () => {
    expect([
      overlaps(f(0, 0, 2, 2), f(1, 1, 2, 2)),
      overlaps(f(0, 0, 2, 2), f(2, 0, 1, 1)),
      overlaps(f(0, 0, 3, 1), f(1, 0, 1, 1)),
    ]).toEqual([true, false, true]);
  });

  test("overlaps handles negative corners", () => {
    expect([
      overlaps(f(-3, -3, 2, 2), f(-2, -2, 1, 1)),
      overlaps(f(-3, -3, 2, 2), f(-1, -1, 1, 1)),
    ]).toEqual([true, false]);
  });

  test("farCorner is the corner plus size on both axes", () => {
    expect([farCorner(f(2, 3, 3, 1)), farCorner(f(-2, -3, 1, 1))]).toEqual([9, -3]);
  });
});

describe("engine footprint relations on seeded pairs", () => {
  const pairs = () => {
    const rng = rngFromKey("footprint-pairs");
    const int = (lo: number, n: number) => lo + Math.floor(rng() * n);
    return Array.from({ length: 3000 }, () => ({
      a: f(int(-10, 20), int(-10, 20), int(1, 4), int(1, 4)),
      b: f(int(-10, 20), int(-10, 20), int(1, 4), int(1, 4)),
    }));
  };

  test("behind is never true both ways", () => {
    expect(pairs().filter(({ a, b }) => behind(a, b) && behind(b, a))).toEqual([]);
  });

  test("overlapping pairs are never behind each other", () => {
    expect(pairs().filter(({ a, b }) => overlaps(a, b) && (behind(a, b) || behind(b, a)))).toEqual(
      [],
    );
  });

  test("overlaps is symmetric", () => {
    expect(pairs().filter(({ a, b }) => overlaps(a, b) !== overlaps(b, a))).toEqual([]);
  });

  test("a footprint overlaps itself and is not behind itself", () => {
    expect(pairs().filter(({ a }) => !overlaps(a, a) || behind(a, a))).toEqual([]);
  });
});
