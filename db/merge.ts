import { eq, sql } from "drizzle-orm";
import { reportError } from "@/src/reportError";
import {
  type CanonicalColumns,
  canonical,
  canonicalColumns,
  handCanon,
  MERGED_PREFERENCES,
  pairCanon,
  photosWon,
  setsCanon,
} from "./backup";
import { db, type IsolatedConnection, schema, withWritableConnection } from "./client";
import { deleteSession, parseRecords } from "./completed";
import { getExerciseUsage, invalidateExercisesCache, removeExercise } from "./exercises";
import { adventuresUsingBoss } from "./heroBosses";
import { withSecureDelete } from "./pairs";
import { type MovedMovement, redecideAfterChange, redecideSessions } from "./personalRecords";
import { adventuresUsingQuest, invalidateQuestTemplates, removeQuest } from "./quests";
import { sqlString } from "./sql";
import { COMPANION_WORDS_GONE } from "./syncTables";

/**
 * Device sync's merge (roadmap 4.18 phase 4), apart from db/backup.ts: that module is imported by
 * the headless widget task and by tests that stand up only part of the database, and the merge
 * needs `deleteSession`, which pulls in most of the app's data layer.
 */
/** What `mergePeer` did: how many sessions arrived, and how many rows of any kind it changed. */
export type MergeOutcome =
  /** The other device is on another migration: its columns may differ, so nothing was merged. */
  { merged: false } | { merged: true; sessions: number; changes: number };

const PEER = "merge_peer";

/**
 * Another device's history, merged into this one (roadmap 4.18 phase 4): what either side
 * recorded ends up on both, and nobody is asked to choose.
 *
 * **Sources are copied, never recomputed.** A session carries its XP as earned there, bonuses
 * included; its sets, its GPS points and its records come with it. XP, level, the village and the
 * streak are read from sessions, so they follow on their own. A session both hold takes the other
 * device's sets if it corrected them later, and its feedback if it changed that later, each on its
 * own stamp (0072), and its note on a third (`notesEditedAt`, 0075); photos (0075) merge by uuid, the
 * later `updatedAt` winning and a removal winning a tie; only records are then decided again, because the later sessions they were
 * judged against are this device's.
 *
 * **This device's rows keep their ids; only the other device's get new ones**, through temporary
 * maps: the id of a saved session, a cached screen or an open quest never changes under anyone.
 * Admin exercises are matched by `enName` and Admin quests by `enTitle`, since seeds written after
 * 0035 got different ids on devices that already had hero rows. Hero exercises and quests are
 * matched by `uuid` (0066), the newer `updatedAt` winning, so a rename on one device is the same
 * row on the other. Only a row with no uuid at all (written in raw SQL) falls back to its name.
 *
 * **Timestamps are copied verbatim**, so the two devices agree afterwards on what is newer and a
 * second comparison finds nothing: a merge stamped with "now" would bounce between them forever.
 *
 * **The hero's adventures travel** (0076), matched by uuid like quests, the newer `updatedAt`
 * replacing the row and all its steps. Their quest ids are translated through `quest_map`, and a
 * quest the hero deleted that an incoming step still names is brought back (`bringNamedQuests`), the
 * way a movement in use is. A step naming a quest the other device itself lacks is written with
 * `questId = 0`: rolling the merge back would repeat on every sync, for good.
 *
 * **Left local in this version**: campaign runs and boss fights (random crits cannot be replayed;
 * the other device's campaign sessions count as training), quest configs and favourites (they name
 * quest ids, and `compareWithPeer` leaves them out for that reason), achievements (derived).
 *
 * ponytail: a hero row renamed on one device *before* 0066 reached both still has two uuids
 *           (0066 derives them from the name), and both stay. Only a manual merge could join them.
 *
 * One transaction on a connection of its own (an `ATTACH` cannot run behind Drizzle's statements),
 * rolled back whole on anything it cannot map. `path` must have passed `validateBackup`.
 */
export async function mergePeer(path: string): Promise<MergeOutcome> {
  const merged = await withWritableConnection(async (conn) => {
    await conn.execAsync(`ATTACH DATABASE ${sqlString(path)} AS ${PEER}`);
    const newest = (schema: string) =>
      conn.getFirstAsync<{ at: number | null }>(
        `SELECT max(created_at) AS at FROM ${schema}.__drizzle_migrations`,
      );
    if ((await newest("main"))?.at !== (await newest(PEER))?.at) return { merged: false as const };

    await conn.execAsync("BEGIN IMMEDIATE");
    try {
      const outcome = await mergeInto(conn);
      await conn.execAsync("COMMIT");
      return outcome;
    } catch (error) {
      await conn.execAsync("ROLLBACK");
      throw error;
    }
  });
  if (!("moved" in merged)) return merged;
  // The cached quests and adventures were read before this commit (the adventure caches follow the
  // quest cache by identity, db/adventures.ts).
  invalidateQuestTemplates();
  // After the commit, on the app's own connection: the records of what came after an edited
  // session were judged against the figure it replaced, here, and only this device has them all.
  // Their failure is reported, not thrown: the merge is in, and a rejection would tell the hero
  // it was not. Each pass on its own, so one failing still lets the other run.
  // The edited sessions kept this device's records: every movement in them is judged again on
  // the sets that came in, and the later sessions only where a figure moved.
  //
  // ponytail: a session that arrives fresh never makes this device judge its own later sessions
  //           again (older than this PR), so an edited session judged here against a journal the
  //           other device lacks can keep a different verdict there. Records converge when both
  //           journals were whole at the time; sweeping later sessions for fresh ones is the fix.
  const report = (error: unknown) => reportError("sync.merge.records", error);
  await redecideSessions(merged.edited).catch(report);
  await redecideAfterChange(merged.moved).catch(report);
  return { merged: true, sessions: merged.sessions, changes: merged.changes };
}

async function columnsOf(conn: IsolatedConnection, table: string, without: string[]) {
  const rows = await conn.getAllAsync<{ name: string }>(
    `SELECT name FROM pragma_table_info(${sqlString(table)})`,
  );
  return rows.map((r) => r.name).filter((name) => !without.includes(name));
}

/** `SELECT` list for `columns` of `alias`, with some replaced by an expression. */
function selectList(columns: string[], alias: string, replaced: Record<string, string> = {}) {
  return columns.map((c) => replaced[c] ?? `${alias}."${c}"`).join(", ");
}

function columnList(columns: string[]) {
  return columns.map((c) => `"${c}"`).join(", ");
}

async function count(conn: IsolatedConnection, query: string): Promise<number> {
  return Number(
    (await conn.getFirstAsync<{ n: number }>(`SELECT count(*) AS n FROM (${query})`))?.n ?? 0,
  );
}

