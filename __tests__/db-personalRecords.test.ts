import assert from "node:assert/strict";

import { clientMock, createTestDb } from "./helpers/testDb";

/**
 * Any seeded movement will do — these tests are about the fold over `completed_exercises`, not
 * about which exercise it is. `assert` rather than `?? 1`: a fallback id would silently test
 * nothing if the migrations ever stopped seeding a catalogue.
 */
function firstExerciseId(t: ReturnType<typeof createTestDb>): number {
  const row = t.sqlite.prepare("SELECT id FROM exercises LIMIT 1").get() as
    | { id: number }
    | undefined;
  assert(row);
  return row.id;
}

describe("db/personalRecords", () => {
  const t = createTestDb();

  beforeAll(() => {
    jest.resetModules();
    jest.doMock("../db/client", () => clientMock(t));
  });

  afterAll(() => {
    t.close();
  });

  beforeEach(() => {
    t.sqlite.exec(`DELETE FROM completed_exercises`);
    t.sqlite.exec(`DELETE FROM completed_sessions`);
  });

  test("getExerciseHistory returns an empty map for no ids", async () => {
    const { getExerciseHistory } =
      require("../db/personalRecords") as typeof import("../db/personalRecords");
    expect(await getExerciseHistory([])).toEqual(new Map());
  });

  test("getExerciseHistory skips a movement with nothing logged", async () => {
    const { getExerciseHistory } =
      require("../db/personalRecords") as typeof import("../db/personalRecords");
    const history = await getExerciseHistory([999]);

    // Absent, not zero: the screen shows no ghost line at all rather than "last time: 0".
    expect(history.has("999:reps")).toBe(false);
  });

  /**
   * Regression: reps and seconds share the resultValue column, and a pooled max let a 60 s hold
   * outrank every rep set on the same movement and report itself as a rep record.
   */
  test("getExerciseHistory keeps reps and seconds apart", async () => {
    const { getExerciseHistory, ghostKey } =
      require("../db/personalRecords") as typeof import("../db/personalRecords");
    const now = Math.floor(Date.now() / 1000);
    const exerciseId = firstExerciseId(t);

    t.sqlite.exec(`
      INSERT INTO completed_sessions (id, performedAt) VALUES (1, ${now}), (2, ${now + 60});
      INSERT INTO completed_exercises (sessionId, exerciseId, resultType, resultValue, performedAt, sortOrder) VALUES
        (1, ${exerciseId}, 'reps', 12, ${now}, 0),
        (2, ${exerciseId}, 'time', 90, ${now + 60}, 0);
    `);

    const history = await getExerciseHistory([exerciseId]);
    expect(history.get(ghostKey(exerciseId, "reps"))).toMatchObject({ last: 12, best: 12 });
    expect(history.get(ghostKey(exerciseId, "time"))).toMatchObject({ last: 90, best: 90 });
  });

  /**
   * The whole point of the function, and the one thing a naive MAX gets wrong: "what to beat" is
   * the last session, "your record" is all time, and the two are different numbers whenever the
   * hero has had a better day earlier.
   */
  /**
   * The six records this file used to compute were all about a session, and a hero settles those
   * in the first month. A movement's best moves, and names something to do tomorrow.
   */
  test("getMovementRecords lists what can still be beaten, most recently trained first", async () => {
    const { getMovementRecords } =
      require("../db/personalRecords") as typeof import("../db/personalRecords");
    const now = Math.floor(Date.now() / 1000);
    const ids = t.sqlite.prepare("SELECT id FROM exercises ORDER BY id LIMIT 2").all() as {
      id: number;
    }[];
    const [first, second] = ids;
    assert(first);
    assert(second);

    t.sqlite.exec(`
      INSERT INTO completed_sessions (id, performedAt) VALUES
        (1, ${now - 7200}), (2, ${now});
      INSERT INTO completed_exercises (sessionId, exerciseId, resultType, resultValue, performedAt, sortOrder) VALUES
        (1, ${first.id}, 'reps', 25, ${now - 7200}, 0),
        (2, ${first.id}, 'reps', 18, ${now}, 0),
        (1, ${second.id}, 'time', 40, ${now - 7200}, 1);
    `);

    const records = await getMovementRecords();

    // Most recently trained first, and each carries the standing best beside what the last
    // session actually did, which is the pair the exercise page prints.
    expect(records.map((r) => r.exerciseId)).toEqual([first.id, second.id]);
    expect(records[0]).toMatchObject({ type: "reps", best: 25, last: 18 });
    expect(records[1]).toMatchObject({ type: "time", best: 40, last: 40 });
  });

  test("getExerciseSessionBests gives every session of one unit, oldest first", async () => {
    const { getExerciseSessionBests } =
      require("../db/personalRecords") as typeof import("../db/personalRecords");
    const now = Math.floor(Date.now() / 1000);
    const exerciseId = firstExerciseId(t);
    for (let i = 1; i <= 14; i++) {
      t.sqlite.exec(`
        INSERT INTO completed_sessions (id, performedAt) VALUES (${i}, ${now + i * 60});
        INSERT INTO completed_exercises (sessionId, exerciseId, resultType, resultValue, performedAt, sortOrder) VALUES
          (${i}, ${exerciseId}, 'reps', ${i}, ${now + i * 60}, 0),
          (${i}, ${exerciseId}, 'reps', ${i + 100}, ${now + i * 60 + 1}, 1),
          (${i}, ${exerciseId}, 'time', 30, ${now + i * 60}, 2);
      `);
    }

    const points = await getExerciseSessionBests(exerciseId, "reps");

    // Best set per session, the hold kept out, nothing cut.
    expect(points.map((p) => p.sessionId)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
    expect(points[0]?.best).toBe(101);
    expect(await getExerciseSessionBests(exerciseId + 9999, "reps")).toEqual([]);
  });

  test("getMovementRecords dates a record the last time it was reached", async () => {
    const { getMovementRecords } =
      require("../db/personalRecords") as typeof import("../db/personalRecords");
    const now = Math.floor(Date.now() / 1000);
    const exerciseId = firstExerciseId(t);
    t.sqlite.exec(`
      INSERT INTO completed_sessions (id, performedAt) VALUES (1, ${now - 9000}), (2, ${now - 600});
      INSERT INTO completed_exercises (sessionId, exerciseId, resultType, resultValue, performedAt, sortOrder) VALUES
        (1, ${exerciseId}, 'reps', 25, ${now - 9000}, 0),
        (2, ${exerciseId}, 'reps', 25, ${now - 600}, 0);
    `);
    const [record] = await getMovementRecords();
    expect(record?.lastHitAt.getTime()).toBe((now - 600) * 1000);
    expect(record?.lastHitSessionId).toBe(2);
  });

  test("getMovementRecords leaves outings out, they have no record to beat", async () => {
    const { getMovementRecords } =
      require("../db/personalRecords") as typeof import("../db/personalRecords");
    const now = Math.floor(Date.now() / 1000);
    const walk = t.sqlite
      .prepare("SELECT id FROM exercises WHERE style = 'expedition' ORDER BY id LIMIT 1")
      .get() as { id: number } | undefined;
    const lift = t.sqlite
      .prepare("SELECT id FROM exercises WHERE style != 'expedition' ORDER BY id LIMIT 1")
      .get() as { id: number };
    assert(walk);

    t.sqlite.exec(`
      INSERT INTO completed_sessions (id, performedAt) VALUES (1, ${now});
      INSERT INTO completed_exercises (sessionId, exerciseId, resultType, resultValue, performedAt, sortOrder) VALUES
        (1, ${walk.id}, 'time', 1982, ${now}, 0),
        (1, ${lift.id}, 'reps', 10, ${now}, 1);
    `);

    // "Warden's Walk, 1982s" is the seconds a walk happened to last, not a number anyone set out
    // to beat. The session screen keeps its ghost line off an outing for the same reason.
    const records = await getMovementRecords();
    expect(records.map((r) => r.exerciseId)).toEqual([lift.id]);
  });

  test("checkForNewRecords never names a walk's seconds as a record, the same rule", async () => {
    const { checkForNewRecords } =
      require("../db/personalRecords") as typeof import("../db/personalRecords");
    const now = Math.floor(Date.now() / 1000);
    const walk = t.sqlite
      .prepare("SELECT id FROM exercises WHERE style = 'expedition' ORDER BY id LIMIT 1")
      .get() as { id: number } | undefined;
    const lift = t.sqlite
      .prepare("SELECT id FROM exercises WHERE style != 'expedition' ORDER BY id LIMIT 1")
      .get() as { id: number };
    assert(walk);

    // Tonight's walk outlasts the last one. The badge would have printed its name as a PR.
    t.sqlite.exec(`
      INSERT INTO completed_sessions (id, performedAt) VALUES (1, ${now - 86400}), (2, ${now});
      INSERT INTO completed_exercises (sessionId, exerciseId, resultType, resultValue, performedAt, sortOrder) VALUES
        (1, ${walk.id}, 'time', 900, ${now - 86400}, 0),
        (2, ${walk.id}, 'time', 1982, ${now}, 0),
        (2, ${lift.id}, 'reps', 10, ${now}, 1);
    `);

    const records = await checkForNewRecords(2);
    expect(records.map((r) => r.exerciseId).filter((id) => id !== undefined)).toEqual([lift.id]);
  });

  test("getMovementRecords keeps a movement's reps and its holds apart", async () => {
    const { getMovementRecords } =
      require("../db/personalRecords") as typeof import("../db/personalRecords");
    const now = Math.floor(Date.now() / 1000);
    const row = t.sqlite.prepare("SELECT id FROM exercises ORDER BY id LIMIT 1").get() as {
      id: number;
    };

    t.sqlite.exec(`
      INSERT INTO completed_sessions (id, performedAt) VALUES (1, ${now});
      INSERT INTO completed_exercises (sessionId, exerciseId, resultType, resultValue, performedAt, sortOrder) VALUES
        (1, ${row.id}, 'reps', 12, ${now}, 0),
        (1, ${row.id}, 'time', 90, ${now}, 1);
    `);

    // A plank held for 90 and a plank done for 12 are two records, not one of 90.
    const records = await getMovementRecords();
    expect(records.map((r) => `${r.type}:${r.best}`).sort()).toEqual(["reps:12", "time:90"]);
  });

  test("getExerciseHistory separates the last session from the all-time best", async () => {
    const { getExerciseHistory, ghostKey } =
      require("../db/personalRecords") as typeof import("../db/personalRecords");
    const now = Math.floor(Date.now() / 1000);
    const exerciseId = firstExerciseId(t);

    t.sqlite.exec(`
      INSERT INTO completed_sessions (id, performedAt) VALUES
        (1, ${now - 7200}), (2, ${now - 3600}), (3, ${now});
      INSERT INTO completed_exercises (sessionId, exerciseId, resultType, resultValue, performedAt, sortOrder) VALUES
        (1, ${exerciseId}, 'reps', 10, ${now - 7200}, 0),
        (2, ${exerciseId}, 'reps', 25, ${now - 3600}, 0),
        (3, ${exerciseId}, 'reps', 18, ${now}, 0);
    `);

    const history = await getExerciseHistory([exerciseId]);
    expect(history.get(ghostKey(exerciseId, "reps"))).toMatchObject({ last: 18, best: 25 });
    // The date rides along with `last`, not with `best`: it is when the hero last did this, which
    // is what the exercise page prints beside the number.
    expect(history.get(ghostKey(exerciseId, "reps"))?.at).toBe(now * 1000);
    // And the record carries its own day, or "best 25 reps" reads as something done tonight.
    expect(history.get(ghostKey(exerciseId, "reps"))?.bestAt).toBe((now - 3600) * 1000);
  });

  test("getExerciseHistory dates a record from the evening it first fell", async () => {
    const { getExerciseHistory, ghostKey } =
      require("../db/personalRecords") as typeof import("../db/personalRecords");
    const now = Math.floor(Date.now() / 1000);
    const exerciseId = firstExerciseId(t);

    // The same rule the record wall applies: a later equal value never took the record, because
    // `checkForNewRecords` decides one with a strict `>`. So the *earliest* 25 is the day.
    t.sqlite.exec(`
      INSERT INTO completed_sessions (id, performedAt) VALUES
        (1, ${now - 7200}), (2, ${now - 3600}), (3, ${now});
      INSERT INTO completed_exercises (sessionId, exerciseId, resultType, resultValue, performedAt, sortOrder) VALUES
        (1, ${exerciseId}, 'reps', 25, ${now - 7200}, 0),
        (2, ${exerciseId}, 'reps', 25, ${now - 3600}, 0),
        (3, ${exerciseId}, 'reps', 18, ${now}, 0);
    `);

    const history = await getExerciseHistory([exerciseId]);
    expect(history.get(ghostKey(exerciseId, "reps"))?.bestAt).toBe((now - 7200) * 1000);
  });

  test("getExerciseHistory reports the best round of the last session, not its last row", async () => {
    const { getExerciseHistory, ghostKey } =
      require("../db/personalRecords") as typeof import("../db/personalRecords");
    const now = Math.floor(Date.now() / 1000);
    const exerciseId = firstExerciseId(t);

    // A 12/10/8 quest: the hero cleared 12 and faded. Reporting 8 would name a floor they beat
    // twice on the way down.
    t.sqlite.exec(`
      INSERT INTO completed_sessions (id, performedAt) VALUES (1, ${now});
      INSERT INTO completed_exercises (sessionId, exerciseId, roundIndex, resultType, resultValue, performedAt, sortOrder) VALUES
        (1, ${exerciseId}, 0, 'reps', 12, ${now}, 0),
        (1, ${exerciseId}, 1, 'reps', 10, ${now + 1}, 0),
        (1, ${exerciseId}, 2, 'reps', 8, ${now + 2}, 0);
    `);

    const history = await getExerciseHistory([exerciseId]);
    expect(history.get(ghostKey(exerciseId, "reps"))).toMatchObject({ last: 12, best: 12 });
  });

  test("getExerciseHistory breaks a same-second tie on the session id", async () => {
    const { getExerciseHistory, ghostKey } =
      require("../db/personalRecords") as typeof import("../db/personalRecords");
    const now = Math.floor(Date.now() / 1000);
    const exerciseId = firstExerciseId(t);

    // Two sessions written in the same second share a timestamp, so the timestamp alone leaves
    // the answer up to row order.
    t.sqlite.exec(`
      INSERT INTO completed_sessions (id, performedAt) VALUES (1, ${now}), (2, ${now});
      INSERT INTO completed_exercises (sessionId, exerciseId, resultType, resultValue, performedAt, sortOrder) VALUES
        (1, ${exerciseId}, 'reps', 20, ${now}, 0),
        (2, ${exerciseId}, 'reps', 14, ${now}, 0);
    `);

    const history = await getExerciseHistory([exerciseId]);
    expect(history.get(ghostKey(exerciseId, "reps"))).toMatchObject({ last: 14, best: 20 });
  });

  test("getExerciseHistory takes the later of two sessions on one day, and skips a zero", async () => {
    const { getExerciseHistory, ghostKey } =
      require("../db/personalRecords") as typeof import("../db/personalRecords");
    const morning = Math.floor(new Date(2026, 8, 14, 8, 0).getTime() / 1000);
    const evening = morning + 11 * 3600;
    const exerciseId = firstExerciseId(t);
    const other = exerciseId + 1;

    // Morning 16, evening 11 (the later session is the one to beat, not the day's best), then a
    // set logged at 0 the same night: it did not happen and must neither become `last` nor move
    // `at`. A movement that only ever logged 0 has no ghost at all. The table's CHECK refuses a 0
    // today, so the row is forced in: the read must not lean on the constraint.
    t.sqlite.exec(`
      INSERT INTO completed_sessions (id, performedAt) VALUES
        (1, ${morning}), (2, ${evening}), (3, ${evening + 600});
      INSERT INTO completed_exercises (sessionId, exerciseId, resultType, resultValue, performedAt, sortOrder) VALUES
        (1, ${exerciseId}, 'reps', 16, ${morning}, 0),
        (2, ${exerciseId}, 'reps', 11, ${evening}, 0);
      PRAGMA ignore_check_constraints = ON;
      INSERT INTO completed_exercises (sessionId, exerciseId, resultType, resultValue, performedAt, sortOrder) VALUES
        (3, ${exerciseId}, 'reps', 0, ${evening + 600}, 0),
        (3, ${other}, 'reps', 0, ${evening + 600}, 1);
      PRAGMA ignore_check_constraints = OFF;
    `);

    const history = await getExerciseHistory([exerciseId, other]);
    expect(history.get(ghostKey(exerciseId, "reps"))).toMatchObject({
      last: 11,
      best: 16,
      at: evening * 1000,
      bestAt: morning * 1000,
    });
    expect(history.has(ghostKey(other, "reps"))).toBe(false);
    expect(history.size).toBe(1);
  });

  describe("recent, the marks a target is progressed on", () => {
    const DAY = 86_400;
    const base = Math.floor(Date.now() / 1000) - 30 * DAY;

    function session(id: number, at: number, questId: number | null, userLevel = "medium") {
      t.sqlite
        .prepare(
          "INSERT INTO completed_sessions (id, performedAt, questId, userLevel) VALUES (?, ?, ?, ?)",
        )
        .run(id, at, questId, userLevel);
    }
    function sets(sessionId: number, exerciseId: number, at: number, values: number[], rx: number) {
      values.forEach((value, i) => {
        t.sqlite
          .prepare(
            `INSERT INTO completed_exercises
               (sessionId, exerciseId, resultType, resultValue, performedAt, sortOrder, prescribedValue, targetValue)
             VALUES (?, ?, 'reps', ?, ?, ?, ?, ?)`,
          )
          .run(sessionId, exerciseId, value, at, i, rx, rx);
      });
    }
    function heroQuest(): number {
      const info = t.sqlite
        .prepare(
          "INSERT INTO quests (enTitle, frTitle, enDescription, frDescription, author) VALUES ('Mine', 'Mienne', '', '', 'hero')",
        )
        .run();
      return Number(info.lastInsertRowid);
    }
    function history(exerciseId: number) {
      const { getExerciseHistory, ghostKey } =
        require("../db/personalRecords") as typeof import("../db/personalRecords");
      return getExerciseHistory([exerciseId]).then((h) => h.get(ghostKey(exerciseId, "reps")));
    }

    test("a hero-quest session is the newest: last is its value, recent skips it", async () => {
      const exerciseId = firstExerciseId(t);
      const quest = heroQuest();
      session(1, base, null);
      session(2, base + DAY, quest);
      sets(1, exerciseId, base, [12, 12, 12], 12);
      sets(2, exerciseId, base + DAY, [50, 50], 50);

      const ghost = await history(exerciseId);
      expect(ghost).toMatchObject({ last: 50, best: 50, at: (base + DAY) * 1000 });
      expect(ghost?.recent).toEqual([
        { prescribed: 12, met: true, at: base * 1000, level: "medium" },
      ]);
    });

    test("a session whose quest was deleted counts as seeded", async () => {
      const exerciseId = firstExerciseId(t);
      session(1, base, null);
      sets(1, exerciseId, base, [12, 11], 12);

      expect((await history(exerciseId))?.recent).toEqual([
        { prescribed: 12, met: false, at: base * 1000, level: "medium" },
      ]);
    });

    test("recent keeps three, newest first, and carries the session's level", async () => {
      const exerciseId = firstExerciseId(t);
      [0, 1, 2, 3].forEach((day) => {
        session(day + 1, base + day * DAY, null, day === 3 ? "easy" : "medium");
        sets(day + 1, exerciseId, base + day * DAY, [10 + day], 10 + day);
      });

      const recent = (await history(exerciseId))?.recent ?? [];
      expect(recent.map((m) => m.prescribed)).toEqual([13, 12, 11]);
      expect(recent[0]?.level).toBe("easy");
    });

    test("seasonBest is the best of the sessions inside the season, null outside", async () => {
      const exerciseId = firstExerciseId(t);
      const old = Math.floor(Date.now() / 1000) - 200 * DAY;
      session(1, old, null);
      sets(1, exerciseId, old, [30], 30);
      expect((await history(exerciseId))?.seasonBest).toBeNull();

      session(2, base, null);
      sets(2, exerciseId, base, [12], 12);
      expect(await history(exerciseId)).toMatchObject({ best: 30, seasonBest: 12 });
    });
  });

  function logOuting(leaguesM: number, secondsAgo: number): number {
    const at = Math.floor(Date.now() / 1000) - secondsAgo;
    const info = t.sqlite
      .prepare(
        "INSERT INTO completed_sessions (userLevel, xpEarned, performedAt, leaguesM) VALUES ('medium', 10, ?, ?)",
      )
      .run(at, leaguesM);
    return Number(info.lastInsertRowid);
  }

  test("a longer outing is a new record, with the previous one to beat", async () => {
    const { checkForNewRecords } =
      require("../db/personalRecords") as typeof import("../db/personalRecords");
    logOuting(2500, 120);
    const id = logOuting(4580, 60);
    const records = await checkForNewRecords(id);
    expect(records).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          recordType: "longest_outing",
          newValue: 4580,
          previousValue: 2500,
        }),
      ]),
    );
  });

  test("a workout has no ground, so it never claims the outing record", async () => {
    const { checkForNewRecords } =
      require("../db/personalRecords") as typeof import("../db/personalRecords");
    const now = Math.floor(Date.now() / 1000);

    // A prior outing, so there is a record on the books to (not) beat.
    logOuting(4580, 3600);

    // A workout: no leaguesM at all.
    const info = t.sqlite
      .prepare(
        "INSERT INTO completed_sessions (userLevel, xpEarned, performedAt, durationSeconds) VALUES ('medium', 10, ?, 600)",
      )
      .run(now);
    const id = Number(info.lastInsertRowid);

    const records = await checkForNewRecords(id);
    expect(records.find((r) => r.recordType === "longest_outing")).toBeUndefined();
  });

  test("checkForNewRecords detects longest session PR", async () => {
    const { checkForNewRecords } =
      require("../db/personalRecords") as typeof import("../db/personalRecords");
    const now = Math.floor(Date.now() / 1000);

    // Add an existing session
    t.sqlite.exec(`
      INSERT INTO completed_sessions (id, performedAt, durationSeconds, xpEarned) VALUES
        (1, ${now - 3600}, 600, 100);
    `);

    // Add a new longer session
    t.sqlite.exec(`
      INSERT INTO completed_sessions (id, performedAt, durationSeconds, xpEarned) VALUES
        (2, ${now}, 900, 150);
    `);

    const newRecords = await checkForNewRecords(2);

    // Should detect longest session PR
    const longestPr = newRecords.find((r) => r.recordType === "longest_session");
    expect(longestPr).toBeDefined();
    expect(longestPr?.newValue).toBe(900);
    expect(longestPr?.previousValue).toBe(600);
  });

  test("checkForNewRecords detects exercise PR", async () => {
    const { checkForNewRecords } =
      require("../db/personalRecords") as typeof import("../db/personalRecords");
    const now = Math.floor(Date.now() / 1000);

    const exerciseRow = t.sqlite.prepare(`SELECT id FROM exercises LIMIT 1`).get() as
      | { id: number }
      | undefined;
    const exerciseId = exerciseRow?.id ?? 1;

    // First session with 15 reps
    t.sqlite.exec(`
      INSERT INTO completed_sessions (id, performedAt) VALUES (1, ${now - 3600});
      INSERT INTO completed_exercises (sessionId, exerciseId, resultType, resultValue, performedAt, sortOrder) VALUES
        (1, ${exerciseId}, 'reps', 15, ${now - 3600}, 0);
    `);

    // Second session with 25 reps (PR)
    t.sqlite.exec(`
      INSERT INTO completed_sessions (id, performedAt) VALUES (2, ${now});
      INSERT INTO completed_exercises (sessionId, exerciseId, resultType, resultValue, performedAt, sortOrder) VALUES
        (2, ${exerciseId}, 'reps', 25, ${now}, 0);
    `);

    const newRecords = await checkForNewRecords(2);

    const exercisePr = newRecords.find((r) => r.recordType === "exercise_max_reps");
    expect(exercisePr).toBeDefined();
    expect(exercisePr?.newValue).toBe(25);
    expect(exercisePr?.previousValue).toBe(15);
    expect(exercisePr?.exerciseId).toBe(exerciseId);
  });

  // Regression: a multi-round quest wrote one completed_exercises row per round for the
  // same exercise. Comparing every row against "the rest of history" (not against the
  // other rounds of this same session) flagged the same exercise as a new record once per
  // round instead of once per session.
  test("checkForNewRecords flags a multi-round exercise PR only once", async () => {
    const { checkForNewRecords } =
      require("../db/personalRecords") as typeof import("../db/personalRecords");
    const now = Math.floor(Date.now() / 1000);

    const exerciseRow = t.sqlite.prepare(`SELECT id FROM exercises LIMIT 1`).get() as
      | { id: number }
      | undefined;
    const exerciseId = exerciseRow?.id ?? 1;

    // First time ever doing this exercise, across 3 rounds of the same session.
    t.sqlite.exec(`
      INSERT INTO completed_sessions (id, performedAt) VALUES (1, ${now});
      INSERT INTO completed_exercises (sessionId, exerciseId, roundIndex, resultType, resultValue, performedAt, sortOrder) VALUES
        (1, ${exerciseId}, 0, 'reps', 10, ${now}, 0),
        (1, ${exerciseId}, 1, 'reps', 12, ${now}, 1),
        (1, ${exerciseId}, 2, 'reps', 8, ${now}, 2);
    `);

    const newRecords = await checkForNewRecords(1);

    const exercisePrs = newRecords.filter(
      (r) => r.recordType === "exercise_max_reps" && r.exerciseId === exerciseId,
    );
    expect(exercisePrs).toHaveLength(1);
    expect(exercisePrs[0]?.newValue).toBe(12);
  });

  test("checkForNewRecords returns empty for non-PR session", async () => {
    const { checkForNewRecords } =
      require("../db/personalRecords") as typeof import("../db/personalRecords");
    const now = Math.floor(Date.now() / 1000);

    // Add a long session first
    t.sqlite.exec(`
      INSERT INTO completed_sessions (id, performedAt, durationSeconds, xpEarned) VALUES
        (1, ${now - 3600}, 1200, 300);
    `);

    // Add a shorter session
    t.sqlite.exec(`
      INSERT INTO completed_sessions (id, performedAt, durationSeconds, xpEarned) VALUES
        (2, ${now}, 600, 100);
    `);

    const newRecords = await checkForNewRecords(2);

    // Should not detect any PR for duration or XP (shorter/less than existing)
    const durationPr = newRecords.find((r) => r.recordType === "longest_session");
    const xpPr = newRecords.find((r) => r.recordType === "most_xp");
    expect(durationPr).toBeUndefined();
    expect(xpPr).toBeUndefined();
  });

  /**
   * The answer for a session that broke nothing, which is nearly every session after the first
   * month. Each of these is one of the gates in `getSessionStanding`'s doc comment: without them
   * the card either lies (second of two sessions) or repeats the record badge it sits under.
   */
  describe("getSessionStanding", () => {
    function standing() {
      return (require("../db/personalRecords") as typeof import("../db/personalRecords"))
        .getSessionStanding;
    }

    /** Four sessions on one movement, the last of which is the one being judged. */
    function fourSessions(exerciseId: number, values: [number, number, number, number]): void {
      const now = Math.floor(Date.now() / 1000);
      const rows = values
        .map((v, i) => `(${i + 1}, ${exerciseId}, 'reps', ${v}, ${now + i * 60}, 0)`)
        .join(",\n        ");
      t.sqlite.exec(`
        INSERT INTO completed_sessions (id, performedAt) VALUES
          (1, ${now}), (2, ${now + 60}), (3, ${now + 120}), (4, ${now + 180});
        INSERT INTO completed_exercises (sessionId, exerciseId, resultType, resultValue, performedAt, sortOrder) VALUES
          ${rows};
      `);
    }

    test("names the movement this session placed best on, and how deep the history is", async () => {
      const exerciseId = firstExerciseId(t);
      // 20 stands above tonight's 18; 15 and 10 are below it.
      fourSessions(exerciseId, [20, 15, 10, 18]);

      const result = await standing()(4, []);
      expect(result).toMatchObject({
        exerciseId,
        type: "reps",
        value: 18,
        rank: 2,
        outOf: 4,
        // Lifetime beats the window whenever it is within reach: it is the bigger claim.
        scope: "lifetime",
      });
    });

    /**
     * A lifetime placing is rare by construction: a hero a year into a movement ranks second of
     * forty about never, and the first device run of this showed nothing at all on an ordinary
     * session, which is the failure it exists to fix. Strava labels against a window for the same
     * reason, "2nd fastest this year".
     */
    test("falls back to the last ten when the lifetime placing is out of reach", async () => {
      const exerciseId = firstExerciseId(t);
      const now = Math.floor(Date.now() / 1000);
      // Four strong sessions long ago, then ten weak ones, then tonight's 20: it cannot place
      // lifetime behind 40/39/38/37, and it is the best of the ten that follow.
      const values = [40, 39, 38, 37, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
      t.sqlite.exec(`
        INSERT INTO completed_sessions (id, performedAt) VALUES
          ${values.map((_, i) => `(${i + 1}, ${now + i * 60})`).join(", ")},
          (99, ${now + values.length * 60});
        INSERT INTO completed_exercises (sessionId, exerciseId, resultType, resultValue, performedAt, sortOrder) VALUES
          ${values.map((v, i) => `(${i + 1}, ${exerciseId}, 'reps', ${v}, ${now + i * 60}, 0)`).join(", ")},
          (99, ${exerciseId}, 'reps', 20, ${now + values.length * 60}, 0);
      `);

      const result = await standing()(99, []);
      expect(result).toMatchObject({ scope: "recent", rank: 1, outOf: 10, value: 20 });
    });

    test("a tie ranks behind the session that got there first", async () => {
      const exerciseId = firstExerciseId(t);
      // Tonight's 18 equals session 2's. `>=` puts it third rather than joint second, which is
      // the reading that survives a hero checking the arithmetic.
      fourSessions(exerciseId, [20, 18, 10, 18]);

      expect(await standing()(4, [])).toMatchObject({ rank: 3, outOf: 4 });
    });

    test("says nothing when the hero beat nobody", async () => {
      const { getSessionStanding } =
        require("../db/personalRecords") as typeof import("../db/personalRecords");
      const now = Math.floor(Date.now() / 1000);
      const exerciseId = firstExerciseId(t);

      // Second session ever, and worse than the first. "2nd best in 2 sessions" is second of
      // nothing, and it would fire on the second session every hero ever logs.
      t.sqlite.exec(`
        INSERT INTO completed_sessions (id, performedAt) VALUES (1, ${now}), (2, ${now + 60});
        INSERT INTO completed_exercises (sessionId, exerciseId, resultType, resultValue, performedAt, sortOrder) VALUES
          (1, ${exerciseId}, 'reps', 20, ${now}, 0),
          (2, ${exerciseId}, 'reps', 12, ${now + 60}, 0);
      `);

      expect(await getSessionStanding(2, [])).toBeNull();
    });

    test("says nothing on a night a record fell", async () => {
      const exerciseId = firstExerciseId(t);
      fourSessions(exerciseId, [20, 15, 10, 18]);

      // The same data as the first test, with a record in hand. The badge above already paid
      // this session, and a placing printed beside a record is what makes the record ordinary.
      const result = await standing()(4, [
        {
          isNewRecord: true,
          recordType: "longest_session",
          newValue: 1,
          previousValue: null,
          perSide: false,
        },
      ]);
      expect(result).toBeNull();
    });

    test("ranks a hold against holds, never against reps", async () => {
      const { getSessionStanding } =
        require("../db/personalRecords") as typeof import("../db/personalRecords");
      const now = Math.floor(Date.now() / 1000);
      const exerciseId = firstExerciseId(t);

      // Four sessions of reps around 20, then tonight's 45 second hold, which is the first hold
      // this movement has ever seen. Pooled with the reps it would read as a runaway record; kept
      // apart it is a first attempt with nothing to place against, so the card stays silent.
      t.sqlite.exec(`
        INSERT INTO completed_sessions (id, performedAt) VALUES
          (1, ${now}), (2, ${now + 60}), (3, ${now + 120}), (4, ${now + 180});
        INSERT INTO completed_exercises (sessionId, exerciseId, resultType, resultValue, performedAt, sortOrder) VALUES
          (1, ${exerciseId}, 'reps', 20, ${now}, 0),
          (2, ${exerciseId}, 'reps', 22, ${now + 60}, 0),
          (3, ${exerciseId}, 'reps', 18, ${now + 120}, 0),
          (4, ${exerciseId}, 'time', 45, ${now + 180}, 0);
      `);

      expect(await getSessionStanding(4, [])).toBeNull();
    });

    test("leaves outings out, the same rule getMovementRecords follows", async () => {
      const { getSessionStanding } =
        require("../db/personalRecords") as typeof import("../db/personalRecords");
      const now = Math.floor(Date.now() / 1000);
      const walk = t.sqlite
        .prepare("SELECT id FROM exercises WHERE style = 'expedition' ORDER BY id LIMIT 1")
        .get() as { id: number } | undefined;
      assert(walk);

      // Four walks, tonight's second longest. Seconds spent walking are not a number anyone set
      // out to beat, so "2nd best in 4 sessions" on a walk is a placing in a race nobody entered.
      t.sqlite.exec(`
        INSERT INTO completed_sessions (id, performedAt) VALUES
          (1, ${now}), (2, ${now + 60}), (3, ${now + 120}), (4, ${now + 180});
        INSERT INTO completed_exercises (sessionId, exerciseId, resultType, resultValue, performedAt, sortOrder) VALUES
          (1, ${walk.id}, 'time', 2400, ${now}, 0),
          (2, ${walk.id}, 'time', 900, ${now + 60}, 0),
          (3, ${walk.id}, 'time', 600, ${now + 120}, 0),
          (4, ${walk.id}, 'time', 1800, ${now + 180}, 0);
      `);

      expect(await getSessionStanding(4, [])).toBeNull();
    });
  });
});
