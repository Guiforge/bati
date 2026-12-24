import assert from "node:assert/strict";
import { clientMock, createTestDb } from "./helpers/testDb";

// The Journal's running block: which outings are runs, the month's pace, the best times kept in
// `runBests`, and the 12 minute test the hero confirms.

const t = createTestDb();
jest.doMock("../db/client", () => clientMock(t));
jest.doMock("@/db/client", () => clientMock(t));
afterAll(() => t.close());

const runs = () => require("../db/runs") as typeof import("../db/runs");
const gps = () => require("../db/gps") as typeof import("../db/gps");
const preferences = () => require("../db/preferences") as typeof import("../db/preferences");

const LON_PER_METRE = 1 / (111_194.93 * Math.cos((43.6 * Math.PI) / 180));
const NOW = new Date(2026, 9, 20, 12);

beforeEach(() => {
  for (const table of ["gps_points", "completed_exercises", "completed_sessions"]) {
    t.sqlite.exec(`DELETE FROM ${table}`);
  }
  t.sqlite.exec(
    "DELETE FROM user_preferences WHERE key IN ('runBests','cooperTests','trainingLevel')",
  );
});

function outing(uuid: string, at: Date, columns: Record<string, string | number | null> = {}) {
  const all = { outing: "run", leaguesM: 3000, movingSeconds: 900, ...columns };
  const names = Object.keys(all);
  return Number(
    t.sqlite
      .prepare(
        `INSERT INTO completed_sessions (uuid, performedAt, durationSeconds, xpEarned, userLevel, ${names.join(",")})
         VALUES (?, ?, 900, 10, 'medium', ${names.map(() => "?").join(",")})`,
      )
      .run(uuid, Math.floor(at.getTime() / 1000), ...Object.values(all)).lastInsertRowid,
  );
}

/** A straight run of `seconds` at `mps`, one point a second. */
async function trace(uuid: string, seconds: number, mps: number) {
  await gps().appendPoints(
    uuid,
    Array.from({ length: seconds + 1 }, (_, i) => ({
      t: 1_000_000 + i * 1000,
      lat: 43.6,
      lon: 1.44 + i * mps * LON_PER_METRE,
      ele: 100,
      baro: null,
      acc: 4,
      speed: mps,
      distFromPrev: i === 0 ? 0 : mps,
    })),
  );
}

function target(sessionId: number, value: number) {
  const { id } = t.sqlite
    .prepare("SELECT id FROM exercises WHERE locomotion = 'run' LIMIT 1")
    .get() as { id: number };
  t.sqlite
    .prepare(
      `INSERT INTO completed_exercises (sessionId, exerciseId, roundIndex, sortOrder, resultType, resultValue, targetType, targetValue, performedAt)
       VALUES (?, ?, 0, 0, 'time', 750, 'time', ?, 0)`,
    )
    .run(sessionId, id, value);
}

const measured = async () => runs().measuredOf(await runs().getPractice(), "run");
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000);

test("only measured runs: no walk, no ride, no mixed session, no typed distance", async () => {
  outing("run", daysAgo(1));
  outing("walk", daysAgo(2), { outing: "walk" });
  outing("ride", daysAgo(3), { outing: "ride" });
  outing("mixed", daysAgo(4), { outing: null });
  outing("typed", daysAgo(5), { byHand: "distance" });
  outing("nogps", daysAgo(6), { leaguesM: null, movingSeconds: null });
  expect((await measured()).map((r) => r.uuid)).toEqual(["run"]);
});

test("the month's pace is all the measured time over all the measured ground", async () => {
  outing("a", new Date(2026, 8, 3, 12), { leaguesM: 2000, movingSeconds: 720 });
  outing("b", new Date(2026, 9, 3, 12), { leaguesM: 1000, movingSeconds: 300 });
  outing("c", new Date(2026, 9, 9, 12), { leaguesM: 3000, movingSeconds: 1100 });
  outing("typed", new Date(2026, 9, 10, 12), { byHand: "distance", leaguesM: 5000 });
  const rows = await runs().getPractice();
  const months = runs().byMonth(rows, 2026);
  expect(months.map((m) => [m.month.getMonth(), m.count, m.metres, m.moved])).toEqual([
    [8, 1, 2000, { metres: 2000, seconds: 720 }],
    // The typed one is ground covered, and no pace.
    [9, 3, 9000, { metres: 4000, seconds: 1400 }],
  ]);
  expect(runs().byMonth(rows, 2025)).toEqual([]);
});

test("everything done is there: a walk without GPS and a session count their time", async () => {
  outing("nogps", daysAgo(1), { outing: "walk", leaguesM: null, movingSeconds: null });
  outing("session", daysAgo(2), { outing: null, leaguesM: null, movingSeconds: null });
  const rows = await runs().getPractice();
  expect(rows.map((r) => [r.outing, r.metres, r.seconds, r.measured])).toEqual([
    ["walk", 0, 900, null],
    [null, 0, 900, null],
  ]);
});

