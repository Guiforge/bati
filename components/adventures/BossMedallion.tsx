import { Image } from "expo-image";
import { useTranslation } from "react-i18next";
import { YStack } from "tamagui";
import type { ArtSource } from "@/constants/assetMap";

const FILL = { width: "100%", height: "100%" } as const;

/** The boss's face, at the end of a programme's progress bar: who waits there, unnamed. */
export function BossMedallion({ art }: { art: ArtSource }) {
  const { t } = useTranslation();
  return (
    <YStack
      testID="adventure-boss-medallion"
      width={48}
      height={48}
      rounded="3"
      overflow="hidden"
      bg="background"
      accessible
      accessibilityRole="image"
      accessibilityLabel={t("adventures.boss_at_end")}
    >
      {/* The top of the painting is the monster's head: the square shows a face, not a body. */}
      <Image
        source={art}
        style={FILL}
        contentFit="cover"
        contentPosition="top"
        accessible={false}
      />
    </YStack>
  );
}
