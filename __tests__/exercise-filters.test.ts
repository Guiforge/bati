import {
  buildLeadsTo,
  type ExerciseFilters,
  filterExercises,
  NO_EXERCISE_FILTERS,
  rankSwapCandidates,
  type SwapCandidate,
} from "@/constants/exerciseFilters";
import type { Exercise } from "@/db/exercises";

function makeExercise(over: Partial<Exercise> & Pick<Exercise, "id">): Exercise {
  return {
    uuid: null,
    enName: "Exercise",
    frName: "Exercice",
    deName: "Exercice",
    esName: "Exercice",
    ruName: "Exercice",
    zhName: "Exercice",
    enDescription: "",
    frDescription: "",
    deDescription: "",
    esDescription: "",
    ruDescription: "",
    zhDescription: "",
    imagePath: "assets/placeholder.webp",
    creator: "Admin",
    difficulty: "medium",
    equipment: "none",
    style: "calisthenics",
    secondsPerRep: 3,
    muscles: [],
    pattern: null,
    measure: null,
    perSide: false,
    locomotion: null,
    prerequisiteExerciseId: null,
    retiredAt: null,
    ...over,
  };
}

// The pull ladder as `0022` seeds it, cut to three rungs.
const tableRow = makeExercise({
  id: 1,
  uuid: null,
  enName: "Table Row",
  frName: "Tirage sous table",
  deName: "Tirage sous table",
  esName: "Tirage sous table",
  ruName: "Tirage sous table",
  zhName: "Tirage sous table",
  muscles: ["back"],
  pattern: "pull_horizontal",
});
const invertedRow = makeExercise({
  id: 2,
  uuid: null,
  enName: "Inverted Row",
  frName: "Tirage australien",
  deName: "Tirage australien",
  esName: "Tirage australien",
  ruName: "Tirage australien",
  zhName: "Tirage australien",
  muscles: ["back", "arms"],
  pattern: "pull_horizontal",
  prerequisiteExerciseId: 1,
});
const pullUp = makeExercise({
  id: 3,
  uuid: null,
  enName: "Pull-up",
  frName: "Traction",
  deName: "Traction",
  esName: "Traction",
  ruName: "Traction",
  zhName: "Traction",
  muscles: ["back"],
  equipment: "pullup_bar",
  pattern: "pull_vertical",
  prerequisiteExerciseId: 2,
});
// Off the ladder entirely: nothing leads to it, it leads nowhere.
const pushUp = makeExercise({
  id: 4,
  uuid: null,
  enName: "Push-up",
  frName: "Pompe",
  deName: "Pompe",
  esName: "Pompe",
  ruName: "Pompe",
  zhName: "Pompe",
  muscles: ["chest"],
  pattern: "push_horizontal",
});

const ALL = [tableRow, invertedRow, pullUp, pushUp];
const LEADS_TO = buildLeadsTo(ALL);

const withFilters = (over: Partial<ExerciseFilters>): ExerciseFilters => ({
  ...NO_EXERCISE_FILTERS,
  ...over,
});

const ids = (list: Exercise[]) => list.map((e) => e.id);

describe("buildLeadsTo", () => {
  it("maps a movement to the harder variation built on it", () => {
    expect(LEADS_TO.get(tableRow.id)).toBe(invertedRow);
    expect(LEADS_TO.get(invertedRow.id)).toBe(pullUp);
  });

  it("leaves the top of a ladder and off-ladder movements out", () => {
    expect(LEADS_TO.has(pullUp.id)).toBe(false);
    expect(LEADS_TO.has(pushUp.id)).toBe(false);
  });
});

