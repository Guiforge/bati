import { useTranslation } from "react-i18next";
import { XStack, YStack } from "tamagui";
import { stepValue, useSessionWords } from "@/components/adventures/goalWords";
import type { NextSession } from "@/components/adventures/nextSession";
import { Text } from "@/components/common/Text";
import { ArrowRight } from "@/components/icons";
import { type Goal, type GoalStep, goalAim } from "@/db/goals";
import type { AppLanguage } from "@/stores/settings";

function Mark({
  title,
  step,
  value,
  caption,
  lit,
  language,
}: {
  title: string;
  step: GoalStep;
  value: number;
  /** Named under its value only when the two sides are two movements. */
  caption: boolean;
  lit?: boolean;
  language: AppLanguage;
}) {
  const { t } = useTranslation();
  return (
    <YStack flex={1} items="center" gap="1" accessible>
      <Text fontSize={14} color="textSecondary">
        {title}
      </Text>
      <Text
        fontFamily="heading"
        fontWeight="700"
        fontSize={24}
        color={lit ? "primaryText" : "text"}
        style={{ textAlign: "center" }}
      >
        {stepValue(step, value, language)}
      </Text>
      {caption ? (
        <Text fontSize={13} color="textSecondary" style={{ textAlign: "center" }}>
          {t(`adventures.goal_step_${step.label}`)}
        </Text>
      ) : null}
    </YStack>
  );
}

/** "Today 30s, next goal 1 min": what the programme on offer is for. */
export function GoalAim({ goal, language }: { goal: Goal; language: AppLanguage }) {
  const { t } = useTranslation();
  const { aim, now } = goalAim(goal);
  if (!aim) return null;
  const same = now?.step.movement === aim.movement;
  return (
    <YStack testID="goal-aim" rounded="4" bg="surface" p="4" gap="2">
      <XStack items="center" gap="2">
        {now ? (
          <>
            <Mark
              title={t("adventures.goal_now")}
              step={now.step}
              value={now.value}
              caption={!same}
              language={language}
            />
            <ArrowRight size={24} color="primaryText" />
          </>
        ) : null}
        <Mark
          title={t("adventures.goal_aim")}
          step={aim}
          value={aim.value}
          caption={!same}
          lit
          language={language}
        />
      </XStack>
      {same ? (
        <Text fontSize={13} color="textSecondary" style={{ textAlign: "center" }}>
          {t(`adventures.goal_step_${aim.label}`)}
        </Text>
      ) : null}
    </YStack>
  );
}

/** Sessions of the programme by number, from `from` (0-based), each with what it is for. */
export function SessionTurns({
  title,
  quests,
  from,
  count,
  language,
}: {
  title: string;
  quests: NextSession["quests"];
  from: number;
  count: number;
  language: AppLanguage;
}) {
  const words = useSessionWords(language);
  const shown = quests.slice(from, from + count);
  if (shown.length === 0) return null;
  return (
    <YStack testID="goal-turns" rounded="4" bg="surface" p="4" gap="3">
      <Text
        accessibilityRole="header"
        fontFamily="heading"
        fontWeight="700"
        fontSize={18}
        color="text"
      >
        {title}
      </Text>
      {shown.map((quest, i) => {
        const { name, why } = words(quest);
        const number = from + i + 1;
        return (
          <XStack key={number} gap="3" items="center" accessible>
            <YStack
              minW={34}
              height={34}
              rounded="10"
              borderWidth={2}
              borderColor="textSecondary"
              items="center"
              justify="center"
            >
              <Text fontFamily="heading" fontWeight="700" fontSize={16} color="text">
                {number}
              </Text>
            </YStack>
            <YStack flex={1}>
              <Text fontFamily="heading" fontWeight="700" fontSize={18} color="text">
                {name}
              </Text>
              {why ? (
                <Text fontSize={14} color="textSecondary">
                  {why}
                </Text>
              ) : null}
            </YStack>
          </XStack>
        );
      })}
    </YStack>
  );
}
