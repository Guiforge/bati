import assert from "node:assert/strict";
import { clientMock, createTestDb } from "./helpers/testDb";

const t = createTestDb();

jest.resetModules();
jest.doMock("../db/client", () => clientMock(t));

const { parseRecoveryCheckIn, recoveryStep } =
  require("../db/recovery") as typeof import("../db/recovery");
const { progressiveTarget } = require("../db/progress") as typeof import("../db/progress");

import type { SessionMark } from "../db/progress";
import type { RecoveryCheckIn } from "../db/recovery";
import type { DifficultyCode } from "../db/schema";

/**
 * The morning check-in: how the hero slept, and how sore they are. Two questions, one step.
 *
 * The rule, stated once here and in `docs/gameplay/progression.md`:
 * sleep under 6 h lowers one step, soreness 2 or more lowers one step, sleep of 8 h or more
 * with no soreness raises one step, and the total is clamped to one step either way — a short
 * night and sore legs are one bad night, not two. The step is the progression's own step
 * (one rep, five seconds), and it shares that one step with the RPE: the two signals never
 * stack to two.
 */

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse("2026-10-16T12:00:00Z");
const RANGE = { min: 1, max: 999 };

const checkIn = (over: Partial<RecoveryCheckIn> = {}): RecoveryCheckIn => ({
  date: "2026-10-16",
  sleepHours: 7,
  soreness: 0,
  ...over,
});

describe("recoveryStep", () => {
  it("a short night lowers one step", () => {
    assert.equal(recoveryStep(checkIn({ sleepHours: 5 })), -1);
    assert.equal(recoveryStep(checkIn({ sleepHours: 5.5 })), -1);
  });

  it("six hours is not short", () => {
    assert.equal(recoveryStep(checkIn({ sleepHours: 6 })), 0);
  });

  it("sore legs lower one step", () => {
    assert.equal(recoveryStep(checkIn({ soreness: 2 })), -1);
    assert.equal(recoveryStep(checkIn({ soreness: 3 })), -1);
  });

  it("a long night with no soreness raises one step", () => {
    assert.equal(recoveryStep(checkIn({ sleepHours: 8, soreness: 0 })), 1);
    assert.equal(recoveryStep(checkIn({ sleepHours: 9, soreness: 0 })), 1);
  });

  it("a long night with any soreness raises nothing", () => {
    assert.equal(recoveryStep(checkIn({ sleepHours: 8, soreness: 1 })), 0);
  });

  it("a short night and sore legs are one step, not two", () => {
    assert.equal(recoveryStep(checkIn({ sleepHours: 5, soreness: 3 })), -1);
  });

  it("an ordinary night is no adjustment", () => {
    assert.equal(recoveryStep(checkIn()), 0);
    assert.equal(recoveryStep(null), 0);
  });
});

describe("parseRecoveryCheckIn", () => {
  it("reads back what was saved", () => {
    expect(parseRecoveryCheckIn(JSON.stringify(checkIn({ sleepHours: 6.5, soreness: 1 })))).toEqual(
      checkIn({ sleepHours: 6.5, soreness: 1 }),
    );
  });

  it("refuses garbage, wrong shapes and out-of-range numbers", () => {
    for (const raw of [
      null,
      "",
      "not json",
      JSON.stringify({ date: "2026-10-16", sleepHours: 7 }),
      JSON.stringify({ date: "16/10/2026", sleepHours: 7, soreness: 0 }),
      JSON.stringify(checkIn({ sleepHours: 13 })),
      JSON.stringify(checkIn({ sleepHours: -1 })),
      JSON.stringify(checkIn({ soreness: 4 })),
      JSON.stringify(checkIn({ soreness: 1.5 })),
      JSON.stringify({ ...checkIn(), extra: true }),
    ]) {
      expect(parseRecoveryCheckIn(raw)).toBe(null);
    }
  });
});

describe("getRecoveryCheckIn and saveRecoveryCheckIn", () => {
  afterAll(() => t.close());

  it("saves today's check-in and reads it back, and yesterday's is not today's", async () => {
    const recovery = require("../db/recovery") as typeof import("../db/recovery");
    const today = new Date("2026-10-16T08:00:00");
    const tomorrow = new Date("2026-10-17T08:00:00");

    expect(await recovery.getRecoveryCheckIn(today)).toBe(null);
    await recovery.saveRecoveryCheckIn({ sleepHours: 5, soreness: 2 }, today);
    expect(await recovery.getRecoveryCheckIn(today)).toEqual(
      checkIn({ sleepHours: 5, soreness: 2 }),
    );
    expect(await recovery.getRecoveryCheckIn(tomorrow)).toBe(null);
    expect(await recovery.getRecoveryStep(today)).toBe(-1);
    expect(await recovery.getRecoveryStep(tomorrow)).toBe(0);

    // Saving again today overwrites, it does not stack.
    await recovery.saveRecoveryCheckIn({ sleepHours: 8, soreness: 0 }, today);
    expect(await recovery.getRecoveryStep(today)).toBe(1);
  });

  it("a check-in outside the scales is refused, not stored", async () => {
    const recovery = require("../db/recovery") as typeof import("../db/recovery");
    // Another day: the earlier test's check-in lives on the 16th in this shared database.
    const today = new Date("2026-10-18T08:00:00");

    await expect(
      recovery.saveRecoveryCheckIn({ sleepHours: 13, soreness: 0 }, today),
    ).rejects.toThrow("0-12 hours");
    await expect(
      recovery.saveRecoveryCheckIn({ sleepHours: 7.25, soreness: 0 }, today),
    ).rejects.toThrow("0-12 hours");
    await expect(
      recovery.saveRecoveryCheckIn({ sleepHours: 7, soreness: 4 }, today),
    ).rejects.toThrow("0-12 hours");
    expect(await recovery.getRecoveryCheckIn(today)).toBe(null);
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

describe("progressiveTarget with recoveryStep", () => {
  it("a bad night takes the +1 a met target earned back off", () => {
    expect(ask({ recent: [mark(12, true, 2)], recoveryStep: -1 })).toEqual({
      value: 12,
      why: "progress",
    });
  });

  it("a good night adds one more on top of the +1", () => {
    expect(ask({ recent: [mark(12, true, 2)], recoveryStep: 1 })).toEqual({
      value: 14,
      why: "progress",
    });
  });

  it("RPE and recovery share one step: they never stack to two", () => {
    // A brutal session and a bad night are one bad night.
    expect(ask({ recent: [mark(12, true, 2)], lastRpe: 9, recoveryStep: -1 }).value).toBe(12);
    expect(ask({ recent: [mark(12, true, 2)], lastRpe: 6, recoveryStep: 1 }).value).toBe(14);
    // And they cancel when they disagree.
    expect(ask({ recent: [mark(12, true, 2)], lastRpe: 9, recoveryStep: 1 }).value).toBe(13);
    expect(ask({ recent: [mark(12, true, 2)], lastRpe: 6, recoveryStep: -1 }).value).toBe(13);
  });

  it("no check-in is the target as before", () => {
    expect(ask({ recent: [mark(12, true, 2)], recoveryStep: 0 }).value).toBe(13);
    expect(ask({ recent: [mark(12, true, 2)] }).value).toBe(13);
  });

  it("recovery stands on its own: no history still eases the first target", () => {
    expect(ask({ recent: [], recoveryStep: -1 })).toEqual({ value: 13, why: "band" });
    expect(ask({ recent: [], recoveryStep: 1 })).toEqual({ value: 15, why: "band" });
  });
});
