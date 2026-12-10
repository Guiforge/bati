import { estimateOneRepMax, weightForReps } from "../src/oneRepMax";

/**
 * Epley, checked against the arithmetic rather than the name: 100 kg for 5 is
 * 100 x (1 + 5/30), which is 116.67, not Brzycki's 112.5 and not Lombardi's 117.46,
 * so a different formula fails these tests.
 */
describe("estimateOneRepMax", () => {
  test("100 kg for 5 reps", () => {
    expect(estimateOneRepMax(100, 5)).toBeCloseTo(116.67, 1);
  });

  test("225 lb for 3 reps", () => {
    expect(estimateOneRepMax(225, 3)).toBeCloseTo(247.5, 6);
  });

  test("one rep at a weight is that weight", () => {
    expect(estimateOneRepMax(100, 1)).toBe(100);
  });

  test("ten reps", () => {
    expect(estimateOneRepMax(100, 10)).toBeCloseTo(133.33, 1);
  });

  test("refuses a load that is not a positive number", () => {
    expect(estimateOneRepMax(0, 5)).toBeNull();
    expect(estimateOneRepMax(-100, 5)).toBeNull();
    expect(estimateOneRepMax(Number.NaN, 5)).toBeNull();
    expect(estimateOneRepMax(Number.POSITIVE_INFINITY, 5)).toBeNull();
  });

  test("refuses a rep count that is not a whole number of at least one", () => {
    expect(estimateOneRepMax(100, 0)).toBeNull();
    expect(estimateOneRepMax(100, -3)).toBeNull();
    expect(estimateOneRepMax(100, 5.5)).toBeNull();
    expect(estimateOneRepMax(100, Number.NaN)).toBeNull();
  });
});

describe("weightForReps", () => {
  test("the inverse of the estimate", () => {
    expect(weightForReps(247.5, 3)).toBeCloseTo(225, 6);
    expect(weightForReps(100, 1)).toBe(100);
  });

  test("round-trips the estimate", () => {
    const max = estimateOneRepMax(100, 5);
    expect(max).not.toBeNull();
    expect(weightForReps(max as number, 5)).toBeCloseTo(100, 6);
  });

  test("refuses the same inputs the estimate refuses", () => {
    expect(weightForReps(0, 5)).toBeNull();
    expect(weightForReps(-100, 5)).toBeNull();
    expect(weightForReps(Number.NaN, 5)).toBeNull();
    expect(weightForReps(100, 0)).toBeNull();
    expect(weightForReps(100, 2.5)).toBeNull();
  });
});
