import assert from "node:assert/strict";

import type { AchievementProgress } from "../db/achievements";
import { dayKey } from "../db/dates";
import { clientMock, createTestDb } from "./helpers/testDb";

const DAY = 24 * 60 * 60 * 1000;

function daysAgo(n: number, hour = 12): Date {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(hour, 0, 0, 0);
  return d;
}

const seconds = (d: Date) => Math.floor(d.getTime() / 1000);

// Every suite below reads through `db/client`, which opens expo-sqlite at import: the mock has to
// be in place before the first require, pure helpers included.
const t = createTestDb();
jest.doMock("../db/client", () => clientMock(t));
afterAll(() => t.close());

const describeFlame: typeof import("../db/streaks").describeFlame = (...args) =>
  (require("../db/streaks") as typeof import("../db/streaks")).describeFlame(...args);

// A pivot nowhere near the real clock: these tests are about the lit days, not the sleeping ones.
const NEVER_BRIDGED = new Date(2100, 0, 1);

describe("describeFlame", () => {
  test("a rest day is lit, and says until when", () => {
    // Two sessions three and two days ago: the trailing week holds both until the older one
    // leaves it, three days from now. The forgiving clause needs both inside the *previous* week,
    // which never happens here, so the flame goes out on the fourth day.
    const flame = describeFlame([daysAgo(3), daysAgo(2)], 2, new Date(), NEVER_BRIDGED);
    assert(flame.litUntil);
    expect(flame.current).toBeGreaterThan(0);
    const until = Math.round((flame.litUntil.getTime() - daysAgo(0, 0).getTime()) / DAY);
    expect(until).toBe(3);
  });

  test("the best run's end is the day it went out, not today", () => {
    const old = [daysAgo(60), daysAgo(59)];
    const flame = describeFlame(old, 2, new Date(), NEVER_BRIDGED);
    expect(flame.current).toBe(0);
    expect(flame.litUntil).toBeNull();
    // Two runs of six: the week that holds both sessions, then the forgiven week after it, with
    // one dark day between. A tie keeps the later run, the one the hero remembers.
    expect(flame.best).toBe(6);
    assert(flame.bestEndedOn);
    expect(Math.round((daysAgo(0, 0).getTime() - flame.bestEndedOn.getTime()) / DAY)).toBe(47);
    expect(flame.bestIsCurrent).toBe(false);
    expect(flame.litDaysLast30).toBe(0);
  });

  test("an empty history has nothing to say", () => {
    const flame = describeFlame([], 2);
    expect(flame).toMatchObject({ current: 0, best: 0, bestEndedOn: null, litUntil: null });
  });
});

describe("db/journal pure helpers", () => {
  const journal = () => require("../db/journal") as typeof import("../db/journal");

  test("placeRun counts a tie against this run and refuses a first run", () => {
    const at = new Date();
    const rows = [
      { sessionId: 1, value: 40, at },
      { sessionId: 2, value: 55, at },
      { sessionId: 3, value: 40, at },
    ];
    expect(journal().placeRun(rows, 3, "reps")).toMatchObject({ rank: 3, outOf: 3, mine: 40 });
    expect(journal().placeRun(rows, 2, "reps")).toMatchObject({ rank: 1, values: [55, 40, 40] });
    expect(journal().placeRun([{ sessionId: 1, value: 10, at }], 1, "reps")).toBeNull();
  });

  test("pickMuscleShift names the muscle this session moved most", () => {
    const rows = [
      { sessionId: 1, muscle: "legs" as const, volume: 90 },
      { sessionId: 1, muscle: "chest" as const, volume: 10 },
      { sessionId: 2, muscle: "chest" as const, volume: 20 },
      { sessionId: 2, muscle: "legs" as const, volume: 5 },
    ];
    expect(journal().pickMuscleShift(rows, 2)).toEqual({ muscle: "chest", before: 10, after: 24 });
    expect(journal().pickMuscleShift(rows, 99)).toBeNull();
    // A first session has nothing before it to shift from.
    expect(
      journal().pickMuscleShift(
        rows.filter((r) => r.sessionId === 2),
        2,
      ),
    ).toBeNull();
  });

  test("monthWindows compares the same number of days, and never past a short month", () => {
    const mid = journal().monthWindows(new Date(2026, 8, 15, 9));
    expect(mid.previous.from).toEqual(new Date(2026, 7, 1));
    // The whole of August 15th, not August 15th at nine: the label says "same 15 days".
    expect(mid.previous.to).toEqual(new Date(new Date(2026, 7, 16).getTime() - 1));

    const end = journal().monthWindows(new Date(2026, 2, 31, 12));
    expect(end.previous.to.getMonth()).toBe(1);
    expect(end.previous.to.getDate()).toBe(28);
  });

  test("nextOnShelf skips what is already earned but not yet written", () => {
    const entry = (code: string, current: number, target: number, isUnlocked = false) =>
      ({
        code,
        isUnlocked,
        currentValue: current,
        targetValue: target,
        progress: (current / target) * 100,
      }) as unknown as AchievementProgress;
    const next = journal().nextOnShelf([
      entry("a", 10, 10),
      entry("b", 5, 7),
      entry("c", 3, 14),
      entry("d", 1, 1, true),
    ]);
    expect(next?.code).toBe("b");
  });
});

