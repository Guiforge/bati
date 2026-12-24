import assert from "node:assert/strict";

import { clientMock, createTestDb } from "./helpers/testDb";

// The movement's sheet: every session of one movement, and the figures its header prints.

const t = createTestDb();
jest.doMock("../db/client", () => clientMock(t));
afterAll(() => t.close());

const sheet = () => require("../db/movementSheet") as typeof import("../db/movementSheet");
const panels = () => require("../db/chroniclePanels") as typeof import("../db/chroniclePanels");

const NOW = new Date(2026, 11, 23, 18);
const daysBefore = (n: number) => new Date(2026, 11, 23 - n, 12);

let nextSession = 0;

function exerciseId(name: string): number {
  const row = t.sqlite
    .prepare("SELECT id FROM exercises WHERE enName = ? AND creator = 'Admin' LIMIT 1")
    .get(name) as { id: number } | undefined;
  assert(row);
  return row.id;
}
const squat = () => exerciseId("Squat");
const pushups = () => exerciseId("Push-ups");

/** One session `ago` days before NOW, one row per set. */
function session(
  ago: number,
  exercise: number,
  sets: readonly number[],
  type: "reps" | "time" = "reps",
): number {
  const at = Math.floor(daysBefore(ago).getTime() / 1000);
  const id = ++nextSession;
  t.sqlite.exec(
    `INSERT INTO completed_sessions (id, performedAt, durationSeconds, xpEarned) VALUES (${id}, ${at}, 600, 50)`,
  );
  sets.forEach((value, i) => {
    t.sqlite.exec(
      `INSERT INTO completed_exercises (sessionId, exerciseId, roundIndex, sortOrder, resultType, resultValue, targetType, targetValue, performedAt)
       VALUES (${id}, ${exercise}, ${i}, 0, '${type}', ${value}, '${type}', 10, ${at})`,
    );
  });
  return id;
}

beforeEach(() => {
  nextSession = 0;
  t.sqlite.exec("DELETE FROM completed_exercises; DELETE FROM completed_sessions;");
});

const only = async (id: number) => {
  const units = await sheet().getMovementSheet(id, NOW);
  const [unit] = units;
  assert(unit && units.length === 1);
  return unit;
};

test("a record two years old: the three-month staircase starts at it, not at the first dot", async () => {
  session(730, squat(), [30]);
  session(40, squat(), [12]);
  session(10, squat(), [14]);
  const unit = await only(squat());
  const view = sheet().chartWindow(unit.points, unit.anchor, 90);
  expect(view.dots.map((p) => p.best)).toEqual([12, 14]);
  expect(view.standing).toBe(30);
  expect(view.rises).toEqual([]);
});

test("inside the window the staircase rises only when the record does", async () => {
  session(80, squat(), [10]);
  session(40, squat(), [15]);
  session(20, squat(), [12]);
  session(10, squat(), [15]);
  const unit = await only(squat());
  const view = sheet().chartWindow(unit.points, unit.anchor, null);
  expect(view.standing).toBe(10);
  expect(view.rises.map((p) => p.best)).toEqual([15]);
});

test("reps and seconds are two units, never mixed, the last trained first", async () => {
  session(20, squat(), [12]);
  session(10, squat(), [45], "time");
  const units = await sheet().getMovementSheet(squat(), NOW);
  expect(units.map((u) => [u.type, u.record, u.points.map((p) => p.best)])).toEqual([
    ["time", 45, [45]],
    ["reps", 12, [12]],
  ]);
});

test("one session is a record, its sets, and no start nor recent to compare", async () => {
  session(5, squat(), [10, 14, 12]);
  const unit = await only(squat());
  expect(unit).toMatchObject({ record: 14, start: null, recent: null, hits: 1, held: false });
  expect(unit.last.map((s) => s.sets)).toEqual([[10, 14, 12]]);
  expect(await sheet().getMovementSheet(pushups(), NOW)).toEqual([]);
});

test("the start is the Journal's, and recent is the true best of 90 days to the last session", async () => {
  [8, 10, 9].forEach((v, i) => {
    session(400 - i, squat(), [v]);
  });
  [13, 21, 17].forEach((v, i) => {
    session(200 - i, squat(), [v]);
  });
  const unit = await only(squat());
  const [gain] = (await panels().gainsSinceStart(NOW)).gains;
  expect(unit.start).toBe(gain?.from);
  expect(unit.start).toBe(10);
  // A break of months takes nothing away: the window ends at the hero's last session.
  expect(unit.recent).toBe(21);
});

test("the last three sessions, newest first, every set in round order", async () => {
  session(40, squat(), [1]);
  session(30, squat(), [2, 3]);
  session(20, squat(), [4]);
  const newest = session(10, squat(), [6, 5]);
  const unit = await only(squat());
  expect(unit.last.map((s) => s.sets)).toEqual([[6, 5], [4], [2, 3]]);
  expect(unit.last[0]?.sessionId).toBe(newest);
});

test("an old record is held, dated the last time it was reached; a recent one is matched", async () => {
  session(300, squat(), [25]);
  session(200, squat(), [25]);
  session(10, squat(), [20]);
  const held = await only(squat());
  expect(held).toMatchObject({ held: true, hits: 2 });
  expect(held.lastHit).toEqual(daysBefore(200));

  session(5, squat(), [25]);
  expect(await only(squat())).toMatchObject({ held: false, hits: 3, lastHit: daysBefore(5) });
});

test("a set written by hand counts in the record, the dots and the last 90 days alike", async () => {
  [8, 9, 10, 11].forEach((v, i) => {
    session(200 - i, squat(), [v]);
  });
  const typed = session(5, squat(), [30]);
  t.sqlite.exec(`UPDATE completed_sessions SET byHand = 'session' WHERE id = ${typed}`);
  const unit = await only(squat());
  expect(unit.record).toBe(30);
  expect(unit.points.at(-1)?.best).toBe(30);
  expect(unit.recent).toBe(30);
});

test("a movement's photo is read once, not once per session", async () => {
  for (const ago of [9, 6, 3]) session(ago, squat(), [10]);
  t.sqlite.exec(`UPDATE exercises SET imagePath = 'data:photo' WHERE id = ${squat()}`); // last test of the file
  const prepare = jest.spyOn(t.sqlite, "prepare");
  const [practice] = await panels().readPractices(undefined);
  const perSession = prepare.mock.calls
    .map(([sql]) => String(sql))
    .filter((sql) => sql.includes("completed_exercises"));
  prepare.mockRestore();
  expect(practice?.exercise.imagePath).toBe("data:photo");
  expect(practice?.sessions).toHaveLength(3);
  expect(perSession).toHaveLength(1);
  expect(perSession[0]).not.toContain("imagePath");
});
