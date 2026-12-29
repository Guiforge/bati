import assert from "node:assert/strict";
import { PROGRAMMES } from "@/constants/adventureShelves";
import { GOAL_SESSIONS, GOAL_STEPS, knownFrom } from "@/constants/goals";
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
        "handstand",
        known,
      ),
  };
  const idOf = (name: string) =>
    (t.sqlite.prepare("SELECT id FROM exercises WHERE enName = ?").get(name) as { id: number }).id;

  async function goal(): Promise<Goal> {
    const found = await goalsApi().loadGoal("handstand");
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
    for (const [theme, s] of Object.entries(GOAL_STEPS).flatMap(([k, all]) =>
      all.map((step) => [k, step] as const),
    )) {
      expect(idOf(s.movement)).toBeGreaterThan(0);
      // On another shelf, the goal's screen would open blank.
      expect(PROGRAMMES[s.programme]).toBe(theme);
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

  test("what they said is kept as the milestone, not as its rank", async () => {
    await setGoalStart(3);
    const { value } = t.sqlite
      .prepare("SELECT value FROM user_preferences WHERE key = 'goalStarts'")
      .get() as { value: string };
    expect(JSON.parse(value)).toEqual({ handstand: "Free Handstand:30" });
    expect((await goal()).declared).toBe(3);
    await setGoalStart(0);
    expect((await goal()).declared).toBe(0);
    // A milestone taken out since reads as the one under it, and a movement gone as no answer.
    expect(knownFrom("handstand", "Free Handstand:45")).toBe(3);
    expect(knownFrom("handstand", "Handstand Walk:10")).toBeNull();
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
    expect(at.steps.map((s) => s.reached)).toEqual([true, true, true, false, false, false, false]);
    expect(at.current).toBe(3);
    expect(at.steps[3]?.best).toBe(33);
  });

  test("every session of a goal's programmes says what it is for", () => {
    const programmes = [
      ...new Set(
        Object.values(GOAL_STEPS)
          .flat()
          .map((s) => s.programme),
      ),
    ];
    const titles = programmes.flatMap((p) =>
      t.sqlite
        .prepare(
          "SELECT DISTINCT q.enTitle AS title FROM adventure_steps s JOIN quests q ON q.id = s.questId JOIN adventures a ON a.id = s.adventureId WHERE a.enTitle = ?",
        )
        .all(p)
        .map((r) => (r as { title: string }).title),
    );
    expect(titles.length).toBeGreaterThan(9);
    expect(titles.filter((title) => !(title in GOAL_SESSIONS))).toEqual([]);
  });

  test("the offer says where the hero is and what comes next, never backwards", async () => {
    const { goalAim } = goalsApi();
    const steps = (await goal()).steps;
    const at = (current: number, best: number | null = null) => {
      const { aim, now } = goalAim({
        steps: steps.map((s, i) => (i === current ? { ...s, best } : s)),
        declared: current,
        current,
      });
      return [now?.step.label, now?.value, aim?.label, aim?.value];
    };
    expect(at(0)).toEqual([undefined, undefined, "wall", 30]);
    expect(at(1)).toEqual(["wall", 30, "free", 5]);
    expect(at(3)).toEqual(["free", 30, "free", 60]);
    expect(at(3, 34)).toEqual(["free", 34, "free", 60]);
    expect(at(3, 12)).toEqual(["free", 30, "free", 60]);
    // Held once, not three times: the record is past the goal, and is not shown as the start.
    expect(at(3, 70)).toEqual(["free", 30, "free", 60]);
    // Past the last milestone there is nothing left to aim at: it used to name what they can do.
    expect(at(steps.length)).toEqual([undefined, undefined, undefined, undefined]);
  });

  test("the button keeps the programme under way, unless the hero is past it", async () => {
    const { goalProgramme } = goalsApi();
    const steps = (await goal()).steps;
    const running = new Set(["On Your Hands"]);
    expect(goalProgramme({ steps, declared: null, current: 1 }, running)).toBe("On Your Hands");
    expect(goalProgramme({ steps, declared: 2, current: 2 }, running)).toBe("Head Down");
    expect(goalProgramme({ steps, declared: 3, current: 3 }, running)).toBe("On One Hand");
    expect(goalProgramme({ steps, declared: null, current: 0 }, new Set())).toBe("On Your Hands");
    expect(goalProgramme({ steps, declared: 0, current: 7 }, new Set())).toBe("On One Hand");
  });

  const rowOf = (name: string) => {
    const nodes = async () =>
      (await exercisesApi().getPathTrees()).trees.flatMap((tree) => tree.nodes);
    return nodes().then((all) => all.find((n) => n.exercise.enName === name));
  };

  test("one wrist waits for a 40 s balance: three clean sessions of 10 s do not open it", async () => {
    for (let i = 0; i < 3; i++) await hold([10, 12, 11], 10);
    // Still the one to work, and what is under it is behind the hero all the same.
    expect(await rowOf("Free Handstand")).toMatchObject({ state: "current", metTarget: 0 });
    expect((await rowOf("Wall Handstand"))?.state).toBe("acquired");
    expect((await rowOf("Weight-Shift Handstand"))?.state).toBe("ahead");
    expect((await exercisesApi().getNextProgression(idOf("Free Handstand")))?.isEarned).toBe(false);
    expect((await porch())[0]).toBe("Free Handstand");
    // The wall's page agrees with the path: it is behind.
    const wall = await exercisesApi().getNextProgression(idOf("Wall Handstand"));
    expect(wall?.isEarned).toBe(true);
  });

  test("three clean sessions with a 40 s hold open it, and the clock loft serves it", async () => {
    for (let i = 0; i < 3; i++) await hold([41, 30, 30], 30);
    expect((await rowOf("Free Handstand"))?.state).toBe("acquired");
    expect((await rowOf("Weight-Shift Handstand"))?.state).toBe("current");
  });

  test("a hero who said 60 s starts on one hand, at its own dose, and the lead is per side", async () => {
    await setGoalStart(4);
    const { id } = t.sqlite
      .prepare("SELECT id FROM quests WHERE enTitle = 'Behind the Clock Face'")
      .get() as { id: number };
    const slot = (await questsApi().getQuestById(id, "medium"))?.exercises[0];
    expect(slot?.exercise).toMatchObject({ enName: "Weight-Shift Handstand", perSide: true });
    expect(slot?.target).toEqual({ type: "time", value: 5 });
  });

  test("a pike push-up with the feet up does not say the hero can stand on their hands", async () => {
    await (require("../db/completed") as typeof import("../db/completed")).createCompletedSession({
      exercises: [6, 6, 6].map((value, roundIndex) => ({
        exerciseId: idOf("Elevated Pike Push-Up"),
        roundIndex,
        sortOrder: 0,
        result: { type: "reps", value },
        target: { type: "reps", value: 5 },
      })),
    });
    expect((await goal()).current).toBe(0);
    expect((await porch())[0]).toBe("Wall Handstand");
    expect((await rowOf("Free Handstand"))?.state).toBe("ahead");
    // It does prove the push-ups under it, and the wall's own page promises nothing.
    expect((await rowOf("Pike Push-Up"))?.state).toBe("acquired");
    expect((await rowOf("Wall Push-Up"))?.state).toBe("acquired");
    const wall = await exercisesApi().getNextProgression(idOf("Wall Handstand"));
    expect(wall?.isEarned).toBe(false);
  });

  test("one short balance long ago no longer keeps the wall behind", async () => {
    await hold([6, 6, 6]);
    t.sqlite.exec("UPDATE completed_exercises SET performedAt = performedAt - 200 * 86400");
    expect((await rowOf("Free Handstand"))?.state).toBe("ahead");
  });

  test("the workshop is six tries, and a slow negative stops at five reps", () => {
    const { targetCap } = require("../db/progress") as typeof import("../db/progress");
    expect(
      t.sqlite.prepare("SELECT rounds FROM quests WHERE enTitle LIKE 'The Clockmaker%'").get(),
    ).toEqual({ rounds: 6 });
    expect(targetCap("reps", { enName: "Negative Handstand Push-Up" })).toBe(5);
    expect(targetCap("time", { enName: "One-Arm Handstand" })).toBe(20);
  });

  test("a short balance on one hand does not tick the longer holds on two", async () => {
    await (require("../db/completed") as typeof import("../db/completed")).createCompletedSession({
      exercises: [10, 10, 10].map((value, roundIndex) => ({
        exerciseId: idOf("Weight-Shift Handstand"),
        roundIndex,
        sortOrder: 0,
        result: { type: "time", value },
        target: { type: "time", value: 5 },
      })),
    });
    expect((await goal()).steps.map((s) => s.reached)).toEqual([
      true,
      true,
      false,
      false,
      true,
      false,
      false,
    ]);
    // The first one left, not a count of the ticks.
    expect((await goal()).current).toBe(2);
  });
});
