import { differenceInCalendarDays, startOfWeek, subWeeks } from "date-fns";
import { and, asc, count, countDistinct, desc, eq, gt, gte, lt, ne, sql, sum } from "drizzle-orm";
import type { SQLiteColumn } from "drizzle-orm/sqlite-core";
import { TRIVIAL_SESSION_SECONDS } from "@/constants/sessionFloor";
import { reportError } from "@/src/reportError";
import { db, schema, type TransactionTx, transactionOrFallback } from "./client";
import type { Exercise } from "./exercises";
import { isMuscleCode } from "./muscles";
import { getDeviceId } from "./preferences";
import { clearCached, setCached } from "./queryCache";
import type {
  DifficultyCode,
  ExerciseStyle,
  FeedbackCode,
  Locomotion,
  MuscleCode,
  QuestTargetType,
  StopReason,
} from "./schema";
import { uuidv7 } from "./uuid";
import { repEquivalentSql } from "./workUnits";
import { MAX_SESSION_XP } from "./xp";

const { completedExercises, completedQuest, exerciseMuscles, exercises, quests } = schema;

export type CompletedExerciseInput = {
  exerciseId: number;
  roundIndex?: number;
  sortOrder: number;

  result: { type: QuestTargetType; value: number };
  target?: { type: QuestTargetType; value: number };
  /**
   * What the app prescribed for this set before the hero touched the stepper (`0070`), in the
   * target's unit. Absent when nothing was prescribed (an outing) or on a caller that predates
   * it; rung credit, crit odds and the damage cap then fall back to `target`.
   */
  prescribed?: number;
  /**
   * The round (0-based) in which the hero first swapped this movement into the slot. In memory
   * only, for `ladderNeutralSets`: such a movement is due from that round, not from round one.
   * Absent on a movement the quest handed over.
   */
  swappedIn?: number;

  notes?: string;
  performedAt?: Date;

  /**
   * What this set cost, captured when it was done. In memory only — there is no column, and
   * `createCompletedSession` ignores it.
   *
   * XP prices a set by the movement's tempo and difficulty, and `toXpSets` used to re-read those
   * off the quest slot at save time. That is fine until a slot can change mid-session: swapping to
   * a `hard` movement on the last round would re-price every set already logged, inflating the
   * whole workout. The price belongs to the moment, like `target` beside it.
   */
  pricing?: {
    secondsPerRep: number;
    difficulty: DifficultyCode;
    style: ExerciseStyle;
    /**
     * Both sides were worked and are paid (`0068`, `perSideSet`). False on a per-side hold
     * stopped before its second side; absent on sets from before the column, which were one side.
     */
    perSide?: boolean;
  };
};

export type CompletedSessionInput = {
  /**
   * The name this session already had before it was saved.
   *
   * Minted at `startSession` rather than here, because an expedition writes its GPS points while
   * it is still running and needs something to key them on long before a row exists. Omitted, a
   * uuid is minted below as it always was — every caller that does not track a live session is
   * unchanged.
   */
  uuid?: string;
  /**
   * Ground this session credited, in metres, from the reducer rather than from a raw sum of
   * fixes. Omitted by every caller that is not an outing.
   */
  leaguesM?: number | null;
  /**
   * Moving seconds this outing credited, from the same reading as `leaguesM`. Omitted by every
   * caller that is not an outing.
   */
  movingSeconds?: number | null;
  /** Gap seconds this GPS outing was paid (`0089`, R-02). Omitted by every caller that is not an outing. */
  untracedSeconds?: number | null;
  /** Metres climbed, from the same reading as `leaguesM` (`0052`). Omitted by a workout. */
  ascentM?: number | null;
  /**
   * Which kind of session this was (`0049`). Undefined and null both mean a workout, which is
   * what the column says and what every caller that is not an outing leaves it at.
   *
   * The one rule that decides it is `isOutingQuest` (`db/expeditions.ts`), the strict one, read
   * by the caller because only the caller still has the quest. Every aggregate that means
   * *training* filters on the column rather than joining back to the movements.
   */
  outing?: Locomotion | null;
  questId?: number | null;
  /**
   * The hero's word, not Bati's measure (`0078`): `'session'` is a session written down, which has
   * no exercises. Only `db/handEntries.ts` passes it.
   */
  byHand?: "session" | "distance" | null;
  /** The name a session written down was given ("gym"). */
  label?: string | null;
  userLevel?: DifficultyCode;
  durationSeconds?: number | null;
  xpEarned?: number;
  notes?: string;
  feedback?: FeedbackCode | null;
  /** The session's effort, 1-10 (`0092`), when the hero rated it at save time. */
  rpe?: number | null;
  performedAt?: Date;
  /** The quest's round count, so a final round skipped whole is seen as one (`ladderNeutralSets`). */
  rounds?: number;
  /** The quest ran with a round off (`lightenRounds`): only then is a light-week session neutral (D-52). */
  lightened?: boolean;
  /** Absent on a normal end. Only `countsForPlay` reads it back (`0083`). */
  stopReason?: StopReason | null;

  exercises: CompletedExerciseInput[];
};

export type CompletedExercise = {
  id: number;
  roundIndex: number;
  sortOrder: number;
  result: { type: QuestTargetType; value: number };
  /** Sides the result was done on (`0069`): 2 for a per-side set that worked both. */
  sides: number;
  target?: { type: QuestTargetType; value: number };
  notes: string;
  performedAt: Date;
  exercise: Exercise;
};

export type CompletedSession = {
  id: number;
  /**
   * The name this session was given at `startSession`, and the key its GPS points are written
   * under — `gps_points.session_id` is this string, not the integer `id`. Null for every row
   * logged before 0038 backfilled the column.
   */
  uuid: string | null;
  questId: number | null;
  userLevel: DifficultyCode;
  durationSeconds: number | null;
  xpEarned: number;
  notes: string;
  feedback: FeedbackCode | null;
  /** The session's effort, 1-10 (`0092`). Null when the hero never rated it. */
  rpe: number | null;
  performedAt: Date;
  /**
   * The three an outing is made of, on the same row as everything above and left out of this
   * query until 2026-09-11: the detail screen showed a walk as a dumbbell exercise that lasted
   * 45 minutes, with no ground and no route, because it never learned outings exist. The history
   * list has always selected them.
   */
  leaguesM: number | null;
  movingSeconds: number | null;
  /** Gap seconds the day paid (`0089`, R-02); null when none or not an outing. */
  untracedSeconds: number | null;
  ascentM: number | null;
  outing: Locomotion | null;
  /** Which part is the hero's word (`0078`): null when everything was measured. */
  byHand: "session" | "distance" | null;
  /** The name a session written down was given; null otherwise. */
  label: string | null;
  /**
   * Whether the session set a record, which is what the history row's badge reads. A row saved
   * before `0051` has the flag and not the detail (`getFallenRecords` returns nothing for it), so
   * a page or a shared card that only read the detail called a record session an ordinary one.
   */
  hasNewRecords: boolean;
  exercises: CompletedExercise[];
};

/**
 * Which sets the ladder must not judge, neither clean nor missed (`0070`), by index.
 *
 * Two cases. A target the hero lowered and did not reach at the prescribed value: a careful
 * evening is not a failure, and counting it as one made lowering a target cost a rung streak.
 * And a movement left mid-session, skipped or swapped away from: a skip writes no row, so one
 * clean round followed by "I couldn't" used to read as a clean session. Deduced from the rows
 * themselves, so it survives the OS killing the app between the skip and the save: a movement
 * in a slot is neutral when it lacks a row for any round it was due in, up to the session's
 * last.
 *
 * "Due" is the whole question. A movement the quest handed over was due from round one, so the
 * rounds it is missing before its first row are skips too: "I couldn't" in round one followed by
 * two clean rounds is not a clean session. A movement the hero swapped in mid-session is due
 * from the round it arrived in (`swappedIn`, the round itself and not the round of its first
 * row: swapped in during round one and skipped there, it was still due in round one). So a
 * replacement done on every round that remained counts as it always did, including one swapped
 * in after a skipped round. The rows alone cannot tell those cases apart, which is why the set
 * says when it came in.
 *
 * A movement swapped away from and back to is neutral too, with the one that stood in for it:
 * neither was done on every round it was due in. That is the rule as written ("a movement the
 * hero left"), not an accident of the counting.
 *
 * `rounds` is the quest's own count. Without it the last round is the last one that left a row,
 * and a hero who skipped every slot of the final round kept the credit of the rounds before.
 */