describe("filterExercises", () => {
  it("narrows by style, any of the chosen ones", () => {
    const yoga = makeExercise({ id: 20, style: "yoga" });
    const cali = makeExercise({ id: 21, style: "calisthenics" });
    const all = [yoga, cali];
    const run = (styles: ExerciseFilters["styles"]) =>
      filterExercises(all, { ...NO_EXERCISE_FILTERS, styles }, "en", new Map()).map((e) => e.id);
    expect(run(new Set(["yoga"]))).toEqual([20]);
    expect(run(new Set(["yoga", "calisthenics"]))).toEqual([20, 21]);
  });

  it("returns everything when no facet is set", () => {
    expect(ids(filterExercises(ALL, NO_EXERCISE_FILTERS, "en", LEADS_TO))).toEqual([1, 2, 3, 4]);
  });

  it("searches the English name, case-insensitively", () => {
    const out = filterExercises(ALL, withFilters({ search: "  PULL-UP " }), "en", LEADS_TO);
    expect(ids(out)).toEqual([3]);
  });

  // The bug `localizedName` exists to prevent: a French hero typing a French word found
  // nothing, because the needle was compared against `enName`.
  it("searches the French name when the language is French", () => {
    const out = filterExercises(ALL, withFilters({ search: "tirage" }), "fr", LEADS_TO);
    expect(ids(out)).toEqual([1, 2]);

    expect(ids(filterExercises(ALL, withFilters({ search: "tirage" }), "en", LEADS_TO))).toEqual(
      [],
    );
  });

  it("keeps only movements that lead somewhere when ladderOnly is on", () => {
    expect(ids(filterExercises(ALL, withFilters({ ladderOnly: true }), "en", LEADS_TO))).toEqual([
      1, 2,
    ]);
  });

  it("unions inside a dimension (chest OR back)", () => {
    const out = filterExercises(
      ALL,
      withFilters({ muscles: new Set(["chest", "back"]) }),
      "en",
      LEADS_TO,
    );
    expect(ids(out)).toEqual([1, 2, 3, 4]);
  });

  it("intersects across dimensions (back AND no equipment)", () => {
    const out = filterExercises(
      ALL,
      withFilters({ muscles: new Set(["back"]), equipment: new Set(["none"]) }),
      "en",
      LEADS_TO,
    );
    expect(ids(out)).toEqual([1, 2]);
  });

  it("filters on the movement pattern", () => {
    const out = filterExercises(
      ALL,
      withFilters({ patterns: new Set(["pull_vertical"]) }),
      "en",
      LEADS_TO,
    );
    expect(ids(out)).toEqual([3]);
  });

  // Same rule the quest archetype filter follows: "Squat" must mean squat, so a movement with
  // no declared pattern drops out rather than matching everything.
  it("drops movements with no pattern from a pattern filter", () => {
    const unclassified = makeExercise({ id: 5, enName: "Nap", pattern: null });
    const out = filterExercises(
      [...ALL, unclassified],
      withFilters({ patterns: new Set(["squat"]) }),
      "en",
      LEADS_TO,
    );
    expect(ids(out)).toEqual([]);
  });

  it("combines the search with the facets", () => {
    const out = filterExercises(
      ALL,
      withFilters({ search: "row", ladderOnly: true, muscles: new Set(["arms"]) }),
      "en",
      LEADS_TO,
    );
    expect(ids(out)).toEqual([2]);
  });
});

