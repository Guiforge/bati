import assert from "node:assert/strict";
import { clientMock, createTestDb } from "./helpers/testDb";

describe("db/completed", () => {
  const t = createTestDb();

  beforeAll(() => {
    jest.resetModules();
    jest.doMock("../db/client", () => clientMock(t));
  });

  afterAll(() => {
    t.close();
  });

  test("createCompletedSession requires exercises", async () => {
    const completed = require("../db/completed") as typeof import("../db/completed");

    await expect(
      completed.createCompletedSession({
        exercises: [],
      }),
    ).rejects.toThrow("must have exercises");
  });

  test("a session written down is the one kind that may have no exercises", async () => {
    const completed = require("../db/completed") as typeof import("../db/completed");

    const id = await completed.createCompletedSession({
      byHand: "session",
      label: "salle",
      durationSeconds: 2700,
      xpEarned: 75,
      exercises: [],
    });
    const full = await completed.getCompletedSessionById(id);
    expect(full).toMatchObject({ byHand: "session", label: "salle", exercises: [] });
  });

  test("an RPE rated after the save is stored, read back, and clearable", async () => {
    const completed = require("../db/completed") as typeof import("../db/completed");
    const exercises = require("../db/exercises") as typeof import("../db/exercises");

    const all = await exercises.listExercises();
    const squat = all.find((e) => e.enName === "Squat");
    assert(squat);

    const id = await completed.createCompletedSession({
      userLevel: "medium",
      durationSeconds: 120,
      xpEarned: 42,
      exercises: [
        {
          exerciseId: squat.id,
          sortOrder: 0,
          result: { type: "reps", value: 15 },
          target: { type: "reps", value: 14 },
        },
      ],
    });
    expect((await completed.getCompletedSessionById(id))?.rpe).toBe(null);

    await completed.updateSessionRpe(id, 9);
    const rated = await completed.getCompletedSessionById(id);
    expect(rated?.rpe).toBe(9);
    // The stamp is what lets sync carry the rating: a tap that stored nothing is a tap lost.
    const stamp = t.sqlite
      .prepare("SELECT rpeEditedAt FROM completed_sessions WHERE id = ?")
      .get(id) as { rpeEditedAt: number | null };
    expect(stamp.rpeEditedAt).not.toBe(null);

    await completed.updateSessionRpe(id, null);
    expect((await completed.getCompletedSessionById(id))?.rpe).toBe(null);
  });

  test("an RPE outside 1-10 is refused, not stored", async () => {
    const completed = require("../db/completed") as typeof import("../db/completed");
    const exercises = require("../db/exercises") as typeof import("../db/exercises");

    const all = await exercises.listExercises();
    const squat = all.find((e) => e.enName === "Squat");
    assert(squat);

    const id = await completed.createCompletedSession({
      userLevel: "medium",
      durationSeconds: 120,
      xpEarned: 42,
      exercises: [
        {
          exerciseId: squat.id,
          sortOrder: 0,
          result: { type: "reps", value: 15 },
          target: { type: "reps", value: 14 },
        },
      ],
    });
    await expect(completed.updateSessionRpe(id, 0)).rejects.toThrow("RPE must be 1-10");
    await expect(completed.updateSessionRpe(id, 11)).rejects.toThrow("RPE must be 1-10");
    expect((await completed.getCompletedSessionById(id))?.rpe).toBe(null);
  });

  test("create/list/get completed session", async () => {
    const completed = require("../db/completed") as typeof import("../db/completed");
    const exercises = require("../db/exercises") as typeof import("../db/exercises");

    const all = await exercises.listExercises();
    const squat = all.find((e) => e.enName === "Squat");
    expect(squat).toBeTruthy();
    if (!squat) throw new Error("Seeded exercise 'Squat' not found");

    const performedAt = new Date("2025-01-01T10:00:00.000Z");

    const id = await completed.createCompletedSession({
      questId: null,
      userLevel: "medium",
      durationSeconds: 120,
      xpEarned: 42,
      notes: "Nice session",
      performedAt,
      exercises: [
        {
          exerciseId: squat.id,
          sortOrder: 0,
          result: { type: "reps", value: 15 },
          target: { type: "reps", value: 14 },
          notes: "Felt good",
        },
      ],
    });

    const sessions = await completed.listCompletedSessions(10);
    expect(sessions.some((s) => s.id === id)).toBe(true);

    const full = await completed.getCompletedSessionById(id);
    expect(full).toBeTruthy();
    if (!full) throw new Error("Completed session not found after creation");
    expect(full?.notes).toBe("Nice session");
    expect(full?.durationSeconds).toBe(120);
    expect(full?.xpEarned).toBe(42);
    expect(full?.performedAt.toISOString()).toBe(performedAt.toISOString());

    expect(full?.exercises.length).toBe(1);
    const ex = full.exercises[0];
    if (!ex) throw new Error("Expected one completed exercise");
    expect(ex.result).toEqual({ type: "reps", value: 15 });
    expect(ex.target).toEqual({ type: "reps", value: 14 });
    expect(ex.exercise.enName).toBe("Squat");
  });

  /**
   * The reducer decides both numbers once, at save. The recap used to re-derive the clock from
   * `gps_points`, which is a second answer that goes wrong exactly when a flush failed and took
   * half a minute of fixes with it.
   */
  test("an outing's moving seconds are written beside its ground", async () => {
    const completed = require("../db/completed") as typeof import("../db/completed");
    const exercises = require("../db/exercises") as typeof import("../db/exercises");
    const squat = (await exercises.listExercises()).find((e) => e.enName === "Squat");
    if (!squat) throw new Error("Seeded exercise 'Squat' not found");

    const id = await completed.createCompletedSession({
      userLevel: "medium",
      uuid: "0192-walk-row",
      leaguesM: 4580,
      movingSeconds: 2_700,
      durationSeconds: 3_000,
      xpEarned: 10,
      exercises: [{ exerciseId: squat.id, sortOrder: 0, result: { type: "time", value: 3000 } }],
    });

    const row = t.sqlite
      .prepare("SELECT leaguesM, movingSeconds FROM completed_sessions WHERE id = ?")
      .get(id) as { leaguesM: number | null; movingSeconds: number | null };
    expect(row.leaguesM).toBe(4580);
    expect(row.movingSeconds).toBe(2_700);
  });

  /**
   * The climb rides the same row, the same writer and the same read as the ground: the recap and
   * the journal print it, and neither may fold the trace again to get it.
   */
  test("an outing's climb is written at save and read back by the detail and the recap", async () => {
    const completed = require("../db/completed") as typeof import("../db/completed");
    const exercises = require("../db/exercises") as typeof import("../db/exercises");
    const gps = require("../db/gps") as typeof import("../db/gps");
    const squat = (await exercises.listExercises()).find((e) => e.enName === "Squat");
    if (!squat) throw new Error("Seeded exercise 'Squat' not found");

    const id = await completed.createCompletedSession({
      userLevel: "medium",
      uuid: "0192-walk-climb",
      leaguesM: 6200,
      movingSeconds: 3_100,
      ascentM: 245,
      outing: "walk",
      xpEarned: 30,
      exercises: [{ exerciseId: squat.id, sortOrder: 0, result: { type: "time", value: 3_100 } }],
    });

    expect((await completed.getCompletedSessionById(id))?.ascentM).toBe(245);
    expect((await gps.outingSession("0192-walk-climb"))?.ascentM).toBe(245);
    const listed = (await completed.listCompletedSessions(50)).find((row) => row.id === id);
    expect(listed?.ascentM).toBe(245);
  });

  /**
   * The columns are on the row the detail screen already reads. Leaving them out of its query is
   * how that screen came to describe a walk as a dumbbell exercise that lasted 45 minutes, with
   * no ground on it and no route: it never knew it was looking at an outing.
   */
  test("the detail of an outing carries its ground, its moving time and its kind", async () => {
    const completed = require("../db/completed") as typeof import("../db/completed");
    const exercises = require("../db/exercises") as typeof import("../db/exercises");
    const squat = (await exercises.listExercises()).find((e) => e.enName === "Squat");
    if (!squat) throw new Error("Seeded exercise 'Squat' not found");

    const id = await completed.createCompletedSession({
      userLevel: "medium",
      uuid: "0192-walk-detail",
      leaguesM: 5700,
      movingSeconds: 1_982,
      outing: "walk",
      xpEarned: 30,
      exercises: [{ exerciseId: squat.id, sortOrder: 0, result: { type: "time", value: 1_982 } }],
    });

    const session = await completed.getCompletedSessionById(id);
    expect(session?.leaguesM).toBe(5700);
    expect(session?.movingSeconds).toBe(1_982);
    expect(session?.outing).toBe("walk");
  });

  /**
   * The badge in the journal could only ever say that *a* record fell. Which one is known at save
   * time, by the function that found it, and was thrown away one line later.
   */
  test("a session keeps which records it set, not only that it set some", async () => {
    const completed = require("../db/completed") as typeof import("../db/completed");
    const exercises = require("../db/exercises") as typeof import("../db/exercises");
    const squat = (await exercises.listExercises()).find((e) => e.enName === "Squat");
    if (!squat) throw new Error("Seeded exercise 'Squat' not found");

    const id = await completed.createCompletedSession({
      userLevel: "medium",
      xpEarned: 10,
      exercises: [{ exerciseId: squat.id, sortOrder: 0, result: { type: "reps", value: 10 } }],
    });

    await completed.markSessionWithNewRecords(id, [
      { t: "exercise_max_reps", e: squat.id },
      { t: "longest_session" },
    ]);

    const [row] = await completed.listCompletedSessions(1);
    expect(row?.hasNewRecords).toBe(true);
    expect(row?.records).toEqual([
      { t: "exercise_max_reps", e: squat.id },
      { t: "longest_session" },
    ]);
  });

  test("a row that kept no detail still carries its badge", async () => {
    const completed = require("../db/completed") as typeof import("../db/completed");
    const exercises = require("../db/exercises") as typeof import("../db/exercises");
    const squat = (await exercises.listExercises()).find((e) => e.enName === "Squat");
    if (!squat) throw new Error("Seeded exercise 'Squat' not found");

    const id = await completed.createCompletedSession({
      userLevel: "medium",
      xpEarned: 10,
      exercises: [{ exerciseId: squat.id, sortOrder: 0, result: { type: "reps", value: 10 } }],
    });

    // Every session saved before 0051 looks like this: flagged, with nothing to name.
    await completed.markSessionWithNewRecords(id);

    const [row] = await completed.listCompletedSessions(1);
    expect(row?.hasNewRecords).toBe(true);
    expect(row?.records).toEqual([]);
  });

  test("a workout writes neither, rather than a zero that means nothing", async () => {
    const completed = require("../db/completed") as typeof import("../db/completed");
    const exercises = require("../db/exercises") as typeof import("../db/exercises");
    const squat = (await exercises.listExercises()).find((e) => e.enName === "Squat");
    if (!squat) throw new Error("Seeded exercise 'Squat' not found");

    const id = await completed.createCompletedSession({
      userLevel: "medium",
      xpEarned: 10,
      exercises: [{ exerciseId: squat.id, sortOrder: 0, result: { type: "reps", value: 10 } }],
    });

    const row = t.sqlite
      .prepare("SELECT leaguesM, movingSeconds FROM completed_sessions WHERE id = ?")
      .get(id) as { leaguesM: number | null; movingSeconds: number | null };
    expect(row.leaguesM).toBeNull();
    expect(row.movingSeconds).toBeNull();
  });

  test("getCompletedSessionById returns null for missing", async () => {
    const completed = require("../db/completed") as typeof import("../db/completed");
    expect(await completed.getCompletedSessionById(999999)).toBeNull();
  });

  /**
   * The journal listed a row the detail screen then refused to open: the head was carried on
   * every exercise row, so a session with none came back as "Session not found" while its card
   * was still on screen. A session that lost its quest keeps its date, its duration and its
   * difficulty, and one that lost its exercises keeps all three too.
   */
  test("a session with nothing left under it still opens", async () => {
    const completed = require("../db/completed") as typeof import("../db/completed");
    t.sqlite.exec("DELETE FROM completed_exercises");
    t.sqlite.exec("DELETE FROM completed_sessions");
    const now = Math.floor(Date.now() / 1000);

    // A null `questId` is what deleting a quest leaves behind: the column is ON DELETE SET NULL,
    // so the session outlives the template it was generated from.
    t.sqlite
      .prepare(
        `INSERT INTO completed_sessions (id, questId, userLevel, durationSeconds, xpEarned, performedAt)
         VALUES (4242, NULL, 'hard', 1500, 80, ?)`,
      )
      .run(now);

    const session = await completed.getCompletedSessionById(4242);

    expect(session).not.toBeNull();
    expect(session?.userLevel).toBe("hard");
    expect(session?.durationSeconds).toBe(1500);
    expect(session?.performedAt.getTime()).toBe(now * 1000);
    expect(session?.questId).toBeNull();
    expect(session?.exercises).toEqual([]);
  });

  test("the list carries the ground an outing covered, and null for a workout", async () => {
    const { listCompletedSessions } =
      require("../db/completed") as typeof import("../db/completed");
    t.sqlite.exec("DELETE FROM completed_exercises");
    t.sqlite.exec("DELETE FROM completed_sessions");
    const now = Math.floor(Date.now() / 1000);
    t.sqlite
      .prepare(
        "INSERT INTO completed_sessions (userLevel, xpEarned, performedAt, leaguesM) VALUES ('medium', 10, ?, ?)",
      )
      .run(now, 4580);
    t.sqlite
      .prepare(
        "INSERT INTO completed_sessions (userLevel, xpEarned, performedAt) VALUES ('medium', 10, ?)",
      )
      .run(now - 60);

    const rows = await listCompletedSessions();
    expect(new Set(rows.map((r) => r.leaguesM))).toEqual(new Set([4580, null]));
  });
  describe("getStalestQuest", () => {
    const at = (d: Date) => Math.floor(d.getTime() / 1000);
    const questIds = () =>
      (t.sqlite.prepare("SELECT id FROM quests ORDER BY id LIMIT 2").all() as { id: number }[]).map(
        (r) => r.id,
      );
    const log = (questId: number, when: Date) =>
      t.sqlite
        .prepare(
          "INSERT INTO completed_sessions (userLevel, xpEarned, performedAt, questId) VALUES ('medium', 10, ?, ?)",
        )
        .run(at(when), questId);

    beforeEach(() => {
      t.sqlite.exec("DELETE FROM completed_exercises");
      t.sqlite.exec("DELETE FROM completed_sessions");
      jest.useFakeTimers({
        now: new Date(2026, 9, 4, 8, 0),
        doNotFake: ["nextTick", "setImmediate", "queueMicrotask"],
      });
    });
    afterEach(() => jest.useRealTimers());

    // "Yesterday" is a calendar word: 23:00 two evenings ago is 33 hours, and it is not yesterday.
    test("counts calendar days in the hero's timezone, not 24-hour blocks", async () => {
      const { getStalestQuest } = require("../db/completed") as typeof import("../db/completed");
      const [a] = questIds();
      assert(a !== undefined);
      log(a, new Date(2026, 9, 2, 23, 0));
      expect((await getStalestQuest())?.daysAgo).toBe(2);
    });

    // Foreign keys are off on the device: a deleted quest leaves its sessions pointing at nothing,
    // and as the quest nobody does any more it would be the stalest one forever.
    test("skips a quest the hero has deleted", async () => {
      const { getStalestQuest } = require("../db/completed") as typeof import("../db/completed");
      const [a, b] = questIds();
      assert(a !== undefined && b !== undefined);
      log(a, new Date(2026, 9, 1, 12, 0));
      t.sqlite.pragma("foreign_keys = OFF");
      log(999999, new Date(2025, 0, 1, 12, 0));
      t.sqlite.pragma("foreign_keys = ON");
      log(b, new Date(2026, 9, 3, 12, 0));
      expect((await getStalestQuest())?.questId).toBe(a);
    });

    test("an outing is not a quest left behind", async () => {
      const { getStalestQuest } = require("../db/completed") as typeof import("../db/completed");
      const [a, b] = questIds();
      assert(a !== undefined && b !== undefined);
      log(a, new Date(2026, 9, 1, 12, 0));
      t.sqlite
        .prepare(
          "INSERT INTO completed_sessions (userLevel, xpEarned, performedAt, questId, outing) VALUES ('medium', 10, ?, ?, 'walk')",
        )
        .run(at(new Date(2025, 0, 1, 12, 0)), b);
      expect((await getStalestQuest())?.questId).toBe(a);
    });

    // What Home's "done for today" asks: the flame's definition of showing up, since midnight here.
    test("hasSessionToday: a workout or a ten-minute outing today, never yesterday's", async () => {
      const { hasSessionToday } = require("../db/completed") as typeof import("../db/completed");
      const [a] = questIds();
      assert(a !== undefined);
      const outing = (when: Date, movingSeconds: number) =>
        t.sqlite
          .prepare(
            "INSERT INTO completed_sessions (userLevel, xpEarned, performedAt, questId, outing, movingSeconds) VALUES ('medium', 10, ?, ?, 'walk', ?)",
          )
          .run(at(when), a, movingSeconds);

      log(a, new Date(2026, 9, 3, 23, 30));
      outing(new Date(2026, 9, 4, 7, 0), 5 * 60);
      expect(await hasSessionToday()).toBe(false);

      outing(new Date(2026, 9, 4, 7, 30), 10 * 60);
      expect(await hasSessionToday()).toBe(true);

      t.sqlite.exec("DELETE FROM completed_sessions");
      log(a, new Date(2026, 9, 4, 0, 5));
      expect(await hasSessionToday()).toBe(true);
    });
  });
});

