import {
  galleryOrder,
  matchesFilters,
  NO_FILTERS,
  QUEST_STYLES,
  type QuestFilters,
  rankQuests,
  toggleInSet,
} from "@/constants/questFilters";
import type { TrainingLevel } from "@/db/preferences";
import {
  type EquipmentCode,
  type ExerciseStyle,
  type MuscleCode,
  type QuestType,
  questArchetypes,
  questType,
} from "@/db/schema";

// The gallery rail is JSX; this predicate is the only real logic behind it. What matters:
// OR inside a dimension, AND across dimensions, and that "≤ 30 min" swallows the short ones.

const quest = (
  muscles: MuscleCode[],
  equipment: EquipmentCode[],
  durationSeconds: number,
  archetype: QuestType | null = null,
  outside = false,
  styles: ExerciseStyle[] = [],
  level: TrainingLevel = "regular",
) => ({
  level,
  muscles,
  equipment,
  durationSeconds,
  archetype,
  outside,
  styles,
});

// The three seeded outings, as `matchesFilters` sees them: no muscles at all (an expedition
// converts to zero rep-equivalents, so tagging it `legs` would lie to the balance card), the
// same `metabolic` archetype every continuous-effort quest declares, and no equipment.
const expedition = (durationSeconds: number) =>
  quest([], ["none"], durationSeconds, "metabolic", true);
const wardensRound = expedition(15 * 60);
const messengersRoad = expedition(15 * 60);
const outridersWay = expedition(20 * 60);

const filters = (over: Partial<QuestFilters> = {}): QuestFilters => ({
  ...NO_FILTERS,
  ...over,
});

const chestDumbbell10min = quest(["chest"], ["dumbbell"], 10 * 60);
const backNone45min = quest(["back"], ["none"], 45 * 60);

test("no filters lets everything through", () => {
  expect(matchesFilters(chestDumbbell10min, NO_FILTERS)).toBe(true);
  expect(matchesFilters(backNone45min, NO_FILTERS)).toBe(true);
});

test("muscles are a union — chest OR back matches both", () => {
  const f = filters({ muscles: new Set<MuscleCode>(["chest", "back"]) });

  expect(matchesFilters(chestDumbbell10min, f)).toBe(true);
  expect(matchesFilters(backNone45min, f)).toBe(true);
  expect(matchesFilters(quest(["legs"], ["none"], 600), f)).toBe(false);
});

test("dimensions intersect — right muscle but wrong equipment is out", () => {
  const f = filters({
    muscles: new Set<MuscleCode>(["chest"]),
    equipment: new Set<EquipmentCode>(["none"]),
  });

  expect(matchesFilters(chestDumbbell10min, f)).toBe(false);
  expect(matchesFilters(quest(["chest"], ["none"], 600), f)).toBe(true);
});

test("equipment is what the hero has — bodyweight always fits, anything else must be selected", () => {
  const noEquipment = filters({ equipment: new Set<EquipmentCode>(["none"]) });
  const pullupBar = filters({ equipment: new Set<EquipmentCode>(["pullup_bar"]) });
  const mixed = quest(["back"], ["none", "pullup_bar"], 600);

  // One pull-up in a bodyweight quest is not a bodyweight quest.
  expect(matchesFilters(mixed, noEquipment)).toBe(false);
  expect(matchesFilters(backNone45min, noEquipment)).toBe(true);
  // Owning a bar does not rule out the quests that never needed one.
  expect(matchesFilters(mixed, pullupBar)).toBe(true);
  expect(matchesFilters(backNone45min, pullupBar)).toBe(true);
  expect(matchesFilters(chestDumbbell10min, pullupBar)).toBe(false);
});

test("duration buckets — 30 min or less includes the short quests", () => {
  const short = filters({ duration: "short" });
  const medium = filters({ duration: "medium" });
  const long = filters({ duration: "long" });

  expect(matchesFilters(chestDumbbell10min, short)).toBe(true);
  expect(matchesFilters(chestDumbbell10min, medium)).toBe(true);
  expect(matchesFilters(chestDumbbell10min, long)).toBe(false);

  expect(matchesFilters(backNone45min, short)).toBe(false);
  expect(matchesFilters(backNone45min, medium)).toBe(false);
  expect(matchesFilters(backNone45min, long)).toBe(true);

  // Boundaries: 15 and 30 min fall inside their own bucket, not the next one up.
  expect(matchesFilters(quest(["chest"], ["dumbbell"], 15 * 60), short)).toBe(true);
  expect(matchesFilters(quest(["chest"], ["dumbbell"], 30 * 60), medium)).toBe(true);
  expect(matchesFilters(quest(["chest"], ["dumbbell"], 30 * 60), long)).toBe(false);
});

