import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { useWindowDimensions } from "react-native";
import { XStack, YStack } from "tamagui";
import { KnightPair } from "@/components/common/MuscleKnight";
import { formatShare } from "@/components/journal/journalFormat";
import { NBlock, NMuted, NRule, NSeg, NText, NTitle } from "@/components/journal/nocturne";
import { workVerdict } from "@/components/journal/stats/workVerdict";
import { MUSCLE_LABELS } from "@/db/labels";
import {
  type BalancePeriod,
  behindMuscles,
  getMuscleBalance,
  getPatternBalance,
  getPullDeficit,
  MIN_BALANCE_SESSIONS,
  type MuscleBalance,
  type PatternBalance,
} from "@/db/muscleBalance";
import type { MuscleCode } from "@/db/schema";
import { formatCount } from "@/db/targets";
import { reportError } from "@/src/reportError";
import { useSettingsStore } from "@/stores/settings";

/** The name's column at font scale 1 ("Abdominales" at 12), and what a row needs beside the knight. */
const NAME = 84;
const ROW = 176;

/** The knight wears what was worked. A muscle behind is a hole in the armour, and a dimmer bar. */
function Shape({ balance, behind }: { balance: MuscleBalance; behind: readonly MuscleCode[] }) {
  const language = useSettingsStore((s) => s.language);
  const { fontScale } = useWindowDimensions();
  const shown = balance.muscles.filter((m) => m.percentage > 0);
  const top = shown[0]?.percentage || 1;
  const main = shown.map((m) => m.muscle).filter((m) => !behind.includes(m));
  return (
    <XStack items="center" flexWrap="wrap" gap={13}>
      <KnightPair armour={{ main, missing: behind }} />
      <YStack flex={1} minW={ROW * fontScale} gap={6}>
        {shown.map(({ muscle, percentage }) => (
          // One label for the row: the bar is drawn against the biggest muscle, not against 100.
          <XStack key={muscle} items="center" gap={6} accessible>
            <NMuted width={NAME * fontScale} color="text">
              {MUSCLE_LABELS[muscle][language]}
            </NMuted>
            <YStack flex={1}>
              <YStack
                width={`${(percentage / top) * 100}%`}
                height={10}
                rounded={3}
                bg={behind.includes(muscle) ? "textSecondary" : "text"}
              />
            </YStack>
            <NText fontSize={12} style={{ textAlign: "right", minWidth: 38 }}>
              {formatShare(language, percentage)}
            </NText>
          </XStack>
        ))}
      </YStack>
    </XStack>
  );
}

/** What the muscle bars cannot show: a row and a push-up both count as "arms". */
function PullDeficit({ patterns }: { patterns: PatternBalance }) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const deficit = getPullDeficit(patterns);
  if (!deficit) return null;
  return (
    <YStack>
      <NRule my={0} />
      <NText mt={11} fontWeight="500">
        {t("journal.pull_deficit_title")}
      </NText>
      <NMuted mt={2}>
        {t("journal.pull_deficit_body", {
          pull: formatCount(language, deficit.pullVolume),
          push: formatCount(language, deficit.pushVolume),
        })}
      </NMuted>
    </YStack>
  );
}

type Read = {
  period: BalancePeriod;
  balance: MuscleBalance | null;
  patterns: PatternBalance | null;
};

function Shares({ period, balance, patterns }: Read) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const recent = period === "30d";
  // Null for a read that failed.
  if (!balance) return <NText>{t("chart.complete_more")}</NText>;
  const verdict = recent ? <NText>{workVerdict(t, language, balance).text}</NText> : null;
  // One quest's shape drawn as six shares is a verdict in pictures: the sentence says how many
  // sessions are done, on a first day too.
  if (recent && balance.totalSessions < MIN_BALANCE_SESSIONS) return verdict;
  if (balance.totalVolume === 0) return <NText>{t("chart.complete_more")}</NText>;
  return (
    <>
      {verdict}
      {/* Behind is a verdict on the last thirty days: the longer periods have none. */}
      <Shape balance={balance} behind={recent ? behindMuscles(balance) : []} />
      {/* An exercise with no muscle tags joins to nothing. Reporting the smaller total in
          silence is the same lie a loading state tells when it renders a zero. */}
      {balance.unclassifiedResults > 0 ? (
        <NMuted>{t("journal.unclassified_volume", { count: balance.unclassifiedResults })}</NMuted>
      ) : null}
      {recent && patterns ? <PullDeficit patterns={patterns} /> : null}
    </>
  );
}

/**
 * Which muscles the work went to, over thirty days, ninety, or everything. The verdict and the pull
 * deficit are about the last thirty only: they say what to train next, and so do the quests offered.
 */
export function MuscleBalanceCard({ titled = false }: { titled?: boolean }) {
  const { t } = useTranslation();
  const [period, setPeriod] = useState<BalancePeriod>("30d");
  const [read, setRead] = useState<Read | null>(null);

  useFocusEffect(
    useCallback(() => {
      let stale = false;
      // Two views of the same days: muscles say *what* was worked, patterns say what the body
      // was *doing*, and only the second can see a pull deficit.
      Promise.all([getMuscleBalance(period), getPatternBalance(period)])
        .then(([balance, patterns]) => {
          if (!stale) setRead({ period, balance, patterns });
        })
        // A card that fails to load looks exactly like a card with nothing to show.
        .catch((error: unknown) => {
          reportError("journal.muscleBalance", error);
          if (!stale) setRead({ period, balance: null, patterns: null });
        });
      return () => {
        stale = true;
      };
    }, [period]),
  );

  return (
    <NBlock testID="journal-shares" gap={11} minH={220}>
      {titled ? <NTitle>{t("journal.balance_title")}</NTitle> : null}
      <NSeg
        stretch
        value={period}
        onChange={setPeriod}
        options={[
          { value: "30d", label: t("journal.lifetime_30"), testID: "journal-shares-30d" },
          { value: "90d", label: t("journal.period_90"), testID: "journal-shares-90d" },
          { value: "all", label: t("exercises.range_all"), testID: "journal-shares-all" },
        ]}
      />
      {/* Nothing until this period is read: the last one's figures under a new name would be a lie. */}
      {read?.period === period ? <Shares {...read} /> : null}
    </NBlock>
  );
}