type AuthoredSpec = {
  table: string;
  owner: string;
  admin: string;
  hero: string;
  map: string;
  /** Columns naming the other device's ids, written empty and translated by the caller. */
  deferred?: string[];
  /** Columns of the row itself naming another table's other-device ids, translated inline. */
  remap?: Record<string, string>;
  children: { table: string; key: string; remap?: Record<string, string> };
};

const EXERCISES: AuthoredSpec = {
  table: "exercises",
  owner: "creator",
  admin: "enName",
  hero: "enName",
  map: "ex_map",
  deferred: ["prerequisiteExerciseId"],
  children: { table: "exercise_muscles", key: "exerciseId" },
};

const QUESTS: AuthoredSpec = {
  table: "quests",
  owner: "author",
  admin: "enTitle",
  hero: "enTitle || '/' || frTitle",
  map: "quest_map",
  children: { table: "quest_exercises", key: "questId", remap: { exerciseId: "ex_map" } },
};

const ADVENTURES: AuthoredSpec = {
  table: "adventures",
  owner: "author",
  admin: "enTitle",
  hero: "enTitle",
  map: "adv_map",
  remap: { questId: "quest_map" },
  children: { table: "adventure_steps", key: "adventureId", remap: { questId: "quest_map" } },
};

async function mergeInto(
  conn: IsolatedConnection,
): Promise<{ sessions: number; changes: number; moved: MovedMovement[]; edited: number[] }> {
  let changes = 0;
  await conn.execAsync(`
    DROP TABLE IF EXISTS temp.ex_map; DROP TABLE IF EXISTS temp.quest_map;
    DROP TABLE IF EXISTS temp.adv_map;
    DROP TABLE IF EXISTS temp.fresh; DROP TABLE IF EXISTS temp.sess_map;
    DROP TABLE IF EXISTS temp.written; DROP TABLE IF EXISTS temp.edited;
    CREATE TEMP TABLE written (tbl TEXT, local INTEGER);
    CREATE TEMP TABLE edited (peer INTEGER PRIMARY KEY, local INTEGER);
    CREATE TEMP TABLE ex_map (peer INTEGER PRIMARY KEY, local INTEGER);
    CREATE TEMP TABLE quest_map (peer INTEGER PRIMARY KEY, local INTEGER);
    CREATE TEMP TABLE adv_map (peer INTEGER PRIMARY KEY, local INTEGER);
    CREATE TEMP TABLE fresh (uuid TEXT PRIMARY KEY);
    CREATE TEMP TABLE sess_map (peer INTEGER PRIMARY KEY, local INTEGER);`);

  // A device with nothing of its own yet (no session, hero movement, quest, adventure or boss; fresh from onboarding) takes the other's preferences
  // whatever their dates: its village name and avatar are an hour old and nobody chose them twice.
  const fresh =
    (await count(conn, "SELECT 1 FROM main.completed_sessions")) === 0 &&
    (await count(conn, "SELECT 1 FROM main.exercises WHERE creator = 'hero'")) === 0 &&
    (await count(conn, "SELECT 1 FROM main.quests WHERE author = 'hero'")) === 0 &&
    (await count(conn, "SELECT 1 FROM main.adventures WHERE author = 'hero'")) === 0 &&
    (await count(conn, "SELECT 1 FROM main.hero_bosses")) === 0;

  // Deletions of hero content first, as a union keeping the later stamp: from here on
  // `main.deleted_content` alone says what is gone, and `mergeAuthored` skips what it kills.
  changes += await count(
    conn,
    `SELECT 1 FROM ${PEER}.deleted_content p WHERE NOT EXISTS
      (SELECT 1 FROM main.deleted_content l WHERE l.uuid = p.uuid AND l.deletedAt >= p.deletedAt)`,
  );
  await conn.execAsync(`INSERT INTO main.deleted_content (uuid, deletedAt)
    SELECT uuid, deletedAt FROM ${PEER}.deleted_content WHERE true
    ON CONFLICT(uuid) DO UPDATE SET deletedAt = max(deletedAt, excluded.deletedAt)`);

  const canon = await canonicalColumns(conn, PEER);
  changes += await mergeAuthored(conn, EXERCISES, canon);
  changes += await mergeAuthored(conn, QUESTS, canon);
  // After the quests, so `quest_map` is full (a quest brought back for a step also maps the other
  // device's sessions of it), and before the sessions.
  changes += await mergeAuthored(conn, ADVENTURES, canon);
  // By uuid, and an adventure names its boss by uuid, so the order between the two does not matter.
  changes += await mergeBosses(conn, canon);
  changes += await mergePairs(conn);
  changes += await mergeDuoWeeks(conn);

  // Sessions this device neither has nor deleted.
  await conn.execAsync(`INSERT INTO temp.fresh SELECT uuid FROM ${PEER}.completed_sessions
    WHERE uuid IS NOT NULL
      AND uuid NOT IN (SELECT uuid FROM main.completed_sessions WHERE uuid IS NOT NULL)
      AND uuid NOT IN (SELECT uuid FROM main.deleted_sessions)`);
  const sessions = await count(conn, "SELECT 1 FROM temp.fresh");
  if (sessions > 0) {
    const cols = await columnsOf(conn, "completed_sessions", ["id"]);
    await conn.execAsync(`INSERT INTO main.completed_sessions (${columnList(cols)})
      SELECT ${selectList(cols, "p", { questId: "(SELECT local FROM temp.quest_map WHERE peer = p.questId)" })}
      FROM ${PEER}.completed_sessions p WHERE p.uuid IN (SELECT uuid FROM temp.fresh)`);
    await conn.execAsync(`INSERT INTO temp.sess_map SELECT p.id, l.id FROM ${PEER}.completed_sessions p
      JOIN main.completed_sessions l ON l.uuid = p.uuid WHERE p.uuid IN (SELECT uuid FROM temp.fresh)`);
  }

  await fillEdited(conn, canon);
  // A movement deleted here that the other device used since: its sets name a row this device
  // skipped, so it is inserted after all (and kept, `honourTombstones` refuses a movement in use).
  changes += await resurrect(
    conn,
    `SELECT exerciseId FROM ${PEER}.completed_exercises
      WHERE sessionId IN (SELECT peer FROM temp.sess_map UNION SELECT peer FROM temp.edited)`,
  );
  const moved = await takeEditedSets(conn);
  changes += await takeEditedFeedback(conn);
  changes += await takeEditedRpe(conn);
  changes += await takeEditedNotes(conn);
  changes += await takeEditedHand(conn);
  changes += await takeLargerXp(conn);
  const edited = await count(conn, "SELECT 1 FROM temp.edited");
  if (sessions > 0 || edited > 0) {
    const unmapped = await count(
      conn,
      `SELECT 1 FROM ${PEER}.completed_exercises WHERE sessionId IN (SELECT peer FROM temp.sess_map)
         AND exerciseId NOT IN (SELECT peer FROM temp.ex_map)`,
    );
    if (unmapped > 0) throw new Error(`Merge: ${unmapped} sets name an exercise this device lacks`);
    const exCols = await columnsOf(conn, "completed_exercises", ["id"]);
    await conn.execAsync(`INSERT INTO main.completed_exercises (${columnList(exCols)})
      SELECT ${selectList(exCols, "p", {
        sessionId: "(SELECT local FROM temp.sess_map WHERE peer = p.sessionId)",
        exerciseId: "(SELECT local FROM temp.ex_map WHERE peer = p.exerciseId)",
      })}
      FROM ${PEER}.completed_exercises p WHERE p.sessionId IN (SELECT peer FROM temp.sess_map)`);

    const gpsCols = await columnsOf(conn, "gps_points", []);
    await conn.execAsync(`INSERT OR IGNORE INTO main.gps_points (${columnList(gpsCols)})
      SELECT ${selectList(gpsCols, "p")} FROM ${PEER}.gps_points p
      WHERE p.sessionId IN (SELECT uuid FROM temp.fresh)`);
    await remapRecords(conn);
    changes += sessions + edited;
  }

  // After the fresh sessions are in, so a photo of a session that just arrived lands with it.
  changes += await mergePhotos(conn);

  // Written empty by `mergeAuthored`, since it names the other device's id and that row may not
  // exist here yet: now every row, resurrected ones included, has its local id, the other device's
  // prerequisite is translated. One naming a movement skipped as deleted becomes NULL, as a local
  // delete leaves it.
  await conn.execAsync(`UPDATE main.exercises SET prerequisiteExerciseId =
      (SELECT m2.local FROM temp.ex_map m1
         JOIN ${PEER}.exercises p ON p.id = m1.peer
         JOIN temp.ex_map m2 ON m2.peer = p.prerequisiteExerciseId
       WHERE m1.local = main.exercises.id)
    WHERE id IN (SELECT local FROM temp.written WHERE tbl = 'exercises')`);

  // Deletions travel both ways; `honourTombstones` applies the other device's to this one's rows.
  changes += await count(
    conn,
    `SELECT 1 FROM ${PEER}.deleted_sessions WHERE uuid NOT IN (SELECT uuid FROM main.deleted_sessions)`,
  );
  await conn.execAsync(
    `INSERT OR IGNORE INTO main.deleted_sessions (uuid, deletedAt) SELECT uuid, deletedAt FROM ${PEER}.deleted_sessions`,
  );

  const keys = MERGED_PREFERENCES.map(sqlString).join(", ");
  const newer = `SELECT p.key FROM ${PEER}.user_preferences p
    LEFT JOIN main.user_preferences l ON l.key = p.key
    WHERE p.key IN (${keys}) AND (${
      fresh
        ? "1"
        : // Equal dates (or two undated copies) go to the larger value, on both devices.
          "l.key IS NULL OR p.updatedAt > l.updatedAt OR (ifnull(p.updatedAt, 0) = ifnull(l.updatedAt, 0) AND p.value > l.value)"
    })
      AND (l.key IS NULL OR l.value IS NOT p.value OR l.updatedAt IS NOT p.updatedAt)`;
  changes += await count(conn, newer);
  await conn.execAsync(`INSERT OR REPLACE INTO main.user_preferences (key, value, updatedAt)
    SELECT key, value, updatedAt FROM ${PEER}.user_preferences WHERE key IN (${newer})`);

  // Only ever goes one way. A tablet that found its hero from onboarding had the whole history and
  // still showed the first onboarding screen, because this flag stayed behind: to a new user, the
  // hero they came for was gone.
  const onboarded = `SELECT 1 FROM ${PEER}.user_preferences
    WHERE key = 'hasFinishedOnboarding' AND value = 'true'
      AND NOT EXISTS (SELECT 1 FROM main.user_preferences WHERE key = 'hasFinishedOnboarding' AND value = 'true')`;
  if ((await count(conn, onboarded)) > 0) {
    changes++;
    await conn.execAsync(`INSERT OR REPLACE INTO main.user_preferences (key, value, updatedAt)
      SELECT key, value, updatedAt FROM ${PEER}.user_preferences WHERE key = 'hasFinishedOnboarding'`);
  }

  const editedIds = (
    await conn.getAllAsync<{ local: number }>("SELECT local FROM temp.edited")
  ).map((r) => r.local);
  return { sessions, changes, moved, edited: editedIds };
}

