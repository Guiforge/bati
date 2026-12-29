import { and, count, desc, eq, gte, inArray, lt, type SQL, sql } from "drizzle-orm";
import { db, schema, type TransactionTx, transactionOrFallback } from "./client";
import { workoutsBeforeToday } from "./completed";
import { writeContentTombstone } from "./contentTombstone";
import { canDo, isEquipmentCode } from "./equipment";
import { declaredBehind, loadDeclared } from "./goalStart";
import { isMuscleCode } from "./muscles";
import { getAllPreferences, preferences, startsGently } from "./preferences";
import {
  behindOnAnyBranch,
  HOLD_FLOOR,
  ladderPosition,
  PROGRESSION_SESSIONS_REQUIRED,
  PROGRESSION_SESSIONS_WINDOW,
  rungProgress,
  SAYS_NOTHING_BELOW,
  setMetSql,
} from "./progress";
import {
  ADMIN_CREATOR,
  type CreationOrigin,
  type DifficultyCode,
  type EquipmentCode,
  type ExerciseStyle,
  exerciseStyles,
  type Locomotion,
  locomotionCodes,
  type MovementPattern,
  type MuscleCode,
  type QuestTargetType,
  questTargetTypes,
  USER_EXERCISE_CREATOR,
} from "./schema";
import { uuidv7 } from "./uuid";

const { exercises, exerciseMuscles } = schema;

const EXERCISE_STYLE_SET = new Set<ExerciseStyle>(exerciseStyles);

function isExerciseStyle(value: unknown): value is ExerciseStyle {
  return typeof value === "string" && EXERCISE_STYLE_SET.has(value as ExerciseStyle);
}

function isQuestTargetType(value: unknown): value is QuestTargetType {
  return typeof value === "string" && (questTargetTypes as readonly string[]).includes(value);
}

function isLocomotion(value: unknown): value is Locomotion {
  return typeof value === "string" && (locomotionCodes as readonly string[]).includes(value);
}

export type Exercise = {
  id: number;
  /** The movement's name off this database (0066). Null on seed rows. */
  uuid: string | null;
  enName: string;
  frName: string;
  deName: string;
  esName: string;
  ruName: string;
  zhName: string;
  enDescription: string;
  frDescription: string;
  deDescription: string;
  esDescription: string;
  ruDescription: string;
  zhDescription: string;
  imagePath: string;
  creator: string;
  difficulty: DifficultyCode;
  equipment: EquipmentCode;
  style: ExerciseStyle;
  secondsPerRep: number;
  muscles: MuscleCode[];
  /** Movement family — what the exercise *is*, as opposed to what it works. */
  pattern: MovementPattern | null;
  /**
   * Counted or held. Null when the movement never said (hero rows from before `0039`), in which
   * case the quest slot's unit stands. Seed rows always have one.
   */
  measure: QuestTargetType | null;
  /** Done on one side, then the other (`0068`): its target is per side. */
  perSide: boolean;
  /**
   * Both feet leave the ground (`0070`). Optional: a quest saved inside a session from before
   * the column still loads, and reads as the `false` every movement then was.
   */
  impact?: boolean;
  /**
   * How this movement covers ground (`0049`). Null on everything that is not an `expedition`,
   * `walk` on every hero-authored one — the price of a minute outside is read from here, and the
   * editor deliberately does not offer the choice.
   */
  locomotion: Locomotion | null;
  /**
   * The easier variation this one is built on (`0022`). Carried on the list row so the
   * catalogue can derive the whole ladder from the cached list instead of one query per row —
   * inverted, `prerequisite → this` is "what does this movement lead to".
   */
  prerequisiteExerciseId: number | null;
  /** Set when a hero retires their own movement. Seed rows are always null. */
  retiredAt: Date | null;
};

/**
 * `ADMIN_CREATOR` is what seed content carries — the column has defaulted to it since `0000`.
 * `USER_EXERCISE_CREATOR` is stamped on exercises written in the app, exactly as
 * `USER_QUEST_AUTHOR` is on quests: only rows carrying it may be edited or retired from the UI,
 * so a content update can never clobber the hero's work and the hero can never edit the seed.
 *
 * They live in `./schema` beside the column, and are re-exported here because this is where the
 * rest of the app looks for anything about an exercise.
 */
export { ADMIN_CREATOR, isEquipmentCode, isMuscleCode, USER_EXERCISE_CREATOR };

export function isUserExercise(ex: Pick<Exercise, "creator">): boolean {
  return ex.creator !== ADMIN_CREATOR;
}

/**
 * Resolve a movement the *content* named.
 *
 * The warm-up prescribes by `enName` (`constants/warmup.ts` says so in its own docblock), and
 * since `0035` a hero can own names too — a bare `find` on `enName` can land on their row and
 * teach a hero their own half-written note instead of the seeded movement.
 *
 * Pure on purpose: it reads the list `listExercises()` already caches, so this costs no query.
 * Two callers: the warm-up, and `app/oath.tsx`, whose presets name seed content the same way.
 * `db/oaths.ts` stores an id and `db/paths.ts` walks `prerequisiteExerciseId`, which no hero row
 * carries — neither goes through a name, so neither needs this.
 */
export function officialByName(
  catalogue: readonly Exercise[],
  enName: string,
): Exercise | undefined {
  return catalogue.find((e) => e.enName === enName && e.creator === ADMIN_CREATOR);
}

// One fetch shared by every screen that mounts (quest/adventure galleries, adventure details)
// instead of each re-querying on every navigation — the biggest source of the post-navigation
// loading flash. This used to say "static seed content (no in-app editing)"; since `0035` the
// hero writes here too, so every writer below calls `invalidateExercisesCache()`.
//
// The list still includes retired rows on purpose: db/adventures.ts, db/questConfig.ts and the
// quest screen all resolve a quest's exercise ids against it, and a quest holding a retired
// movement has to keep working. Hiding belongs at the moment of choosing — `pickableExercises`.
/**
 * The exercise columns every read of the table selects, and the fold that turns a row into an
 * `Exercise`. Written once: the catalogue and the single-movement read answer the same screens,
 * and the defaults below (`none`, `strength`, three seconds a rep) are what a hero row that
 * predates a column falls back to, and two copies of them is two catalogues.
 *
 * A function, not a constant: several suites mock `schema` as `{}` and never run a query, so the
 * table objects must not be read at import time.
 */
const exerciseColumns = () => ({
  id: exercises.id,
  enName: exercises.enName,
  frName: exercises.frName,
  deName: exercises.deName,
  esName: exercises.esName,
  ruName: exercises.ruName,
  zhName: exercises.zhName,
  enDescription: exercises.enDescription,
  frDescription: exercises.frDescription,
  deDescription: exercises.deDescription,
  esDescription: exercises.esDescription,
  ruDescription: exercises.ruDescription,
  zhDescription: exercises.zhDescription,
  imagePath: exercises.imagePath,
  creator: exercises.creator,
  difficulty: exercises.difficulty,
  equipment: exercises.equipment,
  style: exercises.style,
  secondsPerRep: exercises.secondsPerRep,
  pattern: exercises.pattern,
  measure: exercises.measure,
  perSide: exercises.perSide,
  impact: exercises.impact,
  locomotion: exercises.locomotion,
  prerequisiteExerciseId: exercises.prerequisiteExerciseId,
  retiredAt: exercises.retiredAt,
  uuid: exercises.uuid,
  muscle: exerciseMuscles.muscle,
});

type ExerciseRow = {
  id: number;
  enName: string;
  frName: string;
  deName: string;
  esName: string;
  ruName: string;
  zhName: string;
  enDescription: string;
  frDescription: string;
  deDescription: string;
  esDescription: string;
  ruDescription: string;
  zhDescription: string;
  imagePath: string;
  creator: string;
  difficulty: DifficultyCode;
  equipment: EquipmentCode;
  style: ExerciseStyle;
  secondsPerRep: number;
  pattern: MovementPattern | null;
  measure: QuestTargetType | null;
  perSide: boolean;
  impact: boolean;
  locomotion: Locomotion | null;
  prerequisiteExerciseId: number | null;
  retiredAt: Date | null;
  uuid: string | null;
};

