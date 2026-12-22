import assert from "node:assert/strict";

import { renderHook, waitFor } from "@testing-library/react-native";
import { clientMock, createTestDb } from "./helpers/testDb";

// The Journal's stats read on focus; here, once on mount.
jest.mock("expo-router", () => ({
  useFocusEffect: (effect: () => void) =>
    (require("react") as typeof import("react")).useEffect(effect, []),
}));

const seconds = (d: Date) => Math.floor(d.getTime() / 1000);

// `db/chronicle` reads through `db/client`, which opens expo-sqlite at import.
const t = createTestDb();
jest.doMock("../db/client", () => clientMock(t));
afterAll(() => t.close());

const chronicle = () => require("../db/chronicle") as typeof import("../db/chronicle");

/**
 * The year's chronicle opens in December on the year so far and in January on the year just
 * finished, and not in any other month: it is a once-a-year moment, not a monthly report.
 */
describe("chronicleWindow", () => {
  test("December shows the year so far, up to now", () => {
    const now = new Date(2026, 11, 15, 9, 30);
    expect(chronicle().chronicleWindow(now)).toEqual({
      year: 2026,
      from: new Date(2026, 0, 1),
      to: now,
    });
  });

  test("January shows the whole of the year just finished", () => {
    const window = chronicle().chronicleWindow(new Date(2027, 0, 10));
    expect(window).toEqual({
      year: 2026,
      from: new Date(2026, 0, 1),
      to: new Date(new Date(2027, 0, 1).getTime() - 1),
    });
  });

  test("any other month has no chronicle", () => {
    expect(chronicle().chronicleWindow(new Date(2026, 10, 30))).toBeNull();
    expect(chronicle().chronicleWindow(new Date(2027, 1, 1))).toBeNull();
  });
});

