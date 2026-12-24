/**
 * @jest-environment ./__tests__/helpers/timezoneEnvironment.js
 * @jest-environment-options {"timezone": "Europe/Paris"}
 */
import assert from "node:assert/strict";

import { clientMock, createTestDb } from "./helpers/testDb";

// What the Journal's calendar, month comparison and curious charts read.

const t = createTestDb();
jest.doMock("../db/client", () => clientMock(t));
afterAll(() => t.close());

const journal = () => require("../db/journal") as typeof import("../db/journal");
const lightWeek = () => require("../db/lightWeek") as typeof import("../db/lightWeek");

const seconds = (d: Date) => Math.floor(d.getTime() / 1000);
/** October 2026, Paris: the clocks go back on the 25th. */
const oct = (day: number, hour = 12, minute = 0) => new Date(2026, 9, day, hour, minute);

beforeEach(() => {
  t.sqlite.exec("DELETE FROM completed_exercises");
  t.sqlite.exec("DELETE FROM completed_sessions");
});

function session(at: Date, columns: Record<string, string | number> = {}): number {
  const names = ["performedAt", "durationSeconds", "xpEarned", ...Object.keys(columns)];
  const values = [seconds(at), 600, 50, ...Object.values(columns)];
  return Number(
    t.sqlite
      .prepare(
        `INSERT INTO completed_sessions (${names.join(",")}) VALUES (${names.map(() => "?").join(",")})`,
      )
      .run(...values).lastInsertRowid,
  );
}

function exercise(where: string): number {
  const row = t.sqlite.prepare(`SELECT id FROM exercises WHERE ${where} LIMIT 1`).get() as
    | { id: number }
    | undefined;
  assert(row);
  return row.id;
}

let order = 0;
function set(
  sessionId: number,
  exerciseId: number,
  value: number,
  at: Date,
  type = "reps",
  sides = 1,
) {
  t.sqlite
    .prepare(
      `INSERT INTO completed_exercises (sessionId, exerciseId, roundIndex, sortOrder, resultType, resultValue, sides, performedAt)
       VALUES (?, ?, 0, ?, ?, ?, ?, ?)`,
    )
    .run(sessionId, exerciseId, order++, type, value, sides, seconds(at));
}

test("the reps per session add up to the period's reps, holds and both sides included", async () => {
  const squat = exercise("pattern = 'squat'");
  const first = session(oct(2));
  set(first, squat, 10, oct(2), "reps", 2);
  set(first, squat, 45, oct(2), "time");
  const second = session(oct(20));
  set(second, squat, 7, oct(20));
  set(session(new Date(2026, 7, 1)), squat, 99, new Date(2026, 7, 1));

  const rows = await journal().repsBySession(oct(1, 0), oct(28));
  expect(rows.map((r) => r.reps)).toEqual([35, 7]);
  expect(await journal().periodReps(oct(1, 0), oct(28))).toBe(42);
});

test("a day adds to the curve on its own date, and a shorter month stays flat", () => {
  const rows = [
    { at: new Date(2026, 1, 1, 8), reps: 5 },
    { at: new Date(2026, 1, 1, 20), reps: 5 },
    { at: new Date(2026, 1, 28, 9), reps: 2 },
  ];
  const feb = journal().cumulativeByDay(rows, new Date(2026, 1, 1), 31);
  expect([feb[0], feb[26], feb[27], feb[30]]).toEqual([10, 10, 12, 12]);
  const months = journal().repsByMonth(rows, 2026);
  expect([months[0], months[1], months[11]]).toEqual([0, 12, 0]);
});

test("a week is seven calendar days, across the change of hour", async () => {
  const squat = exercise("pattern = 'squat'");
  const pull = exercise("pattern = 'pull_horizontal'");
  const stretch = exercise("pattern = 'mobility'");
  // Twelve weeks back ends on the 28th: the last one begins on the 22nd at midnight, not at one.
  for (const [at, id] of [
    [oct(22, 0, 30), squat],
    [oct(21, 23, 30), squat],
    [oct(28, 9), pull],
    [oct(28, 9), stretch],
    [new Date(2026, 7, 6, 0, 30), squat],
    [new Date(2026, 7, 5, 23, 30), squat],
  ] as const) {
    set(session(at), id, 8, at);
  }
  set(session(oct(28, 10), { outing: "walk" }), squat, 8, oct(28, 10));

  const weeks = Object.fromEntries(
    (await lightWeek().hardSetsByWeek(oct(28))).map((w) => [w.family, w.sets]),
  );
  expect(Object.keys(weeks)).toEqual(["push", "pull", "legs", "core"]);
  expect(weeks.legs).toEqual([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1]);
  expect(weeks.pull?.[11]).toBe(1);
});

test("a day says what it held, and opens the quest before the outing", async () => {
  const quest = t.sqlite
    .prepare("SELECT id, imagePath, enTitle FROM quests WHERE imagePath != '' LIMIT 1")
    .get() as { id: number; imagePath: string; enTitle: string };
  const played = session(oct(3, 8), { questId: quest.id });
  session(oct(3, 18), { outing: "walk" });
  const written = session(oct(4), { byHand: "session" });
  // A distance typed leaves the outing measured: no pencil.
  session(oct(5), { outing: "walk", byHand: "distance" });

  const days = await journal().getActivityDays(oct(1, 0), oct(28));
  expect(days.get("2026-10-03")).toMatchObject({
    sessionId: played,
    quest: { imagePath: quest.imagePath, title: { en: quest.enTitle } },
    outings: 1,
    handOutings: 0,
    quests: 1,
    byHand: false,
  });
  expect(days.get("2026-10-04")).toEqual({
    sessionId: written,
    quest: null,
    quests: 0,
    outings: 0,
    handOutings: 0,
    byHand: true,
  });
  expect(days.get("2026-10-05")).toMatchObject({ outings: 1, byHand: false });
});

test("a quest played twice carries its cover once", async () => {
  // A hero's photo is a `data:` string of hundreds of kilobytes: not one copy per session.
  const { id } = t.sqlite.prepare("SELECT id FROM quests LIMIT 1").get() as { id: number };
  session(oct(6), { questId: id });
  session(oct(7), { questId: id });
  const days = await journal().getActivityDays(oct(1, 0), oct(28));
  expect(days.get("2026-10-06")?.quest).toBe(days.get("2026-10-07")?.quest);
});

test("the Journal version moves with a quest's cover", async () => {
  session(oct(3));
  const before = await journal().getJournalVersion();
  t.sqlite.exec("UPDATE quests SET updatedAt = 4000000000 WHERE id = (SELECT MIN(id) FROM quests)");
  expect(await journal().getJournalVersion()).not.toBe(before);
});