/**
 * Weekly volume: the week's work against the week before it, in rep-equivalents. The week is
 * named by an explicit `now` and week start, so no result depends on the real clock: 7 January
 * 2026 is a Wednesday, its Monday-start week begins the 5th, its Sunday-start week the 4th.
 */
describe("weekly volume", () => {
  const t = createTestDb();

  beforeAll(() => {
    jest.resetModules();
    jest.doMock("../db/client", () => clientMock(t));
  });

  beforeEach(() => {
    t.sqlite.exec("DELETE FROM completed_exercises");
    t.sqlite.exec("DELETE FROM completed_sessions");
  });

  afterAll(() => {
    t.close();
  });

  const completed = () => require("../db/completed") as typeof import("../db/completed");
  const exercises = () => require("../db/exercises") as typeof import("../db/exercises");

  async function logSquat(
    at: Date,
    result: { type: "reps" | "time"; value: number },
    byHand?: "session",
  ): Promise<void> {
    const all = await exercises().listExercises();
    const squat = all.find((e) => e.enName === "Squat");
    assert(squat);
    await completed().createCompletedSession({
      questId: null,
      userLevel: "medium",
      durationSeconds: 120,
      xpEarned: 10,
      performedAt: at,
      ...(byHand ? { byHand } : {}),
      exercises: [{ exerciseId: squat.id, sortOrder: 0, result, target: result }],
    });
  }

  // Wednesday 7 January 2026, noon: the Monday-start week began the 5th, the last one the 29th.
  const now = new Date(2026, 0, 7, 12, 0);

  test("this week against last week, in rep-equivalents", async () => {
    await logSquat(new Date(2026, 0, 6, 12, 0), { type: "reps", value: 10 });
    // A 60 s hold counts as twenty reps: three seconds a rep, the work-unit rule.
    await logSquat(new Date(2026, 0, 5, 12, 0), { type: "time", value: 60 });
    await logSquat(new Date(2025, 11, 30, 12, 0), { type: "reps", value: 6 });
    // The week before last: a hundred reps that belong to no week in the comparison.
    await logSquat(new Date(2025, 11, 28, 12, 0), { type: "reps", value: 100 });

    expect(await completed().getWeeklyVolume(now, 1)).toEqual({
      thisWeek: 30,
      lastWeek: 6,
      beatsLastWeek: true,
    });
  });

  test("a bigger last week is not beaten", async () => {
    await logSquat(new Date(2026, 0, 6, 12, 0), { type: "reps", value: 5 });
    await logSquat(new Date(2025, 11, 30, 12, 0), { type: "reps", value: 20 });

    expect(await completed().getWeeklyVolume(now, 1)).toEqual({
      thisWeek: 5,
      lastWeek: 20,
      beatsLastWeek: false,
    });
  });

  test("a first week with no last week to beat is not a record", async () => {
    await logSquat(new Date(2026, 0, 6, 12, 0), { type: "reps", value: 10 });

    expect(await completed().getWeeklyVolume(now, 1)).toEqual({
      thisWeek: 10,
      lastWeek: 0,
      beatsLastWeek: false,
    });
  });

  test("a session written down by hand adds no volume", async () => {
    await logSquat(new Date(2026, 0, 6, 12, 0), { type: "reps", value: 10 });
    await logSquat(new Date(2026, 0, 6, 12, 0), { type: "reps", value: 50 }, "session");

    expect((await completed().getWeeklyVolume(now, 1)).thisWeek).toBe(10);
  });

  test("the week starts where the hero's language starts it", async () => {
    await logSquat(new Date(2026, 0, 4, 12, 0), { type: "reps", value: 7 });
    await logSquat(new Date(2026, 0, 5, 12, 0), { type: "reps", value: 3 });

    // Monday start: the Sunday session is last week's.
    expect(await completed().getWeeklyVolume(now, 1)).toEqual({
      thisWeek: 3,
      lastWeek: 7,
      beatsLastWeek: false,
    });
    // Sunday start: it is this week's.
    expect(await completed().getWeeklyVolume(now, 0)).toEqual({
      thisWeek: 10,
      lastWeek: 0,
      beatsLastWeek: false,
    });
  });
});