test("best times are read once per run, and not again", async () => {
  outing("slow", daysAgo(2));
  outing("fast", daysAgo(1));
  await trace("slow", 400, 3);
  await trace("fast", 400, 4);
  const spy = jest.spyOn(gps(), "pointsOf");

  const first = await runs().fillRunBests(await measured(), () => false);
  expect(spy).toHaveBeenCalledTimes(2);
  assert(first);
  expect(runs().bestOfAll(first)).toEqual([250, null, null]);

  spy.mockClear();
  const second = await runs().fillRunBests(await measured(), () => false);
  expect(spy).not.toHaveBeenCalled();
  expect(second).toEqual(first);
  spy.mockRestore();
});

test("the best 12 minutes come with the times, and an older cache is read again", async () => {
  outing("long", daysAgo(1));
  await trace("long", 800, 3);
  await preferences().setPreference("runBests", JSON.stringify({ long: [333, null, null] }));
  const all = await runs().fillRunBests(await measured(), () => false);
  expect(all?.long?.times[0]).toBe(333);
  expect(all?.long?.twelve).toBeGreaterThan(2150);
  expect(all?.long?.twelve).toBeLessThan(2170);
});

test("leaving the page stops the reading, and it resumes where it was", async () => {
  outing("one", daysAgo(2));
  outing("two", daysAgo(1));
  await trace("one", 300, 4);
  await trace("two", 300, 4);
  const spy = jest.spyOn(gps(), "pointsOf");
  let reads = 0;
  expect(await runs().fillRunBests(await measured(), () => reads++ > 0)).toBeNull();
  expect(spy).toHaveBeenCalledTimes(1);
  spy.mockClear();
  await runs().fillRunBests(await measured(), () => false);
  expect(spy).toHaveBeenCalledTimes(1);
  spy.mockRestore();
});

test("a 12 minute run is no test until the hero says so", async () => {
  const id = outing("test", NOW, { leaguesM: 2400, movingSeconds: 750 });
  target(id, 720);
  outing("x", daysAgo(3));
  outing("y", daysAgo(4));
  await trace("test", 750, 10 / 3);

  expect(await runs().getCooperTests()).toEqual([]);
  const candidate = await runs().readCooperCandidate(id, NOW);
  expect(candidate?.confirmed).toBeNull();
  assert(candidate?.effort?.status === "ok");

  await runs().setCooperTest("test", candidate.effort.metres);
  expect(await runs().getCooperTests()).toEqual([{ uuid: "test", metres: expect.any(Number) }]);
  expect((await runs().readCooperCandidate(id, NOW))?.confirmed).toBeGreaterThan(2390);

  await runs().setCooperTest("test", null);
  expect(await runs().getCooperTests()).toEqual([]);
  // Never a delete: a missing row would read as the other device being newer.
  expect(await preferences().getPreference("cooperTests")).toBe("[]");
});

test("no candidate without the 12 minute goal, or for a hero who is starting out", async () => {
  const id = outing("free", NOW, { movingSeconds: 750 });
  target(id, 900);
  outing("x", daysAgo(3));
  outing("y", daysAgo(4));
  expect(await runs().readCooperCandidate(id, NOW)).toBeNull();

  const goal = outing("goal", daysAgo(1), { movingSeconds: 750 });
  target(goal, 720);
  await preferences().setPreference("trainingLevel", "beginner");
  expect(await runs().readCooperCandidate(goal, NOW)).toBeNull();
});

test("the door: not for a beginner, not before a habit, not without 12 minutes this month", async () => {
  outing("a", daysAgo(1), { movingSeconds: 800 });
  outing("b", daysAgo(2), { movingSeconds: 800 });
  expect(await runs().canTakeCooperTest(NOW)).toBe(false);
  outing("c", daysAgo(3), { movingSeconds: 800 });
  expect(await runs().canTakeCooperTest(NOW)).toBe(true);
  await preferences().setPreference("trainingLevel", "beginner");
  expect(await runs().canTakeCooperTest(NOW)).toBe(false);
  await preferences().setPreference("trainingLevel", "regular");
  t.sqlite.exec("UPDATE completed_sessions SET movingSeconds = 700");
  expect(await runs().canTakeCooperTest(NOW)).toBe(false);
});

test("a confirmed test travels with sync", () => {
  const { MERGED_PREFERENCES } = require("../db/backup") as typeof import("../db/backup");
  expect(MERGED_PREFERENCES).toContain("cooperTests");
  expect(MERGED_PREFERENCES).not.toContain("runBests");
});

test("the door sets the run to 12 minutes, drops a distance goal and turns the GPS on", async () => {
  const { listOutings } = require("../db/outings") as typeof import("../db/outings");
  const questConfig = require("../db/questConfig") as typeof import("../db/questConfig");
  const { outingGoal } = require("../db/expeditions") as typeof import("../db/expeditions");
  const run = (await listOutings()).find((o) => o.exercise.locomotion === "run");
  assert(run);
  await questConfig.saveQuestConfig(run.quest.id, { level: "hard", distanceM: 5000 });
  await preferences().preferences.setOutingGps(false);

  expect(await runs().prepareCooperRun()).toBe(run.quest.id);

  const loaded = await questConfig.loadConfiguredQuest(run.quest.id);
  assert(loaded);
  expect(outingGoal(loaded.quest, loaded.config?.distanceM)).toEqual({
    type: "time",
    seconds: 720,
  });
  expect(loaded.config?.distanceM).toBeUndefined();
  // A level the hero had chosen stays theirs.
  expect(loaded.config?.level).toBe("hard");
  expect(await preferences().preferences.getOutingGps()).toBe(true);
});
