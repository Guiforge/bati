import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { XStack, YStack } from "tamagui";
import { AppButton } from "@/components/common/AppButton";
import { AppText } from "@/components/common/AppText";
import { Button } from "@/components/common/Button";
import { Pause } from "@/components/icons";
import { isOutdoors } from "@/db/expeditions";
import type { Quest, QuestExercise } from "@/db/quests";
import { formatSlotTarget } from "@/db/targets";
import { formatOvertime, formatTime, useSessionTimer } from "@/hooks/useSessionTimer";
import { localizedName, localizedTitle } from "@/src/i18n/localized";
import { useSessionStore } from "@/stores/session";
import { useSettingsStore } from "@/stores/settings";
import { FocusToggle } from "./FocusToggle";

/**
 * Focus mode: the session stripped to its timer, its current set and its next exercise.
 *
 * Rendered by `app/session.tsx` in place of the running and rest views when `focusMode` is
 * on, and only there: warm-up, countdown, pause and victory are untouched, so nothing about
 * starting or ending a session changes. The set can still be finished from here — Done logs
 * a hold at the clock and a counted set at its target, the stripped answer; a hero who did
 * more, less, or one side of a per-side hold leaves focus to say so, where the counter lives.
 * Skipping still skips, and the pause button stays, because a mode that traps the hero in it
 * is a bug, not a feature.
 */

/** The slot after this one: the next exercise of the round, or the first of the next round. */
function nextSlot(
  quest: Quest,
  roundIndex: number,
  exerciseIndex: number,
): QuestExercise | undefined {
  const nextInRound = quest.exercises[exerciseIndex + 1];
  if (nextInRound) return nextInRound;
  if (roundIndex + 1 < quest.rounds) return quest.exercises[0];
  return undefined;
}

export function FocusView() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const language = useSettingsStore((s) => s.language);
  const quest = useSessionStore((s) => s.quest);
  const status = useSessionStore((s) => s.status);
  const currentRoundIndex = useSessionStore((s) => s.currentRoundIndex);
  const currentExerciseIndex = useSessionStore((s) => s.currentExerciseIndex);
  const completeExercise = useSessionStore((s) => s.completeExercise);
  const skipExercise = useSessionStore((s) => s.skipExercise);
  const skipRest = useSessionStore((s) => s.skipRest);
  const pauseSession = useSessionStore((s) => s.pauseSession);
  const { remainingSeconds, elapsedSeconds, isOvertime } = useSessionTimer();

  if (!quest) return null;

  const resting = status === "resting";
  // During a rest the index already points at the movement about to start, so the "next"
  // exercise is the slot itself; while running it is the slot after the current one.
  const currentEx = resting ? undefined : quest.exercises[currentExerciseIndex];
  const nextEx = resting
    ? quest.exercises[currentExerciseIndex]
    : nextSlot(quest, currentRoundIndex, currentExerciseIndex);

  // A hold counts down to the beep and past it; a counted set and a rest count the clock that
  // is running, which is the elapsed seconds on a set and what is left on a rest.
  const timerText = resting
    ? formatTime(remainingSeconds)
    : currentEx?.target.type === "time"
      ? isOvertime
        ? formatOvertime(-remainingSeconds)
        : formatTime(remainingSeconds)
      : formatTime(elapsedSeconds);

  const currentName = currentEx
    ? isOutdoors(currentEx.exercise.style)
      ? localizedTitle(quest, language)
      : localizedName(currentEx.exercise, language)
    : t("session.focus_rest");
  const nextName = nextEx ? localizedName(nextEx.exercise, language) : t("session.focus_last");

  const handleDone = () => {
    if (!currentEx) return;
    // A hold at the clock, a counted set at its target: the same live value the running view
    // logs when Done is tapped before its counter is touched.
    completeExercise(
      currentEx.target.type === "time" ? Math.max(1, elapsedSeconds) : currentEx.target.value,
    );
  };

  return (
    <YStack flex={1} bg="background" px="5" pt={insets.top + 16} pb="5" gap="6">
      <XStack items="center" justify="space-between" gap="2">
        <AppText
          testID="focus-position"
          fontSize={13}
          fontWeight="700"
          color="textSecondary"
          numberOfLines={1}
          flex={1}
        >
          {t("session.round_label", { count: currentRoundIndex + 1, total: quest.rounds })}
          {" · "}
          {t("session.exercise_label", {
            count: currentExerciseIndex + 1,
            total: quest.exercises.length,
          })}
        </AppText>
        <XStack items="center" gap="2">
          <FocusToggle />
          <Button
            testID="session-pause"
            size="3"
            opacity="press:0.7"
            hitSlop={8}
            circular
            icon={<Pause size={20} color="text" />}
            onPress={pauseSession}
            chromeless
            accessibilityLabel={t("session.pause_accessibility")}
            accessibilityRole="button"
          />
        </XStack>
      </XStack>

      <YStack flex={1} items="center" justify="center" gap="4">
        <AppText testID="focus-timer" variant="display" fontSize={72} fontWeight="700" color="text">
          {timerText}
        </AppText>
        <YStack items="center" gap="1">
          <AppText
            testID="focus-current"
            fontSize={22}
            fontWeight="700"
            color="text"
            style={{ textAlign: "center" }}
          >
            {currentName}
          </AppText>
          {currentEx ? (
            <AppText fontSize={16} color="textSecondary">
              {formatSlotTarget(currentEx, language)}
            </AppText>
          ) : null}
        </YStack>
        <YStack items="center" gap="1" pt="4">
          <AppText fontSize={13} fontWeight="700" color="textSecondary">
            {t("session.next_title")}
          </AppText>
          <AppText
            testID="focus-next"
            fontSize={18}
            fontWeight="700"
            color="text"
            style={{ textAlign: "center" }}
          >
            {nextName}
          </AppText>
        </YStack>
      </YStack>

      {resting ? (
        <AppButton testID="focus-skip-rest" onPress={skipRest}>
          {t("session.skip_rest")}
        </AppButton>
      ) : (
        <YStack gap="3">
          <AppButton
            testID="focus-done"
            onPress={handleDone}
            accessibilityLabel={t("session.complete_exercise_accessibility")}
          >
            {t("session.complete_button")}
          </AppButton>
          <AppButton
            testID="focus-skip"
            variant="outline"
            onPress={skipExercise}
            accessibilityLabel={t("session.skip_exercise")}
          >
            {t("session.skip_exercise")}
          </AppButton>
        </YStack>
      )}
    </YStack>
  );
}