/**
 * Fills `temp.edited` with the sessions both devices hold whose sets the other corrected later, or
 * at the same second with larger content, so `resurrect` can read the movements they name.
 */
async function fillEdited(conn: IsolatedConnection, canon: CanonicalColumns): Promise<void> {
  await conn.execAsync(`INSERT INTO temp.edited SELECT p.id, l.id FROM ${PEER}.completed_sessions p
    JOIN main.completed_sessions l ON l.uuid = p.uuid
    WHERE ${editedLater("setsEditedAt", (schema, alias) => setsCanon(schema, alias, canon.sets))}`);
}

/** `p` (the other device's session) edited a stamp later than `l`, or at the same second with more. */
function editedLater(column: string, content: (schema: string, alias: string) => string): string {
  return `(ifnull(p.${column}, 0) > ifnull(l.${column}, 0)
    OR (p.${column} IS NOT NULL AND p.${column} = l.${column}
        AND ${content(PEER, "p")} > ${content("main", "l")}))`;
}

/**
 * Sessions both hold whose sets the other device corrected later (`setsEditedAt`, 0072): its sets
 * replace this one's, the stamp copied as is so the next comparison finds nothing, and its sets are
 * queued in `sess_map` to be copied with the new sessions' (this one's are deleted). The records
 * stay this device's: the other's were decided against its own journal, and a verdict this device
 * re-decided on another movement of the session would be lost; `mergePeer` decides them again.
 * The rest of the row stays (the XP has its own rule, `takeLargerXp`). Two corrections stamped in
 * the same second go to the larger sets text (`setsCanon`), on both devices. Returns the movements
 * whose figures moved, whose records `mergePeer` decides again after the commit.
 */
