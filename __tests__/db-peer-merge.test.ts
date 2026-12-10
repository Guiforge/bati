import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import Database from "better-sqlite3";

import { clientMock, createTestDb } from "./helpers/testDb";

/**
 * Two devices as two real SQLite files built by the migrations: this database (the test db) and a
 * snapshot of it edited to stand for the tablet. The merge is judged on the rows it leaves, and on
 * the one property that makes sync converge: afterwards, the comparison finds nothing to take.
 */
let t: ReturnType<typeof createTestDb>;
let dir: string;

beforeEach(() => {
  jest.resetModules();
  t = createTestDb();
  jest.doMock("../db/client", () => clientMock(t));
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "bati-merge-"));
});

afterEach(() => {
  t.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

const backup = () => require("../db/backup") as typeof import("../db/backup");
const merge = () => require("../db/merge") as typeof import("../db/merge");

let n = 0;
function addSession(
  sqlite: Database.Database,
  performedAt: number,
  exerciseId?: number,
  outing?: { outing: string; leaguesM: number },
): string {
  n += 1;
  const uuid = `0190b000-0000-7000-8000-${String(n).padStart(12, "0")}`;
  const { lastInsertRowid } = sqlite
    .prepare(
      "INSERT INTO completed_sessions (uuid, userLevel, xpEarned, performedAt, outing, leaguesM) VALUES (?, 'medium', 10, ?, ?, ?)",
    )
    .run(uuid, performedAt, outing?.outing ?? null, outing?.leaguesM ?? null);
  if (exerciseId !== undefined) {
    sqlite
      .prepare(
        `INSERT INTO completed_exercises (sessionId, exerciseId, roundIndex, sortOrder, resultType, resultValue, performedAt)
         VALUES (?, ?, 0, 0, 'reps', 12, ?)`,
      )
      .run(lastInsertRowid, exerciseId, performedAt);
  }
  return uuid;
}

function setPref(sqlite: Database.Database, key: string, value: string, at: number) {
  sqlite
    .prepare(
      `INSERT INTO user_preferences (key, value, updatedAt) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updatedAt = excluded.updatedAt`,
    )
    .run(key, value, at);
}

function heroExercise(sqlite: Database.Database, name: string, at: number, prerequisite?: number) {
  return Number(
    sqlite
      .prepare(
        `INSERT INTO exercises (enName, frName, enDescription, frDescription, creator, difficulty, createdAt, updatedAt, prerequisiteExerciseId)
         VALUES (?, ?, '', '', 'hero', 'medium', ?, ?, ?)`,
      )
      .run(name, name, at, at, prerequisite ?? null).lastInsertRowid,
  );
}

/** A snapshot of this database, then `edit` applied to the snapshot only: the other device. */
async function peer(name: string, edit: (sqlite: Database.Database) => void = () => {}) {
  const file = path.join(dir, name);
  await backup().snapshotDatabaseTo(file);
  const sqlite = new Database(file);
  edit(sqlite);
  sqlite.close();
  return file;
}

const adminExercise = () =>
  (
    t.sqlite
      .prepare("SELECT id FROM exercises WHERE creator = 'Admin' ORDER BY id LIMIT 1")
      .get() as { id: number }
  ).id;

const setsOf = (uuid: string) =>
  t.sqlite
    .prepare(
      `SELECT e.exerciseId AS exerciseId FROM completed_exercises e
       JOIN completed_sessions s ON s.id = e.sessionId WHERE s.uuid = ?`,
    )
    .all(uuid) as { exerciseId: number }[];

async function converged(file: string) {
  expect(await backup().compareWithPeer(file)).toMatchObject({ peerChanges: 0 });
}

test("the other device's sessions arrive with their sets, under ids of this device's", async () => {
  const pushUp = adminExercise();
  const mine = addSession(t.sqlite, 1_000, pushUp);
  // Same integer ids on both sides: the tablet's first session is its row 1 too.
  const file = await peer("tablet.db", (sqlite) => {
    sqlite.exec("DELETE FROM completed_exercises; DELETE FROM completed_sessions");
    addSession(sqlite, 2_000, pushUp);
  });
  const theirs = `0190b000-0000-7000-8000-${String(n).padStart(12, "0")}`;

  const outcome = await merge().mergePeer(file);

  expect(outcome).toMatchObject({ merged: true, sessions: 1 });
  expect(setsOf(mine)).toEqual([{ exerciseId: pushUp }]);
  expect(setsOf(theirs)).toEqual([{ exerciseId: pushUp }]);
  await converged(file);
});

test("a movement's best and last are read from the merged sets, not carried", async () => {
  const pushUp = adminExercise();
  addSession(t.sqlite, 1_000, pushUp); // here: 12 reps
  const file = await peer("tablet.db", (sqlite) => {
    const record = addSession(sqlite, 2_000, pushUp);
    const after = addSession(sqlite, 3_000, pushUp);
    // `addSession` always writes 12: set the tablet's own values on its sets.
    const set = sqlite.prepare(
      `UPDATE completed_exercises SET resultValue = ?
       WHERE sessionId = (SELECT id FROM completed_sessions WHERE uuid = ?)`,
    );
    set.run(15, record);
    set.run(9, after);
  });

  await merge().mergePeer(file);

  const { getExerciseHistory, ghostKey } =
    require("../db/personalRecords") as typeof import("../db/personalRecords");
  expect((await getExerciseHistory([pushUp])).get(ghostKey(pushUp, "reps"))).toMatchObject({
    last: 9,
    best: 15,
    at: 3_000_000,
    bestAt: 2_000_000,
    // The tablet's two sessions are the two newest marks, here's the oldest.
    recent: [{ at: 3_000_000 }, { at: 2_000_000 }, { at: 1_000_000 }],
  });
  await converged(file);
});

/** One session of one movement with a prescription, on a quest or none. Returns its uuid. */
function playOf(
  sqlite: Database.Database,
  o: { at: number; exerciseId: number; sets: number[]; prescribed: number; questId?: number },
): string {
  const uuid = addSession(sqlite, o.at);
  sqlite
    .prepare("UPDATE completed_sessions SET questId = ? WHERE uuid = ?")
    .run(o.questId ?? null, uuid);
  const id = (
    sqlite.prepare("SELECT id FROM completed_sessions WHERE uuid = ?").get(uuid) as { id: number }
  ).id;
  o.sets.forEach((value, round) => {
    sqlite
      .prepare(
        `INSERT INTO completed_exercises (sessionId, exerciseId, roundIndex, sortOrder, resultType, resultValue, targetType, targetValue, prescribedValue, performedAt)
         VALUES (?, ?, ?, 0, 'reps', ?, 'reps', ?, ?, ?)`,
      )
      .run(id, o.exerciseId, round, value, o.prescribed, o.prescribed, o.at);
  });
  return uuid;
}

/** A seeded quest of one slot on this device, for the target tests below. */
function seededQuest(exerciseId: number): number {
  const questId = Number(
    t.sqlite
      .prepare(
        "INSERT INTO quests (enTitle, frTitle, enDescription, frDescription, author) VALUES ('Q', 'Q', '', '', 'Admin')",
      )
      .run().lastInsertRowid,
  );
  t.sqlite
    .prepare(
      "INSERT INTO quest_exercises (questId, exerciseId, sortOrder, targetType, targetMin, targetMax) VALUES (?, ?, 0, 'reps', 10, 14)",
    )
    .run(questId, exerciseId);
  return questId;
}

async function askedTonight(questId: number): Promise<number | undefined> {
  const { loadConfiguredQuest } =
    require("../db/questConfig") as typeof import("../db/questConfig");
  return (await loadConfiguredQuest(questId, "medium"))?.quest.exercises[0]?.target.value;
}

const CRUNCH = 6;
const dayAgo = (days: number) => Math.floor(Date.now() / 1000) - days * 86_400;

test("a hero-quest session stays out of tonight's target after a merge", async () => {
  const questId = seededQuest(CRUNCH);
  playOf(t.sqlite, { at: dayAgo(2), exerciseId: CRUNCH, sets: [12, 12], prescribed: 12 });
  expect(await askedTonight(questId)).toBe(13);

  const file = await peer("tablet.db", (sqlite) => {
    const mine = heroQuest(sqlite, "Fifty", 100, U1);
    playOf(sqlite, {
      at: dayAgo(1),
      exerciseId: CRUNCH,
      sets: [50, 50],
      prescribed: 50,
      questId: mine,
    });
  });
  await merge().mergePeer(file);

  // The session arrived, on the hero quest remapped through the quest map, and counts for the
  // movement's last and best but never for the app's progression.
  const { getExerciseHistory, ghostKey } =
    require("../db/personalRecords") as typeof import("../db/personalRecords");
  const ghost = (await getExerciseHistory([CRUNCH])).get(ghostKey(CRUNCH, "reps"));
  expect(ghost).toMatchObject({ last: 50, best: 50 });
  expect(ghost?.recent.map((m) => m.prescribed)).toEqual([12]);
  expect(await askedTonight(questId)).toBe(13);
  await converged(file);
});

test("tonight's target is read from the merged sets, not carried", async () => {
  const questId = seededQuest(CRUNCH);
  playOf(t.sqlite, { at: dayAgo(3), exerciseId: CRUNCH, sets: [12, 12], prescribed: 12 });
  const file = await peer("tablet.db", (sqlite) => {
    // A later session on the tablet: asked 13, one set short.
    playOf(sqlite, { at: dayAgo(1), exerciseId: CRUNCH, sets: [13, 12], prescribed: 13 });
  });

  await merge().mergePeer(file);

  const { getExerciseHistory, ghostKey } =
    require("../db/personalRecords") as typeof import("../db/personalRecords");
  const ghost = (await getExerciseHistory([CRUNCH])).get(ghostKey(CRUNCH, "reps"));
  expect(ghost?.recent.map((m) => [m.prescribed, m.met])).toEqual([
    [13, false],
    [12, true],
  ]);
  // The tablet's mark is the newest: asked 13, not met, so the same again.
  expect(await askedTonight(questId)).toBe(13);
  await converged(file);
});

test("a swap written by the cap offer stays on its device and is never news", async () => {
  const questId = seededQuest(CRUNCH);
  const file = await peer("tablet.db", (sqlite) => {
    setPref(
      sqlite,
      `quest:${questId}:config`,
      JSON.stringify({ level: "medium", swaps: { 1: 30 } }),
      5_000,
    );
  });

  expect(await backup().compareWithPeer(file)).toMatchObject({ peerChanges: 0 });
  await merge().mergePeer(file);

  expect(
    t.sqlite.prepare("SELECT key FROM user_preferences WHERE key LIKE 'quest:%'").all(),
  ).toEqual([]);
});

test("a movement the other build numbered differently still lands on the same movement", async () => {
  const pushUp = adminExercise();
  const file = await peer("renumbered.db", (sqlite) => {
    // Seeds after 0035 took the next free id, which depends on how many hero rows existed.
    sqlite.pragma("foreign_keys = OFF");
    sqlite.prepare("UPDATE exercises SET id = 90000 WHERE id = ?").run(pushUp);
    sqlite
      .prepare("UPDATE exercise_muscles SET exerciseId = 90000 WHERE exerciseId = ?")
      .run(pushUp);
    sqlite
      .prepare("UPDATE quest_exercises SET exerciseId = 90000 WHERE exerciseId = ?")
      .run(pushUp);
    addSession(sqlite, 2_000, 90000);
  });
  const theirs = `0190b000-0000-7000-8000-${String(n).padStart(12, "0")}`;

  await merge().mergePeer(file);

  expect(setsOf(theirs)).toEqual([{ exerciseId: pushUp }]);
});

test("GPS points come with their session", async () => {
  const file = await peer("walk.db", (sqlite) => {
    const uuid = addSession(sqlite, 2_000);
    sqlite
      .prepare(
        `INSERT INTO gps_points (sessionId, t, latE7, lonE7, accDm, distFromPrevCm) VALUES (?, 1, 488566000, 23522000, 50, 0)`,
      )
      .run(uuid);
  });
  await merge().mergePeer(file);
  expect(t.sqlite.prepare("SELECT count(*) AS n FROM gps_points").get()).toEqual({ n: 1 });
});

test("a merged outing is a route ghost candidate here", async () => {
  const file = await peer("run.db", (sqlite) => {
    const uuid = addSession(sqlite, 2_000, undefined, { outing: "run", leaguesM: 3000 });
    const insert = sqlite.prepare(
      "INSERT INTO gps_points (sessionId, t, latE7, lonE7, accDm, distFromPrevCm) VALUES (?, ?, ?, ?, 50, 0)",
    );
    for (let k = 1; k <= 50; k++) insert.run(uuid, k, 488566000 + k * 90, 23522000);
  });
  const theirs = `0190b000-0000-7000-8000-${String(n).padStart(12, "0")}`;
  await merge().mergePeer(file);

  const { routeCandidates } = require("../db/gps") as typeof import("../db/gps");
  // performedAt is raw seconds in the INSERT, so `before` is 5 000 s in milliseconds.
  const got = await routeCandidates(
    "run",
    { lat: 48.8566, lon: 2.3522 },
    new Date(5_000 * 1000),
    "some-other-uuid",
  );
  expect(got.map((c) => c.id)).toEqual([theirs]);
  expect(got[0]?.points).toHaveLength(10);
});

test("deletions travel both ways, and a merge never brings back what was deleted", async () => {
  const deletedHere = addSession(t.sqlite, 1_000);
  const deletedThere = addSession(t.sqlite, 2_000);
  const file = await peer("tablet.db", (sqlite) => {
    sqlite.prepare("DELETE FROM completed_sessions WHERE uuid = ?").run(deletedThere);
    sqlite
      .prepare("INSERT INTO deleted_sessions (uuid, deletedAt) VALUES (?, 1)")
      .run(deletedThere);
  });
  t.sqlite.prepare("DELETE FROM completed_sessions WHERE uuid = ?").run(deletedHere);
  t.sqlite.prepare("INSERT INTO deleted_sessions (uuid, deletedAt) VALUES (?, 1)").run(deletedHere);

  await merge().mergePeer(file);
  expect(await merge().honourTombstones()).toBe(1);

  const left = t.sqlite.prepare("SELECT uuid FROM completed_sessions").all();
  expect(left).toEqual([]);
  await converged(file);
});

test("a session deleted here is never brought back, by any number of merges with a device that still holds it", async () => {
  const gone = addSession(t.sqlite, 1_000);
  const file = await peer("tablet.db");
  t.sqlite.prepare("DELETE FROM completed_sessions WHERE uuid = ?").run(gone);
  t.sqlite.prepare("INSERT INTO deleted_sessions (uuid, deletedAt) VALUES (?, 1)").run(gone);

  for (let round = 0; round < 3; round++) {
    await merge().mergePeer(file);
    await merge().honourTombstones();
    expect(t.sqlite.prepare("SELECT uuid FROM completed_sessions").all()).toEqual([]);
  }
  await converged(file);
});

test("the newer preference wins, its date copied as is, and a tie goes to the larger value, on both devices", async () => {
  setPref(t.sqlite, "villageName", "Hautecombe", 100);
  setPref(t.sqlite, "avatarId", "knight", 300);
  addSession(t.sqlite, 1_000);
  const file = await peer("tablet.db", (sqlite) => {
    setPref(sqlite, "villageName", "Brisecombe", 200);
    setPref(sqlite, "avatarId", "rogue", 300);
  });

  await merge().mergePeer(file);

  const prefs = Object.fromEntries(
    (
      t.sqlite
        .prepare(
          "SELECT key, value, updatedAt FROM user_preferences WHERE key IN ('villageName', 'avatarId')",
        )
        .all() as { key: string; value: string; updatedAt: number }[]
    ).map((r) => [r.key, [r.value, r.updatedAt]]),
  );
  expect(prefs).toEqual({ villageName: ["Brisecombe", 200], avatarId: ["rogue", 300] });
  await converged(file);
});

// The photo is a data URI in `customAvatar`, and going back to a preset writes "" rather than
// deleting it: a missing row never wins, so the other phone's older photo would come back.
test("a preset chosen here after a photo there stays, and a newer photo travels", async () => {
  setPref(t.sqlite, "customAvatar", "", 300);
  addSession(t.sqlite, 1_000);
  const older = await peer("old-photo.db", (sqlite) => {
    setPref(sqlite, "customAvatar", "data:image/jpeg;base64,OLD", 200);
  });
  await merge().mergePeer(older);
  const avatar = () =>
    (
      t.sqlite.prepare("SELECT value FROM user_preferences WHERE key = 'customAvatar'").get() as {
        value: string;
      }
    ).value;
  expect(avatar()).toBe("");

  const newer = await peer("new-photo.db", (sqlite) => {
    setPref(sqlite, "customAvatar", "data:image/jpeg;base64,NEW", 400);
  });
  await merge().mergePeer(newer);
  expect(avatar()).toBe("data:image/jpeg;base64,NEW");
});

test("the reminder days travel with the hero, this phone's reminder answers never do", async () => {
  // The days are the hero's rhythm (docs/designs/rappels.md); when this phone last asked about
  // ignored reminders, and since when it counts them, are this phone's.
  setPref(t.sqlite, "reminderDays", '{"mon":"20:00"}', 100);
  setPref(t.sqlite, "reminderAskedAt", "2026-01-01", 100);
  addSession(t.sqlite, 1_000);
  const file = await peer("tablet.db", (sqlite) => {
    setPref(sqlite, "reminderDays", '{"mon":"20:00","thu":"07:15"}', 200);
    setPref(sqlite, "reminderAskedAt", "2026-02-01", 200);
    setPref(sqlite, "reminderStreakFrom", "2026-02-01", 200);
    setPref(sqlite, "reminderOfferDismissed", "true", 200);
  });

  await merge().mergePeer(file);

  const value = (key: string) =>
    (
      t.sqlite.prepare("SELECT value FROM user_preferences WHERE key = ?").get(key) as
        | { value: string }
        | undefined
    )?.value;
  expect(value("reminderDays")).toBe('{"mon":"20:00","thu":"07:15"}');
  expect(value("reminderAskedAt")).toBe("2026-01-01");
  expect(value("reminderStreakFrom")).toBeUndefined();
  expect(value("reminderOfferDismissed")).toBeUndefined();
  await converged(file);
});

test("a device fresh from onboarding takes the other's preferences, whatever the dates", async () => {
  const file = await peer("phone.db", (sqlite) => {
    addSession(sqlite, 1_000);
    setPref(sqlite, "villageName", "Hautecombe", 100);
  });
  // Named an hour ago, by nobody who meant it twice.
  setPref(t.sqlite, "villageName", "New village", 900);

  await merge().mergePeer(file);

  expect(
    t.sqlite.prepare("SELECT value FROM user_preferences WHERE key = 'villageName'").get(),
  ).toEqual({
    value: "Hautecombe",
  });
});

test("a device whose only content is a hero boss is not fresh: its newer preference wins", async () => {
  const file = await peer("phone.db", (sqlite) => {
    addSession(sqlite, 1_000);
    setPref(sqlite, "villageName", "Hautecombe", 100);
  });
  t.sqlite
    .prepare(
      `INSERT INTO hero_bosses (uuid, name, monster, weaknessMuscle, artJson, createdAt, updatedAt)
       VALUES ('0192d000-0000-7000-8000-00000000000a', 'Mine', 'assets/images/bosses/iron_golem.jpg', 'chest', NULL, 1, 1)`,
    )
    .run();
  setPref(t.sqlite, "villageName", "New village", 900);

  await merge().mergePeer(file);

  expect(
    t.sqlite.prepare("SELECT value FROM user_preferences WHERE key = 'villageName'").get(),
  ).toEqual({ value: "New village" });
});

test("a tablet that found its hero from onboarding leaves onboarding, whatever it said", async () => {
  const file = await peer("phone.db", (sqlite) => {
    addSession(sqlite, 1_000);
    setPref(sqlite, "hasFinishedOnboarding", "true", 100);
  });
  setPref(t.sqlite, "hasFinishedOnboarding", "false", 900);

  await merge().mergePeer(file);

  expect(
    t.sqlite
      .prepare("SELECT value FROM user_preferences WHERE key = 'hasFinishedOnboarding'")
      .get(),
  ).toEqual({ value: "true" });
});

test("hero movements: the newer edit wins, a new one arrives, and its prerequisite follows", async () => {
  const shared = heroExercise(t.sqlite, "Wall walk", 100);
  addSession(t.sqlite, 1_000);
  const file = await peer("tablet.db", (sqlite) => {
    sqlite
      .prepare("UPDATE exercises SET frName = 'Marche au mur', updatedAt = 200 WHERE id = ?")
      .run(shared);
    // Numbered past everything here, so its id means nothing on this device.
    sqlite.exec(
      "INSERT INTO exercises (id, enName, frName, enDescription, frDescription, creator, difficulty, createdAt, updatedAt) VALUES (80000, 'Ring row', 'Ring row', '', '', 'hero', 'medium', 150, 150)",
    );
    heroExercise(sqlite, "Ring pull-up", 160, 80000);
  });

  await merge().mergePeer(file);

  const rows = t.sqlite
    .prepare(
      "SELECT id, enName, frName, prerequisiteExerciseId AS pre FROM exercises WHERE creator = 'hero' ORDER BY enName",
    )
    .all() as { id: number; enName: string; frName: string; pre: number | null }[];
  const byName = Object.fromEntries(rows.map((r) => [r.enName, r]));
  expect(byName["Wall walk"]?.frName).toBe("Marche au mur");
  expect(byName["Wall walk"]?.id).toBe(shared);
  const row = byName["Ring row"];
  assert(row);
  expect(byName["Ring pull-up"]?.pre).toBe(row.id);
  await converged(file);
});

test("a set naming a movement this device lacks rolls the whole merge back", async () => {
  addSession(t.sqlite, 1_000);
  const before = t.sqlite.serialize();
  const file = await peer("broken.db", (sqlite) => {
    sqlite.pragma("foreign_keys = OFF");
    addSession(sqlite, 2_000, 424242);
  });

  await expect(merge().mergePeer(file)).rejects.toThrow("lacks");
  expect(t.sqlite.prepare("SELECT count(*) AS n FROM completed_sessions").get()).toEqual({ n: 1 });
  expect(t.sqlite.serialize().length).toBe(before.length);
});

test("a device on another migration is not merged at all", async () => {
  const file = await peer("older.db", (sqlite) => {
    sqlite.exec(
      "DELETE FROM __drizzle_migrations WHERE created_at = (SELECT max(created_at) FROM __drizzle_migrations)",
    );
    addSession(sqlite, 2_000);
  });
  expect(await merge().mergePeer(file)).toEqual({ merged: false });
  expect(t.sqlite.prepare("SELECT count(*) AS n FROM completed_sessions").get()).toEqual({ n: 0 });
});

test("merging the same device twice changes nothing the second time", async () => {
  const here = addSession(t.sqlite, 1_000, adminExercise());
  addPhoto(t.sqlite, here, "p-gone", 400, 450);
  const file = await peer("tablet.db", (sqlite) => {
    const theirs = addSession(sqlite, 2_000, adminExercise());
    setNote(sqlite, here, "from the tablet", 600);
    addPhoto(sqlite, theirs, "p-live", 500);
    // A removal writes `image = ''`, the other case of the upsert.
    sqlite
      .prepare(
        "UPDATE session_photos SET image = x'', deletedAt = 700, updatedAt = 700 WHERE uuid = 'p-gone'",
      )
      .run();
  });
  await merge().mergePeer(file);
  expect(await merge().mergePeer(file)).toEqual({ merged: true, sessions: 0, changes: 0 });
});

/** A hero quest written in raw SQL, as another device's row would arrive. */
function heroQuest(sqlite: Database.Database, title: string, at: number, uuid: string | null) {
  return Number(
    sqlite
      .prepare(
        `INSERT INTO quests (enTitle, frTitle, enDescription, frDescription, author, createdAt, updatedAt, uuid)
         VALUES (?, ?, '', '', 'hero', ?, ?, ?)`,
      )
      .run(title, title, at, at, uuid).lastInsertRowid,
  );
}

const heroQuests = () =>
  t.sqlite
    .prepare("SELECT enTitle, uuid FROM quests WHERE author = 'hero' ORDER BY enTitle")
    .all() as { enTitle: string; uuid: string | null }[];

const U1 = "0192b000-0000-7000-8000-000000000001";
const U2 = "0192b000-0000-7000-8000-000000000002";

/**
 * Hero content is matched by uuid since 0066. By name, a quest renamed on one device was a new
 * quest on the other, and the old name stayed beside it on both, for good.
 */
test("a hero quest renamed on the other device is the same quest here", async () => {
  heroQuest(t.sqlite, "Porch forge", 100, U1);
  const file = await peer("tablet.db", (sqlite) => {
    sqlite
      .prepare("UPDATE quests SET enTitle = 'Garden forge', updatedAt = 200 WHERE uuid = ?")
      .run(U1);
  });

  await merge().mergePeer(file);

  expect(heroQuests()).toEqual([{ enTitle: "Garden forge", uuid: U1 }]);
  await converged(file);
});

/**
 * The one shape that could break sync for good: here a quest "A" (uuid U1); there the same quest
 * renamed "B", and a new quest that took the name "A" (uuid U2). A match by name would copy U2
 * onto this device's U1 row while U1 still arrives with "B", and the UNIQUE index would roll the
 * merge back on every sync. Matched by uuid first, it is two quests and no conflict.
 */
test("a quest that took another's old name never steals its uuid", async () => {
  const here = heroQuest(t.sqlite, "A", 100, U1);
  const file = await peer("tablet.db", (sqlite) => {
    // The renamed quest moved past the new one in id order, so the new "A" is read first: the
    // order in which a match by name alone would take this device's row for it.
    sqlite
      .prepare("UPDATE quests SET id = 99999, enTitle = 'B', updatedAt = 200 WHERE uuid = ?")
      .run(U1);
    sqlite
      .prepare(
        `INSERT INTO quests (id, enTitle, frTitle, enDescription, frDescription, author, createdAt, updatedAt, uuid)
         VALUES (99998, 'A', 'A', '', '', 'hero', 300, 300, ?)`,
      )
      .run(U2);
  });

  await merge().mergePeer(file);

  // This device's row is still the quest it was, whatever it is called now: its sessions, its
  // config and its favourite all point at this id.
  expect(t.sqlite.prepare("SELECT enTitle, uuid FROM quests WHERE id = ?").get(here)).toEqual({
    enTitle: "B",
    uuid: U1,
  });
  expect(heroQuests()).toEqual([
    { enTitle: "A", uuid: U2 },
    { enTitle: "B", uuid: U1 },
  ]);
  await converged(file);
});

test("a row neither side ever named still finds its namesake, and takes the other's uuid", async () => {
  heroQuest(t.sqlite, "Old drill", 100, null);
  const file = await peer("tablet.db", (sqlite) => {
    sqlite
      .prepare("UPDATE quests SET uuid = ?, updatedAt = 200 WHERE enTitle = 'Old drill'")
      .run(U1);
  });

  await merge().mergePeer(file);

  expect(heroQuests()).toEqual([{ enTitle: "Old drill", uuid: U1 }]);
  await converged(file);
});

test("a hero movement renamed on the other device is the same movement here", async () => {
  heroExercise(t.sqlite, "Porch dip", 100);
  t.sqlite.prepare("UPDATE exercises SET uuid = ? WHERE enName = 'Porch dip'").run(U1);
  const file = await peer("tablet.db", (sqlite) => {
    sqlite
      .prepare("UPDATE exercises SET enName = 'Step dip', updatedAt = 200 WHERE uuid = ?")
      .run(U1);
  });

  await merge().mergePeer(file);

  expect(
    t.sqlite.prepare("SELECT enName, uuid FROM exercises WHERE creator = 'hero'").all(),
  ).toEqual([{ enName: "Step dip", uuid: U1 }]);
  await converged(file);
});

test("comparing with the other device counts a rename as one change, not a loss and a gain", async () => {
  heroQuest(t.sqlite, "Porch forge", 100, U1);
  const file = await peer("tablet.db", (sqlite) => {
    sqlite
      .prepare("UPDATE quests SET enTitle = 'Garden forge', updatedAt = 200 WHERE uuid = ?")
      .run(U1);
  });

  expect(await backup().compareWithPeer(file)).toMatchObject({ peerChanges: 1, localChanges: 0 });
});

/**
 * An outing filed as a quest copies the seed quest's title, so two phones that each did it hold
 * two different quests of one name. By name, the newer was written over the older, its target
 * and the quest of its sessions with it. Both have a uuid, so they are two quests.
 */
test("two quests of one name, each with its own uuid, stay two quests", async () => {
  const here = heroQuest(t.sqlite, "Forest walk", 100, U1);
  const file = await peer("tablet.db", (sqlite) => {
    sqlite.prepare("DELETE FROM quests WHERE uuid = ?").run(U1);
    heroQuest(sqlite, "Forest walk", 200, U2);
  });

  await merge().mergePeer(file);

  expect(t.sqlite.prepare("SELECT uuid FROM quests WHERE id = ?").get(here)).toEqual({ uuid: U1 });
  expect(heroQuests()).toEqual([
    { enTitle: "Forest walk", uuid: U1 },
    { enTitle: "Forest walk", uuid: U2 },
  ]);
});

test("a newer row here that has no uuid takes the other's, so the two devices agree", async () => {
  heroQuest(t.sqlite, "Old drill", 300, null);
  const file = await peer("tablet.db", (sqlite) => {
    sqlite
      .prepare("UPDATE quests SET uuid = ?, updatedAt = 200 WHERE enTitle = 'Old drill'")
      .run(U1);
  });

  await merge().mergePeer(file);

  expect(heroQuests()).toEqual([{ enTitle: "Old drill", uuid: U1 }]);
  expect(await backup().compareWithPeer(file)).toMatchObject({ peerChanges: 0 });
});

describe("the pain stop and the light-week flag travel with their rows", () => {
  test("a stop on one device arrives on the other, and a normal end stays a normal end", async () => {
    let stopped = "";
    const file = await peer("pain.db", (sqlite) => {
      stopped = addSession(sqlite, 1_750_000_000, adminExercise());
      sqlite
        .prepare("UPDATE completed_sessions SET stopReason = 'pain' WHERE uuid = ?")
        .run(stopped);
      sqlite.prepare("UPDATE completed_exercises SET lightWeekNeutral = 1").run();
    });
    const normal = addSession(t.sqlite, 1_750_100_000, adminExercise());

    await merge().mergePeer(file);

    const reason = (uuid: string) =>
      t.sqlite.prepare("SELECT stopReason FROM completed_sessions WHERE uuid = ?").get(uuid);
    expect(reason(stopped)).toEqual({ stopReason: "pain" });
    expect(reason(normal)).toEqual({ stopReason: null });
    expect(
      t.sqlite
        .prepare(
          `SELECT lightWeekNeutral FROM completed_exercises e
           JOIN completed_sessions s ON s.id = e.sessionId WHERE s.uuid = ?`,
        )
        .get(stopped),
    ).toEqual({ lightWeekNeutral: 1 });
  });
});

describe("error branches", () => {
  const sessionCount = () =>
    (t.sqlite.prepare("SELECT count(*) AS n FROM completed_sessions").get() as { n: number }).n;

  test("an Admin movement of the other build that this build does not have refuses the whole merge", async () => {
    addSession(t.sqlite, 1_000);
    const file = await peer("newer-build.db", (sqlite) => {
      sqlite.exec(
        `INSERT INTO exercises (enName, frName, enDescription, frDescription, creator, difficulty, createdAt, updatedAt)
         VALUES ('Only in the next build', 'x', '', '', 'Admin', 'medium', 1, 1)`,
      );
      addSession(sqlite, 2_000);
    });

    await expect(merge().mergePeer(file)).rejects.toThrow(
      "Merge: 1 exercises of the other build are unknown here",
    );

    expect(sessionCount()).toBe(1);
  });

  test("a quest of the other device naming a movement that is neither seeded nor the hero's rolls the merge back", async () => {
    const file = await peer("dangling.db", (sqlite) => {
      sqlite.pragma("foreign_keys = OFF");
      const quest = heroQuest(sqlite, "Orphan", 100, U1);
      sqlite
        .prepare(
          `INSERT INTO quest_exercises (questId, exerciseId, sortOrder, targetType, targetMin, targetMax)
           VALUES (?, 424242, 0, 'reps', 5, 10)`,
        )
        .run(quest);
    });

    await expect(merge().mergePeer(file)).rejects.toThrow("names rows this device lacks");

    expect(heroQuests()).toEqual([]);
  });

  test("rows with no date are older than any date, and two undated copies are settled by their content", async () => {
    const undated = (sqlite: Database.Database, name: string) => {
      const id = heroExercise(sqlite, name, 100);
      sqlite.prepare("UPDATE exercises SET updatedAt = NULL WHERE id = ?").run(id);
    };
    heroExercise(t.sqlite, "Dated here", 100);
    t.sqlite.exec("UPDATE exercises SET updatedAt = NULL WHERE enName = 'Dated here'");
    undated(t.sqlite, "Both undated");
    const file = await peer("undated.db", (sqlite) => {
      // Dated there, undated here: the dated one is newer. Undated on both sides: nobody's news.
      sqlite.exec("UPDATE exercises SET updatedAt = 50 WHERE enName = 'Dated here'");
      sqlite.exec("UPDATE exercises SET frName = 'changed there' WHERE enName = 'Both undated'");
    });

    const outcome = await merge().mergePeer(file);

    expect(outcome).toMatchObject({ merged: true, changes: 2 });
    const frName = (en: string) =>
      (
        t.sqlite.prepare("SELECT frName FROM exercises WHERE enName = ?").get(en) as {
          frName: string;
        }
      ).frName;
    expect(frName("Both undated")).toBe("changed there");
    expect(
      t.sqlite.prepare("SELECT updatedAt FROM exercises WHERE enName = 'Dated here'").get(),
    ).toEqual({
      updatedAt: 50,
    });
  });

  test("a merged session's records follow the movement to this device's id; a record with none, or one this device cannot map, is kept as it was", async () => {
    const pushUp = adminExercise();
    const file = await peer("records.db", (sqlite) => {
      sqlite.pragma("foreign_keys = OFF");
      sqlite.prepare("UPDATE exercises SET id = 90000 WHERE id = ?").run(pushUp);
      sqlite
        .prepare("UPDATE exercise_muscles SET exerciseId = 90000 WHERE exerciseId = ?")
        .run(pushUp);
      sqlite
        .prepare("UPDATE quest_exercises SET exerciseId = 90000 WHERE exerciseId = ?")
        .run(pushUp);
      addSession(sqlite, 2_000);
      sqlite
        .prepare("UPDATE completed_sessions SET records_json = ?")
        .run(JSON.stringify([{ t: "pr", e: 90000 }, { t: "streak" }, { t: "pr", e: 777777 }]));
    });
    const theirs = `0190b000-0000-7000-8000-${String(n).padStart(12, "0")}`;

    await merge().mergePeer(file);

    const row = t.sqlite
      .prepare("SELECT records_json AS json FROM completed_sessions WHERE uuid = ?")
      .get(theirs) as { json: string };
    expect(JSON.parse(row.json)).toEqual([
      { t: "pr", e: pushUp },
      { t: "streak" },
      { t: "pr", e: 777777 },
    ]);
  });

  test("a deletion that the campaign refuses (locked) is not counted, and the session stays", async () => {
    const completed = require("../db/completed") as typeof import("../db/completed");
    const adventures = require("../db/adventures") as typeof import("../db/adventures");
    const save = (questId: number | null) =>
      completed.createCompletedSession({
        questId,
        durationSeconds: 600,
        xpEarned: 40,
        exercises: [{ exerciseId: 1, sortOrder: 0, result: { type: "reps", value: 10 } }],
      });
    const adv = (await adventures.listAdventures()).find((a) => a.kind !== "boss");
    assert(adv);
    const run = await adventures.startAdventureRun({ adventureId: adv.id });
    assert(run.activeStep);
    const first = await save(run.activeStep.questId);
    const next = await adventures.completeAdventureRunStep({
      runStepId: run.activeStep.id,
      completedSessionId: first,
      questId: run.activeStep.questId,
    });
    assert(next.nextRunStepId != null);
    const second = await save(next.nextQuestId);
    await adventures.completeAdventureRunStep({
      runStepId: next.nextRunStepId,
      completedSessionId: second,
      questId: next.nextQuestId as number,
    });
    const loose = await save(null);
    for (const id of [first, loose]) {
      t.sqlite
        .prepare(
          "INSERT INTO deleted_sessions (uuid, deletedAt) SELECT uuid, 1 FROM completed_sessions WHERE id = ?",
        )
        .run(id);
    }

    expect(await merge().keptSessions()).toBe(2);

    expect(await merge().honourTombstones()).toBe(1);

    const left = t.sqlite
      .prepare("SELECT id FROM completed_sessions WHERE id IN (?, ?)")
      .all(first, loose);
    expect(left).toEqual([{ id: first }]);
    // The one that stayed is counted, so the sync sheet can say so; nothing was deleted for it.
    expect(await merge().keptSessions()).toBe(1);
  });
});

describe("the crest follows the journal, not the device", () => {
  const styleExercise = (style: string) =>
    (
      t.sqlite
        .prepare(
          "SELECT id FROM exercises WHERE creator = 'Admin' AND style = ? ORDER BY id LIMIT 1",
        )
        .get(style) as { id: number }
    ).id;

  /** One session under a chosen uuid, with one movement of a style done in it. */
  function addStyled(
    sqlite: Database.Database,
    uuid: string,
    at: number,
    style: string,
    exercises: Record<string, number>,
  ) {
    const { lastInsertRowid } = sqlite
      .prepare(
        "INSERT INTO completed_sessions (uuid, userLevel, xpEarned, performedAt) VALUES (?, 'medium', 10, ?)",
      )
      .run(uuid, at);
    sqlite
      .prepare(
        `INSERT INTO completed_exercises (sessionId, exerciseId, roundIndex, sortOrder, resultType, resultValue, performedAt)
         VALUES (?, ?, 0, 0, 'reps', 12, ?)`,
      )
      .run(lastInsertRowid, exercises[style], at);
  }

  type Entry = { uuid: string; at: number; style: string };
  const NOW = new Date("2026-03-15T12:00:00Z");

  /** Merges the other's journal into one device, both ways round, and reads the crest each ends on. */
  async function bothWays(
    mine: Entry[],
    theirs: Entry[],
    prefs: [mine: [string, number], theirs: [string, number]] | null = null,
  ) {
    const crests = [];
    for (const [local, remote, localPref, remotePref] of [
      [mine, theirs, prefs?.[0], prefs?.[1]],
      [theirs, mine, prefs?.[1], prefs?.[0]],
    ] as const) {
      jest.resetModules();
      t.close();
      t = createTestDb();
      jest.doMock("../db/client", () => clientMock(t));
      const exercises = Object.fromEntries(
        ["strength", "yoga", "cardio"].map((style) => [style, styleExercise(style)]),
      );
      const file = await peer(`other-${n++}.db`, (sqlite) => {
        for (const e of remote) addStyled(sqlite, e.uuid, e.at, e.style, exercises);
        if (remotePref) setPref(sqlite, "crestAnimal", ...remotePref);
      });
      for (const e of local) addStyled(t.sqlite, e.uuid, e.at, e.style, exercises);
      if (localPref) setPref(t.sqlite, "crestAnimal", ...localPref);
      await merge().mergePeer(file);
      crests.push(await (require("../db/crest") as typeof import("../db/crest")).getCrest(NOW));
      await converged(file);
    }
    return crests;
  }

  const uuidOf = (i: number) => `0190d000-0000-7000-8000-${String(i).padStart(12, "0")}`;
  const DAY = 86_400;
  const BASE = Math.floor(NOW.getTime() / 1000) - 100 * DAY;

  test("a boar split between two devices has the same quarters in both directions, ties included", async () => {
    // 14 strength, 13 yoga, 13 run, in turns; even entries on one device, odd ones on the other.
    const cycle = ["strength", "yoga", "cardio"];
    const journal: Entry[] = Array.from({ length: 40 }, (_, i) => ({
      uuid: uuidOf(i),
      at: BASE + i * DAY,
      style: cycle[i % 3] ?? "strength",
    }));
    const [a, b] = await bothWays(
      journal.filter((_, i) => i % 2 === 0),
      journal.filter((_, i) => i % 2 === 1),
    );
    expect(a).toEqual(b);
    // Yoga and run are level at 13; the run came last.
    expect(a).toMatchObject({ animal: "boar", quarters: ["strength", "run"] });
  });

  test("a tie at the reveal, on one instant, is settled by the uuid on both devices", async () => {
    const at = BASE;
    const journal: Entry[] = [
      ...[0, 1, 2, 3].map((i) => ({ uuid: uuidOf(i), at, style: "strength" })),
      ...[4, 5, 6, 7].map((i) => ({ uuid: uuidOf(i), at, style: "cardio" })),
    ];
    const [a, b] = await bothWays(
      journal.filter((_, i) => i % 2 === 0),
      journal.filter((_, i) => i % 2 === 1),
    );
    expect(a).toEqual(b);
    expect(a).toMatchObject({ animal: "stag", evidence: { first: "stag" } });
  });

  test("auto survives the merge: a pick undone later wins over the older pick elsewhere, either way", async () => {
    addSession(t.sqlite, 1_000);
    setPref(t.sqlite, "crestAnimal", "auto", 3_000);
    const olderPick = await peer("older-pick.db", (sqlite) =>
      setPref(sqlite, "crestAnimal", "stag", 2_000),
    );
    await merge().mergePeer(olderPick);
    expect(prefValue("crestAnimal")).toBe("auto");
    await converged(olderPick);

    // The other way: this device kept the older pick, the other went back to auto afterwards.
    setPref(t.sqlite, "crestAnimal", "stag", 2_000);
    const laterAuto = await peer("later-auto.db", (sqlite) =>
      setPref(sqlite, "crestAnimal", "auto", 3_000),
    );
    await merge().mergePeer(laterAuto);
    expect(prefValue("crestAnimal")).toBe("auto");
    await converged(laterAuto);
  });

  test("crestCoat: an auto written later beats an older usual, either way", async () => {
    addSession(t.sqlite, 1_000);
    setPref(t.sqlite, "crestCoat", "auto", 3_000);
    const olderUsual = await peer("older-usual.db", (sqlite) =>
      setPref(sqlite, "crestCoat", "usual", 2_000),
    );
    await merge().mergePeer(olderUsual);
    expect(prefValue("crestCoat")).toBe("auto");
    await converged(olderUsual);

    // The other way: this device kept the older usual, the other went back to auto afterwards.
    setPref(t.sqlite, "crestCoat", "usual", 2_000);
    const laterAuto = await peer("later-coat-auto.db", (sqlite) =>
      setPref(sqlite, "crestCoat", "auto", 3_000),
    );
    await merge().mergePeer(laterAuto);
    expect(prefValue("crestCoat")).toBe("auto");
    await converged(laterAuto);
  });

  test("outingDisplay: the newer blob wins, either way", async () => {
    addSession(t.sqlite, 1_000);
    setPref(t.sqlite, "outingDisplay", '{"run":{"big":"distance"}}', 3_000);
    const older = await peer("older-display.db", (sqlite) =>
      setPref(sqlite, "outingDisplay", '{"run":{"big":"rate"}}', 2_000),
    );
    await merge().mergePeer(older);
    expect(prefValue("outingDisplay")).toBe('{"run":{"big":"distance"}}');
    await converged(older);

    setPref(t.sqlite, "outingDisplay", '{"run":{"big":"distance"}}', 2_000);
    const newer = await peer("newer-display.db", (sqlite) =>
      setPref(sqlite, "outingDisplay", '{"run":{"big":"rate"}}', 3_000),
    );
    await merge().mergePeer(newer);
    expect(prefValue("outingDisplay")).toBe('{"run":{"big":"rate"}}');
    await converged(newer);
  });

  test("outingDisplay: a reset written later beats an older setting, either way", async () => {
    addSession(t.sqlite, 1_000);
    setPref(t.sqlite, "outingDisplay", "{}", 3_000);
    const olderSetting = await peer("older-setting.db", (sqlite) =>
      setPref(sqlite, "outingDisplay", '{"run":{"big":"rate"}}', 2_000),
    );
    await merge().mergePeer(olderSetting);
    expect(prefValue("outingDisplay")).toBe("{}");
    await converged(olderSetting);

    setPref(t.sqlite, "outingDisplay", '{"run":{"big":"rate"}}', 2_000);
    const laterReset = await peer("later-reset.db", (sqlite) =>
      setPref(sqlite, "outingDisplay", "{}", 3_000),
    );
    await merge().mergePeer(laterReset);
    expect(prefValue("outingDisplay")).toBe("{}");
    await converged(laterReset);
  });

  test("outingDisplay: a route ghost switched on travels as text, and is news once", async () => {
    addSession(t.sqlite, 1_000);
    setPref(t.sqlite, "outingDisplay", '{"run":{"big":"distance"}}', 2_000);
    const theirs = '{"run":{"routeGhost":true}}';
    const file = await peer("ghost-display.db", (sqlite) =>
      setPref(sqlite, "outingDisplay", theirs, 3_000),
    );
    expect(await backup().compareWithPeer(file)).toMatchObject({ peerChanges: 1 });

    await merge().mergePeer(file);
    const row = () =>
      t.sqlite
        .prepare("SELECT value, updatedAt FROM user_preferences WHERE key = 'outingDisplay'")
        .get();
    expect(row()).toEqual({ value: theirs, updatedAt: 3_000 });
    // Byte for byte what the peer holds, so neither side has anything left to send.
    expect(await backup().compareWithPeer(file)).toMatchObject({ peerChanges: 0, localChanges: 0 });
  });

  test("outingDisplay carries values this build may not read, verbatim", async () => {
    addSession(t.sqlite, 1_000);
    const theirs = '{"run":{"layout":"bigMap","small":["lap",null,null]}}';
    setPref(t.sqlite, "outingDisplay", '{"run":{"big":"distance"}}', 2_000);
    const peerFile = await peer("phase2-display.db", (sqlite) =>
      setPref(sqlite, "outingDisplay", theirs, 3_000),
    );
    await merge().mergePeer(peerFile);
    // The merge is text-level: a build that cannot parse bigMap or lap still carries them.
    expect(prefValue("outingDisplay")).toBe(theirs);
    await converged(peerFile);
  });

  test("mapStyle is the device's: never news, never merged", async () => {
    addSession(t.sqlite, 1_000);
    const dark = await peer("peer-map-style.db", (sqlite) =>
      setPref(sqlite, "mapStyle", "dark", 3_000),
    );
    expect(await backup().compareWithPeer(dark)).toMatchObject({
      peerChanges: 0,
      localChanges: 0,
    });
    await merge().mergePeer(dark);
    expect(prefValue("mapStyle")).toBeUndefined();

    setPref(t.sqlite, "mapStyle", "fiord", 1_000);
    await merge().mergePeer(dark);
    expect(prefValue("mapStyle")).toBe("fiord");
  });

  test("outingDisplay is news once, then level", async () => {
    addSession(t.sqlite, 1_000);
    const withRow = await peer("with-display.db", (sqlite) =>
      setPref(sqlite, "outingDisplay", '{"ride":{"big":"rate"}}', 2_000),
    );
    expect(await backup().compareWithPeer(withRow)).toMatchObject({
      peerChanges: 1,
      localChanges: 0,
    });
    await merge().mergePeer(withRow);
    expect(await backup().compareWithPeer(withRow)).toMatchObject({
      peerChanges: 0,
      localChanges: 0,
    });
    expect(await backup().stateFingerprint()).toBe(
      (await backup().compareWithPeer(withRow)).fingerprint,
    );
  });

  test("a peer on the previous build (no row) leaves this device's display and reads as behind", async () => {
    addSession(t.sqlite, 1_000);
    setPref(t.sqlite, "outingDisplay", '{"ride":{"big":"rate"}}', 2_000);
    const old = await peer("old-build.db", (sqlite) =>
      sqlite.prepare("DELETE FROM user_preferences WHERE key = 'outingDisplay'").run(),
    );
    expect(await backup().compareWithPeer(old)).toMatchObject({
      localChanges: 1,
      peerChanges: 0,
    });
    await merge().mergePeer(old);
    expect(prefValue("outingDisplay")).toBe('{"ride":{"big":"rate"}}');
  });

  test("a device that never opened the screen has no row, and two such devices are level", async () => {
    addSession(t.sqlite, 1_000);
    const fresh = await peer("fresh-display.db");
    expect(prefValue("outingDisplay")).toBeUndefined();
    expect(await backup().compareWithPeer(fresh)).toMatchObject({
      peerChanges: 0,
      localChanges: 0,
    });
  });

  test("crestMotto: a none written later beats an older motto, either way", async () => {
    addSession(t.sqlite, 1_000);
    setPref(t.sqlite, "crestMotto", "none", 3_000);
    const olderMotto = await peer("older-motto.db", (sqlite) =>
      setPref(sqlite, "crestMotto", "stone", 2_000),
    );
    await merge().mergePeer(olderMotto);
    expect(prefValue("crestMotto")).toBe("none");
    await converged(olderMotto);

    setPref(t.sqlite, "crestMotto", "stone", 2_000);
    const laterNone = await peer("later-motto-none.db", (sqlite) =>
      setPref(sqlite, "crestMotto", "none", 3_000),
    );
    await merge().mergePeer(laterNone);
    expect(prefValue("crestMotto")).toBe("none");
    await converged(laterNone);
  });

  test("a pick equal to the sessions' animal, from before the rule, leaves the same crest as auto, either way", async () => {
    // Eight strength sessions: the bear. One device kept an old explicit "bear", the other is on
    // auto; whichever value the merge keeps, neither side draws the diamond.
    const journal: Entry[] = Array.from({ length: 8 }, (_, i) => ({
      uuid: uuidOf(i),
      at: BASE + i * DAY,
      style: "strength",
    }));
    for (const [bearAt, autoAt] of [
      [2_000, 3_000],
      [3_000, 2_000],
    ] as const) {
      const [a, b] = await bothWays(journal.slice(0, 4), journal.slice(4), [
        ["bear", bearAt],
        ["auto", autoAt],
      ]);
      expect(a).toEqual(b);
      expect(a).toMatchObject({ animal: "bear", manual: false });
    }
  });

  test("a pick merged from the other device never moves the stage, either way (Guillaume, 11/10)", async () => {
    // 8 strength then 32 yoga: a young bear, 40 sessions in all (a picked boar was adult).
    const journal: Entry[] = Array.from({ length: 40 }, (_, i) => ({
      uuid: uuidOf(i),
      at: BASE + i * DAY,
      style: i < 8 ? "strength" : "yoga",
    }));
    for (const [boarAt, autoAt] of [
      [3_000, 2_000],
      [2_000, 3_000],
    ] as const) {
      const [a, b] = await bothWays(
        journal.filter((_, i) => i % 2 === 0),
        journal.filter((_, i) => i % 2 === 1),
        [
          ["boar", boarAt],
          ["auto", autoAt],
        ],
      );
      expect(a).toEqual(b);
      expect(a).toMatchObject({ stage: "young" });
    }
  });

  test("the feasts this phone showed are never carried, and never news", async () => {
    addSession(t.sqlite, 1_000);
    setPref(t.sqlite, "bigFeastsShown", '["reveal"]', 100);
    const file = await peer("feasts.db", (sqlite) =>
      setPref(sqlite, "bigFeastsShown", '["age"]', 9_000),
    );

    expect(await backup().compareWithPeer(file)).toMatchObject({ peerChanges: 0, localChanges: 0 });
    await merge().mergePeer(file);

    expect(prefValue("bigFeastsShown")).toBe('["reveal"]');
  });

  test("a run left here is never carried, and never news", async () => {
    addSession(t.sqlite, 1_000);
    t.sqlite.exec("INSERT INTO adventure_runs (id, adventureId, status) VALUES (900, 1, 'active')");
    const before = await backup().stateFingerprint();
    // Left there, active here, and the other way round: neither side learns anything.
    const leftThere = await peer("left-there.db", (sqlite) =>
      sqlite.exec("UPDATE adventure_runs SET status = 'left' WHERE id = 900"),
    );
    expect(await backup().compareWithPeer(leftThere)).toMatchObject({
      peerChanges: 0,
      localChanges: 0,
    });
    await merge().mergePeer(leftThere);
    const runStatus = () =>
      (
        t.sqlite.prepare("SELECT status FROM adventure_runs WHERE id = 900").get() as {
          status: string;
        }
      ).status;
    expect(runStatus()).toBe("active");

    const activeThere = await peer("active-there.db");
    t.sqlite.exec("UPDATE adventure_runs SET status = 'left' WHERE id = 900");
    expect(await backup().stateFingerprint()).toEqual(before);
    expect(await backup().compareWithPeer(activeThere)).toMatchObject({
      peerChanges: 0,
      localChanges: 0,
    });
    await merge().mergePeer(activeThere);
    expect(runStatus()).toBe("left");
  });

  test("the release notes this phone showed are never carried, and never news", async () => {
    addSession(t.sqlite, 1_000);
    setPref(t.sqlite, "notesSeenVersion", "1.0.0", 100);
    const file = await peer("notes.db", (sqlite) =>
      setPref(sqlite, "notesSeenVersion", "2.0.0", 9_000),
    );

    expect(await backup().compareWithPeer(file)).toMatchObject({ peerChanges: 0, localChanges: 0 });
    await merge().mergePeer(file);

    expect(prefValue("notesSeenVersion")).toBe("1.0.0");
  });

  test("sessions that arrive from the other device open the Home as if logged here", async () => {
    const file = await peer("three.db", (sqlite) => {
      for (const at of [1_000, 2_000, 3_000]) addSession(sqlite, at);
    });
    const { disclosure } = require("../db/disclosure") as typeof import("../db/disclosure");
    expect(await disclosure()).toMatchObject({ level: false, oathStrip: false });

    await merge().mergePeer(file);

    expect(await disclosure()).toEqual({ level: true, oathStrip: true });
  });

  function prefValue(key: string) {
    return (
      t.sqlite.prepare("SELECT value FROM user_preferences WHERE key = ?").get(key) as
        | { value: string }
        | undefined
    )?.value;
  }
});

describe("the years of the village follow the journal, not the device", () => {
  const NOW = new Date(2027, 5, 20, 12, 0, 0);
  const uuidOf = (i: number) => `0190e000-0000-7000-8000-${String(i).padStart(12, "0")}`;

  /** A laddered movement of the seed (one with a prerequisite) and the first rung under it. */
  const rungs = () =>
    t.sqlite
      .prepare(
        `SELECT id, prerequisiteExerciseId AS under FROM exercises
         WHERE creator = 'Admin' AND prerequisiteExerciseId IS NOT NULL ORDER BY id LIMIT 1`,
      )
      .get() as { id: number; under: number };

  type Day = { uuid: string; at: number; xp: number; sets: [exerciseId: number, reps: number][] };

  function addDay(sqlite: Database.Database, d: Day) {
    const { lastInsertRowid } = sqlite
      .prepare(
        "INSERT INTO completed_sessions (uuid, userLevel, xpEarned, performedAt) VALUES (?, 'medium', ?, ?)",
      )
      .run(d.uuid, d.xp, d.at);
    for (const [i, [exerciseId, reps]] of d.sets.entries()) {
      sqlite
        .prepare(
          `INSERT INTO completed_exercises (sessionId, exerciseId, roundIndex, sortOrder, resultType, resultValue, performedAt)
           VALUES (?, ?, 0, ?, 'reps', ?, ?)`,
        )
        .run(lastInsertRowid, exerciseId, i, reps, d.at);
    }
  }

  async function bothWays(mine: Day[], theirs: Day[]) {
    const out = [];
    for (const [local, remote] of [
      [mine, theirs],
      [theirs, mine],
    ] as const) {
      jest.resetModules();
      t.close();
      t = createTestDb();
      jest.doMock("../db/client", () => clientMock(t));
      const file = await peer(`years-${n++}.db`, (sqlite) => {
        for (const d of remote) addDay(sqlite, d);
      });
      for (const d of local) addDay(t.sqlite, d);
      await merge().mergePeer(file);
      const years = require("../db/villageYears") as typeof import("../db/villageYears");
      out.push(await years.getVillageYears(NOW, "FR"));
      await converged(file);
    }
    return out;
  }

  test("the same journal split over two devices gives the same stones, banners and Ages, either way", async () => {
    const { id, under } = rungs();
    // 16 sessions a month apart from January 2026, 6 000 XP each: level 40 at the 10th, 50 at the 14th, the rung done once at the 12th.
    const journal: Day[] = Array.from({ length: 16 }, (_, i) => ({
      uuid: uuidOf(i),
      at: Math.floor(new Date(2026, i, 10, 18).getTime() / 1000),
      xp: 6000,
      sets: [[under, 10 + i], ...(i === 11 ? ([[id, 5 + i]] as [number, number][]) : [])],
    }));
    const [a, b] = await bothWays(
      journal.filter((_, i) => i % 2 === 0),
      journal.filter((_, i) => i % 2 === 1),
    );

    expect(a).toEqual(b);
    expect(a?.stones.length).toBeGreaterThan(0);
    expect(a?.banners.length).toBeGreaterThan(0);
    expect(a?.ages).toMatchObject([{ level: 50, source: "rung", exerciseId: id }]);
  });
});

// Merge v2 (roadmap 4.18b): what 2.9 to 2.12 froze is carried now.
const quests = () => require("../db/quests") as typeof import("../db/quests");
const exercisesApi = () => require("../db/exercises") as typeof import("../db/exercises");

const xpOf = (sqlite: Database.Database, uuid: string) =>
  (
    sqlite.prepare("SELECT xpEarned FROM completed_sessions WHERE uuid = ?").get(uuid) as {
      xpEarned: number;
    }
  ).xpEarned;

const gone = (sqlite: Database.Database, uuid: string) =>
  (
    sqlite.prepare("SELECT deletedAt FROM deleted_content WHERE uuid = ?").get(uuid) as
      | { deletedAt: number }
      | undefined
  )?.deletedAt;

const questId = (uuid: string) =>
  (t.sqlite.prepare("SELECT id FROM quests WHERE uuid = ?").get(uuid) as { id: number }).id;

/** The other device deleted a quest the way the app does: row gone, tombstone later than its date. */
const deleteThere = (
  sqlite: Database.Database,
  table: "quests" | "exercises",
  uuid: string,
  at: number,
) => {
  sqlite.prepare(`DELETE FROM ${table} WHERE uuid = ?`).run(uuid);
  sqlite.prepare("INSERT INTO deleted_content (uuid, deletedAt) VALUES (?, ?)").run(uuid, at);
};

const FUTURE = 4_000_000_000;

function heroMovement(sqlite: Database.Database, name: string, at: number, uuid: string) {
  const id = heroExercise(sqlite, name, at);
  sqlite.prepare("UPDATE exercises SET uuid = ? WHERE id = ?").run(uuid, id);
  return id;
}

const heroMovements = () =>
  t.sqlite.prepare("SELECT enName FROM exercises WHERE creator = 'hero' ORDER BY enName").all();

test("a hero quest deleted here stays deleted, and the device that still had it is read as behind", async () => {
  heroQuest(t.sqlite, "Porch forge", 100, U1);
  const file = await peer("tablet.db");

  await quests().deleteQuest(questId(U1));
  expect(typeof gone(t.sqlite, U1)).toBe("number");
  await merge().mergePeer(file);

  expect(heroQuests()).toEqual([]);
  expect(await backup().compareWithPeer(file)).toMatchObject({ peerChanges: 0 });
  expect(await backup().compareWithPeer(file)).toMatchObject({ localChanges: 1 });
});

test("a bonus added after the copy reaches the other device: the larger XP wins", async () => {
  const uuid = addSession(t.sqlite, 1_000);
  const file = await peer("tablet.db");
  t.sqlite.prepare("UPDATE completed_sessions SET xpEarned = 60 WHERE uuid = ?").run(uuid);

  expect(await backup().compareWithPeer(file)).toMatchObject({ localChanges: 1, peerChanges: 0 });
  const outcome = await merge().mergePeer(file);

  expect(outcome).toMatchObject({ merged: true, changes: 0 });
  expect(xpOf(t.sqlite, uuid)).toBe(60);
  expect(xpOf(new Database(file), uuid)).toBe(10);
});

test("a bonus added on the other device is taken, and a second merge changes nothing", async () => {
  const uuid = addSession(t.sqlite, 1_000);
  const file = await peer("tablet.db", (sqlite) => {
    sqlite.prepare("UPDATE completed_sessions SET xpEarned = 99 WHERE uuid = ?").run(uuid);
  });

  expect(await merge().mergePeer(file)).toMatchObject({ merged: true, changes: 1 });
  expect(xpOf(t.sqlite, uuid)).toBe(99);
  await converged(file);
  expect(await merge().mergePeer(file)).toMatchObject({ merged: true, changes: 0 });
});

test("a quest deleted on the other device is removed here, its sessions keep their rows and XP", async () => {
  heroQuest(t.sqlite, "Porch forge", 100, U1);
  const session = addSession(t.sqlite, 1_000);
  t.sqlite
    .prepare("UPDATE completed_sessions SET questId = ? WHERE uuid = ?")
    .run(questId(U1), session);
  const file = await peer("tablet.db", (sqlite) => deleteThere(sqlite, "quests", U1, 150));

  await merge().mergePeer(file);
  expect(await merge().honourTombstones()).toBe(1);

  expect(heroQuests()).toEqual([]);
  expect(xpOf(t.sqlite, session)).toBe(10);
  await converged(file);
});

test("sessions of a quest deleted here, logged on the other device afterwards, arrive without a quest", async () => {
  heroQuest(t.sqlite, "Porch forge", 100, U1);
  const id = questId(U1);
  const file = await peer("tablet.db", (sqlite) => {
    const uuid = addSession(sqlite, 2_000);
    sqlite.prepare("UPDATE completed_sessions SET questId = ? WHERE uuid = ?").run(id, uuid);
  });
  const theirs = `0190b000-0000-7000-8000-${String(n).padStart(12, "0")}`;
  await quests().deleteQuest(id);

  await merge().mergePeer(file);

  expect(heroQuests()).toEqual([]);
  expect(
    t.sqlite.prepare("SELECT questId FROM completed_sessions WHERE uuid = ?").get(theirs),
  ).toEqual({ questId: null });
});

test("a deletion never undoes a newer edit", async () => {
  heroQuest(t.sqlite, "Porch forge", 100, U1);
  const file = await peer("tablet.db", (sqlite) => {
    sqlite
      .prepare("UPDATE quests SET enTitle = 'Garden forge', updatedAt = ? WHERE uuid = ?")
      .run(FUTURE, U1);
  });
  await quests().deleteQuest(questId(U1));

  await merge().mergePeer(file);

  expect(heroQuests()).toEqual([{ enTitle: "Garden forge", uuid: U1 }]);
  expect(typeof gone(t.sqlite, U1)).toBe("number");
  expect(await merge().honourTombstones()).toBe(0);
  await converged(file);
});

test("a deletion against an edit of the same second: the deletion wins, in both directions", async () => {
  heroQuest(t.sqlite, "Porch forge", 100, U1);
  const file = await peer("tablet.db", (sqlite) => {
    sqlite
      .prepare("UPDATE quests SET enTitle = 'Garden forge', updatedAt = 200 WHERE uuid = ?")
      .run(U1);
  });
  deleteThere(t.sqlite, "quests", U1, 200);

  await merge().mergePeer(file);
  expect(heroQuests()).toEqual([]);

  // And the other way round: the tablet holds the deletion, this device the same-second edit.
  heroQuest(t.sqlite, "Porch forge", 200, U2);
  const tablet = await peer("tablet2.db", (sqlite) => deleteThere(sqlite, "quests", U2, 200));
  await merge().mergePeer(tablet);
  await merge().honourTombstones();
  expect(heroQuests()).toEqual([]);
});

test("a delete after a row stamped in the future writes a deletion later than it, and the copy stays gone", async () => {
  heroQuest(t.sqlite, "Porch forge", FUTURE, U1);
  const file = await peer("tablet.db");

  await quests().deleteQuest(questId(U1));

  expect(gone(t.sqlite, U1)).toBe(FUTURE + 1);
  await merge().mergePeer(file);
  expect(heroQuests()).toEqual([]);
  await converged(file);
});

test("deleted, brought back by an edit, deleted again: the later stamp stays and the quest stays gone", async () => {
  heroQuest(t.sqlite, "Porch forge", 100, U1);
  const file = await peer("tablet.db", (sqlite) => {
    sqlite.prepare("UPDATE quests SET updatedAt = ? WHERE uuid = ?").run(FUTURE, U1);
  });
  await quests().deleteQuest(questId(U1));
  await merge().mergePeer(file);
  expect(heroQuests()).toHaveLength(1);

  await quests().deleteQuest(questId(U1));

  expect(gone(t.sqlite, U1)).toBe(FUTURE + 1);
  await merge().mergePeer(file);
  expect(heroQuests()).toEqual([]);
});

test("a hero movement deleted here, unused there, is gone on both devices", async () => {
  const id = heroMovement(t.sqlite, "Ring row", 100, U1);
  const tablet = await peer("tablet.db");
  await exercisesApi().deleteUserExercise(id);

  await merge().mergePeer(tablet);
  expect(heroMovements()).toEqual([]);
  expect(await backup().compareWithPeer(tablet)).toMatchObject({ peerChanges: 0 });

  // The other direction: a tablet that deleted a movement this device still holds.
  heroMovement(t.sqlite, "Ring dip", 100, U2);
  const other = await peer("tablet2.db", (sqlite) => deleteThere(sqlite, "exercises", U2, 150));
  await merge().mergePeer(other);
  expect(await merge().honourTombstones()).toBe(1);
  expect(heroMovements()).toEqual([]);
});

test("a movement deleted here but used by a session there comes back with it, and a second merge changes nothing", async () => {
  const id = heroMovement(t.sqlite, "Ring row", 100, U1);
  const file = await peer("tablet.db", (sqlite) => {
    addSession(sqlite, 2_000, id);
  });
  const theirs = `0190b000-0000-7000-8000-${String(n).padStart(12, "0")}`;
  await exercisesApi().deleteUserExercise(id);
  expect(heroMovements()).toEqual([]);

  const outcome = await merge().mergePeer(file);

  expect(outcome).toMatchObject({ merged: true, sessions: 1 });
  expect(heroMovements()).toEqual([{ enName: "Ring row" }]);
  expect(setsOf(theirs)).toHaveLength(1);
  expect(await merge().honourTombstones()).toBe(0);
  expect(typeof gone(t.sqlite, U1)).toBe("number");
  expect(await merge().mergePeer(file)).toMatchObject({ merged: true, changes: 0 });
  await converged(file);
});

test("a movement deleted here but named by a quest slot written there is brought back for the slot", async () => {
  const id = heroMovement(t.sqlite, "Ring row", 100, U1);
  const file = await peer("tablet.db", (sqlite) => {
    const quest = heroQuest(sqlite, "Rings", 200, U2);
    sqlite
      .prepare(
        `INSERT INTO quest_exercises (questId, exerciseId, sortOrder, targetType, targetMin, targetMax)
         VALUES (?, ?, 0, 'reps', 5, 10)`,
      )
      .run(quest, id);
  });
  await exercisesApi().deleteUserExercise(id);

  await merge().mergePeer(file);

  expect(
    t.sqlite
      .prepare(
        `SELECT e.enName AS name FROM quest_exercises qe JOIN quests q ON q.id = qe.questId
         JOIN exercises e ON e.id = qe.exerciseId WHERE q.uuid = ?`,
      )
      .all(U2),
  ).toEqual([{ name: "Ring row" }]);
  expect(await merge().honourTombstones()).toBe(0);
  expect(await merge().mergePeer(file)).toMatchObject({ merged: true, changes: 0 });
});

test("two edits of one quest in the same second end on the larger content, whichever merges first", async () => {
  heroQuest(t.sqlite, "Porch forge", 100, U1);
  const file = await peer("tablet.db", (sqlite) => {
    sqlite.prepare("UPDATE quests SET enTitle = 'Zed', updatedAt = 200 WHERE uuid = ?").run(U1);
  });
  t.sqlite.prepare("UPDATE quests SET enTitle = 'Alpha', updatedAt = 200 WHERE uuid = ?").run(U1);
  const fresh = await peer("here.db");

  expect((await backup().compareWithPeer(file)).peerChanges).toBe(1);
  expect((await backup().compareWithPeer(file)).localChanges).toBe(0);
  expect((await backup().compareWithPeer(fresh)).peerChanges).toBe(0);
  await merge().mergePeer(file);

  expect(heroQuests()).toEqual([{ enTitle: "Zed", uuid: U1 }]);
  const after = await peer("after.db");
  expect(await backup().compareWithPeer(after)).toMatchObject({ peerChanges: 0, localChanges: 0 });
  // The loser's side agrees: merging this device's copy of the larger text into the tablet changes nothing here.
  expect(await backup().compareWithPeer(file)).toMatchObject({ peerChanges: 0, localChanges: 0 });
});

test("same-second titles that differ by an emoji against a U+E000+ character converge, in SQLite's order", async () => {
  heroQuest(t.sqlite, "Porch forge", 100, U1);
  const file = await peer("tablet.db", (sqlite) => {
    sqlite
      .prepare("UPDATE quests SET enTitle = ?, updatedAt = 200 WHERE uuid = ?")
      .run("Pompes \u{1F4AA}", U1);
  });
  t.sqlite
    .prepare("UPDATE quests SET enTitle = ?, updatedAt = 200 WHERE uuid = ?")
    .run("Pompes \uFF01", U1);

  // UTF-8 bytes put the emoji above U+FF01; UTF-16 code units would say the opposite.
  const lone = await backup().compareWithPeer(file);
  expect([lone.peerChanges, lone.localChanges]).toEqual([1, 0]);
  await merge().mergePeer(file);

  expect(heroQuests()).toEqual([{ enTitle: "Pompes \u{1F4AA}", uuid: U1 }]);
  expect(await backup().compareWithPeer(file)).toMatchObject({ peerChanges: 0, localChanges: 0 });
});

test("two edits of a movement differing only in muscles converge on the larger muscles text", async () => {
  const id = heroMovement(t.sqlite, "Ring row", 100, U1);
  t.sqlite.prepare("INSERT INTO exercise_muscles (exerciseId, muscle) VALUES (?, 'arms')").run(id);
  const file = await peer("tablet.db", (sqlite) => {
    sqlite.prepare("DELETE FROM exercise_muscles WHERE exerciseId = ?").run(id);
    sqlite.prepare("INSERT INTO exercise_muscles (exerciseId, muscle) VALUES (?, 'back')").run(id);
  });

  await merge().mergePeer(file);

  expect(
    t.sqlite.prepare("SELECT muscle FROM exercise_muscles WHERE exerciseId = ?").all(id),
  ).toEqual([{ muscle: "back" }]);
  await converged(file);
});

test("an RPE rated later on the other device is taken, like a feedback tapped there", async () => {
  const uuid = addSession(t.sqlite, 1_000);
  const file = await peer("tablet.db", (sqlite) => {
    sqlite
      .prepare("UPDATE completed_sessions SET rpe = 9, rpeEditedAt = 500 WHERE uuid = ?")
      .run(uuid);
  });
  t.sqlite
    .prepare("UPDATE completed_sessions SET rpe = 4, rpeEditedAt = 400 WHERE uuid = ?")
    .run(uuid);

  await merge().mergePeer(file);

  expect(t.sqlite.prepare("SELECT rpe FROM completed_sessions WHERE uuid = ?").get(uuid)).toEqual({
    rpe: 9,
  });
  await converged(file);
});

test("two set corrections and two feedbacks stamped in the same second converge on the larger text", async () => {
  const pushUp = adminExercise();
  const uuid = addSession(t.sqlite, 1_000, pushUp);
  const file = await peer("tablet.db", (sqlite) => {
    sqlite
      .prepare(
        "UPDATE completed_exercises SET resultValue = 20 WHERE sessionId IN (SELECT id FROM completed_sessions WHERE uuid = ?)",
      )
      .run(uuid);
    sqlite
      .prepare(
        "UPDATE completed_sessions SET setsEditedAt = 500, feedback = 'hard', feedbackEditedAt = 500 WHERE uuid = ?",
      )
      .run(uuid);
  });
  t.sqlite
    .prepare(
      "UPDATE completed_exercises SET resultValue = 15 WHERE sessionId IN (SELECT id FROM completed_sessions WHERE uuid = ?)",
    )
    .run(uuid);
  t.sqlite
    .prepare(
      "UPDATE completed_sessions SET setsEditedAt = 500, feedback = 'easy', feedbackEditedAt = 500 WHERE uuid = ?",
    )
    .run(uuid);

  await merge().mergePeer(file);

  expect(
    t.sqlite
      .prepare(
        "SELECT s.feedback AS feedback, e.resultValue AS value FROM completed_sessions s JOIN completed_exercises e ON e.sessionId = s.id WHERE s.uuid = ?",
      )
      .get(uuid),
  ).toEqual({ feedback: "hard", value: 20 });
  await converged(file);
});

test("a bonus changes the fingerprint's fourth segment and leaves the first three alone", async () => {
  const uuid = addSession(t.sqlite, 1_000);
  const before = await backup().stateFingerprint();
  t.sqlite
    .prepare("UPDATE completed_sessions SET xpEarned = xpEarned + 50 WHERE uuid = ?")
    .run(uuid);
  const after = await backup().stateFingerprint();

  expect(after).not.toBe(before);
  expect(after.split("|").slice(0, 3)).toEqual(before.split("|").slice(0, 3));
  expect(after.split("|")[4]).toBe(before.split("|")[4]);
});

// The notebook (0075): a note on its own stamp, photos by uuid.
function addPhoto(
  sqlite: Database.Database,
  sessionUuid: string,
  uuid: string,
  at: number,
  deletedAt: number | null = null,
) {
  sqlite
    .prepare(
      `INSERT INTO session_photos (uuid, sessionUuid, sortOrder, image, updatedAt, deletedAt)
       VALUES (?, ?, 0, ?, ?, ?)`,
    )
    .run(
      uuid,
      sessionUuid,
      deletedAt === null ? Buffer.from([1, 2, 3]) : Buffer.alloc(0),
      at,
      deletedAt,
    );
}
const setNote = (sqlite: Database.Database, uuid: string, text: string, at: number) =>
  sqlite
    .prepare("UPDATE completed_sessions SET notes = ?, notesEditedAt = ? WHERE uuid = ?")
    .run(text, at, uuid);
const noteOf = (uuid: string) =>
  t.sqlite
    .prepare("SELECT notes, notesEditedAt AS at FROM completed_sessions WHERE uuid = ?")
    .get(uuid);
const photosOf = (sessionUuid: string) =>
  (
    t.sqlite
      .prepare(
        "SELECT uuid FROM session_photos WHERE sessionUuid = ? AND deletedAt IS NULL ORDER BY uuid",
      )
      .all(sessionUuid) as { uuid: string }[]
  ).map((r) => r.uuid);
const photoRow = (uuid: string) =>
  t.sqlite
    .prepare(
      "SELECT length(image) AS size, deletedAt, updatedAt FROM session_photos WHERE uuid = ?",
    )
    .get(uuid);

describe("the notebook merges", () => {
  test("a note edited later on the other device wins, and the earlier one never wins back", async () => {
    const uuid = addSession(t.sqlite, 1_000);
    setNote(t.sqlite, uuid, "mine", 500);
    const later = await peer("later.db", (sqlite) => setNote(sqlite, uuid, "theirs", 600));
    await merge().mergePeer(later);
    expect(noteOf(uuid)).toEqual({ notes: "theirs", at: 600 });
    await converged(later);

    const older = await peer("older.db", (sqlite) => setNote(sqlite, uuid, "stale", 550));
    await merge().mergePeer(older);
    expect(noteOf(uuid)).toEqual({ notes: "theirs", at: 600 });
    await converged(older);
  });

  test("a note edited later carries neither that device's sets nor its feedback", async () => {
    const uuid = addSession(t.sqlite, 1_000, adminExercise());
    t.sqlite
      .prepare(
        "UPDATE completed_sessions SET feedback = 'hard', feedbackEditedAt = 900, setsEditedAt = 900 WHERE uuid = ?",
      )
      .run(uuid);
    const file = await peer("tablet.db", (sqlite) => {
      sqlite
        .prepare(
          "UPDATE completed_sessions SET feedback = 'easy', feedbackEditedAt = 100, setsEditedAt = 100 WHERE uuid = ?",
        )
        .run(uuid);
      setNote(sqlite, uuid, "words", 600);
    });
    await merge().mergePeer(file);
    expect(noteOf(uuid)).toEqual({ notes: "words", at: 600 });
    expect(
      t.sqlite.prepare("SELECT feedback FROM completed_sessions WHERE uuid = ?").get(uuid),
    ).toEqual({ feedback: "hard" });
    expect(setsOf(uuid)).toHaveLength(1);
  });

  test("two notes stamped in the same second converge on the larger text", async () => {
    const uuid = addSession(t.sqlite, 1_000);
    setNote(t.sqlite, uuid, "aaa", 500);
    const file = await peer("tablet.db", (sqlite) => setNote(sqlite, uuid, "bbb", 500));
    await merge().mergePeer(file);
    expect(noteOf(uuid)).toEqual({ notes: "bbb", at: 500 });
    await converged(file);
  });

  test("a photo taken on the other device arrives, on a session both hold and on a new one", async () => {
    const both = addSession(t.sqlite, 1_000);
    let fresh = "";
    const file = await peer("tablet.db", (sqlite) => {
      fresh = addSession(sqlite, 2_000);
      addPhoto(sqlite, both, "p-both", 500);
      addPhoto(sqlite, fresh, "p-fresh", 500);
    });
    await merge().mergePeer(file);
    expect(photosOf(both)).toEqual(["p-both"]);
    expect(photosOf(fresh)).toEqual(["p-fresh"]);
    await converged(file);
  });

  test("a photo removed on the other device disappears here", async () => {
    const uuid = addSession(t.sqlite, 1_000);
    addPhoto(t.sqlite, uuid, "p1", 500);
    const file = await peer("tablet.db", (sqlite) =>
      sqlite
        .prepare("UPDATE session_photos SET image = x'', deletedAt = 600, updatedAt = 600")
        .run(),
    );
    await merge().mergePeer(file);
    expect(photosOf(uuid)).toEqual([]);
    expect(photoRow("p1")).toEqual({ size: 0, deletedAt: 600, updatedAt: 600 });
    await converged(file);
  });

  test("a photo removed here is never brought back by a device that still holds it", async () => {
    const uuid = addSession(t.sqlite, 1_000);
    addPhoto(t.sqlite, uuid, "p1", 500);
    const file = await peer("tablet.db");
    t.sqlite
      .prepare("UPDATE session_photos SET image = x'', deletedAt = 600, updatedAt = 600")
      .run();
    await merge().mergePeer(file);
    expect(photosOf(uuid)).toEqual([]);
    expect(await merge().mergePeer(file)).toMatchObject({ changes: 0 });
  });

  test("a removal and a live copy of the same second: the removal wins, both ways", async () => {
    const uuid = addSession(t.sqlite, 1_000);
    addPhoto(t.sqlite, uuid, "p1", 500);
    const removed = await peer("removed.db", (sqlite) =>
      sqlite.prepare("UPDATE session_photos SET image = x'', deletedAt = 500").run(),
    );
    await merge().mergePeer(removed);
    expect(photosOf(uuid)).toEqual([]);

    const other = await peer("other.db"); // holds the removal
    t.sqlite.prepare("DELETE FROM session_photos").run();
    addPhoto(t.sqlite, uuid, "p1", 500);
    // This side is live at 500, the other removed at 500.
    await merge().mergePeer(other);
    expect(photosOf(uuid)).toEqual([]);
  });

  test("photos of a session deleted here are not brought back", async () => {
    const uuid = addSession(t.sqlite, 1_000);
    const file = await peer("tablet.db", (sqlite) => addPhoto(sqlite, uuid, "p1", 500));
    t.sqlite.prepare("DELETE FROM completed_sessions WHERE uuid = ?").run(uuid);
    t.sqlite.prepare("INSERT INTO deleted_sessions (uuid, deletedAt) VALUES (?, 600)").run(uuid);
    await merge().mergePeer(file);
    expect(photosOf(uuid)).toEqual([]);
    expect(photoRow("p1")).toBeUndefined();
  });

  test("a session deleted on the other device takes its photos here", async () => {
    const uuid = addSession(t.sqlite, 1_000);
    addPhoto(t.sqlite, uuid, "p1", 500);
    const file = await peer("tablet.db", (sqlite) => {
      sqlite.prepare("DELETE FROM completed_sessions WHERE uuid = ?").run(uuid);
      sqlite.prepare("DELETE FROM session_photos").run();
      sqlite.prepare("INSERT INTO deleted_sessions (uuid, deletedAt) VALUES (?, 600)").run(uuid);
    });
    await merge().mergePeer(file);
    await merge().honourTombstones();
    expect(photoRow("p1")).toBeUndefined();
  });

  test("two devices adding two photos each to one session keep all four", async () => {
    const uuid = addSession(t.sqlite, 1_000);
    addPhoto(t.sqlite, uuid, "a1", 500);
    addPhoto(t.sqlite, uuid, "a2", 501);
    const file = await peer("tablet.db", (sqlite) => {
      sqlite.prepare("DELETE FROM session_photos").run();
      addPhoto(sqlite, uuid, "b1", 502);
      addPhoto(sqlite, uuid, "b2", 503);
    });
    await merge().mergePeer(file);
    expect(photosOf(uuid)).toEqual(["a1", "a2", "b1", "b2"]);
    await converged(file);
  });

  test("a photo moves the fifth segment and leaves the first four alone, a note moves the first", async () => {
    const uuid = addSession(t.sqlite, 1_000);
    const before = (await backup().stateFingerprint()).split("|");
    expect(before).toHaveLength(5);
    expect(before[4]).toBe("0:0");
    addPhoto(t.sqlite, uuid, "p1", 500);
    const withPhoto = (await backup().stateFingerprint()).split("|");
    expect(withPhoto.slice(0, 4)).toEqual(before.slice(0, 4));
    expect(withPhoto[4]).toBe("1:500");
    setNote(t.sqlite, uuid, "hi", 700);
    const withNote = (await backup().stateFingerprint()).split("|");
    expect(withNote[0]).not.toBe(withPhoto[0]);
    expect(withNote[4]).toBe(withPhoto[4]);
  });
});

describe("a session written down merges (0078)", () => {
  function addHand(sqlite: Database.Database, at: number, label: string, xp = 75): string {
    const uuid = addSession(sqlite, at);
    sqlite
      .prepare(
        `UPDATE completed_sessions SET byHand = 'session', label = ?, durationSeconds = 2700,
           xpEarned = ? WHERE uuid = ?`,
      )
      .run(label, xp, uuid);
    return uuid;
  }
  const correct = (sqlite: Database.Database, uuid: string, label: string, at: number) =>
    sqlite
      .prepare(
        "UPDATE completed_sessions SET label = ?, durationSeconds = 3600, byHandEditedAt = ? WHERE uuid = ?",
      )
      .run(label, at, uuid);
  const handOf = (uuid: string) =>
    t.sqlite
      .prepare(
        `SELECT byHand, label, durationSeconds AS d, byHandEditedAt AS at, xpEarned AS xp
         FROM completed_sessions WHERE uuid = ?`,
      )
      .get(uuid);

  test("an entry written on the other device arrives with its marker and its name", async () => {
    let fresh = "";
    const file = await peer("tablet.db", (sqlite) => {
      fresh = addHand(sqlite, 2_000, "salle");
    });
    await merge().mergePeer(file);
    expect(handOf(fresh)).toMatchObject({ byHand: "session", label: "salle", xp: 75 });
    await converged(file);
  });

  test("a correction made later wins, the earlier one never wins back, both converge", async () => {
    const uuid = addHand(t.sqlite, 1_000, "gym");
    t.sqlite.prepare("UPDATE completed_sessions SET byHandEditedAt = 500 WHERE uuid = ?").run(uuid);
    const later = await peer("later.db", (sqlite) => correct(sqlite, uuid, "foot", 600));
    expect(await backup().compareWithPeer(later)).toMatchObject({
      peerChanges: expect.any(Number),
    });
    expect((await backup().compareWithPeer(later)).peerChanges).toBeGreaterThan(0);
    await merge().mergePeer(later);
    expect(handOf(uuid)).toMatchObject({ label: "foot", d: 3600, at: 600 });
    await converged(later);

    const older = await peer("older.db", (sqlite) => correct(sqlite, uuid, "stale", 550));
    await merge().mergePeer(older);
    expect(handOf(uuid)).toMatchObject({ label: "foot", at: 600 });
    await converged(older);
  });

  test("a correction never lowers the XP and the larger XP still travels", async () => {
    const uuid = addHand(t.sqlite, 1_000, "gym", 75);
    const file = await peer("tablet.db", (sqlite) => {
      correct(sqlite, uuid, "foot", 600);
      sqlite.prepare("UPDATE completed_sessions SET xpEarned = 325 WHERE uuid = ?").run(uuid);
    });
    await merge().mergePeer(file);
    expect(handOf(uuid)).toMatchObject({ label: "foot", xp: 325 });
    await converged(file);
  });

  test("two corrections stamped in the same second converge on the larger content", async () => {
    const uuid = addHand(t.sqlite, 1_000, "gym");
    t.sqlite.prepare("UPDATE completed_sessions SET byHandEditedAt = 500 WHERE uuid = ?").run(uuid);
    const file = await peer("tablet.db", (sqlite) => correct(sqlite, uuid, "zzz", 500));
    await merge().mergePeer(file);
    expect(handOf(uuid)).toMatchObject({ label: "zzz", at: 500 });
    await converged(file);
  });

  test("a distance typed on the other device for an outing both hold arrives, and so does its removal", async () => {
    const uuid = addSession(t.sqlite, 1_000, undefined, { outing: "walk", leaguesM: 0 });
    t.sqlite.prepare("UPDATE completed_sessions SET leaguesM = NULL WHERE uuid = ?").run(uuid);
    const typed = await peer("typed.db", (sqlite) =>
      sqlite
        .prepare(
          "UPDATE completed_sessions SET leaguesM = 3800, byHand = 'distance', byHandEditedAt = 700 WHERE uuid = ?",
        )
        .run(uuid),
    );
    await merge().mergePeer(typed);
    expect(
      t.sqlite.prepare("SELECT leaguesM, byHand FROM completed_sessions WHERE uuid = ?").get(uuid),
    ).toEqual({ leaguesM: 3800, byHand: "distance" });
    await converged(typed);

    const removed = await peer("removed.db", (sqlite) =>
      sqlite
        .prepare(
          "UPDATE completed_sessions SET leaguesM = NULL, byHand = NULL, byHandEditedAt = 800 WHERE uuid = ?",
        )
        .run(uuid),
    );
    await merge().mergePeer(removed);
    expect(
      t.sqlite.prepare("SELECT leaguesM, byHand FROM completed_sessions WHERE uuid = ?").get(uuid),
    ).toEqual({ leaguesM: null, byHand: null });
    await converged(removed);
  });
});
