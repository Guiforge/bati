import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { XStack, YStack } from "tamagui";
import { AppText } from "@/components/common/AppText";
import { Card } from "@/components/common/Card";
import { Paragraph } from "@/components/common/Paragraph";
import { Skeleton } from "@/components/common/Skeleton";
import { getWeekStart } from "@/constants/dateFormatters";
import { getWeeklyVolume, type WeeklyVolume } from "@/db";
import { reportError } from "@/src/reportError";
import { useSettingsStore } from "@/stores/settings";

/**
 * The week's work against the week before it, beside the progression chart.
 *
 * The numbers come from `getWeeklyVolume`: rep-equivalents, the unit the muscle balance, the
 * village and the boss damage already sum. A week with no work on either side shows nothing:
 * the victory screen just saved a session, so an empty card here would mean the session that
 * was just saved did not count as training, and silence is the honest answer to that. A load
 * that fails renders nothing too, reported where a bug report can carry it: the chart beside
 * it already owns the error surface.
 */
export function WeeklyVolumeCard() {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const [volume, setVolume] = useState<WeeklyVolume | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let mounted = true;
    setVolume(null);
    setFailed(false);
    getWeeklyVolume(new Date(), getWeekStart(language)).then(
      (data) => {
        if (mounted) setVolume(data);
      },
      (e: unknown) => {
        reportError("session.weeklyVolume", e);
        if (mounted) setFailed(true);
      },
    );
    return () => {
      mounted = false;
    };
  }, [language]);

  if (failed) return null;
  if (volume === null) {
    return (
      <Card>
        <YStack gap="3">
          <Skeleton height={16} width="40%" />
          <XStack gap="4" justify="space-around">
            <Skeleton width={48} height={24} radius={4} />
            <Skeleton width={48} height={24} radius={4} />
          </XStack>
        </YStack>
      </Card>
    );
  }

  if (volume.thisWeek === 0 && volume.lastWeek === 0) return null;

  return (
    <Card>
      <YStack gap="3">
        <AppText fontFamily="heading" fontWeight="700" fontSize={16} color="text">
          {t("chart.weekly_volume_title")}
        </AppText>

        {/* The chart's own stats row, same shape: two numbers, their labels under them. */}
        <XStack gap="4" justify="space-around">
          <YStack items="center">
            <AppText fontWeight="700" fontSize={24} color="text">
              {volume.thisWeek}
            </AppText>
            <AppText fontSize={12} color="text" opacity={0.6}>
              {t("chart.weekly_volume_this")}
            </AppText>
          </YStack>
          <YStack items="center">
            <AppText fontWeight="700" fontSize={24} color="text">
              {volume.lastWeek}
            </AppText>
            <AppText fontSize={12} color="text" opacity={0.6}>
              {t("chart.weekly_volume_last")}
            </AppText>
          </YStack>
        </XStack>

        {/* The record: this week ahead of last week, and last week was not empty. */}
        {volume.beatsLastWeek ? (
          <AppText testID="weekly-volume-beat" fontWeight="700" fontSize={14} color="text">
            {t("chart.weekly_volume_beat")}
          </AppText>
        ) : null}

        <Paragraph color="text" opacity={0.6} size="2">
          {t("chart.weekly_volume_unit")}
        </Paragraph>
      </YStack>
    </Card>
  );
}
