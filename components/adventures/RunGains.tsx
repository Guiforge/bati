import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Text } from "tamagui";
import { Card } from "@/components/common/Card";
import { type RunGains as Gains, getLastRunGains, type RunGain } from "@/db/runGains";
import { formatTarget } from "@/db/targets";
import { localizedName } from "@/src/i18n/localized";
import { reportError } from "@/src/reportError";
import { type AppLanguage, useSettingsStore } from "@/stores/settings";

const key = (gain: RunGain) =>
  `${gain.kind}-${(gain.kind === "rung" ? gain.to : gain.exercise).id}`;

/** What the last finished run of an adventure changed: on its victory, then on its page. */
export function RunGains({ adventureId }: { adventureId: number }) {
  const { t } = useTranslation();
  const language: AppLanguage = useSettingsStore((s) => s.language);
  const [run, setRun] = useState<Gains | null>(null);

  useEffect(() => {
    let stale = false;
    getLastRunGains(adventureId)
      .then((next) => {
        if (!stale) setRun(next);
      })
      .catch((error: unknown) => reportError("adventure.gains", error));
    return () => {
      stale = true;
    };
  }, [adventureId]);

  if (!run || run.sessions === 0) return null;
  return (
    <Card testID="run-gains" width="100%" maxW={520} bg="surface" gap="2">
      <Text fontWeight="700" fontSize={16} color="text">
        {t("adventures.gains_title", { count: run.sessions })}
      </Text>
      {run.gains.map((gain) => (
        <Text key={key(gain)} testID={`run-gain-${gain.kind}`} fontSize={15} color="textSecondary">
          {gain.kind === "rung"
            ? t("adventures.gain_rung", {
                from: localizedName(gain.from, language),
                to: localizedName(gain.to, language),
              })
            : t("adventures.gain_figure", {
                name: localizedName(gain.exercise, language),
                from: formatTarget(gain.from, language),
                to: formatTarget(gain.to, language),
              })}
        </Text>
      ))}
    </Card>
  );
}
