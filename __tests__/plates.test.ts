import assert from "node:assert/strict";
import { calculatePlates, DEFAULT_BAR_WEIGHT, KG_PLATES, LB_PLATES, platesFor } from "@/src/plates";

describe("platesFor", () => {
  it("hands back the standard set for each unit", () => {
    assert.deepEqual(platesFor("kg"), KG_PLATES);
    assert.deepEqual(platesFor("lb"), LB_PLATES);
    assert.equal(DEFAULT_BAR_WEIGHT.kg, 20);
    assert.equal(DEFAULT_BAR_WEIGHT.lb, 45);
  });
});

describe("calculatePlates", () => {
  it("loads 100 kg on a 20 kg bar as 25 + 15 a side", () => {
    const result = calculatePlates(100, 20, "kg");
    assert.ok(result);
    assert.deepEqual(result.plates, [
      { weight: 25, count: 1 },
      { weight: 15, count: 1 },
    ]);
    assert.equal(result.perSide, 40);
    assert.equal(result.achievableTotal, 100);
    assert.equal(result.remainder, 0);
  });

  it("loads 60 kg as a single 20 a side", () => {
    const result = calculatePlates(60, 20, "kg");
    assert.ok(result);
    assert.deepEqual(result.plates, [{ weight: 20, count: 1 }]);
    assert.equal(result.achievableTotal, 60);
    assert.equal(result.remainder, 0);
  });

  it("uses the smallest plate for 102.5 kg", () => {
    const result = calculatePlates(102.5, 20, "kg");
    assert.ok(result);
    assert.deepEqual(result.plates, [
      { weight: 25, count: 1 },
      { weight: 15, count: 1 },
      { weight: 1.25, count: 1 },
    ]);
    assert.equal(result.perSide, 41.25);
    assert.equal(result.achievableTotal, 102.5);
    assert.equal(result.remainder, 0);
  });

  it("rounds 101 kg down to the closest load the plates can make", () => {
    const result = calculatePlates(101, 20, "kg");
    assert.ok(result);
    assert.equal(result.achievableTotal, 100);
    assert.equal(result.perSide, 40);
    assert.equal(result.remainder, 1);
  });

  it("loads 140 lb on a 45 lb bar as 45 + 2.5 a side", () => {
    const result = calculatePlates(140, 45, "lb");
    assert.ok(result);
    assert.deepEqual(result.plates, [
      { weight: 45, count: 1 },
      { weight: 2.5, count: 1 },
    ]);
    assert.equal(result.perSide, 47.5);
    assert.equal(result.achievableTotal, 140);
    assert.equal(result.remainder, 0);
  });

  it("loads 100 lb as 25 + 2.5 a side", () => {
    const result = calculatePlates(100, 45, "lb");
    assert.ok(result);
    assert.deepEqual(result.plates, [
      { weight: 25, count: 1 },
      { weight: 2.5, count: 1 },
    ]);
    assert.equal(result.achievableTotal, 100);
    assert.equal(result.remainder, 0);
  });

  it("rounds 102 lb down by the smallest plate step", () => {
    const result = calculatePlates(102, 45, "lb");
    assert.ok(result);
    assert.equal(result.achievableTotal, 100);
    assert.equal(result.remainder, 2);
  });

  it("loads a barless total as plates alone", () => {
    const result = calculatePlates(50, 0, "kg");
    assert.ok(result);
    assert.deepEqual(result.plates, [{ weight: 25, count: 1 }]);
    assert.equal(result.achievableTotal, 50);
  });

  it("refuses a load the bar alone already meets", () => {
    assert.equal(calculatePlates(20, 20, "kg"), null);
    assert.equal(calculatePlates(15, 20, "kg"), null);
  });

  it("refuses a load or bar that is not a usable number", () => {
    assert.equal(calculatePlates(0, 20, "kg"), null);
    assert.equal(calculatePlates(-10, 20, "kg"), null);
    assert.equal(calculatePlates(Number.NaN, 20, "kg"), null);
    assert.equal(calculatePlates(100, -5, "kg"), null);
    assert.equal(calculatePlates(100, Number.NaN, "kg"), null);
  });

  it("never leaves a float artefact in the remainder", () => {
    const result = calculatePlates(62.5, 20, "kg");
    assert.ok(result);
    assert.equal(result.achievableTotal, 62.5);
    assert.equal(result.remainder, 0);
  });
});
