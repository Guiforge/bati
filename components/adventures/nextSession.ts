import {
  type ActiveAdventureRun,
  type AdventureDetails,
  getActiveAdventureRun,
  getAdventureDetails,
  missingStepQuests,
  offeredFirstStep,
  previewQuest,
} from "@/db";
import { stepDoneToday } from "@/db/dates";
import { canDo, kitOf } from "@/db/equipment";
import type { Exercise } from "@/db/exercises";
import { previewSlots } from "@/db/preview";
import { loadSlotJournal, type QuestExercise } from "@/db/quests";
import type { EquipmentCode } from "@/db/schema";

export type NextSession = {
  adventureId: number;
  run: ActiveAdventureRun | null;
  level: "easy" | "medium" | "hard";
  /** 0-based: the step the button opens. */
  index: number;
  done: number;
  total: number;
  seconds: number;
  doneToday: boolean;
  /** A step lost its quest and no run is under way: nothing to start. */
  unplayable: boolean;
  missingKit: EquipmentCode[];
  /** The movements of that session as this hero will run them, and how many rounds of them. */
  slots: QuestExercise[];
  rounds: number;
  /** Every session of the programme, in order. */
  quests: AdventureDetails["steps"][number]["quest"][];
};

/**
 * What the big card's button opens, priced as the adventure's page prices it: same journal, same
 * level, so the two never quote two lengths for one session.
 */
export async function loadNextSession(
  adventureId: number,
  exercisesById: Record<number, Exercise>,
  suggested: "easy" | "medium" | "hard",
  owned: readonly EquipmentCode[] | null,
): Promise<NextSession | null> {
  const [details, run, offered, missing] = await Promise.all([
    getAdventureDetails(adventureId),
    getActiveAdventureRun(adventureId),
    offeredFirstStep(adventureId),
    missingStepQuests(adventureId),
  ]);
  if (!details) return null;

  const offer = run ? null : offered;
  const index = run?.activeStep?.stepIndex ?? (offer ? 1 : 0);
  const step = details.steps.find((s) => s.stepIndex === index) ?? details.steps[0];
  if (!step) return null;

  const journal = await loadSlotJournal(step.quest.exercises.map((qex) => qex.exerciseId));
  const level = run?.run.difficultyOverride ?? suggested;
  const { seconds } = previewQuest(step.quest, exercisesById, null, journal, level);
  const kit = kitOf(
    details.steps.flatMap((s) => s.quest.exercises.map((qex) => qex.exerciseId)),
    exercisesById,
  );
  const have = owned && new Set(owned);

  return {
    adventureId,
    run,
    level: suggested,
    index: step.stepIndex,
    done: run?.steps.filter((s) => s.status === "completed").length ?? (offer ? 1 : 0),
    total: details.steps.length,
    seconds,
    doneToday: run !== null && stepDoneToday(run.steps),
    unplayable: missing.length > 0 && !run,
    missingKit: kit.filter((code) => !canDo(code, have)),
    slots: previewSlots(step.quest, exercisesById, journal, level),
    rounds: step.quest.rounds,
    quests: details.steps.map((s) => s.quest),
  };
}
