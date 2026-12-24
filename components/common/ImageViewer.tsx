import { Image } from "expo-image";
import { Modal, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Theme, YStack } from "tamagui";
import { Text } from "@/components/common/Text";
import { rawColors } from "@/constants/rawColors";
import { useReducedMotion } from "@/hooks/useReducedMotion";

/**
 * The painting, full screen, because a tap on the monster should give you the monster.
 *
 * The arena and the victory card both crop the art hard (`cover` into a wide slot), so this is
 * the only place the whole composition is ever visible. One tap anywhere closes it — it is a
 * look, not a screen, and it must never trap the session behind a hidden dismiss gesture.
 */
export function ImageViewer({
  source,
  name,
  caption,
  visible,
  onClose,
}: {
  source: number | { uri: string };
  name: string;
  /** One line under the name. */
  caption?: string;
  visible: boolean;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reducedMotion ? "none" : "fade"}
      onRequestClose={onClose}
    >
      <Pressable
        style={{ flex: 1, backgroundColor: rawColors.bgDark }}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel={caption ? `${name}. ${caption}` : name}
      >
        <Image
          source={source}
          style={{ width: "100%", height: "100%" }}
          contentFit="contain"
          transition={reducedMotion ? 0 : 150}
        />
        {/* The backdrop is always dark, even opened from the parchment card. */}
        <Theme name="dark">
          <YStack position="absolute" b={insets.bottom + 24} l="4" r="4" items="center">
            <Text fontFamily="heading" fontWeight="700" fontSize={24} color="text">
              {name}
            </Text>
            {caption ? (
              <Text fontSize={15} color="textSecondary" style={{ textAlign: "center" }}>
                {caption}
              </Text>
            ) : null}
          </YStack>
        </Theme>
      </Pressable>
    </Modal>
  );
}
