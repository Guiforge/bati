import { sql } from "drizzle-orm";
import {
  customType,
  index,
  int,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { uuidv7 } from "./uuid";

// ------------------------------------------------------------
// Exercises catalogue
// ------------------------------------------------------------

export const muscleCodes = ["arms", "back", "shoulder", "chest", "abs", "legs"] as const;
export type MuscleCode = (typeof muscleCodes)[number];

/**
 * What a movement *is*, independent of what it works. Muscles cannot express this: a pull-up and
 * a row are both `back`, a squat and a deadlift are both lower body. Every balance rule the
 * content plan wanted — no two consecutive exercises on one pattern, an antagonist in a strength
 * quest, an equipment-free option per pattern — is a statement about patterns, not muscles.
 */
export const movementPatterns = [
  "push_horizontal",
  "push_vertical",
  "pull_horizontal",
  "pull_vertical",
  "squat",
  "hinge",
  "core",
  "locomotion",
  "mobility",
] as const;
export type MovementPattern = (typeof movementPatterns)[number];

export const questArchetypes = [
  "strength",
  "skill",
  "hypertrophy",
  "circuit",
  "metabolic",
  "core",
  "mobility",
] as const;
export type QuestArchetype = (typeof questArchetypes)[number];

export const equipmentCodes = [
  "none",
  "pullup_bar",
  "dip_bar",
  "dumbbell",
  "barbell",
  "kettlebell",
  "band",
  "bench",
] as const;
export type EquipmentCode = (typeof equipmentCodes)[number];

export const difficultyCodes = ["easy", "medium", "hard"] as const;
export type DifficultyCode = (typeof difficultyCodes)[number];

export const questTargetTypes = ["reps", "time"] as const;
export type QuestTargetType = (typeof questTargetTypes)[number];

export const feedbackCodes = ["easy", "good", "hard"] as const;
export type FeedbackCode = (typeof feedbackCodes)[number];

// `expedition` is not a synonym for `cardio`, and the difference is load-bearing: cardio is
// what leaves you breathless — burpees, jumping jacks, mountain climbers, eight movements in
// eleven slots of six shipped quests — and it earns rep-equivalents like anything else.
// An expedition is what happens outside the walls, is measured in ground covered rather than
// repetitions, and converts to nothing in `db/workUnits.ts`. See docs/designs/expeditions.md.
export const exerciseStyles = ["strength", "calisthenics", "yoga", "cardio", "expedition"] as const;
export type ExerciseStyle = (typeof exerciseStyles)[number];

/**
 * How an expedition covers its ground (0049), and the only thing a minute outside is priced by.
 *
 * `difficulty` cannot answer this: easy/medium/hard is a judgement about one repetition, and a
 * road has none. Three ways out, three efforts per minute — see `LOCOMOTION_RATE` in `db/xp.ts`.
 * Null on every movement that is not an expedition.
 */
export const locomotionCodes = ["walk", "run", "ride"] as const;
export type Locomotion = (typeof locomotionCodes)[number];

/** Why a session ended, when it was not the normal way (`0083`). The reason and nothing more about it. */
export type StopReason = "pain";

/**
 * The two populations `exercises.creator` and `quests.author` tell apart, next to the columns
 * that hold them so nothing has to import the database client to know what "mine" means.
 *
 * Two values, and only ever two: this app has no accounts and no network (roadmap §7), so there
 * is never a third author to attribute. The union below is what keeps it that way — the columns
 * are `$type`d to it, so assigning anything else, a village name most of all, is a compile
 * error rather than a row that quietly re-partitions the table.
 */
export const ADMIN_CREATOR = "Admin";
export const USER_EXERCISE_CREATOR = "hero";

export const contentOwners = [ADMIN_CREATOR, USER_EXERCISE_CREATOR] as const;
export type ContentOwner = (typeof contentOwners)[number];

// User preferences table - stores onboarding and settings
export const userPreferences = sqliteTable("user_preferences", {
  id: int().primaryKey({ autoIncrement: true }),
  key: text().notNull().unique(),
  value: text().notNull(),
  updatedAt: int({ mode: "timestamp" }).$defaultFn(() => new Date()),
});

export const exercises = sqliteTable(
  "exercises",
  {
    id: int().primaryKey({ autoIncrement: true }),

    enName: text().notNull(),
    frName: text().notNull(),
    // German and Spanish since 0058, Russian since 0080, Chinese since 0081. Empty until a row is
    // translated, and `localizedText` reads an empty column as English, so an untranslated row is
    // never a blank card.
    deName: text().notNull().default(""),
    esName: text().notNull().default(""),
    ruName: text().notNull().default(""),
    zhName: text().notNull().default(""),
    enDescription: text().notNull(),
    frDescription: text().notNull(),
    deDescription: text().notNull().default(""),
    esDescription: text().notNull().default(""),
    ruDescription: text().notNull().default(""),
    zhDescription: text().notNull().default(""),

    // Store a simple asset path; UI can map it to `require()`.
    imagePath: text().notNull().default("assets/placeholder.jpg"),

    // The hero's movement's name off this database (0066): what device sync and a shared quest
    // file recognise it by, whatever it is renamed to. Null on seed rows, which are known by
    // `enName`. A uuid v7 (db/uuid.ts), set by the writers of hero rows and by nothing else.
    uuid: text(),

    // Who wrote this movement: seed content, or the hero. Never a display name — the village
    // name lives in `user_preferences`, and the partial indexes below partition on this column,
    // so a value that can change would re-partition the table under them.
    creator: text().notNull().default(ADMIN_CREATOR).$type<ContentOwner>(),

    // Stored as lowercase string: easy | medium | hard
    difficulty: text().notNull().default("medium").$type<DifficultyCode>(),

    // Minimal equipment requirements (used for filtering + UI hints)
    equipment: text().notNull().default("none").$type<EquipmentCode>(),

    // Training style for resource generation
    style: text().notNull().default("strength").$type<ExerciseStyle>(),

    // Movement family. Null only for user-authored content.
    pattern: text().$type<MovementPattern>(),

    // How this movement covers ground (0049). Null on everything that is not an `expedition`,
    // and `walk` on every hero-authored one: the editor does not offer the choice, because the
    // rate is read off this column and a hero picking `run` for a walk would be a free doubling
    // on identical GPS traces.
    locomotion: text().$type<Locomotion>(),

    // How this movement is measured — counted or held (0039). Null means the movement never said
    // (a hero's own, from before the column) and the quest slot's unit is trusted, as it always
    // was. Set, it outranks the slot: a substitution onto this movement runs in *its* unit.
    measure: text().$type<QuestTargetType>(),

    // The movement to own before this one — the variation ladder (0022). A hint on the exercise
    // screen, never a gate: nothing in the app is locked behind it.
    prerequisiteExerciseId: int(),

    // Done on one side, then the other (0068): the target is per side. A timed one runs twice
    // the target with a switch at halfway, and its result is logged per side.
    perSide: int({ mode: "boolean" }).notNull().default(false),

    // Both feet leave the ground (0070). Kept out of a beginner's warm-up and suggestions.
    impact: int({ mode: "boolean" }).notNull().default(false),

    // For rep-based targets: rough average seconds per repetition.
    // Used to estimate quest duration. (Time-based exercises ignore it.)
    secondsPerRep: int().notNull().default(3),

    // Retired, not deleted. Foreign keys are off on the device — db/client.ts issues no
    // `PRAGMA foreign_keys` — and nine queries innerJoin this table, so a hard delete silently
    // removes past volume, a village level and a personal record. Hero rows are retired
    // instead; only a row nothing has ever used is really deleted. Seed rows are null, except a
    // movement taken out of the seed content (Towel Door Row, 0086).
    retiredAt: int({ mode: "timestamp" }),

    createdAt: int({ mode: "timestamp" }).$defaultFn(() => new Date()),
    updatedAt: int({ mode: "timestamp" }).$defaultFn(() => new Date()),
  },
  (table) => ({
    // Two populations, two namespaces. A hero may name a movement "Dead Bug" whether or not an
    // official one exists, and a future content migration may seed "Dead Bug" whether or not a
    // hero took it. One global index made the second case an app that never opens again — see
    // `drizzle/0035_hero_exercises.sql` and `docs/architecture/exercise-ownership.md`.
    // Seed content only. Two official movements of the same name would be a content bug and
    // nothing else can tell them apart; two of the hero's cannot hurt anything, because nothing
    // in the app resolves an exercise by a hero name — `officialByName` filters to seed rows,
    // and every migration is held to the same side by the seed-migration guard. Hero-authored
    // quests carry no title index either, for the same reason: it is their catalogue.
    uuidUnique: uniqueIndex("exercises_uuid_unique").on(table.uuid),
    adminNameUnique: uniqueIndex("exercises_admin_name_unique")
      .on(table.enName)
      .where(sql`${table.creator} = 'Admin'`),
  }),
);

export const exerciseMuscles = sqliteTable(
  "exercise_muscles",
  {
    exerciseId: int()
      .notNull()
      .references(() => exercises.id, { onDelete: "cascade" }),
    muscle: text().notNull().$type<MuscleCode>(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.exerciseId, table.muscle] }),
    muscleIdx: index("exercise_muscles_muscle_idx").on(table.muscle),
  }),
);

