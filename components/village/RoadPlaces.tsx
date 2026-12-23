import { Image } from "expo-image";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { XStack, YStack } from "tamagui";
import { ImageViewer } from "@/components/common/ImageViewer";
import { SectionLabel } from "@/components/common/SectionLabel";
import { Text } from "@/components/common/Text";
import { ROAD_PLACES, type RoadPlace } from "@/constants/roadPlaces";

const ROWS = [ROAD_PLACES.slice(0, 5), ROAD_PLACES.slice(5)];

/** The places of the High Road: the reached ones painted, the others a blank tile and its league. */
export function RoadPlaces({ leagues }: { leagues: number }) {
  const { t } = useTranslation();
  // The place outlives the close: the viewer still names it while it fades.
  const [shown, setShown] = useState<RoadPlace | null>(null);
  const [open, setOpen] = useState(false);

  return (
    <YStack gap="2" testID="road-places">
      <SectionLabel>{t("road.places_title")}</SectionLabel>
      {ROWS.map((row) => (
        <XStack key={row[0]?.slug} gap="2">
          {row.map((place) => {
            const at = t("village.unit_leagues", { count: place.leagues });
            return place.leagues <= leagues ? (
              <YStack
                key={place.slug}
                testID={`road-place-${place.slug}`}
                flex={1}
                aspectRatio={1}
                rounded="3"
                overflow="hidden"
                opacity="press:0.8"
                onPress={() => {
                  setShown(place);
                  setOpen(true);
                }}
                accessibilityRole="imagebutton"
                accessibilityLabel={`${t(`road.places.${place.slug}.name`)}, ${at}`}
              >
                <Image
                  source={place.image}
                  style={{ width: "100%", height: "100%" }}
                  contentFit="cover"
                />
              </YStack>
            ) : (
              <YStack
                key={place.slug}
                testID={`road-place-${place.slug}`}
                flex={1}
                aspectRatio={1}
                rounded="3"
                bg="surface2"
                items="center"
                justify="center"
                accessible
                accessibilityLabel={t("road.unreached_a11y", { leagues: at })}
              >
                <Text fontSize={14} fontWeight="700" color="textSecondary">
                  {place.leagues}
                </Text>
              </YStack>
            );
          })}
        </XStack>
      ))}
      {shown ? (
        <ImageViewer
          source={shown.image}
          name={t(`road.places.${shown.slug}.name`)}
          caption={t(`road.places.${shown.slug}.line`)}
          visible={open}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </YStack>
  );
}