/** A movement with no muscles yet, from any row an `exerciseColumns` read returned. */
function exerciseFromRow(r: ExerciseRow): Exercise {
  return {
    id: r.id,
    enName: r.enName,
    frName: r.frName,
    deName: r.deName,
    esName: r.esName,
    ruName: r.ruName,
    zhName: r.zhName,
    enDescription: r.enDescription,
    frDescription: r.frDescription,
    deDescription: r.deDescription,
    esDescription: r.esDescription,
    ruDescription: r.ruDescription,
    zhDescription: r.zhDescription,
    imagePath: r.imagePath,
    creator: r.creator,
    difficulty: r.difficulty,
    equipment: isEquipmentCode(r.equipment) ? r.equipment : "none",
    style: isExerciseStyle(r.style) ? r.style : "strength",
    secondsPerRep: typeof r.secondsPerRep === "number" ? r.secondsPerRep : 3,
    pattern: r.pattern ?? null,
    measure: isQuestTargetType(r.measure) ? r.measure : null,
    perSide: r.perSide,
    impact: r.impact,
    locomotion: isLocomotion(r.locomotion) ? r.locomotion : null,
    prerequisiteExerciseId: r.prerequisiteExerciseId,
    retiredAt: r.retiredAt,
    uuid: r.uuid,
    muscles: [],
  };
}

let exercisesCache: Promise<Exercise[]> | null = null;

async function fetchExercises(): Promise<Exercise[]> {
  const rows = await db
    .select({
      ...exerciseColumns(),
    })
    .from(exercises)
    .leftJoin(exerciseMuscles, eq(exerciseMuscles.exerciseId, exercises.id));

  const byId = new Map<number, Exercise>();

  for (const r of rows) {
    const current = byId.get(r.id);
    if (!current) {
      byId.set(r.id, exerciseFromRow(r));
    }

    if (isMuscleCode(r.muscle)) {
      const ex = byId.get(r.id);
      if (ex && !ex.muscles.includes(r.muscle)) ex.muscles.push(r.muscle);
    }
  }

  return [...byId.values()];
}

export function listExercises(): Promise<Exercise[]> {
  if (!exercisesCache) {
    exercisesCache = fetchExercises().catch((e) => {
      exercisesCache = null; // don't cache a failure - let the next caller retry
      throw e;
    });
  }
  return exercisesCache;
}

/**
 * A cardio movement classed above `easy`: Mountain Climber, Bear Crawl. Not what opens the warm-up
 * of a hero who is starting, whose session behind it is the gentlest the app has: a warm-up is
 * not harder than the work. Cardio only, so the mobility phase keeps its `medium` stretches
 * (Downward Dog, World's Greatest Stretch), which are slow and unloaded.
 */
function tooBriskToOpen(exercise: Pick<Exercise, "style" | "difficulty">): boolean {
  return exercise.style === "cardio" && exercise.difficulty !== "easy";
}

/**
 * The names of the movements this hero cannot do, because they need kit that was not declared in
 * Settings. Names rather than ids: the warm-up names its movements as strings and resolves them
 * against the catalogue at render time, so this is the shape its caller needs.
 *
 * Hero-authored movements are in scope too. Someone who writes down a movement, tags it with a
 * barbell and then says they own none has answered the question twice; the second answer wins.
 *
 * So are the rungs the hero has not reached. A hero still earning Squat was warmed up with Jump
 * Squats, the rung above it, while every quest slot of that same session had already been walked
 * back down to Squat by `currentRungFor`. Same rule here, so the warm-up never asks for a movement
 * the ladder is telling the hero to work up to.
 */
export async function unavailableMovements(): Promise<Set<string>> {
  // The same count the suggestions read (`getEligibleQuestIds`): sessions before today. Fed
  // the count up to now, the warm-up gave a hero their jumps back the evening of a third
  // session while Home kept every jump quest hidden until midnight. And its own read, not a
  // number handed in: a caller's fallback of zero would make a 200-session hero a beginner.
  const [catalogue, unavailable, level, totalSessions] = await Promise.all([
    listExercises(),
    unavailableExerciseIds(),
    preferences.getTrainingLevel(),
    workoutsBeforeToday(),
  ]);
  // A hero starting out is not warmed up with jumps (`startsGently`). Every raise movement but
  // one was a jump, so day one opened on Jumping Jacks for someone back from a knee operation,
  // clock running. Here and not in a second list, so the preview and the session cannot differ.
  //
  // Nor with a brisk movement harder than `easy` (`tooBriskToOpen`): with the jumps out, the one
  // raise movement left was the Mountain Climber, a fast plank on loaded wrists, opening the
  // warm-up of a session that only asked for wall push-ups (audit 2026-10-11, the merged tree).
  // The no-impact fallback fills the phase with the glute bridge instead.
  const gentle = startsGently(level, totalSessions);
  // Seed rows only: the warm-up names seed movements, and a hero's own "Squat" set aside must not
  // take the seed Squat out of every warm-up with it (the population rule, see AGENTS.md).
  return new Set(
    catalogue
      .filter(
        (ex) =>
          ex.creator === ADMIN_CREATOR &&
          (unavailable.has(ex.id) || (gentle && (ex.impact === true || tooBriskToOpen(ex)))),
      )
      .map((ex) => ex.enName),
  );
}

/**
 * The same answer by id, for the readers that hold ids: missing kit, a rung not reached yet, and
 * whatever the hero set aside (issue #145). One rule for the warm-up and for what a quest may
 * serve in place of a set-aside slot, so neither hands over what the other refuses.
 */
export async function unavailableExerciseIds(): Promise<Set<number>> {
  const [catalogue, ownedEquipment, setAside] = await Promise.all([
    listExercises(),
    preferences.getOwnedEquipment(),
    preferences.getSetAsideExercises(),
  ]);
  const owned = ownedEquipment === null ? null : new Set(ownedEquipment);
  const aside = new Set(setAside.map((e) => e.id));
  const rungs = await currentRungFor(
    catalogue.filter((ex) => ex.prerequisiteExerciseId !== null).map((ex) => ex.id),
  );

  return new Set(
    catalogue
      .filter(
        (ex) =>
          aside.has(ex.id) || !canDo(ex.equipment, owned) || (rungs.get(ex.id) ?? ex.id) !== ex.id,
      )
      .map((ex) => ex.id),
  );
}

export async function getExerciseById(id: number): Promise<Exercise | null> {
  const rows = await db
    .select({
      ...exerciseColumns(),
    })
    .from(exercises)
    .leftJoin(exerciseMuscles, eq(exerciseMuscles.exerciseId, exercises.id))
    .where(eq(exercises.id, id));

  const first = rows[0];
  if (!first) return null;
  const ex = exerciseFromRow(first);

  for (const r of rows) {
    if (isMuscleCode(r.muscle) && !ex.muscles.includes(r.muscle)) ex.muscles.push(r.muscle);
  }

  return ex;
}

// ------------------------------------------------------------
// Variation ladder
// ------------------------------------------------------------

export type MovementRef = {
  id: number;
  enName: string;
  frName: string;
  deName: string;
  esName: string;
  ruName: string;
  zhName: string;
  imagePath: string;
};

