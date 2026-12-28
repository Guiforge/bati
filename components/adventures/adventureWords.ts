import type { TFunction } from "i18next";
import { goalOf } from "@/constants/adventureShelves";
import { getAdventureAsset } from "@/constants/assetMap";
import type { Adventure } from "@/db";
import { adventureWeeks } from "@/db/estimate";
import { localizedTitle } from "@/src/i18n/localized";
import type { AppLanguage } from "@/stores/settings";

/** "Vise ta première traction": what it is for. One the hero wrote goes by its name. */
export function leadOf(a: Adventure, language: AppLanguage, t: TFunction): string {
  const goal = goalOf(a);
  if (goal) return t(`adventures.goal_${goal.goal}`);
  return localizedTitle(a, language) || localizedTitle(a.coverQuest, language);
}

export const coverOf = (a: Adventure) => (a.imagePath ? getAdventureAsset(a.imagePath) : null);

/** "≈ 8 weeks", the chapters added up. */
export function weeksOf(steps: Adventure[], pace: number | null | undefined, t: TFunction) {
  if (pace === undefined) return null;
  const count = steps.reduce((sum, a) => sum + adventureWeeks(a.stepsCount, pace ?? undefined), 0);
  return t("adventures.weeks", { count });
}