async function takeEditedSets(conn: IsolatedConnection): Promise<MovedMovement[]> {
  if ((await count(conn, "SELECT 1 FROM temp.edited")) === 0) return [];
  // The sets one side has and the other does not, in this device's ids: only those movements, and
  // only between their two figures, can have moved a record.
  const here = `SELECT l.sessionId AS sessionId, l.exerciseId AS exerciseId, l.roundIndex AS r,
      l.sortOrder AS o, l.resultValue AS v
    FROM main.completed_exercises l WHERE l.sessionId IN (SELECT local FROM temp.edited)`;
  const there = `SELECT e.local AS sessionId, m.local AS exerciseId, p.roundIndex AS r,
      p.sortOrder AS o, p.resultValue AS v
    FROM ${PEER}.completed_exercises p
    JOIN temp.edited e ON e.peer = p.sessionId JOIN temp.ex_map m ON m.peer = p.exerciseId`;
  const moved = await conn.getAllAsync<MovedMovement>(`SELECT sessionId, exerciseId,
      min(v) AS low, max(v) AS high
    FROM (SELECT * FROM (${here} EXCEPT ${there}) UNION ALL SELECT * FROM (${there} EXCEPT ${here}))
    GROUP BY sessionId, exerciseId`);
  await conn.execAsync(`UPDATE main.completed_sessions SET setsEditedAt =
    (SELECT p.setsEditedAt FROM ${PEER}.completed_sessions p WHERE p.uuid = main.completed_sessions.uuid)
    WHERE id IN (SELECT local FROM temp.edited)`);
  await conn.execAsync(
    "DELETE FROM main.completed_exercises WHERE sessionId IN (SELECT local FROM temp.edited)",
  );
  await conn.execAsync("INSERT INTO temp.sess_map SELECT peer, local FROM temp.edited");
  return moved;
}

/**
 * Sessions both hold whose feedback the other device changed later (`feedbackEditedAt`, 0072): the
 * feedback and its stamp, nothing else, so a chip tapped there never carries that device's older
 * sets over a correction made here. Returns how many.
 */
async function takeEditedFeedback(conn: IsolatedConnection): Promise<number> {
  const later = `SELECT l.id FROM ${PEER}.completed_sessions p
    JOIN main.completed_sessions l ON l.uuid = p.uuid
    WHERE ${editedLater("feedbackEditedAt", (_schema, alias) => `ifnull(${alias}.feedback, '')`)}`;
  const taken = await count(conn, later);
  if (taken > 0) {
    await conn.execAsync(`UPDATE main.completed_sessions SET (feedback, feedbackEditedAt) =
      (SELECT p.feedback, p.feedbackEditedAt FROM ${PEER}.completed_sessions p
        WHERE p.uuid = main.completed_sessions.uuid)
      WHERE id IN (${later})`);
  }
  return taken;
}

/**
 * Sessions both hold whose RPE the other device changed later (`rpeEditedAt`, 0092): the
 * rating and its stamp, nothing else, so a number tapped there never carries that device's older
 * sets over a correction made here. Same stamp rule as the feedback.
 */
async function takeEditedRpe(conn: IsolatedConnection): Promise<number> {
  const later = `SELECT l.id FROM ${PEER}.completed_sessions p
    JOIN main.completed_sessions l ON l.uuid = p.uuid
    WHERE ${editedLater("rpeEditedAt", (_schema, alias) => `ifnull(${alias}.rpe, 0)`)}`;
  const taken = await count(conn, later);
  if (taken > 0) {
    await conn.execAsync(`UPDATE main.completed_sessions SET (rpe, rpeEditedAt) =
      (SELECT p.rpe, p.rpeEditedAt FROM ${PEER}.completed_sessions p
        WHERE p.uuid = main.completed_sessions.uuid)
      WHERE id IN (${later})`);
  }
  return taken;
}

/**
 * Sessions both hold whose note the other device wrote later (`notesEditedAt`, 0075): the note and
 * its stamp, nothing else, so a note typed there never carries that device's older sets or
 * feedback. Same stamp rule as the feedback. Returns how many.
 */
async function takeEditedNotes(conn: IsolatedConnection): Promise<number> {
  const later = `SELECT l.id FROM ${PEER}.completed_sessions p
    JOIN main.completed_sessions l ON l.uuid = p.uuid
    WHERE ${editedLater("notesEditedAt", (_schema, alias) => `ifnull(${alias}.notes, '')`)}`;
  const taken = await count(conn, later);
  if (taken > 0) {
    await conn.execAsync(`UPDATE main.completed_sessions SET (notes, notesEditedAt) =
      (SELECT p.notes, p.notesEditedAt FROM ${PEER}.completed_sessions p
        WHERE p.uuid = main.completed_sessions.uuid)
      WHERE id IN (${later})`);
  }
  return taken;
}

/**
 * Sessions both hold whose typed part the other device changed later (`byHandEditedAt`, 0078): a
 * session written down corrected there, or the distance of an outing typed or taken back. The
 * typed fields and the stamp, nothing else, on the text `handCanon` also feeds the fingerprint, so
 * the two agree on what counts as news. The XP is not among them (`takeLargerXp` alone).
 */
async function takeEditedHand(conn: IsolatedConnection): Promise<number> {
  const later = `SELECT l.id FROM ${PEER}.completed_sessions p
    JOIN main.completed_sessions l ON l.uuid = p.uuid
    WHERE ${editedLater("byHandEditedAt", (_schema, alias) => handCanon(alias))}`;
  const taken = await count(conn, later);
  if (taken > 0) {
    await conn.execAsync(`UPDATE main.completed_sessions SET
      (performedAt, durationSeconds, outing, leaguesM, label, byHand, tzOffsetMin, byHandEditedAt) =
      (SELECT p.performedAt, p.durationSeconds, p.outing, p.leaguesM, p.label, p.byHand,
              p.tzOffsetMin, p.byHandEditedAt
        FROM ${PEER}.completed_sessions p WHERE p.uuid = main.completed_sessions.uuid)
      WHERE id IN (${later})`);
  }
  return taken;
}

/** Photos by uuid, copied as they are (never re-encoded). Returns how many were taken. */
async function mergePhotos(conn: IsolatedConnection): Promise<number> {
  const theirs = photosWon(PEER, "main", "SELECT uuid FROM main.deleted_sessions");
  const taken = await count(conn, theirs);
  if (taken > 0) {
    // The outer SELECT carries the WHERE: without one SQLite reads `ON` of the conflict clause as
    // a join constraint (same trap as `deleted_content` above).
    await conn.execAsync(`INSERT INTO main.session_photos
        (uuid, sessionUuid, sortOrder, image, updatedAt, deletedAt)
      SELECT uuid, sessionUuid, sortOrder, image, updatedAt, deletedAt FROM (${theirs}) WHERE true
      ON CONFLICT(uuid) DO UPDATE SET sortOrder = excluded.sortOrder, image = excluded.image,
        updatedAt = excluded.updatedAt, deletedAt = excluded.deletedAt`);
  }
  return taken;
}

