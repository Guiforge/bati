import { Image } from "expo-image";
import { useTranslation } from "react-i18next";
import { Pressable, useWindowDimensions, View } from "react-native";
import { YStack } from "tamagui";
import { Text } from "@/components/common/Text";
import { Check } from "@/components/icons";
import { PATH_PICTURES } from "@/constants/pathAssets";
import { rawColors } from "@/constants/rawColors";
import type { PathTreeNode } from "@/db/exercises";
import { localizedName } from "@/src/i18n/localized";
import type { AppLanguage } from "@/stores/settings";

import { Pips } from "./Pips";
import {
  breakable,
  LABEL_WIDTH,
  labelFont,
  NODE_SIZE,
  nodeLabel,
  pipsOf,
  RING,
} from "./pathGeometry";

type Props = {
  node: PathTreeNode;
  /** Centre of the node, in dp on the painting. */
  x: number;
  y: number;
  /** The painting's width, which bounds the label so it never leaves the screen. */
  width: number;
  lightened: boolean;
  language: AppLanguage;
  onPress: () => void;
};

/** One movement on the map: its picture in its state's ring, and a dark label that is never cut. */
export function PathNodeButton({ node, x, y, width, lightened, language, onPress }: Props) {
  const { t } = useTranslation();
  const size = NODE_SIZE[node.state];
  const w = Math.min(LABEL_WIDTH, 2 * Math.min(x, width - x) - 4);
  const { fontScale } = useWindowDimensions();
  const name = localizedName(node.exercise, language);
  const font = labelFont(name, w, fontScale);
  const pips = pipsOf(node, lightened);
  const picture = PATH_PICTURES[node.exercise.enName];
  const ahead = node.state === "ahead";

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={nodeLabel(node, name, lightened, t)}
      onPress={onPress}
      style={{
        position: "absolute",
        left: x - w / 2,
        top: y - size / 2,
        width: w,
        alignItems: "center",
        gap: 3,
      }}
    >
      <View style={{ width: size, height: size }}>
        <Image
          source={ahead ? picture?.sketch : picture?.color}
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            borderWidth: ahead ? 2 : 3,
            borderColor: RING[node.state],
            backgroundColor: rawColors.bgDark,
          }}
          contentFit="cover"
          accessible={false}
        />
        {node.state === "acquired" ? (
          <YStack
            position="absolute"
            r={-6}
            t={-4}
            width={20}
            height={20}
            rounded={10}
            bg="resourceGold"
            borderWidth={2}
            borderColor="background"
            items="center"
            justify="center"
          >
            <Check size={11} color="bgDark" />
          </YStack>
        ) : null}
      </View>
      <YStack bg="bgOverlay" rounded="2" px={6} pt={2} pb={3} items="center" maxW={w}>
        <Text
          fontSize={font}
          lineHeight={`${font * 1.25}px`}
          allowFontScaling={false}
          fontWeight={ahead ? "400" : "700"}
          color={ahead ? "textSecondary" : "text"}
          text="center"
        >
          {breakable(name)}
        </Text>
        {node.setAside ? (
          <Text fontSize={11} maxFontSizeMultiplier={1.3} color="textSecondary">
            {t("pathTrees.aside")}
          </Text>
        ) : null}
        {pips !== null ? (
          <YStack mt={2}>
            <Pips done={pips} size={8} gap={4} />
          </YStack>
        ) : null}
      </YStack>
    </Pressable>
  );
}