// ------------------------------------------------------------
// Quests (workout sessions)
// ------------------------------------------------------------

export const quests = sqliteTable(
  "quests",
  {
    id: int().primaryKey({ autoIncrement: true }),

    enTitle: text().notNull(),
    frTitle: text().notNull(),
    deTitle: text().notNull().default(""),
    esTitle: text().notNull().default(""),
    ruTitle: text().notNull().default(""),
    zhTitle: text().notNull().default(""),
    enDescription: text().notNull(),
    frDescription: text().notNull(),
    deDescription: text().notNull().default(""),
    esDescription: text().notNull().default(""),
    ruDescription: text().notNull().default(""),
    zhDescription: text().notNull().default(""),

    // Same two values as `exercises.creator`, and for the same reason: never a display name.
    author: text().notNull().default(ADMIN_CREATOR).$type<ContentOwner>(),

    // The quest's name off this database (0066), as `exercises.uuid` is the movement's. Null on
    // seed quests, which are known by `enTitle`.
    uuid: text(),

    rounds: int().notNull().default(1),

    // Rest between sets (a "set" = one exercise target). In seconds.
    restSeconds: int().notNull().default(30),

    // The longer rest taken when a round ends, in seconds. Null means there is no separate round
    // rest and `restSeconds` applies there too — what every quest did before the column existed.
    roundRestSeconds: int(),

    // What kind of session this is meant to be — sets the rest range, the rep targets and how far
    // its exercises may stack. Null for user-authored quests.
    archetype: text().$type<QuestArchetype>(),

    // Main cover image for the quest
    imagePath: text(),

    createdAt: int({ mode: "timestamp" }).$defaultFn(() => new Date()),
    updatedAt: int({ mode: "timestamp" }).$defaultFn(() => new Date()),
  },
  (table) => ({
    uuidUnique: uniqueIndex("quests_uuid_unique").on(table.uuid),
  }),
);

export const questExercises = sqliteTable(
  "quest_exercises",
  {
    id: int().primaryKey({ autoIncrement: true }),

    questId: int()
      .notNull()
      .references(() => quests.id, { onDelete: "cascade" }),
    exerciseId: int()
      .notNull()
      .references(() => exercises.id, { onDelete: "cascade" }),

    sortOrder: int().notNull(),

    // Base target range used by `generateTarget`.
    targetType: text().notNull().$type<QuestTargetType>(),
    targetMin: int().notNull(),
    targetMax: int().notNull(),

    // JSON stringified array of image asset paths.
    imagesJson: text().notNull().default("[]"),
  },
  (table) => ({
    questIdx: index("quest_exercises_quest_idx").on(table.questId),
    sortUnique: uniqueIndex("quest_exercises_quest_sort_unique").on(table.questId, table.sortOrder),
  }),
);

// ------------------------------------------------------------
// Adventures (quest wrappers)
// ------------------------------------------------------------

