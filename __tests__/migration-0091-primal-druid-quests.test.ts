import assert from "node:assert/strict";

import type Database from "better-sqlite3";

import { createTestDb } from "./helpers/testDb";

/**
 * `0091_primal_druid_quests.sql` (issue #250): four animal movements and the three-quest
 * druid line built from them, plus the route adventure that groups the quests.
 *
 * The harness has already run the whole journal on an empty database, so this is the
 * migration's promise in rows: the movements exist as Admin seed content with a pattern,
 * a measure and muscles; every new exercise is used by at least one quest; the three
 * quests carry their archetype, their rounds and their rest; and the adventure holds the
 * three quests as steps 0-2 with no quest repeated.
 *
 * The design rules themselves (hardest first, no consecutive pattern repeat, duration
 * window, rest ranges, 12 sets per muscle) live in `content-invariants.test.ts`, which
 * reads the same migrated database — this file only pins that the content is here at all.
 * Without 0091 every lookup below finds nothing.
 */
type ExerciseRow = {
  enName: string;
  frName: string;
  deName: string;
  esName: string;
  ruName: string;
  zhName: string;
  enDescription: string;
  frDescription: string;
  deDescription: string;
  esDescription: string;
  ruDescription: string;
  zhDescription: string;
  imagePath: string;
  creator: string;
  difficulty: string;
  equipment: string;
  style: string;
  pattern: string | null;
  measure: string | null;
  impact: number;
  secondsPerRep: number;
};

const exerciseOf = (sqlite: Database.Database, name: string): ExerciseRow => {
  const row = sqlite
    .prepare("SELECT * FROM exercises WHERE creator = 'Admin' AND enName = ?")
    .get(name) as ExerciseRow | undefined;
  assert(row, `no seed movement named ${name}`);
  return row;
};

const musclesOf = (sqlite: Database.Database, name: string): string[] =>
  (
    sqlite
      .prepare(
        `SELECT em.muscle FROM exercise_muscles em
         JOIN exercises e ON e.id = em.exerciseId
         WHERE e.creator = 'Admin' AND e.enName = ?
         ORDER BY em.muscle`,
      )
      .all(name) as { muscle: string }[]
  ).map((r) => r.muscle);

type QuestRow = {
  id: number;
  enTitle: string;
  archetype: string | null;
  rounds: number;
  restSeconds: number;
  author: string;
};

const questOf = (sqlite: Database.Database, title: string): QuestRow => {
  const row = sqlite
    .prepare("SELECT * FROM quests WHERE author = 'Admin' AND enTitle = ?")
    .get(title) as QuestRow | undefined;
  assert(row, `no seed quest named ${title}`);
  return row;
};

const slotsOf = (
  sqlite: Database.Database,
  questId: number,
): {
  sortOrder: number;
  enName: string;
  targetType: string;
  targetMin: number;
  targetMax: number;
}[] =>
  sqlite
    .prepare(
      `SELECT qe.sortOrder, e.enName, qe.targetType, qe.targetMin, qe.targetMax
       FROM quest_exercises qe JOIN exercises e ON e.id = qe.exerciseId
       WHERE qe.questId = ? ORDER BY qe.sortOrder`,
    )
    .all(questId) as {
    sortOrder: number;
    enName: string;
    targetType: string;
    targetMin: number;
    targetMax: number;
  }[];

