import { Image } from "expo-image";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { XStack } from "tamagui";
import { NText } from "@/components/journal/nocturne";
import { getVillageTierAsset } from "@/constants/assetMap";
import { rawColors } from "@/constants/rawColors";
import { previewAt } from "@/content/village/generated/preview";
import type { VillageTier } from "@/db/village";
import { PanelImage } from "./Panel";
import type { VillagePicture } from "./VillagePictures";

/**
 * The hero's own village, blurred under a word of waiting until its picture is drawn; the tier's painting when there is
 * none to be had.
 */
export function VillageImage({
  picture,
  tier,
  onSettled,
  testID,
  small = false,
}: {
  picture: VillagePicture;
  tier: VillageTier;
  onSettled: () => void;
  testID?: string;
  /** The corner picture: the spinner alone, there is no room for words. */
  small?: boolean;
}) {
  const { t } = useTranslation();
  if (picture === undefined) {
    return (
      <View style={styles.waiting}>
        <Image
          source={previewAt(tier, "day")}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          blurRadius={2}
          accessible={false}
        />
        <XStack
          testID="chronicle-drawing"
          items="center"
          gap={8}
          px={12}
          py={8}
          rounded={18}
          bg="bgDark"
        >
          <ActivityIndicator size="small" color={rawColors.resourceGold} />
          {small ? null : <NText fontSize={13}>{t("splash.loading")}</NText>}
        </XStack>
      </View>
    );
  }
  return (
    <PanelImage
      testID={testID}
      source={picture === null ? getVillageTierAsset(tier) : { uri: picture }}
      onSettled={onSettled}
    />
  );
}

const styles = StyleSheet.create({
  waiting: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
});
