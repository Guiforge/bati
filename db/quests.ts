import { and, desc, eq, inArray, or } from "drizzle-orm";
import { setAsideReplacement } from "@/constants/exerciseFilters";
import { GOAL_HOLDS } from "@/constants/goals";
import { db, schema, type TransactionTx, transactionOrFallback } from "./client";
import { workoutsBeforeToday } from "./completed";
import { writeContentTombstone } from "./contentTombstone";
import { canDo } from "./equipment";
import {
  currentRungFor,
  type Exercise,
  listExercises,
  type MovementRef,
  unavailableExerciseIds,
} from "./exercises";
import { loadDeclared } from "./goalStart";
import { isMuscleCode } from "./muscles";
import { getOutingHabit } from "./outingHabit";
import { type OutingHabit, proposedRunSeconds } from "./outingRule";
import { type ExerciseGhost, getExerciseHistory, ghostKey } from "./personalRecords";
import { isStartingOut, preferences, startsGently, type TrainingLevel } from "./preferences";
import { liftedHold, progressiveTarget, type TargetWhy, targetCap } from "./progress";
import { clearCached, setCached } from "./queryCache";
import {
  ADMIN_CREATOR,
  type ContentOwner,
  type CreationOrigin,
  type DifficultyCode,
  type EquipmentCode,
  type ExerciseStyle,
  type Locomotion,
  type MovementPattern,
  type MuscleCode,
  type QuestArchetype,
  type QuestTargetType,
  type QuestType,
  questType,
} from "./schema";
import {
  bandFor,
  clampToRange,
  Difficulty,
  generateTarget,
  REST_RANGE,
  ROUNDS_RANGE,
  retargetForMovement,
  type SlotBand,
  slotBand,
  type Target,
  targetRangeFor,
  type UserLevel,
} from "./targets";
import { uuidv7 } from "./uuid";
import { NON_REP_STYLE } from "./workUnits";
import { sparedExerciseIds } from "./zone";

const {
  adventureRuns,
  adventureRunSteps,
  adventures,
  adventureSteps,
  exercises,
  exerciseMuscles,
  questExercises,
  quests,
} = schema;

// ------------------------------------------------------------
// Types
// ------------------------------------------------------------

export type { Target, UserLevel };
export { Difficulty, generateTarget };

export interface QuestExercise {
  /** quest_exercises row id, unique even if the same exercise repeats in a quest */
  id: number;

  /** Reference to the base exercise definition */
  exercise: Exercise;

  /** Optional quest-specific images */
  images: string[];

  /** Target for this quest – either repetitions or seconds */
  target: Target;

  /**
   * The movement the quest template actually names, when the hero is served an easier rung of its
   * chain instead. Absent on every slot that runs as written.
   *
   * Issue #33: a quest that hands classical push-ups to someone whose last session was wall
   * push-ups is a wall, not a stretch. The substitution is silent without this — and a quest that
   * quietly shows something other than its own card reads as a bug from where the hero sits.
   */
  substitutedFor?: MovementRef & {
    /**
     * Set when the hero set this movement aside (issue #145) rather than not reaching it yet. The
     * two read differently: "Working up to X" promises X back, and here X is the one thing the
     * hero asked never to be handed. Optional so a session saved before it existed still loads.
     */
    setAside?: true;
    /**
     * What this slot asks of the written movement itself, for the hero who takes it back
     * ("Do X instead"). Only on a rung substitution. Optional so a saved session still loads.
     */
    target?: Target;
  };

  /**
   * The exercise running here is one the hero set aside, served anyway (issue #145). Optional so
   * a session saved before it existed still loads; cleared by any swap, which runs something else.
   */
  setAsideServed?: "no_substitute" | "own_quest";

  /**
   * The easier rung this slot would be served, when the hero asked for the written movement
   * instead ("I can already do this"). Set by `applyConfigToSlots` and by nothing else: a pin is
   * a saved swap equal to the movement the ladder substituted for, so no state says what a hero
   * "can do". It names the way back on the quest screen, and it is how a session knows that a
   * skip or a swap on this slot gives the pin up. Gone once the hero owns the rung: the ladder
   * then serves the written movement by itself.
   */
  pinnedOver?: MovementRef;

  /**
   * The template's raw band, set on a slot the app may swap (`substitute`) so that
   * `applyConfigToSlots` can progress a swapped-in movement from the bottom of the same band.
   * Optional so a session saved before it existed still loads.
   */
  band?: SlotBand;

  /**
   * Why the target is what it is (`progressiveTarget`), for the one sentence the session owes when
   * it sits under what the hero did last time. Gone when the hero's own number is on the slot.
   * Optional so a session saved before it existed still loads.
   */
  targetWhy?: TargetWhy;

  /**
   * What the app prescribed here before the hero set their own number (`0070`). Absent when the
   * target is still the app's, which is nearly always; read it through `prescribedValue`.
   * Optional so a session saved before it existed still loads.
   */
  prescribed?: number;

  /**
   * What the session remembers of this slot's swaps, set by the session store and by nothing
   * else. Kept on the slot, which is in `SavedSessionState`, because the rows cannot say it:
   * - `handedOver`: the movement the quest handed over, which is due from round one;
   * - `arrivals`: the round each other movement *first* came in. Swapped in, skipped, swapped
   *   out and back, a movement was still due from that first round (`ladderNeutralSets`);
   * - `targets`: what each movement was asked when it stood here, the hero's own number and the
   *   app's under it. Coming back to a movement gives it back its own target, so the movement
   *   the quest wrote returns with what the quest wrote for it however many swaps were made.
   */
  swaps?: {
    handedOver: number;
    arrivals: Record<number, number>;
    targets: Record<number, { target: Target; prescribed?: number }>;
  };

  /**
   * This run is proposed as twenty minutes of walk and run mixed, because the hero has not run
   * lately (`proposedRunSeconds`). The quest screen says how to do one. Meaningless once the
   * hero set their own duration, which `prescribed` being there says.
   */
  walkRun?: true;

  /**
   * What the hero has already done on this movement, in *this slot's* unit — the best set of
   * their last session, and their all-time best. Absent when they have never trained it.
   *
   * It rides on the quest rather than living in the session store on purpose: `quest` is already
   * inside `SavedSessionState`, so a session recovered after a crash keeps its ghosts with no
   * second field to keep in sync, and the quest screen gets the same numbers from the same read.
   */
  ghost?: ExerciseGhost;

  /**
   * The rung just above the one served, on the way to the movement the quest wrote, and what this
   * slot asks of it. "Too easy?" offers it at the rest after a first set that had reps to spare
   * (`offersClimb`). Only on a rung served in the written movement's place; a swap clears it.
   * Optional so a session saved before it existed still loads.
   */
  climb?: {
    exercise: Exercise;
    target: Target;
    /** The top of the band in the served movement's unit: a first set there is easy enough too. */
    top?: number;
  };
}

export type QuestTemplateExercise = {
  /**
   * quest_exercises row id, the key every saved override in `QuestConfig` is filed under.
   *
   * Dropped here once, and that alone is what let the gallery price a card off the pristine
   * template while the detail screen priced the same quest off the hero's config: with no slot
   * id there was nothing for `targets`/`swaps` to attach to, so the gallery could only ever read
   * the level and the structure. One quest showed two durations and two rewards.
   */
  id: number;
  exerciseId: number;
  images: string[];
  baseTarget: {
    type: QuestTargetType;
    min: number;
    max: number;
  };
  /**
   * What kind of movement fills the slot, when the caller knows. It decides one thing here: how
   * long a time target may be, an hour for a hold and twelve for a walk (`targetRangeFor`).
   *
   * Optional, and its absence is the narrow answer. A writer that forgets it clamps an outing to
   * an hour, which is a shortened walk; the other way round would let a two-hour plank through.
   */
  style?: ExerciseStyle;
};

/**
 * Everything a quest is apart from its slots. The written template and the quest resolved for a
 * hero differ in exactly one field, so they share the other twelve rather than repeating them:
 * a column added to one shape is a column added to both, or it is a compile error.
 */
