import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { XStack } from "tamagui";
import { Card } from "@/components/common/Card";
import { Text } from "@/components/common/Text";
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
    <Card testID="run-gains" width="100%" maxW={520} bg="surface" gap="3" borderWidth={0}>
      <Text fontFamily="heading" fontWeight="700" fontSize={20} color="text">
        {t("adventures.gains_title", { count: run.sessions })}
      </Text>
      {run.gains.map((gain) => (
        <GainRow key={key(gain)} gain={gain} language={language} />
      ))}
    </Card>
  );
}

/** Where it started in ash, where it ended in gold, the colour of what a hero has earned. */
function GainRow({ gain, language }: { gain: RunGain; language: AppLanguage }) {
  const { t } = useTranslation();
  const rung = gain.kind === "rung";
  const from = rung ? localizedName(gain.from, language) : formatTarget(gain.from, language);
  const to = rung ? localizedName(gain.to, language) : formatTarget(gain.to, language);
  const name = rung ? null : localizedName(gain.exercise, language);
  return (
    <XStack
      testID={`run-gain-${gain.kind}`}
      accessible
      accessibilityLabel={
        name === null
          ? t("adventures.gain_rung", { from, to })
          : t("adventures.gain_figure", { name, from, to })
      }
      flexWrap="wrap"
      justify="space-between"
      columnGap="3"
      rowGap="1"
    >
      {name === null ? null : (
        <Text fontSize={15} color="text">
          {name}
        </Text>
      )}
      <Text fontSize={15} fontWeight="700" color="textSecondary">
        {from} →{" "}
        <Text fontWeight="700" color="resourceGold">
          {to}
        </Text>
      </Text>
    </XStack>
  );
}
