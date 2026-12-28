import assert from "node:assert/strict";
import { eq } from "drizzle-orm";

import { WARMUP_MOVEMENTS } from "../constants/warmup";
import {
  type DifficultyCode,
  type ExerciseStyle,
  movementPatterns,
  type QuestArchetype,
} from "../db/schema";
import { clientMock, createTestDb, ownEveryRung } from "./helpers/testDb";

/**
 * Content invariants — the hard constraints every seeded quest has to satisfy. This file is
 * where they live now: the plan that wrote them in prose is gone, the test is the rule.
 *
 * A quest's archetype is what it is meant to be, and it is now a column (`0019`) rather than a
 * map maintained inside this file: the app needs it too, to say what kind of session a card is
 * before the hero starts. Seeding a quest without one fails the first test below, which is the
 * point — the design intent has to be declared, not inferred.
 */
type Archetype = QuestArchetype;

/** Quests allowed to require equipment. Everything else must be fully equipment-free. */
const EQUIPMENT_QUESTS = new Set([
  "Tower Climb",
  "Climb the Titan's Tower",
  "Build the Stronghold",
  "The Iron Gauntlet Challenge",
  "The Crow's Ascent",
  "The Patient Ascent",
  "The Summit Trial",
  "The High Branch",
  "The Treetop",
  "The Deep Well",
  "The Roof Frame",
  "The Well Rope",
  "The Barn Beam",
]);

/** Archetypes whose identity IS repeating one pattern: a push day is a push day, core is core. */
const STACKING_ALLOWED = new Set<Archetype>(["strength", "skill", "core", "mobility"]);

const REST_RANGE: Record<Archetype, [number, number]> = {
  strength: [90, 120],
  skill: [90, 120],
  hypertrophy: [60, 90],
  circuit: [40, 50],
  metabolic: [30, 45],
  core: [40, 60],
  mobility: [25, 35],
};

/**
 * What a quest of a type is made of: the styles that carry it, and the least share of its exercises
 * they hold. Circuit and core take any style, so they have no line.
 * docs/gameplay/quests.md § Style and type.
 */
const STYLES_OF: Partial<Record<Archetype, { styles: ExerciseStyle[]; share: number }>> = {
  strength: { styles: ["strength", "calisthenics"], share: 1 },
  hypertrophy: { styles: ["strength", "calisthenics"], share: 1 },
  skill: { styles: ["calisthenics"], share: 1 },
  metabolic: { styles: ["cardio", "expedition"], share: 0.5 },
  mobility: { styles: ["yoga"], share: 0.5 },
};

const DIFFICULTY_RANK = { hard: 0, medium: 1, easy: 2 } as const;
const MOVEMENT_PATTERNS = [...movementPatterns];

const MIN_SECONDS = 8 * 60;
const MAX_SECONDS = 25 * 60;
const MOBILITY_MIN_SECONDS = 5 * 60;

/**
 * A way out has a window of its own, because the one above was written about circuits.
 *
 * Eight to twenty-five minutes is a sensible session of push-ups and it made the seeded walk
 * fifteen minutes, which a tester summed up as "he does that going to fetch his bread". Twenty
 * is the shortest outing worth putting shoes on for; sixty is as far as *shipped content* should
 * suggest to someone who opened the app yesterday. A hero may set themselves twelve hours
 * (`OUTING_TARGET_MAX`), which is a different question and answered elsewhere.
 */
const OUTING_MIN_SECONDS = 20 * 60;
const OUTING_MAX_SECONDS = 60 * 60;
const MAX_SETS_PER_MUSCLE = 12;

/** A seeded quest always has one; the fallback only keeps the helpers total. */
function archetypeOf(quest: { archetype: Archetype | null }): Archetype {
  return quest.archetype ?? "circuit";
}

/** One round through the quest = one set per exercise, so a muscle scores `rounds` per tag. */
function setsPerMuscle(quest: {
  rounds: number;
  exercises: { exercise: { muscles: string[] } }[];
}): Map<string, number> {
  const sets = new Map<string, number>();

  for (const qex of quest.exercises) {
    for (const muscle of qex.exercise.muscles) {
      sets.set(muscle, (sets.get(muscle) ?? 0) + quest.rounds);
    }
  }

  return sets;
}