export type QuestHead = {
  id: number;
  enTitle: string;
  frTitle: string;
  deTitle: string;
  esTitle: string;
  ruTitle: string;
  zhTitle: string;
  enDescription: string;
  frDescription: string;
  deDescription: string;
  esDescription: string;
  ruDescription: string;
  zhDescription: string;
  author: ContentOwner;
  /** The quest's name off this database (0066). Null on seed quests. */
  uuid: string | null;
  rounds: number;
  restSeconds: number;
  /** Rest between rounds. Null = no separate round rest, `restSeconds` applies there too. */
  roundRestSeconds: number | null;
  /** What kind of session this is. Null for user-authored quests. */
  archetype: QuestArchetype | null;
  imagePath: string;
};

export type QuestTemplate = QuestHead & {
  exercises: QuestTemplateExercise[];
};

export type Quest = QuestHead & {
  exercises: QuestExercise[];
  /** Set by `lightenRounds` when a light week took a round off: only such a session is neutral (D-52). */
  lightened?: true;
};

/** What a session trains — the answer to "is this arms or legs?" without reading its exercises. */
export type TrainingFocus = {
  /** The type most of the quests declare, `null` when none of them do. */
  archetype: QuestType | null;
  /** The muscles carrying the volume, heaviest first, at most three. */
  muscles: MuscleCode[];
};

/**
 * One quest for a gallery card, every step's quest for a campaign poster. Both galleries read
 * this so a quest and the adventure containing it describe themselves the same way.
 */
