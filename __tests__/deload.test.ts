import assert from "node:assert/strict";
import { clientMock, createTestDb } from "./helpers/testDb";

const t = createTestDb();

jest.resetModules();
jest.doMock("../db/client", () => clientMock(t));

const {
  DELOAD_EVERY_WEEKS,
  DELOAD_FACTOR,
  deloadCut,
  deloadValue,
  isDeloadWeek,
  trainingWeekNumber,
} = require("../db/deload") as typeof import("../db/deload");
const { progressiveTarget } = require("../db/progress") as typeof import("../db/progress");

import type { SessionMark } from "../db/progress";
import type { DifficultyCode } from "../db/schema";

/**
 * The deload week: every 4th week of training, or a movement stalled on its last three
 * sessions, the suggested load drops by about 40%. Not a punishment and not a rest week:
 * the hero still trains, on lighter numbers, and the next week is back to the progression.
 *
 * Back, not down: the number the deload was cut from is carried as the slot's `prescribed`,
 * so the next session anchors on it and the deloaded sets read as neutral. Without that the
 * progression would anchor on the light number and ratchet down a step every four weeks.
 *
 * The rule, stated once here and in `docs/gameplay/progression.md`:
 * weeks count from the hero's first workout, seven days to a week, and week 4, 8, 12, ...
 * are deload weeks. A stalled movement (three missed sessions in a row, `missedStreak`) is
 * in deload on its own. The value is the target times 0.6, rounded to the step grid (whole
 * reps, five seconds for a hold), never below one step.
 */

const DAY = 24 * 60 * 60 * 1000;
const FIRST = Date.parse("2026-10-01T12:00:00Z");
const NOW = Date.parse("2026-10-16T12:00:00Z");

describe("trainingWeekNumber and isDeloadWeek", () => {
  it("counts seven-day weeks from the first workout", () => {
    assert.equal(DELOAD_EVERY_WEEKS, 4);
    assert.equal(DELOAD_FACTOR, 0.6);
    assert.equal(trainingWeekNumber(FIRST, FIRST), 1);
    assert.equal(trainingWeekNumber(FIRST, FIRST + 6 * DAY), 1);
    assert.equal(trainingWeekNumber(FIRST, FIRST + 7 * DAY), 2);
    assert.equal(trainingWeekNumber(FIRST, FIRST + 20 * DAY), 3);
    assert.equal(trainingWeekNumber(FIRST, FIRST + 21 * DAY), 4);
    assert.equal(trainingWeekNumber(FIRST, FIRST + 27 * DAY), 4);
    assert.equal(trainingWeekNumber(FIRST, FIRST + 28 * DAY), 5);
    assert.equal(trainingWeekNumber(FIRST, FIRST + 49 * DAY), 8);
  });

  it("every fourth week is a deload week, and no first workout is none", () => {
    assert.equal(isDeloadWeek(FIRST, FIRST + 21 * DAY), true);
    assert.equal(isDeloadWeek(FIRST, FIRST + 27 * DAY), true);
    assert.equal(isDeloadWeek(FIRST, FIRST + 49 * DAY), true);
    assert.equal(isDeloadWeek(FIRST, FIRST), false);
    assert.equal(isDeloadWeek(FIRST, FIRST + 20 * DAY), false);
    assert.equal(isDeloadWeek(FIRST, FIRST + 28 * DAY), false);
    assert.equal(isDeloadWeek(null, FIRST + 21 * DAY), false);
  });

  it("a first workout in the future is week one, not a deload", () => {
    assert.equal(trainingWeekNumber(FIRST + DAY, FIRST), 1);
    assert.equal(isDeloadWeek(FIRST + DAY, FIRST), false);
  });
});

describe("deloadValue", () => {
  it("drops reps by about 40%, whole, never below one", () => {
    assert.equal(deloadValue(12, "reps"), 7);
    assert.equal(deloadValue(10, "reps"), 6);
    assert.equal(deloadValue(13, "reps"), 8);
    assert.equal(deloadValue(20, "reps"), 12);
    assert.equal(deloadValue(1, "reps"), 1);
    assert.equal(deloadValue(2, "reps"), 1);
  });

  it("drops holds by about 40%, on the five-second grid, never below one step", () => {
    assert.equal(deloadValue(30, "time"), 20);
    assert.equal(deloadValue(35, "time"), 20);
    assert.equal(deloadValue(60, "time"), 35);
    assert.equal(deloadValue(15, "time"), 10);
    assert.equal(deloadValue(5, "time"), 5);
  });
});

