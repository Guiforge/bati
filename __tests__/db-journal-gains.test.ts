import assert from "node:assert/strict";

import { renderHook, waitFor } from "@testing-library/react-native";
import { clientMock, createTestDb } from "./helpers/testDb";

jest.mock("expo-router", () => ({
  useFocusEffect: (effect: () => void) =>
    (require("react") as typeof import("react")).useEffect(effect, []),
}));

// "Tu as progressé": where the hero started on a movement, and where they stand at their last session.

const t = createTestDb();
jest.doMock("../db/client", () => clientMock(t));
afterAll(() => t.close());

const panels = () => require("../db/chroniclePanels") as typeof import("../db/chroniclePanels");

const NOW = new Date(2026, 11, 23, 18);
const daysBefore = (n: number) => new Date(2026, 11, 23 - n, 12);

let nextSession = 0;

function exerciseId(where: string): number {
  const row = t.sqlite
    .prepare(`SELECT id FROM exercises WHERE ${where} AND creator = 'Admin' ORDER BY id LIMIT 1`)
    .get() as { id: number } | undefined;
  assert(row);
  return row.id;
}
const pushups = () => exerciseId("enName = 'Push-ups'");
const squat = () => exerciseId("enName = 'Squat'");
const plank = () => exerciseId("enName = 'Plank'");

/** One session per value, `values[i]` done `days[i]` days before NOW. */
function train(
  exercise: number,
  days: readonly number[],
  values: readonly number[],
  type: "reps" | "time" = "reps",
): void {
  values.forEach((value, i) => {
    const at = Math.floor(daysBefore(days[i] ?? 0).getTime() / 1000);
    const id = ++nextSession;
    t.sqlite.exec(
      `INSERT INTO completed_sessions (id, performedAt, durationSeconds, xpEarned) VALUES (${id}, ${at}, 600, 50)`,
    );
    t.sqlite.exec(
      `INSERT INTO completed_exercises (sessionId, exerciseId, roundIndex, sortOrder, resultType, resultValue, targetType, targetValue, performedAt)
       VALUES (${id}, ${exercise}, 0, 0, '${type}', ${value}, '${type}', 10, ${at})`,
    );
  });
}

beforeEach(() => {
  nextSession = 0;
  t.sqlite.exec("DELETE FROM completed_exercises; DELETE FROM completed_sessions;");
});

const gains = async (now = NOW) =>
  (await panels().gainsSinceStart(now)).gains.map((g) => ({
    id: g.exercise.id,
    from: g.from,
    to: g.to,
  }));

test("an old peak is not where the hero stands: 19, then 11 to 17 lately, says nothing", async () => {
  train(pushups(), [400, 399, 398, 300, 299], [19, 12, 12, 22, 22]);
  train(pushups(), [30, 20, 10, 2], [11, 14, 17, 16]);
  expect(await gains()).toEqual([]);
});

test("a break lowers nothing: the window ends at the last session, not today", async () => {
  train(pushups(), [300, 299, 298, 90, 85, 80], [10, 10, 10, 15, 15, 12]);
  const then = await gains();
  expect(then).toEqual([{ id: pushups(), from: 10, to: 15 }]);
  expect(await gains(new Date(2027, 0, 13, 18))).toEqual(then);
});

test("six sessions, two reps and a tenth: five sessions and 10 to 11 are left out", async () => {
  train(pushups(), [9, 8, 7, 6, 5], [5, 5, 5, 12, 12]);
  train(squat(), [9, 8, 7, 6, 5, 4], [10, 10, 10, 11, 11, 11]);
  expect(await gains()).toEqual([]);
});

test("a hold needs five seconds", async () => {
  train(plank(), [9, 8, 7, 6, 5, 4], [30, 30, 30, 34, 34, 34], "time");
  expect(await gains()).toEqual([]);
  train(plank(), [3, 2], [60, 60], "time");
  expect(await gains()).toEqual([{ id: plank(), from: 30, to: 60 }]);
});

test("yoga and mobility are not progress to count", async () => {
  const days = [9, 8, 7, 6, 5, 4];
  train(exerciseId("style = 'yoga'"), days, [5, 5, 5, 20, 20, 20]);
  // The seed's mobility moves are all yoga: a hero's own could be either.
  const squatId = squat();
  t.sqlite.exec(`UPDATE exercises SET pattern = 'mobility' WHERE id = ${squatId}`);
  train(squatId, days, [5, 5, 5, 20, 20, 20]);
  expect(await gains()).toEqual([]);
  t.sqlite.exec(`UPDATE exercises SET pattern = 'squat' WHERE id = ${squatId}`);
});