export function trainingFocus(
  quests: QuestTemplate[],
  exercisesById: Record<number, Exercise>,
): TrainingFocus {
  const archetypes = new Map<QuestType, number>();
  const muscles = new Map<MuscleCode, number>();

  for (const q of quests) {
    if (q.archetype) {
      const type = questType(q.archetype);
      archetypes.set(type, (archetypes.get(type) ?? 0) + 1);
    }
    for (const qex of q.exercises) {
      for (const m of exercisesById[qex.exerciseId]?.muscles ?? []) {
        muscles.set(m, (muscles.get(m) ?? 0) + 1);
      }
    }
  }

  // Maps iterate in insertion order and sort is stable, so ties break on the earliest exercise.
  const rankedMuscles = [...muscles.entries()].sort((a, b) => b[1] - a[1]);
  const leader = rankedMuscles[0]?.[1] ?? 0;

  return {
    archetype: [...archetypes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
    // An eight-session campaign touches all six muscle groups somewhere, and so does a long
    // quest; only the ones above half the leader's count say what it is actually *for*.
    muscles: rankedMuscles
      .filter(([, n]) => n * 2 >= leader)
      .slice(0, 3)
      .map(([m]) => m),
  };
}

// ------------------------------------------------------------
// Target generation
// ------------------------------------------------------------

// generateTarget moved to `db/targets.ts` for testability

function safeParseImages(value: string): string[] {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

// ------------------------------------------------------------
// DB helpers
// ------------------------------------------------------------

/**
 * Author stamped on quests written in the app. Seed content is "Admin"; only quests carrying this
 * author may be edited or deleted from the UI, so a content update can never be clobbered.
 */
export const USER_QUEST_AUTHOR = "hero";

export function isUserQuest(quest: Pick<QuestTemplate, "author">): boolean {
  return quest.author === USER_QUEST_AUTHOR;
}

/**
 * A slot on its way *into* the database, before `quest_exercises` has given it a row id. Every
 * writer takes this; every reader hands back the full `QuestTemplateExercise`, id included.
 */
export type QuestSlotDraft = Omit<QuestTemplateExercise, "id">;

export type CreateQuestTemplateInput = Omit<
  QuestTemplate,
  "id" | "author" | "imagePath" | "archetype" | "exercises" | "uuid"
> & {
  exercises: QuestSlotDraft[];
  /** Seed quests carry authored art; a hero picks theirs, and null falls back to the placeholder. */
  imagePath?: string | null;
  author?: ContentOwner;
  /** Optional: user-authored quests declare no archetype. */
  archetype?: QuestArchetype | null;
  /**
   * The quest's name off this database (0066). A hero quest gets a new one unless it arrives with
   * its own (a shared quest file); a seed quest has none.
   */
  uuid?: string;
  /** Where a hero's quest comes from (0098), `created` unless said. A seed quest has none. */
  origin?: CreationOrigin;
};

export async function createQuestTemplate(
  input: CreateQuestTemplateInput,
  exec: typeof db | TransactionTx = db,
): Promise<number> {
  const author = input.author ?? ADMIN_CREATOR;
  // .returning() avoids the id race a "select the newest row with this title" lookup would
  // have: enTitle isn't unique, so two concurrent same-titled creations could both resolve
  // to the same (most recent) id and attach their exercises to the wrong quest.
  const inserted = await exec
    .insert(quests)
    .values({
      uuid: author === ADMIN_CREATOR ? null : (input.uuid ?? uuidv7()),
      origin: author === ADMIN_CREATOR ? null : (input.origin ?? "created"),
      enTitle: input.enTitle,
      frTitle: input.frTitle,
      deTitle: input.deTitle,
      esTitle: input.esTitle,
      ruTitle: input.ruTitle,
      zhTitle: input.zhTitle,
      enDescription: input.enDescription,
      frDescription: input.frDescription,
      deDescription: input.deDescription,
      esDescription: input.esDescription,
      ruDescription: input.ruDescription,
      zhDescription: input.zhDescription,
      author,
      imagePath: input.imagePath ?? null,
      rounds: clampToRange(input.rounds, ROUNDS_RANGE),
      restSeconds: clampToRange(input.restSeconds, REST_RANGE),
      roundRestSeconds:
        input.roundRestSeconds === null ? null : clampToRange(input.roundRestSeconds, REST_RANGE),
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    .returning({ id: quests.id });

  let questId = inserted[0]?.id;
  if (questId == null) {
    const row = await exec
      .select({ id: quests.id })
      .from(quests)
      .where(eq(quests.enTitle, input.enTitle))
      .orderBy(desc(quests.id))
      .limit(1);
    questId = row[0]?.id;
  }

  if (questId == null) throw new Error("Failed to create quest");

  await writeQuestSlots(exec, questId, input.exercises);

  invalidateQuestTemplates();
  return questId;
}

/**
 * The five-second grid a time target lands on.
 *
 * `generateTarget` (`db/targets.ts`) rounds to the same five so the value it prescribes is one
 * the stepper can walk back to, and the bridge below rounds for the same reason: a walk measured
 * at 1937 s filed as a quest of 1937 s is a target the hero could never have chosen and can never
 * return to.
 *
 * ponytail: the fourth copy of this five, after `generateTarget` and the two `REST_STEP`s in the
 * editor and the config card. One exported constant in `db/targets.ts` is the fix, and the moment
 * to make it is when the goal sheet (T16) adds the fifth.
 */
const TIME_TARGET_GRID = 5;

/**
 * The bridge: the outing that just ended, filed as a quest the hero can run again.
 *
 * The target is `time`, and only ever `time`. `questTargetTypes` is `('reps','time')` with a
 * CHECK in `0000_schema.sql`, and a distance goal is not a target at all — it lives in the hero's
 * quest config (`DISTANCE_GOAL_RANGE` in `db/targets.ts`), which is where an outing measured in
 * metres would put its distance. Nothing about that is invented here.
 *
 * One round and no rest, rather than the source quest's shape: a free outing measured one
 * uninterrupted stretch, and dividing it across three rounds would prescribe a session the hero
 * never actually ran.
 */
export async function createQuestFromOuting(
  quest: Pick<
    Quest,
    | "enTitle"
    | "frTitle"
    | "deTitle"
    | "esTitle"
    | "ruTitle"
    | "zhTitle"
    | "enDescription"
    | "frDescription"
    | "deDescription"
    | "esDescription"
    | "ruDescription"
    | "zhDescription"
  > & {
    /** Widened from `Quest`, where readers have already defaulted it: null is "no cover". */
    imagePath: string | null;
    exercises: { exercise: { id: number } }[];
  },
  seconds: number,
): Promise<number> {
  const exerciseId = quest.exercises[0]?.exercise.id;
  if (exerciseId == null) throw new Error("An outing with no movement cannot become a quest");

  // `createQuestTemplate` clamps too, but the grid has to be applied to the measured value
  // first: clamping a 3612 s walk to 3600 and *then* rounding would be the same number twice.
  const value = clampToRange(
    Math.round(seconds / TIME_TARGET_GRID) * TIME_TARGET_GRID,
    // This is an outing by construction, and until `targetRangeFor` learned about styles it
    // silently cut a ninety-minute walk to sixty on the way into the quest it was saved as.
    targetRangeFor("time", NON_REP_STYLE),
  );

  return await createQuestTemplate({
    enTitle: quest.enTitle,
    frTitle: quest.frTitle,
    deTitle: quest.deTitle,
    esTitle: quest.esTitle,
    ruTitle: quest.ruTitle,
    zhTitle: quest.zhTitle,
    enDescription: quest.enDescription,
    frDescription: quest.frDescription,
    deDescription: quest.deDescription,
    esDescription: quest.esDescription,
    ruDescription: quest.ruDescription,
    zhDescription: quest.zhDescription,
    author: USER_QUEST_AUTHOR,
    origin: "outing",
    archetype: null,
    imagePath: quest.imagePath,
    rounds: 1,
    restSeconds: 0,
    roundRestSeconds: null,
    exercises: [
      {
        exerciseId,
        images: [],
        baseTarget: { type: "time", min: value, max: value },
        // The clamp above already used it; `createQuestTemplate` clamps again on its own way in.
        style: NON_REP_STYLE,
      },
    ],
  });
}

/**
 * The quest columns every read of the table selects, and the fold that turns the first row into a
 * quest. Written once: the list, the detail and the configured quest all reach the same three
 * screens, and a column added to `quests` but to only one of the three projections is how the
 * gallery and the quest screen end up describing two different quests.
 *
 * A function, not a constant: several suites mock `schema` as `{}` and never run a query, so the
 * table objects must not be read at import time.
 */
const questColumns = () => ({
  questId: quests.id,
  enTitle: quests.enTitle,
  frTitle: quests.frTitle,
  deTitle: quests.deTitle,
  esTitle: quests.esTitle,
  ruTitle: quests.ruTitle,
  zhTitle: quests.zhTitle,
  enDescription: quests.enDescription,
  frDescription: quests.frDescription,
  deDescription: quests.deDescription,
  esDescription: quests.esDescription,
  ruDescription: quests.ruDescription,
  zhDescription: quests.zhDescription,
  author: quests.author,
  rounds: quests.rounds,
  restSeconds: quests.restSeconds,
  roundRestSeconds: quests.roundRestSeconds,
  archetype: quests.archetype,
  imagePath: quests.imagePath,
  uuid: quests.uuid,
});

type QuestHeadRow = {
  questId: number;
  enTitle: string;
  frTitle: string;
  deTitle: string;
  esTitle: string;
  ruTitle: string;
  zhTitle: string;
  enDescription: string;
  frDescription: string;
  deDescription: string;
  esDescription: string;
  ruDescription: string;
  zhDescription: string;
  author: ContentOwner;
  rounds: number;
  restSeconds: number;
  roundRestSeconds: number | null;
  archetype: QuestArchetype | null;
  imagePath: string | null;
  uuid: string | null;
};

/**
 * The `quest_exercises` columns the two template readers share, and the fold that turns one of
 * their rows into a slot. Left-joined, so a quest with no slots yet still returns its head and
 * every slot column arrives nullable: the guard below is what says "this row opened no slot".
 */
const questSlotColumns = () => ({
  questExerciseId: questExercises.id,
  sortOrder: questExercises.sortOrder,
  exerciseId: questExercises.exerciseId,
  targetType: questExercises.targetType,
  targetMin: questExercises.targetMin,
  targetMax: questExercises.targetMax,
  imagesJson: questExercises.imagesJson,
});

function templateSlot(r: {
  questExerciseId: number | null;
  exerciseId: number | null;
  targetType: QuestTargetType | null;
  targetMin: number | null;
  targetMax: number | null;
  imagesJson: string | null;
}): QuestTemplateExercise | null {
  if (
    r.questExerciseId == null ||
    r.exerciseId == null ||
    r.targetType == null ||
    r.targetMin == null ||
    r.targetMax == null ||
    r.imagesJson == null
  ) {
    return null;
  }

  return {
    id: r.questExerciseId,
    exerciseId: r.exerciseId,
    images: safeParseImages(r.imagesJson),
    baseTarget: { type: r.targetType, min: r.targetMin, max: r.targetMax },
  };
}

/** A quest without its slots, from any row a `questColumns` read returned. */
function questHead(r: QuestHeadRow, restDefault: number | null): QuestHead {
  // The hero's global rest stands in for the template's, never for a quest they wrote, nor for one
  // that has no rest (an outing). The round rest is pinned to what it was: with a null one, the
  // session would fall back to `restSeconds` and the setting would move a rest it does not name.
  const rest = restDefault !== null && !isUserQuest(r) && r.restSeconds > 0 ? restDefault : null;
  return {
    id: r.questId,
    uuid: r.uuid,
    enTitle: r.enTitle,
    frTitle: r.frTitle,
    deTitle: r.deTitle,
    esTitle: r.esTitle,
    ruTitle: r.ruTitle,
    zhTitle: r.zhTitle,
    enDescription: r.enDescription,
    frDescription: r.frDescription,
    deDescription: r.deDescription,
    esDescription: r.esDescription,
    ruDescription: r.ruDescription,
    zhDescription: r.zhDescription,
    author: r.author,
    rounds: r.rounds,
    restSeconds: rest ?? r.restSeconds,
    roundRestSeconds: rest === null ? r.roundRestSeconds : (r.roundRestSeconds ?? r.restSeconds),
    archetype: r.archetype ?? null,
    imagePath: r.imagePath ?? "assets/placeholder.jpg",
  };
}

/**
 * The hero's rest between exercises (Settings), or null to leave every quest as written. The one
 * writer: it also drops the cached quests, which carry the number.
 */
export async function setRestDefault(seconds: number | null): Promise<void> {
  await preferences.setRestDefault(seconds === null ? null : clampToRange(seconds, REST_RANGE));
  invalidateQuestTemplates();
}

// The gallery is read far more often than it is written, so every screen that mounts it shares one
// fetch instead of refetching on every navigation. Authoring writes go through the helpers below,
// which all call `invalidateQuestTemplates`.
let questTemplatesCache: Promise<QuestTemplate[]> | null = null;

/** Drop the shared list and any cached quest detail, so the next read sees the write. */
export function invalidateQuestTemplates(questId?: number): void {
  questTemplatesCache = null;
  clearCached(questId == null ? "quest:" : `quest:${questId}:`);
}

async function fetchQuestTemplates(): Promise<QuestTemplate[]> {
  const rows = await db
    .select({
      ...questColumns(),
      ...questSlotColumns(),
    })
    .from(quests)
    .leftJoin(questExercises, eq(questExercises.questId, quests.id))
    .orderBy(quests.id, questExercises.sortOrder);

  const restDefault = await preferences.getRestDefault();
  const byId = new Map<number, QuestTemplate>();

  for (const r of rows) {
    if (!byId.has(r.questId)) {
      byId.set(r.questId, { ...questHead(r, restDefault), exercises: [] });
    }

    const slot = templateSlot(r);
    if (slot) byId.get(r.questId)?.exercises.push(slot);
  }

  return [...byId.values()];
}

export function listQuestTemplates(): Promise<QuestTemplate[]> {
  if (!questTemplatesCache) {
    questTemplatesCache = fetchQuestTemplates().catch((e) => {
      questTemplatesCache = null;
      throw e;
    });
  }
  return questTemplatesCache;
}

export async function getQuestTemplateById(id: number): Promise<QuestTemplate | null> {
  const rows = await db
    .select({
      ...questColumns(),
      ...questSlotColumns(),
    })
    .from(quests)
    .leftJoin(questExercises, eq(questExercises.questId, quests.id))
    .where(eq(quests.id, id))
    .orderBy(questExercises.sortOrder);

  const first = rows[0];
  if (!first) return null;

  const quest: QuestTemplate = {
    ...questHead(first, await preferences.getRestDefault()),
    exercises: [],
  };

  for (const r of rows) {
    const slot = templateSlot(r);
    if (slot) quest.exercises.push(slot);
  }

  return quest;
}

type SlotRow = {
  qexId: number;
  targetType: QuestTargetType;
  targetMin: number;
  targetMax: number;
  imagesJson: string;
  exId: number;
  exEnName: string;
  exFrName: string;
  exDeName: string;
  exEsName: string;
  exRuName: string;
  exZhName: string;
  exEnDescription: string;
  exFrDescription: string;
  exDeDescription: string;
  exEsDescription: string;
  exRuDescription: string;
  exZhDescription: string;
  exImagePath: string;
  exCreator: ContentOwner;
  exUuid: string | null;
  exDifficulty: DifficultyCode;
  exEquipment: EquipmentCode;
  exStyle: ExerciseStyle | null;
  exSecondsPerRep: number;
  exPattern: MovementPattern | null;
  exMeasure: QuestTargetType | null;
  exPerSide: boolean;
  exImpact: boolean;
  exLocomotion: Locomotion | null;
  exPrerequisiteId: number | null;
  exRetiredAt: Date | null;
};

/**
 * What the hero's own journal changes about a slot: the rung they are actually working, and what
 * they have already done on the movement standing in it.
 *
 * `getQuestById` reads one for the quest it loads. A gallery reads one for every movement on
 * screen (`loadSlotJournal`), which is the whole reason this is a value rather than two awaits
 * inside the resolver: pricing 37 cards the honest way is two queries, not 37 joins and 74
 * journal reads. Empty is a valid value and means "the quest as written".
 */
export type SlotJournal = {
  /** Written movement id -> the rung the hero stands on (`currentRungFor`). */
  served: ReadonlyMap<number, number>;
  /**
   * Written movement id -> what runs instead, because the movement `served` lands on was set
   * aside (issue #145). Outranks `served`. Absent when nothing close enough exists
   * (`setAsideReplacement`): the slot then runs as written, and says so (`setAside`).
   */
  replaced: ReadonlyMap<number, number>;
  /**
   * What the hero set aside, so a slot that still runs one can say it does: nothing close enough
   * stood in, or the quest is the hero's own, which is never substituted.
   */
  setAside: ReadonlySet<number>;
  /** `ghostKey` -> what they did last time, which is also where a hold is prescribed from. */
  history: ReadonlyMap<string, ExerciseGhost>;
  /** Movement `enName` -> the hold the hero said they can do (`goalStart.ts`). */
  declared?: ReadonlyMap<string, number>;
  /** When `history` was read, ms: what "more than 14 days ago" is measured from. Defaults to now. */
  readAt?: number;
  /**
   * A running light week froze the ladder and tonight's target at this instant (ms): sessions
   * from then on neither promote a rung (`served`) nor move a target (`progressiveSlot`).
   */
  freezeAt?: number;
  /**
   * The hero's month of running, which is what a run slot is proposed from (`proposedRunSeconds`).
   * Absent means nobody asked: the slot runs at its seeded duration, which is right for a hero's
   * own quest and for a caller with no run to resolve.
   */
  runHabit?: OutingHabit;
};

/** No ladder and no records: what a slot resolves to before anything is known about the hero. */
export const QUEST_AS_WRITTEN: SlotJournal = {
  served: new Map(),
  replaced: new Map(),
  setAside: new Set(),
  history: new Map(),
};

/**
 * When a running light week froze the ladder and the targets, or null. Required on use:
 * lightWeek -> pause -> setAside -> questConfig -> this file is a cycle at load time.
 */
const frozenAt = () =>
  (require("./lightWeek") as typeof import("./lightWeek")).lightWeekSince(new Date());

/** Every read at once, for every movement a set of quests can put on screen. */
export async function loadSlotJournal(exerciseIds: number[]): Promise<SlotJournal> {
  const freezeAt = await frozenAt();
  const served = withinKit(
    await currentRungFor(exerciseIds, freezeAt == null ? undefined : new Date(freezeAt)),
    exerciseIds,
    await listExercises(),
    await preferences.getOwnedEquipment(),
  );
  const setAside = await loadSetAsideIds();
  const replaced = await loadReplacements(exerciseIds, served, setAside);
  const history = await getExerciseHistory(
    [...new Set([...exerciseIds, ...served.values(), ...replaced.values()])],
    undefined,
    freezeAt ?? undefined,
  );
  const readAt = Date.now();
  // Read only when a run is among them. `listExercises` is promise-cached, so asking is free.
  const ids = new Set(exerciseIds);
  const hasRun = (await listExercises()).some((e) => ids.has(e.id) && e.locomotion === "run");
  const runHabit = hasRun ? await getOutingHabit("run") : undefined;
  return {
    served,
    replaced,
    setAside,
    history,
    declared: (await loadDeclared()).holds,
    readAt,
    ...(freezeAt == null ? {} : { freezeAt }),
    ...(runHabit ? { runHabit } : {}),
  };
}

/**
 * The rung each slot serves, stepped down to the highest one the hero has the kit for. Earning
 * Table Row put Inverted Row in front of a hero who said they have no bar: the ladder reads the
 * journal, not the cupboard. Nothing below fits, or nobody asked (`owned` null): unchanged, and
 * the adventure's kit question already said so.
 */
function withinKit(
  served: Map<number, number>,
  exerciseIds: number[],
  catalogue: readonly Exercise[],
  saved: EquipmentCode[] | null,
): Map<number, number> {
  if (saved === null) return served;
  const owned = new Set(saved);
  const byId = new Map(catalogue.map((e) => [e.id, e] as const));
  for (const id of new Set(exerciseIds)) {
    const rung = byId.get(served.get(id) ?? id);
    const seen = new Set<number>();
    let x = rung;
    while (x && !seen.has(x.id) && (x.retiredAt != null || !canDo(x.equipment, owned))) {
      seen.add(x.id);
      x = x.prerequisiteExerciseId == null ? undefined : byId.get(x.prerequisiteExerciseId);
    }
    if (rung && x && x.id !== rung.id) served.set(id, x.id);
  }
  return served;
}

async function loadSetAsideIds(): Promise<Set<number>> {
  return new Set((await preferences.getSetAsideExercises()).map((e) => e.id));
}

/** `SlotJournal.replaced`. Free when nothing is set aside, which is nearly every hero. */
async function loadReplacements(
  exerciseIds: number[],
  served: ReadonlyMap<number, number>,
  setAside: ReadonlySet<number>,
): Promise<Map<number, number>> {
  const replaced = new Map<number, number>();
  if (setAside.size === 0) return replaced;

  const [catalogue, unavailable, spared] = await Promise.all([
    listExercises(),
    unavailableExerciseIds(),
    sparedExerciseIds(),
  ]);
  const byId = new Map(catalogue.map((e) => [e.id, e] as const));
  for (const id of new Set(exerciseIds)) {
    const current = byId.get(served.get(id) ?? id);
    if (!current || !setAside.has(current.id)) continue;
    const replacement = setAsideReplacement(
      catalogue,
      current,
      unavailable,
      spared.has(current.id),
    );
    if (replacement) replaced.set(id, replacement.id);
  }
  return replaced;
}

/** `liftedHold` for a slot, null when its movement is not a hold a goal is made of. */
function goalHold(
  asked: { value: number; why: TargetWhy; cap: number; recent: ExerciseGhost["recent"] },
  type: QuestTargetType,
  exercise: Pick<Exercise, "enName">,
  journal: Pick<SlotJournal, "declared">,
  ghost: ExerciseGhost | undefined,
): number | null {
  if (type !== "time" || !GOAL_HOLDS.has(exercise.enName)) return null;
  const { recent, ...rest } = asked;
  return liftedHold({
    ...rest,
    // ponytail: a record set inside a light week lifts the target by two thirds of the gain before
    // the week ends. Date `seasonBest` in getExerciseHistory if a hero notices.
    record: ghost?.seasonBest ?? null,
    declared: journal.declared?.get(exercise.enName) ?? null,
    last: recent[0],
  });
}

/**
 * `progressiveTarget` for one slot: the band's edges at tonight's level, the movement's own
 * journal. `fallback` is today's rule (`generateTarget`, retargeted), which is also what a
 * movement with nothing in the journal is asked. A flipped unit has no band of its own, so
 * nothing is clamped around it.
 */
export function progressiveSlot(input: {
  base: { type: QuestTargetType; min: number; max: number };
  fallback: Target;
  exercise: Pick<Exercise, "id" | "style" | "enName">;
  level: UserLevel;
  journal: Pick<SlotJournal, "history" | "readAt" | "freezeAt" | "declared">;
  start?: "band" | "floor";
}): { target: Target; why: TargetWhy; ghost: ExerciseGhost | undefined } {
  const { base, fallback, exercise, level, journal } = input;
  const range = targetRangeFor(fallback.type, exercise.style);
  const edge = (e: "min" | "max") =>
    generateTarget({ ...base, min: base[e], max: base[e] }, level).value;
  const same = fallback.type === base.type;
  const ghost = journal.history.get(ghostKey(exercise.id, fallback.type));
  // Frozen (light week): only what was done before the week moves the target.
  const recent = (ghost?.recent ?? []).filter(
    (m) => journal.freezeAt == null || m.at < journal.freezeAt,
  );
  const lastAt =
    journal.freezeAt == null || (ghost?.at ?? 0) < journal.freezeAt
      ? (ghost?.at ?? null)
      : (ghost?.atBeforeFreeze ?? recent[0]?.at ?? null);
  const cap = targetCap(fallback.type, exercise);
  const { value, why } = progressiveTarget({
    type: fallback.type,
    band: fallback.value,
    start: input.start ?? "band",
    floor: same ? edge("min") : range.min,
    top: same ? edge("max") : range.max,
    cap,
    level,
    recent,
    lastAt,
    // The gap is measured from the freeze: a session since then is not a return.
    now: Math.min(journal.readAt ?? Date.now(), journal.freezeAt ?? Infinity),
    range,
  });
  const lifted = goalHold({ value, why, cap, recent }, fallback.type, exercise, journal, ghost);
  return { target: { type: fallback.type, value: lifted ?? value }, why, ghost };
}

function runProposal(
  substitute: boolean,
  exercise: Exercise,
  generated: Target,
  journal: SlotJournal,
) {
  return substitute &&
    exercise.locomotion === "run" &&
    generated.type === "time" &&
    journal.runHabit
    ? proposedRunSeconds(journal.runHabit)
    : null;
}

/** The served movement's progressive target, and the written movement's own ("Do X instead"). */
function progressedSlots(input: {
  band: SlotBand;
  generated: Target;
  exercise: Exercise;
  written: Exercise;
  replacement: Exercise | undefined;
  level: UserLevel;
  userLevel: UserLevel;
  journal: SlotJournal;
}) {
  const { band, generated, exercise, written, replacement, level, userLevel, journal } = input;
  const base = bandFor(band, written);
  const served = progressiveSlot({
    base: bandFor(band, exercise),
    fallback: generated,
    exercise,
    level,
    journal,
  });
  const writtenSlot =
    exercise.id === written.id || replacement !== undefined
      ? undefined
      : progressiveSlot({
          base,
          fallback: generateTarget(
            base,
            userLevel,
            journal.history.get(ghostKey(written.id, "time"))?.best,
          ),
          exercise: written,
          level: userLevel,
          journal,
        });
  return { served, writtenSlot };
}

/**
 * The movement a slot actually runs, and the target it asks this hero for.
 *
 * The one answer for both readers: `getQuestById`, which builds the session, and `db/preview.ts`,
 * which prices the card that advertises it. It was two, and the two disagreed on 27 of the 37
 * seeded quests — a card saying "up to +207 XP" over a screen saying "+200", and "+63 per step"
 * over "+94" on an adventure poster (verification 2026-09-15, B4). The card read the template at
 * the hero's level and stopped there; the screen also served an easier rung and prescribed a hold
 * off the hero's own record.
 */
export function resolveSlot(input: {
  base: { type: QuestTargetType; min: number; max: number };
  /** The movement the template names. Returned as-is unless a rung below it is served instead. */
  written: Exercise;
  userLevel: UserLevel;
  journal: SlotJournal;
  /** Where a served rung is looked up. Only ever read for an id `journal.served` produced. */
  catalogue: Readonly<Record<number, Exercise>>;
  /**
   * Hero-authored quests run exactly as written: substituting there would be correcting
   * someone's own authoring, which is not this function's business.
   */
  substitute: boolean;
}): {
  exercise: Exercise;
  target: Target;
  ghost: ExerciseGhost | undefined;
  /** The set-aside movement this slot would have run, when `exercise` stands in for it. */
  setAsideFrom: Exercise | undefined;
  /** `exercise` itself is set aside and runs anyway: nothing close enough, or the hero's quest. */
  stillSetAside: boolean;
  /** The run is proposed as walk and run mixed (`proposedRunSeconds`). */
  walkRun: boolean;
  /** The written movement's own target, when another movement is served in its place. */
  asWritten: Target | undefined;
  /** Why `target` is what it is, when the progression decided it. */
  targetWhy: TargetWhy | undefined;
  /** The rung above the served one, on a stepped-down slot (`QuestExercise.climb`). */
  climb: QuestExercise["climb"];
} {
  const { written, userLevel, journal, catalogue, substitute } = input;
  const band = slotBand(input.base, written);

  // The movement this slot will actually run. Identical to the written one unless the hero is
  // still working a rung below it, or set aside the one they would have been served.
  const rungId = substitute ? (journal.served.get(written.id) ?? written.id) : written.id;
  const rung = (rungId === written.id ? written : catalogue[rungId]) ?? written;
  const replacement = substitute ? catalogue[journal.replaced.get(written.id) ?? -1] : undefined;
  const exercise = replacement ?? rung;

  // A served rung runs in *its* unit, not the slot's: Squat's easier rung is Wall Sit, a hold.
  // Never for an outing, though: `generateTarget` treats a supplied best as a hold to work at a
  // fraction of, and a walk is not one — twenty minutes on foot does not consume the way a
  // maximal isometric does, so a hero's longest previous outing must not prescribe a fraction of
  // itself for the next one.
  const outing = exercise.style === NON_REP_STYLE;
  const bestHold = outing ? undefined : journal.history.get(ghostKey(exercise.id, "time"))?.best;
  // A walk is neither easy nor hard, it is a walk, so the hero's level does not scale it. The
  // level scales a *prescription* — how much of a band you are asked for — and an outing's band
  // is a suggested duration whose XP is paid on the ground actually covered, at a rate the level
  // does not touch either (`LOCOMOTION_RATE`, `db/xp.ts`). Scaling it made the same walk read as
  // 34, 45 or 56 minutes for three heroes, and paid all three the same for the same hour.
  const level = outing ? Difficulty.Medium : userLevel;
  const generated = retargetForMovement(
    generateTarget(bandFor(band, exercise), level, bestHold),
    written,
    exercise,
    level,
  );
  // A run is the one outing whose length is proposed from the hero's own month rather than from
  // the seeded band: the band said thirty minutes to everyone, including someone who has never
  // run. Runs only. A walk or a ride keeps its band, and so does a hero's own quest, which has no
  // `runHabit` to read. The one place this is decided, so the gallery card, the Home tile and the
  // quest screen cannot show three durations for one run.
  const proposal = runProposal(substitute, exercise, generated, journal);
  // The one birthplace of the number a hero is asked for: what they did last time, not only the
  // middle of the band. Never for an outing or a hero's own quest, which run as written.
  const progressed =
    substitute && !outing
      ? progressedSlots({
          band,
          generated,
          exercise,
          written,
          replacement,
          level,
          userLevel,
          journal,
        })
      : undefined;
  const target = proposal
    ? { ...generated, value: proposal.seconds }
    : (progressed?.served.target ?? generated);

  return {
    exercise,
    target,
    climb: climbFrom({
      band,
      written,
      rung,
      replacement,
      target,
      writtenTarget: progressed?.writtenSlot?.target,
      level,
      journal,
      catalogue,
    }),
    // What the slot would ask of the movement the quest wrote, when something else is served:
    // the band the template gives it, and its own record for a hold. It is what "Do X instead"
    // prescribes. Derived from the served rung's target it was the unit's default (10 reps, 30 s)
    // whenever the two are measured differently, and that default became the bar a rung is
    // earned on.
    // Only for a rung served in the written movement's place. A set-aside slot never offers the
    // written movement back that way, and an outing is neither stepped down nor prescribed off a
    // record, so both get nothing rather than a number computed under the wrong rules.
    asWritten: progressed?.writtenSlot?.target,
    targetWhy: proposal ? undefined : progressed?.served.why,
    walkRun: proposal?.walkRun === true,
    // In the target's own unit: a movement trained both ways has two records, and showing the
    // hold next to a rep target would be a number the hero cannot act on.
    ghost: journal.history.get(ghostKey(exercise.id, target.type)),
    setAsideFrom: replacement ? rung : undefined,
    stillSetAside: journal.setAside.has(exercise.id),
  };
}

/**
 * The rung just above `rung` on the written movement's path, and what the slot would ask of it.
 * Walked down from the written movement, the way `prerequisiteExerciseId` links a path, skipping a
 * retired rung as the ladder does. The written movement takes its own target ("Do X instead"), a
 * rung between gets the band at the hero's level in its unit, from its own record for a hold.
 */
/** The rung just above `rung` on the path down from `written`, retired rungs skipped. */
function rungAbove(
  written: Exercise,
  rung: Exercise,
  catalogue: Readonly<Record<number, Exercise>>,
): Exercise | undefined {
  const path: Exercise[] = [];
  const seen = new Set<number>();
  for (
    let x: Exercise | undefined = written;
    x && !seen.has(x.id);
    x = x.prerequisiteExerciseId == null ? undefined : catalogue[x.prerequisiteExerciseId]
  ) {
    seen.add(x.id);
    if (x.retiredAt == null || x.id === written.id) path.push(x);
  }
  const at = path.findIndex((x) => x.id === rung.id);
  return at > 0 ? path[at - 1] : undefined;
}

function climbFrom(input: {
  band: SlotBand;
  written: Exercise;
  rung: Exercise;
  replacement: Exercise | undefined;
  target: Target;
  writtenTarget: Target | undefined;
  level: UserLevel;
  journal: SlotJournal;
  catalogue: Readonly<Record<number, Exercise>>;
}): QuestExercise["climb"] {
  const { band, written, rung, replacement, target, writtenTarget, level, journal, catalogue } =
    input;
  if (replacement || rung.id === written.id) return undefined;
  const next = rungAbove(written, rung, catalogue);
  // "Don't suggest again" stops the path at this rung: the swap sheet hides it, so does the climb.
  if (!next || journal.setAside.has(next.id)) return undefined;
  const base = bandFor(band, rung);
  const top =
    base.type === target.type ? generateTarget({ ...base, min: base.max }, level).value : undefined;
  const climbTarget =
    next.id === written.id && writtenTarget
      ? writtenTarget
      : retargetForMovement(
          generateTarget(
            bandFor(band, next),
            level,
            journal.history.get(ghostKey(next.id, "time"))?.best,
          ),
          written,
          next,
          level,
        );
  return { exercise: next, target: climbTarget, ...(top === undefined ? {} : { top }) };
}

/**
 * One slot of a quest, resolved for this hero.
 *
 * Split out of `getQuestById` so the substitution (issue #33) does not push one function past
 * what anyone can hold in their head — the loop that calls this only has to know that a row
 * either opens a slot or adds a muscle to one.
 */
function buildSlot(
  r: SlotRow,
  ctx: {
    userLevel: UserLevel;
    journal: SlotJournal;
    catalogue: Readonly<Record<number, Exercise>>;
    substitute: boolean;
  },
): QuestExercise {
  const written: Exercise = {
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
    style: r.exStyle ?? "strength",
    secondsPerRep: r.exSecondsPerRep,
    pattern: r.exPattern ?? null,
    measure: r.exMeasure,
    perSide: r.exPerSide,
    // A slot's movement says whether it jumps like any other (`0070`). Left off this mapping,
    // a written Burpee read as "does not jump" on the one object a session runs.
    impact: r.exImpact,
    locomotion: r.exLocomotion,
    prerequisiteExerciseId: r.exPrerequisiteId,
    retiredAt: r.exRetiredAt,
    muscles: [],
  };

  const {
    exercise,
    target,
    ghost,
    setAsideFrom,
    stillSetAside,
    walkRun,
    asWritten,
    targetWhy,
    climb,
  } = resolveSlot({
    base: { type: r.targetType, min: r.targetMin, max: r.targetMax },
    written,
    userLevel: ctx.userLevel,
    journal: ctx.journal,
    catalogue: ctx.catalogue,
    substitute: ctx.substitute,
  });
  const isSubstituted = exercise.id !== r.exId;

  return {
    id: r.qexId,
    exercise,
    // A set-aside exercise that runs anyway says so, rather than breaking "won't be suggested
    // again" in silence. The reason picks the words: the hero's own quest was never going to be
    // substituted, a seeded one had nothing close enough.
    ...(stillSetAside
      ? { setAsideServed: ctx.substitute ? ("no_substitute" as const) : ("own_quest" as const) }
      : {}),
    // The quest's own art is *of the movement the template wrote*; on a substituted slot it
    // would illustrate the wrong exercise. Same call `applyQuestConfig` makes on a swap.
    images: isSubstituted ? [] : safeParseImages(r.imagesJson),
    target,
    ghost,
    ...(ctx.substitute
      ? { band: slotBand({ type: r.targetType, min: r.targetMin, max: r.targetMax }, written) }
      : {}),
    ...(targetWhy ? { targetWhy } : {}),
    ...(walkRun ? { walkRun: true as const } : {}),
    climb,
    // What the template asked for, when that is not what runs — the screens owe the hero an
    // explanation and a way back, and nothing else in the object can tell them. A set-aside slot
    // names what was set aside rather than what was written: that is the one the hero can put back.
    substitutedFor: setAsideFrom
      ? { ...movementRef(setAsideFrom), setAside: true }
      : isSubstituted
        ? {
            id: r.exId,
            enName: r.exEnName,
            frName: r.exFrName,
            deName: r.exDeName,
            esName: r.exEsName,
            ruName: r.exRuName,
            zhName: r.exZhName,
            imagePath: r.exImagePath,
            ...(asWritten ? { target: asWritten } : {}),
          }
        : undefined,
  };
}

export function movementRef(e: Exercise): MovementRef {
  return {
    id: e.id,
    enName: e.enName,
    frName: e.frName,
    deName: e.deName,
    esName: e.esName,
    ruName: e.ruName,
    zhName: e.zhName,
    imagePath: e.imagePath,
  };
}

async function dropClimbsWithoutKit(slots: QuestExercise[]): Promise<void> {
  if (!slots.some((slot) => slot.climb)) return;
  const saved = await preferences.getOwnedEquipment();
  const owned = saved === null ? null : new Set<EquipmentCode>(saved);
  for (const slot of slots) {
    if (slot.climb && !canDo(slot.climb.exercise.equipment, owned)) slot.climb = undefined;
  }
}

export async function getQuestById(id: number, userLevel: UserLevel): Promise<Quest | null> {
  // Join quests -> quest_exercises -> exercises -> exercise_muscles and aggregate.
  const rows = await db
    .select({
      ...questColumns(),

      qexId: questExercises.id,
      sortOrder: questExercises.sortOrder,
      targetType: questExercises.targetType,
      targetMin: questExercises.targetMin,
      targetMax: questExercises.targetMax,
      imagesJson: questExercises.imagesJson,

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
      exStyle: exercises.style,
      exSecondsPerRep: exercises.secondsPerRep,
      exPattern: exercises.pattern,
      exMeasure: exercises.measure,
      exPerSide: exercises.perSide,
      exImpact: exercises.impact,
      exLocomotion: exercises.locomotion,
      exPrerequisiteId: exercises.prerequisiteExerciseId,
      exRetiredAt: exercises.retiredAt,

      muscle: exerciseMuscles.muscle,
    })
    .from(quests)
    .innerJoin(questExercises, eq(questExercises.questId, quests.id))
    .innerJoin(exercises, eq(exercises.id, questExercises.exerciseId))
    .leftJoin(exerciseMuscles, eq(exerciseMuscles.exerciseId, exercises.id))
    .where(eq(quests.id, id))
    .orderBy(questExercises.sortOrder);

  const first = rows[0];
  if (!first) return null;

  // What the hero is actually working, per slot — a quest that names classical push-ups serves
  // wall push-ups to someone who has not earned the rungs below (issue #33) — and what they did
  // last time on it, which is also where a hold is prescribed from (60-75% of their maximum).
  // One journal read answers both, and nothing is fetched again mid-session.
  //
  // A hero-authored quest skips the ladder read: nothing may be substituted there, so the only
  // thing left to ask the journal for is the ghost.
  const substitute = !isUserQuest(first);
  const ids = rows.map((r) => r.exId);
  const userFreezeAt = substitute ? null : await frozenAt();
  const journal = substitute
    ? await loadSlotJournal(ids)
    : {
        ...QUEST_AS_WRITTEN,
        // Not substituted, but still read: the slot has to say when it runs a set-aside exercise.
        setAside: await loadSetAsideIds(),
        history: await getExerciseHistory([...new Set(ids)], undefined, userFreezeAt ?? undefined),
        ...(userFreezeAt == null ? {} : { freezeAt: userFreezeAt }),
      };

  // A substituted slot needs the whole movement, not the four fields the ladder carries: the
  // session prices it by `difficulty` and `secondsPerRep`, and the village counts its muscles.
  // `listExercises()` is promise-cached, so this is free after the first read anywhere.
  const substituted =
    journal.replaced.size > 0 || ids.some((id) => (journal.served.get(id) ?? id) !== id);
  const catalogue: Record<number, Exercise> = substituted
    ? Object.fromEntries((await listExercises()).map((e) => [e.id, e] as const))
    : {};

  const quest: Quest = {
    ...questHead(first, await preferences.getRestDefault()),
    exercises: [],
  };

  const byQuestExercise = new Map<number, QuestExercise>();

  for (const r of rows) {
    let qex = byQuestExercise.get(r.qexId);
    if (!qex) {
      qex = buildSlot(r, { userLevel, journal, catalogue, substitute });
      byQuestExercise.set(r.qexId, qex);
      quest.exercises.push(qex);
    }

    // The join carries the *written* movement's muscles; a substituted slot already arrived with
    // its own from the catalogue and must not collect the other one's.
    if (
      qex.exercise.id === r.exId &&
      isMuscleCode(r.muscle) &&
      !qex.exercise.muscles.includes(r.muscle)
    ) {
      qex.exercise.muscles.push(r.muscle);
    }
  }

  // "Too easy?" offers one rung up or nothing: never a movement the hero said they have no kit
  // for (a hero with no bar on Table Row was offered Inverted Row). Not two rungs either.
  await dropClimbsWithoutKit(quest.exercises);

  setCached(`quest:${id}:${userLevel}`, quest);
  return quest;
}

/**
 * Adventures that name this quest: active ones, and any with a run under way (a retired adventure
 * with an active run still plays its copied steps). A retired adventure with no run never blocks a
 * quest. Returns the titles of each, for the refusal sentence. Lives here and not in
 * `db/adventures.ts` because that file imports this one.
 */
export async function adventuresUsingQuest(
  questId: number,
  exec: typeof db | TransactionTx = db,
): Promise<
  {
    enTitle: string;
    frTitle: string;
    deTitle: string;
    esTitle: string;
    ruTitle: string;
    zhTitle: string;
  }[]
> {
  const named = exec
    .select({ id: adventureSteps.adventureId })
    .from(adventureSteps)
    .where(eq(adventureSteps.questId, questId));
  const running = exec
    .select({ id: adventureRuns.adventureId })
    .from(adventureRuns)
    .innerJoin(adventureRunSteps, eq(adventureRunSteps.runId, adventureRuns.id))
    .where(and(eq(adventureRuns.status, "active"), eq(adventureRunSteps.questId, questId)));
  return await exec
    .select({
      enTitle: adventures.enTitle,
      frTitle: adventures.frTitle,
      deTitle: adventures.deTitle,
      esTitle: adventures.esTitle,
      ruTitle: adventures.ruTitle,
      zhTitle: adventures.zhTitle,
    })
    .from(adventures)
    .where(
      or(
        and(eq(adventures.isActive, 1), inArray(adventures.id, named)),
        inArray(adventures.id, running),
      ),
    );
}

/** A quest an adventure still names cannot be deleted (the editor says which one). */
export class QuestInUseError extends Error {
  constructor() {
    super("Quest is a step of an adventure");
    this.name = "QuestInUseError";
  }
}

/**
 * The row, no tombstone: the half `honourTombstones` shares with `deleteQuest`.
 *
 * ponytail: a retired adventure, its steps, runs and fight survive this delete only because the app
 * runs with foreign_keys OFF (db/client.ts), while the schema says ON DELETE CASCADE on
 * adventures/adventure_steps/adventure_run_steps.questId. Turning the pragma on would erase them.
 * Fix by a migration dropping those three cascades before anyone does.
 */
export async function removeQuest(id: number, exec: typeof db | TransactionTx = db): Promise<void> {
  await exec.delete(quests).where(eq(quests.id, id));
}

export async function deleteQuest(id: number): Promise<void> {
  await transactionOrFallback(async (tx) => {
    if ((await adventuresUsingQuest(id, tx)).length > 0) throw new QuestInUseError();
    await writeContentTombstone(tx, "quests", id);
    await removeQuest(id, tx);
  });
  invalidateQuestTemplates(id);
}

export async function updateQuestMeta(
  id: number,
  patch: Partial<
    Pick<
      QuestTemplate,
      | "enTitle"
      | "frTitle"
      | "deTitle"
      | "esTitle"
      | "ruTitle"
      | "zhTitle"
      | "enDescription"
      | "frDescription"
      | "deDescription"
      | "esDescription"
      | "ruDescription"
      | "zhDescription"
      | "rounds"
      | "restSeconds"
      | "roundRestSeconds"
    >
  > & {
    /**
     * Widened from `QuestTemplate`, where readers default it to the placeholder path: null is a
     * real answer here — "this quest has no cover" — and the gallery paints a muscle-tinted
     * banner for it rather than a grey plate.
     */
    imagePath?: string | null;
  },
  exec: typeof db | TransactionTx = db,
): Promise<void> {
  await exec
    .update(quests)
    .set({
      ...patch,
      // Spread first, then re-state the bounded columns: `...patch` is a partial, so each one is
      // only touched when the caller actually sent it.
      ...(patch.rounds === undefined ? {} : { rounds: clampToRange(patch.rounds, ROUNDS_RANGE) }),
      ...(patch.restSeconds === undefined
        ? {}
        : { restSeconds: clampToRange(patch.restSeconds, REST_RANGE) }),
      ...(patch.roundRestSeconds === undefined || patch.roundRestSeconds === null
        ? {}
        : { roundRestSeconds: clampToRange(patch.roundRestSeconds, REST_RANGE) }),
      updatedAt: new Date(),
    })
    .where(eq(quests.id, id));

  invalidateQuestTemplates(id);
}

/**
 * A quest's slots, replaced whole, on whatever connection the caller holds. The one writer of
 * `quest_exercises`: the editor, a new quest and an imported one all go through it, so the clamp
 * on each target is the same three times.
 */
export async function writeQuestSlots(
  exec: typeof db | TransactionTx,
  questId: number,
  next: readonly QuestSlotDraft[],
): Promise<void> {
  // The slots belong to the quest row for sync: without a newer date here the other device
  // keeps its copy of the old ones.
  await exec.update(quests).set({ updatedAt: new Date() }).where(eq(quests.id, questId));
  await exec.delete(questExercises).where(eq(questExercises.questId, questId));
  if (next.length === 0) return;
  await exec.insert(questExercises).values(
    next.map((qex, i) => ({
      questId,
      exerciseId: qex.exerciseId,
      sortOrder: i,
      targetType: qex.baseTarget.type,
      targetMin: clampToRange(qex.baseTarget.min, targetRangeFor(qex.baseTarget.type, qex.style)),
      targetMax: clampToRange(qex.baseTarget.max, targetRangeFor(qex.baseTarget.type, qex.style)),
      imagesJson: JSON.stringify(qex.images ?? []),
    })),
  );
}

export async function setQuestExercises(questId: number, next: QuestSlotDraft[]): Promise<void> {
  // Through the shared queue, never a `db.transaction` of its own: that would open a BEGIN on the
  // connection while another caller's transaction is still awaiting there (`transactionOrFallback`).
  // Invalidated whatever the outcome: a read during the transaction may have cached the slots
  // half-written, and a rollback leaves that copy wrong.
  await transactionOrFallback((tx) => writeQuestSlots(tx, questId, next)).finally(() =>
    invalidateQuestTemplates(questId),
  );
}

// ------------------------------------------------------------
// Eligibility — what the app is allowed to put in front of this user
// ------------------------------------------------------------

const DIFFICULTY_RANK: Record<DifficultyCode, number> = { easy: 0, medium: 1, hard: 2 };
const LEVEL_BY_RANK: TrainingLevel[] = ["beginner", "regular", "advanced"];

/**
 * The level a quest is written for, derived from the difficulty of its exercises rather than
 * stored: quests have no level column, and one hard movement should not make a whole session
 * advanced. The upper median is used, so a lone easy finisher cannot soften a hard quest either.
 */
export function questTrainingLevel(difficulties: DifficultyCode[]): TrainingLevel {
  if (difficulties.length === 0) return "regular";

  const ranks = difficulties.map((d) => DIFFICULTY_RANK[d]).sort((a, b) => a - b);
  // The upper median, as the sentence above always said. `ceil(n / 2) - 1` is the lower one on an
  // even count, so two hard movements out of four rated "regular" and were offered to a beginner.
  const median = ranks[Math.floor(ranks.length / 2)];
  // In range by construction — the index comes from the array's own length — but the type
  // cannot see it. Falls back to the same value the empty case returns.
  return median === undefined ? "regular" : (LEVEL_BY_RANK[median] ?? "regular");
}

/**
 * Quest ids the app may suggest, given what the hero owns and where they are starting from.
 *
 * Three things are excluded, because they leave the user stuck or hurt rather than challenged:
 * equipment they do not have, advanced quests for someone who said they are a beginner, and
 * quests with a jump in them for a hero who is starting out (`startsGently`).
 * A "regular" hero still gets offered advanced work — that is a stretch, not a wall — though one
 * they have never done comes last among equals (`getSuggestedQuestsForWeakAreas`), and a hero who skipped the onboarding question (`null`) is only kept off jumps for three sessions.
 */
/**
 * ponytail: eligibility reads the template, so a quest the hero has swapped the barbell movement
 * out of is still hidden from them. Half-serves the case substitution exists for. Folding saved
 * swaps in means scanning `user_preferences` here, on a path Home hits on every mount — do it
 * when someone reports the quest staying hidden after they fixed it.
 */
export async function getEligibleQuestIds(
  options: {
    /**
     * Leave quests with a jump in. For the one caller that is answering a choice the hero made:
     * an oath sworn on a jump is not the app picking jumps for them.
     */
    allowJumps?: boolean;
  } = {},
): Promise<Set<number>> {
  // Sessions before today, not up to now: what the app may suggest must not change during the
  // day (`workoutsBeforeToday`).
  const [ownedEquipment, trainingLevel, sessions, rows] = await Promise.all([
    preferences.getOwnedEquipment(),
    preferences.getTrainingLevel(),
    workoutsBeforeToday(),
    db
      .select({
        questId: questExercises.questId,
        exerciseId: questExercises.exerciseId,
        difficulty: exercises.difficulty,
        equipment: exercises.equipment,
        impact: exercises.impact,
        author: quests.author,
      })
      .from(questExercises)
      .innerJoin(exercises, eq(exercises.id, questExercises.exerciseId))
      .innerJoin(quests, eq(quests.id, questExercises.questId)),
  ]);

  // Which slots would put a jump in front of this hero. Asked of the movement the slot would
  // *run* (`servedJumps`), which is the question the warm-up asks too: Jump Squat sits on a
  // ladder, so a hero who has not earned it gets Squat and the quest is fine, and one who has
  // earned it gets the jump. Only in a quest the app wrote: a hero's own is theirs to be
  // suggested. Read only for a hero who is kept off jumps (the first three sessions, and
  // beginners), and only for the slots that name a jump, which is a handful: Home asks this on
  // every mount.
  const gentle = !options.allowJumps && startsGently(trainingLevel, sessions);
  const jumps = gentle
    ? await servedJumps(rows.filter((row) => row.impact).map((row) => row.exerciseId))
    : new Set<number>();

  const byQuest = new Map<
    number,
    { difficulties: DifficultyCode[]; equipment: Set<EquipmentCode>; impact: boolean }
  >();
  for (const row of rows) {
    const entry = byQuest.get(row.questId) ?? {
      difficulties: [],
      equipment: new Set<EquipmentCode>(),
      impact: false,
    };
    entry.difficulties.push(row.difficulty);
    entry.equipment.add(row.equipment);
    entry.impact ||= row.author === ADMIN_CREATOR && jumps.has(row.exerciseId);
    byQuest.set(row.questId, entry);
  }

  const owned = ownedEquipment === null ? null : new Set<EquipmentCode>(ownedEquipment);
  const eligible = new Set<number>();

  for (const [questId, entry] of byQuest) {
    const hasKit = [...entry.equipment].every((code) => canDo(code, owned));
    // A hero who never answered and is new here is read like one who said they are starting:
    // their quests open at Easy (`startingDifficulty`), and an advanced one is no suggestion.
    const tooHard =
      isStartingOut(trainingLevel, sessions) &&
      questTrainingLevel(entry.difficulties) === "advanced";
    // A quest that would serve a jump is not what the app picks for someone starting out.
    const tooJumpy = entry.impact;

    if (hasKit && !tooHard && !tooJumpy) eligible.add(questId);
  }

  return eligible;
}

/**
 * The written jumps, among `exerciseIds`, whose slot would still run a jump for this hero.
 *
 * The slot's own answer, in the slot's own order (`resolveSlot`): what the hero set aside is
 * replaced first, then the rung they stand on. So a hero who set every jump aside is not kept
 * off the quests those jumps were written in, since nothing in them jumps any more; and a jump
 * set aside with nothing to stand in runs as written, and still counts.
 *
 * ponytail: only written jumps are asked about. A slot that names no jump could in principle be
 * handed one as a set-aside replacement of the same family; none of the seeded ladders does
 * that. Ask about every slot if a ladder ever puts a jump below a movement that is not one.
 */
async function servedJumps(exerciseIds: number[]): Promise<Set<number>> {
  if (exerciseIds.length === 0) return new Set();
  const [served, setAside, catalogue] = await Promise.all([
    currentRungFor(exerciseIds),
    loadSetAsideIds(),
    listExercises(),
  ]);
  const replaced = await loadReplacements(exerciseIds, served, setAside);
  const impact = new Set(catalogue.filter((e) => e.impact === true).map((e) => e.id));
  return new Set(exerciseIds.filter((id) => impact.has(replaced.get(id) ?? served.get(id) ?? id)));
}

/**
 * A quest the hero can train tonight that contains this movement.
 *
 * The bridge from an oath to a session: swearing "15 pull-ups" names an exercise, the ladder names
 * the rung to train for it, and this turns that rung into something to press play on. Without it
 * the objective the hero chose never reaches the content — Home would keep suggesting whatever
 * muscle was lagging instead.
 *
 * Seed content first, then the fewest exercises: a four-movement quest built around the rung beats
 * a twelve-movement circuit that happens to include it.
 */
export async function findQuestWithExercise(exerciseId: number): Promise<number | null> {
  // An oath sworn on a jump is the hero's own choice of a jump: the filter that keeps the app
  // from picking one for them must not leave that oath with no quest to offer.
  const sought = (await listExercises()).find((e) => e.id === exerciseId);
  const [eligible, rows] = await Promise.all([
    getEligibleQuestIds({ allowJumps: sought?.impact === true }),
    db
      .select({
        questId: questExercises.questId,
        exerciseId: questExercises.exerciseId,
        author: quests.author,
      })
      .from(questExercises)
      .innerJoin(quests, eq(quests.id, questExercises.questId)),
  ]);

  const byQuest = new Map<number, { size: number; hasIt: boolean; author: ContentOwner }>();
  for (const row of rows) {
    const entry = byQuest.get(row.questId) ?? { size: 0, hasIt: false, author: row.author };
    entry.size++;
    if (row.exerciseId === exerciseId) entry.hasIt = true;
    byQuest.set(row.questId, entry);
  }

  const pool = [...byQuest].filter(([id, entry]) => entry.hasIt && eligible.has(id));
  if (pool.length === 0) return null;

  pool.sort(
    ([idA, a], [idB, b]) =>
      Number(a.author === USER_QUEST_AUTHOR) - Number(b.author === USER_QUEST_AUTHOR) ||
      a.size - b.size ||
      idA - idB,
  );

  // `pool` is non-empty (guarded above), but the type does not say so.
  return pool[0]?.[0] ?? null;
}