describe("0091 seeds the primal druid content", () => {
  let sqlite: Database.Database;

  beforeAll(() => {
    sqlite = createTestDb().sqlite;
  });

  afterAll(() => {
    sqlite.close();
  });

  test("the four animal movements exist as Admin seed rows, fully translated", () => {
    for (const name of ["Crab Walk", "Frog Jump", "Ape Walk", "Inchworm"]) {
      const row = exerciseOf(sqlite, name);
      // Six name columns and six description columns: a new row ships translated in
      // every language the catalogue carries (0080, 0081), not English-behind-a-blank.
      for (const column of [
        "enName",
        "frName",
        "deName",
        "esName",
        "ruName",
        "zhName",
        "enDescription",
        "frDescription",
        "deDescription",
        "esDescription",
        "ruDescription",
        "zhDescription",
      ] as const) {
        expect(row[column].length).toBeGreaterThan(0);
      }
      expect(row.equipment).toBe("none");
      expect(row.pattern).not.toBeNull();
      // A seed movement declares how it is measured, and its quest slots must agree.
      expect(row.measure).toBe("reps");
    }
  });

  test("the movements carry the pattern, difficulty and impact the quests assume", () => {
    expect(exerciseOf(sqlite, "Crab Walk")).toMatchObject({
      difficulty: "medium",
      style: "cardio",
      pattern: "locomotion",
      impact: 0,
      secondsPerRep: 3,
    });
    expect(exerciseOf(sqlite, "Frog Jump")).toMatchObject({
      difficulty: "hard",
      style: "cardio",
      pattern: "squat",
      impact: 1,
      secondsPerRep: 3,
    });
    expect(exerciseOf(sqlite, "Ape Walk")).toMatchObject({
      difficulty: "hard",
      style: "cardio",
      pattern: "locomotion",
      impact: 0,
      secondsPerRep: 3,
    });
    expect(exerciseOf(sqlite, "Inchworm")).toMatchObject({
      difficulty: "medium",
      style: "calisthenics",
      pattern: "hinge",
      impact: 0,
      secondsPerRep: 4,
    });
  });

  test("the movements are muscled, and Bear Crawl is not duplicated", () => {
    expect(musclesOf(sqlite, "Crab Walk")).toEqual(["arms", "legs", "shoulder"]);
    expect(musclesOf(sqlite, "Frog Jump")).toEqual(["abs", "legs"]);
    expect(musclesOf(sqlite, "Ape Walk")).toEqual(["arms", "legs", "shoulder"]);
    expect(musclesOf(sqlite, "Inchworm")).toEqual(["abs", "arms", "shoulder"]);
    // Bear Crawl already existed (0010); 0091 reuses it instead of seeding a second one.
    const bears = sqlite
      .prepare(
        "SELECT COUNT(*) AS n FROM exercises WHERE creator = 'Admin' AND enName = 'Bear Crawl'",
      )
      .get() as { n: number };
    expect(bears.n).toBe(1);
  });

  test("the three quests exist with archetype, rounds and rest", () => {
    expect(questOf(sqlite, "Run with the Pack")).toMatchObject({
      archetype: "circuit",
      rounds: 3,
      restSeconds: 45,
    });
    expect(questOf(sqlite, "Leap of the Frog")).toMatchObject({
      archetype: "metabolic",
      rounds: 3,
      restSeconds: 30,
    });
    expect(questOf(sqlite, "The Wild Hunt")).toMatchObject({
      archetype: "circuit",
      rounds: 4,
      restSeconds: 45,
    });
  });

  test("the quests run the animal movements, hardest first, in their own units", () => {
    const pack = slotsOf(sqlite, questOf(sqlite, "Run with the Pack").id);
    expect(pack.map((s) => s.enName)).toEqual(["Ape Walk", "Frog Jump", "Inchworm", "Crab Walk"]);
    expect(pack.map((s) => s.targetType)).toEqual(["reps", "reps", "reps", "reps"]);

    const frog = slotsOf(sqlite, questOf(sqlite, "Leap of the Frog").id);
    expect(frog.map((s) => s.enName)).toEqual(["Frog Jump", "Bear Crawl", "Inchworm", "Crab Walk"]);
    // Bear Crawl is measured in time (its slot in The Bear's Road, 0016); the slot agrees.
    expect(frog[1]).toMatchObject({ targetType: "time", targetMin: 30, targetMax: 40 });

    const hunt = slotsOf(sqlite, questOf(sqlite, "The Wild Hunt").id);
    expect(hunt.map((s) => s.enName)).toEqual([
      "Frog Jump",
      "Mountain Climber",
      "Inchworm",
      "Crab Walk",
    ]);
    expect(hunt[1]).toMatchObject({ targetType: "time", targetMin: 30, targetMax: 45 });
  });

  test("every new movement is used by at least one quest", () => {
    for (const name of ["Crab Walk", "Frog Jump", "Ape Walk", "Inchworm"]) {
      const used = sqlite
        .prepare(
          `SELECT COUNT(*) AS n FROM quest_exercises qe
           JOIN exercises e ON e.id = qe.exerciseId
           JOIN quests q ON q.id = qe.questId
           WHERE e.creator = 'Admin' AND e.enName = ? AND q.author = 'Admin'`,
        )
        .get(name) as { n: number };
      expect(used.n).toBeGreaterThan(0);
    }
  });

  test("the adventure groups the three quests as steps 0-2, in order, once each", () => {
    const adventure = sqlite
      .prepare("SELECT * FROM adventures WHERE author = 'Admin' AND enTitle = 'The Druid''s Hunt'")
      .get() as { id: number; questId: number; kind: string; isActive: number } | undefined;
    assert(adventure, "no seed adventure named The Druid's Hunt");
    expect(adventure.kind).toBe("route");
    expect(adventure.isActive).toBe(1);

    const steps = sqlite
      .prepare(
        `SELECT s.stepIndex, q.enTitle FROM adventure_steps s
         JOIN quests q ON q.id = s.questId
         WHERE s.adventureId = ? ORDER BY s.stepIndex`,
      )
      .all(adventure.id) as { stepIndex: number; enTitle: string }[];
    expect(steps).toEqual([
      { stepIndex: 0, enTitle: "Run with the Pack" },
      { stepIndex: 1, enTitle: "Leap of the Frog" },
      { stepIndex: 2, enTitle: "The Wild Hunt" },
    ]);
    // The adventure points at its first step's quest, as The Monk's Enlightenment does.
    expect(adventure.questId).toBe(questOf(sqlite, "Run with the Pack").id);
  });
});