describe("content invariants", () => {
  const t = createTestDb();

  beforeAll(() => {
    jest.resetModules();
    jest.doMock("../db/client", () => clientMock(t));
  });

  afterAll(() => {
    t.close();
  });

  async function loadQuests() {
    const quests = require("../db/quests") as typeof import("../db/quests");
    ownEveryRung(t);
    quests.invalidateQuestTemplates();
    const templates = await quests.listQuestTemplates();

    const loaded = await Promise.all(
      templates.map((tpl) => quests.getQuestById(tpl.id, quests.Difficulty.Medium)),
    );

    return loaded.filter((q): q is NonNullable<typeof q> => q !== null);
  }

  test("every seeded quest declares an archetype", async () => {
    const all = await loadQuests();
    expect(all.length).toBeGreaterThan(0);

    const undeclared = all.filter((q) => q.archetype === null).map((q) => q.enTitle);
    expect(undeclared).toEqual([]);
  });

  test("estimated duration stays inside the design window", async () => {
    const { estimateQuestSeconds } = require("../db/estimate") as typeof import("../db/estimate");
    const { isOutingQuest } = require("../db/expeditions") as typeof import("../db/expeditions");
    const all = await loadQuests();

    const outOfWindow = all
      .map((q) => {
        const seconds = estimateQuestSeconds({
          rounds: q.rounds,
          restSeconds: q.restSeconds,
          roundRestSeconds: q.roundRestSeconds,
          exercises: q.exercises.map((qex) => ({ exercise: qex.exercise, target: qex.target })),
        });
        // Which window this quest answers to. `isOutingQuest` is the strict predicate, the same
        // one the journal uses to decide a session was a walk: every slot outdoors. A mixed
        // quest is a workout with a walk in it and keeps the workout window.
        const outing = isOutingQuest(q);
        const min = outing
          ? OUTING_MIN_SECONDS
          : archetypeOf(q) === "mobility"
            ? MOBILITY_MIN_SECONDS
            : MIN_SECONDS;
        const max = outing ? OUTING_MAX_SECONDS : MAX_SECONDS;
        return { title: q.enTitle, seconds, ok: seconds >= min && seconds <= max };
      })
      .filter((r) => !r.ok);

    expect(outOfWindow).toEqual([]);
  });

  // Except the Cat-Cow that opens a mobility quest: stretches are held on a back that has moved.
  test("the hardest exercise comes first", async () => {
    const all = await loadQuests();

    const misordered = all
      .filter((q) => {
        const opens =
          archetypeOf(q) === "mobility" && q.exercises[0]?.exercise.enName === "Cat-Cow";
        const ranks = q.exercises
          .slice(opens ? 1 : 0)
          .map((qex) => DIFFICULTY_RANK[qex.exercise.difficulty]);
        return ranks.some((rank, i) => {
          const prev = ranks[i - 1];
          return prev !== undefined && prev > rank;
        });
      })
      .map((q) => `${q.enTitle}: ${q.exercises.map((e) => e.exercise.difficulty).join(" → ")}`);

    expect(misordered).toEqual([]);
  });

  test("a quest's exercises carry the styles of its type", async () => {
    const off = (await loadQuests()).flatMap((q) => {
      const rule = q.archetype && STYLES_OF[q.archetype];
      if (!rule) return [];
      const { styles, share } = rule;
      const fitting = q.exercises.filter((qex) => styles.includes(qex.exercise.style)).length;
      return fitting / q.exercises.length >= share ? [] : [`${q.enTitle} (${q.archetype})`];
    });

    expect(off).toEqual([]);
  });

  // `style` defaults to "strength" in the schema, so a seed that forgets it says nothing. These
  // are the styles the movement itself settles; strength against calisthenics stays a judgement.
  test("a seeded exercise's style agrees with its movement", async () => {
    const { listExercises } = require("../db/exercises") as typeof import("../db/exercises");
    const seeded = (await listExercises()).filter((e) => e.creator === "Admin");
    expect(seeded.length).toBeGreaterThan(0);

    const off = seeded.filter((e) => {
      if ((e.style === "yoga") !== (e.pattern === "mobility")) return true;
      if ((e.style === "expedition") !== (e.locomotion !== null)) return true;
      const breathless = e.impact || e.pattern === "locomotion";
      return e.style !== "expedition" && (e.style === "cardio") !== breathless;
    });

    expect(off.map((e) => `${e.enName} (${e.style})`)).toEqual([]);
  });

  test("every exercise declares a movement pattern", async () => {
    const all = await loadQuests();

    const undeclared = all.flatMap((q) =>
      q.exercises.filter((qex) => qex.exercise.pattern === null).map((qex) => qex.exercise.enName),
    );

    expect([...new Set(undeclared)]).toEqual([]);
  });

  test("consecutive exercises do not repeat a pattern", async () => {
    const all = await loadQuests();

    const offenders = all
      .filter((quest) => !STACKING_ALLOWED.has(archetypeOf(quest)))
      .flatMap((quest) =>
        quest.exercises.flatMap((qex, index) => {
          const prev = quest.exercises[index - 1]?.exercise;
          return prev && qex.exercise.pattern === prev.pattern
            ? [`${quest.enTitle}: ${prev.enName} → ${qex.exercise.enName} (${prev.pattern})`]
            : [];
        }),
      );

    expect(offenders).toEqual([]);
  });

  // The rule that was abandoned when muscles were the only vocabulary: every core quest reads
  // `abs` four times over and every cardio quest reads `legs`, so it could not be expressed.
  // Patterns can say it, and it is not relaxed for anyone.
  test("no pattern survives four consecutive exercises, anywhere", async () => {
    const all = await loadQuests();
    const offenders: string[] = [];

    for (const quest of all) {
      for (let i = 3; i < quest.exercises.length; i++) {
        const window = quest.exercises.slice(i - 3, i + 1).map((qex) => qex.exercise.pattern);
        // A core quest made of four core movements is the session, not a defect — but a
        // strength quest made of four pushes still is. The exemption is exactly that narrow:
        // the archetype has to name the very pattern being repeated.
        if (window[0] === archetypeOf(quest)) continue;
        if (window.every((p) => p !== null && p === window[0])) {
          offenders.push(`${quest.enTitle}: four in a row on ${window[0]}`);
        }
      }
    }

    expect(offenders).toEqual([]);
  });

  // Also previously impossible: `back` covers a pull-up, a hinge and a plank, so "has an
  // antagonist" false-positived on Climb the Titan's Tower. Patterns tell them apart.
  test("a strength or skill quest balances its lead with another pattern", async () => {
    const all = await loadQuests();
    const offenders: string[] = [];

    for (const quest of all) {
      const archetype = archetypeOf(quest);
      if (archetype !== "strength" && archetype !== "skill") continue;

      // One movement on purpose, six short tries: its programme alternates it with a day for legs and back.
      if (quest.enTitle === "The Clockmaker's Workshop") continue;

      const lead = quest.exercises[0]?.exercise.pattern;
      const balanced = quest.exercises.slice(1).some((qex) => qex.exercise.pattern !== lead);

      if (!balanced) offenders.push(`${quest.enTitle}: every exercise is ${lead}`);
    }

    expect(offenders).toEqual([]);
  });

  /**
   * A beginner who only pushes builds the front of the shoulder and nothing behind it (P-02).
   * The two that pushed got the Superman W rather than a row: Table Row and Towel Door Row are
   * tagged equipment-free but need a table or a door, the slot a beginner skips (`0073`).
   */
  test("a beginner quest that pushes also pulls", async () => {
    const { questTrainingLevel } = require("../db/quests") as typeof import("../db/quests");
    const all = await loadQuests();

    const offenders = all
      .filter(
        (q) => questTrainingLevel(q.exercises.map((qex) => qex.exercise.difficulty)) === "beginner",
      )
      .filter((q) => q.exercises.some((qex) => qex.exercise.pattern?.startsWith("push_")))
      .filter(
        (q) =>
          !q.exercises.some(
            (qex) => qex.exercise.pattern?.startsWith("pull_") && qex.exercise.equipment === "none",
          ),
      )
      .map((q) => q.enTitle);

    expect(offenders).toEqual([]);
  });

  test("no quest puts more than 12 sets on one muscle", async () => {
    const all = await loadQuests();

    const offenders = all.flatMap((quest) =>
      [...setsPerMuscle(quest)]
        .filter(([, count]) => count > MAX_SETS_PER_MUSCLE)
        .map(([muscle, count]) => `${quest.enTitle}: ${count} sets on ${muscle}`),
    );

    expect(offenders).toEqual([]);
  });

  test("rest matches the archetype", async () => {
    const all = await loadQuests();

    const offenders = all
      .filter((q) => {
        const [min, max] = REST_RANGE[archetypeOf(q)];
        return q.restSeconds < min || q.restSeconds > max;
      })
      .map((q) => `${q.enTitle}: ${q.restSeconds}s (${archetypeOf(q)})`);

    expect(offenders).toEqual([]);
  });

  /**
   * Substitution can only ever offer what the catalogue holds, so "can this hero swap out of a
   * movement they cannot do?" is a property of the *content*, not of the picker.
   *
   * It is not hypothetical: every seeded `pull_vertical` movement requires a bar, so a hero
   * without one has no same-pattern option at all on a Pull-ups slot — the ladder is the only
   * route out, and only walked to its end. This fails the moment someone seeds a pattern with no
   * equipment-free way down.
   */
  test("every movement has an equipment-free substitute that is worth explaining", async () => {
    const { listExercises } = require("../db/exercises") as typeof import("../db/exercises");
    const { rankSwapCandidates } =
      require("../constants/exerciseFilters") as typeof import("../constants/exerciseFilters");

    const all = await listExercises();
    expect(all.length).toBeGreaterThan(0);

    // An empty set, not null: the hero who answered "I own nothing" is the hard case.
    const stranded = all
      .filter(
        (ex) =>
          !rankSwapCandidates(all, ex, new Set()).some(
            (c) => c.reason !== null && c.exercise.equipment === "none",
          ),
      )
      .map((ex) => `${ex.enName} (${ex.pattern ?? "no pattern"})`);

    expect(stranded).toEqual([]);
  });

  /**
   * A movement tagged "No equipment" must not open its description by asking for some. Dips read
   * "Sans matériel" above "En appui sur deux barres parallèles ou un rebord stable" for a year,
   * and Dragon Flag led with a bench; both offered the free option, second, where a hero with
   * nothing has already stopped reading (`0063`).
   *
   * The rule is not machine-readable in general — a wall, a table and a door handle are all fine
   * to name — so this checks the two the audit found, and the point of it is that the migration
   * matched its rows: an `UPDATE … WHERE enName` that finds nothing changes nothing, silently.
   */
  test("the two movements that led with kit lead with what anyone has", async () => {
    const { listExercises } = require("../db/exercises") as typeof import("../db/exercises");
    const byName = new Map((await listExercises()).map((ex) => [ex.enName, ex]));

    expect(byName.get("Dip")?.enDescription).toMatch(/^Support yourself on a sturdy edge/);
    expect(byName.get("Dip")?.frDescription).toMatch(/^En appui sur un rebord stable/);
    expect(byName.get("Dragon Flag")?.enDescription).toMatch(/^Lying on the floor/);
    expect(byName.get("Dragon Flag")?.frDescription).toMatch(/^Allonge-toi au sol/);
    // And the tag itself stays where it is: `canDo` reads it, and a sturdy edge is furniture.
    expect(byName.get("Dip")?.equipment).toBe("none");
  });

  test("a quest is either equipment-free or a declared equipment quest", async () => {
    const all = await loadQuests();

    const offenders = all
      .filter((q) => q.exercises.some((qex) => qex.exercise.equipment !== "none"))
      .map((q) => q.enTitle)
      .filter((title) => !EQUIPMENT_QUESTS.has(title));

    expect(offenders).toEqual([]);
  });

  /**
   * `0039` gave every seed movement a unit of its own, backfilled from the quests. This is the
   * ratchet behind it: a future seed that prescribes a hold in reps — or a movement in both units
   * — would silently reopen "22 reps of Superman", so it fails here instead.
   */
  test("every seed movement declares how it is measured, and no quest disagrees", async () => {
    const exerciseApi = require("../db/exercises") as typeof import("../db/exercises");
    const seeds = (await exerciseApi.listExercises()).filter((e) => e.creator === "Admin");

    expect(seeds.filter((e) => e.measure === null).map((e) => e.enName)).toEqual([]);

    const slots = t.sqlite
      .prepare(
        `SELECT e.enName AS name, e.measure AS measure, qe.targetType AS slot
           FROM quest_exercises qe
           JOIN exercises e ON e.id = qe.exerciseId
           JOIN quests q ON q.id = qe.questId
          WHERE q.author = 'Admin' AND e.measure <> qe.targetType`,
      )
      .all() as { name: string; measure: string; slot: string }[];

    expect(slots).toEqual([]);
  });

  test("every exercise in the catalogue is used by at least one quest", async () => {
    const exerciseApi = require("../db/exercises") as typeof import("../db/exercises");
    const all = await loadQuests();

    const used = new Set(all.flatMap((q) => q.exercises.map((qex) => qex.exercise.id)));
    const catalogue = await exerciseApi.listExercises();
    // A rung under a used movement is served in its place (`resolveSlot`), so it is used too.
    const rows = t.sqlite
      .prepare("SELECT id, prerequisiteExerciseId AS under FROM exercises")
      .all() as { id: number; under: number | null }[];
    const under = new Map(rows.map((r) => [r.id, r.under]));
    for (const id of [...used]) {
      for (let at = under.get(id); at && !used.has(at); at = under.get(at)) used.add(at);
    }
    // Seed content only. `exercises` has held two populations since `0035`, and a hero-authored
    // movement is allowed to belong to no quest and to declare no pattern — these rules are
    // about the catalogue the app ships, not about what someone writes in it.
    const orphans = catalogue
      .filter((e) => e.creator === "Admin" && e.retiredAt === null) // a retired movement leaves its quests (0086)
      .filter((e) => !used.has(e.id))
      .map((e) => e.enName);

    expect(orphans).toEqual([]);
  });

  // What the exemption above owes back: the three expedition movements are checked for what is
  // actually true of them today, so "not in a quest" cannot quietly become "not anything".
  test("the expedition movements are held, unmuscled and locomotive", async () => {
    const exerciseApi = require("../db/exercises") as typeof import("../db/exercises");
    const cardio = (await exerciseApi.listExercises())
      .filter((e) => e.creator === "Admin" && e.style === "expedition")
      .sort((a, b) => a.enName.localeCompare(b.enName));

    expect(cardio.map((e) => e.enName)).toEqual([
      "Messenger's Run",
      "Outrider's Ride",
      "Warden's Walk",
    ]);

    // How each covers its ground (0049), and it is the only thing the price of a minute outside
    // is read from. Asserted by name because a walk seeded as a `run` would pay double on
    // identical GPS traces, and nothing else in the app would notice.
    expect(cardio.map((e) => e.locomotion)).toEqual(["run", "ride", "walk"]);

    for (const movement of cardio) {
      // Held, not counted: a substitution onto one of these runs in its own unit (0039).
      expect(movement.measure).toBe("time");
      expect(movement.pattern).toBe("locomotion");
      // No muscle rows, on purpose: an expedition converts to zero rep-equivalents, so a walk
      // tagged `legs` would show the balance card a leg trained for a volume of nothing.
      expect(movement.muscles).toEqual([]);
    }
  });

  /**
   * The three ways out, at the durations they are now seeded with (0050).
   *
   * The window test above only bounds them; these are the numbers themselves, because "45
   * minutes" is a content decision and a band whose midpoint drifts is a quest that quietly
   * changes what it asks for. `generateTarget` is deterministic — the midpoint of the band,
   * snapped to the stepper's five-second grid — so there is exactly one right answer per quest.
   */
  test("a way out suggests a walk, not an errand", async () => {
    const byTitle = new Map((await loadQuests()).map((q) => [q.enTitle, q]));

    // The run is the exception: its band still seeds thirty minutes, but what a hero is proposed
    // comes from their own month (`proposedRunSeconds`), and this hero has never run, so it is
    // the twenty-minute walk-run. `__tests__/outing-habit.test.ts` holds the rule case by case.
    for (const [title, minutes] of [
      ["The Warden's Round", 45],
      ["Word Must Travel", 20],
      ["The Long Reach", 45],
    ] as const) {
      const quest = byTitle.get(title);
      assert(quest, `${title} is not in the catalogue`);
      expect(quest.exercises[0]?.target).toEqual({ type: "time", value: minutes * 60 });
    }
  });

  // No "strength quests need an antagonist" test: the muscle taxonomy cannot express movement
  // patterns (`back` covers a pull-up, a hinge and a spinal-erector hold), so the rule either
  // false-positives on Climb the Titan's Tower — pull + hinge + core, all tagged `back` — or is
  // toothless. The defect it was written for (Forge's 4 straight push exercises) is caught twice
  // over by the four-in-a-row and the 12-sets-per-muscle tests above.

  // The finding the audit could only state in prose: the hinge was invisible because `legs`
  // covered a squat and a deadlift alike. Now it is a test — every pattern a hero can train
  // without equipment must have at least one quest they can reach without any.
  test("every movement pattern has an equipment-free quest", async () => {
    const all = await loadQuests();

    const covered = new Set(
      all
        .filter((q) => q.exercises.every((qex) => qex.exercise.equipment === "none"))
        .flatMap((q) => q.exercises.map((qex) => qex.exercise.pattern)),
    );

    // Vertical pulling needs a bar, and no amount of content design changes that.
    const uncoverable = new Set(["pull_vertical"]);
    const missing = MOVEMENT_PATTERNS.filter((p) => !covered.has(p) && !uncoverable.has(p));

    expect(missing).toEqual([]);
  });

  test("boss adventures declare hp, weakness and resistance", async () => {
    const schema = require("../db/schema") as typeof import("../db/schema");
    const rows = await t.db
      .select({
        enTitle: schema.adventures.enTitle,
        kind: schema.adventures.kind,
        hp: schema.adventures.bossTotalHp,
        weakness: schema.adventures.bossWeaknessMuscle,
        resistance: schema.adventures.bossResistanceMuscle,
      })
      .from(schema.adventures);

    expect(rows.length).toBeGreaterThan(0);

    const offenders = rows
      .filter((a) => a.kind === "boss")
      .filter((a) => !a.hp || !a.weakness || !a.resistance)
      .map((a) => a.enTitle);

    expect(offenders).toEqual([]);
  });

  /**
   * The one thing `0017` computed by hand and nothing re-checked since: a boss has to die on its
   * campaign's last step, at every difficulty.
   *
   * Damage is the work the hero did, and every target is scaled 0.75/1.0/1.25 by
   * `USER_LEVEL_MULTIPLIER`, so a pool tuned once at `medium` was unreachable on `easy` — the
   * campaign ran out of steps before the boss ran out of HP, `defeatedAt` was never written, and
   * the village banner never appeared. `getOrCreateBossFight` now scales the pool by the same
   * multiplier, which is what makes the three columns below agree.
   *
   * Nominal damage, crits left out: the rule is that the *floor* still kills. A pool above it passes
   * only if the hits as the app lands them, weakness and resistance included, empty it all the same.
   */
  test("every boss falls on its campaign's last step, at every difficulty", async () => {
    const schema = require("../db/schema") as typeof import("../db/schema");
    const { generateTarget } = require("../db/targets") as typeof import("../db/targets");
    const { computeDamage, scaleBossHp } =
      require("../db/bossFights") as typeof import("../db/bossFights");
    const { toRepEquivalent } = require("../db/workUnits") as typeof import("../db/workUnits");

    const steps = await t.db
      .select({
        title: schema.adventures.enTitle,
        hp: schema.adventures.bossTotalHp,
        weaknessMuscle: schema.adventures.bossWeaknessMuscle,
        resistanceMuscle: schema.adventures.bossResistanceMuscle,
        stepIndex: schema.adventureSteps.stepIndex,
        questId: schema.adventureSteps.questId,
        rounds: schema.quests.rounds,
      })
      .from(schema.adventures)
      .innerJoin(schema.adventureSteps, eq(schema.adventureSteps.adventureId, schema.adventures.id))
      .innerJoin(schema.quests, eq(schema.quests.id, schema.adventureSteps.questId))
      .where(eq(schema.adventures.kind, "boss"))
      .orderBy(schema.adventures.id, schema.adventureSteps.stepIndex);

    const exercises = await t.db
      .select({
        questId: schema.questExercises.questId,
        exerciseId: schema.questExercises.exerciseId,
        targetType: schema.questExercises.targetType,
        targetMin: schema.questExercises.targetMin,
        targetMax: schema.questExercises.targetMax,
        // Joined for the style alone: the boss-HP arithmetic below must weigh each slot the way
        // the app will, and `toRepEquivalent` now answers differently per style.
        style: schema.exercises.style,
        // A per-side slot lands both sides (`computeDamage`, `0068`).
        perSide: schema.exercises.perSide,
      })
      .from(schema.questExercises)
      .innerJoin(schema.exercises, eq(schema.exercises.id, schema.questExercises.exerciseId));

    const byQuest = new Map<number, typeof exercises>();
    for (const ex of exercises) {
      byQuest.set(ex.questId, [...(byQuest.get(ex.questId) ?? []), ex]);
    }

    const muscleRows = await t.db.select().from(schema.exerciseMuscles);
    /** The same step as `computeDamage` prices it against this boss. */
    const stepHits = (step: (typeof steps)[number], level: DifficultyCode) =>
      step.rounds *
      (byQuest.get(step.questId) ?? []).reduce((sum, ex) => {
        const { value } = generateTarget(
          { type: ex.targetType, min: ex.targetMin, max: ex.targetMax },
          level as never,
        );
        const full = { ...step, currentHp: 1e6, defeatedAt: null };
        const hit = computeDamage(full, {
          resultValue: value,
          targetValue: value,
          targetType: ex.targetType,
          muscles: muscleRows.filter((m) => m.exerciseId === ex.exerciseId).map((m) => m.muscle),
          style: ex.style,
          perSide: ex.perSide,
        });
        return sum + hit.damage;
      }, 0);

    /** What one step of this quest takes off the boss, at the targets this level prescribes. */
    const stepDamage = (questId: number, rounds: number, level: DifficultyCode) =>
      rounds *
      (byQuest.get(questId) ?? []).reduce((sum, ex) => {
        const target = generateTarget(
          { type: ex.targetType, min: ex.targetMin, max: ex.targetMax },
          level as never,
        );
        // The real style, never a stand-in. An earlier draft passed "strength" here with a
        // comment claiming seed quests carry no cardio slot; they carry eleven, and that one
        // hardcoded word is what let a change zeroing cardio pass this suite. A test bent to
        // stay green cannot see the thing it was written to see.
        return sum + toRepEquivalent(target.value, ex.targetType, ex.style, ex.perSide ? 2 : 1);
      }, 0);

    const byAdventure = new Map<string, { hp: number; steps: typeof steps }>();
    for (const row of steps) {
      if (row.hp == null) continue;
      const entry = byAdventure.get(row.title) ?? { hp: row.hp, steps: [] };
      entry.steps.push(row);
      byAdventure.set(row.title, entry);
    }

    expect(byAdventure.size).toBeGreaterThan(0);

    const levels: DifficultyCode[] = ["easy", "medium", "hard"];
    const offenders = [...byAdventure].flatMap(([title, { hp, steps: campaign }]) =>
      levels.flatMap((level) => {
        const pool = scaleBossHp(hp, level);
        const perStep = campaign.map((s) => stepDamage(s.questId, s.rounds, level));
        const total = perStep.reduce((a, b) => a + b, 0);
        const beforeLast = total - (perStep.at(-1) ?? 0);

        // The window is printed either way: whoever lands here next needs the number to seed, not
        // just the news that the old one is wrong.
        const window = `wants ${beforeLast + 1}..${total}, has ${pool}`;
        const landed = campaign.reduce((sum, s) => sum + stepHits(s, level), 0);
        if (pool > Math.max(total, landed))
          return [`${title} @${level}: survives the campaign — ${window}`];
        if (pool <= beforeLast)
          return [`${title} @${level}: dies before the last step — ${window}`];
        return [];
      }),
    );

    expect(offenders).toEqual([]);
  });

  test("adventures have at least two steps and never repeat a quest back to back", async () => {
    const schema = require("../db/schema") as typeof import("../db/schema");
    const rows = await t.db
      .select({
        title: schema.adventures.enTitle,
        stepIndex: schema.adventureSteps.stepIndex,
        questId: schema.adventureSteps.questId,
      })
      .from(schema.adventures)
      .innerJoin(schema.adventureSteps, eq(schema.adventureSteps.adventureId, schema.adventures.id))
      .orderBy(schema.adventures.id, schema.adventureSteps.stepIndex);

    const byAdventure = new Map<string, number[]>();
    for (const row of rows) {
      byAdventure.set(row.title, [...(byAdventure.get(row.title) ?? []), row.questId]);
    }

    expect(byAdventure.size).toBeGreaterThan(0);

    const offenders = [...byAdventure].flatMap(([title, questIds]) => {
      if (questIds.length < 2) return [`${title}: only ${questIds.length} step`];
      return questIds
        .slice(1)
        .flatMap((id, i) =>
          id === questIds[i] ? [`${title}: step ${i + 1} repeats step ${i}`] : [],
        );
    });

    expect(offenders).toEqual([]);
  });
  // The warm-up names its movements as strings and resolves them against this catalogue at
  // render time, so a rename or a merge (`0023` did both) silently degrades a step to an English
  // label with a placeholder image instead of failing. This is the check that notices.
  //
  // Swept from the exported pool rather than from built warm-ups: enumerating quest shapes only
  // ever covered the branches the test remembered to write, and a movement reachable by one rule
  // alone is exactly the one a rename breaks unseen.
  test("every warm-up movement exists in the catalogue", async () => {
    const { listExercises } = require("../db/exercises") as typeof import("../db/exercises");

    const catalogue = new Set((await listExercises()).map((e) => e.enName));

    expect(WARMUP_MOVEMENTS.filter((name) => !catalogue.has(name))).toEqual([]);
  });

  /**
   * The report: two days of "Traction scapulaire" in the warm-up of a hero who answered "sans
   * matériel" in Settings. `buildWarmup` had never read that answer, so the pull pools offered
   * Scapular Pull-Up and Inverted Row to everyone, and the quest gate that does read it
   * (`getEligibleQuestIds`) only ever guarded the quest, never the four minutes before it.
   *
   * Driven from the catalogue rather than from a list of the two names known today: a movement
   * added to a pool with a piece of kit behind it fails here, which is the only way this stays
   * true.
   */
  test("a hero who owns nothing is never warmed up with equipment", async () => {
    const { buildWarmup } = require("../constants/warmup") as typeof import("../constants/warmup");
    const { listExercises, unavailableMovements } =
      require("../db/exercises") as typeof import("../db/exercises");

    t.sqlite
      .prepare("INSERT OR REPLACE INTO user_preferences (key, value) VALUES (?, ?)")
      .run("ownedEquipment", "[]");

    const byName = new Map((await listExercises()).map((e) => [e.enName, e]));
    const unavailable = await unavailableMovements();
    // The guard is worth nothing if the hero could do everything anyway.
    expect(unavailable.size).toBeGreaterThan(0);

    const offenders = new Set<string>();
    for (const quest of await loadQuests()) {
      // Every rotation, not just the first: the offset is what decides which movement a phase
      // gets, and the reported one only surfaced on some of them.
      for (let sessionCount = 0; sessionCount < 12; sessionCount++) {
        for (const stepName of buildWarmup(quest, sessionCount, unavailable)) {
          const equipment = byName.get(stepName.exerciseName)?.equipment;
          if (equipment !== undefined && equipment !== "none") {
            offenders.add(`${stepName.exerciseName} (${equipment})`);
          }
        }
      }
    }

    expect([...offenders]).toEqual([]);

    t.sqlite.exec("DELETE FROM user_preferences");
  });

  /**
   * The report: "squats sautés" in the warm-up of a hero still on Squat. The quest slots of that
   * session had been walked down to the hero's rung by `currentRungFor` since issue #33; the
   * warm-up asked only about equipment, so it was a second answer to "what can this hero do".
   *
   * Asked of `currentRungFor` itself rather than of a list of names, on the hero with the most to
   * be kept from (an empty journal, the bottom of every chain), across every quest and rotation:
   * any movement added to a pool above the bottom of a path fails here, whoever adds it.
   */
  test("a hero on day one is never warmed up with a rung above their own", async () => {
    const { buildWarmup } = require("../constants/warmup") as typeof import("../constants/warmup");
    const { currentRungFor, listExercises, unavailableMovements } =
      require("../db/exercises") as typeof import("../db/exercises");

    const quests = await loadQuests();
    t.sqlite.exec("DELETE FROM completed_exercises");
    t.sqlite.exec("DELETE FROM completed_sessions");

    const catalogue = await listExercises();
    const byName = new Map(catalogue.map((e) => [e.enName, e]));
    const unavailable = await unavailableMovements();

    const prescribed = new Set<number>();
    for (const quest of quests) {
      for (let sessionCount = 0; sessionCount < 12; sessionCount++) {
        for (const step of buildWarmup(quest, sessionCount, unavailable)) {
          const ex = byName.get(step.exerciseName);
          if (ex) prescribed.add(ex.id);
        }
      }
    }

    const pool = WARMUP_MOVEMENTS.flatMap((name) => byName.get(name) ?? []);
    const rungs = await currentRungFor([...prescribed, ...pool.map((ex) => ex.id)]);
    const isAboveTheHero = (ex: { id: number }) => rungs.get(ex.id) !== ex.id;

    expect(
      catalogue.filter((ex) => prescribed.has(ex.id) && isAboveTheHero(ex)).map((ex) => ex.enName),
    ).toEqual([]);
    // The guard is worth nothing if no pool ever reached above the bottom of a path.
    expect(pool.filter(isAboveTheHero).length).toBeGreaterThan(0);

    ownEveryRung(t);
  });

  // A warm-up prepares; it does not train. Anything hard enough to cost the session is not a
  // warm-up movement, however well it fits the pattern the quest is about to load.
  test("no warm-up movement is a hard exercise", async () => {
    const { listExercises } = require("../db/exercises") as typeof import("../db/exercises");

    const byName = new Map((await listExercises()).map((e) => [e.enName, e]));
    const tooHard = WARMUP_MOVEMENTS.filter((name) => byName.get(name)?.difficulty === "hard");

    expect(tooHard).toEqual([]);
  });

  // The length rule is a proportion, so it can only be checked against real content: a quest
  // seeded tomorrow at forty minutes, or at four, is what would push the warm-up somewhere silly.
  // The literature asks for 5–10 min; the app buys specificity instead of length and keeps the
  // warm-up a quarter of the session, which is the trade `workout-best-practices.md` documents.
  test("every seeded quest gets a warm-up proportional to it", async () => {
    const { buildWarmup } = require("../constants/warmup") as typeof import("../constants/warmup");
    const { estimateQuestSeconds } = require("../db/estimate") as typeof import("../db/estimate");
    const all = await loadQuests();

    const { NON_REP_STYLE } = require("../db/workUnits") as typeof import("../db/workUnits");

    const offenders = all.flatMap((quest) => {
      // An outing is the one quest with no warm-up, deliberately: it warms up by leaving.
      if (quest.exercises.some((qex) => qex.exercise.style === NON_REP_STYLE)) {
        return buildWarmup(quest).length === 0
          ? []
          : [`${quest.enTitle}: an outing with a warm-up`];
      }

      const session = estimateQuestSeconds(quest);
      const warmup = buildWarmup(quest).reduce((sum, s) => sum + s.seconds, 0);
      const share = warmup / session;

      // Never under two minutes — the shortest warm-up the app has ever shipped — and never over
      // five and a half, nor more than a third of the session it precedes. The half minute above
      // five is the wrist step, which sits outside the length budget on purpose: the longest
      // quests that press vertically are exactly the ones that must not have it trimmed away.
      const ok = warmup >= 120 && warmup <= 330 && share <= 0.34;
      return ok ? [] : [`${quest.enTitle}: ${warmup}s warm-up on a ${session}s session`];
    });

    expect(offenders).toEqual([]);
  });

  // Every route up the ladder is named after the movement it ends on. A summit with no name still
  // renders — `pathName` returns null and the UI falls back to the movement — but the fallback is
  // there so a ladder edge added mid-flight leaves no hole on screen, not so naming can be
  // skipped. A path that speaks in coordinates is the thing this feature exists to end.
  test("every ladder summit has a path name", () => {
    const { PATH_NAMES } = require("../db/paths") as typeof import("../db/paths");

    const rows = t.sqlite
      .prepare("SELECT enName, prerequisiteExerciseId AS prereq, id FROM exercises")
      .all() as { enName: string; prereq: number | null; id: number }[];

    const isPrerequisite = new Set(rows.map((r) => r.prereq).filter(Boolean));
    const summits = rows.filter((r) => r.prereq !== null && !isPrerequisite.has(r.id));

    expect(summits.length).toBeGreaterThan(0);
    expect(summits.filter((s) => !PATH_NAMES[s.enName]).map((s) => s.enName)).toEqual([]);
  });

  // Issue #94. The ladder put Table Row one rung below Inverted Row while both were `medium` and
  // both descriptions described the same straight-body row, so the rung promised an easier
  // movement the content never gave. What makes a row easier is the lever, so the easier rung has
  // to be easier in the data and different in the words (`0053`).
  test("the table row is the easier row it sits below, and says why", () => {
    const rows = t.sqlite
      .prepare(
        "SELECT id, enName, difficulty, prerequisiteExerciseId AS prereq, enDescription, frDescription FROM exercises WHERE enName IN ('Table Row', 'Inverted Row') AND creator = 'Admin'",
      )
      .all() as {
      id: number;
      enName: string;
      difficulty: DifficultyCode;
      prereq: number | null;
      enDescription: string;
      frDescription: string;
    }[];
    const table = rows.find((r) => r.enName === "Table Row");
    const bar = rows.find((r) => r.enName === "Inverted Row");
    assert(table && bar);

    expect(bar.prereq).toBe(table.id);
    // This file ranks hardest first (`hard: 0`), so the easier row has the higher rank.
    expect(DIFFICULTY_RANK[table.difficulty]).toBeGreaterThan(DIFFICULTY_RANK[bar.difficulty]);
    expect(table.enDescription).toMatch(/bend your knees/);
    expect(table.frDescription).toMatch(/plie les genoux/);
    expect(bar.enDescription).toMatch(/legs straight/);
    expect(bar.frDescription).toMatch(/jambes tendues/);
  });

  // A ladder reads one way: the next rung is at least as hard. Within one movement pattern, a
  // rung labelled harder than the one it unlocks tells the hero to go down in order to go up.
  // Auditing #94 found two (Pike Push-Up and Hollow Body Hold, both `hard` below a `medium`),
  // whose labels were wrong rather than their ladders (`0054`). Across patterns the labels are
  // not comparable, so an edge that changes pattern is left alone.
  test("no rung is harder than the rung it unlocks, within a movement pattern", () => {
    const edges = t.sqlite
      .prepare(
        `SELECT c.enName AS rung, c.difficulty AS rungDifficulty, p.enName AS below, p.difficulty AS belowDifficulty
         FROM exercises c JOIN exercises p ON p.id = c.prerequisiteExerciseId
         WHERE c.creator = 'Admin' AND c.retiredAt IS NULL AND c.pattern = p.pattern`,
      )
      .all() as {
      rung: string;
      rungDifficulty: DifficultyCode;
      below: string;
      belowDifficulty: DifficultyCode;
    }[];

    expect(edges.length).toBeGreaterThan(0);
    // This file ranks hardest first (`hard: 0`): the rung below must not have the lower rank.
    const inverted = edges
      .filter((e) => DIFFICULTY_RANK[e.belowDifficulty] < DIFFICULTY_RANK[e.rungDifficulty])
      .map((e) => `${e.below} (${e.belowDifficulty}) -> ${e.rung} (${e.rungDifficulty})`);
    expect(inverted).toEqual([]);
  });

  // Rotation must not be able to change what the warm-up *is* — only which movements fill it.
  test("the session count never changes a warm-up's length or its wrist step", async () => {
    const { buildWarmup } = require("../constants/warmup") as typeof import("../constants/warmup");
    const all = await loadQuests();

    const offenders = all.flatMap((quest) => {
      const built = Array.from({ length: 12 }, (_, i) => buildWarmup(quest, i));
      const lengths = new Set(built.map((steps) => steps.length));
      const wrists = new Set(built.map((s) => s.some((x) => x.exerciseName === "Wrist Circles")));

      return lengths.size === 1 && wrists.size === 1 ? [] : [quest.enTitle];
    });

    expect(offenders).toEqual([]);
  });

  // A warm-up that ends on the movement its quest opens with is a movement held, a ten second
  // wait, and the same movement asked for again. Seeded quests that do it are the measure here
  // (Table Row, Jump Squat before the fix); the served-rung case, a day-one Wall Sit, is
  // `warmup-day-one`'s, since every rung is owned in this file. The length must not pay for it.
  test("no warm-up ends on the movement its quest opens with, and none is shorter for it", async () => {
    const { buildWarmup } = require("../constants/warmup") as typeof import("../constants/warmup");
    const all = await loadQuests();

    const offenders = all.flatMap((quest) => {
      const first = quest.exercises[0]?.exercise.enName;
      const unnamed = {
        ...quest,
        exercises: quest.exercises.map((qex, i) =>
          i === 0 ? { ...qex, exercise: { ...qex.exercise, enName: undefined } } : qex,
        ),
      };
      return Array.from({ length: 12 }, (_, i) => i).flatMap((i) => {
        const steps = buildWarmup(quest, i);
        const ends = steps.at(-1)?.exerciseName === first;
        const shorter = steps.length !== buildWarmup(unnamed, i).length;
        return ends || shorter ? [`${quest.enTitle} (${i}): ${first}`] : [];
      });
    });

    expect(offenders).toEqual([]);
  });

  // `0068` names its movements by `enName`, so a typo or a later rename leaves a one-sided
  // movement timed as one side again, without a sound. The warm-up's two are the ones it used to
  // keep in a list of its own.
  test("every movement marked per side exists, warm-up ones included", () => {
    const perSide = (
      t.sqlite
        .prepare("SELECT enName FROM exercises WHERE perSide = 1 AND creator = 'Admin'")
        .all() as { enName: string }[]
    ).map((r) => r.enName);

    expect(perSide.sort()).toEqual(
      [
        "Bulgarian Split Squat",
        "Fingertip Handstand",
        "One-Arm Handstand",
        "Pigeon Pose",
        "Pistol Squat",
        "Side Plank",
        "Single-Leg Deadlift",
        "Single-Leg Glute Bridge",
        "Thread the Needle",
        "Warrior Pose",
        "Weight-Shift Handstand",
        "World's Greatest Stretch",
      ].sort(),
    );
  });
});