export function ladderNeutralSets(
  sets: readonly CompletedExerciseInput[],
  rounds?: number,
): boolean[] {
  const round = (set: CompletedExerciseInput) => Math.max(0, Math.floor(set.roundIndex ?? 0));
  const lastRound = Math.max(0, ...sets.map(round), Math.floor(rounds ?? 0) - 1);
  const key = (set: CompletedExerciseInput) => `${set.sortOrder}:${set.exerciseId}`;

  // Rows of a movement in a slot, and the round it was due from: the earliest any of its rows
  // names, and round one for a row that names none.
  const spans = new Map<string, { due: number; rows: number }>();
  for (const set of sets) {
    const span = spans.get(key(set));
    const due = Math.max(0, Math.floor(set.swappedIn ?? 0));
    spans.set(key(set), {
      due: span === undefined ? due : Math.min(span.due, due),
      rows: (span?.rows ?? 0) + 1,
    });
  }

  return sets.map((set) => {
    const span = spans.get(key(set));
    const left = span !== undefined && span.rows < lastRound - span.due + 1;
    const lowered =
      set.prescribed !== undefined &&
      set.target !== undefined &&
      set.target.value < set.prescribed &&
      set.result.value < set.prescribed;
    return left || lowered;
  });
}

function parseExerciseStyle(value: unknown): ExerciseStyle {
  return value === "strength" || value === "calisthenics" || value === "yoga" || value === "cardio"
    ? value
    : "strength";
}

/** A session written down has no exercises, and is the only kind that may. */
function requireExercises(input: CompletedSessionInput): void {
  if (input.exercises.length === 0 && input.byHand !== "session") {
    throw new Error("A completed session must have exercises");
  }
}

function handColumns(input: CompletedSessionInput) {
  return { byHand: input.byHand ?? null, label: input.label ?? null };
}

/** Neutral either way for the ladder; `lightWeekNeutral` only when the week is the whole reason. */
function neutralColumns(lightWeekSet: boolean, left: boolean) {
  return { ladderNeutral: lightWeekSet || left, lightWeekNeutral: lightWeekSet && !left };
}

function insertSets(tx: TransactionTx, rows: (typeof completedExercises.$inferInsert)[]) {
  return rows.length === 0 ? Promise.resolve() : tx.insert(completedExercises).values(rows);
}

export async function createCompletedSession(input: CompletedSessionInput): Promise<number> {
  requireExercises(input);

  // Read *before* the transaction, never inside it: on this install's first save `getDeviceId`
  // writes `user_preferences` through `db`, and reaching for `db` from inside an open
  // `db.transaction` is the nesting `serializeOnDatabase` warns about (db/client.ts) — the inner
  // call would wait on the queue entry that is waiting on it.
  //
  // And never a reason to fail: this is provenance nothing reads back, the column is nullable,
  // and NULL already means "unknown" for every row logged before 0038. A workout the hero cannot
  // re-enter must not be lost over the name of the phone that logged it.
  const originDevice = await getDeviceId().catch((e) => {
    reportError("session.originDevice", e);
    return null;
  });

  // Resolved once, then it names the row: `uuid` and `tzOffsetMin` both describe *this instant*,
  // and the schema's `$defaultFn` cannot see it — it would stamp the save instead. The session
  // starts before it is saved (stores/session.ts passes `startTime`), so those are different
  // clocks and different days, and 0038 backfilled the older half from `performedAt`.
  const performedAt = input.performedAt ?? new Date();

  // A lightened session played in a light week is neutral for every ladder reader (rung, M-03 +1,
  // cap series): the hero resumes where they were the day they accepted it. Any other quest is
  // judged normally (D-52). Read before the transaction, like the device id. Required on use:
  // lightWeek imports this file.
  const lightWeek = await (
    require("./lightWeek") as typeof import("./lightWeek")
  ).isLightWeekRunning(performedAt);

  return transactionOrFallback(async (tx) => {
    const inserted = await tx
      .insert(completedQuest)
      .values({
        questId: input.questId ?? null,
        userLevel: input.userLevel ?? "medium",
        durationSeconds: input.durationSeconds ?? null,
        xpEarned: Math.max(0, Math.round(input.xpEarned ?? 0)),
        notes: input.notes ?? "",
        feedback: input.feedback ?? null,
        rpe: input.rpe,
        performedAt,
        uuid: input.uuid ?? uuidv7(performedAt.getTime()),
        leaguesM: input.leaguesM ?? null,
        movingSeconds: input.movingSeconds ?? null,
        // Undefined leaves the column NULL, as for every caller that is not an outing.
        untracedSeconds: input.untracedSeconds,
        ascentM: input.ascentM ?? null,
        outing: input.outing ?? null,
        ...handColumns(input),
        stopReason: input.stopReason,
        tzOffsetMin: 0 - performedAt.getTimezoneOffset(),
        originDevice,
      })
      .returning({ id: completedQuest.id });

    let sessionId = inserted[0]?.id;

    // Fallback if RETURNING isn't available on some SQLite builds.
    if (sessionId == null) {
      const last = await tx
        .select({ id: completedQuest.id })
        .from(completedQuest)
        .orderBy(desc(completedQuest.id))
        .limit(1);
      sessionId = last[0]?.id;
    }

    if (sessionId == null) throw new Error("Failed to create completed session");

    const neutral = ladderNeutralSets(input.exercises, input.rounds);
    // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: Exercise data validation and transformation with multiple null checks
    const rowsToInsert = input.exercises.map((ex, index) => {
      const roundIndexRaw = ex.roundIndex;
      const sortOrderRaw = ex.sortOrder;
      const resultValueRaw = ex.result.value;
      const targetValueRaw = ex.target?.value;

      // SQLite CHECK constraints (see drizzle/0006_add_completed_history.sql):
      // roundIndex >= 0, sortOrder >= 0, resultValue > 0, and (targetValue is null OR > 0).
      const roundIndex =
        typeof roundIndexRaw === "number" && Number.isFinite(roundIndexRaw)
          ? Math.max(0, Math.floor(roundIndexRaw))
          : 0;
      const sortOrder =
        typeof sortOrderRaw === "number" && Number.isFinite(sortOrderRaw)
          ? Math.max(0, Math.floor(sortOrderRaw))
          : 0;
      const resultValue =
        typeof resultValueRaw === "number" && Number.isFinite(resultValueRaw)
          ? Math.max(1, Math.floor(resultValueRaw))
          : 1;
      const targetValue =
        targetValueRaw == null
          ? null
          : typeof targetValueRaw === "number" && Number.isFinite(targetValueRaw)
            ? Math.max(1, Math.floor(targetValueRaw))
            : null;

      return {
        sessionId,
        exerciseId: ex.exerciseId,
        roundIndex,
        sortOrder,
        resultType: ex.result.type,
        resultValue,
        // The figure is one side's; the work was both when both were done (`0069`).
        sides: ex.pricing?.perSide ? 2 : 1,
        targetType: ex.target?.type,
        targetValue,
        prescribedValue:
          typeof ex.prescribed === "number" && Number.isFinite(ex.prescribed)
            ? Math.max(1, Math.floor(ex.prescribed))
            : null,
        ...neutralColumns(lightWeek && input.lightened === true, neutral[index] === true),
        notes: ex.notes ?? "",
        performedAt: ex.performedAt ?? input.performedAt ?? new Date(),
      };
    });
    await insertSets(tx, rowsToInsert);

    // Hold targets are now derived from the journal (`generateTarget` reads the hero's longest
    // logged hold), so a cached quest detail goes stale the moment a session lands. Cheap to
    // drop: the cache exists to make a revisit paint instantly, and it refills on the next read.
    clearCached("quest:");

    return sessionId;
  });
}

