import assert from "node:assert/strict";

import type { ExerciseGhost } from "@/db/personalRecords";
import type { Quest } from "@/db/quests";
import { Difficulty, targetRangeFor } from "@/db/targets";
import { clientMock, createTestDb, ownEveryRung } from "./helpers/testDb";

// questConfig reaches the preferences table, which pulls in the native client: the same
// mock every other db test uses keeps this one honest about what it imports.
const t = createTestDb();

// The quest as authored, not as prescribed to a day-one beginner — see `ownEveryRung`.
ownEveryRung(t);

jest.resetModules();
jest.doMock("../db/client", () => clientMock(t));

const {
  applyQuestConfig,
  dropSlotSwap,
  getQuestConfig,
  hasQuestOverrides,
  indexExercises,
  loadConfiguredQuest,
  parseQuestConfig,
  saveQuestConfig,
  clearQuestConfig,
} = require("../db/questConfig") as typeof import("../db/questConfig");

function makeQuest(): Quest {
  const exercise = {
    id: 1,
    uuid: null,
    enName: "Squat",
    frName: "Squat",
    deName: "Squat",
    esName: "Squat",
    ruName: "Squat",
    zhName: "Squat",
    enDescription: "",
    frDescription: "",
    deDescription: "",
    esDescription: "",
    ruDescription: "",
    zhDescription: "",
    imagePath: "assets/placeholder.jpg",
    creator: "Admin",
    difficulty: "medium" as const,
    equipment: "none" as const,
    style: "strength" as const,
    secondsPerRep: 3,
    pattern: null,
    measure: null,
    perSide: false,
    locomotion: null,
    prerequisiteExerciseId: null,
    retiredAt: null,
    muscles: [],
  };

  return {
    id: 7,
    uuid: null,
    enTitle: "Test",
    frTitle: "Test",
    deTitle: "Test",
    esTitle: "Test",
    ruTitle: "Test",
    zhTitle: "Test",
    enDescription: "",
    frDescription: "",
    deDescription: "",
    esDescription: "",
    ruDescription: "",
    zhDescription: "",
    author: "Admin",
    rounds: 3,
    restSeconds: 30,
    roundRestSeconds: null,
    archetype: null,
    imagePath: "assets/placeholder.jpg",
    exercises: [
      {
        id: 11,
        exercise,
        // Quest-specific art *of this movement* — the thing a substitution has to drop.
        images: ["assets/squat_a.webp"],
        target: { type: "reps", value: 10 },
        ghost: { last: 18, best: 25, at: 0, bestAt: 0, seasonBest: 25, recent: [] },
      },
      { id: 12, exercise, images: [], target: { type: "time", value: 30 } },
    ],
  };
}

/** A different movement, to put in a slot. */
const dip: Quest["exercises"][number]["exercise"] = {
  id: 2,
  uuid: null,
  enName: "Dip",
  frName: "Dip",
  deName: "Dip",
  esName: "Dip",
  ruName: "Dip",
  zhName: "Dip",
  enDescription: "",
  frDescription: "",
  deDescription: "",
  esDescription: "",
  ruDescription: "",
  zhDescription: "",
  imagePath: "assets/dip.jpg",
  creator: "Admin",
  difficulty: "hard",
  equipment: "none",
  style: "calisthenics",
  secondsPerRep: 3,
  pattern: "push_vertical",
  measure: null,
  perSide: false,
  locomotion: null,
  prerequisiteExerciseId: null,
  retiredAt: null,
  muscles: ["arms"],
};

const CATALOGUE = indexExercises([dip]);
/** No swapped-in movement has a history unless a test gives it one. */
const NO_SWAPS = { history: new Map<string, ExerciseGhost>() };

