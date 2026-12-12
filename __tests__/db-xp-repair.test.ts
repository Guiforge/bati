/**
 * The one-time give-back (`db/xpRepair.ts`). What matters most here is who is left alone: a hero
 * who lost nothing must never be told they did.
 */

import worthThen from "./golden/xp-repair-3.0.1.json";
import { clientMock, createTestDb } from "./helpers/testDb";

let t: ReturnType<typeof createTestDb>;

const repair = () => require("../db/xpRepair") as typeof import("../db/xpRepair");

const OCTOBER = Date.UTC(2026, 9, 20, 18) / 1000;
const AUGUST = Date.UTC(2026, 7, 10, 18) / 1000;

beforeEach(() => {
  t = createTestDb();
  jest.resetModules();
  // better-sqlite3 has no async transaction: a plain BEGIN and ROLLBACK stand in for it, as in
  // `quest-file.test.ts`. That the real one is atomic is `db-transaction.test.ts`'s job.
  jest.doMock("../db/client", () => ({
    ...clientMock(t),
    transactionOrFallback: async <T>(fn: (tx: never) => Promise<T>) => {
      t.sqlite.exec("BEGIN");
      try {
        const result = await fn(t.db as never);
        t.sqlite.exec("COMMIT");
        return result;
      } catch (error) {
        t.sqlite.exec("ROLLBACK");
        throw error;
      }
    },
  }));
});

afterEach(() => t.close());

type Session = {
  paid: number;
  /** The clock of the session, rest included, as the journal holds it. */
  seconds?: number | null;
  at?: number;
  movement?: string;
  sets?: number;
  reps?: number;
  unit?: "reps" | "time";
  /** Other columns of the row, as SQL literals. */
  row?: Record<string, string>;
};

/** Three sets of twelve push-ups unless told otherwise: 108 s of effort, 36 XP at medium. */
function session({
  paid,
  seconds = 600,
  at = OCTOBER,
  movement = "Push-ups",
  sets = 3,
  reps = 12,
  unit = "reps",
  row = {},
}: Session): number {
  const columns = { durationSeconds: String(seconds), performedAt: String(at), ...row };
  const { lastInsertRowid } = t.sqlite
    .prepare(
      `INSERT INTO completed_sessions (userLevel, xpEarned, ${Object.keys(columns).join(", ")})
       VALUES ('medium', ?, ${Object.values(columns).join(", ")})`,
    )
    .run(paid);
  const id = Number(lastInsertRowid);
  const add = t.sqlite.prepare(
    `INSERT INTO completed_exercises
       (sessionId, exerciseId, roundIndex, sortOrder, resultType, resultValue, targetType, targetValue, performedAt)
     SELECT ?, id, ?, 0, ?, ?, ?, ?, ? FROM exercises WHERE enName = ?`,
  );
  for (let round = 0; round < sets; round++)
    add.run(id, round, unit, reps, unit, reps, at, movement);
  return id;
}

const xpOf = (id: number) =>
  (
    t.sqlite.prepare("SELECT xpEarned x FROM completed_sessions WHERE id = ?").get(id) as {
      x: number;
    }
  ).x;

/** Runs the repair and says what the hero would be told. */
async function gift(): Promise<number> {
  await repair().repairUnderpaidSessions();
  return repair().getXpRepairGift();
}

test("sessions cut by the old clock are paid what their sets are worth, and the total is told", async () => {
  const fast = session({ paid: 14 });
  const rested = session({ paid: 10 });
  const full = session({ paid: 36 });

  expect(await gift()).toBe(22 + 26);
  expect([fast, rested, full].map(xpOf)).toEqual([36, 36, 36]);
});

test("a hero who lost nothing, or who has no journal yet, is told nothing", async () => {
  expect(await gift()).toBe(0);

  t.sqlite.exec("DELETE FROM user_preferences");
  const full = session({ paid: 36 });
  const withBonus = session({ paid: 286 });
  expect(await gift()).toBe(0);
  expect([full, withBonus].map(xpOf)).toEqual([36, 286]);
});

test("under 10 XP in all, nothing is written", async () => {
  const id = session({ paid: 27 });
  expect(await gift()).toBe(0);
  expect(xpOf(id)).toBe(27);
});

