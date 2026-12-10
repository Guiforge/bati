import assert from "node:assert/strict";
import {
  calculateWarmupSets,
  roundToWarmupStep,
  WARMUP_RAMP,
  warmupStepFor,
} from "@/src/warmupSets";

describe("WARMUP_RAMP", () => {
  it("is the stated rule: 40 x 8, 60 x 5, 80 x 3", () => {
    assert.deepEqual(WARMUP_RAMP, [
      { percent: 40, reps: 8 },
      { percent: 60, reps: 5 },
      { percent: 80, reps: 3 },
    ]);
  });

  it("steps to the smallest plate a side, doubled", () => {
    assert.equal(warmupStepFor("kg"), 2.5);
    assert.equal(warmupStepFor("lb"), 5);
  });
});

describe("roundToWarmupStep", () => {
  it("rounds to the nearest 2.5 kg", () => {
    assert.equal(roundToWarmupStep(41, "kg"), 40);
    assert.equal(roundToWarmupStep(41.3, "kg"), 42.5);
    assert.equal(roundToWarmupStep(61.5, "kg"), 62.5);
  });

  it("rounds to the nearest 5 lb", () => {
    assert.equal(roundToWarmupStep(92, "lb"), 90);
    assert.equal(roundToWarmupStep(93, "lb"), 95);
  });
});

describe("calculateWarmupSets", () => {
  it("ramps 100 kg on a 20 kg bar as 40, 60 and 80 kg", () => {
    const sets = calculateWarmupSets(100, 20, "kg");
    assert.ok(sets);
    assert.deepEqual(
      sets.map((s) => ({ percent: s.percent, reps: s.reps, weight: s.weight })),
      [
        { percent: 40, reps: 8, weight: 40 },
        { percent: 60, reps: 5, weight: 60 },
        { percent: 80, reps: 3, weight: 80 },
      ],
    );
    assert.deepEqual(sets[0]?.plates, [{ weight: 10, count: 1 }]);
    assert.deepEqual(sets[1]?.plates, [{ weight: 20, count: 1 }]);
    assert.deepEqual(sets[2]?.plates, [
      { weight: 25, count: 1 },
      { weight: 5, count: 1 },
    ]);
    assert.ok(sets.every((s) => !s.barOnly));
  });

  it("rounds each share to the nearest load the plates can make", () => {
    // 40% of 102.5 is 41, 60% is 61.5, 80% is 82: the middle share rounds up to 62.5,
    // which truncation to the step below would have read as 60.
    const sets = calculateWarmupSets(102.5, 20, "kg");
    assert.ok(sets);
    assert.deepEqual(
      sets.map((s) => s.weight),
      [40, 62.5, 82.5],
    );
    assert.deepEqual(sets[1]?.plates, [
      { weight: 20, count: 1 },
      { weight: 1.25, count: 1 },
    ]);
  });

  it("ramps 225 lb on a 45 lb bar", () => {
    const sets = calculateWarmupSets(225, 45, "lb");
    assert.ok(sets);
    assert.deepEqual(
      sets.map((s) => s.weight),
      [90, 135, 180],
    );
    assert.deepEqual(sets[0]?.plates, [
      { weight: 10, count: 2 },
      { weight: 2.5, count: 1 },
    ]);
    assert.deepEqual(sets[1]?.plates, [{ weight: 45, count: 1 }]);
  });

  it("a share on or under the bar is the bar alone, not invented plates", () => {
    const sets = calculateWarmupSets(30, 20, "kg");
    assert.ok(sets);
    assert.deepEqual(
      sets.map((s) => ({ weight: s.weight, barOnly: s.barOnly, plates: s.plates })),
      [
        { weight: 20, barOnly: true, plates: [] },
        { weight: 20, barOnly: true, plates: [] },
        { weight: 25, barOnly: false, plates: [{ weight: 2.5, count: 1 }] },
      ],
    );
  });

  it("a working weight the bar already meets is all bar alone", () => {
    const sets = calculateWarmupSets(15, 20, "kg");
    assert.ok(sets);
    assert.ok(sets.every((s) => s.barOnly && s.weight === 20 && s.plates.length === 0));
  });

  it("refuses a load that is not a positive number, or a negative bar", () => {
    assert.equal(calculateWarmupSets(Number.NaN, 20, "kg"), null);
    assert.equal(calculateWarmupSets(0, 20, "kg"), null);
    assert.equal(calculateWarmupSets(-100, 20, "kg"), null);
    assert.equal(calculateWarmupSets(100, -20, "kg"), null);
    assert.equal(calculateWarmupSets(Number.POSITIVE_INFINITY, 20, "kg"), null);
  });
});
