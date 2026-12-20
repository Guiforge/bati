import { and, eq } from "drizzle-orm";
import type { AppLanguage } from "@/src/i18n/deviceLanguage";
import { localizedText } from "@/src/i18n/localized";
import { db, schema } from "./client";
import { stepDoneToday } from "./dates";

const { adventureRunSteps, adventureRuns, adventures, adventureSteps } = schema;

/**
 * Get the narrative for a specific adventure run step.
 */
export async function getAdventureStepNarrative(
  runStepId: number,
  language: AppLanguage = "en",
): Promise<string | null> {
  const result = await db
    .select({
      enNarrative: adventureSteps.enNarrative,
      frNarrative: adventureSteps.frNarrative,
      deNarrative: adventureSteps.deNarrative,
      esNarrative: adventureSteps.esNarrative,
      ruNarrative: adventureSteps.ruNarrative,
      zhNarrative: adventureSteps.zhNarrative,
    })
    .from(adventureRunSteps)
    .innerJoin(adventureRuns, eq(adventureRuns.id, adventureRunSteps.runId))
    .innerJoin(
      adventureSteps,
      and(
        eq(adventureSteps.adventureId, adventureRuns.adventureId),
        eq(adventureSteps.stepIndex, adventureRunSteps.stepIndex),
        // A step the hero's edit changed under a run shows no narrative, not the wrong one.
        eq(adventureSteps.questId, adventureRunSteps.questId),
      ),
    )
    .where(eq(adventureRunSteps.id, runStepId))
    .limit(1);

  const row = result[0];
  if (!row) return null;

  const text = localizedText(row, "narrative", language);
  return text || null;
}

/**
 * Get the outro narrative for a specific adventure run step.
 */
export async function getAdventureStepOutroNarrative(
  runStepId: number,
  language: AppLanguage = "en",
): Promise<string | null> {
  const result = await db
    .select({
      enOutroNarrative: adventureSteps.enOutroNarrative,
      frOutroNarrative: adventureSteps.frOutroNarrative,
      deOutroNarrative: adventureSteps.deOutroNarrative,
      esOutroNarrative: adventureSteps.esOutroNarrative,
      ruOutroNarrative: adventureSteps.ruOutroNarrative,
      zhOutroNarrative: adventureSteps.zhOutroNarrative,
    })
    .from(adventureRunSteps)
    .innerJoin(adventureRuns, eq(adventureRuns.id, adventureRunSteps.runId))
    .innerJoin(
      adventureSteps,
      and(
        eq(adventureSteps.adventureId, adventureRuns.adventureId),
        eq(adventureSteps.stepIndex, adventureRunSteps.stepIndex),
        // A step the hero's edit changed under a run shows no narrative, not the wrong one.
        eq(adventureSteps.questId, adventureRunSteps.questId),
      ),
    )
    .where(eq(adventureRunSteps.id, runStepId))
    .limit(1);

  const row = result[0];
  if (!row) return null;

  const text = localizedText(row, "outroNarrative", language);
  return text || null;
}

/**
 * Where a run step stands in its adventure: what the quest screen it opens says above the quest, so
 * the hero still reads what they are training for. Null when the step or its adventure is gone.
 */
export async function getRunStepPlace(runStepId: number) {
  const rows = await db
    .select({
      runId: adventureRunSteps.runId,
      stepIndex: adventureRunSteps.stepIndex,
      author: adventures.author,
      enTitle: adventures.enTitle,
      frTitle: adventures.frTitle,
      deTitle: adventures.deTitle,
      esTitle: adventures.esTitle,
      ruTitle: adventures.ruTitle,
      zhTitle: adventures.zhTitle,
    })
    .from(adventureRunSteps)
    .innerJoin(adventureRuns, eq(adventureRuns.id, adventureRunSteps.runId))
    .innerJoin(adventures, eq(adventures.id, adventureRuns.adventureId))
    .where(eq(adventureRunSteps.id, runStepId))
    .limit(1);
  const row = rows[0];
  if (!row) return null;

  const steps = await db
    .select({ completedAt: adventureRunSteps.completedAt })
    .from(adventureRunSteps)
    .where(eq(adventureRunSteps.runId, row.runId));
  const { stepIndex, runId: _runId, ...adventure } = row;
  return {
    adventure,
    current: stepIndex + 1,
    total: steps.length,
    doneToday: stepDoneToday(steps),
  };
}
