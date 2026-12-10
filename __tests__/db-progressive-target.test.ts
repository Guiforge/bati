import assert from "node:assert/strict";

import { clientMock, createTestDb } from "./helpers/testDb";

/**
 * M-03, "Fini quand", on a real database and through the path the app calls
 * (`loadConfiguredQuest`, which Home and the quest screen both start a session from).
 *
 * The slots are on quests written here, with a band whose middle at medium is 12, so the first
 * session is served 12 and "12 met gives 13" is the progression and not the band.
 */
const t = createTestDb();

jest.resetModules();
jest.doMock("../db/client", () => clientMock(t));

const { loadConfiguredQuest, saveQuestConfig, getQuestConfig } =
  require("../db/questConfig") as typeof import("../db/questConfig");

const DAY = 86_400;
const NOW = Math.floor(Date.now() / 1000);

function idOf(enName: string): number {
  return (
    t.sqlite.prepare("SELECT id FROM exercises WHERE enName = ?").get(enName) as { id: number }
  ).id;
}
const CRUNCH = idOf("Crunch");
const JACK = idOf("Jumping Jack");
const SKATER = idOf("Skater Hop");
const HOLD = (
  t.sqlite
    .prepare(
      "SELECT id FROM exercises WHERE measure = 'time' AND prerequisiteExerciseId IS NULL AND creator = 'Admin' AND style != 'expedition' LIMIT 1",
    )
    .get() as { id: number }
).id;

/** A quest of one slot. Returns the quest id and the slot's id. */
function quest(
  title: string,
  exerciseId: number,
  type: "reps" | "time",
  min: number,
  max: number,
  author = "Admin",
): { questId: number; slot: number } {
  const info = t.sqlite
    .prepare(
      "INSERT INTO quests (enTitle, frTitle, enDescription, frDescription, author) VALUES (?, ?, '', '', ?)",
    )
    .run(title, title, author);
  const questId = Number(info.lastInsertRowid);
  const slot = Number(
    t.sqlite
      .prepare(
        "INSERT INTO quest_exercises (questId, exerciseId, sortOrder, targetType, targetMin, targetMax) VALUES (?, ?, 0, ?, ?, ?)",
      )
      .run(questId, exerciseId, type, min, max).lastInsertRowid,
  );
  return { questId, slot };
}

/** One session, one row per entry of `results`, all prescribed `prescribed`. */
function play(
  questId: number | null,
  exerciseId: number,
  results: number[],
  prescribed: number,
  secondsAgo: number,
  type: "reps" | "time" = "reps",
  rpe: number | null = null,
  // What the session actually asked, when that is below what was prescribed: a deloaded
  // session, or one the hero lowered. The rows carry it as the target, and the lowered
  // ones as neutral, the way the save path writes them (`ladderNeutralSets`).
  target?: number,
): void {
  const at = NOW - secondsAgo;
  const sessionId = Number(
    t.sqlite
      .prepare(
        "INSERT INTO completed_sessions (questId, userLevel, xpEarned, performedAt, rpe) VALUES (?, 'medium', 10, ?, ?)",
      )
      .run(questId, at, rpe).lastInsertRowid,
  );
  const asked = target ?? prescribed;
  const row = t.sqlite.prepare(
    `INSERT INTO completed_exercises
       (sessionId, exerciseId, roundIndex, sortOrder, resultType, resultValue, targetType,
        targetValue, prescribedValue, ladderNeutral, performedAt)
     VALUES (?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?)`,
  );
  results.forEach((value, round) => {
    row.run(
      sessionId,
      exerciseId,
      round,
      type,
      value,
      type,
      asked,
      prescribed,
      asked < prescribed && value < prescribed ? 1 : 0,
      at,
    );
  });
}

/** What tonight's slot asks, from the path the app calls. */
async function asked(questId: number, slotId?: number): Promise<number | undefined> {
  const loaded = await loadConfiguredQuest(questId, "medium");
  assert(loaded);
  const slot =
    slotId === undefined
      ? loaded.quest.exercises[0]
      : loaded.quest.exercises.find((e) => e.id === slotId);
  return slot?.target.value;
}

beforeEach(() => {
  t.sqlite.exec("DELETE FROM completed_exercises; DELETE FROM completed_sessions");
  t.sqlite.exec("DELETE FROM user_preferences WHERE key LIKE 'quest:%'");
  t.sqlite.exec("DELETE FROM user_preferences WHERE key = 'recoveryCheckIn'");
});

afterAll(() => t.close());

test("a quest nobody played yet asks the middle of its band", async () => {
  const { questId } = quest("Band", CRUNCH, "reps", 10, 14);
  expect(await asked(questId)).toBe(12);
});

test("12 met on every set asks 13, and one set missed asks 12", async () => {
  const { questId } = quest("Twelve", CRUNCH, "reps", 10, 14);
  play(null, CRUNCH, [12, 12, 12], 12, 2 * DAY);
  expect(await asked(questId)).toBe(13);

  t.sqlite.exec("DELETE FROM completed_exercises; DELETE FROM completed_sessions");
  play(null, CRUNCH, [12, 11, 12], 12, 2 * DAY);
  expect(await asked(questId)).toBe(12);
});