describe("db/journal", () => {
  beforeEach(() => {
    t.sqlite.exec(`
      DELETE FROM boss_damage_log;
      DELETE FROM boss_fights;
      DELETE FROM adventure_run_steps;
      DELETE FROM adventure_runs;
      DELETE FROM completed_exercises;
      DELETE FROM completed_sessions;
    `);
  });

  const journal = () => require("../db/journal") as typeof import("../db/journal");
  const bossFights = () => require("../db/bossFights") as typeof import("../db/bossFights");

  function exerciseId(enName: string): number {
    const row = t.sqlite
      .prepare("SELECT id FROM exercises WHERE enName = ? AND creator = 'Admin'")
      .get(enName) as { id: number } | undefined;
    assert(row);
    return row.id;
  }

  function session(id: number, at: Date, extra = ""): void {
    t.sqlite.exec(
      `INSERT INTO completed_sessions (id, performedAt, durationSeconds, xpEarned${extra ? `, ${extra.split("=")[0]}` : ""})
       VALUES (${id}, ${seconds(at)}, 600, 50${extra ? `, ${extra.split("=")[1]}` : ""})`,
    );
  }

  function set(sessionId: number, exercise: number, value: number, at: Date, round = 0): void {
    t.sqlite.exec(
      `INSERT INTO completed_exercises (sessionId, exerciseId, roundIndex, sortOrder, resultType, resultValue, targetType, targetValue, performedAt)
       VALUES (${sessionId}, ${exercise}, ${round}, 0, 'reps', ${value}, 'reps', 10, ${seconds(at)})`,
    );
  }

  test("a light week's session neither ranks nor is ranked among the runs of its quest", async () => {
    const pushups = exerciseId("Push-ups");
    const quest = t.sqlite.prepare("SELECT id FROM quests ORDER BY id LIMIT 1").get() as {
      id: number;
    };
    for (const [id, day, value] of [
      [1, 6, 30],
      [2, 4, 20],
      [3, 2, 10],
    ] as const) {
      session(id, daysAgo(day), `questId=${quest.id}`);
      set(id, pushups, value, daysAgo(day));
    }
    // The light one: fewest reps, every set neutral.
    t.sqlite.exec("UPDATE completed_exercises SET ladderNeutral = 1 WHERE sessionId = 3");
    const { getCompletedSessionById } =
      require("../db/completed") as typeof import("../db/completed");
    const light = await getCompletedSessionById(3);
    const normal = await getCompletedSessionById(2);
    assert(light && normal);
    expect(await journal().getQuestStanding(light)).toBeNull();
    expect(await journal().getQuestStanding(normal)).toMatchObject({ rank: 2, outOf: 2 });
  });

  test("the wall ages a record from the first set that reached it, and dates it by the last", async () => {
    const pushups = exerciseId("Push-ups");
    session(1, daysAgo(20));
    set(1, pushups, 12, daysAgo(20));
    session(2, daysAgo(10));
    set(2, pushups, 24, daysAgo(10));
    session(3, daysAgo(1));
    set(3, pushups, 24, daysAgo(1));

    const [entry] = await journal().getRecordWall(4);
    assert(entry);
    expect(entry).toMatchObject({ best: 24, last: 24, seasonBest: 24 });
    expect(entry.recordAt?.getTime()).toBe(seconds(daysAgo(10)) * 1000);
    // The date on the row, and the session it opens, are the last time it was done.
    expect(entry.lastHitAt?.getTime()).toBe(seconds(daysAgo(1)) * 1000);
    expect(entry.lastHitSessionId).toBe(3);
  });

  test("the stats page's lighter reads agree with the full period figures", async () => {
    const pushups = exerciseId("Push-ups");
    session(1, daysAgo(40), "hasNewRecords=1");
    set(1, pushups, 12, daysAgo(40));
    session(2, daysAgo(3));
    set(2, pushups, 9, daysAgo(3));
    const now = new Date();
    const all = await journal().getPeriodFigures(null, now);
    expect(await journal().periodReps(null, now)).toBe(all.reps);
    expect(await journal().periodReps(daysAgo(30), now)).toBe(9);
  });

  test("a session's rung is the step getNextProgression builds, closest to earned first", async () => {
    const climbable = t.sqlite
      .prepare(
        `SELECT e.id FROM exercises e WHERE e.creator = 'Admin'
         AND EXISTS (SELECT 1 FROM exercises n WHERE n.prerequisiteExerciseId = e.id)
         ORDER BY e.id LIMIT 2`,
      )
      .all() as { id: number }[];
    const [low, high] = climbable.map((r) => r.id);
    assert(low && high);
    // `high` is met in the last two sessions in a row, `low` in one: the rung shown is `high`'s.
    for (const [id, day, value] of [
      [1, 5, 12],
      [2, 3, 12],
      [3, 1, 12],
    ] as const) {
      session(id, daysAgo(day));
      set(id, high, id === 1 ? 4 : value, daysAgo(day));
      if (id === 3) set(id, low, value, daysAgo(day), 1);
    }
    const { getCompletedSessionById } =
      require("../db/completed") as typeof import("../db/completed");
    const { getNextProgression } = require("../db/exercises") as typeof import("../db/exercises");
    const last = await getCompletedSessionById(3);
    assert(last);
    const rung = await journal().getSessionRung(last);
    const step = await getNextProgression(high);
    assert(step);
    // Every field agrees, the fork it opens (`alsoNext`) included: the quest log used to drop it.
    expect(rung).toEqual(step);
    expect(rung?.metTarget).toBe(2);
  });

  test("a session's rung carries the fork it opens", async () => {
    const pushups = exerciseId("Push-ups");
    session(1, daysAgo(1));
    set(1, pushups, 12, daysAgo(1));
    const { getCompletedSessionById } =
      require("../db/completed") as typeof import("../db/completed");
    const last = await getCompletedSessionById(1);
    assert(last);
    const rung = await journal().getSessionRung(last);
    const opened = [rung?.next.enName, ...(rung?.alsoNext ?? []).map((m) => m.enName)];
    expect(opened.sort()).toEqual(["Diamond Push-Up", "Dip", "Pike Push-Up"]);
  });

  test("the wall keeps the season's best beside an old record", async () => {
    const squat = exerciseId("Squat");
    session(1, daysAgo(400));
    set(1, squat, 40, daysAgo(400));
    session(2, daysAgo(20));
    set(2, squat, 18, daysAgo(20));
    session(3, daysAgo(2));
    set(3, squat, 15, daysAgo(2));
    const [entry] = await journal().getRecordWall(4);
    expect(entry).toMatchObject({ best: 40, last: 15, seasonBest: 18 });
  });

  test("the history reads a page at a time, newest first", async () => {
    for (let i = 1; i <= 5; i++) session(i, daysAgo(i));
    const { listCompletedSessions } =
      require("../db/completed") as typeof import("../db/completed");
    const first = await listCompletedSessions(2, 0);
    const second = await listCompletedSessions(2, 2);
    expect(first.map((r) => r.id)).toEqual([1, 2]);
    expect(second.map((r) => r.id)).toEqual([3, 4]);
  });

  test("the history can be read by kind", async () => {
    for (let i = 1; i <= 4; i++) session(i, daysAgo(i));
    t.sqlite.exec("UPDATE completed_sessions SET outing = 'run' WHERE id IN (2, 4)");
    const { listCompletedSessions, historyKinds } =
      require("../db/completed") as typeof import("../db/completed");
    const ids = async (kind: "session" | "run" | "all") =>
      (await listCompletedSessions(9, 0, kind)).map((r) => r.id);
    expect(await ids("run")).toEqual([2, 4]);
    expect(await ids("session")).toEqual([1, 3]);
    expect(await ids("all")).toEqual([1, 2, 3, 4]);
    expect((await historyKinds()).sort()).toEqual(["run", "session"]);
  });

  test("the Journal version moves with a new session and with bonus XP, and holds otherwise", async () => {
    session(1, daysAgo(3));
    const before = await journal().getJournalVersion();
    expect(await journal().getJournalVersion()).toBe(before);
    session(2, daysAgo(1));
    const added = await journal().getJournalVersion();
    expect(added).not.toBe(before);
    t.sqlite.exec("UPDATE completed_sessions SET xpEarned = xpEarned + 5 WHERE id = 1");
    expect(await journal().getJournalVersion()).not.toBe(added);
  });

  test("the Journal version moves when a light week is accepted or ended", async () => {
    session(1, daysAgo(3));
    const { acceptLightWeek, endLightWeek } =
      require("../db/lightWeek") as typeof import("../db/lightWeek");
    const before = await journal().getJournalVersion();
    await acceptLightWeek(new Date());
    const accepted = await journal().getJournalVersion();
    expect(accepted).not.toBe(before);
    await endLightWeek(new Date());
    expect(await journal().getJournalVersion()).not.toBe(accepted);
  });

  test("the Journal version moves with a correction of a session written down", async () => {
    session(1, daysAgo(3));
    const before = await journal().getJournalVersion();
    t.sqlite.exec("UPDATE completed_sessions SET byHandEditedAt = 5 WHERE id = 1");
    expect(await journal().getJournalVersion()).not.toBe(before);
  });

  test("the Journal version moves with a pause declared", async () => {
    session(1, daysAgo(3));
    const { startPause } = require("../db/pause") as typeof import("../db/pause");
    const before = await journal().getJournalVersion();
    await startPause(dayKey(daysAgo(-7)));
    expect(await journal().getJournalVersion()).not.toBe(before);
  });

  test("the Journal version moves with a set corrected below the record", async () => {
    session(1, daysAgo(5));
    session(2, daysAgo(3));
    const pushups = exerciseId("Push-ups");
    set(1, pushups, 20, daysAgo(5));
    set(2, pushups, 10, daysAgo(3));
    const { correctLoggedSet } =
      require("../db/personalRecords") as typeof import("../db/personalRecords");
    const before = await journal().getJournalVersion();
    const row = t.sqlite
      .prepare("SELECT id FROM completed_exercises WHERE sessionId = 2")
      .get() as {
      id: number;
    };
    expect(await correctLoggedSet(row.id, 12)).toBe("updated");
    expect(await journal().getJournalVersion()).not.toBe(before);
  });

  test("the starter wall is the first quest's own movements, never logged", async () => {
    const expected = t.sqlite
      .prepare(
        `SELECT DISTINCT e.enName FROM quest_exercises qe
         JOIN quests q ON q.id = qe.questId JOIN exercises e ON e.id = qe.exerciseId
         WHERE q.enTitle = 'The Squire''s Awakening' AND q.author = 'Admin' ORDER BY qe.sortOrder`,
      )
      .all() as { enName: string }[];
    const wall = await journal().getStarterWall();
    expect(wall.length).toBeGreaterThan(0);
    expect(wall.map((w) => w.name.en)).toEqual(expected.slice(0, 4).map((r) => r.enName));
    expect(wall.every((w) => w.best === null)).toBe(true);
  });

  test("period figures count a held second as a third of a rep, and outings apart", async () => {
    const plank = exerciseId("Plank");
    session(1, daysAgo(2));
    t.sqlite.exec(
      `INSERT INTO completed_exercises (sessionId, exerciseId, roundIndex, sortOrder, resultType, resultValue, performedAt)
       VALUES (1, ${plank}, 0, 0, 'time', 60, ${seconds(daysAgo(2))})`,
    );
    session(2, daysAgo(1), "outing='walk'");
    t.sqlite.exec("UPDATE completed_sessions SET leaguesM = 5200 WHERE id = 2");

    const figures = await journal().getPeriodFigures(daysAgo(5), new Date());
    expect(figures).toMatchObject({
      quests: 1,
      outings: 1,
      reps: 20,
      questSeconds: 600,
      outingSeconds: 600,
      leaguesM: 5200,
      xp: 100,
    });

    const days = await journal().getActivityDays(daysAgo(5), new Date());
    expect([...days.values()].map((d) => d.outings).sort()).toEqual([0, 1]);
    session(3, daysAgo(1, 8));
    const mixed = await journal().getActivityDays(daysAgo(5), new Date());
    expect([...mixed.values()].filter((d) => d.outings && d.quest)).toHaveLength(1);
  });

  test("a boss report names the last blow, its round and the health it took", async () => {
    const pushups = exerciseId("Push-ups");
    const squat = exerciseId("Squat");
    const quest = t.sqlite.prepare("SELECT id FROM quests LIMIT 1").get() as { id: number };
    t.sqlite.exec(`
      INSERT INTO adventures (id, questId, kind, enTitle, frTitle, sortOrder) VALUES (900, ${quest.id}, 'boss', 'Test Golem', 'Le Golem', 0);
      INSERT INTO adventure_runs (id, adventureId, status, startedAt, finishedAt) VALUES (1, 900, 'finished', ${seconds(daysAgo(9))}, ${seconds(daysAgo(1))});
      INSERT INTO boss_fights (id, adventureId, totalHp, currentHp, defeatedAt) VALUES (1, 900, 100, 0, ${seconds(daysAgo(1))});
    `);
    session(10, daysAgo(5));
    session(11, daysAgo(1));
    set(11, squat, 12, daysAgo(1), 0);
    set(11, pushups, 21, daysAgo(1), 2);
    t.sqlite.exec(`
      INSERT INTO adventure_run_steps (runId, stepIndex, questId, status, completedSessionId) VALUES
        (1, 0, ${quest.id}, 'completed', 10), (1, 1, ${quest.id}, 'completed', 11);
      INSERT INTO boss_damage_log (bossFightId, completedSessionId, exerciseId, damageDealt, roundIndex) VALUES
        (1, 10, ${squat}, 60, 0), (1, 11, ${squat}, 22, 0), (1, 11, ${pushups}, 18, 2);
    `);

    const { getCompletedSessionById } =
      require("../db/completed") as typeof import("../db/completed");
    const killing = await getCompletedSessionById(11);
    assert(killing);
    const report = await journal().getKillReport(killing);
    assert(report);
    expect(report.pool).toBe(100);
    expect(report.steps).toBe(2);
    expect(report.lastBlow).toMatchObject({ value: 21, roundIndex: 2, healthBefore: 18 });
    expect(report.hurt.map((h) => h.damage)).toEqual([82, 18]);

    // Each blow carries its own movement's names, read from the catalogue row, not retyped here.
    const names = (id: number) =>
      t.sqlite
        .prepare(
          "SELECT enName AS en, frName AS fr, deName AS de, esName AS es, zhName AS zh FROM exercises WHERE id = ?",
        )
        .get(id) as Record<"en" | "fr" | "de" | "es" | "zh", string>;
    expect(names(pushups).fr).not.toBe("");
    expect(report.lastBlow?.name).toMatchObject(names(pushups));
    expect(report.hurt[0]?.name).toMatchObject(names(squat));
    expect(report.hurt[1]?.name).toMatchObject(names(pushups));

    // In Russian the report reads the catalogue's ruName, not the English name.
    const ru = (id: number) =>
      t.sqlite.prepare("SELECT ruName, enName FROM exercises WHERE id = ?").get(id) as {
        ruName: string;
        enName: string;
      };
    expect(ru(pushups).ruName).not.toBe("");
    expect(ru(pushups).ruName).not.toBe(ru(pushups).enName);
    expect(report.lastBlow?.name?.ru).toBe(ru(pushups).ruName);
    expect(report.hurt[0]?.name?.ru).toBe(ru(squat).ruName);

    const earlier = await getCompletedSessionById(10);
    assert(earlier);
    expect(await journal().getKillReport(earlier)).toBeNull();

    const kills = await journal().getBossKills();
    expect(kills).toHaveLength(1);
    expect(kills[0]?.sessionId).toBe(11);
  });

  /** One boss killed in one session by the given blows, in log order. */
  function killWith(blows: string): void {
    const quest = t.sqlite.prepare("SELECT id FROM quests LIMIT 1").get() as { id: number };
    t.sqlite.exec(`
      DELETE FROM adventures WHERE id IN (900, 901, 902);
      INSERT INTO adventures (id, questId, kind, enTitle, frTitle, sortOrder) VALUES (901, ${quest.id}, 'boss', 'Name Golem', 'Le Golem', 0);
      INSERT INTO adventure_runs (id, adventureId, status, startedAt, finishedAt) VALUES (1, 901, 'finished', ${seconds(daysAgo(9))}, ${seconds(daysAgo(1))});
      INSERT INTO boss_fights (id, adventureId, totalHp, currentHp, defeatedAt) VALUES (1, 901, 100, 0, ${seconds(daysAgo(1))});
    `);
    session(10, daysAgo(1));
    t.sqlite.exec(`
      INSERT INTO adventure_run_steps (runId, stepIndex, questId, status, completedSessionId) VALUES (1, 0, ${quest.id}, 'completed', 10);
      INSERT INTO boss_damage_log (bossFightId, completedSessionId, exerciseId, damageDealt, roundIndex) VALUES ${blows};
    `);
  }

  async function reportOfSession10() {
    const { getCompletedSessionById } =
      require("../db/completed") as typeof import("../db/completed");
    const killing = await getCompletedSessionById(10);
    assert(killing);
    const report = await journal().getKillReport(killing);
    assert(report);
    return report;
  }

  test("a blow with no movement behind it has no name", async () => {
    killWith("(1, 10, NULL, 100, 0)");
    const report = await reportOfSession10();
    expect(report.lastBlow?.name).toBeNull();
    expect(report.hurt.map((h) => h.name)).toEqual([null]);
  });

  test("a hero's movement keeps the names it was written with", async () => {
    const id = Number(
      t.sqlite
        .prepare(
          `INSERT INTO exercises (enName, frName, deName, esName, zhName, enDescription, frDescription, creator, createdAt, updatedAt)
           VALUES ('Hero Burpee', 'Burpee du héros', 'Held-Burpee', 'Burpee heroico', '英雄波比', '', '', 'hero', 1, 1)`,
        )
        .run().lastInsertRowid,
    );
    killWith(`(1, 10, ${id}, 100, 0)`);
    const report = await reportOfSession10();
    const kept = {
      en: "Hero Burpee",
      fr: "Burpee du héros",
      de: "Held-Burpee",
      es: "Burpee heroico",
      zh: "英雄波比",
    };
    expect(report.lastBlow?.name).toMatchObject(kept);
    expect(report.hurt[0]?.name).toMatchObject(kept);
    // No Russian name written: ru stays empty so the screen falls back to English through pick.
    expect(report.lastBlow?.name?.ru).toBe("");
    expect(report.hurt[0]?.name?.ru).toBe("");
  });

  test("a hero boss with a name is reported under that name, in every language", async () => {
    const quest = t.sqlite.prepare("SELECT id FROM quests LIMIT 1").get() as { id: number };
    t.sqlite.exec(`
      DELETE FROM adventures WHERE id IN (900, 901, 902);
      INSERT INTO hero_bosses (uuid, name, monster, artJson) VALUES
        ('0192f000-0000-7000-8000-000000000001', 'Nightcoil', 'fire_dragon.webp', '{"defeated":"data:image/jpeg;base64,D"}');
      INSERT INTO adventures (id, questId, kind, author, enTitle, frTitle, bossImagePath, heroBossUuid, sortOrder) VALUES
        (901, ${quest.id}, 'boss', 'hero', 'My tale', 'Mon conte', 'fire_dragon.webp', '0192f000-0000-7000-8000-000000000001', 1000);
      INSERT INTO adventure_runs (id, adventureId, status, startedAt, finishedAt) VALUES (1, 901, 'finished', ${seconds(daysAgo(9))}, ${seconds(daysAgo(1))});
      INSERT INTO boss_fights (id, adventureId, totalHp, currentHp, defeatedAt) VALUES (1, 901, 100, 0, ${seconds(daysAgo(1))});
    `);
    session(10, daysAgo(1));
    t.sqlite.exec(`
      INSERT INTO adventure_run_steps (runId, stepIndex, questId, status, completedSessionId) VALUES (1, 0, ${quest.id}, 'completed', 10);
      INSERT INTO boss_damage_log (bossFightId, completedSessionId, damageDealt, roundIndex) VALUES (1, 10, 100, 0);
    `);
    const { getCompletedSessionById } =
      require("../db/completed") as typeof import("../db/completed");
    const killing = await getCompletedSessionById(10);
    assert(killing);
    const report = await journal().getKillReport(killing);
    assert(report);
    expect(report.title).toEqual({
      en: "Nightcoil",
      fr: "Nightcoil",
      de: "Nightcoil",
      es: "Nightcoil",
      ru: "Nightcoil",
      zh: "Nightcoil",
    });
    expect(report.bossArt).toEqual({ defeated: "data:image/jpeg;base64,D" });
  });

  test("a kill is reported under the boss's name at the tier it was fought at, never the adventure's", async () => {
    const quest = t.sqlite.prepare("SELECT id FROM quests LIMIT 1").get() as { id: number };
    t.sqlite.exec(`
      DELETE FROM adventures WHERE id IN (900, 901, 902);
      INSERT INTO adventures (id, questId, kind, enTitle, frTitle, bossImagePath, sortOrder) VALUES
        (901, ${quest.id}, 'boss', 'The Druid''s Path', 'La Voie', 'fire_dragon.webp', 0),
        (902, ${quest.id}, 'boss', 'The Iron Lord', 'Le Seigneur', 'stone_golem.webp', 1);
      INSERT INTO adventure_runs (id, adventureId, status, startedAt, finishedAt) VALUES (1, 901, 'finished', ${seconds(daysAgo(9))}, ${seconds(daysAgo(1))});
      INSERT INTO boss_fights (id, adventureId, totalHp, currentHp, defeatedAt) VALUES (1, 901, 100, 0, ${seconds(daysAgo(1))});
    `);
    session(10, daysAgo(1));
    t.sqlite.exec(`
      INSERT INTO adventure_run_steps (runId, stepIndex, questId, status, completedSessionId) VALUES (1, 0, ${quest.id}, 'completed', 10);
      INSERT INTO boss_damage_log (bossFightId, completedSessionId, damageDealt, roundIndex) VALUES (1, 10, 100, 0);
    `);
    const { getCompletedSessionById } =
      require("../db/completed") as typeof import("../db/completed");
    const killing = await getCompletedSessionById(10);
    assert(killing);
    const { BOSSES } = require("../constants/bosses") as typeof import("../constants/bosses");
    const report = await journal().getKillReport(killing);
    assert(report);
    expect(report.title).toEqual(BOSSES.fire_dragon.name);
    // The Iron Lord has no fight yet: the report says one still stands, without its name.
    expect(report.nextBoss).toEqual({ name: null });
    // Met the way the app does it: the session start writes the fight (loadLiveBossFight).
    await bossFights().getOrCreateBossFight(902, "medium");
    const met = await journal().getKillReport(killing);
    expect(met?.nextBoss).toEqual({ name: BOSSES.stone_golem.name });
    const [kill] = await journal().getBossKills();
    expect(kill?.title).toEqual(BOSSES.fire_dragon.name);

    // A rematch felled later is the legendary one; the first kill keeps its own name.
    t.sqlite.exec(`
      INSERT INTO adventure_runs (id, adventureId, status, startedAt, finishedAt) VALUES (2, 901, 'finished', ${seconds(new Date(Date.now() - 2000))}, ${seconds(new Date())});
    `);
    const kills = await journal().getBossKills();
    expect(kills.map((k) => k.title.en)).toEqual([
      BOSSES.fire_dragon.legendaryName.en,
      BOSSES.fire_dragon.name.en,
    ]);
  });

  test("a kill of a campaign with no boss painting is named by the campaign's title in each language", async () => {
    const quest = t.sqlite.prepare("SELECT id FROM quests LIMIT 1").get() as { id: number };
    t.sqlite.exec(`
      DELETE FROM adventures WHERE id IN (900, 901, 902);
      INSERT INTO adventures (id, questId, kind, enTitle, frTitle, deTitle, esTitle, ruTitle, zhTitle, sortOrder) VALUES
        (901, ${quest.id}, 'boss', 'Name Golem', 'Le Golem', 'Der Golem', 'El Golem', 'Голем', '魔像', 0);
      INSERT INTO adventure_runs (id, adventureId, status, startedAt, finishedAt) VALUES (1, 901, 'finished', ${seconds(daysAgo(9))}, ${seconds(daysAgo(1))});
    `);
    const row = t.sqlite
      .prepare(
        "SELECT enTitle AS en, frTitle AS fr, deTitle AS de, esTitle AS es, ruTitle AS ru, zhTitle AS zh FROM adventures WHERE id = 901",
      )
      .get() as Record<"en" | "fr" | "de" | "es" | "ru" | "zh", string>;
    expect(row.ru).not.toBe(row.en);
    const [kill] = await journal().getBossKills();
    expect(kill?.title).toEqual(row);
  });

  test("a finished route campaign is not a boss kill", async () => {
    const quest = t.sqlite.prepare("SELECT id FROM quests LIMIT 1").get() as { id: number };
    t.sqlite.exec(`
      DELETE FROM adventures WHERE id IN (900, 901, 902);
      INSERT INTO adventures (id, questId, kind, enTitle, frTitle, sortOrder) VALUES (901, ${quest.id}, 'route', 'A Road', 'Une route', 0);
      INSERT INTO adventure_runs (id, adventureId, status, startedAt, finishedAt) VALUES (1, 901, 'finished', ${seconds(daysAgo(9))}, ${seconds(daysAgo(1))});
    `);
    expect(await journal().getBossKills()).toEqual([]);
  });

  test("a boss campaign left with a finish date is not a boss kill", async () => {
    const quest = t.sqlite.prepare("SELECT id FROM quests LIMIT 1").get() as { id: number };
    t.sqlite.exec(`
      DELETE FROM adventures WHERE id IN (900, 901, 902);
      INSERT INTO adventures (id, questId, kind, enTitle, frTitle, sortOrder) VALUES (901, ${quest.id}, 'boss', 'Name Golem', 'Le Golem', 0);
      INSERT INTO adventure_runs (id, adventureId, status, startedAt, finishedAt) VALUES (1, 901, 'left', ${seconds(daysAgo(9))}, ${seconds(daysAgo(1))});
    `);
    expect(await journal().getBossKills()).toEqual([]);
  });

  test("the standing bosses are the boss campaigns never won, in gallery order", async () => {
    const quest = t.sqlite.prepare("SELECT id FROM quests LIMIT 1").get() as { id: number };
    t.sqlite.exec(`
      DELETE FROM adventure_runs;
      DELETE FROM adventures WHERE kind = 'boss' OR id IN (901, 902, 903);
      INSERT INTO adventures (id, questId, kind, enTitle, frTitle, bossImagePath, sortOrder) VALUES
        (901, ${quest.id}, 'boss', 'The Druid''s Path', 'La Voie', 'fire_dragon.webp', 0),
        (902, ${quest.id}, 'boss', 'The Iron Lord', 'Le Seigneur', 'stone_golem.webp', 1),
        (903, ${quest.id}, 'route', 'A road', 'Une route', NULL, 2);
    `);
    // Nothing won: every boss stands, the route is not one.
    expect((await journal().getStandingBosses()).map((b) => b.adventureId)).toEqual([901, 902]);

    t.sqlite.exec(`
      INSERT INTO adventure_runs (id, adventureId, status, startedAt, finishedAt) VALUES (1, 901, 'finished', ${seconds(daysAgo(2))}, ${seconds(daysAgo(1))});
    `);
    const standing = await journal().getStandingBosses();
    expect(standing.map((b) => b.adventureId)).toEqual([902]);
    expect(standing[0]?.imagePath).toBe("stone_golem.webp");
  });

  // F-04: met is "its fight exists", which a session of the campaign creates before the boss is
  // shown. Beaten or not does not matter; a campaign never started stays unmet.
  test("a standing boss is met once its fight exists, and the met ones come first", async () => {
    const quest = t.sqlite.prepare("SELECT id FROM quests LIMIT 1").get() as { id: number };
    t.sqlite.exec(`
      DELETE FROM adventure_runs;
      DELETE FROM boss_fights;
      DELETE FROM adventures WHERE kind = 'boss' OR id IN (901, 902, 903);
      INSERT INTO adventures (id, questId, kind, enTitle, frTitle, bossImagePath, sortOrder) VALUES
        (901, ${quest.id}, 'boss', 'The Druid''s Path', 'La Voie', 'fire_dragon.webp', 0),
        (902, ${quest.id}, 'boss', 'The Iron Lord', 'Le Seigneur', 'stone_golem.webp', 1);
    `);
    const met = async () =>
      (await journal().getStandingBosses()).map((b) => [b.adventureId, b.met]);
    expect(await met()).toEqual([
      [901, false],
      [902, false],
    ]);

    // Met comes first, ahead of an earlier campaign in the gallery the hero has not started.
    await bossFights().getOrCreateBossFight(902, "medium");
    expect(await met()).toEqual([
      [902, true],
      [901, false],
    ]);
  });
});