describe("getChronicle", () => {
  beforeEach(() => {
    t.sqlite.exec(`
      DELETE FROM adventure_run_steps;
      DELETE FROM adventure_runs;
      DELETE FROM completed_exercises;
      DELETE FROM completed_sessions;
      DELETE FROM user_preferences WHERE key = 'oath';
    `);
  });

  function session(id: number, at: Date, xp = 50, outing: string | null = null, metres = 0): void {
    t.sqlite.exec(
      `INSERT INTO completed_sessions (id, performedAt, durationSeconds, xpEarned, outing, leaguesM)
       VALUES (${id}, ${seconds(at)}, 600, ${xp}, ${outing ? `'${outing}'` : "NULL"}, ${metres || "NULL"})`,
    );
  }

  function bossKill(runId: number, at: Date): void {
    const quest = t.sqlite.prepare("SELECT id FROM quests LIMIT 1").get() as { id: number };
    t.sqlite.exec(`
      INSERT OR IGNORE INTO adventures (id, questId, kind, enTitle, frTitle, bossImagePath, sortOrder)
        VALUES (950, ${quest.id}, 'boss', 'Boss', 'Boss', 'fire_dragon.webp', 0);
      INSERT INTO adventure_runs (id, adventureId, status, startedAt, finishedAt)
        VALUES (${runId}, 950, 'finished', ${seconds(at) - 86400}, ${seconds(at)});
    `);
  }

  const window2026 = () => {
    const window = chronicle().chronicleWindow(new Date(2027, 0, 10));
    assert(window);
    return window;
  };

  test("counts the year's sessions and nothing on either side of it", async () => {
    session(1, new Date(2025, 11, 31, 20));
    session(2, new Date(2026, 2, 3, 12));
    session(3, new Date(2026, 6, 14, 12), 50, "walk", 4200);
    session(4, new Date(2027, 0, 2, 12));

    const year = await chronicle().getChronicle(window2026());
    assert(year);
    expect(year.figures.quests).toBe(1);
    expect(year.figures.outings).toBe(1);
    expect(year.figures.questSeconds).toBe(600);
    expect(year.figures.leaguesM).toBe(4200);
  });

  test("counts only the bosses felled inside the year", async () => {
    session(1, new Date(2026, 5, 1, 12));
    bossKill(1, new Date(2025, 11, 20, 12));
    bossKill(2, new Date(2026, 5, 1, 12));
    bossKill(3, new Date(2026, 8, 1, 12));
    bossKill(4, new Date(2027, 0, 5, 12));

    const year = await chronicle().getChronicle(window2026());
    expect(year?.bosses).toBe(2);
  });

  test("a boss felled on the window's first second counts, one on the next year's does not", async () => {
    const { from, to } = window2026();
    session(1, new Date(2026, 5, 1, 12));
    bossKill(1, from);
    bossKill(2, new Date(Math.floor(to.getTime() / 1000) * 1000));
    bossKill(3, new Date(2027, 0, 1));
    const year = await chronicle().getChronicle(window2026());
    expect(year?.bosses).toBe(2);
  });

  test("December's chronicle counts a boss felled on the very second it was opened", async () => {
    const now = new Date(2026, 11, 15, 9, 0, 0, 0);
    const window = chronicle().chronicleWindow(now);
    assert(window);
    session(1, new Date(2026, 11, 15, 8));
    bossKill(1, now);
    const year = await chronicle().getChronicle(window);
    expect(year?.bosses).toBe(1);
  });

  test("December's chronicle stops at now: a session later the same day is not in it", async () => {
    const window = chronicle().chronicleWindow(new Date(2026, 11, 15, 9));
    assert(window);
    session(1, new Date(2026, 11, 15, 8));
    session(2, new Date(2026, 11, 15, 18));
    const year = await chronicle().getChronicle(window);
    expect(year?.figures.quests).toBe(1);
  });

  test("the longest flame is the real flame, cut at the first of January", async () => {
    // December 2025's days are last year's and not counted, but the flame they lit is the one the
    // hero saw on the 1st: lit from the 1st (the week ending then holds seven) to the 15th (the
    // week before it holds the 2nd and the 3rd), at the default quota of two. Fifteen days, where
    // a flame rebuilt from the year's sessions alone would start dark on the 1st and give 14.
    for (let day = 20; day <= 31; day++) session(day, new Date(2025, 11, day, 12));
    for (let day = 1; day <= 3; day++) session(100 + day, new Date(2026, 0, day, 12));
    const year = await chronicle().getChronicle(window2026());
    expect(year?.longestFlame).toBe(15);
  });

  test("the 1st of January is lit by a week two weeks back, as the hero's flame was", async () => {
    // The 19th and 20th of December fill the week that ends on the 25th, which keeps the flame lit
    // through the 1st and no further. No later session lights anything: one day.
    session(1, new Date(2025, 11, 19, 12));
    session(2, new Date(2025, 11, 20, 12));
    session(3, new Date(2026, 5, 1, 12));
    const year = await chronicle().getChronicle(window2026());
    expect(year?.longestFlame).toBe(1);
  });

  test("the flame is measured against the hero's own oath", async () => {
    // Three sessions on the 1st to the 3rd: fourteen days at the default two a week, five at three.
    t.sqlite.exec(
      `INSERT INTO user_preferences (key, value) VALUES ('oath', '{"metric":"weekly_sessions","weeklyTarget":3}')`,
    );
    for (let day = 1; day <= 3; day++) session(day, new Date(2026, 0, day, 12));
    const year = await chronicle().getChronicle(window2026());
    expect(year?.longestFlame).toBe(5);
  });

  test("the longest flame stops at the window's end, though the flame burns on into January", async () => {
    // Every day from the 18th to the 31st of December: lit from the 19th (two in the week), and
    // the year's count stops on the 31st, where the forgiving week would carry it to the 14th.
    for (let day = 18; day <= 31; day++) session(day, new Date(2026, 11, day, 12));
    const year = await chronicle().getChronicle(window2026());
    expect(year?.longestFlame).toBe(13);
  });

  test("the longest flame is the year's best run, not the one still going", async () => {
    for (let day = 1; day <= 3; day++) session(day, new Date(2026, 0, day, 12));
    session(10, new Date(2026, 11, 30, 12));
    session(11, new Date(2026, 11, 31, 12));
    const year = await chronicle().getChronicle(window2026());
    expect(year?.longestFlame).toBe(14);
  });

  test("a walk to the letterbox does not light the chronicle's flame, as it lights no other", async () => {
    // Under ten minutes of moving is a logged session and not an appearance (`countsAsSession`).
    for (let day = 1; day <= 20; day += 2) {
      t.sqlite.exec(
        `INSERT INTO completed_sessions (id, performedAt, durationSeconds, movingSeconds, xpEarned, outing)
         VALUES (${day}, ${seconds(new Date(2026, 2, day, 12))}, 300, 240, 5, 'walk')`,
      );
    }
    const year = await chronicle().getChronicle(window2026());
    assert(year);
    expect(year.figures.outings).toBe(10);
    expect(year.longestFlame).toBe(0);
  });

  test("the village tier is the one the year ended on, built by every year before it", async () => {
    const { calculateLevelFromXp } = require("../db/userLevel") as typeof import("../db/userLevel");
    const { getVillageTier } = require("../db/village") as typeof import("../db/village");
    session(1, new Date(2024, 5, 1, 12), 4_000);
    session(2, new Date(2026, 3, 1, 12), 600);
    // January's sessions belong to next year's chronicle, and to its village.
    session(3, new Date(2027, 0, 2, 12), 50_000);
    // The year's own XP crosses a tier, so neither the years before nor the year alone is enough.
    const ended = getVillageTier(calculateLevelFromXp(4_600));
    expect(ended).not.toBe(getVillageTier(calculateLevelFromXp(4_000)));
    expect(ended).not.toBe(getVillageTier(calculateLevelFromXp(600)));
    const year = await chronicle().getChronicle(window2026());
    expect(year?.villageTier).toBe(ended);
  });

  test("starts on the first session when the hero arrived during the year", async () => {
    session(1, new Date(2026, 9, 8, 18));
    session(2, new Date(2026, 9, 9, 18));
    const year = await chronicle().getChronicle(window2026());
    expect(year?.since).toEqual(new Date(2026, 9, 8, 18));
  });

  test("starts on the first of January for a hero who was already there", async () => {
    session(1, new Date(2025, 4, 1, 12));
    session(2, new Date(2026, 4, 1, 12));
    const year = await chronicle().getChronicle(window2026());
    expect(year?.since).toEqual(new Date(2026, 0, 1));
  });

  test("a year without a session has no chronicle", async () => {
    session(1, new Date(2025, 4, 1, 12));
    expect(await chronicle().getChronicle(window2026())).toBeNull();
  });

  test("December's last sessions, read for the flame, do not make a year of their own", async () => {
    // Inside the two weeks the flame looks back over, and outside the year: no chronicle.
    session(1, new Date(2025, 11, 25, 12));
    expect(await chronicle().getChronicle(window2026())).toBeNull();
  });

  test("a boss felled after midnight on New Year's Eve belongs to the year its session began in", async () => {
    // A session is dated by its start, a run by when it was saved: the 31st at 23:40, saved on
    // the 1st at 00:15. The session, its minutes and its XP are 2026's, so its boss is too.
    const started = new Date(2026, 11, 31, 23, 40);
    session(1, started);
    bossKill(1, new Date(2027, 0, 1, 0, 15));
    const quest = t.sqlite.prepare("SELECT id FROM quests LIMIT 1").get() as { id: number };
    t.sqlite.exec(
      `INSERT INTO adventure_run_steps (runId, stepIndex, questId, status, completedSessionId)
       VALUES (1, 0, ${quest.id}, 'completed', 1)`,
    );
    const year = await chronicle().getChronicle(window2026());
    expect(year?.figures.quests).toBe(1);
    expect(year?.bosses).toBe(1);
  });

  /** The one fact each panel tells. */
  describe("the panels", () => {
    const idOf = (enName: string) => {
      const row = t.sqlite.prepare("SELECT id FROM exercises WHERE enName = ?").get(enName) as
        | { id: number }
        | undefined;
      assert(row, enName);
      return row.id;
    };
    let row = 0;
    /** One set of a session; `target` far below the result unless told, so no rung is refused by it. */
    function set(sessionId: number, at: Date, enName: string, value: number, type = "reps"): void {
      t.sqlite.exec(
        `INSERT INTO completed_exercises
           (id, sessionId, exerciseId, sortOrder, performedAt, targetType, targetValue, resultType, resultValue)
         VALUES (${++row}, ${sessionId}, ${idOf(enName)}, 0, ${seconds(at)}, '${type}', 1, '${type}', ${value})`,
      );
    }
    /** One session a week from a day of the year, with one set of the movement in each. */
    function practice(firstId: number, enName: string, values: number[], type = "reps"): void {
      values.forEach((value, i) => {
        const at = new Date(2026, 1, 1 + 7 * i, 12, firstId % 60);
        session(firstId + i, at);
        set(firstId + i, at, enName, value, type);
      });
    }
    const year = async () => {
      const chronicled = await chronicle().getChronicle(window2026());
      assert(chronicled);
      return chronicled;
    };
    const told = async () => {
      const { exercise } = await year();
      return exercise && [exercise.exercise.enName, exercise.from, exercise.to];
    };

    test("the months add up to the year's sessions, the 31st at 23:40 included", async () => {
      session(1, new Date(2025, 4, 1, 12));
      session(2, new Date(2026, 0, 1, 0, 0));
      session(3, new Date(2026, 6, 14, 12), 50, "walk", 4200);
      session(4, new Date(2026, 11, 31, 23, 40));
      session(5, new Date(2027, 0, 1, 0, 10));
      // Written down by hand: the figures leave it out of the quests, so the months do too.
      session(6, new Date(2026, 3, 2, 12));
      t.sqlite.exec("UPDATE completed_sessions SET byHand = 1 WHERE id = 6");
      const { months, figures } = await year();
      expect(months.map((m) => m.sessions)).toEqual([1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
      expect(months.reduce((n, m) => n + m.sessions, 0)).toBe(figures.quests + figures.outings);
    });

    test("the months start with the hero, not with a January they were not there for", async () => {
      session(1, new Date(2026, 9, 8, 18));
      const { months, startTier } = await year();
      expect(months.map((m) => m.start.getMonth())).toEqual([9, 10, 11]);
      expect(startTier).toBe(1);
    });

    test("one portrait per boss, and the rematches add up to the bosses", async () => {
      session(1, new Date(2026, 5, 1, 12));
      bossKill(1, new Date(2025, 11, 20, 12));
      bossKill(2, new Date(2026, 5, 1, 12));
      bossKill(3, new Date(2026, 8, 1, 12));
      const { kills, bosses } = await year();
      expect(kills.map((k) => k.times)).toEqual([2]);
      expect(bosses).toBe(2);
    });

    test("the exercise goes from the best of its first sessions to a height reached twice", async () => {
      // The first target was lowered to 1, and one evening the count ran away.
      practice(1, "Push-ups", [1, 8, 7, 10, 12, 15, 15, 60]);
      expect(await told()).toEqual(["Push-ups", 8, 15]);
    });

    test("a light week in December takes nothing back", async () => {
      practice(1, "Push-ups", [8, 8, 8, 12, 14, 14, 5, 5]);
      expect(await told()).toEqual(["Push-ups", 8, 14]);
    });

    test("seconds are counted in steps of five, so a long hold does not win by its unit", async () => {
      practice(1, "Plank", [30, 30, 30, 40, 45, 45], "time");
      practice(101, "Push-ups", [5, 5, 5, 9, 11, 11]);
      expect(await told()).toEqual(["Push-ups", 5, 11]);
    });

    test("the rare movement that climbed beats the daily one that did not", async () => {
      practice(1, "Squat", [20, 20, 20, 20, 20, 20, 21, 21, 21, 21, 21, 21]);
      practice(101, "Push-ups", [4, 4, 4, 8, 9, 9]);
      expect((await told())?.[0]).toBe("Push-ups");
    });

    test("no exercise when nothing gained, when five sessions are all there is, or for a walker", async () => {
      practice(1, "Push-ups", [10, 10, 10, 10, 10, 10]);
      practice(101, "Squat", [5, 5, 5, 20, 20]);
      for (let i = 0; i < 8; i++) session(201 + i, new Date(2026, 7, 1 + i, 12), 50, "walk", 3000);
      expect(await told()).toBeNull();
    });

    test("the feat is the longest outing out of several, never the only one", async () => {
      session(1, new Date(2026, 2, 1, 12), 50, "walk", 3000);
      expect((await year()).feat).toBeNull();
      const at = new Date(2026, 8, 12, 12);
      session(2, at, 50, "walk", 18_400);
      session(3, new Date(2026, 9, 12, 12), 50, "walk", 90_000);
      t.sqlite.exec("UPDATE completed_sessions SET byHand = 1 WHERE id = 3");
      expect((await year()).feat).toEqual({ kind: "outing", metres: 18_400, at, outing: "walk" });
    });

    /** Enough clean sessions on a summit of three rungs or more to earn it, one a day from `start`. */
    const climb = (start: Date) => {
      const { summit } = t.sqlite
        .prepare(
          `SELECT s.enName AS summit FROM exercises s
             JOIN exercises p ON p.id = s.prerequisiteExerciseId
            WHERE p.prerequisiteExerciseId IS NOT NULL
              AND s.id NOT IN (SELECT prerequisiteExerciseId FROM exercises WHERE prerequisiteExerciseId IS NOT NULL)
            ORDER BY s.id LIMIT 1`,
        )
        .get() as { summit: string };
      for (let i = 0; i < 5; i++) {
        const at = new Date(start.getTime() + i * 86_400_000);
        session(500 + i, at);
        set(500 + i, at, summit, 100);
      }
      return summit;
    };

    test("a path climbed in the year is its feat, ahead of any outing", async () => {
      session(1, new Date(2026, 2, 1, 12), 50, "walk", 3000);
      session(2, new Date(2026, 2, 2, 12), 50, "walk", 9000);
      const summit = climb(new Date(2026, 4, 1, 12));
      const { feat } = await year();
      expect(feat?.kind === "path" && feat.summit.enName).toBe(summit);
    });

    test("a path climbed the year before is not this one's", async () => {
      climb(new Date(2025, 4, 1, 12));
      session(1, new Date(2026, 2, 1, 12));
      expect((await year()).feat).toBeNull();
    });

    test("the village is rebuilt as it stood at a date", async () => {
      const { getVillageBuildings } = require("../db/village") as typeof import("../db/village");
      practice(1, "Push-ups", [400, 400, 400, 400]);
      const total = (upTo?: Date) =>
        getVillageBuildings(upTo).then((all) => all.reduce((n, b) => n + b.level, 0));
      const january = await total(new Date(2025, 11, 31));
      const whole = await total();
      expect(january).toBeLessThan(whole);
      expect(await total(new Date(2026, 11, 31))).toBe(whole);
    });
  });

  /** The Journal's door: open only on a year that holds a session, so it never opens on nothing. */
  describe("chronicleToOpen", () => {
    test("January opens last year's when it holds a session", async () => {
      session(1, new Date(2026, 4, 1, 12));
      expect(await chronicle().chronicleToOpen(new Date(2027, 0, 10))).toEqual(window2026());
    });

    test("a hero who skipped last year has no door, whatever came before or after", async () => {
      session(1, new Date(2025, 4, 1, 12));
      session(2, new Date(2027, 0, 5, 12));
      expect(await chronicle().chronicleToOpen(new Date(2027, 0, 10))).toBeNull();
    });

    test("no door outside December and January", async () => {
      session(1, new Date(2026, 4, 1, 12));
      expect(await chronicle().chronicleToOpen(new Date(2026, 10, 30))).toBeNull();
    });

    test("the Journal's stats carry the year to open, read by the real loader", async () => {
      session(1, new Date(2026, 4, 1, 12));
      jest.useFakeTimers({ now: new Date(2027, 0, 10), doNotFake: ["nextTick", "setImmediate"] });
      const { useJournalStats } =
        require("../components/journal/stats/useJournalStats") as typeof import("../components/journal/stats/useJournalStats");
      const { result } = await renderHook(() => useJournalStats());
      await waitFor(() => expect(result.current.stats).not.toBeNull());
      jest.useRealTimers();
      expect(result.current.stats?.chronicle).toEqual(window2026());
    });
  });

  /** The finished month's door: a week long, and never beside the year's. */
  describe("monthToOpen", () => {
    const february = {
      year: 2026,
      from: new Date(2026, 1, 1),
      to: new Date(+new Date(2026, 2, 1) - 1),
    };
    const three = () => {
      for (const day of [1, 14, 28]) session(day, new Date(2026, 1, day, 12));
    };

    test("the first seven days of the next month, then no more", async () => {
      three();
      expect(await chronicle().monthToOpen(new Date(2026, 2, 1, 0, 1))).toEqual(february);
      expect(await chronicle().monthToOpen(new Date(2026, 2, 7, 23, 59))).toEqual(february);
      expect(await chronicle().monthToOpen(new Date(2026, 2, 8))).toBeNull();
    });

    test("under three sessions it is not offered, its neighbours' and hand-written ones aside", async () => {
      session(1, new Date(2026, 0, 31, 23));
      session(2, new Date(2026, 1, 3, 12));
      session(3, new Date(2026, 1, 4, 12));
      session(4, new Date(2026, 1, 5, 12));
      session(5, new Date(2026, 2, 1, 0, 30));
      t.sqlite.exec("UPDATE completed_sessions SET byHand = 1 WHERE id = 4");
      expect(await chronicle().monthToOpen(new Date(2026, 2, 2))).toBeNull();
    });

    test("while the year's is open, there is none", async () => {
      for (const day of [1, 2, 3]) {
        session(day, new Date(2026, 10, day, 12));
        session(10 + day, new Date(2026, 11, day, 12));
      }
      expect(await chronicle().monthToOpen(new Date(2026, 11, 4))).toBeNull();
      expect(await chronicle().monthToOpen(new Date(2027, 0, 4))).toBeNull();
    });

    test("January is told in February, its figures its own", async () => {
      session(1, new Date(2026, 11, 31, 12));
      for (const day of [4, 5, 31]) session(10 + day, new Date(2027, 0, day, 23, 30));
      session(50, new Date(2027, 1, 1, 0, 30));
      const window = await chronicle().monthToOpen(new Date(2027, 1, 2));
      assert(window);
      const month = await chronicle().getChronicle(window);
      expect(month?.figures.quests).toBe(3);
      expect(month?.months).toEqual([{ start: new Date(2027, 0, 1), sessions: 3 }]);
      expect(month?.since).toEqual(new Date(2027, 0, 1));
    });
  });
});