/**
 * Sessions both hold where the other device has more XP (a bonus added after the copy, 0073 on):
 * the larger wins and XP that was earned is never taken away. No stamp: a maximum is commutative
 * and idempotent, so both devices reach the same value in any order, and both writers keep it under
 * `MAX_SESSION_XP`. Returns how many it raised.
 */
async function takeLargerXp(conn: IsolatedConnection): Promise<number> {
  const larger = `SELECT l.id FROM ${PEER}.completed_sessions p
    JOIN main.completed_sessions l ON l.uuid = p.uuid WHERE p.xpEarned > l.xpEarned`;
  const raised = await count(conn, larger);
  if (raised > 0) {
    await conn.execAsync(`UPDATE main.completed_sessions SET xpEarned =
      (SELECT p.xpEarned FROM ${PEER}.completed_sessions p WHERE p.uuid = main.completed_sessions.uuid)
      WHERE id IN (${larger})`);
  }
  return raised;
}

/**
 * Hero-made rows of `exercises` or `quests`: Admin rows mapped by their seed name (every one must
 * exist here, or this build and that one do not hold the same content, and nothing is merged);
 * hero rows matched by uuid, else by name when one side has none (`localHeroRow`), the newer
 * written over the older with its children replaced, the unmatched inserted. Returns how many hero
 * rows it wrote.
 */
async function mergeAuthored(
  conn: IsolatedConnection,
  spec: AuthoredSpec,
  canon: CanonicalColumns,
): Promise<number> {
  const { table, owner, map } = spec;
  await conn.execAsync(`INSERT INTO temp.${map} SELECT p.id,
      (SELECT min(l.id) FROM main.${table} l WHERE l.${owner} = 'Admin' AND l.${spec.admin} = p.${spec.admin})
    FROM ${PEER}.${table} p WHERE p.${owner} = 'Admin'`);
  const missing = await count(conn, `SELECT 1 FROM temp.${map} WHERE local IS NULL`);
  if (missing > 0)
    throw new Error(`Merge: ${missing} ${table} of the other build are unknown here`);

  const { cols, values } = await authoredColumns(conn, spec);
  const heroRows = await conn.getAllAsync<HeroRow>(
    `SELECT p.id, p.uuid, ${spec.hero} AS name, p.updatedAt AS at,
        (SELECT deletedAt FROM main.deleted_content d WHERE d.uuid = p.uuid) AS gone
      FROM ${PEER}.${table} p WHERE p.${owner} = 'hero'`,
  );
  let written = 0;
  for (const row of heroRows) {
    const local = await localHeroRow(conn, spec, row);
    let id = local?.id ?? null;
    if (isDead(row, local)) {
      await mapKeptDead(conn, spec, row.id, id);
      continue;
    }
    const theirs = id === null || (await takesPeer(conn, spec, canon, row, id, local));
    written += await bringQuestsNamedBy(conn, spec, row.id, theirs);
    if (id === null) {
      id = await insertPeerRow(conn, spec, cols, values, row.id);
    } else if (theirs) {
      await conn.execAsync(`UPDATE main.${table} SET (${columnList(cols)}) =
        (SELECT ${values} FROM ${PEER}.${table} p WHERE p.id = ${row.id}) WHERE id = ${id}`);
    }
    // A row still unnamed after the match takes the other device's uuid, so the two devices name
    // it alike and the next comparison finds nothing to take. Not a fresh one when that side has
    // none either (raw SQL): this device alone would then name it, and the two would disagree.
    if (row.uuid !== null) {
      await conn.execAsync(
        `UPDATE main.${table} SET uuid = ${sqlString(row.uuid)} WHERE id = ${id} AND uuid IS NULL`,
      );
    }
    await conn.execAsync(`INSERT INTO temp.${map} VALUES (${row.id}, ${id})`);
    if (!theirs) continue;
    await conn.execAsync(`INSERT INTO temp.written VALUES (${sqlString(table)}, ${id})`);
    written += await replaceChildren(conn, spec.children, row.id, id);
    written++;
  }
  return written;
}

/**
 * The hero's bosses (0079), by uuid: a row only the other device has is copied, one both have takes
 * the later `updatedAt` (a same-second tie goes to the larger content, as everywhere), one a
 * tombstone kills and nobody edited since is left out. Nothing names a boss by id (an adventure
 * carries its uuid, copied verbatim), so there is no map and nothing to translate. Returns how many
 * rows it wrote.
 */
/** By id, the later stamp, and a tie as `compareWithPeer` settles it. A dead pair stays dead. */
async function mergePairs(conn: IsolatedConnection): Promise<number> {
  const won = `SELECT p.id FROM ${PEER}.pairs p LEFT JOIN main.pairs l ON l.id = p.id
    WHERE (l.id IS NULL OR p.updatedAt > l.updatedAt
           OR (p.updatedAt = l.updatedAt AND ${pairCanon("p")} > ${pairCanon("l")}))
      AND NOT EXISTS (SELECT 1 FROM main.deleted_content d WHERE d.uuid = p.id AND d.deletedAt >= p.updatedAt)`;
  const written = await count(conn, won);
  await conn.execAsync(
    `INSERT OR REPLACE INTO main.pairs SELECT * FROM ${PEER}.pairs WHERE id IN (${won})`,
  );
  return written;
}

/**
 * What companions said of each week (0085), by pair and week: their later envelope wins, as
 * `mergeWeek` decides it (the larger stamp; on a tie the larger goal, pause and days), and the
 * earlier `fallenAt`, so a boss one device saw fall stays fallen on both. A row is never removed.
 * A pair unlinked on either device takes its companion's words with it (`honourTombstones`).
 *
 * shortcut: a tie compares `days` as JSON text, which orders "[1," before "[10,". Days hold 0 or 1
 * (one hit a day), so it only matters against a build that sends counts.
 */
