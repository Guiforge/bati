import assert from "node:assert/strict";
import { clientMock, createTestDb } from "./helpers/testDb";

/**
 * Issue #33 — a beginner did wall push-ups on day one, and "Chop Wood" handed them classical
 * push-ups on day two. They entered "1", the lowest the field accepts, and went off to do incline
 * push-ups instead.
 *
 * `getQuestById` now serves the rung the hero is actually working. These tests are about the
 * prescription, not the ladder itself — `db-progression.test.ts` owns that.
 */
describe("db/quests — a slot serves the rung the hero stands on", () => {
  const t = createTestDb();

  beforeAll(() => {
    jest.resetModules();
    jest.doMock("../db/client", () => clientMock(t));
  });

  afterEach(() => {
    t.sqlite.exec("DELETE FROM completed_exercises");
    t.sqlite.exec("DELETE FROM completed_sessions");
    questsApi().invalidateQuestTemplates();
  });

  afterAll(() => t.close());

  function questsApi() {
    return require("../db/quests") as typeof import("../db/quests");
  }

  function idOf(enName: string): number {
    return (
      t.sqlite.prepare("SELECT id FROM exercises WHERE enName = ?").get(enName) as { id: number }
    ).id;
  }

  function questIdOf(enTitle: string): number {
    return (
      t.sqlite.prepare("SELECT id FROM quests WHERE enTitle = ?").get(enTitle) as { id: number }
    ).id;
  }

  /** One on-target session on `exerciseId`. Three of these earn the rung. */
  function logOnTarget(exerciseId: number, daysAgo = 0): void {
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
         VALUES (?, ?, 0, 0, 'reps', 10, 'reps', 10, ?)`,
      )
      .run(Number(info.lastInsertRowid), exerciseId, at);
  }

  const pushUpSlot = async (questTitle = "Chop Wood") => {
    const quest = await questsApi().getQuestById(questIdOf(questTitle), "medium");
    return quest?.exercises.find(
      (qex) => qex.exercise.enName === "Push-ups" || qex.substitutedFor?.enName === "Push-ups",
    );
  };

  /**
   * The report, replayed with its own numbers. `PROGRESSION_SESSIONS_REQUIRED` is 3; on day two
   * the hero has *one* wall push-up session, so they are standing on the bottom rung — and that
   * is what the quest must hand them. Word for word what they asked for: "wall push-ups again".
   */
  test("day two of the bug report: the push-up slot serves Wall Push-Up", async () => {
    logOnTarget(idOf("Wall Push-Up"), 1);

    const slot = await pushUpSlot();

    expect(slot?.exercise.enName).toBe("Wall Push-Up");
    expect(slot?.substitutedFor?.enName).toBe("Push-ups");
  });

  test("a hero with no history at all is not handed the top of the chain either", async () => {
    const slot = await pushUpSlot();

    expect(slot?.exercise.enName).toBe("Wall Push-Up");
  });

  /**
   * The rung below Squat is Wall Sit, a hold — and `buildSlot` kept the slot's unit, so every
   * fresh install was handed "12 reps of Wall Sit" on nine seeded slots, with a caption calling
   * it deliberate. The same seam as a hero swap, without the hero.
   */
  // "Too easy?" (offersClimb): the rung offered is the next one up the written movement's path,
  // never a jump to the top.
  test("a stepped-down slot carries the rung just above it, on the way to the written one", async () => {
    const slot = await pushUpSlot();

    expect(slot?.exercise.enName).toBe("Wall Push-Up");
    expect(slot?.climb?.exercise.prerequisiteExerciseId).toBe(idOf("Wall Push-Up"));
    expect(slot?.climb?.exercise.enName).not.toBe("Push-ups");
  });

  // "Don't suggest again" on the rung above: the path stops there, so "Too easy?" never offers it.
  test("a rung set aside is never offered as the climb", async () => {
    const prefs = (require("../db/preferences") as typeof import("../db/preferences")).preferences;
    const above = (await pushUpSlot())?.climb?.exercise;
    assert(above);
    try {
      await prefs.setSetAsideExercises([{ id: above.id, at: Date.now() }]);
      expect((await pushUpSlot())?.climb).toBeUndefined();
    } finally {
      await prefs.setSetAsideExercises([]);
    }
  });

  test("every seeded stepped-down slot offers a rung one step up, in its own unit", async () => {
    const quests = questsApi();
    const templates = await quests.listQuestTemplates();
    const loaded = await Promise.all(
      templates.map((tpl) => quests.getQuestById(tpl.id, quests.Difficulty.Medium)),
    );
    const stepped = loaded
      .flatMap((q) => q?.exercises ?? [])
      .filter((qex) => qex.substitutedFor && !qex.substitutedFor.setAside);
    expect(stepped.length).toBeGreaterThan(0);

    const wrong = stepped
      .filter(
        (qex) =>
          qex.climb?.exercise.prerequisiteExerciseId !== qex.exercise.id ||
          (qex.climb.exercise.measure !== null &&
            qex.climb.target.type !== qex.climb.exercise.measure),
      )
      .map((qex) => `${qex.exercise.enName} -> ${qex.climb?.exercise.enName}`);
    expect(wrong).toEqual([]);
  });

  test("the rung above is offered only with the kit it needs", async () => {
    const quests = questsApi();
    const prefs = (require("../db/preferences") as typeof import("../db/preferences")).preferences;
    const tableRowSlots = async () => {
      const templates = await quests.listQuestTemplates();
      const loaded = await Promise.all(
        templates.map((tpl) => quests.getQuestById(tpl.id, quests.Difficulty.Medium)),
      );
      return loaded
        .flatMap((q) => q?.exercises ?? [])
        .filter((qex) => qex.exercise.enName === "Table Row" && qex.substitutedFor);
    };
    try {
      await prefs.setOwnedEquipment(["pullup_bar"]);
      const withBar = await tableRowSlots();
      expect(withBar.length).toBeGreaterThan(0);
      expect(withBar.every((qex) => qex.climb?.exercise.equipment === "pullup_bar")).toBe(true);

      await prefs.setOwnedEquipment([]);
      expect((await tableRowSlots()).map((qex) => qex.climb)).toEqual(withBar.map(() => undefined));
    } finally {
      await prefs.setOwnedEquipment(null);
    }
  });

  // Earning Table Row put Inverted Row, a bar movement, in front of a hero who has no bar.
  test("an earned rung does not lead past the kit the hero has", async () => {
    const quests = questsApi();
    const prefs = (require("../db/preferences") as typeof import("../db/preferences")).preferences;
    for (let i = 0; i < 3; i++) logOnTarget(idOf("Table Row"), i);
    const pullsServed = async () => {
      const journal = await quests.loadSlotJournal([idOf("Pull-ups")]);
      return journal.served.get(idOf("Pull-ups"));
    };
    try {
      await prefs.setOwnedEquipment(["pullup_bar"]);
      expect(await pullsServed()).toBe(idOf("Inverted Row"));
      await prefs.setOwnedEquipment([]);
      expect(await pullsServed()).toBe(idOf("Table Row"));
    } finally {
      await prefs.setOwnedEquipment(null);
    }
  });

  // The quest served Table Row while the path and the exercise page said Inverted Row: they agree now.
  test("the path and the exercise page name the rung the quest serves without a bar", async () => {
    const exercises = require("../db/exercises") as typeof import("../db/exercises");
    const prefs = (require("../db/preferences") as typeof import("../db/preferences")).preferences;
    for (let i = 0; i < 3; i++) logOnTarget(idOf("Table Row"), i);
    const where = async () => {
      const chain = await exercises.getChainTo(idOf("Pull-ups"));
      const current = chain?.rungs[(chain?.position ?? 0) - 1]?.exercise.enName;
      const nodes = (await exercises.getPathTrees()).trees.flatMap((tree) => tree.nodes);
      const state = (name: string) => nodes.find((n) => n.exercise.enName === name)?.state;
      return [current, state("Table Row"), state("Inverted Row")];
    };
    try {
      await prefs.setOwnedEquipment(["pullup_bar"]);
      expect(await where()).toEqual(["Inverted Row", "acquired", "current"]);
      await prefs.setOwnedEquipment([]);
      expect(await where()).toEqual(["Table Row", "current", "ahead"]);
    } finally {
      await prefs.setOwnedEquipment(null);
    }
  });

  test("once the written movement is served, nothing is offered above it", async () => {
    for (let i = 0; i < 3; i++) logOnTarget(idOf("Push-ups"), i);

    const slot = await pushUpSlot();

    expect(slot?.exercise.enName).toBe("Push-ups");
    expect(slot?.climb).toBeUndefined();
  });

  test("a served rung measured the other way runs in its own unit", async () => {
    const quest = await questsApi().getQuestById(questIdOf("Knight Push"), "medium");
    const slot = quest?.exercises.find((qex) => qex.substitutedFor?.enName === "Squat");

    expect(slot?.exercise.enName).toBe("Wall Sit");
    expect(slot?.target.type).toBe("time");
  });

  /**
   * Eight ladder edges cross the unit boundary (Squat's easier rung is Wall Sit, a hold).
   * `retargetForMovement` makes each of them run in the served movement's unit; this walks the
   * whole seeded graph, as a hero with no history, so a new edge cannot skip the seam.
   */
  test("a served rung always runs in its own unit, on every seeded ladder edge", async () => {
    const quests = questsApi();
    const templates = await quests.listQuestTemplates();
    const loaded = await Promise.all(
      templates.map((tpl) => quests.getQuestById(tpl.id, quests.Difficulty.Medium)),
    );

    const substituted = loaded
      .flatMap((q) => q?.exercises ?? [])
      .filter((qex) => qex.substitutedFor !== undefined);
    expect(substituted.length).toBeGreaterThan(0);

    const wrongUnit = substituted
      .filter((qex) => qex.target.type !== qex.exercise.measure)
      .map((qex) => `${qex.substitutedFor?.enName} -> ${qex.exercise.enName}`);
    expect(wrongUnit).toEqual([]);
  });

  /** Earn every rung below, and the quest reads as written — no caption, no substitution. */
  test("once the rungs below are owned, the written movement is served", async () => {
    for (const day of [1, 2, 3]) logOnTarget(idOf("Wall Push-Up"), day);
    for (const day of [4, 5, 6]) logOnTarget(idOf("Knee Push-Up"), day);

    const slot = await pushUpSlot();

    expect(slot?.exercise.enName).toBe("Push-ups");
    expect(slot?.substitutedFor).toBeUndefined();
  });

  test("a substituted slot is priced and tagged as the movement that will actually run", async () => {
    logOnTarget(idOf("Wall Push-Up"), 1);

    const slot = await pushUpSlot();

    // The session prices XP by these two, and the village counts the muscles. Reading them off
    // the written movement would price wall push-ups as classical ones.
    expect(slot?.exercise.difficulty).toBe("easy");
    expect(slot?.exercise.muscles.length).toBeGreaterThan(0);
    // The quest's own art is of the movement the template wrote.
    expect(slot?.images).toEqual([]);
  });

  test("a quest the hero authored is served exactly as they wrote it", async () => {
    logOnTarget(idOf("Wall Push-Up"), 1);

    const info = t.sqlite
      .prepare(
        "INSERT INTO quests (enTitle, frTitle, enDescription, frDescription, author, rounds, restSeconds) VALUES ('Mine', 'Mine', '', '', 'hero', 1, 30)",
      )
      .run();
    const questId = Number(info.lastInsertRowid);
    t.sqlite
      .prepare(
        "INSERT INTO quest_exercises (questId, exerciseId, sortOrder, targetType, targetMin, targetMax, imagesJson) VALUES (?, ?, 0, 'reps', 8, 12, '[]')",
      )
      .run(questId, idOf("Push-ups"));

    const quest = await questsApi().getQuestById(questId, "medium");

    expect(quest?.exercises[0]?.exercise.enName).toBe("Push-ups");
    expect(quest?.exercises[0]?.substitutedFor).toBeUndefined();
  });

  /**
   * Issue #163: Cat-Cow is seeded as a hold, and a hero who wrote it in reps got the default hold
   * instead. A movement's `measure` only decides the unit of a movement standing in for another.
   */
  test("a hero's quest keeps the unit they wrote, even against the movement's measure", async () => {
    const info = t.sqlite
      .prepare(
        "INSERT INTO quests (enTitle, frTitle, enDescription, frDescription, author, rounds, restSeconds) VALUES ('Flow', 'Flow', '', '', 'hero', 1, 30)",
      )
      .run();
    const questId = Number(info.lastInsertRowid);
    t.sqlite
      .prepare(
        "INSERT INTO quest_exercises (questId, exerciseId, sortOrder, targetType, targetMin, targetMax, imagesJson) VALUES (?, ?, 0, 'reps', 10, 10, '[]')",
      )
      .run(questId, idOf("Cat-Cow"));

    const quest = await questsApi().getQuestById(questId, "medium");

    expect(quest?.exercises[0]?.exercise.measure).toBe("time");
    expect(quest?.exercises[0]?.target).toEqual({ type: "reps", value: 10 });
  });

  /**
   * The same rule as a sweep: every seeded movement, written in the unit it is *not* measured in,
   * runs as written. A movement added later is covered the day it lands.
   */
  test("a hero's quest runs every seeded movement in the unit they wrote", async () => {
    const measured = t.sqlite
      .prepare(
        "SELECT id, measure FROM exercises WHERE creator = 'Admin' AND measure IS NOT NULL AND style != 'expedition' AND retiredAt IS NULL",
      )
      .all() as { id: number; measure: "reps" | "time" }[];
    expect(measured.length).toBeGreaterThan(50);

    const info = t.sqlite
      .prepare(
        "INSERT INTO quests (enTitle, frTitle, enDescription, frDescription, author, rounds, restSeconds) VALUES ('Sweep', 'Sweep', '', '', 'hero', 1, 30)",
      )
      .run();
    const questId = Number(info.lastInsertRowid);
    const insert = t.sqlite.prepare(
      "INSERT INTO quest_exercises (questId, exerciseId, sortOrder, targetType, targetMin, targetMax, imagesJson) VALUES (?, ?, ?, ?, 10, 10, '[]')",
    );
    measured.forEach((ex, i) => {
      insert.run(questId, ex.id, i, ex.measure === "reps" ? "time" : "reps");
    });

    const quest = await questsApi().getQuestById(questId, "medium");

    expect(quest?.exercises).toHaveLength(measured.length);
    const overruled = (quest?.exercises ?? [])
      .filter((qex) => qex.target.type === qex.exercise.measure)
      .map((qex) => qex.exercise.enName);
    expect(overruled).toEqual([]);
  });
});