test("archetype filter — a quest with no archetype is not 'strength'", () => {
  const f = filters({ archetypes: new Set<QuestType>(["strength"]) });

  expect(matchesFilters(quest(["chest"], ["none"], 600, "strength"), f)).toBe(true);
  expect(matchesFilters(quest(["chest"], ["none"], 600, "circuit"), f)).toBe(false);
  // User-authored quests declare none, and must not slip into a filter they never claimed.
  expect(matchesFilters(chestDumbbell10min, f)).toBe(false);
});

describe("the style dimension", () => {
  const mixed = quest(["chest"], ["none"], 600, null, false, ["strength", "calisthenics"]);
  const yoga = quest(["back"], ["none"], 600, null, false, ["yoga"]);
  const asking = (...styles: ExerciseStyle[]) => filters({ styles: new Set(styles) });

  test("a mixed quest comes out for each of its styles, and for no other", () => {
    expect(matchesFilters(mixed, asking("strength"))).toBe(true);
    expect(matchesFilters(mixed, asking("calisthenics"))).toBe(true);
    expect(matchesFilters(mixed, asking("yoga"))).toBe(false);
  });

  test("two styles are a union", () => {
    expect([mixed, yoga].filter((q) => matchesFilters(q, asking("calisthenics", "yoga")))).toEqual([
      mixed,
      yoga,
    ]);
  });

  test("intersects the other dimensions", () => {
    const chest = { muscles: new Set<MuscleCode>(["chest"]) };
    expect(matchesFilters(mixed, { ...asking("calisthenics"), ...chest })).toBe(true);
    expect(matchesFilters(yoga, { ...asking("yoga"), ...chest })).toBe(false);
  });
});

test("type and style share a pill, so together they are a union", () => {
  const strength = quest(["chest"], ["none"], 600, "strength", false, ["strength"]);
  const yoga = quest(["back"], ["none"], 600, "mobility", false, ["yoga"]);
  const cardio = quest(["legs"], ["none"], 600, "metabolic", false, ["cardio"]);
  const f = filters({ archetypes: new Set(["strength"]), styles: new Set(["yoga"]) });

  expect([strength, yoga, cardio].filter((q) => matchesFilters(q, f))).toEqual([strength, yoga]);
});

test("levels are a union, and intersect the other dimensions", () => {
  const at = (level: TrainingLevel) =>
    quest(["chest"], ["none"], 600, null, false, ["strength"], level);
  const all = [at("beginner"), at("regular"), at("advanced")];
  const keep = (over: Partial<QuestFilters>) =>
    all.filter((q) => matchesFilters(q, filters(over))).map((q) => q.level);

  expect(keep({ levels: new Set(["beginner"]) })).toEqual(["beginner"]);
  expect(keep({ levels: new Set(["beginner", "advanced"]) })).toEqual(["beginner", "advanced"]);
  expect(keep({ levels: new Set(["beginner"]), muscles: new Set(["legs"]) })).toEqual([]);
});

test.each(["en", "fr", "de", "es", "ru", "zh"])(
  "no style chip carries the name of a type in %s",
  (language) => {
    const copy = require(`../locales/${language}.json`);
    const types = questArchetypes.map((a) => copy.quests[`archetype_${questType(a)}`]);
    for (const style of QUEST_STYLES) {
      expect(copy.exercise_editor[`style_${style}`]).toEqual(expect.any(String));
      expect(types).not.toContain(copy.exercise_editor[`style_${style}`]);
    }
  },
);

describe("rankQuests", () => {
  const q = (id: number, styles: ExerciseStyle[], favourite = false) => ({ id, styles, favourite });
  const one = q(1, ["calisthenics", "strength", "strength", "strength"]);
  const pinned = q(2, ["calisthenics"], true);
  const three = q(3, ["calisthenics", "calisthenics", "calisthenics"]);
  const alsoOne = q(4, ["calisthenics"]);
  const seed = [one, pinned, three, alsoOne];

  test("most exercises of the style first, under the pins, ties in gallery order", () => {
    const ranked = rankQuests(seed, filters({ styles: new Set(["calisthenics"]) }), () => true);
    expect(ranked.map((x) => x.id)).toEqual([2, 3, 1, 4]);
  });

  test("leaves the gallery's order alone when neither a type nor a style is asked for", () => {
    expect(rankQuests(seed, NO_FILTERS, (x) => x.id === alsoOne.id)).toEqual(seed);
  });

  test("a quest the app would not suggest comes after the ones it would", () => {
    const ranked = rankQuests(
      seed,
      filters({ styles: new Set(["calisthenics"]) }),
      (x) => x.id !== three.id,
    );
    expect(ranked.map((x) => x.id)).toEqual([2, 1, 4, 3]);
  });

  test("a type asked for puts the quests that suit the hero first too", () => {
    const strength = filters({ archetypes: new Set(["strength"]) });
    const ranked = rankQuests(seed, strength, (x) => x.id === alsoOne.id);
    expect(ranked.map((x) => x.id)).toEqual([2, 4, 1, 3]);
  });
});