export const adventures = sqliteTable(
  "adventures",
  {
    id: int().primaryKey({ autoIncrement: true }),

    // Adventure points to an existing quest template.
    questId: int()
      .notNull()
      .references(() => quests.id, { onDelete: "cascade" }),

    // Adventure-level narrative (can differ from the underlying quests).
    enTitle: text().notNull().default(""),
    frTitle: text().notNull().default(""),
    deTitle: text().notNull().default(""),
    esTitle: text().notNull().default(""),
    ruTitle: text().notNull().default(""),
    zhTitle: text().notNull().default(""),
    enDescription: text().notNull().default(""),
    frDescription: text().notNull().default(""),
    deDescription: text().notNull().default(""),
    esDescription: text().notNull().default(""),
    ruDescription: text().notNull().default(""),
    zhDescription: text().notNull().default(""),

    // Content attribution (user id / name or "Admin" for built-in content).
    author: text().notNull().default("Admin"),

    // Ordering in the gallery.
    sortOrder: int().notNull().default(0),

    // Future-proofing (boss/route/event...).
    kind: text().notNull().default("route"),

    // Soft flag to hide adventures without deleting content.
    isActive: int().notNull().default(1),

    // Main cover image for the adventure
    imagePath: text(),

    // Boss-specific fields (only used when kind = "boss")
    bossTotalHp: int(),
    bossWeaknessMuscle: text().$type<MuscleCode>(),
    bossResistanceMuscle: text().$type<MuscleCode>(),
    // The monster's own painting (assets/images/bosses/*), distinct from the campaign cover
    // above: a boss fight shows the thing you are hitting, not the poster for the journey.
    // Null falls back to imagePath, so a boss without art still renders.
    bossImagePath: text(),

    createdAt: int({ mode: "timestamp" }).$defaultFn(() => new Date()),
    updatedAt: int({ mode: "timestamp" }).$defaultFn(() => new Date()),

    // The adventure's name off this database (0076), as `quests.uuid` is the quest's. A uuid v7
    // (db/uuid.ts) set by db/heroAdventures.ts and nothing else. Null on every seeded row.
    uuid: text(),
    // The hero's words for their boss (0077), NULL on seeded rows and on a route: a name shown instead
    // of the painted one, and lines added to its pool. Written by db/heroAdventures.ts through
    // db/bossVoice.ts, read by db/bossFights.ts. The monster itself is still `bossImagePath`.
    // Moved into `hero_bosses` by 0079 and read by nothing since: NULL on every row that has been
    // through it. The columns stay (SQLite DROP COLUMN on a table sync merges is not worth the risk).
    bossName: text(),
    bossLinesJson: text(),
    // The hero's own boss this adventure ends on (0079), by `hero_bosses.uuid`. NULL: a seeded boss,
    // or a route.
    heroBossUuid: text(),
  },
  (table) => ({
    activeSortIdx: index("adventures_active_sort_idx").on(table.isActive, table.sortOrder),
    uuidUnique: uniqueIndex("adventures_uuid_unique").on(table.uuid),
    // Two populations, two namespaces (0076): the game's titles are unique among themselves only.
    adminTitleUnique: uniqueIndex("adventures_admin_title_unique")
      .on(table.enTitle)
      .where(sql`${table.author} = 'Admin'`),
  }),
);

/**
 * A boss the hero created (0079), beside their exercises, quests and adventures. Hero rows only.
 * Written by db/heroBosses.ts. The wiring in db/bossFights.ts reads it at fight time, so editing a
 * boss changes every adventure that ends on it.
 */
export const heroBosses = sqliteTable(
  "hero_bosses",
  {
    id: int().primaryKey({ autoIncrement: true }),
    // A uuid v7: the name that survives leaving this database, as `quests.uuid` is a quest's.
    uuid: text().notNull(),
    // Empty reads as the painted monster's own name.
    name: text().notNull(),
    // The painted monster its pictures fall back to, as `adventures.bossImagePath` writes it.
    monster: text().notNull(),
    weaknessMuscle: text().$type<MuscleCode>(),
    resistanceMuscle: text().$type<MuscleCode>(),
    // {"intro":[...],"idle":[...],...}, written by db/bossVoice.ts.
    linesJson: text(),
    // {"fresh":"data:...","wounded":...,"defeated":...,"legendary":...}, each optional.
    artJson: text(),
    createdAt: int({ mode: "timestamp" }).$defaultFn(() => new Date()),
    updatedAt: int({ mode: "timestamp" }).$defaultFn(() => new Date()),
  },
  (table) => ({
    uuidUnique: uniqueIndex("hero_bosses_uuid_unique").on(table.uuid),
  }),
);

export const adventureStepStatuses = ["locked", "active", "completed"] as const;
export type AdventureStepStatus = (typeof adventureStepStatuses)[number];

// `left`: the hero left the run (phase 0, D-34). Read by nothing that counts, never set back to active.
export const adventureRunStatuses = ["active", "finished", "left"] as const;
export type AdventureRunStatus = (typeof adventureRunStatuses)[number];

export const adventureSteps = sqliteTable(
  "adventure_steps",
  {
    id: int().primaryKey({ autoIncrement: true }),
    adventureId: int()
      .notNull()
      .references(() => adventures.id, { onDelete: "cascade" }),
    stepIndex: int().notNull(),
    questId: int()
      .notNull()
      .references(() => quests.id, { onDelete: "cascade" }),

    // Localized narratives (intro and outro).
    enNarrative: text().notNull().default(""),
    frNarrative: text().notNull().default(""),
    deNarrative: text().notNull().default(""),
    esNarrative: text().notNull().default(""),
    ruNarrative: text().notNull().default(""),
    zhNarrative: text().notNull().default(""),
    enOutroNarrative: text().notNull().default(""),
    frOutroNarrative: text().notNull().default(""),
    deOutroNarrative: text().notNull().default(""),
    esOutroNarrative: text().notNull().default(""),
    ruOutroNarrative: text().notNull().default(""),
    zhOutroNarrative: text().notNull().default(""),

    // Image for this specific step/chapter
    imagePath: text(),

    createdAt: int({ mode: "timestamp" }).$defaultFn(() => new Date()),
    updatedAt: int({ mode: "timestamp" }).$defaultFn(() => new Date()),
  },
  (table) => ({
    adventureIdx: index("adventure_steps_adventure_idx").on(table.adventureId),
    questIdx: index("adventure_steps_quest_idx").on(table.questId),
    orderUnique: uniqueIndex("adventure_steps_adventure_step_unique").on(
      table.adventureId,
      table.stepIndex,
    ),
  }),
);

export const adventureRuns = sqliteTable(
  "adventure_runs",
  {
    id: int().primaryKey({ autoIncrement: true }),
    adventureId: int()
      .notNull()
      .references(() => adventures.id, { onDelete: "cascade" }),
    status: text().notNull().default("active").$type<AdventureRunStatus>(),
    // If null: follow suggestion; if set: pins the whole campaign.
    difficultyOverride: text().$type<DifficultyCode>(),
    startedAt: int({ mode: "timestamp" }).$defaultFn(() => new Date()),
    finishedAt: int({ mode: "timestamp" }),
  },
  (table) => ({
    adventureIdx: index("adventure_runs_adventure_idx").on(table.adventureId),
  }),
);

