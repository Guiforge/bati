import { useTranslation } from "react-i18next";
import { XStack } from "tamagui";
import { DoneToday } from "@/components/adventures/DoneToday";
import type { NextSession } from "@/components/adventures/nextSession";
import { AppButton } from "@/components/common/AppButton";
import { Button } from "@/components/common/Button";
import { Skeleton } from "@/components/common/Skeleton";
import { Text } from "@/components/common/Text";
import { Play } from "@/components/icons";

/** The button that opens the session, or why there is none. */
export function SessionAction({
  next,
  label,
  onStart,
  isStarting,
}: {
  next: NextSession | null;
  label: string;
  onStart: (next: NextSession) => void;
  isStarting: boolean;
}) {
  const { t } = useTranslation();
  if (next === null) return <Skeleton height={48} />;
  if (next.unplayable) {
    return (
      <Text fontSize={13} color="textSecondary">
        {t("adventures.missing_quest_own")}
      </Text>
    );
  }
  const caption = isStarting ? String(t("quests.starting")) : label;
  return (
    <>
      {next.doneToday ? <DoneToday /> : null}
      <AppButton
        testID="adventures-start"
        variant={next.doneToday ? "outline" : "primary"}
        // A floor, never a height: a long label wraps and the button grows with it.
        minH={52}
        fontSize={18}
        disabled={isStarting}
        onPress={() => onStart(next)}
      >
        {/* Icon and label centred as one: beside a label that spans, the icon took its own column. */}
        <XStack flex={1} items="center" justify="center" gap="2">
          {next.doneToday ? null : <Play size={18} color="onPrimary" fill="currentColor" />}
          <Button.Text numberOfLines={0} style={{ flexShrink: 1, textAlign: "center" }}>
            {caption}
          </Button.Text>
        </XStack>
      </AppButton>
    </>
  );
}
