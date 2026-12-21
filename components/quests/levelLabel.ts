import type { TFunction } from "i18next";
import { Difficulty } from "@/db";

export function levelLabel(level: Difficulty, t: TFunction) {
  if (level === Difficulty.Easy) return t("quests.level_easy");
  if (level === Difficulty.Hard) return t("quests.level_hard");
  return t("quests.level_medium");
}
