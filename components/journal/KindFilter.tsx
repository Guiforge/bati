import { useTranslation } from "react-i18next";
import { XStack } from "tamagui";
import { NButton } from "@/components/journal/nocturne";
import type { HistoryKind } from "@/db/completed";

/** The practices as buttons, one of them on: the history's filter, and the charts'. */
export function KindFilter<K extends HistoryKind>({
  kinds,
  kind,
  onPick,
  testID,
}: {
  kinds: readonly K[];
  kind: K;
  onPick: (kind: K) => void;
  testID: string;
}) {
  const { t } = useTranslation();
  const label = (k: HistoryKind) =>
    k === "all"
      ? t("adventures.filter_all")
      : k === "session"
        ? t("home.sessions")
        : t(`home.kind_${k}`);
  return (
    <XStack flexWrap="wrap" gap={6}>
      {kinds.map((k) => (
        <NButton
          key={k}
          testID={`${testID}-${k}`}
          minH={44}
          variant={k === kind ? "primary" : "secondary"}
          onPress={() => onPick(k)}
        >
          {label(k)}
        </NButton>
      ))}
    </XStack>
  );
}
