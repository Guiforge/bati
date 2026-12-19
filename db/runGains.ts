import { and, asc, desc, eq } from "drizzle-orm";
import { db, schema } from "./client";
import { fetchLadderRows, type LadderRow } from "./exercises";
import type { Target } from "./targets";

const { adventureRuns, adventureRunSteps, completedExercises, completedQuest } = schema;

const MAX_LINES = 3;

export type RunGain =
  | { kind: "rung"; from: LadderRow; to: LadderRow }
  | { kind: "figure"; exercise: LadderRow; from: Target; to: Target };

export type RunGains = { sessions: number; gains: RunGain[] };

/**
 * What the last finished run of an adventure changed, read back from the sessions of its steps.
 * Nothing is stored, so a corrected or deleted session corrects this too.
 *
 * A rung first, since that is what a programme is for. A figure only between two sessions of the
 * same quest at the same level: the level and the quest's band move the target on their own, and
 * that would be the app's doing, not the hero's. Never a drop: a run without a gain says how many
 * sessions were done.
 */
export async function getLastRunGains(adventureId: number): Promise<RunGains | null> {
  const [run] = await db
    .select({ id: adventureRuns.id })
    .from(adventureRuns)
    .where(and(eq(adventureRuns.adventureId, adventureId), eq(adventureRuns.status, "finished")))
    .orderBy(desc(adventureRuns.finishedAt), desc(adventureRuns.id))
    .limit(1);
  if (!run) return null;

  const [rows, ladder] = await Promise.all([
    db
      .select({
        sessionId: completedQuest.id,
        questId: completedQuest.questId,
        level: completedQuest.userLevel,
        exerciseId: completedExercises.exerciseId,
        type: completedExercises.resultType,
        value: completedExercises.resultValue,
        target: completedExercises.targetValue,
        prescribed: completedExercises.prescribedValue,
        neutral: completedExercises.ladderNeutral,
      })
      .from(adventureRunSteps)
      .innerJoin(completedQuest, eq(completedQuest.id, adventureRunSteps.completedSessionId))
      // Left: an outing has no sets and still counts as a session of the run.
      .leftJoin(completedExercises, eq(completedExercises.sessionId, completedQuest.id))
      .where(eq(adventureRunSteps.runId, run.id))
      .orderBy(asc(adventureRunSteps.stepIndex)),
    fetchLadderRows(),
  ]);
  const byId = new Map(ladder.map((r) => [r.id, r]));

  /** The best set of each movement, session after session. */
  type Effort = { exerciseId: number; group: string; best: Target; met: boolean };
  const efforts = new Map<string, Effort>();
  for (const r of rows) {
    // A neutral set (a light week, a movement left midway) is not a measure of the hero.
    if (r.exerciseId === null || r.value === null || r.type === null || r.neutral) continue;
    const key = `${r.sessionId}:${r.exerciseId}`;
    const asked = r.prescribed ?? r.target;
    const met = asked !== null && r.value >= asked;
    const known = efforts.get(key);
    if (known) {
      known.met ||= met;
      known.best.value = Math.max(known.best.value, r.value);
    } else {
      efforts.set(key, {
        exerciseId: r.exerciseId,
        group: `${r.questId}:${r.level}:${r.exerciseId}:${r.type}`,
        best: { type: r.type, value: r.value },
        met,
      });
    }
  }
  const ordered = [...efforts.values()];

  const gains = [...climbs(ordered, byId), ...figures(ordered, byId)].slice(0, MAX_LINES);
  return { sessions: new Set(rows.map((r) => r.sessionId)).size, gains };
}

/** What sits under a movement on its ladder, nearest first. `seen` stops on a cycle in the seed. */
function rungsBelow(row: LadderRow, byId: ReadonlyMap<number, LadderRow>): LadderRow[] {
  const below: LadderRow[] = [];
  const seen = new Set([row.id]);
  let next = byId.get(row.prerequisiteExerciseId ?? -1);
  while (next && !seen.has(next.id)) {
    seen.add(next.id);
    below.push(next);
    next = byId.get(next.prerequisiteExerciseId ?? -1);
  }
  return below;
}

/** The longest climb on each ladder: from a movement done earlier to a harder one whose target was met. */
function climbs(
  efforts: { exerciseId: number; met: boolean }[],
  byId: ReadonlyMap<number, LadderRow>,
): RunGain[] {
  const best = new Map<number, { from: LadderRow; to: LadderRow; rungs: number }>();
  const before = new Set<number>();
  for (const { exerciseId, met } of efforts) {
    const to = met ? byId.get(exerciseId) : undefined;
    const below = to ? rungsBelow(to, byId) : [];
    const rungs = below.findLastIndex((r) => before.has(r.id)) + 1;
    const from = below[rungs - 1];
    const root = below.at(-1)?.id ?? exerciseId;
    if (to && from && rungs > (best.get(root)?.rungs ?? 0)) best.set(root, { from, to, rungs });
    before.add(exerciseId);
  }
  return [...best.values()]
    .sort((a, b) => b.rungs - a.rungs)
    .map(({ from, to }) => ({ kind: "rung", from, to }));
}

function figures(
  efforts: { exerciseId: number; group: string; best: Target }[],
  byId: ReadonlyMap<number, LadderRow>,
): RunGain[] {
  const spans = new Map<string, { exerciseId: number; from: Target; to: Target }>();
  for (const { exerciseId, group, best } of efforts) {
    const span = spans.get(group);
    if (span) span.to = best;
    else spans.set(group, { exerciseId, from: best, to: best });
  }
  // One line per movement: two quests may share it.
  const told = new Set<number>();
  return [...spans.values()]
    .filter((s) => s.to.value > s.from.value)
    .sort((a, b) => b.to.value / b.from.value - a.to.value / a.from.value)
    .flatMap(({ exerciseId, from, to }) => {
      const exercise = byId.get(exerciseId);
      if (!exercise || told.has(exerciseId)) return [];
      told.add(exerciseId);
      return [{ kind: "figure" as const, exercise, from, to }];
    });
}