async function mergeDuoWeeks(conn: IsolatedConnection): Promise<number> {
  if ((await count(conn, `SELECT 1 FROM ${PEER}.sqlite_master WHERE name = 'duo_weeks'`)) === 0) {
    return 0;
  }
  const theirsWin = (p: string, l: string) =>
    `(ifnull(${p}.stamp, -1) > ifnull(${l}.stamp, -1) OR (${p}.stamp = ${l}.stamp
      AND (${p}.goal, ${p}.paused, ${p}.days) > (${l}.goal, ${l}.paused, ${l}.days)))`;
  const written = await count(
    conn,
    `SELECT 1 FROM ${PEER}.duo_weeks p LEFT JOIN main.duo_weeks l
       ON l.pairId = p.pairId AND l.isoYear = p.isoYear AND l.isoWeek = p.isoWeek
     WHERE l.pairId IS NULL OR ${theirsWin("p", "l")}
       OR (p.fallenAt IS NOT NULL AND (l.fallenAt IS NULL OR p.fallenAt < l.fallenAt))`,
  );
  const won = theirsWin("excluded", "duo_weeks");
  await conn.execAsync(`INSERT INTO main.duo_weeks
      (pairId, isoYear, isoWeek, stamp, goal, paused, days, fallenAt)
    SELECT pairId, isoYear, isoWeek, stamp, goal, paused, days, fallenAt FROM ${PEER}.duo_weeks WHERE true
    ON CONFLICT(pairId, isoYear, isoWeek) DO UPDATE SET
      stamp = CASE WHEN ${won} THEN excluded.stamp ELSE stamp END,
      goal = CASE WHEN ${won} THEN excluded.goal ELSE goal END,
      paused = CASE WHEN ${won} THEN excluded.paused ELSE paused END,
      days = CASE WHEN ${won} THEN excluded.days ELSE days END,
      fallenAt = CASE WHEN fallenAt IS NULL THEN excluded.fallenAt
                      WHEN excluded.fallenAt IS NULL THEN fallenAt
                      ELSE min(fallenAt, excluded.fallenAt) END`);
  return written;
}

async function mergeBosses(conn: IsolatedConnection, canon: CanonicalColumns): Promise<number> {
  const cols = await columnsOf(conn, "hero_bosses", ["id"]);
  const rows = await conn.getAllAsync<HeroRow>(
    `SELECT p.id, p.uuid, '' AS name, p.updatedAt AS at,
        (SELECT deletedAt FROM main.deleted_content d WHERE d.uuid = p.uuid) AS gone
      FROM ${PEER}.hero_bosses p`,
  );
  let written = 0;
  for (const row of rows) {
    const local = await conn.getFirstAsync<{ id: number; at: number | null }>(
      `SELECT id, updatedAt AS at FROM main.hero_bosses WHERE uuid = ${sqlString(row.uuid ?? "")}`,
    );
    // A dead boss an adventure here ends on (the other device's, merged above) comes back, as a
    // named quest does (`bringNamedQuests`): the tombstone stays and `honourTombstones` keeps it while
    // that adventure is active (a retired one would only bring it back to be removed again).
    const named =
      (await count(
        conn,
        `SELECT 1 FROM main.adventures WHERE isActive = 1 AND heroBossUuid = ${sqlString(row.uuid ?? "")}`,
      )) > 0;
    if (isDead(row, local) && !named) continue;
    if (!local) {
      await conn.execAsync(`INSERT INTO main.hero_bosses (${columnList(cols)})
        SELECT ${selectList(cols, "p")} FROM ${PEER}.hero_bosses p WHERE p.id = ${row.id}`);
      written++;
      continue;
    }
    const [theirs, ours] = [row.at ?? 0, local.at ?? 0];
    const takes =
      theirs !== ours
        ? theirs > ours
        : (
            await conn.getFirstAsync<{ r: number | null }>(
              `SELECT ${canonical(PEER, "hero_bosses", "p", canon.heroBosses)} > ${canonical("main", "hero_bosses", "l", canon.heroBosses)} AS r
                FROM ${PEER}.hero_bosses p, main.hero_bosses l WHERE p.id = ${row.id} AND l.id = ${local.id}`,
            )
          )?.r === 1;
    if (!takes) continue;
    await conn.execAsync(`UPDATE main.hero_bosses SET (${columnList(cols)}) =
      (SELECT ${selectList(cols, "p")} FROM ${PEER}.hero_bosses p WHERE p.id = ${row.id}) WHERE id = ${local.id}`);
    written++;
  }
  return written;
}

/**
 * Deleted on one device and not edited since, on either: the row is not brought back. A newer copy
 * on either side outlives the deletion, and goes the ordinary way.
 */
function isDead(row: HeroRow, local: { at: number | null } | null): boolean {
  return row.gone !== null && row.gone >= (row.at ?? 0) && row.gone >= (local?.at ?? 0);
}

/**
 * A quest never enters `quest_map`, so the other device's sessions of it arrive with no quest instead
 * of recreating it. A movement with a local copy is mapped (`honourTombstones` decides after the
 * commit); one without is only inserted if something that lands here names it (`resurrect`).
 */
async function mapKeptDead(
  conn: IsolatedConnection,
  spec: AuthoredSpec,
  peerId: number,
  localId: number | null,
): Promise<void> {
  if (spec.table !== "exercises" || localId === null) return;
  await conn.execAsync(`INSERT INTO temp.${spec.map} VALUES (${peerId}, ${localId})`);
}

/**
 * Whether the other device's copy replaces this one's: it is dated later, or the dates are equal
 * and its content is the larger text, on both devices (`canonical`), so a same-second edit
 * converges instead of staying on the phone that made it.
 */
async function takesPeer(
  conn: IsolatedConnection,
  spec: AuthoredSpec,
  canon: CanonicalColumns,
  row: HeroRow,
  localId: number,
  local: { at: number | null } | null,
): Promise<boolean> {
  const [theirs, ours] = [row.at ?? 0, local?.at ?? 0];
  if (theirs !== ours) return theirs > ours;
  // Compared by SQLite, as the comparison in backup.ts does: its BINARY order (UTF-8 bytes) is not
  // the order of JS strings (UTF-16 units), and two devices must read one order.
  const table = spec.table as "exercises" | "quests" | "adventures";
  const r = await conn.getFirstAsync<{ r: number | null }>(
    `SELECT ${canonical(PEER, table, "p", canon[table])} > ${canonical("main", table, "l", canon[table])} AS r
      FROM ${PEER}.${table} p, main.${table} l WHERE p.id = ${row.id} AND l.id = ${localId}`,
  );
  return r?.r === 1;
}

async function authoredColumns(conn: IsolatedConnection, spec: AuthoredSpec) {
  const cols = await columnsOf(conn, spec.table, ["id"]);
  const values = selectList(cols, "p", {
    ...Object.fromEntries((spec.deferred ?? []).map((column) => [column, "NULL"])),
    // A quest this device no longer has, nor does the other (a retired adventure may lose one),
    // is written as 0 (see `mergePeer`): it names no row, and the run guard makes the adventure
    // unplayable until the hero repairs it, as on the device that deleted the quest.
    ...Object.fromEntries(
      Object.entries(spec.remap ?? {}).map(([column, map]) => [
        column,
        `ifnull((SELECT local FROM temp.${map} WHERE peer = p."${column}"), 0)`,
      ]),
    ),
  });
  return { cols, values };
}

