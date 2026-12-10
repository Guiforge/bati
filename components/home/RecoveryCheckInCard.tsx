import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { XStack, YStack } from "tamagui";
import { AppButton } from "@/components/common/AppButton";
import { AppText } from "@/components/common/AppText";
import { Card } from "@/components/common/Card";
import {
  getRecoveryCheckIn,
  type RecoveryCheckIn,
  recoveryStep,
  SLEEP_MAX_HOURS,
  SLEEP_STEP_HOURS,
  saveRecoveryCheckIn,
} from "@/db/recovery";
import { useHaptics } from "@/hooks/useHaptics";
import { reportError } from "@/src/reportError";
import { useSettingsStore } from "@/stores/settings";

/**
 * The morning check-in: how the hero slept, and how sore they are. Two questions, asked on
 * Home until today is answered, that move tonight's targets one step (`db/recovery.ts`).
 *
 * The card shows all day until it is answered — the question is about last night, and the
 * answer is useful any time before tonight's session, not only before noon. A careless save
 * is harmless: the defaults (7 h, no soreness) adjust nothing, and Change reopens the form.
 * `onAnswered` fires once the write landed, so Home reads tonight's targets again.
 */
export function RecoveryCheckInCard({ onAnswered }: { onAnswered?: () => void }) {
  const { t } = useTranslation();
  const haptics = useHaptics();
  const language = useSettingsStore((s) => s.language);
  const [saved, setSaved] = useState<RecoveryCheckIn | null | undefined>(undefined);
  const [sleepHours, setSleepHours] = useState(7);
  const [soreness, setSoreness] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      getRecoveryCheckIn(new Date())
        .then((next) => {
          if (cancelled) return;
          setSaved(next);
          if (next) {
            setSleepHours(next.sleepHours);
            setSoreness(next.soreness);
          }
        })
        .catch((error: unknown) => reportError("recovery.card", error));
      return () => {
        cancelled = true;
      };
    }, []),
  );

  // Null until the first read lands: a loading card asserts nothing.
  if (saved === undefined) return null;

  const hours = new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(sleepHours);
  const summaryKey =
    saved == null
      ? null
      : recoveryStep(saved) === -1
        ? "home.recovery_summary_ease"
        : recoveryStep(saved) === 1
          ? "home.recovery_summary_push"
          : "home.recovery_summary_same";

  const save = () => {
    haptics.selection();
    saveRecoveryCheckIn({ sleepHours, soreness }, new Date())
      .then((next) => {
        setSaved(next);
        onAnswered?.();
      })
      .catch((error: unknown) => reportError("recovery.save", error));
  };

  const stepSleep = (delta: number) => {
    haptics.selection();
    setSleepHours((h) => Math.min(SLEEP_MAX_HOURS, Math.max(0, h + delta)));
  };

  if (saved != null && summaryKey != null) {
    return (
      <Card testID="home-recovery" mx="4" mt="3" py="2">
        <XStack gap="2" items="center" justify="space-between">
          <AppText flex={1} fontSize="3" color="text">
            {t(summaryKey, {
              hours: new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(
                saved.sleepHours,
              ),
              soreness: t(`home.recovery_soreness_${saved.soreness}`),
            })}
          </AppText>
          <AppButton
            testID="home-recovery-change"
            variant="outline"
            fullWidth={false}
            onPress={() => {
              haptics.selection();
              setSaved(null);
            }}
          >
            {t("home.recovery_change")}
          </AppButton>
        </XStack>
      </Card>
    );
  }

  return (
    <Card testID="home-recovery" mx="4" mt="3" py="2">
      <YStack gap="3">
        <AppText fontSize="3" color="text">
          {t("home.recovery_title")}
        </AppText>
        <XStack gap="2" items="center">
          <AppText flex={1} fontSize="3" color="textSecondary">
            {t("home.recovery_sleep")}
          </AppText>
          <AppButton
            testID="home-recovery-sleep-less"
            variant="outline"
            fullWidth={false}
            onPress={() => stepSleep(-SLEEP_STEP_HOURS)}
            disabled={sleepHours <= 0}
            aria-disabled={sleepHours <= 0}
            accessibilityLabel={t("home.recovery_sleep_decrease")}
          >
            −
          </AppButton>
          <AppText
            testID="home-recovery-sleep-value"
            fontSize="3"
            color="text"
            fontWeight="700"
            minW={48}
            style={{ textAlign: "center" }}
          >
            {t("home.recovery_sleep_hours", { hours })}
          </AppText>
          <AppButton
            testID="home-recovery-sleep-more"
            variant="outline"
            fullWidth={false}
            onPress={() => stepSleep(SLEEP_STEP_HOURS)}
            disabled={sleepHours >= SLEEP_MAX_HOURS}
            aria-disabled={sleepHours >= SLEEP_MAX_HOURS}
            accessibilityLabel={t("home.recovery_sleep_increase")}
          >
            +
          </AppButton>
        </XStack>
        <YStack gap="2">
          <AppText fontSize="3" color="textSecondary">
            {t("home.recovery_soreness")}
          </AppText>
          <XStack gap="2">
            {[0, 1, 2, 3].map((value) => (
              <AppButton
                key={value}
                testID={`home-recovery-soreness-${value}`}
                variant={soreness === value ? "primary" : "outline"}
                fullWidth={false}
                flex={1}
                onPress={() => {
                  haptics.selection();
                  setSoreness(value);
                }}
                accessibilityLabel={t(`home.recovery_soreness_${value}`)}
              >
                {t(`home.recovery_soreness_${value}`)}
              </AppButton>
            ))}
          </XStack>
        </YStack>
        <AppButton testID="home-recovery-save" fullWidth={false} onPress={save}>
          {t("home.recovery_save")}
        </AppButton>
      </YStack>
    </Card>
  );
}