export const adventureRunSteps = sqliteTable(
  "adventure_run_steps",
  {
    id: int().primaryKey({ autoIncrement: true }),
    runId: int()
      .notNull()
      .references(() => adventureRuns.id, { onDelete: "cascade" }),
    stepIndex: int().notNull(),
    questId: int()
      .notNull()
      .references(() => quests.id, { onDelete: "cascade" }),
    status: text().notNull().default("locked").$type<AdventureStepStatus>(),
    completedSessionId: int().references(() => completedQuest.id, {
      onDelete: "set null",
    }),
    startedAt: int({ mode: "timestamp" }),
    completedAt: int({ mode: "timestamp" }),
  },
  (table) => ({
    runIdx: index("adventure_run_steps_run_idx").on(table.runId),
    questIdx: index("adventure_run_steps_quest_idx").on(table.questId),
    orderUnique: uniqueIndex("adventure_run_steps_run_step_unique").on(
      table.runId,
      table.stepIndex,
    ),
    runStatusIdx: index("adventure_run_steps_run_status_idx").on(table.runId, table.status),
  }),
);

// ------------------------------------------------------------
// Completed workouts (history)
// ------------------------------------------------------------

export const completedQuest = sqliteTable(
  "completed_sessions",
  {
    id: int().primaryKey({ autoIncrement: true }),

    // If the session comes from a quest template, keep a link.
    questId: int().references(() => quests.id, { onDelete: "set null" }),

    // User level used to generate targets at the time of the session.
    userLevel: text().notNull().default("medium").$type<DifficultyCode>(),

    // Optional: total session duration.
    durationSeconds: int(),

    // XP earned for this session (resources/items are intentionally out of scope for now).
    xpEarned: int().notNull().default(0),
    // The part of `xpEarned` that was the day's quest bonus (`0071`). The bonus is gone and nothing
    // writes this any more; the column stays so the XP already paid stays on its rows.
    dailyBonusXp: int().notNull().default(0),

    // Optional: free text notes.
    notes: text().notNull().default(""),

    // User feedback on the session difficulty: 'easy', 'good', or 'hard'.
    feedback: text().$type<FeedbackCode>(),

    /**
     * The session's effort, 1-10 (`0092`), given on the victory screen beside the feeling
     * above. Null when the hero never rated it — the rating is a question, not a requirement —
     * and on every row saved before this file. Read back by `progressiveTarget` (`rpeStep`):
     * the one number that moves the next session's suggested load.
     */
    rpe: int(),

    // Whether this session achieved new personal records.
    hasNewRecords: int().notNull().default(0),

    /**
     * Which ones, as JSON: `[{"t":"exercise_max_reps","e":12}]` (`0051`).
     *
     * `hasNewRecords` is the flag the list filters on and stays the flag. This is what the badge
     * needs to say *what* it broke, which `checkForNewRecords` has always known at save time and
     * always threw away. Null on every row written before 0051, and on a session that set
     * nothing: an old row keeps its unlabelled badge rather than pretending the detail survived.
     */
    recordsJson: text("records_json"),

    // When the hero last corrected a set of this session, and last changed its feedback, after
    // saving it (`0072`). Null when nobody did. Device sync takes each from the side that wrote it
    // later, apart: a feedback tapped on one phone must not carry that phone's older sets over a
    // correction made on the other.
    setsEditedAt: int({ mode: "timestamp" }),
    feedbackEditedAt: int({ mode: "timestamp" }),
    // When the hero last rated the session's effort after saving it (`0092`), on its own stamp
    // for the same reason as the feedback's: device sync takes the rating from the side that
    // wrote it later, apart from the sets and the feeling.
    rpeEditedAt: int({ mode: "timestamp" }),
    // When the hero last wrote or cleared the note after saving (`0075`), on its own stamp for the
    // same reason. Null when nobody did.
    notesEditedAt: int({ mode: "timestamp" }),

    /**
     * Which part of the row is the hero's word, not Bati's measure (`0078`). Null: everything was
     * measured. `'session'`: a session written down after the fact, no exercises. `'distance'`: an
     * outing whose `leaguesM` was typed. Every reader that means *measured* filters on it
     * (`isMeasured`, `isWorkout` in `db/completed.ts`).
     */
    byHand: text().$type<"session" | "distance">(),
    // The name the hero gave a session written down ("gym"). Null otherwise (`0078`).
    label: text(),
    // When the hero last corrected a hand-written part after saving (`0078`), on its own stamp so
    // device sync takes the typed fields from the side that wrote them later.
    byHandEditedAt: int({ mode: "timestamp" }),

    // When the session was performed.
    performedAt: int({ mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),

    // The name this session keeps outside this database (0038). `id` is an AUTOINCREMENT
    // counter, so two phones both call a session `143`; this is what a row-by-row merge would
    // have to match on. Nullable only because `ADD COLUMN NOT NULL` wants a constant default —
    // the `$defaultFn` is what actually guarantees it, on every Drizzle insert.
    //
    // A net, not the writer: it cannot see `performedAt`, so it names the row after the moment
    // it was saved. (A hand entry whose day was corrected keeps its uuid, so `ORDER BY uuid` no
    // longer equals `ORDER BY performedAt` for it: nothing but a tie-break reads that order.) `createCompletedSession` overrides it with the moment it was *performed*,
    // which is what the 0038 backfill wrote and what keeps `ORDER BY uuid` sorting the journal.
    uuid: text().$defaultFn(() => uuidv7()),

    /**
     * Metres of ground this session actually credited, or null for a session that covered none.
     *
     * The reducer's answer (`src/gps/track.ts`), not a sum of `gps_points.distFromPrevCm`. Those
     * differ on purpose and the difference is the whole point of the reducer: a raw sum counts
     * drift while the hero stood still (6 m in 30 s on a phone flat on a desk) and counts the
     * length of a GPS teleport. Summing the raw column for leagues gave one run two lengths, the
     * one the hero read and a larger one that grew the village.
     *
     * Written once, by the one function that already decided it, at the moment the session is
     * saved. Null for every strength quest, and for a walk whose service never started.
     */
    leaguesM: int(),

    /**
     * Moving seconds this outing was credited, from the same reading as `leaguesM` above and
     * written by the same single writer at save.
     *
     * The recap used to fold `gps_points` back through the reducer to get it, which is a second
     * answer to a question the reducer already answered once — and the two part company when a
     * flush fails: `stores/expedition.ts` drops a batch of up to thirty fixes on a database
     * error, the distance still holds them and the replayed clock does not, so the pace between
     * them is wrong with nothing able to notice. Null on every outing saved before 0046, and on
     * every strength quest.
     */
    movingSeconds: int(),

    /**
     * Seconds of this GPS outing the signal did not witness and the day still paid (0089, R-02):
     * the gaps over 30 s, bounded by the clock and by the daily unwitnessed cap. Written once at
     * save, next to `movingSeconds`. Null before 0089, on an outing with no GPS at all (its
     * `durationSeconds` is the unwitnessed time) and on every workout.
     */
    untracedSeconds: int(),

    /**
     * Metres climbed on this outing (0052), from the same reading as `leaguesM` and written by the
     * same single writer at save. Null on a workout, on every outing saved before 0052, and on one
     * whose receiver never reported an altitude.
     */
    ascentM: int(),

    /**
     * Which kind of session this was, and how it covered its ground (0049). **Null means a
     * workout**, which is what every row written before that migration was.
     *
     * The rule is `isOutingQuest` in `db/expeditions.ts`, the strict one: every slot outdoors.
     * A mixed session — a walk and then push-ups in the yard — is null, because it contains
     * real work and its minutes belong in the training average.
     *
     * `leaguesM IS NOT NULL` was the nearest thing before this column and it is wrong twice: a
     * walk whose service never started writes null and reads as a workout, and a mixed session
     * writes leagues. Every aggregate that means *training* filters on this instead.
     */
    outing: text().$type<Locomotion>(),

    // Which install wrote the row — provenance, not identity (`db/preferences.ts`). Null on
    // every session logged before 0038: nothing here recorded it.
    originDevice: text(),

    // Minutes east of Greenwich at the moment of the session: Paris in summer is **+120**, the
    // opposite sign to `getTimezoneOffset()`. `dayKey()` buckets a session by the device's local
    // day and never wrote down which day that was, so a session arriving from another device
    // lands on the wrong calendar square with nothing able to notice.
    // `0 - x`, not `-x`: negating a zero offset yields `-0`, which every later `Object.is` or
    // strict comparison against a plain `0` answers false to.
    //
    // The same net as `uuid` above, with the same blind spot: today's offset, which is not the
    // session's the moment a summer save describes a winter workout. `createCompletedSession`
    // reads it off `performedAt`, like 0038 does.
    tzOffsetMin: int().$defaultFn(() => 0 - new Date().getTimezoneOffset()),
    // Why the session ended (`0083`): null is a normal end, and every row from before the column.
    // Only `countsForPlay` reads it.
    stopReason: text().$type<StopReason>(),
  },
  (table) => ({
    performedAtIdx: index("completed_sessions_performed_at_idx").on(table.performedAt),
    questIdx: index("completed_sessions_quest_idx").on(table.questId),
    uuidIdx: uniqueIndex("completed_sessions_uuid_unique").on(table.uuid),
  }),
);

export const completedExercises = sqliteTable(
  "completed_exercises",
  {
    id: int().primaryKey({ autoIncrement: true }),

    sessionId: int()
      .notNull()
      .references(() => completedQuest.id, { onDelete: "cascade" }),

    exerciseId: int()
      .notNull()
      .references(() => exercises.id),

    // For quests with multiple rounds; default 0 for a single pass.
    roundIndex: int().notNull().default(0),

    // Display/order within a round.
    sortOrder: int().notNull(),

    // What the user actually did.
    resultType: text().notNull().$type<QuestTargetType>(),
    resultValue: int().notNull(),
    // How many sides `resultValue` was done on (`0069`): 2 for a per-side set that worked both,
    // 1 otherwise. The figure stays one side's; work-unit sums multiply by this.
    sides: int().notNull().default(1),

    // Optional: what was asked (target) at the time.
    targetType: text().$type<QuestTargetType>(),
    targetValue: int(),
    // What the app prescribed before the hero touched the stepper (`0070`). Rung credit reads
    // this, the Journal shows `targetValue`, on purpose. Null on rows from before the column and
    // on outings; every read falls back to `targetValue`.
    prescribedValue: int(),
    // A set the ladder must not judge, neither clean nor missed (`0070`): a lowered target not
    // reached at the prescribed value, a movement left mid-session, or any set of a session
    // played in a running light week (a quest run at full volume excepted, D-52). `createCompletedSession`
    // is its one writer.
    ladderNeutral: int({ mode: "boolean" }).notNull().default(false),
    // Neutral for one reason only: a running light week lightened the quest (`0083`). Zero on a
    // movement left inside that week, which stays a skip, and on every row from before the column.
    lightWeekNeutral: int({ mode: "boolean" }).notNull().default(false),

    notes: text().notNull().default(""),
    performedAt: int({ mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => ({
    sessionIdx: index("completed_exercises_session_idx").on(table.sessionId),
    exerciseResultIdx: index("completed_exercises_exercise_result_idx").on(
      table.exerciseId,
      table.resultType,
      table.performedAt,
      table.resultValue,
    ),
    orderUnique: uniqueIndex("completed_exercises_session_round_sort_unique").on(
      table.sessionId,
      table.roundIndex,
      table.sortOrder,
    ),
  }),
);

// ------------------------------------------------------------
// Boss Fights (for adventures with kind = "boss")
// ------------------------------------------------------------

export const bossFights = sqliteTable(
  "boss_fights",
  {
    id: int().primaryKey({ autoIncrement: true }),
    adventureId: int()
      .notNull()
      .references(() => adventures.id, { onDelete: "cascade" }),
    // Total HP = sum of all exercise targets across all steps
    totalHp: int().notNull(),
    // Current HP remaining (persists across sessions)
    currentHp: int().notNull(),
    // Muscle group that deals bonus damage (1.5x). Written at creation and read by nothing: the
    // fight reads the adventure's (`adventures.bossWeaknessMuscle`), which a hero can change.
    weaknessMuscle: text().$type<MuscleCode>(),
    // Muscle group that deals reduced damage (0.5x). Same as above.
    resistanceMuscle: text().$type<MuscleCode>(),
    // Timestamp when boss was defeated (null if still alive)
    defeatedAt: int({ mode: "timestamp" }),
    createdAt: int({ mode: "timestamp" }).$defaultFn(() => new Date()),
    updatedAt: int({ mode: "timestamp" }).$defaultFn(() => new Date()),
  },
  (table) => ({
    adventureUnique: uniqueIndex("boss_fights_adventure_unique").on(table.adventureId),
  }),
);

export const bossDamageLog = sqliteTable(
  "boss_damage_log",
  {
    id: int().primaryKey({ autoIncrement: true }),
    bossFightId: int()
      .notNull()
      .references(() => bossFights.id, { onDelete: "cascade" }),
    completedSessionId: int().references(() => completedQuest.id, {
      onDelete: "set null",
    }),
    exerciseId: int().references(() => exercises.id, { onDelete: "set null" }),
    // Damage dealt (after weakness/resistance modifiers)
    damageDealt: int().notNull(),
    // Whether this was a critical hit (exceeded target)
    isCritical: int().notNull().default(0),
    // Muscle group that dealt the damage
    muscle: text().$type<MuscleCode>(),
    // The round the hit came from (0061), so a report can find the set behind it. Null before
    // 0061 and on the campaign's closing blow, which has no set.
    roundIndex: int(),
    createdAt: int({ mode: "timestamp" }).$defaultFn(() => new Date()),
  },
  (table) => ({
    fightIdx: index("boss_damage_log_fight_idx").on(table.bossFightId),
    sessionIdx: index("boss_damage_log_session_idx").on(table.completedSessionId),
  }),
);

// ------------------------------------------------------------
// Resources (Phase 2 - Village Economy)
// ------------------------------------------------------------

// Resource codes: Gold + Muscle Resources + Style Resources + Boss Token
export const resourceCodes = [
  "gold", // Universal currency (from all workouts)
  "wood", // Arms
  "stone", // Back
  "fire", // Chest
  "water", // Abs
  "wind", // Shoulders
  "grain", // Legs
  "mana", // Calisthenics
  "leaf", // Yoga
  "boss_token", // From defeating bosses
] as const;
export type ResourceCode = (typeof resourceCodes)[number];

// Muscle to resource mapping
export const muscleToResource: Record<MuscleCode, ResourceCode> = {
  arms: "wood",
  back: "stone",
  chest: "fire",
  abs: "water",
  shoulder: "wind",
  legs: "grain",
} as const;

// User's current resource inventory
export const resourceInventory = sqliteTable(
  "resource_inventory",
  {
    id: int().primaryKey({ autoIncrement: true }),
    // Resource type
    resource: text().notNull().$type<ResourceCode>(),
    // Current amount (always >= 0)
    amount: int().notNull().default(0),
    updatedAt: int({ mode: "timestamp" }).$defaultFn(() => new Date()),
  },
  (table) => ({
    resourceUnique: uniqueIndex("resource_inventory_resource_unique").on(table.resource),
  }),
);

// Transaction types for analytics
export const resourceTransactionTypes = ["earned", "spent", "bonus"] as const;
export type ResourceTransactionType = (typeof resourceTransactionTypes)[number];

// Resource transaction log (for analytics and debugging)
export const resourceTransactions = sqliteTable(
  "resource_transactions",
  {
    id: int().primaryKey({ autoIncrement: true }),
    // Resource type
    resource: text().notNull().$type<ResourceCode>(),
    // Amount changed (positive for earn/bonus, could be negative for spend)
    amount: int().notNull(),
    // Transaction type
    transactionType: text().notNull().default("earned").$type<ResourceTransactionType>(),
    // Optional: link to the session that earned this resource
    completedSessionId: int().references(() => completedQuest.id, {
      onDelete: "set null",
    }),
    // Optional: description/reason for the transaction
    reason: text().notNull().default(""),
    createdAt: int({ mode: "timestamp" }).$defaultFn(() => new Date()),
  },
  (table) => ({
    resourceIdx: index("resource_transactions_resource_idx").on(table.resource),
    sessionIdx: index("resource_transactions_session_idx").on(table.completedSessionId),
    createdAtIdx: index("resource_transactions_created_at_idx").on(table.createdAt),
  }),
);

// ------------------------------------------------------------
// Village Buildings
// ------------------------------------------------------------

// Building type codes matching muscle-to-building mapping
export const buildingCodes = [
  // Tier 1 - Starter (unlocked by default)
  "campfire",
  "tent",
  "training_dummy",
  // Tier 2 - Basic (muscle-related)
  "archery_range", // arms -> wood
  "quarry", // back -> stone
  "forge", // chest -> fire
  "well", // abs -> water
  "windmill", // shoulders -> wind
  "farm", // legs -> grain
  // Tier 2 - Special (style-related)
  "wizard_tower", // calisthenics -> mana
  "druid_grove", // yoga -> leaf
  // Tier 3 - Advanced (requires Tier 2 level 3)
  "watchtower", // arms upgrade
  "castle_wall", // back upgrade
  "armory", // chest upgrade
  "fountain", // abs upgrade
  "observatory", // shoulders upgrade
  "barn", // legs upgrade
  // Tier 4 - Legendary (deeds, not volume)
  "dragon_lair",
  "heroes_hall",
  "champion_arena",
  "high_road", // leagues -> the village's reach
] as const;
export type BuildingCode = (typeof buildingCodes)[number];

// Building tier for categorization
export const buildingTiers = [1, 2, 3, 4] as const;
export type BuildingTier = (typeof buildingTiers)[number];

// Mapping muscles to their related buildings
export const muscleToBuilding: Record<MuscleCode, BuildingCode> = {
  arms: "archery_range",
  back: "quarry",
  chest: "forge",
  abs: "well",
  shoulder: "windmill",
  legs: "farm",
};

// Mapping resources to their related buildings
export const resourceToBuilding: Record<ResourceCode, BuildingCode | null> = {
  wood: "archery_range",
  stone: "quarry",
  fire: "forge",
  water: "well",
  wind: "windmill",
  grain: "farm",
  mana: "wizard_tower",
  leaf: "druid_grove",
  gold: null,
  boss_token: null,
};

// Building definitions (static metadata)
export const buildingDefinitions: Record<
  BuildingCode,
  {
    tier: BuildingTier;
    emoji: string;
    relatedMuscle: MuscleCode | null;
    relatedStyle?: ExerciseStyle | null;
    unlockCondition: string; // Human-readable condition
    prerequisiteBuilding: BuildingCode | null;
    prerequisiteLevel: number | null;
  }
> = {
  // Tier 1 - Starter
  campfire: {
    tier: 1,
    emoji: "🔥",
    relatedMuscle: null,
    relatedStyle: null,
    unlockCondition: "default",
    prerequisiteBuilding: null,
    prerequisiteLevel: null,
  },
  tent: {
    tier: 1,
    emoji: "⛺",
    relatedMuscle: null,
    relatedStyle: null,
    unlockCondition: "default",
    prerequisiteBuilding: null,
    prerequisiteLevel: null,
  },
  training_dummy: {
    tier: 1,
    emoji: "🎯",
    relatedMuscle: null,
    relatedStyle: null,
    unlockCondition: "default",
    prerequisiteBuilding: null,
    prerequisiteLevel: null,
  },
  // Tier 2 - Basic muscle buildings
  archery_range: {
    tier: 2,
    emoji: "🏹",
    relatedMuscle: "arms",
    unlockCondition: "Train your arms for the first time",
    prerequisiteBuilding: null,
    prerequisiteLevel: null,
  },
  quarry: {
    tier: 2,
    emoji: "⛏️",
    relatedMuscle: "back",
    unlockCondition: "Train your back for the first time",
    prerequisiteBuilding: null,
    prerequisiteLevel: null,
  },
  forge: {
    tier: 2,
    emoji: "🔨",
    relatedMuscle: "chest",
    unlockCondition: "Train your chest for the first time",
    prerequisiteBuilding: null,
    prerequisiteLevel: null,
  },
  well: {
    tier: 2,
    emoji: "💧",
    relatedMuscle: "abs",
    unlockCondition: "Train your abs for the first time",
    prerequisiteBuilding: null,
    prerequisiteLevel: null,
  },
  windmill: {
    tier: 2,
    emoji: "🌬️",
    relatedMuscle: "shoulder",
    unlockCondition: "Train your shoulders for the first time",
    prerequisiteBuilding: null,
    prerequisiteLevel: null,
  },
  farm: {
    tier: 2,
    emoji: "🌾",
    relatedMuscle: "legs",
    unlockCondition: "Train your legs for the first time",
    prerequisiteBuilding: null,
    prerequisiteLevel: null,
  },
  // Tier 2 - Special style buildings
  wizard_tower: {
    tier: 2,
    emoji: "🧙",
    relatedMuscle: null,
    relatedStyle: "calisthenics",
    unlockCondition: "Complete a calisthenics exercise",
    prerequisiteBuilding: null,
    prerequisiteLevel: null,
  },
  druid_grove: {
    tier: 2,
    emoji: "🌿",
    relatedMuscle: null,
    relatedStyle: "yoga",
    unlockCondition: "Complete a yoga exercise",
    prerequisiteBuilding: null,
    prerequisiteLevel: null,
  },
  // Tier 3 - Advanced
  watchtower: {
    tier: 3,
    emoji: "🗼",
    relatedMuscle: "arms",
    unlockCondition: "Archery Range Level 3",
    prerequisiteBuilding: "archery_range",
    prerequisiteLevel: 3,
  },
  castle_wall: {
    tier: 3,
    emoji: "🏰",
    relatedMuscle: "back",
    unlockCondition: "Quarry Level 3",
    prerequisiteBuilding: "quarry",
    prerequisiteLevel: 3,
  },
  armory: {
    tier: 3,
    emoji: "⚔️",
    relatedMuscle: "chest",
    unlockCondition: "Forge Level 3",
    prerequisiteBuilding: "forge",
    prerequisiteLevel: 3,
  },
  fountain: {
    tier: 3,
    emoji: "⛲",
    relatedMuscle: "abs",
    unlockCondition: "Well Level 3",
    prerequisiteBuilding: "well",
    prerequisiteLevel: 3,
  },
  observatory: {
    tier: 3,
    emoji: "🔭",
    relatedMuscle: "shoulder",
    unlockCondition: "Windmill Level 3",
    prerequisiteBuilding: "windmill",
    prerequisiteLevel: 3,
  },
  barn: {
    tier: 3,
    emoji: "🏚️",
    relatedMuscle: "legs",
    unlockCondition: "Farm Level 3",
    prerequisiteBuilding: "farm",
    prerequisiteLevel: 3,
  },
  // Tier 4 - Legendary
  dragon_lair: {
    tier: 4,
    emoji: "🐉",
    relatedMuscle: null,
    relatedStyle: null,
    unlockCondition: "Defeat your first boss",
    prerequisiteBuilding: null,
    prerequisiteLevel: null,
  },
  heroes_hall: {
    tier: 4,
    emoji: "🏆",
    relatedMuscle: null,
    relatedStyle: null,
    unlockCondition: "Finish your first route",
    prerequisiteBuilding: null,
    prerequisiteLevel: null,
  },
  champion_arena: {
    tier: 4,
    emoji: "🏟️",
    relatedMuscle: null,
    relatedStyle: null,
    unlockCondition: "Fight a beaten boss again",
    prerequisiteBuilding: null,
    prerequisiteLevel: null,
  },
  // The only building that is not a bigger number: it upgrades the village's *reach*.
  //
  // `relatedStyle` is deliberately null even though `expedition` is the style that feeds it. A
  // `relatedStyle` here means "levelled by that style's work units", and expedition work units
  // are zero forever by design (db/workUnits.ts, NON_REP_STYLE). The road answers to leagues,
  // the second currency, and nothing converts between the two — docs/designs/expeditions.md.
  high_road: {
    tier: 4,
    emoji: "🧭",
    relatedMuscle: null,
    relatedStyle: null,
    unlockCondition: "Cover your first league beyond the walls",
    prerequisiteBuilding: null,
    prerequisiteLevel: null,
  },
};

// XP thresholds for building levels
export const buildingLevelThresholds: Record<number, number> = {
  1: 0, // Level 1 at 0 XP
  2: 100, // Level 2 at 100 XP
  3: 300, // Level 3 at 300 XP
  4: 600, // Level 4 at 600 XP
  5: 1000, // Level 5 at 1000 XP
  // Ranks 6 to 10 (V-03, "hold for five years"): 2 400 / 4 800 / 10 000 / 20 000 / 40 000. Ranks 6
  // and 7 keep the 0.8-scaled curve so the Forge of the design state B (2 433 chest units) stands
  // at rank 6; 8 to 10 stretch so a regular hero reaches the top of a volume building late.
  6: 2400,
  7: 4800,
  8: 10000,
  9: 20000,
  10: 40000,
};

// Village buildings table (player's building state)
export const villageBuildings = sqliteTable(
  "village_buildings",
  {
    id: int().primaryKey({ autoIncrement: true }),
    buildingType: text().notNull().$type<BuildingCode>(),
    level: int().notNull().default(1),
    xp: int().notNull().default(0), // Progress toward next level
    isUnlocked: int({ mode: "boolean" }).notNull().default(false),
    unlockedAt: int({ mode: "timestamp" }),
    updatedAt: int({ mode: "timestamp" }).$defaultFn(() => new Date()),
  },
  (table) => ({
    buildingTypeUnique: uniqueIndex("village_buildings_type_unique").on(table.buildingType),
  }),
);

// Village stats table (aggregate stats for the village)
export const villageStats = sqliteTable("village_stats", {
  id: int().primaryKey({ autoIncrement: true }),
  prestigeScore: int().notNull().default(0),
  totalBuildingsUnlocked: int().notNull().default(0),
  highestBuildingLevel: int().notNull().default(1),
  updatedAt: int({ mode: "timestamp" }).$defaultFn(() => new Date()),
});

// ------------------------------------------------------------
// Expeditions: the ground covered
// ------------------------------------------------------------

/**
 * One accepted GPS fix, as it came off the receiver.
 *
 * Raw on purpose. The filters in `src/gps/track.ts` are a reading of this table, not a gate in
 * front of it: a rule tuned against real data cannot be re-tuned once the data was recorded
 * through it. So a teleport, a paused stretch and a drifting stop are all in here, and it is
 * the reducer's job to say what they meant.
 *
 * `WITHOUT ROWID` with `(sessionId, t)` as the key: this is the one table in the app that grows
 * per second rather than per set, and the rows are only ever read in time order for one session.
 * About 180 kB an hour at 1 Hz, against roughly 450 kB for the same rows in a table with an
 * autoincrement id and a secondary index nothing would use.
 *
 * Scaled integers, and the scale is in the column name so nothing has to remember it. Floats
 * were the alternative and were refused for the reason `lat_e7` exists everywhere else in this
 * business: 1e-7 degrees is about a centimetre, which is far finer than any consumer receiver,
 * and an integer cannot quietly lose the last digit on the way through a JSON bridge.
 */
/**
 * Sessions the hero deleted on this device, by uuid (0064). Device sync reads it so that another
 * device still holding one is not mistaken for being ahead, and the deletion is not undone by
 * taking its version. See `compareWithPeer` in db/backup.ts.
 */
export const deletedSessions = sqliteTable("deleted_sessions", {
  uuid: text().primaryKey(),
  deletedAt: int({ mode: "timestamp" }).notNull(),
});

/** Hero quests and movements deleted on this device, by uuid (0074). See `deleted_sessions`. */
export const deletedContent = sqliteTable("deleted_content", {
  uuid: text().primaryKey(),
  deletedAt: int({ mode: "timestamp" }).notNull(),
});

/** A BLOB column, as the bytes the driver hands over (`Uint8Array`: expo-sqlite, and a Buffer in tests). */
const bytes = customType<{ data: Uint8Array; driverData: Uint8Array }>({
  dataType: () => "blob",
});

/**
 * Companions (0082): two phones that share a secret. `name` is what this hero calls the other and is
 * never sent. `secret` leaves this database only inside a sealed backup or sync (`scrubPairs`), or the
 * phone's own system backup, which takes the whole database.
 */
export const pairs = sqliteTable("pairs", {
  id: text().primaryKey(),
  secret: text().notNull(),
  name: text().notNull(),
  selfId: text().notNull(),
  peerId: text(),
  createdAt: int({ mode: "timestamp" }).notNull(),
  updatedAt: int({ mode: "timestamp" }).notNull(),
  /** This hero's weekly goal, frozen when the pair was written (0085). */
  goal: int().notNull().default(2),
  /** "Compare our weeks", local to this hero and never sent (0085). */
  duel: int({ mode: "boolean" }).notNull().default(false),
  /** Phone B's pairing answer, until a week from A proves A has it (0085). */
  reply: bytes(),
});

/**
 * What a companion said about one ISO week (0085): their latest envelope, and when this phone saw
 * the boss fall. `fallenAt` is never cleared; the companion's columns go NULL on an unlink and in a
 * plaintext copy.
 */
export const duoWeeks = sqliteTable(
  "duo_weeks",
  {
    pairId: text().notNull(),
    isoYear: int().notNull(),
    isoWeek: int().notNull(),
    stamp: int(),
    goal: int(),
    paused: int({ mode: "boolean" }),
    /** JSON, seven counts, Monday first. */
    days: text(),
    fallenAt: int({ mode: "timestamp" }),
  },
  (table) => ({ pk: primaryKey({ columns: [table.pairId, table.isoYear, table.isoWeek] }) }),
);

/**
 * A link invitation waiting for its answer (0084). `privateKey` stays on this device and goes when the
 * answer comes or after seven days (`sweepExpiredInvites`).
 */
export const pairInvites = sqliteTable("pair_invites", {
  id: text().primaryKey(),
  privateKey: text().notNull(),
  selfId: text().notNull(),
  madeAt: int({ mode: "timestamp" }).notNull(),
});

/**
 * What this phone wrote to Health Connect (0087): the session, and the client record version
 * Health Connect holds for it. Local to the phone, out of every backup and every sync, see
 * `src/healthExport/sync.ts`.
 */
export const healthExport = sqliteTable("health_export", {
  sessionUuid: text().primaryKey(),
  version: int().notNull(),
  // The record holds the outing's route (0088). Chosen at the first write, kept on every rewrite.
  route: int({ mode: "boolean" }).notNull().default(false),
  // Why Health Connect refused this version (0088); null when it holds it.
  failed: text(),
});

/**
 * Photos of a session or an outing (0075), by the session's uuid. A removed one keeps its row, with
 * `image` empty, so the other device learns of it. `updatedAt` and `deletedAt` are epoch seconds,
 * plain ints: compared in SQL with `unixepoch()` stamps.
 */
export const sessionPhotos = sqliteTable(
  "session_photos",
  {
    uuid: text().primaryKey(),
    sessionUuid: text().notNull(),
    sortOrder: int().notNull(),
    /** The JPEG, re-encoded by `encodePhoto` (no EXIF). Empty once removed. */
    image: bytes().notNull(),
    updatedAt: int().notNull(),
    deletedAt: int(),
  },
  (table) => ({ sessionIdx: index("session_photos_session_idx").on(table.sessionUuid) }),
);

export const gpsPoints = sqliteTable(
  "gps_points",
  {
    /** The session's uuid, minted at session start — see `SavedSessionState`. */
    sessionId: text().notNull(),
    /** Epoch milliseconds from `Location.getTime()`, the system clock. */
    t: int().notNull(),
    latE7: int().notNull(),
    lonE7: int().notNull(),
    /** Centimetres. Null when the fix carried no altitude, which is common indoors. */
    eleCm: int(),
    /**
     * Centimetres of barometric height, smoothed natively. Relative only, never compared with
     * `eleCm`. Null on phones without a barometer and on every point before migration 0065.
     */
    baroCm: int(),
    /** Decimetres of horizontal accuracy. Never null: a fix without it is dropped natively. */
    accDm: int().notNull(),
    /** Centimetres per second. Null when the fix carried no speed. */
    speedCms: int(),
    /** Metres from the previous accepted fix, as `Location.distanceTo` measured it. */
    distFromPrevCm: int().notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.sessionId, table.t] }),
  }),
);
