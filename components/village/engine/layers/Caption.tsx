import { useTranslation } from "react-i18next";
import { StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { rawColors } from "@/constants/rawColors";
import { CAPTION_TOP } from "@/src/engine/behaviour/ritual";
import type { GrowthCaption } from "../runtime/useGrowth";

/**
 * The growth's hold line over the map, in the village's own inked parchment cartouche (the legend's,
 * iso/Revelation.tsx), fading in and out; the reducer owns how long it stays.
 */
export function Caption({ caption }: { caption: GrowthCaption | null }) {
  const { t } = useTranslation();
  if (!caption) return null;
  return (
    <Animated.View
      pointerEvents="none"
      role="status"
      accessibilityLiveRegion="polite"
      entering={FadeIn.duration(300)}
      exiting={FadeOut.duration(300)}
      style={styles.place}
    >
      <View style={styles.ink}>
        <View style={styles.parchment}>
          <Text testID="village-caption" style={styles.line}>
            {t(caption.key, caption.params ?? {})}
          </Text>
          {caption.why ? (
            <Text testID="village-caption-why" style={styles.why}>
              {t(caption.why)}
            </Text>
          ) : null}
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  place: { position: "absolute", top: CAPTION_TOP, left: 16, right: 16, alignItems: "center" },
  ink: { backgroundColor: rawColors.isoInk, borderRadius: 5, padding: 2 },
  parchment: {
    backgroundColor: rawColors.parchment,
    borderColor: rawColors.isoPierreChaudeSombre,
    borderWidth: 1,
    borderRadius: 3,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  line: {
    color: rawColors.isoInk,
    fontFamily: "Alegreya_700Bold",
    fontSize: 16,
    lineHeight: 21,
    textAlign: "center",
  },
  why: {
    color: rawColors.isoInk,
    fontFamily: "Alegreya_400Regular",
    fontSize: 14,
    lineHeight: 19,
    textAlign: "center",
  },
});