/** The other device's row copied in as a new one: this device's id for it. */
async function insertPeerRow(
  conn: IsolatedConnection,
  spec: AuthoredSpec,
  cols: string[],
  values: string,
  peerId: number,
): Promise<number> {
  await conn.execAsync(`INSERT INTO main.${spec.table} (${columnList(cols)})
    SELECT ${values} FROM ${PEER}.${spec.table} p WHERE p.id = ${peerId}`);
  return Number((await conn.getFirstAsync<{ id: number }>("SELECT last_insert_rowid() AS id"))?.id);
}

/**
 * Movements of the other device that were skipped as deleted but that rows landing here name (its
 * sets, its quest slots): a movement is only deleted when unused, and the other device may have used
 * it since. They are inserted after all, mapped and written, and `honourTombstones` keeps them
 * (in use). Without this the "names rows this device lacks" check would roll the merge back on every
 * sync. `named` selects the other device's exercise ids. Returns how many it brought in.
 */
async function resurrect(conn: IsolatedConnection, named: string): Promise<number> {
  const rows = await conn.getAllAsync<{ id: number }>(
    `SELECT id FROM ${PEER}.exercises WHERE creator = 'hero' AND id IN (${named})
      AND id NOT IN (SELECT peer FROM temp.ex_map)`,
  );
  if (rows.length === 0) return 0;
  const { cols, values } = await authoredColumns(conn, EXERCISES);
  for (const { id: peerId } of rows) {
    const id = await insertPeerRow(conn, EXERCISES, cols, values, peerId);
    await conn.execAsync(`INSERT INTO temp.ex_map VALUES (${peerId}, ${id})`);
    await conn.execAsync(`INSERT INTO temp.written VALUES ('exercises', ${id})`);
    await replaceChildren(conn, EXERCISES.children, peerId, id);
  }
  return rows.length;
}

/** The quests an incoming adventure names, before the row that names them is written. */
async function bringQuestsNamedBy(
  conn: IsolatedConnection,
  spec: AuthoredSpec,
  peerId: number,
  theirs: boolean,
): Promise<number> {
  if (!(theirs && spec.remap?.questId)) return 0;
  return await bringNamedQuests(
    conn,
    `SELECT questId FROM ${PEER}.${spec.table} WHERE id = ${peerId}
     UNION SELECT questId FROM ${PEER}.${spec.children.table} WHERE ${spec.children.key} = ${peerId}`,
  );
}

/**
 * The twin of `resurrect` for quests: hero quests of the other device that an incoming adventure
 * names but that were skipped as deleted. A quest deleted here is only deleted when no adventure
 * names it, and the other device may have written one since. It is mapped to this device's copy
 * when one is still here (a dead copy kept in use), else inserted after all with its slots, and
 * `honourTombstones` keeps it while an active adventure or run names it. The tombstone stays: the
 * quest is dead but in use on both devices, as a movement is. `named` selects the other device's
 * quest ids. Returns how many it inserted.
 */
async function bringNamedQuests(conn: IsolatedConnection, named: string): Promise<number> {
  const rows = await conn.getAllAsync<{ id: number; uuid: string | null }>(
    `SELECT id, uuid FROM ${PEER}.quests WHERE author = 'hero' AND id IN (${named})
      AND id NOT IN (SELECT peer FROM temp.quest_map)`,
  );
  if (rows.length === 0) return 0;
  const { cols, values } = await authoredColumns(conn, QUESTS);
  let brought = 0;
  for (const { id: peerId, uuid } of rows) {
    const kept =
      uuid === null
        ? null
        : await conn.getFirstAsync<{ id: number | null }>(
            `SELECT min(id) AS id FROM main.quests WHERE author = 'hero' AND uuid = ${sqlString(uuid)}`,
          );
    if (kept?.id != null) {
      await conn.execAsync(`INSERT INTO temp.quest_map VALUES (${peerId}, ${kept.id})`);
      continue;
    }
    const id = await insertPeerRow(conn, QUESTS, cols, values, peerId);
    await conn.execAsync(`INSERT INTO temp.quest_map VALUES (${peerId}, ${id})`);
    await conn.execAsync(`INSERT INTO temp.written VALUES ('quests', ${id})`);
    await replaceChildren(conn, QUESTS.children, peerId, id);
    brought++;
  }
  return brought;
}

type HeroRow = {
  id: number;
  uuid: string | null;
  name: string;
  at: number | null;
  /** When this device's union of tombstones says the row was deleted, if it was. */
  gone: number | null;
};

/**
 * The local row a hero row of the other device is, if any: the one with its uuid, else, only when
 * one of the two has no uuid, one with its name.
 *
 * Two rows that both have a uuid and differ are two quests, whatever they are called: an outing
 * filed as a quest on each phone copies the same seed title onto two different rows, and a match
 * by name would write one over the other, its slots and its sessions' quest with it. Since 0066
 * every hero row is named, so the name only speaks for a row written without one (raw SQL, a
 * dev seed), and then the named side's uuid is adopted (`mergeAuthored`).
 *
 * A local row whose uuid the other device holds is never taken by name either: the copy that
 * follows would give it a second row's uuid, and the UNIQUE index would roll the whole merge back
 * on every sync.
 */
async function localHeroRow(
  conn: IsolatedConnection,
  spec: { table: string; owner: string; hero: string },
  row: HeroRow,
): Promise<{ id: number | null; at: number | null } | null> {
  const { table, owner } = spec;
  if (row.uuid !== null) {
    const byUuid = await conn.getFirstAsync<{ id: number | null; at: number | null }>(
      `SELECT min(id) AS id, updatedAt AS at FROM main.${table}
        WHERE ${owner} = 'hero' AND uuid = ${sqlString(row.uuid)}`,
    );
    if (byUuid?.id != null) return byUuid;
  }
  const unnamed =
    row.uuid === null
      ? `(uuid IS NULL OR uuid NOT IN (SELECT uuid FROM ${PEER}.${table} WHERE uuid IS NOT NULL))`
      : "uuid IS NULL";
  return conn.getFirstAsync<{ id: number | null; at: number | null }>(
    `SELECT min(id) AS id, updatedAt AS at FROM main.${table}
      WHERE ${owner} = 'hero' AND ${spec.hero} = ${sqlString(row.name)} AND ${unnamed}`,
  );
}

