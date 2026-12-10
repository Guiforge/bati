import assert from "node:assert/strict";
import { missedStreak, type SessionMark, STALL_MISSES, stallAdvice } from "../db/progress";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse("2026-10-16T12:00:00Z");

/** A session `daysAgo` days before tonight. */
const mark = (met: boolean | null, daysAgo: number): SessionMark => ({
  prescribed: 12,
  met,
  at: NOW - daysAgo * DAY,
  level: "medium",
});

describe("missedStreak", () => {
  it("counts the leading misses, newest first", () => {
    assert.equal(missedStreak([mark(false, 1), mark(false, 4), mark(true, 8)]), 2);
  });

  it("stops at the first session that met its target", () => {
    assert.equal(missedStreak([mark(false, 1), mark(true, 4), mark(false, 8)]), 1);
  });

  it("skips neutral sessions without counting or breaking the run", () => {
    assert.equal(missedStreak([mark(false, 1), mark(null, 4), mark(false, 8)]), 2);
    assert.equal(missedStreak([mark(null, 1), mark(false, 4), mark(false, 8)]), 2);
  });

  it("is zero with no history or no misses", () => {
    assert.equal(missedStreak([]), 0);
    assert.equal(missedStreak([mark(true, 1)]), 0);
    assert.equal(missedStreak([mark(null, 1)]), 0);
  });

  it("never counts past what a stall is", () => {
    assert.equal(
      missedStreak([mark(false, 1), mark(false, 2), mark(false, 3), mark(false, 4)]),
      STALL_MISSES,
    );
    assert.equal(STALL_MISSES, 3);
  });
});

describe("stallAdvice", () => {
  const stalled = [mark(false, 1), mark(false, 4), mark(false, 8)];

  it("calls three misses in a row a stall, one step down", () => {
    assert.deepEqual(stallAdvice({ recent: stalled, type: "reps", objective: 12 }), {
      missedStreak: 3,
      stalled: true,
      deloadValue: 11,
    });
  });

  it("steps a hold down five seconds", () => {
    assert.deepEqual(stallAdvice({ recent: stalled, type: "time", objective: 45 }), {
      missedStreak: 3,
      stalled: true,
      deloadValue: 40,
    });
  });

  it("never advises below one step", () => {
    assert.equal(stallAdvice({ recent: stalled, type: "reps", objective: 1 }).deloadValue, 1);
    assert.equal(stallAdvice({ recent: stalled, type: "time", objective: 5 }).deloadValue, 5);
  });

  it("two misses is not a stall, and the advice is none", () => {
    assert.deepEqual(
      stallAdvice({ recent: [mark(false, 1), mark(false, 4)], type: "reps", objective: 12 }),
      { missedStreak: 2, stalled: false, deloadValue: null },
    );
  });

  it("a met session in the window clears the stall", () => {
    assert.deepEqual(
      stallAdvice({
        recent: [mark(false, 1), mark(true, 4), mark(false, 8)],
        type: "reps",
        objective: 12,
      }),
      { missedStreak: 1, stalled: false, deloadValue: null },
    );
  });

  it("no history is no stall", () => {
    assert.deepEqual(stallAdvice({ recent: [], type: "reps", objective: 12 }), {
      missedStreak: 0,
      stalled: false,
      deloadValue: null,
    });
  });
});
