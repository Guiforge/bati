import type { Exercise } from "@/db/exercises";
import type { EquipmentCode } from "@/db/schema";
import {
  generateRandomWorkout,
  RANDOM_WORKOUT_MAX_MOVEMENTS,
  type RandomWorkoutOptions,
} from "@/src/randomWorkout";

/**
 * "Surprise me" deals from the catalogue: the same seed deals the same workout, the time
 * given is never overflowed, and what the hero cannot do — no kit, set aside, painful,
 * retired, an outing, one of their own — is never dealt.
 */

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
    measure: "reps",
    perSide: false,
    locomotion: null,
    prerequisiteExerciseId: null,
    retiredAt: null,
    ...over,
  };
}

/** Eight cheap movements, 10 reps at 3 s a rep: 30 s of work each, per round. */
function cheapPool(n = 8): Exercise[] {
  return Array.from({ length: n }, (_, i) =>
    makeExercise({ id: i + 1, enName: `Movement ${i + 1}` }),
  );
}

function options(over: Partial<RandomWorkoutOptions> = {}): RandomWorkoutOptions {
  return {
    minutesAvailable: 20,
    owned: null,
    excludedIds: new Set(),
    seed: 1,
    ...over,
  };
}

function ids(workout: { slots: { exercise: Exercise }[] }): number[] {
  return workout.slots.map((s) => s.exercise.id);
}

describe("generateRandomWorkout", () => {
  it("deals the same workout for the same seed", () => {
    const pool = cheapPool();
    const first = generateRandomWorkout(pool, options());
    const second = generateRandomWorkout(pool, options());
    expect(first).not.toBeNull();
    expect(second).not.toBeNull();
    expect(ids(first ?? { slots: [] })).toEqual(ids(second ?? { slots: [] }));
    expect(first?.rounds).toBe(second?.rounds);
    expect(first?.estimatedSeconds).toBe(second?.estimatedSeconds);
  });

  it("never overflows the time given, at any budget or seed", () => {
    const pool = cheapPool();
    for (const minutesAvailable of [10, 15, 20, 30]) {
      for (const seed of [1, 2, 3, 7, 42]) {
        const workout = generateRandomWorkout(pool, options({ minutesAvailable, seed }));
        expect(workout).not.toBeNull();
        expect(workout?.estimatedSeconds).toBeLessThanOrEqual(minutesAvailable * 60);
      }
    }
  });

  it("deals up to six movements at three rounds when the time allows", () => {
    const workout = generateRandomWorkout(cheapPool(), options({ minutesAvailable: 30 }));
    expect(workout?.rounds).toBe(3);
    expect(workout?.slots).toHaveLength(RANDOM_WORKOUT_MAX_MOVEMENTS);
  });

  it("drops rounds before dropping to nothing on a tight budget", () => {
    // One slow movement: 10 reps at 30 s a rep is 300 s a round, so three rounds cannot fit
    // five minutes, but one round can.
    const pool = [makeExercise({ id: 1, secondsPerRep: 30 })];
    const workout = generateRandomWorkout(pool, options({ minutesAvailable: 5 }));
    expect(workout?.rounds).toBe(1);
    expect(ids(workout ?? { slots: [] })).toEqual([1]);
  });

  it("returns null when even one round of the shortest movement overflows", () => {
    const pool = [makeExercise({ id: 1, secondsPerRep: 30 })];
    expect(generateRandomWorkout(pool, options({ minutesAvailable: 4 }))).toBeNull();
  });

  it("returns null when nothing is eligible", () => {
    expect(generateRandomWorkout([], options())).toBeNull();
    expect(
      generateRandomWorkout(cheapPool(2), options({ excludedIds: new Set([1, 2]) })),
    ).toBeNull();
  });

  it("never deals a movement the hero set aside or marked painful", () => {
    const pool = cheapPool();
    const workout = generateRandomWorkout(pool, options({ excludedIds: new Set([2, 5]) }));
    expect(workout).not.toBeNull();
    expect(ids(workout ?? { slots: [] })).not.toContain(2);
    expect(ids(workout ?? { slots: [] })).not.toContain(5);
  });

  it("never deals a movement that needs kit the hero does not own", () => {
    const pool = [
      makeExercise({ id: 1, equipment: "pullup_bar" as EquipmentCode }),
      makeExercise({ id: 2, equipment: "none" }),
      makeExercise({ id: 3, equipment: "none" }),
      makeExercise({ id: 4, equipment: "none" }),
      makeExercise({ id: 5, equipment: "none" }),
    ];
    const withoutBar = generateRandomWorkout(pool, options({ owned: new Set() }));
    expect(ids(withoutBar ?? { slots: [] })).not.toContain(1);
    const withBar = generateRandomWorkout(
      pool,
      options({ owned: new Set<EquipmentCode>(["pullup_bar"]) }),
    );
    expect(withBar).not.toBeNull();
    // Unasked (null) allows everything, the way the swap ranking does.
    const unasked = generateRandomWorkout(pool, options({ owned: null }));
    expect(unasked).not.toBeNull();
  });

  it("never deals a retired movement, an outing, or one of the hero's own", () => {
    const pool = [
      makeExercise({ id: 1, retiredAt: new Date() }),
      makeExercise({ id: 2, style: "expedition" }),
      makeExercise({ id: 3, creator: "hero" }),
      makeExercise({ id: 4 }),
      makeExercise({ id: 5 }),
      makeExercise({ id: 6 }),
      makeExercise({ id: 7 }),
    ];
    const workout = generateRandomWorkout(pool, options({ minutesAvailable: 30 }));
    expect(workout).not.toBeNull();
    expect(ids(workout ?? { slots: [] })).not.toContain(1);
    expect(ids(workout ?? { slots: [] })).not.toContain(2);
    expect(ids(workout ?? { slots: [] })).not.toContain(3);
    expect(ids(workout ?? { slots: [] })).toContain(4);
  });

  it("deals the movement's own unit at its default number", () => {
    const pool = [
      makeExercise({ id: 1, measure: "time" }),
      makeExercise({ id: 2, measure: "reps" }),
    ];
    const workout = generateRandomWorkout(pool, options({ minutesAvailable: 30 }));
    const byId = new Map(workout?.slots.map((s) => [s.exercise.id, s] as const));
    expect(byId.get(1)).toMatchObject({ type: "time", value: 30 });
    expect(byId.get(2)).toMatchObject({ type: "reps", value: 10 });
  });
});