test("three tiles at most, the most steps first", async () => {
  const days = [9, 8, 7, 6, 5, 4];
  train(pushups(), days, [5, 5, 5, 8, 8, 8]);
  train(squat(), days, [10, 10, 10, 20, 20, 20]);
  train(exerciseId("enName = 'Pull-ups'"), days, [2, 2, 2, 6, 6, 6]);
  train(plank(), days, [20, 20, 20, 30, 30, 30], "time");
  expect((await gains()).map((g) => g.to - g.from)).toEqual([10, 4, 3]);
});

test("before any movement has six sessions, the first results are what there is to show", async () => {
  train(pushups(), [2, 1], [8, 10]);
  train(squat(), [1], [12]);
  const { gains: none, firsts } = await panels().gainsSinceStart(NOW);
  expect(none).toEqual([]);
  expect(firsts.map((f) => [f.exercise.id, f.to])).toEqual([
    [pushups(), 8],
    [squat(), 12],
  ]);
  train(pushups(), [5, 4, 3, 0], [8, 8, 8, 8]);
  expect((await panels().gainsSinceStart(NOW)).firsts).toEqual([]);
});

test("a walk months later is not the last session the window ends at", async () => {
  train(pushups(), [300, 299, 298, 200, 195, 190], [10, 10, 10, 15, 15, 12]);
  const at = Math.floor(daysBefore(1).getTime() / 1000);
  t.sqlite.exec(
    `INSERT INTO completed_sessions (performedAt, durationSeconds, xpEarned, outing) VALUES (${at}, 600, 50, 'walk')`,
  );
  expect(await gains()).toEqual([{ id: pushups(), from: 10, to: 15 }]);
});

test("a veteran of yoga who tries push-ups once is not a beginner", async () => {
  train(
    exerciseId("style = 'yoga'"),
    Array.from({ length: 20 }, (_, i) => 30 - i),
    Array.from({ length: 20 }, () => 30),
    "time",
  );
  train(pushups(), [1], [8]);
  expect((await panels().gainsSinceStart(NOW)).firsts).toEqual([]);
});

// The page's own two rules, read through the real loader.
test("fourteen days away is a comeback, and a gain is not asked for again on the wall", async () => {
  train(pushups(), [19, 18, 17, 16, 15, 14], [5, 5, 5, 9, 9, 9]);
  train(squat(), [14], [12]);
  jest.useFakeTimers({ now: NOW, doNotFake: ["nextTick", "setImmediate"] });
  const { useJournalStats } =
    require("../components/journal/stats/useJournalStats") as typeof import("../components/journal/stats/useJournalStats");
  const { result } = await renderHook(() => useJournalStats());
  await waitFor(() => expect(result.current.stats).not.toBeNull());
  jest.useRealTimers();
  expect(result.current.stats?.comeback).toMatchObject({ sessions: 7, outings: 0 });
  expect(result.current.stats?.wall.map((e) => e.exerciseId)).toEqual([squat()]);
});

test("a walker back after a break gets the outings, and no wall of movements never done", async () => {
  const at = Math.floor(daysBefore(30).getTime() / 1000);
  t.sqlite.exec(
    `INSERT INTO completed_sessions (performedAt, durationSeconds, xpEarned, outing) VALUES (${at}, 600, 50, 'walk')`,
  );
  jest.useFakeTimers({ now: NOW, doNotFake: ["nextTick", "setImmediate"] });
  const { useJournalStats } =
    require("../components/journal/stats/useJournalStats") as typeof import("../components/journal/stats/useJournalStats");
  const { result } = await renderHook(() => useJournalStats());
  await waitFor(() => expect(result.current.stats).not.toBeNull());
  jest.useRealTimers();
  expect(result.current.stats?.comeback).toMatchObject({ sessions: 0, outings: 1 });
  expect(result.current.stats?.wall).toEqual([]);
});

test("a journal of sessions written down only has no comeback to count", async () => {
  t.sqlite.exec("DELETE FROM completed_exercises; DELETE FROM completed_sessions;");
  const at = Math.floor(new Date(2026, 0, 5, 12).getTime() / 1000);
  const add = (byHand: string) =>
    t.sqlite.exec(
      `INSERT INTO completed_sessions (performedAt, durationSeconds, xpEarned, byHand) VALUES (${at}, 600, 0, ${byHand})`,
    );
  const { getSinceLast } = require("../db/journal") as typeof import("../db/journal");
  const now = new Date(2026, 5, 1);
  add("'session'");
  expect(await getSinceLast(now)).toBeNull();
  add("NULL");
  expect(await getSinceLast(now)).toMatchObject({ sessions: 1, outings: 0 });
});
