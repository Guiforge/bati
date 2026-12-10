import type { Exercise } from "@/db/exercises";
import {
  type IntervalMode,
  intervalStateAt,
  intervalTotalSeconds,
  supersetStateAt,
} from "../src/intervalTimer";
import { makeSupersetPlan, supersetTotalSeconds } from "../src/supersets";

const emom: IntervalMode = { kind: "emom" };
const amrap: IntervalMode = { kind: "amrap" };
const tabata: IntervalMode = { kind: "tabata" };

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

// The default block: 3 rounds of 30 s work on A, 30 s work on B, 30 s rest — 270 s.
const plan = makeSupersetPlan(
  makeExercise({ id: 1, enName: "Push-up" }),
  makeExercise({ id: 2, enName: "Diamond Push-Up" }),
);

describe("intervalTotalSeconds", () => {
  test("every block fits the 300 s rest ceiling", () => {
    expect(intervalTotalSeconds(emom)).toBe(300);
    expect(intervalTotalSeconds(amrap)).toBe(300);
    expect(intervalTotalSeconds(tabata)).toBe(240);
  });
});

describe("intervalStateAt: EMOM", () => {
  test("the first minute is round one, with the whole minute left", () => {
    expect(intervalStateAt(emom, 0)).toEqual({
      round: 1,
      totalRounds: 5,
      phase: "work",
      phaseRemainingSeconds: 60,
      totalRemainingSeconds: 300,
      done: false,
    });
  });

  test("the last second of the first minute is still round one", () => {
    const state = intervalStateAt(emom, 59);
    expect(state.round).toBe(1);
    expect(state.phaseRemainingSeconds).toBe(1);
    expect(state.totalRemainingSeconds).toBe(241);
  });

  test("the second minute is round two", () => {
    const state = intervalStateAt(emom, 60);
    expect(state.round).toBe(2);
    expect(state.phaseRemainingSeconds).toBe(60);
  });

  test("the last second is round five, then the block is done", () => {
    const last = intervalStateAt(emom, 299);
    expect(last.round).toBe(5);
    expect(last.phaseRemainingSeconds).toBe(1);
    expect(last.done).toBe(false);
    expect(intervalStateAt(emom, 300).done).toBe(true);
    expect(intervalStateAt(emom, 300).round).toBe(5);
    expect(intervalStateAt(emom, 300).phaseRemainingSeconds).toBe(0);
  });
});

describe("intervalStateAt: AMRAP", () => {
  test("one block of work, no round to count", () => {
    expect(intervalStateAt(amrap, 0)).toEqual({
      round: null,
      totalRounds: null,
      phase: "work",
      phaseRemainingSeconds: 300,
      totalRemainingSeconds: 300,
      done: false,
    });
    expect(intervalStateAt(amrap, 150).totalRemainingSeconds).toBe(150);
    expect(intervalStateAt(amrap, 300).done).toBe(true);
    expect(intervalStateAt(amrap, 300).round).toBeNull();
  });
});

describe("intervalStateAt: Tabata", () => {
  test("round one opens with twenty seconds of work", () => {
    expect(intervalStateAt(tabata, 0)).toEqual({
      round: 1,
      totalRounds: 8,
      phase: "work",
      phaseRemainingSeconds: 20,
      totalRemainingSeconds: 240,
      done: false,
    });
  });

  test("the twentieth second is rest, ten seconds of it", () => {
    const state = intervalStateAt(tabata, 20);
    expect(state.round).toBe(1);
    expect(state.phase).toBe("rest");
    expect(state.phaseRemainingSeconds).toBe(10);
  });

  test("the last second of rest is still round one", () => {
    const state = intervalStateAt(tabata, 29);
    expect(state.round).toBe(1);
    expect(state.phase).toBe("rest");
    expect(state.phaseRemainingSeconds).toBe(1);
  });

  test("the thirtieth second is round two, work again", () => {
    const state = intervalStateAt(tabata, 30);
    expect(state.round).toBe(2);
    expect(state.phase).toBe("work");
    expect(state.phaseRemainingSeconds).toBe(20);
  });

  test("the last round ends the block", () => {
    const last = intervalStateAt(tabata, 239);
    expect(last.round).toBe(8);
    expect(last.phase).toBe("rest");
    expect(last.phaseRemainingSeconds).toBe(1);
    expect(last.done).toBe(false);
    const done = intervalStateAt(tabata, 240);
    expect(done.done).toBe(true);
    expect(done.round).toBe(8);
    expect(done.totalRemainingSeconds).toBe(0);
  });
});

describe("intervalStateAt: edges", () => {
  test("a fractional tick reads as the second it is in", () => {
    expect(intervalStateAt(tabata, 19.9).phaseRemainingSeconds).toBe(1);
  });

  test("a negative tick reads as the start", () => {
    expect(intervalStateAt(emom, -5)).toEqual(intervalStateAt(emom, 0));
  });

  test("past the end reads as done, never past the last round", () => {
    expect(intervalStateAt(tabata, 999).done).toBe(true);
    expect(intervalStateAt(tabata, 999).round).toBe(8);
  });
});

describe("supersetStateAt", () => {
  test("the default block is 270 s and fits the 300 s rest ceiling", () => {
    expect(supersetTotalSeconds(plan)).toBe(270);
    expect(supersetTotalSeconds(plan)).toBeLessThanOrEqual(300);
  });

  test("the first slice is A working, with the whole slice left", () => {
    expect(supersetStateAt(plan, 0)).toEqual({
      round: 1,
      totalRounds: 3,
      phase: "work",
      phaseRemainingSeconds: 30,
      totalRemainingSeconds: 270,
      done: false,
      side: "a",
    });
  });

  test("the last second of A is still A", () => {
    const state = supersetStateAt(plan, 29);
    expect(state.side).toBe("a");
    expect(state.phaseRemainingSeconds).toBe(1);
  });

  test("the thirtieth second is B working, with no rest between the halves", () => {
    const state = supersetStateAt(plan, 30);
    expect(state.side).toBe("b");
    expect(state.phase).toBe("work");
    expect(state.phaseRemainingSeconds).toBe(30);
  });

  test("the sixtieth second is rest, belonging to neither side", () => {
    const state = supersetStateAt(plan, 60);
    expect(state.side).toBeNull();
    expect(state.phase).toBe("rest");
    expect(state.phaseRemainingSeconds).toBe(30);
  });

  test("the ninetieth second is round two, A again", () => {
    const state = supersetStateAt(plan, 90);
    expect(state.round).toBe(2);
    expect(state.side).toBe("a");
    expect(state.phaseRemainingSeconds).toBe(30);
  });

  test("the last second is round three resting, then the block is done", () => {
    const last = supersetStateAt(plan, 269);
    expect(last.round).toBe(3);
    expect(last.phase).toBe("rest");
    expect(last.phaseRemainingSeconds).toBe(1);
    expect(last.done).toBe(false);
    const done = supersetStateAt(plan, 270);
    expect(done.done).toBe(true);
    expect(done.round).toBe(3);
    expect(done.side).toBeNull();
    expect(done.totalRemainingSeconds).toBe(0);
  });

  test("a fractional tick reads as the second it is in, a negative one as the start", () => {
    expect(supersetStateAt(plan, 30.9).side).toBe("b");
    expect(supersetStateAt(plan, -5)).toEqual(supersetStateAt(plan, 0));
  });

  test("past the end reads as done, never past the last round", () => {
    expect(supersetStateAt(plan, 999).done).toBe(true);
    expect(supersetStateAt(plan, 999).round).toBe(3);
  });
});
