import type { Exercise } from "@/db/exercises";
import {
  canPairSuperset,
  makeSupersetPlan,
  SUPERSET_DEFAULTS,
  supersetShape,
  supersetTotalSeconds,
} from "@/src/supersets";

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

const pushUp = makeExercise({ id: 1, enName: "Push-up" });
const diamond = makeExercise({ id: 2, enName: "Diamond Push-Up" });

describe("canPairSuperset", () => {
  it("pairs two different counted movements", () => {
    expect(canPairSuperset(pushUp, diamond)).toBe(true);
  });

  it("never pairs a movement with itself", () => {
    expect(canPairSuperset(pushUp, pushUp)).toBe(false);
  });

  it("never pairs a retired movement", () => {
    const retired = makeExercise({ id: 3, enName: "Old Dip", retiredAt: new Date() });
    expect(canPairSuperset(pushUp, retired)).toBe(false);
    expect(canPairSuperset(retired, diamond)).toBe(false);
  });

  it("never pairs an outing: a walk is not a station", () => {
    const walk = makeExercise({ id: 4, enName: "Warden's Walk", style: "expedition" });
    expect(canPairSuperset(pushUp, walk)).toBe(false);
  });
});

describe("makeSupersetPlan", () => {
  it("builds a plan at the preset shape", () => {
    const plan = makeSupersetPlan(pushUp, diamond);
    expect(plan.a).toBe(pushUp);
    expect(plan.b).toBe(diamond);
    expect(plan.rounds).toBe(SUPERSET_DEFAULTS.rounds);
    expect(plan.workSeconds).toBe(SUPERSET_DEFAULTS.workSeconds);
    expect(plan.restSeconds).toBe(SUPERSET_DEFAULTS.restSeconds);
  });
});

describe("supersetTotalSeconds", () => {
  it("the default block is 270 s: three rounds of A work, B work, rest", () => {
    expect(supersetTotalSeconds(makeSupersetPlan(pushUp, diamond))).toBe(270);
  });

  it("the default block fits the 300 s rest ceiling", () => {
    expect(supersetTotalSeconds(makeSupersetPlan(pushUp, diamond))).toBeLessThanOrEqual(300);
  });

  it("counts a round as two work slices and one rest", () => {
    expect(supersetTotalSeconds({ rounds: 2, workSeconds: 20, restSeconds: 10 })).toBe(100);
  });
});

describe("supersetShape", () => {
  it("clamps a non-positive shape to one, so the clock and the state agree", () => {
    expect(supersetShape({ rounds: 0, workSeconds: -5, restSeconds: 0 })).toEqual({
      rounds: 1,
      work: 1,
      rest: 1,
    });
  });
});