/** One rung of the ladder, seen from below: the movement, and how close its next step is. */
export type VariationStep = {
  /** The movement being mastered. */
  from: MovementRef;
  /** The harder variation it leads to, and the one every screen illustrates. */
  next: MovementRef;
  /**
   * The rest of what this movement leads to, beyond `next`. A rung is allowed to fork: Push-ups
   * opens Dip, Pike Push-Up *and* Diamond Push-Up, Dead Bug opens three, and Hollow Body Hold,
   * Crunch and Squat two. The field sits on the step itself rather than on one screen's type
   * because three readers build a step, and the two that did not carry the fork each named
   * whichever successor the table returned first (exercise sheet audit, 2026-09-15).
   */
  alsoNext: MovementRef[];
  /** How many of the last sessions on `from` met or beat their target. */
  metTarget: number;
  required: number;
  isEarned: boolean;
};

/** Kept for the exercise screen, which imported this name before the ladder had other readers. */
export type NextProgression = VariationStep;

export type LadderRow = MovementRef & { prerequisiteExerciseId: number | null };

/** The whole ladder in one query — `exercises` is static seed content and ~50 rows deep. */
export async function fetchLadderRows(): Promise<LadderRow[]> {
  return await db
    .select({
      id: exercises.id,
      enName: exercises.enName,
      frName: exercises.frName,
      deName: exercises.deName,
      esName: exercises.esName,
      ruName: exercises.ruName,
      zhName: exercises.zhName,
      imagePath: exercises.imagePath,
      prerequisiteExerciseId: exercises.prerequisiteExerciseId,
    })
    .from(exercises);
}

/**
 * How recent a session has to be to still count towards opening the next rung. That ability is
 * current, not historical: three clean sets from last spring say nothing about today. The floor is
 * another matter, and the window does not govern it (`ladderPosition`). Eight weeks is wide
 * enough that a rest week or a deload costs nothing (the research asks for >=2 sessions a week
 * per movement, so three of them span about a fortnight of normal training).
 */
const PROGRESSION_WINDOW_DAYS = 56;

/**
 * The last `limit` *sessions* on one movement, most recent first, as "did it meet its target?".
 *
 * Sessions, not rows. A three-round quest writes three rows in a single evening, so counting rows
 * handed a hero the next variation after **one workout** — the "program hopping before
 * progressing" the research names as beginner mistake number one. A session counts only when
 * *every* set logged for the movement met its target: the dossier asks for "3x12 clean reps", not
 * one good set out of three.
 *
 * `sessionId` breaks the tie because sessions written in the same second share a timestamp —
 * without it "the last three" is not a stable set.
 *
 * ponytail: strict on purpose — one short round sinks the whole session. Loosen it to a majority
 * of rounds if real logs show good sessions being refused.
 *
 * ponytail: one indexed seek per movement (`completed_exercises_exercise_result_idx`), called with a
 * handful of ids at a time. If a caller ever needs the whole ladder at once, replace it with a
 * single ROW_NUMBER() window query.
 */
/**
 * "Did this session meet its target on the movement": `min` of `setMetSql` over its sets
 * (`db/progress.ts`). Sets flagged `ladderNeutral` are filtered out by each reader's WHERE, so a
 * session made only of those is absent rather than missed.
 */
const sessionMetSql = () => sql<number>`(min(${setMetSql}) = 1 AND ${aboveFloorSql()})`;

/** The movements of `HOLD_FLOOR`, read by name once per statement. */
const flooredSql = (enName: string) =>
  sql`(SELECT id FROM exercises WHERE enName = ${enName} AND creator = ${ADMIN_CREATOR})`;

/** Of one session on one movement: its best hold reaches the floor, when the movement has one. */
const aboveFloorSql = () =>
  sql.join(
    Object.entries(HOLD_FLOOR).map(
      ([name, floor]) =>
        sql`(exerciseId NOT IN ${flooredSql(name)} OR max(resultValue) >= ${floor})`,
    ),
    sql` AND `,
  );

const stripPrerequisite = ({
  id,
  enName,
  frName,
  deName,
  esName,
  ruName,
  zhName,
  imagePath,
}: LadderRow): MovementRef => ({
  id,
  enName,
  frName,
  deName,
  esName,
  ruName,
  zhName,
  imagePath,
});

/**
 * Where a rung leads: the successor a card illustrates, and the rest of the fork beside it.
 *
 * The one place that answers "what comes after this movement". `rows.find` answered it in three
 * places, and on the five forking rungs each of them named a single successor and stayed silent
 * about the others. Order is the table's, so every screen illustrates the same one.
 */
export function successorsOf(
  rows: readonly LadderRow[],
  exerciseId: number,
): { next: LadderRow; alsoNext: MovementRef[] } | null {
  const [next, ...also] = rows.filter((r) => r.prerequisiteExerciseId === exerciseId);
  return next ? { next, alsoNext: also.map(stripPrerequisite) } : null;
}

async function buildStep(
  from: LadderRow,
  fork: { next: LadderRow; alsoNext: MovementRef[] },
  before?: Date,
): Promise<VariationStep> {
  const flags = await recentMetFlagsBatch([from.id], before);
  const metTarget = rungProgress(flags.get(from.id) ?? []);

  return {
    from: stripPrerequisite(from),
    next: stripPrerequisite(fork.next),
    alsoNext: fork.alsoNext,
    metTarget,
    required: PROGRESSION_SESSIONS_REQUIRED,
    isEarned: metTarget >= PROGRESSION_SESSIONS_REQUIRED,
  };
}

/**
 * What comes after this movement, and how close the hero is to it.
 *
 * Progressive overload without weights is a harder variation, not a bigger multiplier. This is a
 * hint and nothing else: no quest is hidden, no exercise is locked, and a hero who wants to try
 * the next step tonight can. The threshold is something the app can actually observe — three
 * of the last five sessions met their target — rather than "3×12 clean reps", which would require seeing
 * technique the app cannot see.
 */
export async function getNextProgression(exerciseId: number): Promise<NextProgression | null> {
  const rows = await fetchLadderRows();
  const from = rows.find((r) => r.id === exerciseId);
  // A fork is content, not an anomaly: five rungs have more than one successor. The first is the
  // one the card illustrates, the rest are named beside it, and both count as "above".
  const fork = successorsOf(rows, exerciseId);
  if (!from || !fork) return null;

  // A running light week freezes the standing, as in `getChainTo`: the card must not promise a
  // variant the quest does not serve.
  const before = await frozenBefore();
  const step = await buildStep(from, fork, before);
  if (step.isEarned) return step;

  // The hero already stands on `next` or above it: the Wall Sit screen told a hero who trains Squat
  // that Squat still needed three more Wall Sit sessions, while the Squat screen said "You are
  // here". Only what is *above* counts, the way `ladderPosition` reads it: a Wall Sit streak from last
  // spring still does not open Squat, the window decides that. Every branch of the fork is above,
  // or a hero doing Diamond Push-Ups would still be told to earn Dip.
  const [flags, everEarned, short] = await Promise.all([
    recentMetFlagsBatch(
      rows.map((r) => r.id),
      before,
    ),
    everEarnedMovements(before),
    shortOfFloor(before),
  ]);
  const others = new Set([...everEarned].filter((id) => id !== exerciseId));
  const standsAbove = provenBehind(rows, others, flags, short).has(exerciseId);
  return standsAbove ? { ...step, metTarget: PROGRESSION_SESSIONS_REQUIRED, isEarned: true } : step;
}

/**
 * The movements of `HOLD_FLOOR` with a clean session, however short: they stay the one to work, but
 * what is under them is behind the hero all the same.
 */
