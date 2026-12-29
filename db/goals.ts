import { and, eq, inArray } from "drizzle-orm";
import { GOAL_STEPS, type GoalMilestone } from "@/constants/goals";
import { reached } from "./chapters";
import { db, schema } from "./client";
import { getExerciseHistory, ghostKey } from "./personalRecords";
import { preferences } from "./preferences";
import { ADMIN_CREATOR } from "./schema";

export type GoalStep = GoalMilestone & { reached: boolean; best: number | null };

export type Goal = {
  steps: GoalStep[];
  /** How many milestones the hero said they can do. Null: never asked, or never answered. */
  declared: number | null;
  /** The milestone to work, 0-based; `steps.length` once all are behind. */
  current: number;
};

/** A goal's milestones and where the hero stands, read from the journal. Null: it has none. */
export async function loadGoal(theme: string): Promise<Goal | null> {
  const milestones = GOAL_STEPS[theme];
  if (!milestones) return null;
  const names = [...new Set(milestones.map((m) => m.movement))];
  const [starts, rows, done] = await Promise.all([
    preferences.getGoalStarts(),
    db
      .select({ id: schema.exercises.id, enName: schema.exercises.enName })
      .from(schema.exercises)
      .where(
        and(eq(schema.exercises.creator, ADMIN_CREATOR), inArray(schema.exercises.enName, names)),
      ),
    Promise.all(
      milestones.map((m, i) =>
        // The longer holds of a movement are held, never read from a short balance on a rung above.
        reached(m.movement, m.type, m.value, milestones[i - 1]?.movement === m.movement),
      ),
    ),
  ]);
  const idOf = new Map(rows.map((r) => [r.enName, r.id]));
  const history = await getExerciseHistory([...idOf.values()]);
  const steps = milestones.map((m, i) => ({
    ...m,
    // A milestone above it, reached, says this one too. Not for a longer hold: only the movement itself does.
    reached: done.some(
      (yes, k) =>
        yes &&
        k >= i &&
        (milestones[i - 1]?.movement !== m.movement || milestones[k]?.movement === m.movement),
    ),
    best: history.get(ghostKey(idOf.get(m.movement) ?? -1, m.type))?.best ?? null,
  }));
  const declared = starts[theme] ?? null;
  const firstLeft = steps.findIndex((s) => !s.reached);
  return {
    steps,
    declared,
    current: Math.max(declared ?? 0, firstLeft === -1 ? steps.length : firstLeft),
  };
}

/**
 * The programme the goal's one button opens: the one under way, so a hero never drops a story half
 * told, unless they said they are already past it. Else the one that leads to the next milestone.
 */
export function goalProgramme(
  { steps, declared, current }: Goal,
  running: ReadonlySet<string>,
): string | undefined {
  const underWay = steps.filter((s, i) => i >= (declared ?? 0) && running.has(s.programme)).at(-1);
  return (underWay ?? steps[Math.min(current, steps.length - 1)])?.programme;
}

/** Where the hero is and what comes next, for the offer. `now` is null for one who starts out. */
export function goalAim({ steps, current }: Goal): {
  aim: GoalStep | undefined;
  now: { step: GoalStep; value: number } | null;
} {
  const aim = steps[Math.min(current, steps.length - 1)];
  const before = steps[current - 1];
  if (!aim || current >= steps.length) return { aim, now: null };
  const said = before?.movement === aim.movement ? before.value : 0;
  // A record at the milestone's value or past it, not yet held three times, would read backwards.
  const held = aim.best !== null && aim.best < aim.value ? aim.best : 0;
  const value = Math.max(said, held);
  if (value > 0) return { aim, now: { step: aim, value } };
  return { aim, now: before ? { step: before, value: before.value } : null };
}
