import assert from "node:assert/strict";
import { progressiveTarget, rpeStep, type SessionMark } from "../db/progress";
import type { DifficultyCode } from "../db/schema";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse("2026-10-16T12:00:00Z");
const RANGE = { min: 1, max: 999 };

/**
 * The session already had a rating: `feedback`, easy / good / hard, tapped on the victory
 * screen. That is a feeling about the session, and nothing ever read it back — the next
 * session asked for the same number whatever the hero said. RPE is the number that does
 * read back: 1-10, given on the same screen, and the next session's suggested load moves
 * one step by it.
 *
 * The rule, stated once here and in `docs/gameplay/progression.md`:
 * RPE 9 or 10 lowers the suggestion one step, RPE 6 or below raises it one step, 7-8 leaves
 * it alone. One step is the progression's own step (one rep, five seconds), so the move is
 * never bigger than what a met target earns.
 */

describe("rpeStep", () => {
  it("lowers on a near-maximal session", () => {
    assert.equal(rpeStep(9), -1);
    assert.equal(rpeStep(10), -1);
  });

  it("raises when the session felt easy", () => {
    assert.equal(rpeStep(1), 1);
    assert.equal(rpeStep(6), 1);
  });

  it("leaves 7 and 8 alone", () => {
    assert.equal(rpeStep(7), 0);
    assert.equal(rpeStep(8), 0);
  });

  it("no rating is no adjustment", () => {
    assert.equal(rpeStep(null), 0);
    assert.equal(rpeStep(undefined), 0);
  });

  it("a number outside 1-10 is not a rating", () => {
    assert.equal(rpeStep(0), 0);
    assert.equal(rpeStep(11), 0);
  });
});

/** A session `daysAgo` days before tonight. */
const mark = (
  prescribed: number | null,
  met: boolean | null,
  daysAgo: number,
  level: DifficultyCode = "medium",
): SessionMark => ({ prescribed, met, at: NOW - daysAgo * DAY, level });

type Input = Parameters<typeof progressiveTarget>[0];
const ask = (over: Partial<Input> & Pick<Input, "recent">) =>
  progressiveTarget({
    type: "reps",
    band: 14,
    floor: 8,
    top: 20,
    lastAt: over.recent[0]?.at ?? null,
    start: "band",
    level: "medium",
    now: NOW,
    range: RANGE,
    ...over,
  });

describe("progressiveTarget with lastRpe", () => {
  it("a 9 takes the +1 a met target earned back off", () => {
    expect(ask({ recent: [mark(12, true, 2)], lastRpe: 9 })).toEqual({
      value: 12,
      why: "progress",
    });
  });

  it("a 6 adds one more on top of the +1", () => {
    expect(ask({ recent: [mark(12, true, 2)], lastRpe: 6 })).toEqual({
      value: 14,
      why: "progress",
    });
  });

  it("a 7 changes nothing", () => {
    expect(ask({ recent: [mark(12, true, 2)], lastRpe: 7 })).toEqual({
      value: 13,
      why: "progress",
    });
  });

  it("a missed session still moves: 9 lowers it, 6 raises it", () => {
    expect(ask({ recent: [mark(12, false, 2)], lastRpe: 9 }).value).toBe(11);
    expect(ask({ recent: [mark(12, false, 2)], lastRpe: 6 }).value).toBe(13);
  });

  it("a hold moves five seconds, never below one step", () => {
    expect(
      ask({ type: "time", recent: [mark(30, true, 2)], floor: 30, top: 45, lastRpe: 9 }).value,
    ).toBe(30);
    expect(
      ask({ type: "time", recent: [mark(30, true, 2)], floor: 30, top: 45, lastRpe: 6 }).value,
    ).toBe(40);
    expect(ask({ recent: [mark(1, false, 2)], floor: 1, lastRpe: 9 }).value).toBe(1);
  });

  it("never raises past the cap", () => {
    expect(ask({ recent: [mark(20, true, 2)], lastRpe: 6 }).value).toBe(20);
  });

  it("no rating is the target as before", () => {
    expect(ask({ recent: [mark(12, true, 2)] })).toEqual({ value: 13, why: "progress" });
    expect(ask({ recent: [mark(12, true, 2)], lastRpe: null }).value).toBe(13);
  });

  it("no session in the window means no adjustment, whatever rating is passed", () => {
    expect(ask({ recent: [], lastRpe: 9 })).toEqual({ value: 14, why: "band" });
    expect(ask({ recent: [], lastRpe: 6 })).toEqual({ value: 14, why: "band" });
  });
});
