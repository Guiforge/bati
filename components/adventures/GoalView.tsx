import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { YStack } from "tamagui";
import { leadOf } from "@/components/adventures/adventureWords";
import { GoalPath } from "@/components/adventures/GoalPath";
import { loadNextSession, type NextSession } from "@/components/adventures/nextSession";
import { SessionAction } from "@/components/adventures/SessionAction";
import { Painting } from "@/components/adventures/seriesParts";
import { sessionLabel, useStartAdventure } from "@/components/adventures/useStartAdventure";
import { AppButton } from "@/components/common/AppButton";
import { Text } from "@/components/common/Text";
import { useConfirmDialog } from "@/components/common/useConfirmDialog";
import {
  type Adventure,
  activeRunAdventureIds,
  getFinishedRunCountsByAdventure,
  getRecentSessionHistory,
  listExercises,
  suggestDifficultyFromSessions,
} from "@/db";
import { type Goal, goalProgramme, loadGoal } from "@/db/goals";
import { preferences } from "@/db/preferences";
import { startingDifficulty } from "@/db/questConfig";
import { reportError } from "@/src/reportError";
import { useSettingsStore } from "@/stores/settings";

type Loaded = {
  goal: Goal;
  /** The programme the button opens, and its next session. */
  adventure: Adventure;
  next: NextSession | null;
  beaten: ReadonlySet<number>;
};

async function load(theme: string, adventures: readonly Adventure[]): Promise<Loaded | null> {
  const [goal, running, finished, exercises, history, answer, owned] = await Promise.all([
    loadGoal(theme),
    activeRunAdventureIds(),
    getFinishedRunCountsByAdventure(),
    listExercises(),
    getRecentSessionHistory(10),
    preferences.getTrainingLevel(),
    preferences.getOwnedEquipment(),
  ]);
  if (!goal) return null;
  const underWay = new Set(adventures.filter((a) => running.has(a.id)).map((a) => a.enTitle));
  const title = goalProgramme(goal, underWay);
  const adventure = adventures.find((a) => a.enTitle === title);
  if (!adventure) return null;
  const { level } = suggestDifficultyFromSessions(history, {
    maxSessions: 10,
    defaultDifficulty: startingDifficulty(answer, history.length),
  });
  const byId = Object.fromEntries(exercises.map((e) => [e.id, e] as const));
  return {
    goal,
    adventure,
    next: await loadNextSession(adventure.id, byId, level, owned),
    beaten: new Set(finished.keys()),
  };
}

/** A goal with milestones: where it leads, the one button of the day, the road. */
export function GoalView({
  theme,
  adventures,
  toTop,
}: {
  theme: string;
  adventures: readonly Adventure[];
  /** Asking and answering both change what is at the top, and both are tapped lower down. */
  toTop: () => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const language = useSettingsStore((s) => s.language);
  const { ask, dialog } = useConfirmDialog();
  const { start, isStarting } = useStartAdventure(ask);
  const [state, setState] = useState<Loaded | null>(null);
  const [picking, setPicking] = useState(false);

  const refresh = useCallback(() => load(theme, adventures).then(setState), [theme, adventures]);
  // On focus: a session just finished may have moved the road.
  useFocusEffect(
    useCallback(() => {
      refresh().catch((e: unknown) => reportError("adventures.goal", e));
    }, [refresh]),
  );

  if (!state) return null;
  const { goal, adventure, next, beaten } = state;
  // Asked once, and never when the journal already answers.
  const asking = picking || (goal.declared === null && goal.current === 0);
  const pick = (known: number) => {
    preferences
      .setGoalStart(theme, known)
      .then(refresh)
      .then(() => {
        setPicking(false);
        toTop();
      })
      .catch((e: unknown) => reportError("adventures.goalStart", e));
  };
  const open = (a: Adventure) => router.push(`/adventures/${a.id}` as never);

  return (
    <YStack gap="4">
      <YStack
        testID="goal-programme"
        rounded="4"
        overflow="hidden"
        bg="surface"
        opacity="press:0.92"
        accessibilityRole="button"
        onPress={() => open(adventure)}
      >
        <YStack height={180} bg="background">
          <Painting adventure={adventure} />
        </YStack>
        <Text p="4" fontFamily="heading" fontWeight="700" fontSize={22} color="text">
          {leadOf(adventure, language, t)}
        </Text>
      </YStack>
      {asking ? (
        <Text
          accessibilityRole="header"
          fontFamily="heading"
          fontWeight="700"
          fontSize={20}
          color="text"
        >
          {t("adventures.goal_ask")}
        </Text>
      ) : (
        <YStack gap="3">
          <SessionAction
            next={next}
            label={next ? sessionLabel(t, adventure, next, language) : ""}
            onStart={start}
            isStarting={isStarting}
          />
        </YStack>
      )}
      <GoalPath
        goal={goal}
        adventures={adventures}
        beaten={beaten}
        language={language}
        onPick={asking ? pick : undefined}
        onOpen={open}
      />
      {asking ? null : (
        <AppButton
          testID="goal-change"
          variant="outline"
          onPress={() => {
            setPicking(true);
            toTop();
          }}
        >
          {t("adventures.goal_change")}
        </AppButton>
      )}
      {dialog}
    </YStack>
  );
}
