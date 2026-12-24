import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { XStack, YStack } from "tamagui";
import {
  NBlock,
  NHeaderRow,
  NImage,
  NMuted,
  NNum,
  NText,
  NTitle,
} from "@/components/journal/nocturne";
import { getExerciseThumb, getQuestThumb } from "@/constants/assetMap";
import type { ChronicleExercise } from "@/db/chroniclePanels";
import { formatCount, perSideLabel, SECONDS_SUFFIX } from "@/db/targets";
import { localizedName } from "@/src/i18n/localized";
import { useSettingsStore } from "@/stores/settings";
import type { JournalStats } from "./useJournalStats";

/** One movement: where it started and where it stands, or, for a beginner, its first result. */
function Tile({ gain, started, row }: { gain: ChronicleExercise; started: boolean; row: boolean }) {
  const { t } = useTranslation();
  const router = useRouter();
  const language = useSettingsStore((s) => s.language);
  const name = localizedName(gain.exercise, language);
  // Holds stay in seconds here ("54 → 60 s"), so both ends read in one unit.
  const unit = gain.unit === "time" ? SECONDS_SUFFIX[language].trim() : t("journal.unit_reps");
  const from = formatCount(language, gain.from);
  const to = formatCount(language, gain.to);
  // Read out as printed: the unit, and the side for a one-sided movement.
  const end = perSideLabel(
    gain.unit === "time" ? `${to}${SECONDS_SUFFIX[language]}` : `${to} ${unit}`,
    gain.perSide,
    language,
  );
  return (
    <YStack
      testID="journal-progress-tile"
      flex={1}
      minW={0}
      bg="ink800"
      rounded={8}
      p={6}
      gap={row ? 12 : 2}
      flexDirection={row ? "row" : "column"}
      items="center"
      justify="center"
      onPress={() => router.push(`/exercises/${gain.exercise.id}` as never)}
      accessibilityRole="button"
      accessibilityLabel={
        started ? `${name}, ${end}` : t("journal.progress_a11y", { movement: name, from, to: end })
      }
      opacity="press:0.85"
    >
      <NImage source={getExerciseThumb(gain.exercise.imagePath)} size={48} />
      <YStack items="center">
        {/* Three tiles across leave no room for the unit: it drops to a line of its own. */}
        <XStack items="baseline" justify="center" flexWrap="wrap" columnGap={4}>
          {started ? null : (
            <NNum fontSize={18} color="textSecondary">
              {from} →
            </NNum>
          )}
          <NNum fontSize={18} color="resourceGold">
            {to}
          </NNum>
          <NMuted style={{ textAlign: "center" }}>
            {perSideLabel(unit, gain.perSide, language)}
          </NMuted>
        </XStack>
        <NMuted style={{ textAlign: "center" }}>{name}</NMuted>
      </YStack>
    </YStack>
  );
}

/** "You progressed", or "You have started" before any movement has enough sessions to compare. */
export function ProgressCard({ progress }: { progress: JournalStats["progress"] }) {
  const { t } = useTranslation();
  const started = progress.gains.length === 0;
  const tiles = started ? progress.firsts : progress.gains;
  if (tiles.length === 0) return null;
  return (
    <NBlock testID="journal-progress" mx="5" mb={6}>
      <NHeaderRow>
        <NTitle>{t(started ? "journal.progress_started" : "journal.progress_title")}</NTitle>
        {started ? null : <NMuted>{t("journal.progress_since")}</NMuted>}
      </NHeaderRow>
      <XStack gap={6} mt={8}>
        {tiles.map((gain) => (
          <Tile
            key={`${gain.exercise.id}:${gain.unit}`}
            gain={gain}
            started={started}
            row={tiles.length === 1}
          />
        ))}
      </XStack>
      {started ? <NMuted mt={8}>{t("journal.progress_first_note")}</NMuted> : null}
    </NBlock>
  );
}

/** Two weeks or more away: what has been done is still there. */
export function ComebackCard({ comeback }: { comeback: NonNullable<JournalStats["comeback"]> }) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const { sessions, outings } = comeback;
  // A walker has no session to count: the outings are the figure, never "0 sessions".
  const words =
    sessions === 0
      ? t("journal.back_outings_only", { count: outings })
      : outings > 0
        ? `${t("journal.back_sessions", { count: sessions })} ${t("journal.back_outings", { count: outings })}`
        : t("journal.back_sessions", { count: sessions });
  return (
    <NBlock testID="journal-back" mx="5" mb={6}>
      <XStack items="center" gap={11}>
        <NImage source={getQuestThumb(comeback.imagePath)} size={72} radius={8} />
        <YStack flex={1} minW={0}>
          <NTitle>{t("journal.back_title")}</NTitle>
          <NNum fontSize={32} lineHeight="38px" color="resourceGold">
            {formatCount(language, sessions || outings)}
          </NNum>
          <NText fontSize={12} lineHeight="17px" color="textSecondary">
            {words}
          </NText>
        </YStack>
      </XStack>
    </NBlock>
  );
}