/**
 * What the column holds, or nothing at all.
 *
 * A row written before `0051` has null here, and a hand-edited backup could hold anything: this
 * is a text column, so the parse is the trust boundary. A badge that cannot name its record is
 * the old behaviour and a fine one; a journal that throws on a malformed row is not.
 */
export function parseRecords(json: string | null): StoredRecord[] {
  if (!json) return [];
  try {
    const parsed: unknown = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is StoredRecord =>
        typeof entry === "object" &&
        entry !== null &&
        typeof (entry as StoredRecord).t === "string",
    );
  } catch {
    // Not reported: a row that predates the column or came from a mangled backup is not an
    // incident, and the screen has an honest answer for it.
    return [];
  }
}

/** One record a session set, in the shape the row stores (`0051`). */
export type StoredRecord = { t: string; e?: number };

/**
 * The flag, and what it stands for.
 *
 * `hasNewRecords` is what the list filters on and what an old row has. `recordsJson` is what lets
 * the badge say which record it broke instead of only that one was: the detail is known at save
 * time, by the function that found it, and was thrown away one line later.
 */
export async function markSessionWithNewRecords(
  sessionId: number,
  records: readonly StoredRecord[] = [],
): Promise<void> {
  await db
    .update(completedQuest)
    .set({
      hasNewRecords: 1,
      // Empty stays null rather than "[]": a caller that knows nothing and a session that set
      // nothing are the same absence, and the row reads the same either way.
      recordsJson: records.length > 0 ? JSON.stringify(records) : null,
    })
    .where(eq(completedQuest.id, sessionId));
}

/**
 * Add a flat bonus to a session's row. Total XP is SUM(xpEarned) over sessions, so bumping the
 * row is how an oath or Triumph bonus reaches the level with no extra state. Under the ceiling: the XP page says no session is
 * worth more than `MAX_SESSION_XP`, and the row is what the total and the journal read. Returns
 * the row's uuid, which is how the oath's weekly bonus remembers the session that carried it.
 */
export async function addBonusXpToSession(
  sessionId: number,
  bonusXp: number,
  tx: TransactionTx | typeof db = db,
): Promise<string | null> {
  const [row] = await tx
    .update(completedQuest)
    .set({ xpEarned: sql`min(${MAX_SESSION_XP}, ${completedQuest.xpEarned} + ${bonusXp})` })
    .where(eq(completedQuest.id, sessionId))
    .returning({ uuid: completedQuest.uuid });
  return row?.uuid ?? null;
}

export async function updateSessionFeedback(
  sessionId: number,
  feedback: FeedbackCode | null,
): Promise<void> {
  // Tapped after the save: the stamp is what lets sync carry it to a device that has the session.
  await db
    .update(completedQuest)
    .set({ feedback, feedbackEditedAt: nextEditStamp(completedQuest.feedbackEditedAt) })
    .where(eq(completedQuest.id, sessionId));
}

/**
 * Write or clear the session's RPE (`0092`), 1-10. Anything outside that is not a rating:
 * the writer refuses it rather than storing a number the rule (`rpeStep`) would read as one.
 * Tapped after the save like the feeling above, on its own stamp for the same reason.
 */
export async function updateSessionRpe(sessionId: number, rpe: number | null): Promise<void> {
  if (rpe !== null && (!Number.isInteger(rpe) || rpe < 1 || rpe > 10)) {
    throw new Error("RPE must be 1-10");
  }
  await db
    .update(completedQuest)
    .set({ rpe, rpeEditedAt: nextEditStamp(completedQuest.rpeEditedAt) })
    .where(eq(completedQuest.id, sessionId));
}

export const MAX_NOTE_CHARS = 500;

/** Write or clear the note of a saved session. Clearing is an edit too: it is stamped and travels. */
export async function updateSessionNotes(sessionId: number, notes: string): Promise<void> {
  const text = notes.trim();
  if (text.length > MAX_NOTE_CHARS) throw new Error("Note too long");
  await db
    .update(completedQuest)
    .set({ notes: text, notesEditedAt: nextEditStamp(completedQuest.notesEditedAt) })
    .where(eq(completedQuest.id, sessionId));
}

/**
 * The stamp of an edit to a saved session (`0072`): now, or one second past the stamp already
 * there when that is later. Sync keeps the later stamp and fingerprints their sum, so a stamp must
 * grow on every edit: one merged from a phone whose clock runs ahead, or two edits in one second,
 * would otherwise make a correction lose, or never be uploaded.
 */
export function nextEditStamp(column: SQLiteColumn) {
  return sql<Date>`max(unixepoch(), ifnull(${column}, 0) + 1)`;
}

/**
 * The run step after this one: the next real one, never `stepIndex + 1`, so a gap in the indexes
 * (a step a hero adventure lost) never ends a run early. Here and not in `adventures.ts`, which
 * reaches this file through `quests.ts` and would close a cycle.
 */
export async function nextRunStep(
  exec: typeof db | TransactionTx,
  runId: number,
  stepIndex: number,
): Promise<{ id: number; questId: number } | null> {
  const { adventureRunSteps } = schema;
  const [next] = await exec
    .select({ id: adventureRunSteps.id, questId: adventureRunSteps.questId })
    .from(adventureRunSteps)
    .where(and(eq(adventureRunSteps.runId, runId), gt(adventureRunSteps.stepIndex, stepIndex)))
    .orderBy(asc(adventureRunSteps.stepIndex))
    .limit(1);
  return next ?? null;
}

/**
 * Take a session out of the journal, as if it had never been logged.
 *
 * XP, level, streak, village, records and leagues are all read back from these rows, so they
 * follow the delete with nothing to write. Three things are *stored* and are put back here: the
 * boss's HP (every hit carries its session), the campaign step the session completed, and the
 * child rows — sets and trace — that a device keeps because its foreign keys are off.
 *
 * `"locked"` when the campaign has moved on since: a later step of the same run is completed, or
 * a newer run of that adventure exists (a rematch resets the boss, so this session's hits no
 * longer belong to the fight on the page). Reopening a step under either would leave a run with a
 * hole in it. A session the victory screen discards can never be locked: nothing came after it.
 *
 * A left run is never revived by this: its step only forgets the session, and it is `"locked"`
 * only once a newer run of that adventure is finished.
 *
 * Achievements and a fulfilled oath stay: neither is ever taken back, by design.
 * ponytail: another session's XP priced against this one (the day's first-session bonus, the
 * outing decay) is not re-priced; do it if a hero ever notices a bonus that never comes back.
 */
export async function deleteSession(sessionId: number): Promise<"deleted" | "locked"> {
  const { bossDamageLog, gpsPoints } = schema;

  const outcome = await transactionOrFallback(async (tx) => {
    const row = (
      await tx
        .select({ uuid: completedQuest.uuid })
        .from(completedQuest)
        .where(eq(completedQuest.id, sessionId))
        .limit(1)
    )[0];
    if (!row) return "deleted" as const;
    if (!(await reopenCampaignStep(tx, sessionId))) return "locked" as const;

    await refundBossDamage(tx, sessionId);
    await tx.delete(bossDamageLog).where(eq(bossDamageLog.completedSessionId, sessionId));
    await tx.delete(completedExercises).where(eq(completedExercises.sessionId, sessionId));
    await tx.delete(completedQuest).where(eq(completedQuest.id, sessionId));
    if (row.uuid) {
      await tx.delete(gpsPoints).where(eq(gpsPoints.sessionId, row.uuid));
      await tx.delete(schema.sessionPhotos).where(eq(schema.sessionPhotos.sessionUuid, row.uuid));
      // Remembered, so device sync does not read another device's copy as newer (0064).
      await tx
        .insert(schema.deletedSessions)
        .values({ uuid: row.uuid, deletedAt: new Date() })
        .onConflictDoNothing();
    }
    return "deleted" as const;
  });

  if (outcome === "deleted") clearCached("quest:");
  return outcome;
}

/**
 * Put back the campaign step a session completed: it is active again and the step it opened is
 * locked. `false`, touching nothing, when the campaign has moved past it (see `deleteSession`).
 * `true` for a session that completed no step.
 */
