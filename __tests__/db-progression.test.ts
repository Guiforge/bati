import { clientMock, createTestDb } from "./helpers/testDb";

/**
 * The variation ladder (0022). It is a hint, not a gate — these tests assert the reading of it,
 * and there is deliberately nothing here about locking content, because nothing does.
 */
describe("db/exercises — variation ladder", () => {
  const t = createTestDb();

  beforeAll(() => {
    jest.resetModules();
    jest.doMock("../db/client", () => clientMock(t));
  });

  afterEach(() => {
    t.sqlite.exec("DELETE FROM completed_exercises");
    t.sqlite.exec("DELETE FROM completed_sessions");
  });

  afterAll(() => {
    t.close();
  });

  function exercisesApi() {
    return require("../db/exercises") as typeof import("../db/exercises");
  }

  function idOf(enName: string): number {
    return (
      t.sqlite.prepare("SELECT id FROM exercises WHERE enName = ?").get(enName) as { id: number }
    ).id;
  }

  /**
   * Log one session of `exerciseId`, one row per entry in `results` — a three-round quest writes
   * three of them. Returns the session id.
   */
  function logSession(
    exerciseId: number,
    results: number[],
    targetValue: number,
    daysAgo = 0,
  ): number {
    const at = Math.floor(Date.now() / 1000) - daysAgo * 24 * 60 * 60;
    const info = t.sqlite
      .prepare(
        "INSERT INTO completed_sessions (userLevel, xpEarned, performedAt) VALUES ('medium', 10, ?)",
      )
      .run(at);
    const sessionId = Number(info.lastInsertRowid);
    const insert = t.sqlite.prepare(
      `INSERT INTO completed_exercises
         (sessionId, exerciseId, roundIndex, sortOrder, resultType, resultValue, targetType,
          targetValue, performedAt)
       VALUES (?, ?, ?, 0, 'reps', ?, 'reps', ?, ?)`,
    );
    results.forEach((value, roundIndex) => {
      insert.run(sessionId, exerciseId, roundIndex, value, targetValue, at);
    });
    return sessionId;
  }

  /** One session, one round — the common case. */
  const logSet = (
    exerciseId: number,
    resultValue: number,
    targetValue: number,
    daysAgo = 0,
  ): number => logSession(exerciseId, [resultValue], targetValue, daysAgo);

  test("the ladder points at the harder variation, not the easier one", async () => {
    const progression = await exercisesApi().getNextProgression(idOf("Wall Push-Up"));

    expect(progression?.next.enName).toBe("Knee Push-Up");
    expect(progression?.isEarned).toBe(false);
  });

  test("the top of the ladder has nothing after it", async () => {
    expect(await exercisesApi().getNextProgression(idOf("Handstand Push-Up"))).toBeNull();
  });

  test("a rung that forks reports every movement it opens, not just the first", async () => {
    // Push-ups opens Dip, Pike Push-Up and Diamond Push-Up. The page announced Dip alone.
    const step = await exercisesApi().getNextProgression(idOf("Push-ups"));

    expect([step?.next.enName, ...(step?.alsoNext ?? []).map((m) => m.enName)].sort()).toEqual([
      "Diamond Push-Up",
      "Dip",
      "Pike Push-Up",
    ]);
  });

  test("standing on any branch of a fork earns the rung, not only on the first", async () => {
    // A hero doing Diamond Push-Ups was still told to earn Dip: `above` seeded itself with the
    // first successor alone, so the other branches were invisible to it.
    const pushUps = idOf("Push-ups");
    for (let i = 0; i < 3; i++) logSet(idOf("Diamond Push-Up"), 12, 12, i);

    expect((await exercisesApi().getNextProgression(pushUps))?.isEarned).toBe(true);
  });

  test("meeting the target three sessions running earns the next step", async () => {
    const wallPushUp = idOf("Wall Push-Up");
    for (let i = 0; i < 3; i++) logSet(wallPushUp, 12, 12);

    const progression = await exercisesApi().getNextProgression(wallPushUp);
    expect(progression?.metTarget).toBe(3);
    expect(progression?.isEarned).toBe(true);
  });

  test("three rounds of one evening are one session, not three", async () => {
    const wallPushUp = idOf("Wall Push-Up");
    logSession(wallPushUp, [12, 12, 12], 12);

    // A three-round quest writes three rows in a single night. Counting rows promoted a hero
    // after one workout, which is the "program hopping" the research names as mistake number one.
    const progression = await exercisesApi().getNextProgression(wallPushUp);
    expect(progression?.metTarget).toBe(1);
    expect(progression?.isEarned).toBe(false);
  });

  test("one short round costs the whole session", async () => {
    const wallPushUp = idOf("Wall Push-Up");
    logSession(wallPushUp, [12, 12, 8], 12);

    // "3x12 clean reps", not "one good set out of three".
    expect((await exercisesApi().getNextProgression(wallPushUp))?.metTarget).toBe(0);
  });

  test("sessions older than the window stop counting", async () => {
    const wallPushUp = idOf("Wall Push-Up");
    for (let i = 0; i < 3; i++) logSet(wallPushUp, 12, 12, 200 + i);

    // Ability is current, not historical: a streak from last spring is not evidence today.
    const progression = await exercisesApi().getNextProgression(wallPushUp);
    expect(progression?.metTarget).toBe(0);
    expect(progression?.isEarned).toBe(false);
  });

  test("falling short of the target neither counts nor wipes the sessions before it", async () => {
    const wallPushUp = idOf("Wall Push-Up");
    logSet(wallPushUp, 12, 12, 2);
    logSet(wallPushUp, 12, 12, 1);
    logSet(wallPushUp, 8, 12);

    const progression = await exercisesApi().getNextProgression(wallPushUp);
    expect(progression?.metTarget).toBe(2);
    expect(progression?.isEarned).toBe(false);
  });

  // The squat report: the count said "1 more time", and one more clean session did not earn it.
  test("what is left to hit is true, and a hero who misses one in three climbs", async () => {
    const wallPushUp = idOf("Wall Push-Up");
    logSet(wallPushUp, 12, 12, 4);
    logSet(wallPushUp, 8, 12, 3);
    logSet(wallPushUp, 12, 12, 2);

    const api = exercisesApi();
    const pushUps = idOf("Push-ups");
    expect((await api.getNextProgression(wallPushUp))?.metTarget).toBe(2);
    expect((await api.getChainTo(pushUps))?.rungs[0]?.metTarget).toBe(2);
    expect((await api.currentRungFor([pushUps])).get(pushUps)).toBe(wallPushUp);

    logSet(wallPushUp, 12, 12, 1);
    expect((await api.getNextProgression(wallPushUp))?.isEarned).toBe(true);
    expect((await api.currentRungFor([pushUps])).get(pushUps)).toBe(idOf("Knee Push-Up"));
  });

  test("a hero who misses two in three stays on the rung", async () => {
    const wallPushUp = idOf("Wall Push-Up");
    for (let i = 0; i < 9; i++) logSet(wallPushUp, i % 3 === 0 ? 12 : 8, 12, 20 - i);

    const pushUps = idOf("Push-ups");
    expect((await exercisesApi().currentRungFor([pushUps])).get(pushUps)).toBe(wallPushUp);
  });

  describe("the chain up to a movement", () => {
    test("reads easiest first and ends on the movement asked for", async () => {
      const chain = await exercisesApi().getChainTo(idOf("Pull-ups"));

      // Towel Door Row was the first rung until it retired (0086).
      expect(chain?.rungs.map((r) => r.exercise.enName)).toEqual([
        "Table Row",
        "Inverted Row",
        "Dead Hang",
        "Scapular Pull-Up",
        "Negative Pull-Up",
        "Chin-Up",
        "Pull-ups",
      ]);
      // Nothing trained yet: standing on the first rung, not past it.
      expect(chain?.position).toBe(1);
    });

    test("a movement off the ladder has no chain to show", async () => {
      expect(await exercisesApi().getChainTo(idOf("Burpee"))).toBeNull();
    });

    test("the position climbs with each rung mastered", async () => {
      for (let i = 0; i < 3; i++) logSet(idOf("Table Row"), 12, 12);
      for (let i = 0; i < 3; i++) logSet(idOf("Inverted Row"), 12, 12);

      const chain = await exercisesApi().getChainTo(idOf("Pull-ups"));
      expect(chain?.position).toBe(3);
      expect(chain?.rungs[2]?.exercise.enName).toBe("Dead Hang");
    });

    // Rule C, 2026-09-15: this used to read "does not count as the ones below it", and a hero
    // who could do chin-ups was told to do towel rows. What is behind the hero stays there.
    test("mastering a rung out of order puts every rung below it behind the hero", async () => {
      for (let i = 0; i < 3; i++) logSet(idOf("Chin-Up"), 12, 12);

      const chain = await exercisesApi().getChainTo(idOf("Pull-ups"));
      expect(chain?.position).toBe(7);
      expect(chain?.climbed).toBe(false);
      // The rungs skipped are behind, not earned: `isEarned` is still the windowed reading.
      expect(chain?.rungs[0]?.isEarned).toBe(false);
      expect(chain?.rungs[5]?.isEarned).toBe(true);
    });

    test("a hero who owned Wall Push-Up in June and trains Push-ups in September is served Push-ups", async () => {
      // June: Wall Push-Up owned, then never repeated. Knee Push-Up was never logged at all.
      for (let i = 0; i < 3; i++) logSet(idOf("Wall Push-Up"), 12, 12, 95 + i);
      // September: push-ups, one clean session and one short one.
      logSet(idOf("Push-ups"), 12, 12, 3);
      logSet(idOf("Push-ups"), 8, 12, 1);

      const pushUps = idOf("Push-ups");
      // Under the old rule the June sessions had left the window, and the hero was back at the wall.
      expect((await exercisesApi().currentRungFor([pushUps])).get(pushUps)).toBe(pushUps);
      const chain = await exercisesApi().getChainTo(pushUps);
      expect(chain?.position).toBe(3);
      expect(chain?.climbed).toBe(false);
    });

    test("one clean Plank session puts Dead Bug behind the hero", async () => {
      const plank = idOf("Plank");
      logSet(plank, 45, 45);

      const chain = await exercisesApi().getChainTo(plank);
      expect(chain?.rungs.map((r) => r.exercise.enName)).toEqual(["Dead Bug", "Plank"]);
      expect(chain?.position).toBe(2);
      expect((await exercisesApi().currentRungFor([plank])).get(plank)).toBe(plank);
      // The session is on Plank, so Plank itself is not behind yet: one session is not a run.
      expect(chain?.climbed).toBe(false);
    });

    test("the rung below says it is earned once the hero stands above it", async () => {
      const plank = idOf("Plank");
      logSet(plank, 45, 45);

      // Dead Bug was never trained, but it is behind the hero: its next step must not ask for three
      // more Dead Bug sessions while the Plank screen says it is the current one.
      const step = await exercisesApi().getNextProgression(idOf("Dead Bug"));
      expect(step?.next.enName).toBe("Plank");
      expect(step?.isEarned).toBe(true);
    });

    test("a short session on a higher rung puts nothing behind the hero", async () => {
      const plank = idOf("Plank");
      logSet(plank, 20, 45);

      expect((await exercisesApi().getChainTo(plank))?.position).toBe(1);
      expect((await exercisesApi().currentRungFor([plank])).get(plank)).toBe(idOf("Dead Bug"));
    });
  });

  describe("what a session just unlocked", () => {
    test("the third set on target unlocks the next variation", async () => {
      const wallPushUp = idOf("Wall Push-Up");
      logSet(wallPushUp, 12, 12);
      logSet(wallPushUp, 12, 12);
      const sessionId = logSet(wallPushUp, 12, 12);

      const unlocked = await exercisesApi().checkForNewRungs(sessionId);
      expect(unlocked.map((s) => s.next.enName)).toEqual(["Knee Push-Up"]);
      expect(unlocked[0]?.from.enName).toBe("Wall Push-Up");
    });

    test("a rung that forks announces every movement it opens, on the seeded ladder", async () => {
      // Push-ups opens three; the victory screen used to hear about the first one alone.
      const pushUps = idOf("Push-ups");
      logSet(pushUps, 12, 12);
      logSet(pushUps, 12, 12);
      const sessionId = logSet(pushUps, 12, 12);

      const [step] = await exercisesApi().checkForNewRungs(sessionId);
      const opened = [step?.next.enName, ...(step?.alsoNext ?? []).map((m) => m.enName)];
      expect(opened.sort()).toEqual(["Diamond Push-Up", "Dip", "Pike Push-Up"]);
      // And the same one illustrated as on the exercise page.
      expect(step?.next.id).toBe((await exercisesApi().getNextProgression(pushUps))?.next.id);
    });

    test("a rung already earned before tonight is not announced again", async () => {
      const wallPushUp = idOf("Wall Push-Up");
      for (let i = 0; i < 3; i++) logSet(wallPushUp, 12, 12);
      const sessionId = logSet(wallPushUp, 12, 12);

      expect(await exercisesApi().checkForNewRungs(sessionId)).toEqual([]);
    });

    test("hits and misses in turn announce the rung once", async () => {
      const wallPushUp = idOf("Wall Push-Up");
      const announced: number[] = [];
      for (let i = 0; i < 9; i++) {
        const sessionId = logSet(wallPushUp, i % 2 === 0 ? 12 : 8, 12, 20 - i);
        announced.push((await exercisesApi().checkForNewRungs(sessionId)).length);
      }
      expect(announced).toEqual([0, 0, 0, 0, 1, 0, 0, 0, 0]);
    });

    test("two out of three unlocks nothing", async () => {
      const wallPushUp = idOf("Wall Push-Up");
      logSet(wallPushUp, 12, 12);
      logSet(wallPushUp, 8, 12);
      const sessionId = logSet(wallPushUp, 12, 12);

      expect(await exercisesApi().checkForNewRungs(sessionId)).toEqual([]);
    });
  });

  describe("paths climbed for keeps", () => {
    /** Dead Bug -> Hollow Body Hold -> Dragon Flag, the shortest complete route in the catalogue. */
    function climbCorePath() {
      for (const name of ["Dead Bug", "Hollow Body Hold", "Dragon Flag"]) {
        for (let i = 0; i < 3; i++) logSet(idOf(name), 12, 12);
      }
    }

    // Rule C, 2026-09-15: this used to read "only once every rung of it has been owned". A summit
    // owned puts every rung under it behind the hero, and the path card already says "climbed".
    test("a path counts once its summit has been owned, whatever was logged below it", async () => {
      expect(await exercisesApi().countClimbedPaths()).toBe(0);

      for (let i = 0; i < 3; i++) logSet(idOf("Dead Bug"), 12, 12);
      expect(await exercisesApi().countClimbedPaths()).toBe(0);

      for (let i = 0; i < 3; i++) logSet(idOf("Dragon Flag"), 12, 12);
      expect(await exercisesApi().countClimbedPaths()).toBe(1);
      expect((await exercisesApi().getChainTo(idOf("Dragon Flag")))?.climbed).toBe(true);
    });

    test("a climbed path is never taken back", async () => {
      climbCorePath();

      // Detraining, and then bad sessions. The summit is no longer earned today, but it stays
      // behind the hero, and so does the trophy.
      for (let i = 0; i < 3; i++) logSet(idOf("Dragon Flag"), 4, 12);

      const chain = await exercisesApi().getChainTo(idOf("Dragon Flag"));
      expect(chain?.position).toBe(3);
      expect(chain?.rungs[2]?.isEarned).toBe(false);
      expect(chain?.climbed).toBe(true);
      expect(await exercisesApi().countClimbedPaths()).toBe(1);
    });

    test("climbing one reaches the trophy shelf", async () => {
      // A count nothing reads is a control wired to nothing. This is the wire: the same shelf the
      // village shows defeated bosses on, which until now recorded volume and never skill.
      const achievements = require("../db/achievements") as typeof import("../db/achievements");
      t.sqlite.exec("DELETE FROM user_preferences WHERE key = 'unlocked_achievements'");

      climbCorePath();
      const earned = await achievements.checkForNewAchievements({
        durationSeconds: 600,
        xpEarned: 50,
        performedAt: new Date(new Date().setHours(12, 0, 0, 0)),
        questId: null,
        outing: null,
      });

      expect(earned.map((a) => a.code)).toContain("path_climbed");
    });

    test("three paths: a hero who already holds path_climbed sees 2/3, then 3/3 and the unlock", async () => {
      const achievements = require("../db/achievements") as typeof import("../db/achievements");
      const summits = (
        t.sqlite
          .prepare(
            `SELECT e.id FROM exercises e
             WHERE e.prerequisiteExerciseId IS NOT NULL
               AND NOT EXISTS (SELECT 1 FROM exercises o WHERE o.prerequisiteExerciseId = e.id)
             ORDER BY e.id`,
          )
          .all() as { id: number }[]
      ).map((r) => r.id);
      expect(summits.length).toBeGreaterThanOrEqual(3);
      const climb = (id: number) => {
        for (let i = 0; i < 3; i++) logSet(id, 12, 12);
      };
      const check = () =>
        achievements.checkForNewAchievements({
          durationSeconds: 600,
          xpEarned: 50,
          performedAt: new Date(new Date().setHours(12, 0, 0, 0)),
          questId: null,
          outing: null,
        });
      const progress = async () =>
        (await achievements.getAllAchievementsWithProgress()).find(
          (a) => a.code === "three_paths_climbed",
        );
      t.sqlite.exec("DELETE FROM user_preferences WHERE key = 'unlocked_achievements'");

      climb(summits[0] as number);
      expect((await check()).map((a) => a.code)).toContain("path_climbed");
      expect((await progress())?.currentValue).toBe(1);

      climb(summits[1] as number);
      expect((await check()).map((a) => a.code)).not.toContain("three_paths_climbed");
      expect((await progress())?.currentValue).toBe(2);
      expect((await progress())?.targetValue).toBe(3);

      climb(summits[2] as number);
      expect((await check()).map((a) => a.code)).toContain("three_paths_climbed");
      expect((await progress())?.currentValue).toBe(3);
    });

    test("time passing does not take it back either", async () => {
      for (const name of ["Dead Bug", "Hollow Body Hold", "Dragon Flag"]) {
        for (let i = 0; i < 3; i++) logSet(idOf(name), 12, 12, 400 + i);
      }

      // Every session is far outside the recency window, so nothing reads as earned today...
      const chain = await exercisesApi().getChainTo(idOf("Dragon Flag"));
      expect(chain?.rungs.some((r) => r.isEarned)).toBe(false);
      // ...but a quiet year does not send the hero back to the bottom (rule C, 2026-09-15: this
      // used to expect position 1), and the shelf still holds it.
      expect(chain?.position).toBe(3);
      expect(chain?.climbed).toBe(true);
      expect(await exercisesApi().countClimbedPaths()).toBe(1);
    });
  });

  // The report: "squats sautés" in the warm-up of a hero still earning Squat. Quest slots were
  // already served at the hero's rung (issue #33); the warm-up read nothing but equipment.
  test("the warm-up never asks for a rung the hero has not reached", async () => {
    expect(await exercisesApi().unavailableMovements()).toContain("Jump Squat");

    for (const name of ["Wall Sit", "Squat"]) {
      for (let i = 0; i < 3; i++) logSet(idOf(name), 12, 12, i);
    }

    const unavailable = await exercisesApi().unavailableMovements();
    expect(unavailable).not.toContain("Jump Squat");
    // Off the ladder, or at its bottom, is never withheld.
    expect(unavailable).not.toContain("Wall Sit");
    expect(unavailable).not.toContain("Jumping Jack");
  });

  describe("a rung owned on one branch is behind the hero on every branch", () => {
    // Three clean sessions of `name`, the way `logSet` writes them.
    const own = (name: string) => {
      for (let day = 0; day < 3; day++) logSet(idOf(name), 12, 12, day);
    };
    const rungFor = async (name: string) =>
      (await exercisesApi().currentRungFor([idOf(name)])).get(idOf(name));

    test("a clean Plank puts Dead Bug behind on the Hollow Body and Flutter Kicks paths", async () => {
      own("Plank");
      // Dead Bug sits under Dragon Flag via Hollow Body Hold: the hero stands on Hollow Body Hold.
      expect(await rungFor("Dragon Flag")).toBe(idOf("Hollow Body Hold"));
      expect(await rungFor("Flutter Kicks")).toBe(idOf("Flutter Kicks"));
      const chain = await exercisesApi().getChainTo(idOf("Dragon Flag"));
      expect(chain?.position).toBe(2);
    });

    test("it does not leak to a sibling", async () => {
      own("Plank");
      // Hollow Body Hold is not under Plank: owning Plank leaves it ahead.
      expect(await rungFor("Tuck L-Sit")).toBe(idOf("Hollow Body Hold"));
      const chain = await exercisesApi().getChainTo(idOf("Tuck L-Sit"));
      expect(chain?.rungs[1]?.exercise.enName).toBe("Hollow Body Hold");
      expect(chain?.position).toBe(2);
      expect(await rungFor("Side Plank")).toBe(idOf("Side Plank"));
    });

    test("the tree and the quest agree", async () => {
      own("Plank");
      const { trees } = await exercisesApi().getPathTrees();
      const states = new Map(
        trees.flatMap((tr) => tr.nodes).map((n) => [n.exercise.enName, n.state]),
      );
      expect(states.get("Dead Bug")).toBe("acquired");
      expect(states.get("Hollow Body Hold")).toBe("current");
      expect(states.get("Flutter Kicks")).toBe("current");
    });
  });
});
