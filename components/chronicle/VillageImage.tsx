import { Image } from "expo-image";
import { StyleSheet } from "react-native";
import { getVillageTierAsset } from "@/constants/assetMap";
import { previewAt } from "@/content/village/generated/preview";
import type { VillageTier } from "@/db/village";
import { PanelImage } from "./Panel";
import type { VillagePicture } from "./VillagePictures";

/**
 * The hero's own village, blurred until its picture is drawn; the tier's painting when there is
 * none to be had.
 */
export function VillageImage({
  picture,
  tier,
  onSettled,
  testID,
}: {
  picture: VillagePicture;
  tier: VillageTier;
  onSettled: () => void;
  testID?: string;
}) {
  if (picture === undefined) {
    return (
      <Image
        source={previewAt(tier, "day")}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        blurRadius={2}
        accessible={false}
      />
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
