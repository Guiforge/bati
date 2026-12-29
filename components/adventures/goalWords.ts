import { useTranslation } from "react-i18next";
import type { NextSession } from "@/components/adventures/nextSession";
import { GOAL_SESSIONS } from "@/constants/goals";
import { formatDurationEstimate } from "@/db/estimate";
import type { GoalStep } from "@/db/goals";
import { formatTarget, perSideLabel } from "@/db/targets";
import { localizedTitle } from "@/src/i18n/localized";
import type { AppLanguage } from "@/stores/settings";

/** "30s", "1 min" (a goal, not a stopwatch), "10s per side". */
export const stepValue = (step: GoalStep, value: number, language: AppLanguage) =>
  perSideLabel(
    step.type === "time" && value === 60
      ? formatDurationEstimate(value, language)
      : formatTarget({ type: step.type, value }, language),
    step.perSide === true,
    language,
  );

/** What a session is for, or its own name when the table does not know it. */
export function useSessionWords(language: AppLanguage) {
  const { t } = useTranslation();
  return (quest: NextSession["quests"][number]) => {
    const kind = GOAL_SESSIONS[quest.enTitle];
    return kind
      ? {
          name: t(`adventures.goal_session_${kind}`),
          why: t(`adventures.goal_session_${kind}_why`),
        }
      : { name: localizedTitle(quest, language), why: null };
  };
}