describe("db/questConfig", () => {
  afterAll(() => {
    t.close();
  });

  test("parse falls back instead of trusting stored text", () => {
    expect(parseQuestConfig(null)).toBeNull();
    expect(parseQuestConfig("not json")).toBeNull();
    expect(parseQuestConfig("[1,2]")).toEqual({ level: Difficulty.Medium });

    // Unknown level, out-of-range numbers and non-numeric targets are repaired, not kept.
    expect(
      parseQuestConfig(
        JSON.stringify({
          level: "godlike",
          rounds: 99,
          restSeconds: -5,
          roundRestSeconds: 9000,
          targets: { 11: "x" },
        }),
      ),
    ).toEqual({ level: Difficulty.Medium, rounds: 10, restSeconds: 0, roundRestSeconds: 300 });

    expect(
      parseQuestConfig(JSON.stringify({ level: "hard", rounds: 4, targets: { 11: 12 } })),
    ).toEqual({ level: Difficulty.Hard, rounds: 4, targets: { 11: 12 } });
  });

  test("a round rest on its own counts as an override", () => {
    const quest = makeQuest();
    const config = { level: Difficulty.Medium, roundRestSeconds: 120 };

    expect(hasQuestOverrides(config)).toBe(true);
    expect(applyQuestConfig(quest, config, CATALOGUE, NO_SWAPS).roundRestSeconds).toBe(120);
  });

  test("a level-only config changes nothing about the quest", () => {
    const quest = makeQuest();
    expect(hasQuestOverrides({ level: Difficulty.Hard })).toBe(false);
    expect(applyQuestConfig(quest, { level: Difficulty.Hard }, CATALOGUE, NO_SWAPS)).toBe(quest);
    expect(applyQuestConfig(quest, null, CATALOGUE, NO_SWAPS)).toBe(quest);
  });

  test("overrides replace rounds, both rests and the targets they name", () => {
    const quest = makeQuest();
    const configured = applyQuestConfig(
      quest,
      {
        level: Difficulty.Medium,
        rounds: 5,
        restSeconds: 45,
        roundRestSeconds: 120,
        targets: { 12: 60, 999: 5 },
      },
      CATALOGUE,
      NO_SWAPS,
    );

    expect(configured.rounds).toBe(5);
    expect(configured.restSeconds).toBe(45);
    expect(configured.roundRestSeconds).toBe(120);
    // Untouched exercise keeps its generated target; the stale id 999 is ignored.
    expect(configured.exercises[0]?.target).toEqual({ type: "reps", value: 10 });
    expect(configured.exercises[1]?.target).toEqual({ type: "time", value: 60 });

    // The template the rest of the app shares must not be mutated.
    expect(quest.rounds).toBe(3);
    expect(quest.exercises[1]?.target.value).toBe(30);
  });
  test("parse repairs a swaps map the same way it repairs targets", () => {
    // An exercise id is either an id or nothing. Clamping a corrupt 3.7 would round it into
    // exercise 4, which exists — a silently wrong movement is worse than no override.
    expect(
      parseQuestConfig(
        JSON.stringify({ level: "medium", swaps: { 11: 3.7, 12: 0, 13: "x", 14: -2 } }),
      ),
    ).toEqual({ level: Difficulty.Medium });

    expect(parseQuestConfig(JSON.stringify({ level: "medium", swaps: { 11: 2 } }))).toEqual({
      level: Difficulty.Medium,
      swaps: { 11: 2 },
    });
  });

  test("a swap on its own counts as an override", () => {
    // Otherwise the "Custom" tag and "Back to defaults" would both lie about a changed quest.
    expect(hasQuestOverrides({ level: Difficulty.Medium, swaps: { 11: 2 } })).toBe(true);
  });

  test("a swap replaces the movement and drops the art of the one it replaced", () => {
    const quest = makeQuest();
    const configured = applyQuestConfig(
      quest,
      { level: Difficulty.Medium, swaps: { 11: dip.id } },
      CATALOGUE,
      NO_SWAPS,
    );

    const slot = configured.exercises[0];
    expect(slot?.exercise.enName).toBe("Dip");
    // `images` is the quest's art of the *old* movement, off `quest_exercises.imagesJson`. Kept,
    // the card would illustrate a squat above the word "Dip".
    expect(slot?.images).toEqual([]);
    // Same for the ghost: it is the old movement's history, and the substitute's is not here.
    expect(slot?.ghost).toBeUndefined();

    // The slot that was not swapped is untouched, art and ghost included.
    expect(configured.exercises[1]?.exercise.enName).toBe("Squat");

    // And the shared template is not mutated.
    expect(quest.exercises[0]?.exercise.enName).toBe("Squat");
    expect(quest.exercises[0]?.images).toEqual(["assets/squat_a.webp"]);
  });

  // The rung above was the old movement's: kept, "Too easy?" offered a push-up rung after a dip.
  test("a saved swap drops the slot's rung above", () => {
    const quest = makeQuest();
    const first = quest.exercises[0];
    assert(first);
    const climbing = {
      ...quest,
      exercises: [{ ...first, climb: { exercise: dip } } as never, ...quest.exercises.slice(1)],
    };
    const configured = applyQuestConfig(
      climbing,
      { level: Difficulty.Medium, swaps: { 11: dip.id } },
      CATALOGUE,
      NO_SWAPS,
    );
    expect(configured.exercises[0]?.climb).toBeUndefined();
  });

  /**
   * The report: Squat (22 reps) swapped for Superman, a hold in every seed, said "22 reps of
   * Superman". The unit was never in the config — only the value — so nothing on the swap path
   * could drop it. It comes from the movement now.
   */
  test("a swap onto a movement measured the other way runs in that movement's unit", () => {
    const superman = { ...dip, id: 3, enName: "Superman", measure: "time" as const };
    const out = applyQuestConfig(
      makeQuest(),
      { level: Difficulty.Medium, swaps: { 11: 3 } },
      indexExercises([superman]),
      NO_SWAPS,
    );

    expect(out.exercises[0]?.exercise.enName).toBe("Superman");
    expect(out.exercises[0]?.target).toEqual({ type: "time", value: 30 });
    // The slot next to it, untouched, keeps its own unit.
    expect(out.exercises[1]?.target).toEqual({ type: "time", value: 30 });
  });

  // `0070`. Rung credit, crit odds and the damage cap read what the app asked for, so the slot
  // has to keep it once the hero's own number is on it.
  test("a target the hero set keeps what the app had prescribed beside it", () => {
    const out = applyQuestConfig(
      makeQuest(),
      { level: Difficulty.Medium, targets: { 11: 3 } },
      CATALOGUE,
      NO_SWAPS,
    );

    expect(out.exercises[0]?.target.value).toBe(3);
    expect(out.exercises[0]?.prescribed).toBe(10);
    // Untouched, a slot has no second number to carry.
    expect(out.exercises[1]?.prescribed).toBeUndefined();
  });

  /**
   * "I can already do this." The ladder stepped the slot down to Squat and says the quest wrote
   * Dip; the hero swaps Dip back in. That is a pin, and it has to name the rung it overrides,
   * because the swap erases `substitutedFor` and the way back would have no name to show.
   */
  test("the written movement put back over a served rung is a pin, and names the way back", () => {
    const written = {
      id: dip.id,
      enName: dip.enName,
      frName: dip.frName,
      deName: dip.deName,
      esName: dip.esName,
      ruName: dip.esName,
      zhName: dip.zhName,
      imagePath: dip.imagePath,
    };
    const stepped = (substitutedFor: Quest["exercises"][number]["substitutedFor"]) => {
      const quest = makeQuest();
      const slot = quest.exercises[0];
      assert(slot);
      slot.substitutedFor = substitutedFor;
      return applyQuestConfig(
        quest,
        { level: Difficulty.Medium, swaps: { 11: dip.id } },
        CATALOGUE,
        NO_SWAPS,
      ).exercises[0];
    };

    const pinned = stepped(written);
    expect(pinned?.exercise.enName).toBe("Dip");
    expect(pinned?.pinnedOver?.enName).toBe("Squat");
    expect(pinned?.substitutedFor).toBeUndefined();

    // And it is prescribed what the quest wrote for that movement, which the slot carries
    // (`resolveSlot`), not the served rung's number moved across.
    expect(stepped({ ...written, target: { type: "reps", value: 6 } })?.target).toEqual({
      type: "reps",
      value: 6,
    });

    // A slot that runs as written and is swapped to something else is a swap, not a pin.
    expect(stepped(undefined)?.pinnedOver).toBeUndefined();
    // And a set-aside slot never pins the one movement the hero asked not to be handed.
    expect(stepped({ ...written, setAside: true })?.pinnedOver).toBeUndefined();
  });

  /**
   * A swapped-in movement is progressed on its own history, from the bottom of the band when it
   * has none: the slot says why ("rung_start"). Nothing is progressed for a hero's own quest (no
   * band), for a pin (it carries the written movement's target) or for a movement that is not
   * counted in reps; those slots say nothing.
   */
  describe("progressing a swapped-in movement", () => {
    const swapped = (
      prepare: (slot: Quest["exercises"][number]) => void,
      substitute: Quest["exercises"][number]["exercise"] = dip,
    ) => {
      const quest = makeQuest();
      const slot = quest.exercises[0];
      assert(slot);
      prepare(slot);
      return applyQuestConfig(
        quest,
        { level: Difficulty.Medium, swaps: { 11: substitute.id } },
        indexExercises([substitute]),
        NO_SWAPS,
      ).exercises[0];
    };
    const band = { type: "reps" as const, min: 8, max: 14 };

    test("a banded slot starts the new movement at the bottom of its band", () => {
      const slot = swapped((s) => {
        s.band = band;
      });
      expect(slot?.exercise.enName).toBe("Dip");
      expect(slot?.targetWhy).toBe("rung_start");
      expect(slot?.target.type).toBe("reps");
      expect(slot?.target.value).toBeLessThanOrEqual(band.min + 2);
    });

    test("a slot with no band is not progressed", () => {
      expect(swapped(() => {})?.targetWhy).toBeUndefined();
    });

    test("a pin is not progressed: it carries the written movement's own target", () => {
      const slot = swapped((s) => {
        s.band = band;
        s.substitutedFor = {
          id: dip.id,
          enName: dip.enName,
          frName: dip.frName,
          deName: dip.deName,
          esName: dip.esName,
          ruName: dip.ruName,
          zhName: dip.zhName,
          imagePath: dip.imagePath,
          target: { type: "reps", value: 6 },
        };
      });
      expect(slot?.pinnedOver?.enName).toBe("Squat");
      expect(slot?.targetWhy).toBeUndefined();
      expect(slot?.target).toEqual({ type: "reps", value: 6 });
    });

    test("a movement that is not counted in reps is not progressed", () => {
      const { NON_REP_STYLE } = require("../db/workUnits") as typeof import("../db/workUnits");
      const slot = swapped(
        (s) => {
          s.band = band;
        },
        { ...dip, style: NON_REP_STYLE },
      );
      expect(slot?.exercise.enName).toBe("Dip");
      expect(slot?.targetWhy).toBeUndefined();
    });
  });

  test("giving a pin up drops that slot's swap and target, and nothing else", async () => {
    await saveQuestConfig(7, {
      level: Difficulty.Hard,
      rounds: 4,
      swaps: { 11: 2, 12: 3 },
      targets: { 11: 8, 12: 9 },
    });

    await dropSlotSwap(7, 11);

    expect(await getQuestConfig(7)).toEqual({
      level: Difficulty.Hard,
      rounds: 4,
      swaps: { 12: 3 },
      targets: { 12: 9 },
    });
    await clearQuestConfig(7);
  });

  /** Issue #163, the second door: swapped away and back, the written movement is not a stand-in. */
  test("a swap back onto the written movement keeps the slot's own unit", () => {
    const quest = makeQuest();
    const slot = quest.exercises[0];
    assert(slot);
    const catCow = { ...slot.exercise, enName: "Cat-Cow", measure: "time" as const };
    slot.exercise = catCow;

    const out = applyQuestConfig(
      quest,
      { level: Difficulty.Medium, swaps: { 11: catCow.id } },
      indexExercises([catCow]),
      NO_SWAPS,
    );

    expect(out.exercises[0]?.target).toEqual({ type: "reps", value: 10 });
  });

  /**
   * The second report on the same slot: the field went dead. A target written *after* a swap is
   * a value in the movement's own unit, and retargeting used to run last and overwrite it with
   * the level's default, on every render — so the stepper snapped back on every tap and the hero
   * was left holding whatever number the flip had produced.
   */
  test("a target set after a unit-flipping swap is the one that runs", () => {
    const pushUp = { ...dip, id: 4, enName: "Push-Up", measure: "reps" as const };
    // Slot 12 is authored in seconds; Push-Up is counted, so the swap flips the unit.
    const out = applyQuestConfig(
      makeQuest(),
      { level: Difficulty.Medium, targets: { 12: 25 }, swaps: { 12: 4 } },
      indexExercises([pushUp]),
      NO_SWAPS,
    );

    expect(out.exercises[1]?.exercise.enName).toBe("Push-Up");
    expect(out.exercises[1]?.target).toEqual({ type: "reps", value: 25 });
  });

  test("a target set after a swap is clamped in the unit that actually runs", () => {
    const pushUp = { ...dip, id: 4, enName: "Push-Up", measure: "reps" as const };
    // 300 is inside the range for seconds and far outside the one for reps. Read against the
    // slot's old unit it would have sailed through as 300 push-ups.
    const out = applyQuestConfig(
      makeQuest(),
      { level: Difficulty.Medium, targets: { 12: 300 }, swaps: { 12: 4 } },
      indexExercises([pushUp]),
      NO_SWAPS,
    );

    expect(out.exercises[1]?.target.type).toBe("reps");
    expect(out.exercises[1]?.target.value).toBeLessThanOrEqual(targetRangeFor("reps").max);
  });

  test("a swap naming an exercise the catalogue does not have is ignored", () => {
    const quest = makeQuest();
    const configured = applyQuestConfig(
      quest,
      // 4242 is not in CATALOGUE; 999 is not a slot in this quest. Both are reachable states —
      // content updates rewrite `quest_exercises` rows and retire exercises.
      { level: Difficulty.Medium, swaps: { 11: 4242, 999: 2 } },
      CATALOGUE,
      NO_SWAPS,
    );

    expect(configured.exercises[0]?.exercise.enName).toBe("Squat");
    expect(configured.exercises[0]?.images).toEqual(["assets/squat_a.webp"]);
  });

  test("a target and a swap on different slots both apply", () => {
    const quest = makeQuest();
    const configured = applyQuestConfig(
      quest,
      { level: Difficulty.Medium, swaps: { 11: dip.id }, targets: { 12: 45 } },
      CATALOGUE,
      NO_SWAPS,
    );

    expect(configured.exercises[0]?.exercise.enName).toBe("Dip");
    expect(configured.exercises[1]?.target.value).toBe(45);
  });
  /**
   * The one that matters most. AGENTS.md's known-debt entry says Home and the quest screen must
   * keep reading the same saved config "or they will start different sessions for the same
   * quest" — and a substitution is exactly what would make them diverge: Home starts the movement
   * the template names, the quest screen starts the one the hero chose.
   *
   * This exercises Home's path (`loadConfiguredQuest`) against the real seeded database, which is
   * the only way to catch the catalogue never being threaded in.
   */
  /**
   * A distance goal is the one choice that is not a slot: `applyQuestConfig` folds every other
   * one into the quest it returns, and this one lives beside them. It was read and dropped, so
   * the tile on Home started every walk with no number on it while the sheet that saved the
   * distance promised it would come back.
   */
  test("Home's path carries the distance the hero saved, not only the shaped quest", async () => {
    const outings = require("../db/outings") as typeof import("../db/outings");
    const expeditions = require("../db/expeditions") as typeof import("../db/expeditions");

    // A real door out, from the same list Home's band reads.
    const [door] = await outings.listOutings();
    assert(door);

    await saveQuestConfig(door.quest.id, { level: Difficulty.Medium, distanceM: 10_000 });

    const loaded = await loadConfiguredQuest(door.quest.id, Difficulty.Medium);
    assert(loaded);
    expect(loaded.config?.distanceM).toBe(10_000);
    // And what Home does with it: the goal the hero set, not the slot's duration.
    expect(expeditions.outingGoal(loaded.quest, loaded.config?.distanceM ?? null)).toEqual({
      type: "distance",
      metres: 10_000,
    });
  });

  test("Home's path starts the movement the hero swapped in", async () => {
    const quests = require("../db/quests") as typeof import("../db/quests");
    const exercisesDb = require("../db/exercises") as typeof import("../db/exercises");

    const templates = await quests.listQuestTemplates();
    const seeded = templates.find((q) => q.frTitle === "Couper du bois");
    assert(seeded);

    const before = await loadConfiguredQuest(seeded.id);
    assert(before);
    const slot = before.quest.exercises[0];
    assert(slot);
    expect(slot.exercise.enName).toBe("Squat");

    const all = await exercisesDb.listExercises();
    const substitute = all.find((e) => e.enName === "Wall Sit");
    assert(substitute);

    await saveQuestConfig(seeded.id, {
      level: Difficulty.Medium,
      swaps: { [String(slot.id)]: substitute.id },
    });

    const after = await loadConfiguredQuest(seeded.id);
    assert(after);
    expect(after.quest.exercises[0]?.exercise.enName).toBe("Wall Sit");

    await clearQuestConfig(seeded.id);
  });

  test("a distance goal is read, clamped to its own range, and counts as an override", () => {
    expect(parseQuestConfig('{"level":"medium","distanceM":5000}')?.distanceM).toBe(5000);
    expect(parseQuestConfig('{"level":"medium","distanceM":100}')?.distanceM).toBe(500);
    expect(parseQuestConfig('{"level":"medium","distanceM":"far"}')?.distanceM).toBeUndefined();
    expect(hasQuestOverrides({ level: Difficulty.Medium, distanceM: 5000 })).toBe(true);
  });

  test("a distance goal survives a save and a read", async () => {
    await saveQuestConfig(1, { level: Difficulty.Medium, distanceM: 4500 });
    const { getQuestConfig } = require("../db/questConfig") as typeof import("../db/questConfig");
    expect((await getQuestConfig(1))?.distanceM).toBe(4500);
    await clearQuestConfig(1);
  });

  // The one writer behind both goal doors, the quest screen's card and Home's goal chip.
  test("an outing goal is written one kind at a time, the way outingGoal reads it back", () => {
    const { NON_REP_STYLE } = require("../db/workUnits") as typeof import("../db/workUnits");
    const { outingGoal, withOutingGoal } =
      require("../db/expeditions") as typeof import("../db/expeditions");
    const base = makeQuest();
    const slot = base.exercises[0];
    assert(slot);
    const quest: Quest = {
      ...base,
      exercises: [
        {
          ...slot,
          exercise: { ...slot.exercise, style: NON_REP_STYLE },
          target: { type: "time", value: 900 },
        },
      ],
    };

    // A duration drops any distance, or the distance left behind would keep winning.
    const timed = withOutingGoal(
      quest,
      { level: Difficulty.Medium, distanceM: 5000 },
      { type: "time", seconds: 1800 },
    );
    expect(timed.distanceM).toBeUndefined();
    expect(timed.targets).toEqual({ "11": 1800 });

    // A distance is clamped to its own range, and outranks the slot it leaves alone.
    const far = withOutingGoal(quest, timed, { type: "distance", metres: 100 });
    expect(far.distanceM).toBe(500);
    expect(far.targets).toEqual({ "11": 1800 });
    expect(outingGoal(quest, far.distanceM)).toEqual({ type: "distance", metres: 500 });
  });
});