async function shortOfFloor(before?: Date): Promise<string[]> {
  const seconds = (at: Date) => Math.floor(at.getTime() / 1000);
  const since = new Date(Date.now() - PROGRESSION_WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const names = await Promise.all(
    Object.keys(HOLD_FLOOR).map(async (name) => {
      // As for any rung: one clean session lately, or enough of them ever.
      const [row] = await db.all<{ ok: number | null }>(sql`
        SELECT count(*) >= ${PROGRESSION_SESSIONS_REQUIRED} OR max(at) >= ${seconds(since)} AS ok
        FROM (
          SELECT max(performedAt) AS at FROM completed_exercises
          WHERE exerciseId IN ${flooredSql(name)} AND ladderNeutral = 0
            ${before ? sql`AND performedAt < ${seconds(before)}` : sql``}
          GROUP BY sessionId HAVING MIN(${setMetSql}) = 1
        )`);
      return row?.ok === 1 ? [name] : [];
    }),
  );
  return names.flat();
}

/** What the journal alone puts behind the hero. `short`: see `shortOfFloor`. */
function provenBehind(
  rows: readonly LadderRow[],
  everEarned: ReadonlySet<number>,
  flags: ReadonlyMap<number, boolean[]>,
  short: readonly string[],
): Set<number> {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const mute = new Set(rows.filter((r) => SAYS_NOTHING_BELOW.includes(r.enName)).map((r) => r.id));
  // Those prove what is under the rung they follow, and never that rung.
  const past = rows.map((r) => {
    const under = mute.has(r.id) ? byId.get(r.prerequisiteExerciseId ?? -1) : undefined;
    return under ? { ...r, prerequisiteExerciseId: under.prerequisiteExerciseId } : r;
  });
  const only = (muted: boolean) =>
    [
      new Set([...everEarned].filter((id) => mute.has(id) === muted)),
      new Map([...flags].filter(([id]) => mute.has(id) === muted)),
    ] as const;
  return new Set([
    ...behindOnAnyBranch(rows, ...only(false)),
    ...behindOnAnyBranch(past, ...only(true)),
    ...declaredBehind(rows, short),
  ]);
}

/**
 * Every movement behind the hero: owned or under an owned one on some branch, or under the one they
 * said they work (`goalStart.ts`). The three readers of a standing share it, so they never disagree.
 */
async function behindHero(
  rows: readonly LadderRow[],
  everEarned: ReadonlySet<number>,
  flags: ReadonlyMap<number, boolean[]>,
  before?: Date,
): Promise<Set<number>> {
  const [{ working }, short] = await Promise.all([loadDeclared(), shortOfFloor(before)]);
  return new Set([
    ...provenBehind(rows, everEarned, flags, short),
    ...declaredBehind(rows, working),
  ]);
}

/** A rung on the chain leading to a movement, and whether the hero has mastered it *lately*. */
export type ChainRung = {
  exercise: MovementRef;
  /** How far the latest sessions carry this rung (`rungProgress`). */
  metTarget: number;
  required: number;
  /** Current, windowed: what opens the next rung today. Where the hero stands is `Chain`'s. */
  isEarned: boolean;
};

export type Chain = {
  /** Easiest first, ending on the movement asked for. */
  rungs: ChainRung[];
  /** 1-based rung the hero is standing on: the one just above the highest rung behind them. */
  position: number;
  /** Every rung, the last one included, is behind the hero (`ladderPosition`). */
  climbed: boolean;
};

/**
 * The whole path up to a movement — what the hero has to own before it, and where they stand.
 *
 * Returns `null` when the movement is not on the ladder at all, so a caller can stay silent rather
 * than render a chain of one. Nothing here gates anything: a hero can attempt the top of the chain
 * tonight, this only says how far along the authored path they are.
 */
export async function getChainTo(exerciseId: number): Promise<Chain | null> {
  const rows = await fetchLadderRows();
  const byId = new Map(rows.map((r) => [r.id, r]));

  const chain: LadderRow[] = [];
  const seen = new Set<number>();
  let cursor = byId.get(exerciseId);

  // Walk down to the easiest variation. `seen` guards against a cycle in the seed data, which
  // would otherwise hang the caller rather than fail.
  while (cursor && !seen.has(cursor.id)) {
    seen.add(cursor.id);
    chain.unshift(cursor);
    cursor = cursor.prerequisiteExerciseId ? byId.get(cursor.prerequisiteExerciseId) : undefined;
  }

  if (chain.length < 2) return null;

  const ids = chain.map((row) => row.id);
  // A running light week freezes the standing here too, as in `currentRungFor`: the oath strip and
  // the exercise page must name the rung the quest serves. The flags cover the whole ladder: what
  // is owned on another branch puts this chain's lower rungs behind the hero (`behindOnAnyBranch`).
  const before = await frozenBefore();
  const [flags, everEarned, hasKit] = await Promise.all([
    recentMetFlagsBatch(
      rows.map((r) => r.id),
      before,
    ),
    everEarnedMovements(before),
    kitReader(),
  ]);

  const rungs = chain.map((row): ChainRung => {
    const metTarget = rungProgress(flags.get(row.id) ?? []);
    return {
      exercise: stripPrerequisite(row),
      metTarget,
      required: PROGRESSION_SESSIONS_REQUIRED,
      isEarned: metTarget >= PROGRESSION_SESSIONS_REQUIRED,
    };
  });

  const behind = ladderPosition(
    ids,
    everEarned,
    flags,
    await behindHero(rows, everEarned, flags, before),
  );
  const served = servedIndex(ids, behind, hasKit);
  return { rungs, position: Math.min(served + 1, rungs.length), climbed: behind === rungs.length };
}

/** Where the hero stands on one movement of a tree. */
export type PathNodeState = "acquired" | "current" | "ahead";

export type PathTreeNode = {
  exercise: MovementRef;
  state: PathNodeState;
  /** How far the latest sessions carry a `current` node (`rungProgress`): the clean ones that count, out of `required`. */
  metTarget: number;
  required: number;
  parentId: number | null;
  /** Steps from the tree's root: 0 for the root. */
  depth: number;
  /** The summits this movement leads to, one per path through it: they name the path. */
  summits: MovementRef[];
  /** The successors, as `successorsOf` names them. */
  next: MovementRef[];
  /** The hero set it aside (`getSetAsideExercises`): the tree says so and counts nothing. */
  setAside: boolean;
};

export type PathTree = {
  root: MovementRef;
  /** Root first, then each step further up: the order a hero climbs them. */
  nodes: PathTreeNode[];
  /** The last time any movement of the tree was logged, epoch seconds; null when never. */
  lastWorkedAt: number | null;
};

export type PathTrees = {
  trees: PathTree[];
  /** A light week is running: the standing is frozen, so no counter is honest (`frozenBefore`). */
  lightened: boolean;
};

/**
 * Whether the hero has the kit for a movement, from what they saved; anything goes when they never
 * said. The quest steps a rung down past what this refuses (`withinKit` in db/quests.ts), so the
 * pages that say where the hero stands step down with it.
 */
async function kitReader(): Promise<(id: number | undefined) => boolean> {
  const saved = await preferences.getOwnedEquipment();
  if (saved === null) return () => true;
  const owned = new Set(saved);
  const equipment = new Map((await listExercises()).map((e) => [e.id, e.equipment] as const));
  return (id) => id === undefined || canDo(equipment.get(id) ?? "none", owned);
}

/**
 * The rung the quest serves on a chain: the next one to earn, `behind`, stepped down past rungs
 * the hero has no kit for. A climbed chain (`behind` at its end) has nothing to serve above.
 */
function servedIndex(chain: number[], behind: number, hasKit: (id: number | undefined) => boolean) {
  if (behind >= chain.length) return behind;
  let at = behind;
  while (at > 0 && !hasKit(chain[at])) at--;
  return at;
}

type TreeReads = {
  byId: Map<number, LadderRow>;
  kids: Map<number, LadderRow[]>;
  everEarned: ReadonlySet<number>;
  flags: ReadonlyMap<number, boolean[]>;
  behindAnywhere: ReadonlySet<number>;
  asideIds: ReadonlySet<number>;
  workedAt: ReadonlyMap<number, number>;
  hasKit: (id: number | undefined) => boolean;
};

/** The root and what hangs from it, breadth first: each movement after the one it follows. */
function walkTree(root: LadderRow, kids: Map<number, LadderRow[]>) {
  const order: LadderRow[] = [];
  const depth = new Map<number, number>([[root.id, 0]]);
  const queue = [root];
  // `depth.has` guards a cycle in the seed data, as `getChainTo`'s `seen` does.
  for (let i = 0; i < queue.length; i++) {
    const row = queue[i] as LadderRow;
    order.push(row);
    for (const child of kids.get(row.id) ?? []) {
      if (depth.has(child.id)) continue;
      depth.set(child.id, (depth.get(row.id) ?? 0) + 1);
      queue.push(child);
    }
  }
  return { order, depth };
}

/** The ids from the root down to `leaf`: the same chain `getChainTo` walks for it. */
function chainOf(leaf: LadderRow, byId: Map<number, LadderRow>): number[] {
  const chain: number[] = [];
  let cursor: LadderRow | undefined = leaf;
  while (cursor && !chain.includes(cursor.id)) {
    chain.unshift(cursor.id);
    cursor = cursor.prerequisiteExerciseId ? byId.get(cursor.prerequisiteExerciseId) : undefined;
  }
  return chain;
}

function buildTree(root: LadderRow, reads: TreeReads): PathTree {
  const { order, depth } = walkTree(root, reads.kids);
  const acquired = new Set<number>();
  const current = new Set<number>();
  const summits = new Map<number, MovementRef[]>();
  for (const leaf of order.filter((r) => !reads.kids.has(r.id))) {
    const chain = chainOf(leaf, reads.byId);
    const behind = ladderPosition(chain, reads.everEarned, reads.flags, reads.behindAnywhere);
    // Earned with no bar to do the next one: the quest serves the rung below, so it is current.
    const served = servedIndex(chain, behind, reads.hasKit);
    chain.forEach((id, index) => {
      if (index === served) current.add(id);
      else if (index < behind) acquired.add(id);
      summits.set(id, [...(summits.get(id) ?? []), stripPrerequisite(leaf)]);
    });
  }

  const nodes = order.map((row): PathTreeNode => {
    const state = current.has(row.id) ? "current" : acquired.has(row.id) ? "acquired" : "ahead";
    return {
      exercise: stripPrerequisite(row),
      state,
      metTarget: state === "current" ? rungProgress(reads.flags.get(row.id) ?? []) : 0,
      required: PROGRESSION_SESSIONS_REQUIRED,
      parentId: row.prerequisiteExerciseId,
      depth: depth.get(row.id) ?? 0,
      summits: summits.get(row.id) ?? [],
      next: (reads.kids.get(row.id) ?? []).map(stripPrerequisite),
      setAside: reads.asideIds.has(row.id),
    };
  });
  const times = order.flatMap((r) => reads.workedAt.get(r.id) ?? []);
  return {
    root: stripPrerequisite(root),
    nodes,
    lastWorkedAt: times.length > 0 ? Math.max(...times) : null,
  };
}

/**
 * Every tree of the ladder, one per starting movement, with where the hero stands on each node.
 *
 * Built from the same readers as `getChainTo`, on each path of a tree (root to a summit), so the two
 * cannot disagree on a branch. A movement is `acquired` when it is behind the hero on any path
 * through it, `current` when it is the rung a hero stands on for some path, `ahead` otherwise.
 */
export async function getPathTrees(): Promise<PathTrees> {
  const rows = await fetchLadderRows();
  const before = await frozenBefore();
  const [flags, everEarned, aside, worked, hasKit] = await Promise.all([
    recentMetFlagsBatch(
      rows.map((r) => r.id),
      before,
    ),
    everEarnedMovements(before),
    preferences.getSetAsideExercises(),
    db
      .select({
        exerciseId: schema.completedExercises.exerciseId,
        at: sql<number>`max(${schema.completedExercises.performedAt})`,
      })
      .from(schema.completedExercises)
      .groupBy(schema.completedExercises.exerciseId),
    kitReader(),
  ]);
  const kids = new Map<number, LadderRow[]>();
  for (const row of rows) {
    if (row.prerequisiteExerciseId === null) continue;
    kids.set(row.prerequisiteExerciseId, [...(kids.get(row.prerequisiteExerciseId) ?? []), row]);
  }
  const reads: TreeReads = {
    byId: new Map(rows.map((r) => [r.id, r])),
    kids,
    everEarned,
    flags,
    behindAnywhere: await behindHero(rows, everEarned, flags, before),
    asideIds: new Set(aside.map((e) => e.id)),
    workedAt: new Map(worked.map((w) => [w.exerciseId, w.at])),
    hasKit,
  };
  const trees = rows
    .filter((r) => r.prerequisiteExerciseId === null && kids.has(r.id))
    .map((root) => buildTree(root, reads));
  return { trees, lightened: before !== undefined };
}

/**
 * Every movement that ever had three on-target sessions out of five, in one pass over the journal.
 *
 * The per-movement read above is deliberately windowed — `isEarned` is a *current* state, and a
 * conversation about what to train tonight should forget last spring. A trophy cannot work that
 * way: one that unlocks and then vanishes because the hero took a summer off is a bug, and the
 * research is blunt that punishing an absence pushes people to abandon rather than restart.
 *
 * So mastery-for-keeps asks a different question — "did three on-target sessions out of five
 * *ever* happen?" — which is monotonic, and therefore irreversible. The current state may fall;
 * the shelf never gives anything back.
 *
 * The count is done in SQL, over a window sliding along each movement's sessions. It used to return a flag per movement per session
 * and fold them in JS, 3 200 rows at five years of journal, on every Journal open (perf audit,
 * 2026-09-15).
 *
 * It also decides where the hero stands (`ladderPosition`), so it runs for every quest Home resolves.
 * The answer is kept for as long as the journal is the same journal: the row count and the last
 * row id change on every session saved or deleted (`completed_exercises.id` is AUTOINCREMENT, so an
 * id is never handed out twice), and reading both is an index walk instead of a window over the
 * whole table. One writer has to invalidate it: `correctLoggedSet`, the only in-place UPDATE of a
 * result, which moves neither, calls `forgetEverEarned`.
 */
let everEarnedCache: { stamp: string; earned: Promise<Set<number>> } | null = null;

export function forgetEverEarned(): void {
  everEarnedCache = null;
}

async function everEarnedMovements(before?: Date): Promise<Set<number>> {
  // A frozen standing (light week) is read from the journal as it was; it is not the cached one.
  // `performedAt` is in seconds, and a raw read does not go through the column's mapper.
  if (before) {
    return readEverEarnedMovements(sql`AND performedAt < ${Math.floor(before.getTime() / 1000)}`);
  }
  const [journal] = await db.all<{ rows: number; lastId: number | null }>(
    sql`SELECT COUNT(*) AS rows, MAX(id) AS lastId FROM completed_exercises`,
  );
  const stamp = `${journal?.rows}:${journal?.lastId}`;
  if (everEarnedCache?.stamp !== stamp) {
    const entry = { stamp, earned: readEverEarnedMovements() };
    everEarnedCache = entry;
    entry.earned.catch(() => {
      // Don't cache a failure: this caller still gets the rejection, the next one retries.
      if (everEarnedCache === entry) everEarnedCache = null;
    });
  }
  return everEarnedCache.earned;
}

async function readEverEarnedMovements(upTo: SQL = sql``): Promise<Set<number>> {
  const rows = await db.all<{ exerciseId: number }>(sql`
    SELECT DISTINCT exerciseId FROM (
      SELECT exerciseId,
             SUM(met) OVER (
               PARTITION BY exerciseId ORDER BY at, sessionId
               ROWS ${sql.raw(String(PROGRESSION_SESSIONS_WINDOW - 1))} PRECEDING
             ) AS hits
      FROM (
        SELECT exerciseId, sessionId, MIN(performedAt) AS at,
               ${sessionMetSql()} AS met
        FROM completed_exercises
        WHERE ladderNeutral = 0 ${upTo}
        GROUP BY exerciseId, sessionId
      )
    )
    WHERE hits >= ${PROGRESSION_SESSIONS_REQUIRED}
  `);
  return new Set(rows.map((row) => row.exerciseId));
}

/**
 * Whether each recent session met its target, per movement: the *current* state, windowed, most
 * recent first.
 *
 * Every session inside the window, not only the last five: `ladderPosition` asks whether *any* of
 * them was clean, `rungProgress` reads the head alone, and the window bounds the length.
 * `everEarnedMovements` above answers the other question (was it *ever* earned, unwindowed). One
 * query for many movements: `currentRungFor` needs it for every rung of every slot of a quest.
 */
export async function recentMetFlagsBatch(
  exerciseIds: number[],
  /** Sessions from this instant on are ignored: a standing frozen by a light week. */
  before?: Date,
): Promise<Map<number, boolean[]>> {
  if (exerciseIds.length === 0) return new Map();

  const since = new Date(Date.now() - PROGRESSION_WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const met = sessionMetSql();
  const at = sql<number>`max(${schema.completedExercises.performedAt})`;

  const rows = await db
    .select({ exerciseId: schema.completedExercises.exerciseId, met })
    .from(schema.completedExercises)
    .where(
      and(
        inArray(schema.completedExercises.exerciseId, exerciseIds),
        gte(schema.completedExercises.performedAt, since),
        ...(before ? [lt(schema.completedExercises.performedAt, before)] : []),
        eq(schema.completedExercises.ladderNeutral, false),
      ),
    )
    .groupBy(schema.completedExercises.exerciseId, schema.completedExercises.sessionId)
    .orderBy(
      schema.completedExercises.exerciseId,
      desc(at),
      desc(schema.completedExercises.sessionId),
    );

  const byExercise = new Map<number, boolean[]>();
  for (const row of rows) {
    const flags = byExercise.get(row.exerciseId) ?? [];
    flags.push(row.met === 1);
    byExercise.set(row.exerciseId, flags);
  }
  return byExercise;
}

/**
 * When a running light week froze the ladder, or null. Required on use: lightWeek -> pause ->
 * setAside -> questConfig -> quests -> this file is a cycle at load time.
 */
export const lightWeekFreeze = () =>
  (require("./lightWeek") as typeof import("./lightWeek")).lightWeekSince(new Date());

/** The instant a running light week froze the standing, as the `before` the readers take. */
export async function frozenBefore(): Promise<Date | undefined> {
  const frozen = await lightWeekFreeze();
  return frozen == null ? undefined : new Date(frozen);
}

/**
 * For each movement asked about, the one the hero is actually working: the rung just above the
 * highest one behind them (`ladderPosition`), or the movement itself once everything below it is.
 *
 * This is what stops a quest handing classical push-ups to someone whose last session was wall
 * push-ups (issue #33). It reads the same standing the exercise screen shows, so the app never
 * prescribes something it is simultaneously telling the hero to work up to.
 *
 * Batched rather than `getChainTo` per slot: that walks the whole `exercises` table and seeks the
 * journal once per rung, and this runs for every slot of every quest Home resolves.
 *
 * A movement off the ladder, or one whose chain is fully earned, maps to itself — callers can
 * treat the result as a total function and never special-case.
 */
export async function currentRungFor(
  exerciseIds: number[],
  /** Read the standing as it was at this instant. Default: the running light week's start, if any. */
  beforeArg?: Date,
): Promise<Map<number, number>> {
  const wanted = [...new Set(exerciseIds)];
  if (wanted.length === 0) return new Map();
  // A running light week promotes nobody, whoever asks: the warm-up, a replacement and the quest
  // must all stand on the same rung.
  const before = beforeArg ?? (await frozenBefore());

  const rows = await fetchLadderRows();
  const byId = new Map(rows.map((r) => [r.id, r]));

  // Walk each request down to its easiest variation first, so one journal read covers every rung
  // of every chain involved.
  const chains = new Map<number, number[]>();
  for (const id of wanted) {
    const chain: number[] = [];
    const seen = new Set<number>();
    let cursor = byId.get(id);
    // `seen` guards a cycle in the data, which would otherwise hang rather than fail.
    while (cursor && !seen.has(cursor.id)) {
      seen.add(cursor.id);
      chain.unshift(cursor.id);
      cursor = cursor.prerequisiteExerciseId ? byId.get(cursor.prerequisiteExerciseId) : undefined;
    }
    chains.set(id, chain);
  }

  const [flags, everEarned] = await Promise.all([
    // The whole ladder: owned on another branch is behind the hero here too (`behindOnAnyBranch`).
    recentMetFlagsBatch(
      rows.map((r) => r.id),
      before,
    ),
    everEarnedMovements(before),
  ]);
  const elsewhere = await behindHero(rows, everEarned, flags, before);

  const result = new Map<number, number>();
  for (const id of wanted) {
    const chain = chains.get(id) ?? [];
    // `chain[behind]` is the rung the hero stands on; past the top it is undefined, which means
    // everything is behind them and the movement as written is the right one.
    result.set(id, chain[ladderPosition(chain, everEarned, flags, elsewhere)] ?? id);
  }
  return result;
}

/**
 * How many paths the hero has ever climbed: routes whose summit is behind them.
 *
 * A path is identified by its summit: walking a chain *down* is unambiguous (one prerequisite per
 * movement) and branching only happens going up, so a movement nobody else builds on ends exactly
 * one route. A summit earned once puts every rung under it behind the hero (`ladderPosition`), which
 * is what the path card reads as climbed, so the trophy asks nothing more. Derived from the
 * journal on read, like everything else here; nothing is stored.
 */
export async function countClimbedPaths(): Promise<number> {
  const [rows, earned] = await Promise.all([fetchLadderRows(), everEarnedMovements()]);

  const isPrerequisite = new Set(rows.map((r) => r.prerequisiteExerciseId));
  return rows.filter(
    (r) => r.prerequisiteExerciseId !== null && !isPrerequisite.has(r.id) && earned.has(r.id),
  ).length;
}

/** The fewest rungs that make a path worth telling: two is one exercise and the next. */
const PATH_WORTH_TELLING = 3;

/**
 * The longest path whose summit was earned by the sessions begun between two instants, or null.
 * Dated by the session and not by the set, as everything else in the chronicle is.
 */
export async function longestPathClimbedBetween(
  from: Date,
  to: Date,
): Promise<{ root: MovementRef; summit: MovementRef } | null> {
  const seconds = (d: Date) => Math.floor(d.getTime() / 1000);
  const [rows, had, has] = await Promise.all([
    fetchLadderRows(),
    readEverEarnedMovements(
      sql`AND sessionId IN (SELECT id FROM completed_sessions WHERE performedAt < ${seconds(from)})`,
    ),
    readEverEarnedMovements(
      sql`AND sessionId IN (SELECT id FROM completed_sessions WHERE performedAt <= ${seconds(to)})`,
    ),
  ]);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const isPrerequisite = new Set(rows.map((r) => r.prerequisiteExerciseId));
  const [best] = rows
    .filter((r) => !isPrerequisite.has(r.id) && has.has(r.id) && !had.has(r.id))
    .map((summit) => ({ summit, chain: chainOf(summit, byId) }))
    .filter(({ chain }) => chain.length >= PATH_WORTH_TELLING)
    .sort((a, b) => b.chain.length - a.chain.length);
  const root = best && byId.get(best.chain[0] ?? best.summit.id);
  return best && root ? { root, summit: best.summit } : null;
}

/**
 * The variations this session just unlocked.
 *
 * Same shape as `checkForNewRecords(sessionId)`: it answers "what did *this* session change?", so
 * the victory screen can celebrate it once. A rung already earned before tonight returns nothing —
 * otherwise every subsequent session would re-announce the same step.
 */
export async function checkForNewRungs(sessionId: number): Promise<VariationStep[]> {
  // The rung is frozen for the week (`currentRungFor`): announcing it now would promise a variant
  // the next quest does not serve.
  if ((await lightWeekFreeze()) != null) return [];
  const [rows, sessionRows] = await Promise.all([
    fetchLadderRows(),
    db
      .selectDistinct({ exerciseId: schema.completedExercises.exerciseId })
      .from(schema.completedExercises)
      .where(eq(schema.completedExercises.sessionId, sessionId)),
  ]);

  const byId = new Map(rows.map((r) => [r.id, r]));
  const flags = await recentMetFlagsBatch(sessionRows.map((r) => r.exerciseId));
  const isEarnedBy = (f: boolean[]) => rungProgress(f) >= PROGRESSION_SESSIONS_REQUIRED;
  const unlocked: VariationStep[] = [];

  for (const { exerciseId } of sessionRows) {
    const from = byId.get(exerciseId);
    const fork = successorsOf(rows, exerciseId);
    if (!from || !fork) continue;

    // Earned tonight, and not at any earlier session of the recency window: a hero who alternates
    // hits and misses crosses three out of five again and again, and it is news only once.
    const recent = flags.get(from.id) ?? [];
    const earnedBefore = recent.some((_, i) => i > 0 && isEarnedBy(recent.slice(i)));

    if (isEarnedBy(recent) && !earnedBefore) {
      unlocked.push({
        from: stripPrerequisite(from),
        next: stripPrerequisite(fork.next),
        alsoNext: fork.alsoNext,
        metTarget: PROGRESSION_SESSIONS_REQUIRED,
        required: PROGRESSION_SESSIONS_REQUIRED,
        isEarned: true,
      });
    }
  }

  return unlocked;
}

// ------------------------------------------------------------
// Hero-authored exercises
// ------------------------------------------------------------

/**
 * What a hero owns on an exercise.
 *
 * `Pick`ed from `Exercise` rather than spelled out so the field *types* cannot drift from the
 * table's. It is an explicit key list, though, not `Omit`: a new column produces no error here,
 * and the comment that used to promise one was read as a guarantee by a plan that then skipped
 * the decision. Adding a column means coming here on purpose.
 *
 * `locomotion` is deliberately absent, and that is the decision rather than an omission. The
 * price of a minute outside is read off it (`LOCOMOTION_RATE`, `db/xp.ts`), so a hero who marked
 * their walk `run` would double their XP on identical GPS traces — a lie the phone cannot catch,
 * unlike the reps it also trusts, because the trace says the same thing either way. Every
 * hero-authored expedition is written `walk`, the lowest rate, by the writers below.
 */
export type UserExerciseDraft = {
  /** One name for both locales — the row is bilingual, the hero is not. */
  name: string;
  /** One description for both locales. */
  description: string;
} & Pick<
  Exercise,
  | "muscles"
  | "style"
  | "difficulty"
  | "equipment"
  | "pattern"
  | "measure"
  | "perSide"
  | "secondsPerRep"
  | "imagePath"
>;

/**
 * What the editor's fold starts at — the table's own defaults, restated once so the screen and
 * the writer cannot disagree about them.
 *
 * `muscles: []` is a real answer, not a missing one: an unclassified movement is counted nowhere,
 * and `getMuscleBalance` reports how much it is not counting rather than quietly shrinking a
 * total.
 */
/**
 * The tempo a hero may claim for their own movement.
 *
 * The stepper in `app/exercises/new.tsx` was the only thing enforcing this — the writers below
 * took `draft.secondsPerRep` raw — and it allowed up to 30. That is not cosmetic: XP counts
 * seconds of effort at this tempo, so 30 was a ×10 multiplier on every rep of a hero's own
 * movement, against a seeded catalogue that spans 1 to 5.
 *
 * 10 is twice the slowest movement anyone has authored. Past that it is not a repetition at all,
 * it is a hold, and holds have their own target type — which is measured rather than declared.
 */
export const SECONDS_PER_REP_RANGE = { min: 1, max: 10 };

function clampSecondsPerRep(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_SECONDS_PER_REP;
  return Math.min(
    SECONDS_PER_REP_RANGE.max,
    Math.max(SECONDS_PER_REP_RANGE.min, Math.round(value)),
  );
}

const DEFAULT_SECONDS_PER_REP = 3;

/**
 * How a hero's own movement covers ground, when it covers any.
 *
 * Not a field on the draft: see `UserExerciseDraft`. A movement that stops being an expedition
 * gives its locomotion back, so a row cannot keep a rate its style no longer earns.
 */
function locomotionFor(style: ExerciseStyle): Locomotion | null {
  return style === "expedition" ? "walk" : null;
}

export const DEFAULT_USER_EXERCISE_DRAFT: Omit<UserExerciseDraft, "name" | "description"> = {
  muscles: [],
  style: "strength",
  difficulty: "medium",
  equipment: "none",
  pattern: null,
  measure: "reps",
  perSide: false,
  secondsPerRep: DEFAULT_SECONDS_PER_REP,
  imagePath: "assets/placeholder.webp",
};

/**
 * Whether a hero's own movement is done one side, then the other (`0068`). Never an outing: a walk
 * has no sides, and a per-side clock on one would double the ground the session pays for.
 */
function perSideFor(draft: Pick<UserExerciseDraft, "style" | "perSide">): boolean {
  return draft.style !== "expedition" && draft.perSide;
}

/** Drops the cached catalogue. Every writer below calls it; nothing else should have to. */
export function invalidateExercisesCache(): void {
  exercisesCache = null;
}

/**
 * The rows a hero may choose from — the catalogue, the quest editor's picker, the oath screen.
 *
 * Separate from `listExercises()` because that list is also how every screen resolves an id it
 * already holds, and those must keep resolving after a movement is retired.
 */
export function pickableExercises(all: Exercise[]): Exercise[] {
  return all.filter((e) => e.retiredAt === null);
}

/**
 * What the hero wrote, first.
 *
 * Ordering only — `pickableExercises` is what hides. Stable, so the caller's own order survives
 * inside each group: the catalogue sorts by name and keeps that, the quest picker keeps the
 * catalogue's. A hero-authored movement is one needle in sixty-odd, and its author is the one
 * person who cannot browse to find it.
 */
export function heroFirst(list: Exercise[]): Exercise[] {
  return [...list].sort((a, b) => Number(isUserExercise(b)) - Number(isUserExercise(a)));
}

async function assertHeroAuthored(id: number): Promise<void> {
  const rows = await db
    .select({ creator: exercises.creator })
    .from(exercises)
    .where(eq(exercises.id, id))
    .limit(1);

  const row = rows[0];
  if (!row) throw new Error(`Exercise ${id} not found`);
  if (row.creator === ADMIN_CREATOR) {
    throw new Error(`Exercise ${id} is not hero-authored: seed content is not editable`);
  }
}

/** Replace, not merge: the editor sends the whole set, and a stale tag is a wrong village. */
async function writeMuscles(
  exerciseId: number,
  muscles: MuscleCode[],
  exec: typeof db | TransactionTx = db,
): Promise<void> {
  await exec.delete(exerciseMuscles).where(eq(exerciseMuscles.exerciseId, exerciseId));
  if (muscles.length === 0) return;
  await exec
    .insert(exerciseMuscles)
    .values([...new Set(muscles)].map((muscle) => ({ exerciseId, muscle })));
}

/**
 * A movement the hero made, or one a shared quest brought (`src/questFile.ts`), which arrives with
 * the uuid it had on the other phone so a second import finds it again. `exec` is the import's
 * transaction when there is one.
 */
export async function createUserExercise(
  draft: UserExerciseDraft,
  options: { uuid?: string; exec?: typeof db | TransactionTx; origin?: CreationOrigin } = {},
): Promise<number> {
  const exec = options.exec ?? db;
  // `.returning()` rather than "select the newest row with this name": the same id race
  // `createQuestTemplate` documents, and here two rows really can share a name across creators.
  const inserted = await exec
    .insert(exercises)
    .values({
      uuid: options.uuid ?? uuidv7(),
      origin: options.origin ?? "created",
      // A hero writes in one language, so every column carries the same words.
      enName: draft.name,
      frName: draft.name,
      deName: draft.name,
      esName: draft.name,
      ruName: draft.name,
      zhName: draft.name,
      enDescription: draft.description,
      frDescription: draft.description,
      deDescription: draft.description,
      esDescription: draft.description,
      ruDescription: draft.description,
      zhDescription: draft.description,
      imagePath: draft.imagePath,
      creator: USER_EXERCISE_CREATOR,
      difficulty: draft.difficulty,
      equipment: draft.equipment,
      style: draft.style,
      pattern: draft.pattern,
      locomotion: locomotionFor(draft.style),
      measure: draft.measure,
      perSide: perSideFor(draft),
      secondsPerRep: clampSecondsPerRep(draft.secondsPerRep),
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    .returning({ id: exercises.id });

  const id = inserted[0]?.id;
  if (id == null) throw new Error("Failed to create exercise");

  await writeMuscles(id, draft.muscles, exec);
  invalidateExercisesCache();
  return id;
}

export async function updateUserExercise(id: number, draft: UserExerciseDraft): Promise<void> {
  await assertHeroAuthored(id);

  await db
    .update(exercises)
    .set({
      // A hero writes in one language, so every column carries the same words.
      enName: draft.name,
      frName: draft.name,
      deName: draft.name,
      esName: draft.name,
      ruName: draft.name,
      zhName: draft.name,
      enDescription: draft.description,
      frDescription: draft.description,
      deDescription: draft.description,
      esDescription: draft.description,
      ruDescription: draft.description,
      zhDescription: draft.description,
      imagePath: draft.imagePath,
      difficulty: draft.difficulty,
      equipment: draft.equipment,
      style: draft.style,
      pattern: draft.pattern,
      locomotion: locomotionFor(draft.style),
      measure: draft.measure,
      perSide: perSideFor(draft),
      secondsPerRep: clampSecondsPerRep(draft.secondsPerRep),
      updatedAt: new Date(),
    })
    .where(eq(exercises.id, id));

  await writeMuscles(id, draft.muscles);
  invalidateExercisesCache();
}

/**
 * What a delete would take with it. Every count is zero, or the row is retired instead.
 *
 * Read with `Object.values(...)`, never field by field: a caller that names the fields it knows
 * about keeps saying "deletable" after a new kind of reference is added here, which is exactly
 * how `swaps` and the oath went unnoticed until they were.
 */
export type ExerciseUsage = { completedRows: number; questRows: number; preferenceRows: number };

/**
 * References that live inside `user_preferences` JSON, where no join can reach them: a quest
 * config's `swaps` map (`db/questConfig.ts`) and the active oath's `exerciseId` (`db/oaths.ts`).
 * Delete a movement a quest swapped in and the slot silently reverts to the template's; delete
 * the one an oath names and the oath loses its title and can never progress again.
 *
 * Matched by shape rather than by key because `questConfig` imports this module — the key
 * builders cannot be imported back — and a shape survives a key being renamed.
 */
async function countPreferenceRefs(id: number): Promise<number> {
  const prefs = await getAllPreferences();
  let refs = 0;

  for (const raw of Object.values(prefs)) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      // Not JSON, or corrupt: every reader of these blobs already treats that as "absent".
      continue;
    }
    if (typeof parsed !== "object" || parsed === null) continue;

    const blob = parsed as { exerciseId?: unknown; swaps?: unknown };
    if (blob.exerciseId === id) refs += 1;
    if (typeof blob.swaps === "object" && blob.swaps !== null) {
      refs += Object.values(blob.swaps).filter((v) => v === id).length;
    }
  }

  return refs;
}

export async function getExerciseUsage(id: number): Promise<ExerciseUsage> {
  const [completedRows, questRows, preferenceRows] = await Promise.all([
    db
      .select({ n: count() })
      .from(schema.completedExercises)
      .where(eq(schema.completedExercises.exerciseId, id)),
    // Joined to `quests`, not counted straight off `quest_exercises`: foreign keys are OFF on
    // the device, so deleting a quest leaves its slots behind and the `ON DELETE CASCADE` in the
    // schema does nothing. Counting an orphan would strand the movement as "in use" by a quest
    // that no longer exists — undeletable forever, with nothing on screen to explain why.
    db
      .select({ n: count() })
      .from(schema.questExercises)
      .innerJoin(schema.quests, eq(schema.quests.id, schema.questExercises.questId))
      .where(eq(schema.questExercises.exerciseId, id)),
    countPreferenceRefs(id),
  ]);

  return {
    completedRows: completedRows[0]?.n ?? 0,
    questRows: questRows[0]?.n ?? 0,
    preferenceRows,
  };
}

export async function retireUserExercise(id: number): Promise<void> {
  await assertHeroAuthored(id);
  // `updatedAt` too: it is what device sync compares, and a retirement it cannot see stays on one phone.
  await db
    .update(exercises)
    .set({ retiredAt: new Date(), updatedAt: new Date() })
    .where(eq(exercises.id, id));
  invalidateExercisesCache();
}

/**
 * Puts a retired movement back where it can be chosen.
 *
 * Without this, "Retirer" is a one-way door while its own copy promises the opposite — *it
 * leaves the lists you pick from* — and the catalogue's "Retired" facet finds the movement
 * without being able to do anything with it.
 */
export async function unretireUserExercise(
  id: number,
  exec: typeof db | TransactionTx = db,
): Promise<void> {
  await assertHeroAuthored(id);
  await exec
    .update(exercises)
    .set({ retiredAt: null, updatedAt: new Date() })
    .where(eq(exercises.id, id));
  invalidateExercisesCache();
}

/**
 * Only ever the movement nothing has used — the typo made ten seconds ago.
 *
 * Foreign keys are off on the device, so SQLite would not stop this; nine queries innerJoin this
 * table, so it would silently take past volume, a village level and a personal record with it.
 * The count is the enforcement.
 */
export async function deleteUserExercise(id: number): Promise<void> {
  await assertHeroAuthored(id);

  const usage = await getExerciseUsage(id);
  if (Object.values(usage).some((n) => n > 0)) {
    throw new Error(
      `Exercise ${id} is in use (${usage.completedRows} results, ${usage.questRows} quest slots, ${usage.preferenceRows} saved choices): retire it instead`,
    );
  }

  // One transaction, so a crash never leaves a tombstone without its removal or the reverse.
  await transactionOrFallback(async (tx) => {
    await writeContentTombstone(tx, "exercises", id);
    await removeExercise(id, tx);
  });
  invalidateExercisesCache();
}

/**
 * Muscles, orphan slots and the row, no usage check and no tombstone: what `deleteUserExercise`
 * and the merge's `honourTombstones` (which checks usage itself) share.
 */
export async function removeExercise(
  id: number,
  exec: typeof db | TransactionTx = db,
): Promise<void> {
  await exec.delete(exerciseMuscles).where(eq(exerciseMuscles.exerciseId, id));
  // Slots whose quest is already gone are the only ones that can be here — `getExerciseUsage`
  // refuses the delete otherwise. Sweeping them keeps this path from leaving litter of its own,
  // since `ON DELETE CASCADE` does nothing on a device.
  await exec.delete(schema.questExercises).where(eq(schema.questExercises.exerciseId, id));
  await exec.delete(exercises).where(eq(exercises.id, id));
}
