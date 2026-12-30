import { Image } from "expo-image";
import { useTranslation } from "react-i18next";
import { Modal, ScrollView, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { YStack } from "tamagui";
import { AppButton } from "@/components/common/AppButton";
import { AppText } from "@/components/common/AppText";
import { Card } from "@/components/common/Card";
import { ExerciseKnight } from "@/components/common/MuscleKnight";
import { getExerciseAsset } from "@/constants/assetMap";
import { useFontScaled } from "@/hooks/useFontScaled";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import type { SessionInstruction } from "@/hooks/useSessionInstructions";
import { useSettingsStore } from "@/stores/settings";

/**
 * The movement, drawn and explained. One block, two frames.
 *
 * `PausedOverlay` had the only copy: art, name, a scrolling description. It was reachable only by
 * pausing, which is a strange price for "what is a dead bug?" — so the same block now also opens
 * from the running screen as a modal, and the accordion that used to show the text *without* the
 * picture is gone. The picture is half the explanation.
 */
export function ExerciseInstructionsBody({
  instruction,
  artSize,
  whole = false,
}: {
  instruction: SessionInstruction;
  /** The movement's full sheet, muscles and all, for a parent that scrolls it in one piece. */
  whole?: boolean;
  /**
   * The art's side, in dp. A *side*, not a height: the exercise illustrations are square
   * (1280x1280), and a full-width band 120 tall asked `cover` for an 8:1 slice out of the middle
   * of one — the figure cropped away and mostly dark ground left. The paused card gives it a
   * thumbnail's worth of room; the modal gives it more.
   */
  artSize: number;
}) {
  const maxHeight = useFontScaled(160);
  const language = useSettingsStore((s) => s.language);
  const text = (
    <AppText fontSize={whole ? 15 : 14} color="textSecondary" lineHeight={whole ? "22px" : "20px"}>
      {instruction.description}
    </AppText>
  );
  return (
    <YStack width="100%" gap="2" items="center">
      <Image
        source={getExerciseAsset(instruction.imagePath)}
        style={{ width: artSize, height: artSize, borderRadius: 12 }}
        contentFit="cover"
      />
      <AppText
        fontFamily="heading"
        fontWeight="700"
        fontSize={20}
        color="text"
        style={{ textAlign: "center" }}
      >
        {instruction.name}
      </AppText>
      {/* Scrolls rather than grows: a long movement would otherwise push whatever sits below —
          "resume", or the modal's own close — off the bottom of a small screen. 160 is what the
          paused card can spare on a 640dp phone. The full sheet scrolls as one page instead. */}
      {whole ? (
        <YStack width="100%" gap="3">
          <ExerciseKnight exercise={instruction.exercise} language={language} />
          {text}
        </YStack>
      ) : (
        <ScrollView
          testID="instruction-description"
          style={{ maxHeight, width: "100%" }}
          showsVerticalScrollIndicator={false}
        >
          {text}
        </ScrollView>
      )}
    </YStack>
  );
}

/**
 * The same block, opened from the running screen and from the rest, over a session it stops.
 *
 * It did not stop it at first, which was the wrong half of the trade it was built to fix: the
 * answer to "what is a dead bug?" arrived without a pause, and the clock ran while the hero read
 * it. Both callers pause on the way in and resume on the way out.
 */
export function ExerciseInstructionsModal({
  instruction,
  visible,
  onClose,
}: {
  instruction: SessionInstruction | null;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const reducedMotion = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // The art is a comic page of up to four panels: at 220 dp the panel numbers were unreadable.
  // 300 within the card, less on a narrow phone (screen and card padding, 16 dp each side).
  const artSize = Math.min(300, width - 64);

  if (!instruction) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reducedMotion ? "none" : "fade"}
      onRequestClose={onClose}
    >
      {/* Opaque, not a scrim.
          The paused screen renders underneath this one, and the comment that put it there said
          two stacked `bgOverlay` left it "under a percent of a percent". They do not: the audit's
          screenshot reads "Game Paused", "Restart Round" and "Quit Quest" straight through the
          card. A hero who asked what a dead bug is should not be one stray tap from ending their
          session. Reading is its own moment, so it gets its own ground. */}
      <YStack flex={1} bg="bgDark" justify="center" items="center" p="4">
        <Card
          testID="session-instructions"
          width="100%"
          maxW={420}
          maxH={height - insets.top - insets.bottom - 32}
          bg="surface"
          gap="3"
        >
          <ScrollView style={{ flexShrink: 1 }} showsVerticalScrollIndicator={false}>
            <ExerciseInstructionsBody instruction={instruction} artSize={artSize} whole />
          </ScrollView>
          <AppButton testID="session-instructions-close" size="3" onPress={onClose}>
            {t("common.close")}
          </AppButton>
        </Card>
      </YStack>
    </Modal>
  );
}
