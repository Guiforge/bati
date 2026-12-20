import assert from "node:assert/strict";
import { SERIES } from "@/constants/adventureShelves";
import { clientMock, createTestDb } from "./helpers/testDb";

/** Each way a chapter opens, read from a real journal, and what keeps it waiting. */
describe("the chapters of a series", () => {
  const t = createTestDb();

  beforeAll(() => {
    jest.resetModules();
    jest.doMock("../db/client", () => clientMock(t));
  });
  afterEach(() => {
    t.sqlite.exec(
      "DELETE FROM completed_exercises; DELETE FROM completed_sessions; DELETE FROM adventure_runs",
    );
  });
  afterAll(() => t.close());

  const idOf = (table: "adventures" | "exercises", column: string, name: string) =>
    (t.sqlite.prepare(`SELECT id FROM ${table} WHERE ${column} = ?`).get(name) as { id: number })
      .id;

  const run = (title: string, status: "active" | "finished" | "left") =>
    t.sqlite
      .prepare("INSERT INTO adventure_runs (adventureId, status) VALUES (?, ?)")
      .run(idOf("adventures", "enTitle", title), status);

  function train(
    movement: string,
    type: "reps" | "time",
    values: number[],
    target = 1,
  ): Promise<number> {
    const { createCompletedSession } =
      require("../db/completed") as typeof import("../db/completed");
    return createCompletedSession({
      exercises: values.map((value, roundIndex) => ({
        exerciseId: idOf("exercises", "enName", movement),
        roundIndex,
        sortOrder: 0,
        result: { type, value },
        target: { type, value: target },
      })),
    });
  }

  async function chapter(title: string) {
    const { listChapters } = require("../db/chapters") as typeof import("../db/chapters");
    const found = (await listChapters()).find((c) => c.adventure.enTitle === title);
    assert(found);
    return { waiting: found.waiting, byJournal: found.byJournal, begun: found.begun };
  }

  const PUSH = "More Stubborn Than Steel";
  const PULL = "Above the Branch";
  const WAITING = { waiting: true, byJournal: false, begun: false };
  const OPEN = { waiting: false, byJournal: false, begun: false };
  const BY_JOURNAL = { waiting: false, byJournal: true, begun: false };

  test("every chapter finds its adventure, the one before it and its movement", async () => {
    const { listChapters } = require("../db/chapters") as typeof import("../db/chapters");
    const chapters = await listChapters();
    expect(chapters.map((c) => [c.adventure.enTitle, c.after.enTitle])).toEqual(
      Object.entries(SERIES).map(([title, { after }]) => [title, after]),
    );
    for (const { opens } of Object.values(SERIES)) {
      expect(idOf("exercises", "enName", opens.movement)).toBeGreaterThan(0);
    }
  });

  test("a new hero: both wait", async () => {
    expect([await chapter(PUSH), await chapter(PULL)]).toEqual([WAITING, WAITING]);
  });

  test("the chapter before, finished, opens it, and only it", async () => {
    run("The Last Nail", "finished");
    expect([await chapter(PUSH), await chapter(PULL)]).toEqual([OPEN, WAITING]);
  });

  test("a run of its own, even left, keeps it open", async () => {
    run(PUSH, "left");
    expect(await chapter(PUSH)).toEqual({ ...OPEN, begun: true });
  });

  test("three sets at the threshold open it, two do not, nor three at less", async () => {
    await train("Push-ups", "reps", [8, 8]);
    await train("Push-ups", "reps", [8, 8, 7]);
    await train("Dead Hang", "time", [20, 20, 19]);
    expect([await chapter(PUSH), await chapter(PULL)]).toEqual([WAITING, WAITING]);

    await train("Push-ups", "reps", [8, 9, 8]);
    await train("Dead Hang", "time", [20, 20, 20]);
    expect([await chapter(PUSH), await chapter(PULL)]).toEqual([BY_JOURNAL, BY_JOURNAL]);
  });

  test("one clean session on a rung above opens it, a missed one or an easier rung does not", async () => {
    await train("Diamond Push-Up", "reps", [5, 5], 6);
    await train("Knee Push-Up", "reps", [20, 20, 20]);
    expect(await chapter(PUSH)).toEqual(WAITING);

    await train("Diamond Push-Up", "reps", [6, 6], 6);
    expect(await chapter(PUSH)).toEqual(BY_JOURNAL);
  });

  test("the journal alone does not announce it in the middle of the chapter before", async () => {
    await train("Push-ups", "reps", [8, 8, 8]);
    run("The Last Nail", "active");
    expect(await chapter(PUSH)).toEqual(WAITING);
  });

  test("a deleted session closes what it alone had opened", async () => {
    const id = await train("Push-ups", "reps", [8, 8, 8]);
    t.sqlite.prepare("DELETE FROM completed_sessions WHERE id = ?").run(id);
    t.sqlite.prepare("DELETE FROM completed_exercises WHERE sessionId = ?").run(id);
    expect(await chapter(PUSH)).toEqual(WAITING);
  });
});
