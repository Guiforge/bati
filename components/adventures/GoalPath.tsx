import { useTranslation } from "react-i18next";
import { XStack, YStack } from "tamagui";
import { stepValue } from "@/components/adventures/goalWords";
import { Text } from "@/components/common/Text";
import { Check } from "@/components/icons";
import type { Goal } from "@/db/goals";
import type { AppLanguage } from "@/stores/settings";

function Row({
  label,
  reached,
  onPress,
}: {
  label: string;
  /** Proven by the journal: ticked. What was only said never is. */
  reached: boolean;
  onPress: () => void;
}) {
  return (
    <XStack
      testID="goal-step"
      minH={56}
      px="4"
      py="2"
      gap="3"
      items="center"
      opacity="press:0.7"
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ checked: reached }}
      onPress={onPress}
    >
      <YStack
        width={26}
        height={26}
        rounded="10"
        items="center"
        justify="center"
        borderWidth={2}
        borderColor="textSecondary"
      >
        {reached ? <Check size={14} color="text" /> : null}
      </YStack>
      <Text flex={1} fontFamily="heading" fontWeight="700" fontSize={18} color="text">
        {label}
      </Text>
    </XStack>
  );
}

/** The milestones of a goal as answers to "tap what you can already do". */
export function GoalPath({
  goal,
  language,
  onPick,
}: {
  goal: Goal;
  language: AppLanguage;
  onPick: (known: number) => void;
}) {
  const { t } = useTranslation();
  return (
    <YStack rounded="4" overflow="hidden" bg="surface" py="2">
      <Row label={t("adventures.goal_beginner")} reached={false} onPress={() => onPick(0)} />
      {goal.steps.map((step, i) => (
        <Row
          key={`${step.movement}-${step.value}`}
          label={`${t(`adventures.goal_step_${step.label}`)}, ${stepValue(step, step.value, language)}`}
          reached={step.reached}
          onPress={() => onPick(i + 1)}
        />
      ))}
    </YStack>
  );
}
