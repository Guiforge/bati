// Barrel for the symbols actually imported via "@/db" — most callers import their
// submodule directly; add here only when a screen genuinely needs the shorthand.

export type {
  ActiveAdventureRun,
  ActiveRunProgress,
  Adventure,
  AdventureDetails,
  AdventureStepTemplate,
} from "./adventures";
export {
  activeRunAdventureIds,
  activeRunProgress,
  adventureOrder,
  completeAdventureRunStep,
  getActiveAdventureRun,
  getAdventureDetails,
  getAdventureIdForRunStep,
  getAnyActiveAdventureRun,
  getFinishedRunCountsByAdventure,
  leaveAdventureRun,
  listAdventures,
  missingStepQuests,
  offeredFirstStep,
  startAdventureRun,
} from "./adventures";
export { db, schema } from "./client";
export type { SessionSummary } from "./completed";
export {
  getCompletedSessionById,
  getQuestSessionHistory,
  getRecentSessionHistory,
} from "./completed";
export { suggestDifficultyFromSessions } from "./difficultySuggestion";
export {
  estimateQuestSeconds,
  formatDuration,
  formatDurationEstimate,
} from "./estimate";
export {
  deleteUserExercise,
  getExerciseById,
  getExerciseUsage,
  heroFirst,
  isUserExercise,
  listExercises,
  pickableExercises,
  retireUserExercise,
  unretireUserExercise,
} from "./exercises";
export { worksSparedZone } from "./heroAdventures";
export { preferences, type TrainingLevel } from "./preferences";
// One entry point for a gallery, deliberately: it reads the hero's ladder and records once for
// every card, which is what the per-card estimates behind it cannot do on their own.
export { previewQuest, previewQuests, previewSlots, type QuestPreview } from "./preview";
export type { QuestConfig } from "./questConfig";
export {
  applyQuestConfig,
  clearQuestConfig,
  getQuestConfig,
  hasQuestOverrides,
  indexExercises,
  saveQuestConfig,
  withoutSlotSwap,
} from "./questConfig";
export type { TrainingFocus } from "./quests";
export {
  adventuresUsingQuest,
  createQuestTemplate,
  Difficulty,
  deleteQuest,
  getEligibleQuestIds,
  getQuestById,
  getQuestTemplateById,
  isUserQuest,
  listQuestTemplates,
  setQuestExercises,
  trainingFocus,
  USER_QUEST_AUTHOR,
  updateQuestMeta,
} from "./quests";
export {
  REST_RANGE,
  ROUNDS_RANGE,
  TARGET_RANGE,
  targetRangeFor,
} from "./targets";
export {
  calculateLevelFromXp as calculateUserLevelFromXp,
  getTotalXp,
  getXpForLevel,
} from "./userLevel";
// `db/xp.ts` is the only place the XP arithmetic and its constants live. Only the screens' entry
// point is re-exported here; `saveSession` and the tests import the module itself.
export { estimateQuestXp } from "./xp";
export { sparedExerciseIds } from "./zone";
