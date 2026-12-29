import { GOAL_STEPS } from "@/constants/goals";
import { preferences } from "./preferences";

/**
 * What the hero said they can already do ("tap what you can already do"). It moves where they
 * start, the rung served and the first dose, and nothing else: no session, record, XP or milestone
 * comes from it (docs/gameplay/paths.md § "Tap the hardest thing you can already do").
 */
type Declared = {
  /** Movement `enName` -> the longest hold declared, in seconds. */
  holds: ReadonlyMap<string, number>;
  /** The movement being worked now, per goal begun above the bottom: what is under it is behind. */
  working: readonly string[];
};

export async function loadDeclared(): Promise<Declared> {
  const starts = await preferences.getGoalStarts();
  const holds = new Map<string, number>();
  const working: string[] = [];
  for (const [theme, steps] of Object.entries(GOAL_STEPS)) {
    const known = starts[theme] ?? 0;
    for (const s of steps.slice(0, known)) {
      if (s.type === "time") holds.set(s.movement, Math.max(holds.get(s.movement) ?? 0, s.value));
    }
    const now = steps[Math.min(known, steps.length - 1)];
    if (known > 0 && now) working.push(now.movement);
  }
  return { holds, working };
}

/** Every movement under the ones being worked. Rows are the whole ladder. */
export function declaredBehind(
  rows: readonly { id: number; enName: string; prerequisiteExerciseId: number | null }[],
  working: readonly string[],
): Set<number> {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const behind = new Set<number>();
  for (const row of rows) {
    if (!working.includes(row.enName)) continue;
    // `behind.has` also stops a cycle in the seed data.
    for (let up = row.prerequisiteExerciseId; up != null && !behind.has(up); ) {
      behind.add(up);
      up = byId.get(up)?.prerequisiteExerciseId ?? null;
    }
  }
  return behind;
}