async function reopenCampaignStep(tx: TransactionTx, sessionId: number): Promise<boolean> {
  const { adventureRuns, adventureRunSteps } = schema;
  const step = (
    await tx
      .select({
        id: adventureRunSteps.id,
        runId: adventureRunSteps.runId,
        stepIndex: adventureRunSteps.stepIndex,
        adventureId: adventureRuns.adventureId,
        runStatus: adventureRuns.status,
      })
      .from(adventureRunSteps)
      .innerJoin(adventureRuns, eq(adventureRuns.id, adventureRunSteps.runId))
      .where(eq(adventureRunSteps.completedSessionId, sessionId))
      .limit(1)
  )[0];
  if (!step) return true;

  // A left run is never resumed, so it has no step to put back. Locked only once a newer run of this
  // adventure has finished: the fight may have been reset since, and the refund would land on the rematch.
  // ponytail: that "locked" reuses journal.forget_locked, whose copy ("you have already played the next
  // steps") is inaccurate for a left run; own copy if a hero ever reports it.
  if (step.runStatus === "left") {
    const [settled] = await tx
      .select({ n: count() })
      .from(adventureRuns)
      .where(
        and(
          eq(adventureRuns.adventureId, step.adventureId),
          gt(adventureRuns.id, step.runId),
          eq(adventureRuns.status, "finished"),
        ),
      );
    if ((settled?.n ?? 0) > 0) return false;
    // Foreign keys are off on devices: unhook the step from the session about to be deleted, status untouched.
    await tx
      .update(adventureRunSteps)
      .set({ completedSessionId: null })
      .where(eq(adventureRunSteps.id, step.id));
    return true;
  }

  const [later] = await tx
    .select({ n: count() })
    .from(adventureRunSteps)
    .where(
      and(
        eq(adventureRunSteps.runId, step.runId),
        gt(adventureRunSteps.stepIndex, step.stepIndex),
        eq(adventureRunSteps.status, "completed"),
      ),
    );
  const [newer] = await tx
    .select({ n: count() })
    .from(adventureRuns)
    .where(and(eq(adventureRuns.adventureId, step.adventureId), gt(adventureRuns.id, step.runId)));
  if ((later?.n ?? 0) > 0 || (newer?.n ?? 0) > 0) return false;

  await tx
    .update(adventureRunSteps)
    .set({ status: "active", completedSessionId: null, completedAt: null })
    .where(eq(adventureRunSteps.id, step.id));
  const following = await nextRunStep(tx, step.runId, step.stepIndex);
  if (following) {
    await tx
      .update(adventureRunSteps)
      .set({ status: "locked", startedAt: null })
      .where(eq(adventureRunSteps.id, following.id));
  }
  await tx
    .update(adventureRuns)
    .set({ status: "active", finishedAt: null })
    .where(eq(adventureRuns.id, step.runId));
  return true;
}

/** Give each boss back what this session's hits took, never past its pool; a felled boss rises. */
async function refundBossDamage(tx: TransactionTx, sessionId: number): Promise<void> {
  const { bossDamageLog, bossFights } = schema;
  const hits = await tx
    .select({ bossFightId: bossDamageLog.bossFightId, total: sum(bossDamageLog.damageDealt) })
    .from(bossDamageLog)
    .where(eq(bossDamageLog.completedSessionId, sessionId))
    .groupBy(bossDamageLog.bossFightId);
  for (const hit of hits) {
    await tx
      .update(bossFights)
      .set({
        currentHp: sql`min(${bossFights.totalHp}, ${bossFights.currentHp} + ${Number(hit.total ?? 0)})`,
        defeatedAt: null,
        updatedAt: new Date(),
      })
      .where(eq(bossFights.id, hit.bossFightId));
  }
}

// `exercises` is dropped: the list is a scroll of cards and none of them lists a set. `uuid` is
// kept, and used to be dropped for the same reason — until the cards started drawing the run.
// `gps_points` is filed under the uuid, not the integer id, so a row that wants its own line has
// to carry the name the line was written under.
export type CompletedSessionListItem = Omit<CompletedSession, "exercises"> & {
  hasNewRecords: boolean;
  /** Which records it set, when the row was written after `0051`. Empty otherwise. */
  records: StoredRecord[];
  /** Ground covered, in metres, on an outing; null on a workout. */
  leaguesM: number | null;
  /** Moving seconds credited, on an outing; null on a workout and on one saved before 0046. */
  movingSeconds: number | null;
  /** Metres climbed, on an outing saved after 0052 whose receiver reported altitude; else null. */
  ascentM: number | null;
  /** Which kind of session this was (`0049`); null on a workout. */
  outing: Locomotion | null;
};

/** Newest first, `limit` rows after the first `offset`: the Journal's history reads it a page at a time. */
export async function listCompletedSessions(
  limit = 20,
  offset = 0,
): Promise<CompletedSessionListItem[]> {
  const rows = await db
    .select({
      id: completedQuest.id,
      uuid: completedQuest.uuid,
      questId: completedQuest.questId,
      userLevel: completedQuest.userLevel,
      durationSeconds: completedQuest.durationSeconds,
      xpEarned: completedQuest.xpEarned,
      notes: completedQuest.notes,
      feedback: completedQuest.feedback,
      rpe: completedQuest.rpe,
      performedAt: completedQuest.performedAt,
      hasNewRecords: completedQuest.hasNewRecords,
      recordsJson: completedQuest.recordsJson,
      leaguesM: completedQuest.leaguesM,
      movingSeconds: completedQuest.movingSeconds,
      untracedSeconds: completedQuest.untracedSeconds,
      ascentM: completedQuest.ascentM,
      outing: completedQuest.outing,
      byHand: completedQuest.byHand,
      label: completedQuest.label,
    })
    .from(completedQuest)
    .orderBy(desc(completedQuest.performedAt), desc(completedQuest.id))
    .limit(limit)
    .offset(offset);

  return rows.map((r) => ({
    id: r.id,
    uuid: r.uuid ?? null,
    questId: r.questId ?? null,
    userLevel: r.userLevel,
    durationSeconds: r.durationSeconds ?? null,
    xpEarned: r.xpEarned,
    notes: r.notes,
    feedback: (r.feedback as FeedbackCode | null) ?? null,
    rpe: r.rpe ?? null,
    performedAt: r.performedAt,
    hasNewRecords: r.hasNewRecords === 1,
    records: parseRecords(r.recordsJson),
    leaguesM: r.leaguesM ?? null,
    movingSeconds: r.movingSeconds ?? null,
    untracedSeconds: r.untracedSeconds ?? null,
    ascentM: r.ascentM ?? null,
    outing: r.outing ?? null,
    byHand: r.byHand ?? null,
    label: r.label ?? null,
  }));
}

/**
 * Session totals as one aggregate query — achievements used to load 1000 rows and reduce
 * in JS to get these three numbers.
 */
export async function getSessionAggregates(): Promise<{
  totalSessions: number;
  totalXp: number;
  uniqueQuests: number;
}> {
  const [row] = await db
    .select({
      totalSessions: count(),
      totalXp: sum(completedQuest.xpEarned),
      // countDistinct skips NULL questIds, matching the old filter(s => s.questId).
      uniqueQuests: countDistinct(completedQuest.questId),
    })
    .from(completedQuest)
    .where(isWorkout());

  return {
    totalSessions: Number(row?.totalSessions ?? 0),
    totalXp: Number(row?.totalXp ?? 0),
    uniqueQuests: Number(row?.uniqueQuests ?? 0),
  };
}

/**
 * Workouts logged before today began. For a rule that must not change its answer in the middle
 * of a day: what the app may suggest is drawn from this count, and a pool that grew when
 * tonight's session was saved changed the suggestions mid-day.
 */
export async function workoutsBeforeToday(): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(completedQuest)
    .where(and(isWorkout(), lt(completedQuest.performedAt, startOfLocalDay())));
  return Number(row?.n ?? 0);
}

