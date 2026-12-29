import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, type ScrollViewInstance } from "react-native";
import { YStack } from "tamagui";
import { GoalAim, SessionTurns } from "@/components/adventures/GoalOffer";
import { GoalPath } from "@/components/adventures/GoalPath";
import { loadNextSession, type NextSession } from "@/components/adventures/nextSession";
import { Painting } from "@/components/adventures/seriesParts";
import { useStartAdventure } from "@/components/adventures/useStartAdventure";
import { AppButton } from "@/components/common/AppButton";
import { Text } from "@/components/common/Text";
import { useConfirmDialog } from "@/components/common/useConfirmDialog";
import { GOAL_TREE } from "@/constants/goals";
import {
  type Adventure,
  activeRunProgress,
  getRecentSessionHistory,
  listExercises,
  suggestDifficultyFromSessions,
} from "@/db";
import { type Goal, goalProgramme, loadGoal } from "@/db/goals";
import { preferences } from "@/db/preferences";
import { startingDifficulty } from "@/db/questConfig";
import { localizedText, localizedTitle } from "@/src/i18n/localized";
import { reportError } from "@/src/reportError";
import { type AppLanguage, useSettingsStore } from "@/stores/settings";

type Loaded = {
  goal: Goal;
  /** The programme on offer, and its next session. */
  adventure: Adventure;
  next: NextSession | null;
};

async function load(theme: string, adventures: readonly Adventure[]): Promise<Loaded | null> {
  const [goal, running, exercises, history, answer, owned] = await Promise.all([
    loadGoal(theme),
    activeRunProgress(),
    listExercises(),
    getRecentSessionHistory(10),
    preferences.getTrainingLevel(),
    preferences.getOwnedEquipment(),
  ]);
  if (!goal) return null;
  // Accepted and never walked is no story half told: a new starting point may still move it.
  const walked = new Set(running.filter((r) => r.completedCount > 0).map((r) => r.adventureId));
  const underWay = new Set(adventures.filter((a) => walked.has(a.id)).map((a) => a.enTitle));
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
  };
}

const Poster = ({ adventure }: { adventure: Adventure }) => (
  <YStack height={124} rounded="4" overflow="hidden" bg="surface">
    <Painting adventure={adventure} />
  </YStack>
);

/** The programme on offer: what it is for, and the turn its sessions take. */
function Offer({ goal, adventure, next, language }: Loaded & { language: AppLanguage }) {
  const { t } = useTranslation();
  return (
    <>
      <Poster adventure={adventure} />
      <YStack gap="1">
        <Text
          accessibilityRole="header"
          fontFamily="heading"
          fontWeight="700"
          fontSize={26}
          color="text"
        >
          {localizedTitle(adventure, language)}
        </Text>
        {next ? (
          <Text fontSize={14} color="textSecondary">
            {t("adventures.steps", { count: next.total })}
          </Text>
        ) : null}
        {/* Before the yes: what a beginner should play first, the room it takes, the rest days.
            Accepted, the programme's own page no longer shows it. */}
        <Text fontSize={14} color="textSecondary">
          {localizedText(adventure, "description", language)}
        </Text>
      </YStack>
      <GoalAim goal={goal} language={language} />
      {next ? (
        <SessionTurns
          title={t("adventures.goal_turns")}
          quests={next.quests}
          from={next.index}
          count={3}
          language={language}
        />
      ) : null}
    </>
  );
}

/**
 * A goal with milestones: where the hero stands, then the programme on offer. Accepted, it has a run
 * and its own page takes over, with the road of its sessions: this screen never stays in between.
 */
export function GoalView({
  theme,
  adventures,
  change,
}: {
  theme: string;
  adventures: readonly Adventure[];
  /** Opened to change the starting point: ask again, even with a programme under way. */
  change: boolean;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const language = useSettingsStore((s) => s.language);
  const { ask, dialog } = useConfirmDialog();
  const { accept, isStarting } = useStartAdventure(ask);
  const [state, setState] = useState<Loaded | null>(null);
  const [picking, setPicking] = useState(change);
  // Read when the screen comes back into view: the question is still open after a look at the paths.
  const asked = useRef(change);
  const scroll = useRef<ScrollViewInstance>(null);

  const show = useCallback(
    (loaded: Loaded | null, ask: boolean) => {
      asked.current = ask;
      if (loaded?.next?.run && !ask) {
        router.replace(`/adventures/${loaded.adventure.id}` as never);
        return;
      }
      setState(loaded);
      setPicking(ask);
    },
    [router],
  );
  useFocusEffect(
    useCallback(() => {
      load(theme, adventures)
        .then((loaded) => show(loaded, asked.current))
        .catch((e: unknown) => reportError("adventures.goal", e));
    }, [theme, adventures, show]),
  );

  if (!state) return null;
  const { goal, adventure, next } = state;
  const tree = GOAL_TREE[theme];
  // Each answer changes the whole screen, and is tapped lower down.
  const toTop = () => scroll.current?.scrollTo({ y: 0, animated: false });
  // Asked once, and never when the journal already answers.
  const asking = picking || (goal.declared === null && goal.current === 0);
  const pick = (known: number) => {
    preferences
      .setGoalStart(theme, known)
      .then(() => load(theme, adventures))
      .then((loaded) => {
        show(loaded, false);
        toTop();
      })
      .catch((e: unknown) => reportError("adventures.goalStart", e));
  };

  return (
    <YStack flex={1}>
      <ScrollView
        ref={scroll}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24, gap: 14 }}
      >
        {asking ? (
          <>
            <Poster adventure={adventure} />
            <Text
              accessibilityRole="header"
              fontFamily="heading"
              fontWeight="700"
              fontSize={24}
              color="text"
            >
              {t("adventures.goal_ask")}
            </Text>
            <GoalPath goal={goal} language={language} onPick={pick} />
            {tree === undefined ? null : (
              <AppButton
                testID="goal-path"
                variant="outline"
                borderWidth={0}
                onPress={() => router.push(`/paths?tree=${tree}` as never)}
              >
                {t("adventures.goal_path")}
              </AppButton>
            )}
          </>
        ) : (
          <Offer {...state} language={language} />
        )}
      </ScrollView>
      {asking || !next ? null : (
        <YStack px="5" py="3" gap="2" borderTopWidth={1} borderColor="surface2" bg="background">
          {next.unplayable ? (
            <Text fontSize={13} color="textSecondary">
              {t("adventures.missing_quest_own")}
            </Text>
          ) : (
            <AppButton
              testID="goal-accept"
              variant="primary"
              minH={52}
              fontSize={18}
              disabled={isStarting}
              onPress={() =>
                accept(next, () => router.replace(`/adventures/${adventure.id}` as never))
              }
            >
              {t("adventures.goal_accept")}
            </AppButton>
          )}
          <AppButton
            testID="goal-change"
            variant="outline"
            borderWidth={0}
            onPress={() => {
              asked.current = true;
              setPicking(true);
              toTop();
            }}
          >
            {t("adventures.goal_change")}
          </AppButton>
        </YStack>
      )}
      {dialog}
    </YStack>
  );
}
