import { Image } from "expo-image";
import { useTranslation } from "react-i18next";
import { XStack, YStack } from "tamagui";
import { AppButton } from "@/components/common/AppButton";
import { Text } from "@/components/common/Text";
import { useSmartAction } from "@/components/home/useSmartAction";
import { useStartQuest } from "@/components/home/useStartQuest";
import { getQuestThumb } from "@/constants/assetMap";
import { reportError } from "@/src/reportError";

/**
 * The tour's last word: a real session, in the Sage's own panel, and the button that starts it.
 * Mounted once the level is written, since the session is chosen with it.
 */
export function FirstSession({ onLeave }: { onLeave: () => Promise<void> }) {
  const { t } = useTranslation();
  const { config, isLoading } = useSmartAction();
  const startQuest = useStartQuest();
  const id = config?.startQuestId ?? null;
  const scene = config?.scene;

  // The tour ends first: a start that fails leaves the hero on the village, its sessions at hand.
  const begin = () => {
    onLeave()
      .then(() => (id === null ? undefined : startQuest(id)))
      .catch((error: unknown) => reportError("onboarding.firstSession", error));
  };

  return (
    <YStack gap="3">
      {/* The row's height is held while the session is chosen: the button does not move. */}
      <XStack
        testID="tour-session"
        minH={80}
        p="2"
        gap="3"
        items="center"
        bg="surface"
        rounded="3"
        accessible
      >
        {scene ? (
          <>
            <Image
              source={getQuestThumb(scene.imagePath)}
              style={{ width: 64, height: 64, borderRadius: 8 }}
              contentFit="cover"
              accessible={false}
            />
            <YStack flex={1} gap={2}>
              <Text fontFamily="heading" fontSize={18} fontWeight="700" color="text">
                {scene.title}
              </Text>
              <Text fontSize={13} color="textSecondary">
                {scene.meta}
              </Text>
            </YStack>
          </>
        ) : null}
      </XStack>
      <AppButton testID="onboarding-start-session" onPress={begin} disabled={isLoading}>
        {t("onboarding.tour_session_cta")}
      </AppButton>
    </YStack>
  );
}