test("it runs once: a later session is never judged, and a dismissed card stays gone", async () => {
  session({ paid: 14 });
  expect(await gift()).toBe(22);

  const later = session({ paid: 10 });
  expect(await gift()).toBe(22);
  expect(xpOf(later)).toBe(10);

  await repair().closeXpRepairGift();
  expect(await gift()).toBe(0);
});

test("what cannot be computed for sure is left alone", async () => {
  t.sqlite.exec(
    `INSERT INTO exercises (enName, frName, enDescription, frDescription, creator, difficulty, style, secondsPerRep, uuid)
     VALUES ('My Move', 'Mon geste', '', '', 'hero', 'hard', 'strength', 5, 'hero-move')`,
  );
  const left = [
    session({ paid: 10, at: AUGUST }),
    session({ paid: 10, seconds: null }),
    session({ paid: 10, sets: 0 }),
    session({ paid: 10, movement: "My Move" }),
    session({ paid: 10, row: { outing: "'walk'" } }),
    session({ paid: 10, row: { leaguesM: "1200" } }),
    session({ paid: 10, row: { byHand: "'session'" } }),
    session({ paid: 10, row: { setsEditedAt: String(OCTOBER) } }),
  ];
  const mixed = session({ paid: 10 });
  t.sqlite
    .prepare(
      `INSERT INTO completed_exercises (sessionId, exerciseId, roundIndex, sortOrder, resultType, resultValue, performedAt)
       SELECT ?, id, 0, 1, 'time', 600, ? FROM exercises WHERE style = 'expedition' LIMIT 1`,
    )
    .run(mixed, OCTOBER);

  expect(await gift()).toBe(0);
  expect([...left, mixed].map(xpOf)).toEqual([...left, mixed].map(() => 10));
});

test("the movements repriced in 0091 are read at the price they were paid", async () => {
  // 36 jump squats at 2 s: 24 XP then, 36 today. 36 burpees at 5 s, hard: 150 then, 120 today.
  const jumps = session({ paid: 24, movement: "Jump Squat" });
  const burpees = session({ paid: 100, movement: "Burpee" });

  // 36 scapular pull-ups at 2 s: 24 then. 36 single-leg deadlifts at 4 s, hard: 120 then, 48 today.
  const scapular = session({ paid: 24, movement: "Scapular Pull-Up" });
  const deadlifts = session({ paid: 100, movement: "Single-Leg Deadlift" });
  // Three hangs of 60 s: 48 when they were easy, 60 today.
  const hangs = session({ paid: 48, movement: "Dead Hang", reps: 60, unit: "time" });

  expect(await gift()).toBe(50 + 20);
  expect([jumps, burpees, scapular, deadlifts, hangs].map(xpOf)).toEqual([24, 150, 24, 120, 48]);
});

/**
 * A hero can update from 3.0.1 to any later version, and the repair then reads the prices, the names
 * and the formula of that day. The figures are what three sets of 40 reps paid in 3.0.1, for each of
 * its movements. They are history and never change, so there is no way to regenerate them: when this
 * goes red, teach `db/xpRepair.ts` the old price, or retire the repair.
 */
test("every movement of 3.0.1 is still read at what it paid then", async () => {
  const ids = Object.keys(worthThen).map((movement) => ({
    movement,
    id: session({ paid: 0, seconds: 10_000, movement, reps: 40 }),
  }));
  await repair().repairUnderpaidSessions();
  expect(Object.fromEntries(ids.map(({ movement, id }) => [movement, xpOf(id)]))).toEqual(
    worthThen,
  );
});

test("a session tapped through is still bounded by its own clock", async () => {
  const id = session({ paid: 10, seconds: 20, reps: 100 });
  await gift();
  // 20 s on the clock, three times over, is 60 s of effort: 20 XP and not the 300 it declares.
  expect(xpOf(id)).toBe(20);
});

test("interrupted halfway, nothing is kept and the next launch does it whole", async () => {
  const first = session({ paid: 14 });
  const second = session({ paid: 14 });
  t.sqlite.exec(
    `CREATE TRIGGER boom BEFORE UPDATE OF xpEarned ON completed_sessions WHEN NEW.id = ${second}
     BEGIN SELECT RAISE(ABORT, 'killed'); END`,
  );
  await expect(repair().repairUnderpaidSessions()).rejects.toThrow();
  expect([first, second].map(xpOf)).toEqual([14, 14]);

  t.sqlite.exec("DROP TRIGGER boom");
  expect(await gift()).toBe(44);
  expect([first, second].map(xpOf)).toEqual([36, 36]);
});
