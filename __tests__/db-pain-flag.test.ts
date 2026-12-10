import { clientMock, createTestDb } from "./helpers/testDb";

/**
 * The pain flag: a movement that hurts is set aside with `reason: "pain"`, so everything a
 * set-aside movement gets follows — a near substitute in its quests, out of the warm-up, out
 * of the Replace sheet, out of the progression's suggestions — and the list can still say
 * why it is there. A zone ends; pain does not, until the hero says it stopped hurting.
 *
 * On a real database because every rule here is a join between the ladder, the kit and the
 * list: a stub of any one of them is the rule this file exists to watch drift.
 */
/** The seeded movements that leave the floor, the ones issue #145 could not do. */
const JUMPS = ["Jumping Jack", "Star Jump", "Skater Hop", "Jump Squat", "Burpee"];

describe("painful exercises", () => {
  const t = createTestDb();

  beforeAll(() => {
    jest.resetModules();
    jest.doMock("../db/client", () => clientMock(t));
  });

  afterEach(() => {
    t.sqlite.exec("DELETE FROM completed_exercises");
    t.sqlite.exec("DELETE FROM completed_sessions");
    t.sqlite.exec("DELETE FROM user_preferences");
    questsApi().invalidateQuestTemplates();
  });

  afterAll(() => t.close());

  function questsApi() {
    return require("../db/quests") as typeof import("../db/quests");
  }
  function setAsideApi() {
    return require("../db/setAside") as typeof import("../db/setAside");
  }
  function exercisesApi() {
    return require("../db/exercises") as typeof import("../db/exercises");
  }
  function preferencesApi() {
    return require("../db/preferences") as typeof import("../db/preferences");
  }

  /**
   * Past the first three sessions, where every jump is held back whatever was set aside
   * (`startsGently`): these tests are about the set-aside list, so the hero has trained.
   */
  function pastTheStart() {
    for (let i = 0; i < 3; i++) {
      t.sqlite
        .prepare(
          "INSERT INTO completed_sessions (userLevel, xpEarned, performedAt) VALUES ('medium', 10, strftime('%s', 'now', '-2 days'))",
        )
        .run();
    }
  }

  function idOf(enName: string): number {
    return (
      t.sqlite
        .prepare("SELECT id FROM exercises WHERE enName = ? AND creator = 'Admin'")
        .get(enName) as { id: number }
    ).id;
  }

  function questIdOf(enTitle: string): number {
    return (
      t.sqlite.prepare("SELECT id FROM quests WHERE enTitle = ?").get(enTitle) as { id: number }
    ).id;
  }

  /** One on-target session on `exerciseId`, in its own unit. Returns the session id. */
  function logOnTarget(
    exerciseId: number,
    daysAgo: number,
    type: "reps" | "time" = "reps",
  ): number {
    const at = Math.floor(Date.now() / 1000) - daysAgo * 24 * 60 * 60;
    const info = t.sqlite
      .prepare(
        "INSERT INTO completed_sessions (userLevel, xpEarned, performedAt) VALUES ('medium', 10, ?)",
      )
      .run(at);
    t.sqlite
      .prepare(
        `INSERT INTO completed_exercises
           (sessionId, exerciseId, roundIndex, sortOrder, resultType, resultValue, targetType,
            targetValue, performedAt)
         VALUES (?, ?, 0, 0, ?, 30, ?, 30, ?)`,
      )
      .run(Number(info.lastInsertRowid), exerciseId, type, type, at);
    return Number(info.lastInsertRowid);
  }

  const squatSlot = async () => {
    const quest = await questsApi().getQuestById(questIdOf("Knight Push"), "medium");
    return quest?.exercises.find(
      (qex) =>
        qex.exercise.enName === "Squat" ||
        qex.substitutedFor?.enName === "Squat" ||
        qex.substitutedFor?.setAside === true,
    );
  };

  /** Push-ups opens Dip, Pike Push-Up and Diamond Push-Up: what the card names, sorted. */
  const pushUpsOpen = async () => {
    const step = await exercisesApi().getNextProgression(idOf("Push-ups"));
    return step === null ? null : [step.next.enName, ...step.alsoNext.map((m) => m.enName)].sort();
  };

  test("marking painful writes reason pain, unmarking takes the entry away", async () => {
    const squat = idOf("Squat");

    await setAsideApi().markExercisePainful(squat);

    const list = await preferencesApi().preferences.getSetAsideExercises();
    expect(list).toEqual([{ id: squat, at: expect.any(Number), reason: "pain" }]);
    expect(await setAsideApi().painfulExerciseIds()).toEqual(new Set([squat]));

    await setAsideApi().unmarkExercisePainful(squat);

    expect(await preferencesApi().preferences.getSetAsideExercises()).toEqual([]);
    expect(await setAsideApi().painfulExerciseIds()).toEqual(new Set());
  });

  /**
   * A zone ends; pain does not. The zone spares the legs, the hero marks Squat painful
   * while the zone runs, and past the zone's end the movement is still out — while a
   * zone-only movement comes back on its own.
   */
  test("a painful movement outlives the zone that spared it", async () => {
    const pause = require("../db/pause") as typeof import("../db/pause");
    await pause.startZone(["legs"], 1);
    const squat = idOf("Squat");
    const zoneOnly = (await preferencesApi().preferences.getSetAsideExercises()).find(
      (e) => e.id !== squat,
    );
    assertDefined(zoneOnly);
    expect(zoneOnly.reason).toBe("zone");

    await setAsideApi().markExercisePainful(squat);

    const pastTheZone = await preferencesApi().preferences.getSetAsideExercises(
      Date.now() + 15 * 24 * 60 * 60 * 1000,
    );
    expect(pastTheZone).toContainEqual({ id: squat, at: expect.any(Number), reason: "pain" });
    expect(pastTheZone.some((e) => e.id === zoneOnly.id)).toBe(false);
  });

  /**
   * A swap saved on the quest screen is applied after the slot is resolved, so a pin to the
   * painful exercise would hand it straight back. Marking painful drops it, and only it.
   */
  test("marking painful drops the saved swaps that name it, and keeps the rest", async () => {
    const config = require("../db/questConfig") as typeof import("../db/questConfig");
    await config.saveQuestConfig(1, {
      level: "medium",
      swaps: { "10": idOf("Jump Squat"), "11": idOf("Lunge") },
    });

    await setAsideApi().markExercisePainful(idOf("Jump Squat"));

    expect((await config.getQuestConfig(1))?.swaps).toEqual({ "11": idOf("Lunge") });
  });

  /** The warm-up reads names: a painful exercise is unavailable there by the same rule. */
  test("a painful exercise is one the warm-up cannot prescribe", async () => {
    pastTheStart();
    await setAsideApi().markExercisePainful(idOf("Star Jump"));

    const unavailable = await exercisesApi().unavailableMovements();

    expect(unavailable.has("Star Jump")).toBe(true);
    expect(unavailable.has("High Knees")).toBe(false);
    expect((await exercisesApi().unavailableExerciseIds()).has(idOf("Star Jump"))).toBe(true);
  });

  /**
   * The fork is content: Push-ups opens three movements, and the card names the next one the
   * hero can actually do. Painful all the way through, the card stays silent.
   */
  test("a painful successor is not the progression's suggestion", async () => {
    expect(await pushUpsOpen()).toEqual(["Diamond Push-Up", "Dip", "Pike Push-Up"]);
    const step = await exercisesApi().getNextProgression(idOf("Push-ups"));
    assertDefined(step);

    await setAsideApi().markExercisePainful(step.next.id);

    const opened = await pushUpsOpen();
    assertDefined(opened);
    expect(opened).toHaveLength(2);
    expect(opened).not.toContain(step.next.enName);

    for (const name of ["Diamond Push-Up", "Dip", "Pike Push-Up"]) {
      await setAsideApi().markExercisePainful(idOf(name));
    }
    expect(await exercisesApi().getNextProgression(idOf("Push-ups"))).toBeNull();
  });

  test("a painful rung is not the victory the session announces", async () => {
    const last = logOnTarget(idOf("Push-ups"), 2);
    logOnTarget(idOf("Push-ups"), 3);
    logOnTarget(idOf("Push-ups"), 4);
    const opened = (rungs: { next: { enName: string }; alsoNext: { enName: string }[] }[]) =>
      rungs.flatMap((r) => [r.next.enName, ...r.alsoNext.map((m) => m.enName)]).sort();

    expect(opened(await exercisesApi().checkForNewRungs(last))).toEqual([
      "Diamond Push-Up",
      "Dip",
      "Pike Push-Up",
    ]);
    const first = (await exercisesApi().checkForNewRungs(last))[0];
    assertDefined(first);

    await setAsideApi().markExercisePainful(first.next.id);

    const after = opened(await exercisesApi().checkForNewRungs(last));
    expect(after).toHaveLength(2);
    expect(after).not.toContain(first.next.enName);

    for (const name of ["Diamond Push-Up", "Dip", "Pike Push-Up"]) {
      await setAsideApi().markExercisePainful(idOf(name));
    }
    expect(await exercisesApi().checkForNewRungs(last)).toEqual([]);
  });

  test("a painful slot takes the easier rung, never the painful one", async () => {
    for (const day of [7, 8, 9]) logOnTarget(idOf("Wall Sit"), day, "time");
    for (const day of [4, 5, 6]) logOnTarget(idOf("Squat"), day);
    expect((await squatSlot())?.exercise.enName).toBe("Squat");

    await setAsideApi().markExercisePainful(idOf("Squat"));
    const slot = await squatSlot();

    expect(slot?.exercise.enName).toBe("Wall Sit");
    expect(slot?.substitutedFor).toMatchObject({ enName: "Squat", setAside: true });

    await setAsideApi().unmarkExercisePainful(idOf("Squat"));
    expect((await squatSlot())?.exercise.enName).toBe("Squat");
    expect((await squatSlot())?.substitutedFor).toBeUndefined();
  });

  /**
   * The report itself, swept: every seeded quest, every jump marked painful one by one the
   * way the hero meets them, and no quest serves a jump without saying so.
   */
  test("with every jump marked painful, no seeded quest serves one", async () => {
    for (const name of JUMPS) await setAsideApi().markExercisePainful(idOf(name));

    const quests = questsApi();
    const templates = await quests.listQuestTemplates();
    const loaded = await Promise.all(
      templates.map((tpl) => quests.getQuestById(tpl.id, quests.Difficulty.Medium)),
    );

    const jumps = loaded
      .flatMap((q) => q?.exercises ?? [])
      // One that runs anyway must say so: nothing close stood in, and the caption admits it.
      .filter((qex) => JUMPS.includes(qex.exercise.enName) && !qex.setAsideServed)
      .map((qex) => qex.exercise.enName);
    expect(jumps).toEqual([]);
  });

  /** Galleries price cards off `loadSlotJournal`, so they must agree with the screen. */
  test("the journal a gallery reads carries the same replacement for a painful rung", async () => {
    await setAsideApi().markExercisePainful(idOf("Wall Sit"));

    const journal = await questsApi().loadSlotJournal([idOf("Squat")]);
    const replacement = journal.replaced.get(idOf("Squat"));

    expect(replacement).toBeDefined();
    expect(replacement).not.toBe(idOf("Wall Sit"));
    expect(replacement).not.toBe(idOf("Jump Squat"));
  });

  test("the session log does not point at a painful rung", async () => {
    const pushups = idOf("Push-ups");
    const sessionId = logOnTarget(pushups, 1);
    const { getCompletedSessionById } =
      require("../db/completed") as typeof import("../db/completed");
    const journal = require("../db/journal") as typeof import("../db/journal");
    const last = await getCompletedSessionById(sessionId);
    assertDefined(last);
    const opened = async () => {
      const rung = await journal.getSessionRung(last);
      return rung === null
        ? null
        : [rung.next.enName, ...rung.alsoNext.map((m) => m.enName)].sort();
    };

    expect(await opened()).toEqual(["Diamond Push-Up", "Dip", "Pike Push-Up"]);
    const rung = await journal.getSessionRung(last);
    assertDefined(rung);

    await setAsideApi().markExercisePainful(rung.next.id);

    const after = await opened();
    assertDefined(after);
    expect(after).toHaveLength(2);
    expect(after).not.toContain(rung.next.enName);

    for (const name of ["Diamond Push-Up", "Dip", "Pike Push-Up"]) {
      await setAsideApi().markExercisePainful(idOf(name));
    }
    expect(await journal.getSessionRung(last)).toBeNull();
  });
});

function assertDefined<T>(value: T | undefined | null): asserts value is T {
  if (value === undefined || value === null) throw new Error("expected a value");
}
