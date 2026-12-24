import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { YStack } from "tamagui";
import { NButton, NMuted, NText } from "@/components/journal/nocturne";
import { formatDistance } from "@/constants/distanceFormat";
import { type CooperCandidate, readCooperCandidate, setCooperTest } from "@/db/runs";
import { vo2max } from "@/src/gps/trace";
import { reportError } from "@/src/reportError";
import { useSettingsStore } from "@/stores/settings";

const NO_RESULT = {
  incomplete: "journal.cooper_incomplete",
  cut: "journal.cooper_cut",
  short: "journal.cooper_short",
} as const;

/** On a run that set out for 12 minutes: count it as a test, or take that back. */
export function CooperLine({
  sessionId,
  reload,
}: {
  sessionId: number;
  /** Changes when the session was reloaded (a correction): the test is read again. */
  reload: unknown;
}) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const unit = useSettingsStore((s) => s.distanceUnit);
  const [candidate, setCandidate] = useState<CooperCandidate | null>(null);
  const [written, setWritten] = useState(0);

  useEffect(() => {
    // biome-ignore lint/complexity/noVoid: the effect reads these only to run again when they change.
    void [reload, written];
    let current = true;
    readCooperCandidate(sessionId)
      .then((next) => {
        if (current) setCandidate(next);
      })
      .catch((e: unknown) => reportError("journal.cooper", e));
    return () => {
      current = false;
    };
  }, [sessionId, reload, written]);

  if (!candidate) return null;
  const { uuid, confirmed, effort } = candidate;
  const set = (metres: number | null) => {
    setCooperTest(uuid, metres)
      .then(() => setWritten((n) => n + 1))
      .catch((e: unknown) => reportError("journal.cooper", e));
  };
  const metres = confirmed ?? (effort?.status === "ok" ? effort.metres : null);

  return (
    <YStack testID="journal-cooper" gap={6}>
      {metres === null ? null : (
        <NText accessible>
          {t("journal.cooper_result", { distance: formatDistance(metres, unit, language) })}
        </NText>
      )}
      {confirmed === null ? null : (
        <NText color="resourceGold">{t("journal.vo2_value", { value: vo2max(confirmed) })}</NText>
      )}
      {effort && effort.status !== "ok" ? <NMuted>{t(NO_RESULT[effort.status])}</NMuted> : null}
      {effort?.status === "ok" ? (
        <NButton testID="journal-cooper-count" minH={44} onPress={() => set(effort.metres)}>
          {t("journal.cooper_count")}
        </NButton>
      ) : null}
      {confirmed === null ? null : (
        <NButton testID="journal-cooper-remove" minH={44} onPress={() => set(null)}>
          {t("journal.cooper_remove")}
        </NButton>
      )}
    </YStack>
  );
}
