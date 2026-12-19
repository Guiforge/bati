import assert from "node:assert/strict";
import { clientMock, createTestDb } from "./helpers/testDb";

/** What a finished adventure may claim the hero gained, and above all what it may not. */
describe("the gains of a finished run", () => {
  const t = createTestDb();
  type Set = { name: string; done: number; asked?: number; neutral?: boolean };
  type Session = { quest: string; level?: string; sets: Set[]; deleted?: boolean };

  beforeAll(() => {
    jest.resetModules();
    jest.doMock("../db/client", () => clientMock(t));
  });

  afterEach(() => {
    t.sqlite.exec(
      "DELETE FROM adventure_run_steps; DELETE FROM adventure_runs; DELETE FROM completed_exercises; DELETE FROM completed_sessions",
    );
  });

  afterAll(() => t.close());

  const id = (table: string, column: string, value: string) => {
    const row = t.sqlite.prepare(`SELECT id FROM ${table} WHERE ${column} = ?`).get(value);
    assert(row, value);
    return (row as { id: number }).id;
  };
  const insert = (sql: string, ...args: unknown[]) =>
    Number(t.sqlite.prepare(sql).run(...args).lastInsertRowid);

  async function gainsOf(sessions: Session[], status = "finished") {
    const adventureId = id("adventures", "enTitle", "The Highest Branch");
    const runId = insert(
      "INSERT INTO adventure_runs (adventureId, status, finishedAt) VALUES (?, ?, 1796000000)",
      adventureId,
      status,
    );
    sessions.forEach(({ quest, level = "medium", sets, deleted }, stepIndex) => {
      const questId = id("quests", "enTitle", quest);
      const sessionId = insert(
        "INSERT INTO completed_sessions (questId, userLevel, performedAt) VALUES (?, ?, 1796000000)",
        questId,
        level,
      );
      sets.forEach((s, sortOrder) => {
        insert(
          `INSERT INTO completed_exercises (sessionId, exerciseId, sortOrder, resultType, resultValue,
             targetType, targetValue, ladderNeutral, performedAt) VALUES (?, ?, ?, 'reps', ?, 'reps', ?, ?, 1796000000)`,
          sessionId,
          id("exercises", "enName", s.name),
          sortOrder,
          s.done,
          s.asked ?? s.done,
          s.neutral ? 1 : 0,
        );
      });
      insert(
        "INSERT INTO adventure_run_steps (runId, stepIndex, questId, status, completedSessionId) VALUES (?, ?, ?, 'completed', ?)",
        runId,
        stepIndex,
        questId,
        deleted ? null : sessionId,
      );
    });
    const { getLastRunGains } = require("../db/runGains") as typeof import("../db/runGains");
    const run = await getLastRunGains(adventureId);
    return (
      run && {
        sessions: run.sessions,
        gains: run.gains.map((g) =>
          g.kind === "rung"
            ? `${g.from.enName} > ${g.to.enName}`
            : `${g.exercise.enName} ${g.from.value} > ${g.to.value}`,
        ),
      }
    );
  }

  const A = "The High Branch";
  const B = "The Well Rope";
  const day = (quest: string, name: string, done: number, more: Partial<Set & Session> = {}) => ({
    quest,
    level: more.level,
    deleted: more.deleted,
    sets: [{ name, done, asked: more.asked, neutral: more.neutral }],
  });

  test("the whole climb, not its last rung, and before any figure", async () => {
    expect(
      await gainsOf([
        {
          quest: A,
          sets: [
            { name: "Table Row", done: 5 },
            { name: "Push-ups", done: 8 },
          ],
        },
        day(B, "Inverted Row", 5),
        {
          quest: A,
          sets: [
            { name: "Dead Hang", done: 30 },
            { name: "Push-ups", done: 11 },
          ],
        },
      ]),
    ).toEqual({ sessions: 3, gains: ["Table Row > Dead Hang", "Push-ups 8 > 11"] });
  });

  test("a rung only tried is not a rung climbed", async () => {
    const run = await gainsOf([
      day(A, "Table Row", 5),
      day(B, "Inverted Row", 5),
      day(A, "Dead Hang", 10, { asked: 30 }),
    ]);
    expect(run?.gains).toEqual(["Table Row > Inverted Row"]);
  });

  test.each([
    ["another quest", day(B, "Squat", 15)],
    ["another level", day(A, "Squat", 15, { level: "hard" })],
    ["a light week", day(A, "Squat", 15, { neutral: true })],
    ["a deleted session", day(A, "Squat", 15, { deleted: true })],
    ["a lower figure", day(A, "Squat", 8)],
    ["an easier rung", day(A, "Wall Sit", 30)],
  ])("no gain is claimed from %s", async (_what, last) => {
    const run = await gainsOf([day(A, "Squat", 12), last]);
    expect(run?.gains).toEqual([]);
    expect(run?.sessions).toBe(last.deleted ? 1 : 2);
  });

  test("a run the hero left says nothing", async () => {
    expect(await gainsOf([day(A, "Squat", 12), day(A, "Squat", 15)], "left")).toBeNull();
  });
});
