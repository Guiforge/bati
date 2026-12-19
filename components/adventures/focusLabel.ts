import type { TFunction } from "i18next";
import type { GoalFilter } from "@/constants/adventureShelves";
import { MUSCLE_LABELS } from "@/db/labels";
import type { TrainingFocus } from "@/db/quests";
import type { AppLanguage } from "@/src/i18n/deviceLanguage";

/**
 * "Force · Bras · Dos": what an adventure trains. One reading for the gallery and the editor.
 * An adventure found under "Yoga" says Yoga here too, not the "Mobility" of its quests.
 */
export function focusLabel(
  focus: TrainingFocus,
  language: AppLanguage,
  t: TFunction,
  goal?: { filter: GoalFilter } | null,
): string {
  return [
    goal?.filter === "mobility"
      ? t("adventures.filter_mobility")
      : focus.archetype
        ? t(`quests.archetype_${focus.archetype}`)
        : null,
    ...focus.muscles.map((m) => MUSCLE_LABELS[m]?.[language] ?? m),
  ]
    .filter(Boolean)
    .join(" · ");
}
