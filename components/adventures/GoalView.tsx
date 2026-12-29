import { Image } from "expo-image";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, type ScrollViewInstance } from "react-native";
import { XStack, YStack } from "tamagui";
import { GoalAim, SessionTurns } from "@/components/adventures/GoalOffer";
import { GoalPath } from "@/components/adventures/GoalPath";
import { useSessionWords } from "@/components/adventures/goalWords";
import { loadNextSession, type NextSession } from "@/components/adventures/nextSession";
import { SessionAction } from "@/components/adventures/SessionAction";
import { Painting } from "@/components/adventures/seriesParts";
import { sessionLabel, useStartAdventure } from "@/components/adventures/useStartAdventure";
import { AppButton } from "@/components/common/AppButton";
import { Text } from "@/components/common/Text";
import { useConfirmDialog } from "@/components/common/useConfirmDialog";
import { ChevronRight } from "@/components/icons";
import { getExerciseAsset } from "@/constants/assetMap";
import {
  type Adventure,
  activeRunProgress,
  getFinishedRunCountsByAdventure,
  getRecentSessionHistory,
  listExercises,
  suggestDifficultyFromSessions,
} from "@/db";
import { type Goal, goalProgramme, loadGoal } from "@/db/goals";
import { preferences } from "@/db/preferences";
import { startingDifficulty } from "@/db/questConfig";
import { formatTarget, perSideLabel } from "@/db/targets";
import { localizedName, localizedTitle } from "@/src/i18n/localized";
import { reportError } from "@/src/reportError";
import { type AppLanguage, useSettingsStore } from "@/stores/settings";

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
    activeRunProgress(),
    getFinishedRunCountsByAdventure(),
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
    beaten: new Set(finished.keys()),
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
            {t("adventures.goal_rest", { total: next.total })}
          </Text>
        ) : null}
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

/** The session of the day: what it is for, its movements, and the two that follow. */
function Today({
  adventure,
  next,
  language,
  onOpen,
}: {
  adventure: Adventure;
  next: NextSession;
  language: AppLanguage;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const words = useSessionWords(language);
  const quest = next.quests[next.index];
  const picture = next.slots[0]?.exercise.imagePath;
  return (
    <>
      <YStack>
        <XStack
          testID="goal-programme"
          minH={44}
          gap="1"
          items="center"
          opacity="press:0.7"
          accessibilityRole="button"
          onPress={onOpen}
        >
          <Text shrink={1} fontSize={14} color="textSecondary">
            {t("adventures.goal_session_at", {
              title: localizedTitle(adventure, language),
              number: next.index + 1,
              total: next.total,
            })}
          </Text>
          <ChevronRight size={16} color="textSecondary" />
        </XStack>
        {quest ? (
          <Text
            accessibilityRole="header"
            fontFamily="heading"
            fontWeight="700"
            fontSize={26}
            color="text"
          >
            {words(quest).name}
          </Text>
        ) : null}
      </YStack>
      {picture ? (
        <YStack height={230}>
          <Image
            source={getExerciseAsset(picture)}
            style={{ width: "100%", height: "100%" }}
            contentFit="contain"
            accessible={false}
          />
        </YStack>
      ) : null}
      <YStack testID="goal-slots" rounded="4" bg="surface" p="4" gap="3">
        {next.slots.map((slot) => (
          <YStack key={slot.id} accessible>
            <Text fontFamily="heading" fontWeight="700" fontSize={18} color="text">
              {localizedName(slot.exercise, language)}
            </Text>
            <Text fontSize={14} color="textSecondary">
              {`${next.rounds} × ${perSideLabel(formatTarget(slot.target, language), slot.exercise.perSide, language)}`}
            </Text>
          </YStack>
        ))}
      </YStack>
      <SessionTurns
        title={t("adventures.goal_upcoming")}
        quests={next.quests}
        from={next.index + 1}
        count={2}
        language={language}
      />
    </>
  );
}

/**
 * A goal with milestones, one question at a time: where the hero stands, the programme on offer,
 * then the session of the day over the road. The run is what says the offer was accepted.
 */
export function GoalView({
  theme,
  adventures,
}: {
  theme: string;
  adventures: readonly Adventure[];
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const language = useSettingsStore((s) => s.language);
  const { ask, dialog } = useConfirmDialog();
  const { start, accept, isStarting } = useStartAdventure(ask);
  const [state, setState] = useState<Loaded | null>(null);
  const [picking, setPicking] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);

  const refresh = useCallback(() => load(theme, adventures).then(setState), [theme, adventures]);
  // On focus: a session just finished may have moved the road.
  useFocusEffect(
    useCallback(() => {
      refresh().catch((e: unknown) => reportError("adventures.goal", e));
    }, [refresh]),
  );

  if (!state) return null;
  const { goal, adventure, next, beaten } = state;
  // Each answer changes the whole screen, and is tapped lower down.
  const toTop = () => scroll.current?.scrollTo({ y: 0, animated: false });
  // Asked once, and never when the journal already answers.
  const asking = picking || (goal.declared === null && goal.current === 0 && !next?.run);
  const accepted = Boolean(next?.run);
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
  const onAccepted = () => {
    refresh()
      .then(toTop)
      .catch((e: unknown) => reportError("adventures.goal", e));
  };
  const open = (a: Adventure) => router.push(`/adventures/${a.id}` as never);
  // Quiet under the offer, where one button is the answer.
  const change = (quiet: boolean) => (
    <AppButton
      testID="goal-change"
      variant="outline"
      borderWidth={quiet ? 0 : 1}
      onPress={() => {
        setPicking(true);
        toTop();
      }}
    >
      {t("adventures.goal_change")}
    </AppButton>
  );
  const road = (
    <GoalPath
      goal={goal}
      adventures={adventures}
      beaten={beaten}
      language={language}
      onPick={asking ? pick : undefined}
      onOpen={open}
    />
  );

  const body = () => {
    if (asking) {
      return (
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
          {road}
        </>
      );
    }
    if (next && accepted) {
      return (
        <>
          <Today
            adventure={adventure}
            next={next}
            language={language}
            onOpen={() => open(adventure)}
          />
          {road}
          {change(false)}
        </>
      );
    }
    return <Offer {...state} language={language} />;
  };

  return (
    <YStack flex={1}>
      <ScrollView
        ref={scroll}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24, gap: 14 }}
      >
        {body()}
      </ScrollView>
      {asking ? null : (
        <YStack px="5" py="3" gap="2" borderTopWidth={1} borderColor="surface2" bg="background">
          {next && !accepted && !next.unplayable ? (
            <>
              <AppButton
                testID="goal-accept"
                variant="primary"
                minH={52}
                fontSize={18}
                disabled={isStarting}
                onPress={() => accept(next, onAccepted)}
              >
                {t("adventures.goal_accept")}
              </AppButton>
              {change(true)}
            </>
          ) : (
            <SessionAction
              next={next}
              label={next ? sessionLabel(t, adventure, next, language) : ""}
              onStart={start}
              isStarting={isStarting}
            />
          )}
        </YStack>
      )}
      {dialog}
    </YStack>
  );
}