test("the last session's RPE moves tonight's target one step, through the path the app calls", async () => {
  const { questId } = quest("Rpe", CRUNCH, "reps", 10, 14);
  // 12 met earns 13; a 9 takes that step back, a 6 adds one more, no rating leaves 13.
  play(null, CRUNCH, [12, 12, 12], 12, 2 * DAY, "reps", 9);
  expect(await asked(questId)).toBe(12);

  t.sqlite.exec("DELETE FROM completed_exercises; DELETE FROM completed_sessions");
  play(null, CRUNCH, [12, 12, 12], 12, 2 * DAY, "reps", 6);
  expect(await asked(questId)).toBe(14);

  t.sqlite.exec("DELETE FROM completed_exercises; DELETE FROM completed_sessions");
  play(null, CRUNCH, [12, 12, 12], 12, 2 * DAY, "reps", null);
  expect(await asked(questId)).toBe(13);
});

test("today's morning check-in moves tonight's target one step, through the path the app calls", async () => {
  const { questId } = quest("Recovery", CRUNCH, "reps", 10, 14);
  const recovery = require("../db/recovery") as typeof import("../db/recovery");
  const now = new Date();

  // No history: the band's middle is 12, and a short night eases it to 11.
  await recovery.saveRecoveryCheckIn({ sleepHours: 5, soreness: 0 }, now);
  expect(await asked(questId)).toBe(11);

  // A long night with no soreness pushes it to 13 instead.
  await recovery.saveRecoveryCheckIn({ sleepHours: 8, soreness: 0 }, now);
  expect(await asked(questId)).toBe(13);

  // With history it shares the step with the RPE: 12 met earns 13, a 9 and a bad night are
  // still one step down, not two.
  play(null, CRUNCH, [12, 12, 12], 12, 2 * DAY, "reps", 9);
  await recovery.saveRecoveryCheckIn({ sleepHours: 5, soreness: 2 }, now);
  expect(await asked(questId)).toBe(12);
});

test("the fourth week of training is a deload week, through the path the app calls", async () => {
  const { questId } = quest("DeloadWeek", CRUNCH, "reps", 10, 14);
  // No history: the band's middle is 12. A first workout 22 days ago puts tonight in week 4.
  t.sqlite
    .prepare(
      "INSERT INTO completed_sessions (questId, userLevel, xpEarned, performedAt) VALUES (NULL, 'medium', 10, ?)",
    )
    .run(NOW - 22 * DAY);
  expect(await asked(questId)).toBe(7);
  // The slot is asked 7 and prescribed 12: the light number is what the hero does, the
  // pre-deload number is what the next session anchors on.
  const loaded = await loadConfiguredQuest(questId, "medium");
  assert(loaded);
  const slot = loaded.quest.exercises[0];
  assert(slot);
  expect(slot.target.value).toBe(7);
  expect(slot.prescribed).toBe(12);

  // The same hero a week earlier was in week 3, and asked the full 12.
  t.sqlite.exec("DELETE FROM completed_sessions");
  t.sqlite
    .prepare(
      "INSERT INTO completed_sessions (questId, userLevel, xpEarned, performedAt) VALUES (NULL, 'medium', 10, ?)",
    )
    .run(NOW - 14 * DAY);
  expect(await asked(questId)).toBe(12);
});

test("a deload week met does not ratchet the progression down", async () => {
  const { questId } = quest("DeloadAnchor", CRUNCH, "reps", 10, 14);
  // First workout 29 days ago: tonight is week 5. The deloaded session six days ago was
  // served in week 4 — asked 7, prescribed 12 — and the hero met the 7.
  t.sqlite
    .prepare(
      "INSERT INTO completed_sessions (questId, userLevel, xpEarned, performedAt) VALUES (NULL, 'medium', 10, ?)",
    )
    .run(NOW - 29 * DAY);
  play(null, CRUNCH, [7, 7, 7], 12, 6 * DAY, "reps", null, 7);
  // 12 again, not 8: the deloaded sets are neutral, and the anchor is the prescribed 12.
  expect(await asked(questId)).toBe(12);
});

test("training through a deload week still earns the next step", async () => {
  const { questId } = quest("DeloadExceed", CRUNCH, "reps", 10, 14);
  // Same shape as the anchor test, but the hero did the full 12 against the asked 7.
  t.sqlite
    .prepare(
      "INSERT INTO completed_sessions (questId, userLevel, xpEarned, performedAt) VALUES (NULL, 'medium', 10, ?)",
    )
    .run(NOW - 29 * DAY);
  play(null, CRUNCH, [12, 12, 12], 12, 6 * DAY, "reps", null, 7);
  expect(await asked(questId)).toBe(13);
});