describe("deloadCut", () => {
  it("remembers what the cut was cut from, and nothing when it was not cut", () => {
    expect(deloadCut(13, "reps")).toEqual({ value: 8, preDeload: 13 });
    expect(deloadCut(35, "time")).toEqual({ value: 20, preDeload: 35 });
    expect(deloadCut(1, "reps")).toEqual({ value: 1 });
  });
});

describe("getFirstWorkoutAt", () => {
  afterAll(() => t.close());

  it("is the earliest workout, and an outing or a written-down session is not one", async () => {
    const { getFirstWorkoutAt } = require("../db/completed") as typeof import("../db/completed");
    const run = (sql: string, ...params: unknown[]) =>
      t.sqlite.prepare(sql).run(...(params as never[]));

    expect(await getFirstWorkoutAt()).toBe(null);
    // An outing from before any workout does not start the count.
    // `performedAt` is stored in seconds: the inserts below write seconds, like the app does.
    const seconds = (iso: string) => Math.floor(new Date(iso).getTime() / 1000);
    run(
      "INSERT INTO completed_sessions (questId, userLevel, xpEarned, performedAt, outing, leaguesM) VALUES (NULL, 'medium', 10, ?, 'walk', 1200)",
      seconds("2026-09-01T12:00:00Z"),
    );
    expect(await getFirstWorkoutAt()).toBe(null);
    run(
      "INSERT INTO completed_sessions (questId, userLevel, xpEarned, performedAt) VALUES (NULL, 'medium', 10, ?)",
      seconds("2026-10-02T12:00:00Z"),
    );
    run(
      "INSERT INTO completed_sessions (questId, userLevel, xpEarned, performedAt) VALUES (NULL, 'medium', 10, ?)",
      seconds("2026-10-05T12:00:00Z"),
    );
    expect(await getFirstWorkoutAt()).toEqual(new Date("2026-10-02T12:00:00Z"));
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
    range: { min: 1, max: 999 },
    ...over,
  });

describe("progressiveTarget with deload", () => {
  it("a deload week drops the progressed target by about 40%", () => {
    expect(ask({ recent: [mark(12, true, 2)], deload: true })).toEqual({
      value: 8,
      why: "progress",
      preDeload: 13,
    });
  });

  it("the cut value is remembered as preDeload, the anchor for the next session", () => {
    // A hold cut from 35 to 20 remembers 35; a target already at the floor is not cut,
    // so it carries no preDeload of its own.
    expect(
      ask({ type: "time", recent: [mark(30, true, 2)], floor: 30, top: 45, deload: true }),
    ).toEqual({ value: 20, why: "progress", preDeload: 35 });
    const floored = ask({ recent: [mark(1, false, 2)], floor: 1, deload: true });
    expect(floored.value).toBe(1);
    expect(floored.preDeload).toBeUndefined();
  });

  it("a hold drops on the five-second grid", () => {
    expect(
      ask({ type: "time", recent: [mark(30, true, 2)], floor: 30, top: 45, deload: true }).value,
    ).toBe(20);
  });

  it("the deload is applied last, so it stays light whatever the other signals say", () => {
    // 12 met earns 13; a 6 would push it to 14, and the deload still takes it to 8.
    expect(ask({ recent: [mark(12, true, 2)], lastRpe: 6, deload: true }).value).toBe(8);
    expect(ask({ recent: [mark(12, true, 2)], lastRpe: 9, deload: true }).value).toBe(7);
    expect(ask({ recent: [mark(12, true, 2)], recoveryStep: 1, deload: true }).value).toBe(8);
  });

  it("a deload never drops the target below one step", () => {
    expect(ask({ recent: [mark(1, false, 2)], floor: 1, deload: true }).value).toBe(1);
  });

  it("no deload is the target as before", () => {
    expect(ask({ recent: [mark(12, true, 2)] })).toEqual({ value: 13, why: "progress" });
    expect(ask({ recent: [mark(12, true, 2)], deload: false }).value).toBe(13);
  });
});
