import { Image } from "expo-image";
import { useTranslation } from "react-i18next";
import { XStack, YStack } from "tamagui";
import { Text } from "@/components/common/Text";
import type { Boss } from "./bossOf";

const FILL = { width: "100%", height: "100%" } as const;

/** The boss's face and name, before the hero has met it: on a programme's poster and its page. */
export function BossLine({ boss }: { boss: Boss }) {
  const { t } = useTranslation();
  return (
    <XStack testID="adventure-boss-line" items="center" gap="2">
      <YStack width={32} height={32} rounded={16} overflow="hidden" bg="background">
        <Image source={boss.art} style={FILL} contentFit="cover" accessible={false} />
      </YStack>
      <Text fontSize={13} fontWeight="700" color="text" flex={1} numberOfLines={1}>
        {t("adventures.boss_at_end", { name: boss.name })}
      </Text>
    </XStack>
  );
}
