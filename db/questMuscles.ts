import type { Exercise } from "./exercises";
import { type MuscleCode, muscleCodes } from "./schema";

/**
 * Which muscles a quest works, and which of them come back more than once.
 *
 * It counts movements, it does not measure effort: a movement either touches a group or does not
 * (`exercise_muscles` has no primary or secondary), so a percentage or an "intensity" would be
 * made up.
 */
export type QuestMuscles = {
  /** `main`: some groups come back more than others. `even`: none does. `stretch`: nothing but. */
  kind: "main" | "even" | "stretch";
  main: MuscleCode[];
  also: MuscleCode[];
};

type Slot = { exercise: Pick<Exercise, "muscles" | "pattern"> };

/** Null when there is nothing to show: an outing, or movements the hero left without a muscle. */
export function questMuscles(slots: readonly Slot[]): QuestMuscles | null {
  const isStretch = (slot: Slot) => slot.exercise.pattern === "mobility";
  const worked = slots.filter((slot) => !isStretch(slot));
  const stretched = new Set(slots.filter(isStretch).flatMap((slot) => slot.exercise.muscles));

  const hits = new Map<MuscleCode, number>();
  for (const { exercise } of worked) {
    for (const muscle of exercise.muscles) hits.set(muscle, (hits.get(muscle) ?? 0) + 1);
  }
  if (hits.size === 0) {
    const main = muscleCodes.filter((muscle) => stretched.has(muscle));
    return main.length > 0 ? { kind: "stretch", main, also: [] } : null;
  }

  const counts = [...hits.values()];
  const most = Math.max(...counts);
  const least = Math.min(...counts);
  // Twice is what stands out. When every group is there twice, only the top ones do.
  const bar = most === least || least >= 2 ? most : 2;
  const main = muscleCodes.filter((muscle) => (hits.get(muscle) ?? 0) >= bar);
  // A stretch never makes a muscle stand out: one that is only stretched is there too, no more.
  const also = muscleCodes.filter(
    (muscle) => !main.includes(muscle) && (hits.has(muscle) || stretched.has(muscle)),
  );
  // One movement shares nothing out, and neither does one muscle.
  const even = also.length === 0 && main.length > 1 && worked.length > 1;
  return { kind: even ? "even" : "main", main, also };
}

type Done = { exercise: Slot["exercise"] & Pick<Exercise, "id">; result: { value: number } };

/** The same reading of a finished session: the movements really done, once each however many sets. */
export function sessionMuscles(sets: readonly Done[]): QuestMuscles | null {
  const done = new Map(sets.filter((s) => s.result.value > 0).map((s) => [s.exercise.id, s]));
  return questMuscles([...done.values()]);
}
