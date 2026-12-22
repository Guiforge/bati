import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { XStack, YStack } from "tamagui";
import { monthName } from "@/components/chronicle/monthWords";
import { ChevronRight } from "@/components/icons";
import { NBlock, NImage, NMuted, NText } from "@/components/journal/nocturne";
import type { ChronicleWindow } from "@/db/chronicle";
import { useSettingsStore } from "@/stores/settings";

/** The quiet door to the finished month's picture. The year's is a button, and the bigger moment. */
export function MonthCard({ window }: { window: ChronicleWindow }) {
  const { t } = useTranslation();
  const router = useRouter();
  const language = useSettingsStore((s) => s.language);
  const month = monthName(language, window.from);
  const title = t("chronicle.month.open");
  return (
    <NBlock
      testID="journal-month"
      mx="5"
      mb={17}
      accessibilityLabel={`${title}, ${month}`}
      onPress={() => router.push("/chronicle?span=month" as never)}
    >
      <XStack items="center" gap={11}>
        <NImage source={require("@/assets/images/notices/tiggy_on_the_register.webp")} size={54} />
        <YStack flex={1} minW={0}>
          <NMuted>{month}</NMuted>
          <NText fontWeight="500" fontSize={16}>
            {title}
          </NText>
        </YStack>
        <ChevronRight size={18} color="textSecondary" />
      </XStack>
    </NBlock>
  );
}
