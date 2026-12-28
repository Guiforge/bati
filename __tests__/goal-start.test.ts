import assert from "node:assert/strict";
import { GOAL_STEPS } from "@/constants/goals";
import type { Goal } from "@/db/goals";
import { clientMock, createTestDb } from "./helpers/testDb";

/** Where a hero starts on a goal: what they say moves the rung and the dose, never the journal. */
describe("a goal", () => {
  const t = createTestDb();
  beforeAll(() => {
    jest.resetModules();
    jest.doMock("../db/client", () => clientMock(t));
  });
  afterEach(() => {
    t.sqlite.exec(
      "DELETE FROM completed_exercises; DELETE FROM completed_sessions; DELETE FROM user_preferences",
    );
    exercisesApi().forgetEverEarned();
  });
  afterAll(() => t.close());

  const exercisesApi = () => require("../db/exercises") as typeof import("../db/exercises");
  const goalsApi = () => require("../db/goals") as typeof import("../db/goals");
  const questsApi = () => require("../db/quests") as typeof import("../db/quests");
  const { setGoalStart } = {
    setGoalStart: (known: number) =>
      (require("../db/preferences") as typeof import("../db/preferences")).preferences.setGoalStart(
        "calisthenics",
        known,
      ),
  };
  const idOf = (name: string) =>
    (t.sqlite.prepare("SELECT id FROM exercises WHERE enName = ?").get(name) as { id: number }).id;

  async function goal(): Promise<Goal> {
    const found = await goalsApi().loadGoal("calisthenics");
    assert(found);
    return found;
  }

  /** What "The Night Porch" (Head Down, first session) asks in its handstand slot. */
  async function porch() {
    const { id } = t.sqlite
      .prepare("SELECT id FROM quests WHERE enTitle = 'The Night Porch'")
      .get() as {
      id: number;
    };
    const quest = await questsApi().getQuestById(id, "medium");
    const slot = quest?.exercises[0];
    assert(slot);
    return [slot.exercise.enName, slot.target.value];
  }

  const hold = (values: number[], target = 5) =>
    (require("../db/completed") as typeof import("../db/completed")).createCompletedSession({
      exercises: values.map((value, roundIndex) => ({
        exerciseId: idOf("Free Handstand"),
        roundIndex,
        sortOrder: 0,
        result: { type: "time", value },
        target: { type: "time", value: target },
      })),
    });

  test("every milestone names a movement and a programme of the game, easiest first", () => {
    for (const s of Object.values(GOAL_STEPS).flat()) {
      expect(idOf(s.movement)).toBeGreaterThan(0);
      expect(
        t.sqlite.prepare("SELECT 1 FROM adventures WHERE enTitle = ?").get(s.programme),
      ).toBeTruthy();
    }
  });

  test("never answered: at the bottom, and the quest serves an easier movement", async () => {
    expect(await goal()).toMatchObject({ declared: null, current: 0 });
    expect((await porch())[0]).not.toBe("Free Handstand");
  });

  test("a hero who holds 30 s starts there: the free handstand, at 20 s", async () => {
    await setGoalStart(3);
    expect(await porch()).toEqual(["Free Handstand", 20]);
    const at = await goal();
    expect(at.current).toBe(3);
    // Said, not done: nothing is ticked, no path is climbed.
    expect(at.steps.some((s) => s.reached)).toBe(false);
    expect(await exercisesApi().countClimbedPaths()).toBe(0);
  });

  test("what they said opens the second chapter", async () => {
    const { listChapters } = require("../db/chapters") as typeof import("../db/chapters");
    const waiting = async () =>
      (await listChapters()).find((c) => c.adventure.enTitle === "Head Down")?.waiting;
    expect(await waiting()).toBe(true);
    await setGoalStart(1);
    expect(await waiting()).toBe(false);
  });

  test("a record of 34 s asks for about two thirds, not 5 s more than last time", async () => {
    await hold([5, 34, 6]);
    expect(await porch()).toEqual(["Free Handstand", 25]);
  });

  test("they said too much: after a miss, the target comes down to what they held", async () => {
    await setGoalStart(3);
    await hold([8, 6, 7], 20);
    expect((await porch())[1]).toBe(5);
  });

  test("three holds of 30 s in a session tick that milestone and those under it", async () => {
    await hold([31, 30, 33]);
    const at = await goal();
    expect(at.steps.map((s) => s.reached)).toEqual([true, true, true, false]);
    expect(at.current).toBe(3);
    expect(at.steps[3]?.best).toBe(33);
  });

  test("the button keeps the programme under way, unless the hero is past it", async () => {
    const { goalProgramme } = goalsApi();
    const steps = (await goal()).steps;
    const running = new Set(["On Your Hands"]);
    expect(goalProgramme({ steps, declared: null, current: 1 }, running)).toBe("On Your Hands");
    expect(goalProgramme({ steps, declared: 3, current: 3 }, running)).toBe("Head Down");
    expect(goalProgramme({ steps, declared: null, current: 0 }, new Set())).toBe("On Your Hands");
    expect(goalProgramme({ steps, declared: 0, current: 4 }, new Set())).toBe("Head Down");
  });
});