/**
 * The hero's first workout, or null when they have not banked one. Outings do not count, and
 * neither does a session written down by hand: the deload weeks count from real training.
 * `db/deload.ts` counts the weeks from this date.
 */
export async function getFirstWorkoutAt(): Promise<Date | null> {
  const [row] = await db
    .select({ at: sql<number | null>`MIN(${completedQuest.performedAt})` })
    .from(completedQuest)
    .where(isWorkout());
  // `performedAt` is stored in seconds, and a raw read does not go through the column's
  // mapper (`getExerciseHistory` says so too): the MIN is seconds, not milliseconds.
  return row?.at == null ? null : new Date(row.at * 1000);
}

/**
 * The quest the hero has trained on for the longest time, among quests they have done, and how
 * many whole days ago that was. Workouts only: an outing names a quest too, and is not "a quest
 * to pick back up". Null when no workout names a quest.
 */
export async function getStalestQuest(): Promise<{ questId: number; daysAgo: number } | null> {
  const lastAt = sql<number>`max(${completedQuest.performedAt})`;
  const [row] = await db
    .select({ questId: completedQuest.questId, lastAt })
    .from(completedQuest)
    // Foreign keys are off on the device: a deleted quest leaves its sessions pointing at
    // nothing, and as the quest nobody does any more it would be the stalest one for good.
    .innerJoin(quests, eq(quests.id, completedQuest.questId))
    .where(isWorkout())
    .groupBy(completedQuest.questId)
    .orderBy(lastAt)
    .limit(1);
  if (!row || row.questId === null) return null;
  // Calendar days where the hero stands: "yesterday" at 33 hours is the day before yesterday.
  const daysAgo = differenceInCalendarDays(new Date(), new Date(Number(row.lastAt) * 1000));
  return { questId: row.questId, daysAgo };
}

/**
 * The two questions a query can ask about a row now that a session says which kind it is, and
 * the difference between them is the whole reason there are two.
 *
 * `isWorkout` means **training**. It is what "average duration", "longest session", "most XP",
 * the calendar dots, the weekly trends and the overtraining warning are about, and a walk is not
 * one of them: a tester's six-hour hike put his average training duration at 77 minutes and took
 * the longest-session record for good.
 *
 * `countsAsSession` means **you showed up**. The flame and the oaths ask this one, and a walk of
 * ten minutes or more is a yes — the flame is about consistency, not about barbells. Ten minutes
 * of *moving*; a walk that never left the doorstep is a logged session and not an appearance.
 * Both oath metrics use it, so a hero who walks daily cannot watch `weekly_sessions` tick while
 * `sessions` stands still on the same screen.
 *
 * Functions, not constants: this module destructures `schema` at import and a score of suites
 * mock it as `{}`, so reading a column at module scope throws before a test runs. Same reason
 * `exerciseColumns` is a function (`db/exercises.ts`).
 *
 * Parenthesised, and that is not cosmetic: drizzle's `and()` does not bracket its operands and
 * SQLite binds `AND` tighter than `OR`, so an unwrapped `countsAsSession` composed inside
 * `countQualifyingWeeks` would read as `(performedAt >= ? AND outing IS NULL) OR moving >= 600`
 * and pull every outing ever logged into one oath's weekly count.
 */
export const isWorkout = () =>
  sql`(${completedQuest.outing} IS NULL AND ${completedQuest.byHand} IS NULL)`;

/**
 * Everything on the row was measured by Bati (`0078`): nothing the hero typed. Records and bests
 * read this, so a figure typed in can neither set a bar nor be one. Beside `isWorkout`, which is
 * closed the same way for a session written down: a reader that forgets both leaves it out.
 */
export const isMeasured = () => sql`(${completedQuest.byHand} IS NULL)`;

/**
 * How long a walk has to be before it counts as having shown up.
 *
 * The app already refuses to bank a session under two minutes (`TRIVIAL_SESSION_SECONDS`,
 * `components/session/VictoryView.tsx`), which is the right floor for a workout and far too low
 * for a walk: two minutes on the road is walking to the car. Ten is a walk.
 */
export const OUTING_COUNTS_AFTER_SECONDS = 10 * 60;

/**
 * Seconds of ground an outing row was credited: moving time plus the gaps the day paid (R-02),
 * or the clock when no fix ever locked. The one reading of "how long was this walk worth", so the
 * flame, the day's decay and the habit cannot disagree with what was paid.
 */
export const creditedOutingSecondsSql = () =>
  sql`COALESCE(${completedQuest.movingSeconds} + COALESCE(${completedQuest.untracedSeconds}, 0), ${completedQuest.durationSeconds})`;

/** `creditedOutingSecondsSql()` for a row already in memory. */
export function creditedOutingSeconds(row: {
  movingSeconds: number | null;
  untracedSeconds?: number | null;
  durationSeconds: number | null;
}): number {
  return row.movingSeconds === null
    ? (row.durationSeconds ?? 0)
    : row.movingSeconds + (row.untracedSeconds ?? 0);
}

/** Ten minutes on the road, or any workout at all. See `isWorkout` above. */
export const countsAsSession = () =>
  sql`(${completedQuest.outing} IS NULL
    OR ${creditedOutingSecondsSql()} >= ${OUTING_COUNTS_AFTER_SECONDS})`;

/** R1's outing: strictly more than two minutes, and at least a kilometre. */
const PLAY_OUTING_OVER_SECONDS = 2 * 60;
const PLAY_OUTING_MIN_METRES = 1000;

/** One saved set, as `completed_exercises` holds it. */
export type PlaySet = {
  exerciseId: number;
  roundIndex: number;
  sortOrder: number;
  resultValue: number;
  targetValue: number | null;
  prescribedValue: number | null;
  ladderNeutral: boolean;
  lightWeekNeutral: boolean;
  /** Sides this result was done on (`0069`), and whether the movement has two (`exercises.perSide`). */
  sides: number;
  perSide: boolean;
};

/** What R1 reads of a session: `completed_sessions` columns and its sets. */
export type PlaySession = {
  uuid: string;
  outing: Locomotion | null;
  byHand: "session" | "distance" | null;
  durationSeconds: number | null;
  movingSeconds: number | null;
  leaguesM: number | null;
  stopReason: StopReason | null;
  sets: readonly PlaySet[];
};

/** A session that ended on the pain stop, as the rolling window reads it. */
export type PainStop = { uuid: string; performedAt: Date; tzOffsetMin: number };

/** What R1 needs beyond the session, read once by whoever asks about many. */
export type PlayContext = {
  /** `exercises.prerequisiteExerciseId` by movement: the variation ladder (`fetchLadderRows`). */
  ladder: ReadonlyMap<number, number | null>;
  /** Every pain stop in the journal, whichever device logged it. */
  painStops: readonly PainStop[];
};

/** Whether `movement` sits under `planned` on its ladder, however many rungs down. */
function isBelowOnLadder(
  movement: number,
  planned: number,
  ladder: PlayContext["ladder"],
): boolean {
  const seen = new Set([planned]);
  for (let rung = ladder.get(planned); rung != null; rung = ladder.get(rung)) {
    if (rung === movement) return true;
    // Hero content can write a loop into the ladder: the walk stops rather than hang.
    if (seen.has(rung)) return false;
    seen.add(rung);
  }
  return false;
}

/** The flag says the set is suspect, unless a light week is the whole reason it was raised. */
const leftOnTheWay = (set: PlaySet) => set.ladderNeutral && !set.lightWeekNeutral;

/**
 * The sets a hero left for an easier movement: the right gesture when a knee pulls, and no reason
 * for the session to fall. A slot qualifies when every movement after the first is below the first
 * on its ladder, the last of them was kept to the end, and no round went missing on the way.
 *
 * The first row stands for the planned movement. A swap made before any rep leaves no row of what
 * it replaced, and that session already counted on its own rows, harder or easier: the journal
 * cannot tell it from the quest as written.
 */
