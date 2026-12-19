import assert from "node:assert/strict";
import { clientMock, createTestDb } from "./helpers/testDb";

/**
 * The Highest Branch, played step by step by the heroes it is for. `content-invariants` reads a
 * quest with every rung owned, so it cannot see what a beginner is served: the first draft of this
 * programme handed them Table Row twice in the same round.
 */
const DAY = 24 * 60 * 60 * 1000;
const PULL_LADDER = [
  "Table Row",
  "Inverted Row",
  "Dead Hang",
  "Scapular Pull-Up",
  "Negative Pull-Up",
  "Chin-Up",
  "Pull-ups",
];

describe("The Highest Branch", () => {
  const t = createTestDb();

  beforeAll(() => {
    jest.useFakeTimers({ now: new Date("2027-01-04T18:00:00Z"), advanceTimers: true });
    jest.resetModules();
    jest.doMock("../db/client", () => clientMock(t));
  });

  afterEach(() => {
    t.sqlite.exec("DELETE FROM completed_exercises; DELETE FROM completed_sessions");
  });

  afterAll(() => {
    jest.useRealTimers();
    t.close();
  });

  const idOf = (enName: string) =>
    (t.sqlite.prepare("SELECT id FROM exercises WHERE enName = ?").get(enName) as { id: number })
      .id;

  async function own(...names: string[]) {
    const { createCompletedSession } =
      require("../db/completed") as typeof import("../db/completed");
    for (let n = 0; n < 3; n++) {
      jest.setSystemTime(Date.now() + DAY);
      await createCompletedSession({
        exercises: names.map((name, sortOrder) => ({
          exerciseId: idOf(name),
          roundIndex: 0,
          sortOrder,
          result: { type: "reps", value: 5 },
          target: { type: "reps", value: 5 },
        })),
      });
    }
  }

  /** The twelve sessions, every target met, three a week. */
  async function play(level: "easy" | "medium" | "hard") {
    const { getQuestById } = require("../db/quests") as typeof import("../db/quests");
    const { estimateQuestSeconds } = require("../db/estimate") as typeof import("../db/estimate");
    const { createCompletedSession } =
      require("../db/completed") as typeof import("../db/completed");
    const steps = t.sqlite
      .prepare(
        `SELECT s.questId FROM adventure_steps s JOIN adventures a ON a.id = s.adventureId
          WHERE a.enTitle = 'The Highest Branch' ORDER BY s.stepIndex`,
      )
      .all() as { questId: number }[];
    const played: { title: string; movements: string[]; minutes: number }[] = [];
    for (const [i, { questId }] of steps.entries()) {
      jest.setSystemTime(Date.now() + (i % 3 === 0 ? 3 : 2) * DAY);
      const quest = await getQuestById(questId, level as never);
      assert(quest);
      played.push({
        title: quest.enTitle,
        movements: quest.exercises.map((q) => q.exercise.enName),
        minutes: Math.round(estimateQuestSeconds(quest) / 60),
      });
      await createCompletedSession({
        questId,
        userLevel: level,
        rounds: quest.rounds,
        exercises: Array.from({ length: quest.rounds }, (_, roundIndex) =>
          quest.exercises.map((q, sortOrder) => ({
            exerciseId: q.exercise.id,
            roundIndex,
            sortOrder,
            result: q.target,
            target: q.target,
            prescribed: q.target.value,
          })),
        ).flat(),
      });
    }
    return played;
  }

  // An empty column falls back to English on screen, and nothing else would say so.
  test("is written in every language", () => {
    const languages = ["en", "fr", "de", "es", "ru", "zh"];
    const empty = (table: string, field: string, where: string) =>
      languages.flatMap((l) =>
        t.sqlite.prepare(`SELECT id FROM ${table} WHERE ${l}${field} = '' AND ${where}`).all(),
      );
    const ours =
      "enTitle IN ('The Highest Branch','The High Branch','The Well Rope','The Barn Beam')";
    for (const field of ["Title", "Description"]) {
      expect(empty("quests", field, ours)).toEqual([]);
      expect(empty("adventures", field, ours)).toEqual([]);
    }
    const steps = "adventureId = (SELECT id FROM adventures WHERE enTitle = 'The Highest Branch')";
    expect(empty("adventure_steps", "Narrative", steps)).toEqual([]);
  });

  const titleOfPull = (p: { movements: string[] }) =>
    p.movements.find((m) => PULL_LADDER.includes(m));

  const profiles: [string, string[], string, string][] = [
    ["a new hero", [], "Table Row", "Scapular Pull-Up"],
    ["a hero who hangs", ["Dead Hang"], "Scapular Pull-Up", "Pull-ups"],
    ["a hero with only the pull-up", ["Pull-ups"], "Pull-ups", "Pull-ups"],
  ];

  describe.each(profiles)("%s", (_who, owned, first, last) => {
    test.each(["easy", "medium", "hard"] as const)("at %s", async (level) => {
      if (owned.length > 0) await own(...owned);
      const played = await play(level);

      expect(played).toHaveLength(12);
      for (const p of played) {
        expect([p.title, new Set(p.movements).size]).toEqual([p.title, p.movements.length]);
        // Wider than the content window (8 to 25): these heroes meet every target for a month.
        expect(p.minutes).toBeGreaterThanOrEqual(5);
        expect(p.minutes).toBeLessThanOrEqual(30);
      }
      // One rung further every three sessions that met their target, and never the light day.
      expect([played[0], played[11]].map((p) => p && titleOfPull(p))).toEqual([first, last]);
    });
  });
});
