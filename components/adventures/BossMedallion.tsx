import { Image } from "expo-image";
import { useTranslation } from "react-i18next";
import { YStack } from "tamagui";
import type { ArtSource } from "@/constants/assetMap";

const FILL = { width: "100%", height: "100%" } as const;

/** The boss's face in a ring, top right of a programme's art: who waits at the end, unnamed. */
export function BossMedallion({ art }: { art: ArtSource }) {
  const { t } = useTranslation();
  return (
    <YStack
      testID="adventure-boss-medallion"
      position="absolute"
      t="3"
      r="3"
      items="center"
      accessible
      accessibilityRole="image"
      accessibilityLabel={t("adventures.boss_at_end")}
    >
      <YStack
        width={56}
        height={56}
        rounded={28}
        overflow="hidden"
        borderWidth={2}
        borderColor="primary"
        bg="background"
      >
        {/* The top of the painting is the monster's head: the ring shows a face, not a body. */}
        <Image
          source={art}
          style={FILL}
          contentFit="cover"
          contentPosition="top"
          accessible={false}
        />
      </YStack>
    </YStack>
  );
}
