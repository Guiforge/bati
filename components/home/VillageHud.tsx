import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Avatar, XStack, YStack } from "tamagui";
import { AppButton } from "@/components/common/AppButton";
import { AppText } from "@/components/common/AppText";
import { FlameFlicker } from "@/components/common/FlameFlicker";
import { ProgressBar } from "@/components/common/ProgressBar";
import { ChevronRight, Settings } from "@/components/icons";
import { getAvatarSource } from "@/constants/avatars";
import { HUD_HEIGHT } from "@/src/village/tabLayout";
import { useSettingsStore } from "@/stores/settings";

/**
 * What stands over the village: the hero's face (the way to Settings), the village's name with its
 * level under it (the way to the village's own page, the drawer), the flame, the crest.
 *
 * Icons and one name, no sentence: the rank, the animal's line and the week's focus are in the
 * drawer and the crest's sheet. `level` is null until a first session exists (`db/disclosure.ts`):
 * a level and an empty bar have nothing behind them on day one.
 */
export function VillageHud({
  name,
  level,
  flame,
  crest,
  onOpenVillage,
  villageLabel,
}: {
  name: string;
  level: { value: number; title: string; progress: number } | null;
  /** Days in a row, null when the flame is out. */
  flame: { days: string; label: string; onPress: () => void } | null;
  crest: ReactNode;
  onOpenVillage: () => void;
  villageLabel: string;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const avatarId = useSettingsStore((s) => s.avatarId);
  const customAvatarUri = useSettingsStore((s) => s.customAvatarUri);

  return (
    <XStack
      testID="village-hud"
      position="absolute"
      t={insets.top}
      l={0}
      r={0}
      minH={HUD_HEIGHT}
      px="3"
      gap="2-5"
      items="center"
      // The map under the strip keeps its drags: only the pieces take a touch.
      pointerEvents="box-none"
    >
      <YStack width={44} height={44}>
        <Avatar
          testID="home-settings"
          circular
          size={44}
          borderWidth={1.5}
          borderColor="borderStrong"
          scale="press:0.95"
          onPress={() => router.push("/settings")}
          accessibilityRole="button"
          accessibilityLabel={t("home.open_settings_a11y")}
        >
          <Avatar.Image source={getAvatarSource(avatarId, customAvatarUri)} />
          <Avatar.Fallback background="primary" />
        </Avatar>
        {/* The cue that the face is the way to the settings; it takes no touch of its own. */}
        <YStack
          testID="home-settings-gear"
          position="absolute"
          r={-3}
          b={-3}
          width={18}
          height={18}
          rounded={9}
          items="center"
          justify="center"
          bg="surface"
          borderWidth={1}
          borderColor="borderStrong"
          pointerEvents="none"
        >
          <Settings size={11} color="textSecondary" />
        </YStack>
      </YStack>

      <YStack
        testID="village-drawer-open"
        shrink={1}
        minH={44}
        minW={120}
        px="3"
        py={5}
        gap={4}
        justify="center"
        bg="bgDark"
        borderWidth={1}
        borderColor="borderStrong"
        rounded="3"
        opacity="press:0.85"
        onPress={onOpenVillage}
        accessibilityRole="button"
        accessibilityLabel={villageLabel}
      >
        <XStack items="center" gap="2">
          <AppText
            testID="village-hud-name"
            grow={1}
            shrink={1}
            fontFamily="heading"
            fontSize={18}
            lineHeight="22px"
            fontWeight="700"
            color="text"
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
          >
            {name}
          </AppText>
          {/* The cue that the plate opens: without it, it read as a title. */}
          <ChevronRight size={16} color="textSecondary" />
        </XStack>
        {level ? (
          <XStack testID="village-hud-level" items="center" gap="2">
            <AppText variant="label" fontSize={11} fontWeight="700" color="resourceGold">
              {level.title}
            </AppText>
            <XStack flex={1} minW={40}>
              <ProgressBar
                progress={level.progress}
                height={4}
                color="resourceGold"
                trackColor="gold800"
              />
            </XStack>
          </XStack>
        ) : null}
      </YStack>

      <XStack flex={1} pointerEvents="none" />

      {flame ? (
        <XStack
          testID="village-hud-flame"
          items="center"
          gap={4}
          px="2-5"
          minH={36}
          rounded={999}
          bg="glassBg"
          borderWidth={1}
          borderColor="glassBorder"
          opacity="press:0.85"
          hitSlop={6}
          onPress={flame.onPress}
          accessible
          accessibilityRole="button"
          accessibilityLabel={flame.label}
        >
          <FlameFlicker size={16} />
          <AppText variant="label" fontSize={14} fontWeight="700" color="text">
            {flame.days}
          </AppText>
        </XStack>
      ) : null}
      {crest}
    </XStack>
  );
}

/** The way to Settings when there is no strip to hold the hero's face. */
export function SettingsButton() {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <AppButton
      testID="village-error-settings"
      variant="outline"
      fullWidth={false}
      onPress={() => router.push("/settings")}
    >
      {t("home.open_settings_a11y")}
    </AppButton>
  );
}
