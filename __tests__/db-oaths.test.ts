import { clientMock, createTestDb } from "./helpers/testDb";

describe("db/oaths", () => {
  const t = createTestDb();

  beforeAll(() => {
    jest.resetModules();
    jest.doMock("../db/client", () => clientMock(t));
  });

  afterAll(() => {
    t.close();
  });

  beforeEach(() => {
    t.sqlite.exec("DELETE FROM completed_exercises");
    t.sqlite.exec("DELETE FROM completed_sessions");
    t.sqlite.exec("DELETE FROM user_preferences");
  });

  function oaths() {
    return require("../db/oaths") as typeof import("../db/oaths");
  }

  /**
   * Log a session `daysAgo` days back, for the week-counting metric.
   * `performedAt` is declared `mode: "timestamp"`, i.e. seconds — writing raw milliseconds here
   * would put every session tens of thousands of years in the future and quietly break the maths.
   */
  function logSessionAt(daysAgo: number): void {
    const at = Math.floor((Date.now() - daysAgo * 24 * 60 * 60 * 1000) / 1000);
    t.sqlite
      .prepare(
        "INSERT INTO completed_sessions (userLevel, xpEarned, performedAt) VALUES ('medium', 10, ?)",
      )
      .run(at);
  }

  /** Insert a session with one exercise result. Returns the session id. */
  function logExercise(
    exerciseId: number,
    resultValue: number,
    resultType: "reps" | "time" = "reps",
  ): number {
    const now = Date.now();
    const info = t.sqlite
      .prepare(
        "INSERT INTO completed_sessions (userLevel, xpEarned, performedAt) VALUES ('medium', 10, ?)",
      )
      .run(now);
    const sessionId = Number(info.lastInsertRowid);
    t.sqlite
      .prepare(
        `INSERT INTO completed_exercises
           (sessionId, exerciseId, roundIndex, sortOrder, resultType, resultValue, performedAt)
         VALUES (?, ?, 0, 0, ?, ?, ?)`,
      )
      .run(sessionId, exerciseId, resultType, resultValue, now);
    return sessionId;
  }

  test("no oath sworn yields no progress", async () => {
    const o = oaths();
    expect(await o.getOath()).toBeNull();
    expect(await o.getOathProgress()).toBeNull();
    expect(await o.checkOathFulfilled()).toBeNull();
  });

  test("exercise_pr tracks the best single result, not the sum", async () => {
    const o = oaths();
    await o.swearOath({ metric: "exercise_pr", target: 10, exerciseId: 1 });

    logExercise(1, 4);
    logExercise(1, 7);

    const progress = await o.getOathProgress();
    expect(progress?.current).toBe(7);
    expect(progress?.progress).toBe(70);
    expect(progress?.isFulfilled).toBe(false);
  });

  test("exercise_volume sums every result for that exercise only", async () => {
    const o = oaths();
    await o.swearOath({ metric: "exercise_volume", target: 100, exerciseId: 1 });

    logExercise(1, 30);
    logExercise(1, 20);
    logExercise(2, 500); // different exercise, must not count

    const progress = await o.getOathProgress();
    expect(progress?.current).toBe(50);
  });

  // BUG-009, the half of it that is a summation: seconds have to become rep-equivalents before
  // they join reps in a total, or "1000 push-ups" could be finished by planking.
  test("exercise_volume converts holds to rep-equivalents before summing", async () => {
    const o = oaths();
    await o.swearOath({ metric: "exercise_volume", target: 100, exerciseId: 1 });

    logExercise(1, 30); // reps
    logExercise(1, 60, "time"); // 60 s -> 20

    expect((await o.getOathProgress())?.current).toBe(50);
  });

  // BUG-009, the half that is NOT a summation. A PR target is written in the exercise's own
  // unit — `lsit_30` means a 30-second hold — so converting here would report 10 of 30 for an
  // oath already met. The fix is only to stop letting a stray set logged in the other unit
  // outrank every honest attempt.
  test("exercise_pr keeps the exercise's own unit rather than converting", async () => {
    const o = oaths();
    await o.swearOath({ metric: "exercise_pr", target: 30, exerciseId: 1 });

    logExercise(1, 25, "time");
    logExercise(1, 30, "time");

    const progress = await o.getOathProgress();
    expect(progress?.current).toBe(30); // the hold itself, not 30/3
    expect(progress?.isFulfilled).toBe(true);
  });

  test("exercise_pr ignores a set logged in the minority unit", async () => {
    const o = oaths();
    await o.swearOath({ metric: "exercise_pr", target: 30, exerciseId: 1 });

    // Three honest holds and one stray rep-logged set that would otherwise be the "record".
    logExercise(1, 20, "time");
    logExercise(1, 22, "time");
    logExercise(1, 25, "time");
    logExercise(1, 99, "reps");

    expect((await o.getOathProgress())?.current).toBe(25);
  });

  test("fulfilment fires exactly once", async () => {
    const o = oaths();
    await o.swearOath({ metric: "exercise_pr", target: 10, exerciseId: 1 });

    logExercise(1, 8);
    expect(await o.checkOathFulfilled()).toBeNull();

    logExercise(1, 10);
    const fulfilled = await o.checkOathFulfilled();
    expect(fulfilled).not.toBeNull();
    expect(fulfilled?.oath.fulfilledAt).toBeTruthy();
    expect(fulfilled?.isFulfilled).toBe(true);

    // Second check on the same fulfilled oath must stay silent.
    expect(await o.checkOathFulfilled()).toBeNull();
  });

  // Regression: crediting the oath's XP bonus used to happen after fulfilledAt was already
  // persisted, and a fulfilled oath is a no-op on every later call — a crash between the two
  // writes lost the bonus forever. payBonus now runs in the same transaction, so a failed
  // credit must leave the oath un-fulfilled and retryable.
  test("a failed bonus credit must not mark the oath fulfilled", async () => {
    const o = oaths();
    await o.swearOath({ metric: "exercise_pr", target: 10, exerciseId: 1 });
    logExercise(1, 10);

    await expect(
      // biome-ignore lint/suspicious/useAwait: matches checkOathFulfilled's payBonus: () => Promise<string | null>
      o.checkOathFulfilled(async () => {
        throw new Error("simulated crash while crediting the bonus");
      }),
    ).rejects.toThrow("simulated crash while crediting the bonus");

    expect(await o.getOath()).toMatchObject({ fulfilledAt: null });

    let credited = false;
    // biome-ignore lint/suspicious/useAwait: matches checkOathFulfilled's payBonus: () => Promise<string | null>
    const fulfilled = await o.checkOathFulfilled(async () => {
      credited = true;
      return null;
    });
    expect(credited).toBe(true);
    expect(fulfilled?.isFulfilled).toBe(true);
  });

  /**
   * One oath bonus a calendar week. Nothing stops a hero from swearing an oath one session away,
   * then another: at 547 sessions "548" paid 250 XP and "549" paid it again the session after.
   */
  describe("the bonus is paid once a week", () => {
    function completed() {
      return require("../db/completed") as typeof import("../db/completed");
    }

    // Never reused: a discarded session's uuid must not come back as the next one's.
    let minted = 0;

    function totalXp(): number {
      return (
        t.sqlite.prepare("SELECT sum(xpEarned) AS xp FROM completed_sessions").get() as {
          xp: number;
        }
      ).xp;
    }

    function xpOf(sessionId: number): number {
      return (
        t.sqlite
          .prepare("SELECT xpEarned AS xp FROM completed_sessions WHERE id = ?")
          .get(sessionId) as { xp: number }
      ).xp;
    }

    /**
     * Swear "one more session", log it, and pay the way `saveSession` does: the real
     * `addBonusXpToSession`, on the session's own row. `paid` is read back off that row.
     */
    async function keepOneMore(): Promise<{ fulfilled: boolean; paid: boolean; id: number }> {
      const o = oaths();
      const done = (
        t.sqlite.prepare("SELECT count(*) AS n FROM completed_sessions").get() as { n: number }
      ).n;
      await o.swearOath({ metric: "sessions", target: done + 1 });
      const id = Number(
        t.sqlite
          .prepare(
            "INSERT INTO completed_sessions (userLevel, xpEarned, performedAt, uuid) VALUES ('medium', 10, ?, ?)",
          )
          .run(Math.floor(Date.now() / 1000), `session-${++minted}`).lastInsertRowid,
      );
      const progress = await o.checkOathFulfilled((tx) =>
        completed().addBonusXpToSession(id, o.OATH_XP_BONUS, tx),
      );
      return { fulfilled: progress?.isFulfilled === true, paid: xpOf(id) > 10, id };
    }

    function setBonusAt(daysFromNow: number): void {
      const at = new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000).toISOString();
      t.sqlite
        .prepare("INSERT OR REPLACE INTO user_preferences (key, value) VALUES ('oathBonusAt', ?)")
        .run(at);
    }

    test("a second oath kept the same week is fulfilled, and pays nothing", async () => {
      expect(await keepOneMore()).toMatchObject({ fulfilled: true, paid: true });
      expect(await keepOneMore()).toMatchObject({ fulfilled: true, paid: false });
    });

    /**
     * `isFulfilled` is derived, but the bonus is written only when something calls
     * `checkOathFulfilled`. An oath that tips over elsewhere (a flame reaching its day on a rest
     * day, a set corrected in the journal) reads "fulfilled" and was then overwritten, or erased,
     * without its XP. Replacing or abandoning an oath settles the old one first.
     */
    describe("an oath that tipped over unseen is paid before it is replaced or abandoned", () => {
      /** Swear "one more session", then log it the way nobody checks: no `checkOathFulfilled`. */
      async function tipOverUnseen(): Promise<number> {
        const done = (
          t.sqlite.prepare("SELECT count(*) AS n FROM completed_sessions").get() as { n: number }
        ).n;
        await oaths().swearOath({ metric: "sessions", target: done + 1 });
        return Number(
          t.sqlite
            .prepare(
              "INSERT INTO completed_sessions (userLevel, xpEarned, performedAt, uuid) VALUES ('medium', 10, ?, ?)",
            )
            .run(Math.floor(Date.now() / 1000), `session-${++minted}`).lastInsertRowid,
        );
      }

      const bonusStamp = () =>
        t.sqlite.prepare("SELECT value FROM user_preferences WHERE key = 'oathBonusAt'").get();

      test("swearing over it pays the latest session, once", async () => {
        const id = await tipOverUnseen();
        expect((await oaths().getOathProgress())?.isFulfilled).toBe(true);
        expect(xpOf(id)).toBe(10);

        await oaths().swearOath({ metric: "sessions", target: 500 });

        expect(xpOf(id)).toBe(10 + oaths().OATH_XP_BONUS);
        expect((await oaths().getOath())?.target).toBe(500);
        expect(bonusStamp()).toBeDefined();
      });

      test("abandoning it pays it too", async () => {
        const id = await tipOverUnseen();
        await oaths().breakOath();
        expect(xpOf(id)).toBe(10 + oaths().OATH_XP_BONUS);
        expect(await oaths().getOath()).toBeNull();
      });

      test("the bonus goes to the latest session, not the first", async () => {
        const first = await tipOverUnseen();
        t.sqlite.prepare("UPDATE completed_sessions SET performedAt = performedAt - 86400").run();
        const latest = Number(
          t.sqlite
            .prepare(
              "INSERT INTO completed_sessions (userLevel, xpEarned, performedAt, uuid) VALUES ('medium', 10, ?, 'later')",
            )
            .run(Math.floor(Date.now() / 1000)).lastInsertRowid,
        );
        await oaths().breakOath();
        expect(xpOf(latest)).toBe(10 + oaths().OATH_XP_BONUS);
        expect(xpOf(first)).toBe(10);
      });

      test("an oath not yet kept pays nothing", async () => {
        await oaths().swearOath({ metric: "sessions", target: 100 });
        logSessionAt(0);
        await oaths().swearOath({ metric: "sessions", target: 200 });
        await oaths().breakOath();
        expect(totalXp()).toBe(10);
        expect(bonusStamp()).toBeUndefined();
      });

      test("an oath already paid is not paid again", async () => {
        const { id } = await keepOneMore();
        await oaths().swearOath({ metric: "sessions", target: 900 });
        await oaths().breakOath();
        expect(xpOf(id)).toBe(10 + oaths().OATH_XP_BONUS);
      });

      test("a week already paid settles the oath without a second bonus", async () => {
        await keepOneMore();
        const id = await tipOverUnseen();
        await oaths().breakOath();
        expect(xpOf(id)).toBe(10);
      });

      test("invalid input to swearOath writes nothing, the old oath stays unpaid", async () => {
        const id = await tipOverUnseen();
        await expect(oaths().swearOath({ metric: "sessions", target: 0 })).rejects.toThrow();
        await expect(oaths().swearOath({ metric: "exercise_pr", target: 5 })).rejects.toThrow();
        expect(xpOf(id)).toBe(10);
        expect(bonusStamp()).toBeUndefined();
      });

      test("an oath already met when sworn pays nothing without a session since", async () => {
        logSessionAt(30);
        const before = totalXp();
        await oaths().swearOath({ metric: "sessions", target: 1 });
        await oaths().breakOath();
        await oaths().swearOath({ metric: "sessions", target: 1 });
        await oaths().swearOath({ metric: "sessions", target: 2 });
        expect(totalXp()).toBe(before);
        expect(bonusStamp()).toBeUndefined();
      });

      test("with an empty journal there is nothing to pay and nothing throws", async () => {
        await oaths().swearOath({ metric: "leagues", target: 1 });
        await oaths().breakOath();
        expect(await oaths().getOath()).toBeNull();
      });
    });

    // Its 250 XP left with the row, so the week is open again: "don't keep it" on a short
    // session would otherwise spend the week for nothing.
    test("discarding the session that carried the bonus gives the week back", async () => {
      const first = await keepOneMore();
      expect(first.paid).toBe(true);
      await completed().deleteSession(first.id);
      expect(await keepOneMore()).toMatchObject({ fulfilled: true, paid: true });
      // Sworn, kept, discarded, sworn again, kept: one bonus in the journal, not two.
      expect(totalXp()).toBe(10 + oaths().OATH_XP_BONUS);
    });

    test("the bonus never lifts a row above the session ceiling", async () => {
      const { MAX_SESSION_XP } = require("../db/xp") as typeof import("../db/xp");
      const { id } = await keepOneMore();
      t.sqlite
        .prepare("UPDATE completed_sessions SET xpEarned = ? WHERE id = ?")
        .run(MAX_SESSION_XP - 100, id);
      await completed().addBonusXpToSession(id, 250);
      expect(xpOf(id)).toBe(MAX_SESSION_XP);
    });

    // The bug as it was reported: at 547 sessions, "548" paid 250 XP and "549" paid it again.
    test("at 547 sessions, swearing 548 then 549 pays once", async () => {
      const insert = t.sqlite.prepare(
        "INSERT INTO completed_sessions (userLevel, xpEarned, performedAt) VALUES ('medium', 0, ?)",
      );
      for (let i = 0; i < 547; i++) insert.run(1_700_000_000 + i);

      const first = await keepOneMore();
      const second = await keepOneMore();
      expect([first.paid, second.paid]).toEqual([true, false]);
      expect(totalXp()).toBe(10 + 10 + oaths().OATH_XP_BONUS);
    });

    // French weeks start on Monday: Sunday's oath and Monday's are two weeks, both paid.
    test("a Sunday then the Monday after: both pay", async () => {
      t.sqlite
        .prepare("INSERT OR REPLACE INTO user_preferences (key, value) VALUES ('language', 'fr')")
        .run();
      // Only the clock: the database and its promises keep their real timers.
      const onlyDate = {
        doNotFake: [
          "nextTick",
          "queueMicrotask",
          "setImmediate",
          "clearImmediate",
          "setTimeout",
          "clearTimeout",
          "setInterval",
          "clearInterval",
          "performance",
          "hrtime",
        ] as const,
      };
      try {
        jest.useFakeTimers({
          ...onlyDate,
          doNotFake: [...onlyDate.doNotFake],
          now: new Date(2026, 9, 11, 18),
        });
        expect((await keepOneMore()).paid).toBe(true);
        expect((await keepOneMore()).paid).toBe(false); // same Sunday
        jest.setSystemTime(new Date(2026, 9, 12, 7));
        expect((await keepOneMore()).paid).toBe(true);
      } finally {
        jest.useRealTimers();
      }
    });

    test("breaking an oath in between does not reopen the week", async () => {
      expect(await keepOneMore()).toMatchObject({ fulfilled: true, paid: true });
      await oaths().swearOath({ metric: "sessions", target: 999 });
      await oaths().breakOath();
      expect(await keepOneMore()).toMatchObject({ fulfilled: true, paid: false });
    });

    test("a bonus paid another week does not spend this one", async () => {
      setBonusAt(-8);
      expect(await keepOneMore()).toMatchObject({ fulfilled: true, paid: true });
    });

    test("a date in the future (a clock since set back) blocks nothing", async () => {
      setBonusAt(30);
      expect(await keepOneMore()).toMatchObject({ fulfilled: true, paid: true });
    });

    test("a credit that failed leaves the week open", async () => {
      const o = oaths();
      await o.swearOath({ metric: "sessions", target: 1 });
      logSessionAt(0);
      await expect(
        // biome-ignore lint/suspicious/useAwait: matches checkOathFulfilled's payBonus: () => Promise<string | null>
        o.checkOathFulfilled(async () => {
          throw new Error("crash");
        }),
      ).rejects.toThrow("crash");
      let paid = false;
      // biome-ignore lint/suspicious/useAwait: matches checkOathFulfilled's payBonus: () => Promise<string | null>
      await o.checkOathFulfilled(async () => {
        paid = true;
        return null;
      });
      expect(paid).toBe(true);
    });
  });

  test("progress is clamped once the target is passed", async () => {
    const o = oaths();
    await o.swearOath({ metric: "sessions", target: 2 });

    logExercise(1, 5);
    logExercise(1, 5);
    logExercise(1, 5);

    const progress = await o.getOathProgress();
    expect(progress?.current).toBe(3);
    expect(progress?.progress).toBe(100);
    expect(progress?.isFulfilled).toBe(true);
  });

  test("swearing again replaces the previous oath", async () => {
    const o = oaths();
    await o.swearOath({ metric: "sessions", target: 5 });
    await o.swearOath({ metric: "streak", target: 30 });

    const oath = await o.getOath();
    expect(oath?.metric).toBe("streak");
    expect(oath?.target).toBe(30);
  });

  test("rejects an exercise metric with no exercise, and a non-positive target", async () => {
    const o = oaths();
    await expect(o.swearOath({ metric: "exercise_pr", target: 10 })).rejects.toThrow();
    await expect(o.swearOath({ metric: "sessions", target: 0 })).rejects.toThrow();
  });

  test("breakOath clears it", async () => {
    const o = oaths();
    await o.swearOath({ metric: "sessions", target: 5 });
    await o.breakOath();
    expect(await o.getOath()).toBeNull();
  });

  test("every preset is a unique, valid, swearable oath", async () => {
    const o = oaths();

    const ids = o.OATH_PRESETS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);

    // Exercise metrics must name a seed exercise so the screen can resolve an id.
    expect(
      o.OATH_PRESETS.filter(
        (p) => o.oathNeedsExercise(p.metric) && typeof p.exerciseName !== "string",
      ),
    ).toEqual([]);
    for (const p of o.OATH_PRESETS) {
      expect(p.target).toBeGreaterThan(0);
      expect(o.oathMetrics).toContain(p.metric);
      // The weekly metric is the one that needs a quota; the others must not carry one.
      expect(p.weeklyTarget !== undefined).toBe(o.oathNeedsWeeklyTarget(p.metric));
      // The preset's shape must swear without throwing (exercise id stubbed here).
      await o.swearOath({
        metric: p.metric,
        target: p.target,
        exerciseId: o.oathNeedsExercise(p.metric) ? 1 : null,
      });
      const oath = await o.getOath();
      expect(oath?.metric).toBe(p.metric);
      expect(oath?.target).toBe(p.target);
    }
  });

  test("an oath bonus added to the tip-over session lands in total XP", async () => {
    const o = oaths();
    const completed = require("../db/completed") as typeof import("../db/completed");
    const userLevel = require("../db/userLevel") as typeof import("../db/userLevel");

    await o.swearOath({ metric: "sessions", target: 1 });
    const sessionId = logExercise(1, 5); // one session, xpEarned 10 (from the helper)

    expect(await o.checkOathFulfilled()).not.toBeNull();

    const before = await userLevel.getTotalXp();
    await completed.addBonusXpToSession(sessionId, o.OATH_XP_BONUS);
    const after = await userLevel.getTotalXp();

    expect(after - before).toBe(o.OATH_XP_BONUS);
  });

  test("corrupted stored value is treated as no oath", async () => {
    const o = oaths();
    const prefs = require("../db/preferences") as typeof import("../db/preferences");
    await prefs.setPreference("oath", "{not json");
    expect(await o.getOath()).toBeNull();
  });

  // BUG-016. Valid JSON with a key missing is not "corrupted" — it parses, it validates, and
  // it used to poison everything downstream. These are the blobs an older build could leave.
  describe("a structurally valid but incomplete blob", () => {
    async function store(blob: Record<string, unknown>) {
      const prefs = require("../db/preferences") as typeof import("../db/preferences");
      await prefs.setPreference("oath", JSON.stringify(blob));
    }

    // `undefined !== null` is true, so checkOathFulfilled saw an oath already fulfilled and
    // returned early forever: the oath could reach its target and never fire.
    test("a missing fulfilledAt does not make the oath permanently unfulfillable", async () => {
      const o = oaths();
      await store({ metric: "exercise_pr", exerciseId: 1, target: 10, swornAt: "2026-01-01" });

      expect((await o.getOath())?.fulfilledAt).toBeNull();

      logExercise(1, 12);
      expect(await o.checkOathFulfilled()).not.toBeNull();
    });

    test("a missing exerciseId reads back as null", async () => {
      const o = oaths();
      await store({ metric: "exercise_pr", target: 10, swornAt: "2026-01-01" });

      expect((await o.getOath())?.exerciseId).toBeNull();
      expect((await o.getOathProgress())?.current).toBe(0);
    });

    // The switch in measure() has no default; an unknown metric returned undefined and every
    // number derived from it became NaN.
    test("an unknown metric is rejected outright", async () => {
      const o = oaths();
      await store({ metric: "reps", target: 10, swornAt: "2026-01-01" });

      expect(await o.getOath()).toBeNull();
      expect(await o.getOathProgress()).toBeNull();
    });
  });

  test("leagues count the ground written on sessions, in whole leagues", async () => {
    const { swearOath, getOathProgress } = oaths();
    const now = Math.floor(Date.now() / 1000);
    const insert = t.sqlite.prepare(
      "INSERT INTO completed_sessions (userLevel, xpEarned, performedAt, leaguesM) VALUES ('medium', 10, ?, ?)",
    );
    insert.run(now - 120, 2500);
    insert.run(now - 60, 3000);
    logSessionAt(1); // a workout, no ground

    await swearOath({ metric: "leagues", target: 50, exerciseId: null });
    const progress = await getOathProgress();
    expect(progress?.current).toBe(5);
    expect(progress?.isFulfilled).toBe(false);
  });

  /**
   * The ready-made deck against a journal that has already been past it. Hard-coded targets are
   * how "50 sessions" reached a hero at 547: an oath fulfilled by the tap that swore it.
   */
  describe("standingForPreset", () => {
    const sessions50 = { id: "sessions_50", metric: "sessions", target: 50 } as const;

    test("a target still ahead is left exactly as written", async () => {
      for (let i = 0; i < 12; i++) logSessionAt(i);

      expect(await oaths().standingForPreset(sessions50, null)).toEqual({
        current: 12,
        target: 50,
      });
    });

    test("a target already passed climbs to the next step of the preset's own size", async () => {
      for (let i = 0; i < 60; i++) logSessionAt(i);

      expect(await oaths().standingForPreset(sessions50, null)).toEqual({
        current: 60,
        target: 100,
      });
    });

    test("standing exactly on the target still gets a target ahead of it", async () => {
      for (let i = 0; i < 50; i++) logSessionAt(i);

      expect((await oaths().standingForPreset(sessions50, null)).target).toBe(100);
    });

    // The 2026-10-03 audit offered "550 sessions, now at 547 / 550": a finish line three sessions
    // off is already won, and the tap that swore it fulfilled it the next day.
    test("a hero within a tenth of the next step is offered the step after", async () => {
      for (let i = 0; i < 547; i++) logSessionAt(i);

      expect(await oaths().standingForPreset(sessions50, null)).toEqual({
        current: 547,
        target: 600,
      });
    });

    test("a target still ahead but nearly reached is also pushed on", async () => {
      for (let i = 0; i < 46; i++) logSessionAt(i);

      expect((await oaths().standingForPreset(sessions50, null)).target).toBe(100);
    });

    test("the weekly promise has no standing to show: its weeks start at the swear", async () => {
      for (let i = 0; i < 60; i++) logSessionAt(i);

      expect(
        await oaths().standingForPreset(
          { id: "weekly_3x_8w", metric: "weekly_sessions", target: 8, weeklyTarget: 3 },
          null,
        ),
      ).toEqual({ current: null, target: 8 });
    });
  });

  describe("weekly_sessions", () => {
    /**
     * Absolute dates, not `daysAgo` offsets. Weeks are calendar weeks now, so an offset-based
     * test asserts a different bucketing depending on the weekday the suite happens to run on:
     * both forgiveness tests below return the wrong count on a Friday when written that way.
     * Nothing here reads the clock, so pinning the dates costs nothing and removes the flake.
     *
     * The reference week is Sun 2026-08-23 to Sat 2026-08-29.
     */
    const MON = "2026-08-24T18:00:00";
    const TUE = "2026-08-25T18:00:00";
    const SAT = "2026-08-29T10:00:00";

    /** `performedAt` is `mode: "timestamp"`, i.e. seconds. Milliseconds land in year 57000. */
    function logSessionOn(iso: string): void {
      t.sqlite
        .prepare(
          "INSERT INTO completed_sessions (userLevel, xpEarned, performedAt) VALUES ('medium', 10, ?)",
        )
        .run(Math.floor(new Date(iso).getTime() / 1000));
    }

    function setLanguage(language: string): void {
      t.sqlite
        .prepare("INSERT OR REPLACE INTO user_preferences (key, value) VALUES ('language', ?)")
        .run(language);
    }

    /**
     * Swear the oath as if it had been made on `iso`. `weekStartsOn` overrides the anchor
     * `swearOath` froze; `"legacy"` strips it, as on an oath sworn before the field existed.
     */
    async function swearOn(
      iso: string,
      weeklyTarget: number,
      target = 8,
      weekStartsOn?: 0 | 1 | "legacy",
    ) {
      const o = oaths();
      await o.swearOath({ metric: "weekly_sessions", target, weeklyTarget });

      const raw = t.sqlite
        .prepare("SELECT value FROM user_preferences WHERE key = 'oath'")
        .get() as { value: string };
      const stored = JSON.parse(raw.value);
      stored.swornAt = new Date(iso).toISOString();
      if (weekStartsOn === "legacy") delete stored.weekStartsOn;
      else if (weekStartsOn !== undefined) stored.weekStartsOn = weekStartsOn;
      t.sqlite
        .prepare("UPDATE user_preferences SET value = ? WHERE key = 'oath'")
        .run(JSON.stringify(stored));
    }

    // English weeks (Sunday) unless a test says otherwise, so the anchor never depends on
    // whatever `expo-localization` answers inside jest.
    beforeEach(() => setLanguage("en"));

    test("a week only counts once it hits the quota", async () => {
      await swearOn("2026-08-02T09:00:00", 3);

      // Week of Aug 2: three sessions -> counts. Week of Aug 9: two -> does not.
      for (const day of [
        "2026-08-03T18:00:00",
        "2026-08-04T18:00:00",
        "2026-08-05T18:00:00",
        "2026-08-10T18:00:00",
        "2026-08-11T18:00:00",
      ]) {
        logSessionOn(day);
      }

      expect((await oaths().getOathProgress())?.current).toBe(1);
    });

    test("a missed week costs one week and nothing else", async () => {
      await swearOn("2026-08-02T09:00:00", 2);

      // Weeks of Aug 2, Aug 9 and Aug 23 qualify; the week of Aug 16 is skipped entirely.
      for (const day of [
        "2026-08-03T18:00:00",
        "2026-08-04T18:00:00",
        "2026-08-10T18:00:00",
        "2026-08-11T18:00:00",
        "2026-08-24T18:00:00",
        "2026-08-25T18:00:00",
      ]) {
        logSessionOn(day);
      }

      const progress = await oaths().getOathProgress();
      // Three good weeks survive the gap: nothing resets, the miss is just not counted.
      expect(progress?.current).toBe(3);
      expect(progress?.isFulfilled).toBe(false);
    });

    test("it fulfils once enough weeks have qualified", async () => {
      await swearOn("2026-08-16T09:00:00", 2, 2);

      for (const day of [
        "2026-08-17T18:00:00",
        "2026-08-18T18:00:00",
        "2026-08-24T18:00:00",
        "2026-08-25T18:00:00",
      ]) {
        logSessionOn(day);
      }

      const fulfilled = await oaths().checkOathFulfilled();
      expect(fulfilled?.isFulfilled).toBe(true);
      expect(fulfilled?.current).toBe(2);
    });

    /**
     * Issue #65. The hero trained Monday, Tuesday and Saturday, the journal said "3 sessions
     * this week", and the card said 0/8. Weeks used to be rolling 7-day windows anchored on the
     * swear instant, so those three sessions split 2+1 across two buckets and neither reached
     * the quota. Five of the seven possible swear weekdays did that, for the oath's whole life:
     * the lead preset was unfulfillable depending on the day it happened to be sworn.
     */
    test.each([
      ["Sunday", "2026-08-16T09:00:00"],
      ["Monday", "2026-08-17T09:00:00"],
      ["Tuesday", "2026-08-18T09:00:00"],
      ["Wednesday", "2026-08-19T09:00:00"],
      ["Thursday", "2026-08-20T09:00:00"],
      ["Friday", "2026-08-21T09:00:00"],
      ["Saturday", "2026-08-22T09:00:00"],
    ])("three sessions in a week count whatever weekday it was sworn on (%s)", async (_d, iso) => {
      await swearOn(iso, 3);
      for (const day of [MON, TUE, SAT]) logSessionOn(day);

      expect((await oaths().getOathProgress())?.current).toBe(1);
    });

    test("the week the oath was sworn in keeps the sessions already logged in it", async () => {
      // Sworn on the Wednesday, after Monday and Tuesday were already in the journal.
      await swearOn("2026-08-26T09:00:00", 3);
      for (const day of [MON, TUE, SAT]) logSessionOn(day);

      expect((await oaths().getOathProgress())?.current).toBe(1);
    });

    /**
     * Fri/Sat/Sun is one week to a Monday hero and two to a Sunday one, which is the whole
     * reason the anchor is frozen on the oath instead of read from the current language.
     */
    const STRADDLES_SUNDAY = ["2026-08-21T18:00:00", "2026-08-22T18:00:00", "2026-08-23T18:00:00"];

    test("the week start frozen at swear time is the one that counts", async () => {
      await swearOn("2026-08-19T09:00:00", 3, 8, 1);
      for (const day of STRADDLES_SUNDAY) logSessionOn(day);
      expect((await oaths().getOathProgress())?.current).toBe(1);

      await swearOn("2026-08-19T09:00:00", 3, 8, 0);
      expect((await oaths().getOathProgress())?.current).toBe(0);
    });

    test("an oath sworn before the anchor existed falls back to the language", async () => {
      setLanguage("fr");
      await swearOn("2026-08-19T09:00:00", 3, 8, "legacy");
      for (const day of STRADDLES_SUNDAY) logSessionOn(day);
      // French weeks start on Monday, so the three sessions are one week.
      expect((await oaths().getOathProgress())?.current).toBe(1);

      setLanguage("en");
      expect((await oaths().getOathProgress())?.current).toBe(0);
    });

    test("the weekly quota defaults rather than dividing by zero", async () => {
      const o = oaths();
      const oath = await o.swearOath({ metric: "weekly_sessions", target: 4 });
      expect(oath.weeklyTarget).toBe(o.DEFAULT_WEEKLY_TARGET);
    });
  });
});