function setsLeftForEasier(
  sets: readonly PlaySet[],
  ladder: PlayContext["ladder"],
): ReadonlySet<PlaySet> {
  const lastRound = Math.max(...sets.map((set) => set.roundIndex));
  const forgiven = new Set<PlaySet>();
  for (const sortOrder of new Set(sets.map((set) => set.sortOrder))) {
    const rows = sets
      .filter((set) => set.sortOrder === sortOrder)
      .sort((a, b) => a.roundIndex - b.roundIndex);
    const planned = rows[0]?.exerciseId;
    const final = rows[rows.length - 1]?.exerciseId;
    if (planned === undefined || final === undefined || final === planned) continue;

    const kept = rows.filter((set) => set.exerciseId === final);
    if (
      new Set(rows.map((set) => set.roundIndex)).size === lastRound + 1 &&
      rows.every(
        (set) => set.exerciseId === planned || isBelowOnLadder(set.exerciseId, planned, ladder),
      ) &&
      !kept.some(leftOnTheWay)
    ) {
      for (const set of rows) if (set.exerciseId !== final) forgiven.add(set);
    }
  }
  return forgiven;
}

/**
 * Whether every set reached what the app proposed, and no movement was left on the way.
 *
 * `prescribedValue` is the proposal (`0070`), `targetValue` what a row older than it has: for a
 * movement swapped in, that is what the slot asked of it, since nothing is queried mid-session. A
 * skip writes no row, and `ladderNeutral` is how the rows say so. A row from before `0083` that a
 * light week flagged reads as a skip: nothing in it says otherwise, and no game had read one.
 */
function reachedProposedGoal(sets: readonly PlaySet[], ladder: PlayContext["ladder"]): boolean {
  if (sets.length === 0) return false;
  const forgiven = setsLeftForEasier(sets, ladder);
  return sets.every((set) => {
    const proposed = set.prescribedValue ?? set.targetValue;
    return (
      proposed !== null &&
      set.resultValue >= proposed &&
      (!set.perSide || set.sides === 2) &&
      (!leftOnTheWay(set) || forgiven.has(set))
    );
  });
}

const DAY_MS = 24 * 60 * 60 * 1000;
const PAIN_STOP_EVERY_DAYS = 7;

/** The day on the hero's own calendar when the session happened, from what its row wrote down. */
const localDay = (stop: PainStop) =>
  Math.floor((stop.performedAt.getTime() + stop.tzOffsetMin * 60_000) / DAY_MS);

/**
 * The pain stops that count: the first, then the first at least seven local days after the last one
 * that counted. A stop that does not count costs nothing and does not push the next one back.
 *
 * Decided over the whole journal each time and never stored, so two devices that merged their
 * journals agree whichever order the rows arrived in. A same-day tie goes to the smaller uuid.
 */
export function countedPainStops(stops: readonly PainStop[]): ReadonlySet<string> {
  const counted = new Set<string>();
  let last: number | null = null;
  const inOrder = [...stops].sort(
    (a, b) => localDay(a) - localDay(b) || (a.uuid < b.uuid ? -1 : a.uuid > b.uuid ? 1 : 0),
  );
  for (const stop of inOrder) {
    const day = localDay(stop);
    if (last === null || day - last >= PAIN_STOP_EVERY_DAYS) {
      counted.add(stop.uuid);
      last = day;
    }
  }
  return counted;
}

/**
 * R1, the counted session: what hits a shared boss, and later what raises the village. Stricter than
 * `countsAsSession`, which asks only whether the hero showed up. Nothing the hero typed counts: a
 * shared result has to rest on what Bati measured. A hero who stops because it hurts is the exception
 * to the goal rule, so a companion waiting never pays for finishing through pain.
 *
 * TODO(r1-imported-outing): "an imported outing, only with a trace, after dedup". Bati imports no
 * outing yet and no column marks one, so none can reach this function.
 */
export function countsForPlay(session: PlaySession, context: PlayContext): boolean {
  if (session.byHand !== null) return false;
  if (session.stopReason === "pain") {
    return countedPainStops(context.painStops).has(session.uuid);
  }
  if (session.outing !== null) {
    const seconds = session.movingSeconds ?? session.durationSeconds ?? 0;
    return seconds > PLAY_OUTING_OVER_SECONDS && (session.leaguesM ?? 0) >= PLAY_OUTING_MIN_METRES;
  }
  return (
    (session.durationSeconds ?? 0) >= TRIVIAL_SESSION_SECONDS &&
    reachedProposedGoal(session.sets, context.ladder)
  );
}

/**
 * The start of today where the hero is standing.
 *
 * In JS, never `strftime('%s','now','start of day')`, which is UTC: for anyone east or west of
 * Greenwich that names a boundary hours from their midnight, and midnight-in-the-wrong-timezone
 * is the bug `db/dates.ts` exists to end. Same rule as `dayKey`, one line rather than an import
 * of a second one.
 */
function startOfLocalDay(now = new Date()): Date {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  return start;
}

/**
 * Seconds of ground the day's earlier outings already credited — what the outing decay is
 * measured against (`creditedOutingSeconds`, `db/xp.ts`).
 *
 * `COALESCE(movingSeconds, durationSeconds)` because an outing with no GPS fix has no moving
 * time and still happened; `sessionClock` has already bounded its clock at four hours.
 *
 * `excludeSessionId` is not an optimisation. `saveSession` recomputes XP from the top on a retry
 * and `ensureSessionRow` hands back the row the first attempt wrote, so without it a retried
 * outing counts as its own predecessor and pays the second band for the first band's work.
 *
 * `performedAt` is the session's *start*, so a walk begun at 23:58 is counted against the day it
 * set out on. ponytail: one seam a night, and crossing it deliberately pays twice; attributing
 * seconds to the day they actually happened means cutting the trace, which is a bigger change
 * than the hole is worth.
 */
export async function outingSecondsToday(excludeSessionId: number | null): Promise<number> {
  const [row] = await db
    .select({
      seconds: sum(creditedOutingSecondsSql()),
    })
    .from(completedQuest)
    .where(
      and(
        sql`${completedQuest.outing} IS NOT NULL`,
        // A session written down pays a flat 75 and never sits on the day's curve.
        sql`(${completedQuest.byHand} IS NULL OR ${completedQuest.byHand} != 'session')`,
        gte(completedQuest.performedAt, startOfLocalDay()),
        excludeSessionId === null ? undefined : ne(completedQuest.id, excludeSessionId),
      ),
    );

  return Number(row?.seconds ?? 0);
}

/** The most seconds of outing with no witness the day pays (`untracedSecondsToday`). */
export const UNTRACED_PAID_SECONDS_PER_DAY = 2 * 3600;

/**
 * Seconds of today's outings that nothing witnessed: no GPS, or no fix ever locked, with the
 * distance typed after or not, plus the gaps of GPS outings the day paid (`untracedSeconds`, R-02). A session written down is not among them (it has its own flat pay).
 * The day pays at most `UNTRACED_PAID_SECONDS_PER_DAY` of them: once going out without GPS is a
 * button, a timer left on a table must not pay four hours (`UNWITNESSED_OUTING_MAX_SECONDS`).
 */
export async function untracedSecondsToday(excludeSessionId: number | null): Promise<number> {
  const [row] = await db
    .select({
      seconds: sum(
        sql`CASE WHEN ${completedQuest.movingSeconds} IS NULL THEN ${completedQuest.durationSeconds} ELSE COALESCE(${completedQuest.untracedSeconds}, 0) END`,
      ),
    })
    .from(completedQuest)
    .where(
      and(
        sql`${completedQuest.outing} IS NOT NULL`,
        sql`(${completedQuest.byHand} IS NULL OR ${completedQuest.byHand} = 'distance')`,
        gte(completedQuest.performedAt, startOfLocalDay()),
        excludeSessionId === null ? undefined : ne(completedQuest.id, excludeSessionId),
      ),
    );
  return Number(row?.seconds ?? 0);
}

/** Whether the hero showed up today: a workout, or a walk long enough to count. */
export async function hasSessionToday(): Promise<boolean> {
  const [row] = await db
    .select({ n: count() })
    .from(completedQuest)
    .where(and(gte(completedQuest.performedAt, startOfLocalDay()), countsAsSession()));

  return Number(row?.n ?? 0) > 0;
}