test("toggleInSet adds then removes, without mutating the original", () => {
  const empty = new Set<MuscleCode>();
  const withChest = toggleInSet(empty, "chest");

  expect([...withChest]).toEqual(["chest"]);
  expect(empty.size).toBe(0);
  expect([...toggleInSet(withChest, "chest")]).toEqual([]);
});

describe("the Outside dimension", () => {
  const outside = filters({ outside: true });
  const indoors = [chestDumbbell10min, backNone45min, quest(["legs"], ["none"], 600, "metabolic")];

  test("returns exactly the expeditions and excludes everything else", () => {
    expect(
      [wardensRound, messengersRoad, outridersWay, ...indoors].filter((q) =>
        matchesFilters(q, outside),
      ),
    ).toEqual([wardensRound, messengersRoad, outridersWay]);
  });

  test("off means 'not asked', never 'indoors only'", () => {
    // The chip is one boolean, so its off state has to leave the outings in the gallery — the
    // failure mode is a filter that hides three quests nobody asked it to hide.
    for (const q of [wardensRound, ...indoors]) {
      expect(matchesFilters(q, NO_FILTERS)).toBe(true);
    }
  });

  test("intersects the other dimensions like every rail before it", () => {
    expect(matchesFilters(wardensRound, filters({ outside: true, duration: "short" }))).toBe(true);
    expect(matchesFilters(outridersWay, filters({ outside: true, duration: "short" }))).toBe(false);
    // A metabolic archetype is shared with indoor circuits, which is the whole problem the chip
    // exists to solve: asking for both must not widen either.
    expect(
      matchesFilters(
        quest(["legs"], ["none"], 600, "metabolic"),
        filters({ outside: true, archetypes: new Set<QuestType>(["metabolic"]) }),
      ),
    ).toBe(false);
  });

  test("a muscle filter still hides them, which is why the chip had to exist", () => {
    // Deliberately unchanged: "Chest" must mean chest, exactly as "Strength" must mean strength.
    // Pinned so nobody makes muscle-less quests match every muscle to fix discovery — Outside is
    // the fix, and this asserts the two are not confused.
    expect(matchesFilters(wardensRound, filters({ muscles: new Set<MuscleCode>(["legs"]) }))).toBe(
      false,
    );
  });
});

/**
 * The gallery's order, and mostly what it leaves alone.
 *
 * Seed order is authored: the gallery opens on a curated first card, and the catalogue below it
 * is a sequence someone chose. Pinning is the hero's own thumb on that sequence, and it must lift
 * exactly what they pinned without shuffling anything else on the way past.
 */
describe("galleryOrder", () => {
  const q = (id: number) => ({ id });
  const seed = [q(1), q(2), q(3), q(4), q(5)];
  const mine = (x: { id: number }) => x.id === 4;
  const ids = (list: { id: number }[]) => list.map((x) => x.id);

  test("with nothing pinned, the hero's own quests lead and seed order is untouched", () => {
    expect(ids(galleryOrder(seed, mine, new Set()))).toEqual([4, 1, 2, 3, 5]);
  });

  test("a pinned quest goes to the very top, above the hero's own", () => {
    expect(ids(galleryOrder(seed, mine, new Set([3])))).toEqual([3, 4, 1, 2, 5]);
  });

  test("several pins keep their order relative to each other", () => {
    expect(ids(galleryOrder(seed, mine, new Set([5, 2])))).toEqual([2, 5, 4, 1, 3]);
  });

  test("a pin on an id no quest has changes nothing", () => {
    expect(ids(galleryOrder(seed, mine, new Set([999])))).toEqual([4, 1, 2, 3, 5]);
  });

  test("does not mutate the list it was handed", () => {
    const original = [...seed];
    galleryOrder(seed, mine, new Set([5]));
    expect(seed).toEqual(original);
  });
});