async function replaceChildren(
  conn: IsolatedConnection,
  children: { table: string; key: string; remap?: Record<string, string> },
  peerId: number,
  localId: number,
): Promise<number> {
  const { table, key } = children;
  let resurrected = 0;
  const cols = await columnsOf(conn, table, ["id"]);
  const replaced: Record<string, string> = { [key]: String(localId) };
  for (const [column, map] of Object.entries(children.remap ?? {})) {
    if (column === "exerciseId") {
      resurrected += await resurrect(
        conn,
        `SELECT exerciseId FROM ${PEER}.${table} WHERE ${key} = ${peerId}`,
      );
    }
    if (column === "questId") {
      resurrected += await bringNamedQuests(
        conn,
        `SELECT questId FROM ${PEER}.${table} WHERE ${key} = ${peerId}`,
      );
    }
    // A quest the other device itself lacks is not a failure to map (`questId = 0`, see `mergePeer`):
    // only a row it still has and this device cannot map is.
    const lacksIt = column === "questId" ? ` AND ${column} IN (SELECT id FROM ${PEER}.quests)` : "";
    const unmapped = await count(
      conn,
      `SELECT 1 FROM ${PEER}.${table} WHERE ${key} = ${peerId} AND ${column} NOT IN (SELECT peer FROM temp.${map})${lacksIt}`,
    );
    if (unmapped > 0) throw new Error(`Merge: ${table} of ${peerId} names rows this device lacks`);
    const local = `(SELECT local FROM temp.${map} WHERE peer = p.${column})`;
    replaced[column] = column === "questId" ? `ifnull(${local}, 0)` : local;
  }
  await conn.execAsync(`DELETE FROM main.${table} WHERE ${key} = ${localId}`);
  await conn.execAsync(`INSERT INTO main.${table} (${columnList(cols)})
    SELECT ${selectList(cols, "p", replaced)} FROM ${PEER}.${table} p WHERE p.${key} = ${peerId}`);
  return resurrected;
}

/** The exercise ids inside a merged session's `records_json`, rewritten to this device's. */
async function remapRecords(conn: IsolatedConnection): Promise<void> {
  const map = new Map(
    (
      await conn.getAllAsync<{ peer: number; local: number }>("SELECT peer, local FROM temp.ex_map")
    ).map((r) => [r.peer, r.local]),
  );
  const rows = await conn.getAllAsync<{ id: number; json: string }>(
    `SELECT id, records_json AS json FROM main.completed_sessions
      WHERE id IN (SELECT local FROM temp.sess_map) AND id NOT IN (SELECT local FROM temp.edited)
        AND records_json IS NOT NULL`,
  );
  for (const row of rows) {
    const records = parseRecords(row.json).map((r) =>
      r.e === undefined ? r : { ...r, e: map.get(r.e) ?? r.e },
    );
    await conn.execAsync(
      `UPDATE main.completed_sessions SET records_json = ${sqlString(JSON.stringify(records))} WHERE id = ${row.id}`,
    );
  }
}

/**
 * The other device's deletions, applied here after a merge: every local session named in
 * `deleted_sessions` goes through `deleteSession`, which refunds its boss damage and reopens its
 * campaign step, as a delete on this device would. Returns how many it removed.
 *
 * ponytail: `deleteSession` refuses a session whose campaign has moved past it ("locked"), and
 *           such a session stays; `compareWithPeer` then counts it on every sync, harmlessly (the
 *           merge changes nothing, so nothing reloads). A forced delete is the fix if it matters.
 */
export async function honourTombstones(): Promise<number> {
  const rows = await db.all<{ id: number }>(
    sql`SELECT id FROM completed_sessions WHERE uuid IN (SELECT uuid FROM deleted_sessions)`,
  );
  let removed = 0;
  for (const { id } of rows) {
    if ((await deleteSession(id)) === "deleted") removed++;
  }
  // Then hero quests and movements (0074), in that order: a removed session or quest frees a
  // movement. A copy edited after its deletion is newer and stays; so does a movement still in use
  // here, as a "locked" session does.
  const dead = (table: string, owner: string) =>
    sql.raw(`SELECT id FROM ${table} r WHERE ${owner} = 'hero' AND EXISTS
      (SELECT 1 FROM deleted_content d WHERE d.uuid = r.uuid AND d.deletedAt >= ifnull(r.updatedAt, 0))`);
  for (const { id } of await db.all<{ id: number }>(dead("quests", "author"))) {
    // Kept while an active adventure or a run names it, as a movement in use is (R32).
    if ((await adventuresUsingQuest(id)).length > 0) continue;
    await removeQuest(id);
    removed++;
  }
  // Then the bosses, once the adventures that named them are settled: kept while an active adventure
  // ends on one, as a quest in use is.
  for (const { id, uuid } of await db.all<{ id: number; uuid: string }>(
    sql.raw(`SELECT id, uuid FROM hero_bosses r WHERE EXISTS
      (SELECT 1 FROM deleted_content d WHERE d.uuid = r.uuid AND d.deletedAt >= ifnull(r.updatedAt, 0))`),
  )) {
    if ((await adventuresUsingBoss(uuid)).length > 0) continue;
    await db.delete(schema.heroBosses).where(eq(schema.heroBosses.id, id));
    removed++;
  }
  // A pair unlinked on the other device: its secret goes here too (nothing else names a pair).
  await withSecureDelete(async () => {
    await db.run(sql`DELETE FROM pairs WHERE EXISTS
      (SELECT 1 FROM deleted_content d WHERE d.uuid = pairs.id AND d.deletedAt >= pairs.updatedAt)`);
    // Its weeks stay for the count, without what the companion said (0085), as on this device.
    await db.run(
      sql.raw(`UPDATE duo_weeks SET ${COMPANION_WORDS_GONE} WHERE stamp IS NOT NULL
        AND pairId NOT IN (SELECT id FROM pairs) AND pairId IN (SELECT uuid FROM deleted_content)`),
    );
  });
  for (const { id } of await db.all<{ id: number }>(dead("exercises", "creator"))) {
    const usage = await getExerciseUsage(id);
    if (Object.values(usage).some((n) => n > 0)) continue;
    await removeExercise(id);
    removed++;
  }
  if (removed > 0) {
    invalidateQuestTemplates();
    invalidateExercisesCache();
  }
  return removed;
}

/**
 * Sessions this device keeps although a tombstone names them: the other device deleted them and
 * `honourTombstones` was refused. Nothing is lost; the sync sheet says how many.
 */
export async function keptSessions(): Promise<number> {
  const rows = await db.all<{ n: number }>(
    sql`SELECT count(*) AS n FROM completed_sessions WHERE uuid IN (SELECT uuid FROM deleted_sessions)`,
  );
  return Number(rows[0]?.n ?? 0);
}