/**
 * One session, whatever is left of it.
 *
 * Two reads rather than one join, and that is the whole fix: the head used to be carried on
 * every exercise row, so a session with no exercise rows to carry it came back `null` and the
 * detail screen answered "Session not found" for a row the journal was listing one tap earlier.
 * A session that lost its exercises still has a date, a duration and a difficulty, and one that
 * lost its quest still has all three. The screen degrades, it does not error.
 */
export async function getCompletedSessionById(id: number): Promise<CompletedSession | null> {
  const [head] = await db
    .select({
      sessionId: completedQuest.id,
      sessionUuid: completedQuest.uuid,
      questId: completedQuest.questId,
      userLevel: completedQuest.userLevel,
      durationSeconds: completedQuest.durationSeconds,
      xpEarned: completedQuest.xpEarned,
      sessionNotes: completedQuest.notes,
      sessionFeedback: completedQuest.feedback,
      sessionRpe: completedQuest.rpe,
      sessionPerformedAt: completedQuest.performedAt,
      leaguesM: completedQuest.leaguesM,
      movingSeconds: completedQuest.movingSeconds,
      untracedSeconds: completedQuest.untracedSeconds,
      ascentM: completedQuest.ascentM,
      outing: completedQuest.outing,
      byHand: completedQuest.byHand,
      label: completedQuest.label,
      hasNewRecords: completedQuest.hasNewRecords,
    })
    .from(completedQuest)
    .where(eq(completedQuest.id, id))
    .limit(1);

  if (!head) return null;

  const session: CompletedSession = {
    id: head.sessionId,
    uuid: head.sessionUuid,
    questId: head.questId ?? null,
    userLevel: head.userLevel,
    durationSeconds: head.durationSeconds ?? null,
    xpEarned: head.xpEarned,
    notes: head.sessionNotes,
    feedback: (head.sessionFeedback as FeedbackCode | null) ?? null,
    rpe: head.sessionRpe,
    performedAt: head.sessionPerformedAt,
    leaguesM: head.leaguesM,
    movingSeconds: head.movingSeconds,
    untracedSeconds: head.untracedSeconds,
    ascentM: head.ascentM,
    outing: head.outing,
    byHand: head.byHand,
    label: head.label,
    hasNewRecords: head.hasNewRecords === 1,
    exercises: [],
  };

  const rows = await db
    .select({
      cexId: completedExercises.id,
      roundIndex: completedExercises.roundIndex,
      sortOrder: completedExercises.sortOrder,
      resultType: completedExercises.resultType,
      resultValue: completedExercises.resultValue,
      sides: completedExercises.sides,
      targetType: completedExercises.targetType,
      targetValue: completedExercises.targetValue,
      cexNotes: completedExercises.notes,
      cexPerformedAt: completedExercises.performedAt,

      exId: exercises.id,
      exEnName: exercises.enName,
      exFrName: exercises.frName,
      exDeName: exercises.deName,
      exEsName: exercises.esName,
      exRuName: exercises.ruName,
      exZhName: exercises.zhName,
      exEnDescription: exercises.enDescription,
      exFrDescription: exercises.frDescription,
      exDeDescription: exercises.deDescription,
      exEsDescription: exercises.esDescription,
      exRuDescription: exercises.ruDescription,
      exZhDescription: exercises.zhDescription,
      exImagePath: exercises.imagePath,
      exCreator: exercises.creator,
      exUuid: exercises.uuid,
      exDifficulty: exercises.difficulty,
      exEquipment: exercises.equipment,
      exSecondsPerRep: exercises.secondsPerRep,
      exPattern: exercises.pattern,
      exMeasure: exercises.measure,
      exPerSide: exercises.perSide,
      exLocomotion: exercises.locomotion,
      exPrerequisiteId: exercises.prerequisiteExerciseId,
      exRetiredAt: exercises.retiredAt,
      exStyle: exercises.style,

      muscle: exerciseMuscles.muscle,
    })
    .from(completedExercises)
    .innerJoin(exercises, eq(exercises.id, completedExercises.exerciseId))
    .leftJoin(exerciseMuscles, eq(exerciseMuscles.exerciseId, exercises.id))
    .where(eq(completedExercises.sessionId, id))
    .orderBy(completedExercises.roundIndex, completedExercises.sortOrder, completedExercises.id);

  const byCompletedExercise = new Map<number, CompletedExercise>();

  for (const r of rows) {
    const existing = byCompletedExercise.get(r.cexId);
    const cex: CompletedExercise =
      existing ??
      ({
        id: r.cexId,
        roundIndex: r.roundIndex,
        sortOrder: r.sortOrder,
        result: { type: r.resultType, value: r.resultValue },
        sides: r.sides,
        target:
          r.targetType && r.targetValue != null
            ? { type: r.targetType, value: r.targetValue }
            : undefined,
        notes: r.cexNotes,
        performedAt: r.cexPerformedAt,
        exercise: {
          id: r.exId,
          enName: r.exEnName,
          frName: r.exFrName,
          deName: r.exDeName,
          esName: r.exEsName,
          ruName: r.exRuName,
          zhName: r.exZhName,
          enDescription: r.exEnDescription,
          frDescription: r.exFrDescription,
          deDescription: r.exDeDescription,
          esDescription: r.exEsDescription,
          ruDescription: r.exRuDescription,
          zhDescription: r.exZhDescription,
          imagePath: r.exImagePath,
          creator: r.exCreator,
          uuid: r.exUuid,
          difficulty: r.exDifficulty,
          equipment: r.exEquipment,
          secondsPerRep: r.exSecondsPerRep,
          pattern: r.exPattern ?? null,
          measure: r.exMeasure,
          perSide: r.exPerSide,
          locomotion: r.exLocomotion,
          prerequisiteExerciseId: r.exPrerequisiteId,
          retiredAt: r.exRetiredAt,
          style: parseExerciseStyle(r.exStyle),
          muscles: [],
        },
      } satisfies CompletedExercise);

    if (!existing) {
      byCompletedExercise.set(r.cexId, cex);
      session.exercises.push(cex);
    }

    if (isMuscleCode(r.muscle) && !cex.exercise.muscles.includes(r.muscle)) {
      cex.exercise.muscles.push(r.muscle);
    }
  }

  setCached(`session:${id}`, session);
  return session;
}

export type SessionSummary = {
  id: number;
  questId: number | null;
  userLevel: DifficultyCode;
  durationSeconds: number | null;
  performedAt: Date;
  feedback: FeedbackCode | null;
};

/**
 * Get a quest's most recent sessions, returned oldest-first so a chart reads left to right.
 *
 * The limit has to bite the old end, which is why the query sorts descending and the result is
 * reversed: sorting ascending and limiting returns the *first* n sessions a hero ever banked,
 * frozen there forever once they pass n.
 */
export async function getQuestSessionHistory(
  questId: number,
  limit = 30,
): Promise<SessionSummary[]> {
  const rows = await db
    .select({
      id: completedQuest.id,
      questId: completedQuest.questId,
      userLevel: completedQuest.userLevel,
      durationSeconds: completedQuest.durationSeconds,
      performedAt: completedQuest.performedAt,
      feedback: completedQuest.feedback,
    })
    .from(completedQuest)
    .where(eq(completedQuest.questId, questId))
    .orderBy(desc(completedQuest.performedAt), desc(completedQuest.id))
    .limit(limit);

  return rows.reverse().map((r) => ({
    id: r.id,
    questId: r.questId ?? null,
    userLevel: r.userLevel,
    durationSeconds: r.durationSeconds ?? null,
    performedAt: r.performedAt,
    feedback: r.feedback,
  }));
}

/**
 * The most recent sessions across all quests, returned oldest-first so a chart reads left to
 * right. Same descending-then-reverse reason as `getQuestSessionHistory` above.
 */