test("three missed sessions in a row deload a movement on its own", async () => {
  const { questId } = quest("DeloadStall", CRUNCH, "reps", 10, 14);
  // Two misses are a stall warning, not a deload: the target stays 12.
  play(null, CRUNCH, [11, 11, 11], 12, 4 * DAY);
  play(null, CRUNCH, [11, 11, 11], 12, 2 * DAY);
  expect(await asked(questId)).toBe(12);

  // The third miss in a row stalls it: 12 drops by about 40%, to 7. The first workout here
  // is six days ago, so this is week 1 — the week trigger is not what fires.
  play(null, CRUNCH, [11, 11, 11], 12, 6 * DAY);
  expect(await asked(questId)).toBe(7);
});

test("a number the hero set is never overwritten, and the app's line climbs under it", async () => {
  const { questId, slot } = quest("Own", CRUNCH, "reps", 10, 14);
  await saveQuestConfig(questId, { level: "medium", targets: { [slot]: 10 } });
  play(null, CRUNCH, [12, 12, 12], 12, 2 * DAY);
  const before = await getQuestConfig(questId);

  const loaded = await loadConfiguredQuest(questId, "medium");
  assert(loaded);
  const out = loaded.quest.exercises[0];
  assert(out);
  expect(out.target.value).toBe(10);
  expect(out.prescribed).toBe(13);
  expect(out.targetWhy).toBeUndefined();
  expect(await getQuestConfig(questId)).toEqual(before);
});

test("a number the hero set on a deloaded slot keeps the pre-deload prescribed", async () => {
  const { questId, slot } = quest("OwnDeload", CRUNCH, "reps", 10, 14);
  await saveQuestConfig(questId, { level: "medium", targets: { [slot]: 10 } });
  // Week 4: the slot is served 7, prescribed 12. The hero's 10 replaces the target,
  // not the anchor — without that the override would lock the light number in.
  t.sqlite
    .prepare(
      "INSERT INTO completed_sessions (questId, userLevel, xpEarned, performedAt) VALUES (NULL, 'medium', 10, ?)",
    )
    .run(NOW - 22 * DAY);
  const loaded = await loadConfiguredQuest(questId, "medium");
  assert(loaded);
  const out = loaded.quest.exercises[0];
  assert(out);
  expect(out.target.value).toBe(10);
  expect(out.prescribed).toBe(12);
  expect(out.targetWhy).toBeUndefined();
});

test("a hold is never lowered and gains 5 s per met session, whatever its record", async () => {
  const { questId } = quest("Hold", HOLD, "time", 30, 45);
  // The record is 30 s, set at its last target: no max effort is marked, so no 75 % cap applies.
  play(null, HOLD, [30], 30, 6 * DAY, "time");
  let previous = 30;
  for (let n = 5; n > 0; n--) {
    const value = await asked(questId);
    assert(value !== undefined);
    expect(value).toBe(previous + 5);
    previous = value;
    play(null, HOLD, [value], value, n * DAY, "time");
  }
});

test("15 days without the movement lowers the next two sessions, the third is back", async () => {
  const { questId } = quest("Comeback", CRUNCH, "reps", 10, 14);
  play(null, CRUNCH, [12, 12], 12, 15 * DAY);
  expect(await asked(questId)).toBe(9);

  play(null, CRUNCH, [9, 9], 9, 3600);
  expect(await asked(questId)).toBe(10);

  play(null, CRUNCH, [10, 10], 10, 1800);
  expect(await asked(questId)).toBe(12);
});

test("14 days away is not a comeback", async () => {
  const { questId } = quest("Fourteen", CRUNCH, "reps", 10, 14);
  play(null, CRUNCH, [12], 12, 14 * DAY - 3600);
  expect(await asked(questId)).toBe(13);
});

test("a swap onto a movement never done starts at the bottom of the band, then progresses", async () => {
  const { questId, slot } = quest("Swap", JACK, "reps", 8, 12);
  await saveQuestConfig(questId, { level: "medium", swaps: { [slot]: SKATER } });
  expect(await asked(questId, slot)).toBe(8);

  play(null, SKATER, [8, 8], 8, 2 * DAY);
  expect(await asked(questId, slot)).toBe(9);
});

test("one movement, one progression, but every quest keeps inside its own band", async () => {
  const big = quest("Big", CRUNCH, "reps", 20, 25);
  const small = quest("Small", CRUNCH, "reps", 12, 16);
  play(big.questId, CRUNCH, [22, 22], 22, 2 * DAY);
  expect(await asked(small.questId)).toBe(20);

  // A hero's own quest writes its numbers in the same journal and never leaks into the app's.
  const mine = quest("Mine", CRUNCH, "reps", 50, 50, "hero");
  play(mine.questId, CRUNCH, [50, 50], 50, 3600);
  expect(await asked(small.questId)).toBe(20);
  expect(await asked(mine.questId)).toBe(50);
});

test("a deleted hero quest's 50 is bounded by the band on a comeback", async () => {
  const small = quest("Small", CRUNCH, "reps", 12, 16);
  // questId NULL: the quest was deleted, so the session reads as a seeded one.
  play(null, CRUNCH, [50], 50, 15 * DAY);
  expect(await asked(small.questId)).toBeLessThanOrEqual(20);
});