describe("rankSwapCandidates", () => {
  const reasonOf = (out: SwapCandidate[], id: number) =>
    out.find((c) => c.exercise.id === id)?.reason;

  /**
   * The picker filters on `retiredAt` alone, so before this an hour's walk was one tap from any
   * boss quest's slot: thirty seconds outside for a strike the boss's HP was never priced for,
   * no volume and no muscle balance. The mirror is worse — an indoor movement swapped into an
   * expedition's only slot leaves a foreground service and 1 Hz GPS tracking a set of push-ups.
   */
  it("never crosses the line between an outing and a workout, in either direction", () => {
    const walk = makeExercise({ id: 900, enName: "Warden's Walk", style: "expedition" });
    const pool = [...ALL, walk];

    expect(rankSwapCandidates(pool, pullUp, null).some((c) => c.exercise.id === walk.id)).toBe(
      false,
    );
    expect(rankSwapCandidates(pool, walk, null)).toEqual([]);
  });

  it("never offers the movement it is replacing", () => {
    const out = rankSwapCandidates(ALL, pullUp, null);
    expect(out.some((c) => c.exercise.id === pullUp.id)).toBe(false);
    expect(out).toHaveLength(ALL.length - 1);
  });

  /**
   * The regression this whole feature exists for. Every seeded `pull_vertical` movement needs a
   * bar, so "same pattern" alone hands a bar-less hero an empty sheet on a Pull-ups slot — and so
   * does a one-rung ladder step, because the rung below a pull-up is another pull-up. Only the
   * full walk reaches a movement they can actually do tonight.
   */
  it("reaches an equipment-free movement for a bar-less hero, through the ladder", () => {
    const out = rankSwapCandidates(ALL, pullUp, new Set());

    const firstFree = out.find((c) => c.exercise.equipment === "none");
    expect(firstFree).toBeDefined();
    expect(firstFree?.reason).not.toBeNull();

    // And it leads the list: nothing the hero cannot lift outranks something they can.
    expect(out[0]?.exercise.equipment).toBe("none");
  });

  it("offers the movements measured the same way first, inside a tier", () => {
    const squat = makeExercise({ id: 10, enName: "Squat", pattern: "squat", measure: "reps" });
    const wallSit = makeExercise({ id: 11, enName: "Wall Sit", pattern: "squat", measure: "time" });
    const lunge = makeExercise({ id: 12, enName: "Lunge", pattern: "squat", measure: "reps" });

    const out = rankSwapCandidates([squat, wallSit, lunge], squat, null);

    expect(out.map((c) => c.exercise.enName)).toEqual(["Lunge", "Wall Sit"]);
  });

  it("sinks unowned equipment inside its tier instead of hiding it", () => {
    const barRow = makeExercise({
      id: 6,
      uuid: null,
      enName: "Bar Row",
      equipment: "pullup_bar",
      pattern: "pull_horizontal",
    });
    const out = rankSwapCandidates([...ALL, barRow], tableRow, new Set());

    // Still offered — the hero decides what is in the room — but behind the free ones.
    const positions = out.map((c) => c.exercise.id);
    expect(positions).toContain(barRow.id);
    expect(positions.indexOf(invertedRow.id)).toBeLessThan(positions.indexOf(barRow.id));
  });

  it("names why each movement is offered", () => {
    const out = rankSwapCandidates(ALL, invertedRow, null);

    expect(reasonOf(out, tableRow.id)).toBe("easier");
    expect(reasonOf(out, pullUp.id)).toBe("harder");
    // Off the ladder and a different family entirely.
    expect(reasonOf(out, pushUp.id)).toBeNull();
  });

  it("reports a same-pattern movement that is not on the ladder", () => {
    const dip = makeExercise({ id: 7, enName: "Dip", pattern: "push_horizontal" });
    const out = rankSwapCandidates([...ALL, dip], pushUp, null);

    expect(reasonOf(out, dip.id)).toBe("same_pattern");
  });

  it("falls back to the push/pull family when the pattern has nothing else", () => {
    const out = rankSwapCandidates(ALL, pullUp, null);

    // `pull_horizontal` is not `pull_vertical`, but it is the same family — which is what makes
    // the tail of the vertical-pull ladder reachable at all.
    expect(reasonOf(out, tableRow.id)).toBe("easier");
    expect(reasonOf(out, pushUp.id)).toBeNull();
  });

  it("still ranks a movement that declares no pattern", () => {
    const unclassified = makeExercise({ id: 8, enName: "Nap", prerequisiteExerciseId: 1 });
    const out = rankSwapCandidates([...ALL, unclassified], unclassified, null);

    expect(reasonOf(out, tableRow.id)).toBe("easier");
    expect(out).toHaveLength(ALL.length);
  });

  it("survives a prerequisite cycle in the seed rather than hanging a screen", () => {
    const a = makeExercise({ id: 20, enName: "A", prerequisiteExerciseId: 21 });
    const b = makeExercise({ id: 21, enName: "B", prerequisiteExerciseId: 20 });

    const out = rankSwapCandidates([a, b], a, null);
    expect(out.map((c) => c.exercise.id)).toEqual([21]);
  });
});

describe("hero-authored facets", () => {
  const seed = makeExercise({
    id: 1,
    uuid: null,
    enName: "Squat",
    frName: "Squat",
    deName: "Squat",
    esName: "Squat",
    ruName: "Squat",
    zhName: "Squat",
  });
  const mine = makeExercise({
    id: 2,
    uuid: null,
    enName: "Archer Squat",
    frName: "Archer Squat",
    deName: "Archer Squat",
    esName: "Archer Squat",
    ruName: "Archer Squat",
    zhName: "Archer Squat",
    creator: "hero",
  });
  const retired = makeExercise({
    id: 3,
    uuid: null,
    enName: "Old Note",
    frName: "Old Note",
    deName: "Old Note",
    esName: "Old Note",
    ruName: "Old Note",
    zhName: "Old Note",
    creator: "hero",
    retiredAt: new Date(),
  });

  const all = [seed, mine, retired];

  test("`mine` keeps only what the hero wrote", () => {
    const result = filterExercises(all, { ...NO_EXERCISE_FILTERS, mine: true }, "en", new Map());
    expect(result.map((e) => e.enName)).toEqual(["Archer Squat"]);
  });

  test("retired movements are out of every list until asked for", () => {
    expect(filterExercises(all, NO_EXERCISE_FILTERS, "en", new Map()).map((e) => e.enName)).toEqual(
      ["Squat", "Archer Squat"],
    );

    expect(
      filterExercises(all, { ...NO_EXERCISE_FILTERS, retired: true }, "en", new Map()).map(
        (e) => e.enName,
      ),
    ).toEqual(["Old Note"]);
  });
});