export async function getRecentSessionHistory(limit = 30): Promise<SessionSummary[]> {
  const rows = await db
    .select({
      id: completedQuest.id,
      questId: completedQuest.questId,
      userLevel: completedQuest.userLevel,
      durationSeconds: completedQuest.durationSeconds,
      performedAt: completedQuest.performedAt,
      feedback: completedQuest.feedback,
    })
    .from(completedQuest)
    .where(isWorkout())
    .orderBy(desc(completedQuest.performedAt), desc(completedQuest.id))
    .limit(limit);

  return rows.reverse().map((r) => ({
    id: r.id,
    questId: r.questId ?? null,
    userLevel: r.userLevel,
    durationSeconds: r.durationSeconds ?? null,
    performedAt: r.performedAt,
    feedback: r.feedback,
  }));
}

export type WeeklyVolume = {
  /** Work in the calendar week `now` sits in, in rep-equivalents: reps as logged, holds at three seconds a rep. */
  thisWeek: number;
  /** Work in the calendar week before it. */
  lastWeek: number;
  /**
   * True when this week is ahead of last week, and last week was not empty: a first week
   * with no last week to beat is not a record, it is a beginning.
   */
  beatsLastWeek: boolean;
};

/**
 * The week's work, against the week before it, from the sessions that count as training.
 *
 * The unit is the rep-equivalent (`db/workUnits.ts`): what the muscle balance, the village
 * and the boss damage already sum. A load in kilograms is not among it: Bati records reps
 * and seconds, never a load, so tonnage would be invented. The week is the hero's own
 * calendar week (`getWeekStart`): Sunday in English, Monday elsewhere. Only training counts
 * (`isWorkout`): a walk is showing up, not work, and a session written down by hand is
 * neither measured nor work.
 */
export async function getWeeklyVolume(
  now: Date = new Date(),
  weekStartsOn: 0 | 1 = 1,
): Promise<WeeklyVolume> {
  const thisWeekStart = startOfWeek(now, { weekStartsOn });
  const lastWeekStart = subWeeks(thisWeekStart, 1);
  const [thisWeek, lastWeek] = await Promise.all([
    sumVolumeBetween(thisWeekStart),
    sumVolumeBetween(lastWeekStart, thisWeekStart),
  ]);
  return {
    thisWeek,
    lastWeek,
    beatsLastWeek: lastWeek > 0 && thisWeek > lastWeek,
  };
}

/** Rep-equivalents logged by training sessions in `[since, until)`, or from `since` with no end. */
async function sumVolumeBetween(since: Date, until?: Date): Promise<number> {
  const volume = sql<number>`coalesce(sum(${repEquivalentSql(completedExercises.resultValue, completedExercises.resultType, exercises.style, completedExercises.sides)}), 0)`;
  const conditions = [isWorkout(), gte(completedQuest.performedAt, since)];
  if (until !== undefined) conditions.push(lt(completedQuest.performedAt, until));
  const [row] = await db
    .select({ volume })
    .from(completedQuest)
    .innerJoin(completedExercises, eq(completedExercises.sessionId, completedQuest.id))
    .innerJoin(exercises, eq(exercises.id, completedExercises.exerciseId))
    .where(and(...conditions));
  return Number(row?.volume ?? 0);
}

export type ContributingSession = {
  sessionId: number;
  performedAt: Date;
  volume: number;
  /** Null for a session whose quest was deleted, or that was never linked to one. */
  enTitle: string | null;
  frTitle: string | null;
  deTitle: string | null;
  esTitle: string | null;
  ruTitle: string | null;
  zhTitle: string | null;
};

/**
 * The last sessions that fed a muscle (or a training style) and how much work each one
 * contributed — the "here is what raised this building" line in the village detail sheet.
 * Same join chain and same work-unit definition as computeMuscleBalance in db/muscleBalance.ts.
 */
export async function getRecentContributingSessions(
  filter: { muscle: MuscleCode } | { style: ExerciseStyle },
  limit = 3,
): Promise<ContributingSession[]> {
  const volume = sql<number>`coalesce(sum(${repEquivalentSql(completedExercises.resultValue, completedExercises.resultType, exercises.style, completedExercises.sides)}), 0)`;

  const base = db
    .select({
      sessionId: completedQuest.id,
      performedAt: completedQuest.performedAt,
      volume,
      enTitle: quests.enTitle,
      frTitle: quests.frTitle,
      deTitle: quests.deTitle,
      esTitle: quests.esTitle,
      ruTitle: quests.ruTitle,
      zhTitle: quests.zhTitle,
    })
    .from(completedQuest)
    .innerJoin(completedExercises, eq(completedExercises.sessionId, completedQuest.id))
    .innerJoin(exercises, eq(exercises.id, completedExercises.exerciseId))
    // Left, not inner: a session whose quest was later deleted (questId set null) is still a
    // real contribution, just with no title to show — dropping the row would undercount volume.
    .leftJoin(quests, eq(quests.id, completedQuest.questId));

  // One exerciseMuscles row per muscle an exercise trains, so filtering on the muscle here
  // counts that exercise once — joining without the filter would multiply the volume.
  const rows = await ("muscle" in filter
    ? base
        .innerJoin(exerciseMuscles, eq(exerciseMuscles.exerciseId, exercises.id))
        .where(eq(exerciseMuscles.muscle, filter.muscle))
    : base.where(eq(exercises.style, filter.style))
  )
    .groupBy(completedQuest.id)
    .orderBy(desc(completedQuest.performedAt), desc(completedQuest.id))
    .limit(limit);

  return rows.map((r) => ({
    sessionId: r.sessionId,
    performedAt: r.performedAt,
    volume: Number(r.volume),
    enTitle: r.enTitle,
    frTitle: r.frTitle,
    deTitle: r.deTitle,
    esTitle: r.esTitle,
    ruTitle: r.ruTitle,
    zhTitle: r.zhTitle,
  }));
}

export type ContributingExercise = {
  exerciseId: number;
  volume: number;
  enName: string;
  frName: string;
  deName: string;
  esName: string;
  ruName: string;
  zhName: string;
};

/**
 * The movements this hero really did for a muscle or a style, biggest volume first: the "what
 * feeds this building" list of the iso card. Same joins, filter and work unit as
 * `getRecentContributingSessions`, grouped by exercise instead of by session.
 */
export async function getContributingExercises(
  filter: { muscle: MuscleCode } | { style: ExerciseStyle },
  limit = 5,
): Promise<ContributingExercise[]> {
  const volume = sql<number>`coalesce(sum(${repEquivalentSql(completedExercises.resultValue, completedExercises.resultType, exercises.style, completedExercises.sides)}), 0)`;

  const base = db
    .select({
      exerciseId: exercises.id,
      volume,
      enName: exercises.enName,
      frName: exercises.frName,
      deName: exercises.deName,
      esName: exercises.esName,
      ruName: exercises.ruName,
      zhName: exercises.zhName,
    })
    .from(completedQuest)
    .innerJoin(completedExercises, eq(completedExercises.sessionId, completedQuest.id))
    .innerJoin(exercises, eq(exercises.id, completedExercises.exerciseId));

  const rows = await ("muscle" in filter
    ? base
        .innerJoin(exerciseMuscles, eq(exerciseMuscles.exerciseId, exercises.id))
        .where(eq(exerciseMuscles.muscle, filter.muscle))
    : base.where(eq(exercises.style, filter.style))
  )
    .groupBy(exercises.id)
    .orderBy(desc(volume), exercises.id)
    .limit(limit);

  return rows.map((r) => ({ ...r, volume: Number(r.volume) }));
}

/** How many sessions count, the figure a village tier's feast says ("after 118 sessions"). */
export async function countSessions(): Promise<number> {
  const [row] = await db.select({ n: count() }).from(completedQuest).where(countsAsSession());
  return row?.n ?? 0;
}

/** The journal's first session (see `countsAsSession`), by performedAt then uuid; null when empty. The seed that places the village is read here and only here. */
export async function getFirstSession(
  database: TransactionTx | typeof db = db,
): Promise<{ uuid: string | null; performedAt: Date } | null> {
  const [row = null] = await database
    .select({ uuid: completedQuest.uuid, performedAt: completedQuest.performedAt })
    .from(completedQuest)
    .where(countsAsSession())
    .orderBy(completedQuest.performedAt, completedQuest.uuid)
    .limit(1);
  return row;
}
