import { Image } from "expo-image";
import { View } from "react-native";
import { peintDe } from "@/components/village/paintedBuildings";
import type { VisualStage } from "@/constants/buildingStages";
import type { BuildingCode } from "@/db/schema";

/** Was 72 as G8L-70's silhouette. */
const TAILLE = 84;

/**
 * G8L-78: the building as it stands, its day painting in colour, beside its name. G8L-70's ink silhouette
 * of the next stage read as a black shape, with nothing saying it was a teaser. Decorative: the name's
 * header already says the name and the rank to a screen reader.
 */
export function Portrait({ code, stage }: { code: BuildingCode; stage: VisualStage }) {
  const sprite = peintDe(code, stage, "jour");
  if (!sprite) return null;
  return (
    <View
      testID="iso-bulle-portrait"
      style={{ width: TAILLE, height: TAILLE }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Image source={sprite.image} style={{ width: TAILLE, height: TAILLE }} contentFit="contain" />
    </View>
  );
}
