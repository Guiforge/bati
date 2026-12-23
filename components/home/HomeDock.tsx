import { LinearGradient } from "expo-linear-gradient";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, useWindowDimensions } from "react-native";
import { YStack } from "tamagui";
import { dragCancelsPress } from "@/components/common/dragCancelsPress";
import { NoticeSlot } from "@/components/home/NoticeSlot";
import { QuickActions } from "@/components/home/QuickActions";
import { RestNote } from "@/components/home/RestNote";
import { SessionShelf } from "@/components/home/SessionShelf";
import { ChevronUp } from "@/components/icons";
import { CONTENT_MAX_WIDTH } from "@/constants/layout";
import { fade, rawColors } from "@/constants/rawColors";

/** A tablet on its side is taller than this, and keeps the whole dock. */
const SIDEWAYS_MAX_HEIGHT = 500;

/**
 * What the hero can do now, at the foot of the village: a notice when there is one, the sessions
 * to swipe through, the ways out.
 *
 * It lies over the map and never sizes it: a notice that comes and goes would otherwise move the
 * camera. `hidden` keeps it mounted, so a half-set outing goal survives a look at a building.
 */
export function HomeDock({ hidden, programmes }: { hidden: boolean; programmes: boolean }) {
  // Bumped when the light week is accepted or ended: the cards and the tiles price their rounds
  // off it, and are keyed on it so they read it again instead of waiting for the next focus.
  const [weekRev, setWeekRev] = useState(0);
  const weekChanged = useCallback(() => setWeekRev((r) => r + 1), []);

  // On its side a phone has room for one row: with the outings the dock covered the whole village.
  const { width, height } = useWindowDimensions();
  const sideways = width > height && height < SIDEWAYS_MAX_HEIGHT;

  return (
    <YStack
      testID="home-dock"
      position="absolute"
      l={0}
      r={0}
      b={0}
      pt={36}
      opacity={hidden ? 0 : 1}
      transition="quick"
      pointerEvents={hidden ? "none" : "box-none"}
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? "no-hide-descendants" : "auto"}
      {...dragCancelsPress}
    >
      {/* Ground under the cards, clear at the top so the map runs into it. It takes the touches that
          miss a card: a swipe between two rows moved the map instead, and left the village. */}
      <LinearGradient
        colors={[fade(rawColors.bgDark, 0), fade(rawColors.bgDark, 0.82), rawColors.bgDark]}
        locations={[0, 0.35, 1]}
        style={StyleSheet.absoluteFill}
      />
      <YStack width="100%" maxW={CONTENT_MAX_WIDTH} self="center" gap="2" pointerEvents="box-none">
        <NoticeSlot
          key={`notice-${weekRev}`}
          onLightWeekAnswered={weekChanged}
          recoveryOnly={sideways}
        />
        {sideways ? null : <RestNote />}
        <SessionShelf key={`shelf-${weekRev}`} programmes={programmes} />
        {sideways ? <YStack height={8} /> : <QuickActions key={`actions-${weekRev}`} />}
      </YStack>
    </YStack>
  );
}

/**
 * The way back from looking around, where the dock was: a pinch made by accident would otherwise
 * take the sessions away with no word on how to get them back, and a screen reader cannot pinch out.
 */
export function DockReturn({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  return (
    <YStack
      testID="home-dock-return"
      position="absolute"
      b={12}
      self="center"
      width={44}
      height={44}
      rounded={22}
      items="center"
      justify="center"
      bg="glassBg"
      borderWidth={1}
      borderColor="glassBorder"
      opacity="press:0.7"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t("home.dock_return_a11y")}
    >
      <ChevronUp size={22} color="text" />
    </YStack>
  );
}
