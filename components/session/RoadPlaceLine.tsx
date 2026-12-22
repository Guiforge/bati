import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { YStack } from "tamagui";
import { AppText } from "@/components/common/AppText";
import { formatDistance } from "@/constants/distanceFormat";
import { nextPlace, placeArrived } from "@/constants/roadPlaces";
import { type RoadStep, roadStep } from "@/db/gps";
import { getVillageBuildings, type VillageBuilding } from "@/db/village";
import { reportError } from "@/src/reportError";
import { type AppLanguage, useSettingsStore } from "@/stores/settings";
import { roadLine } from "./roadLine";

type Reading = { step: RoadStep; road: VillageBuilding | null };

async function readRoad(sessionId: number): Promise<Reading | null> {
  const step = await roadStep(sessionId);
  if (!step) return null;
  // Past the last place the road speaks through its building again.
  const road = nextPlace(step.totalM)
    ? null
    : ((await getVillageBuildings()).find((b) => b.code === "high_road") ?? null);
  return { step, road };
}

/**
 * Where this outing brought the hero on the High Road: the place it reached, or the next one and
 * the ground left to it. Nothing for a session with no distance. Mounted once the metres are on
 * the row, so it reads what the road was paid rather than the live track.
 */
export function RoadPlaceLine({
  sessionId,
  language,
}: {
  sessionId: number;
  language: AppLanguage;
}) {
  const { t } = useTranslation();
  const unit = useSettingsStore((s) => s.distanceUnit);
  const [reading, setReading] = useState<Reading | null>(null);

  useEffect(() => {
    let cancelled = false;
    readRoad(sessionId)
      .then((value) => {
        if (!cancelled) setReading(value);
      })
      // A missing road line is a quieter victory screen, not a failed one.
      .catch((error) => reportError("session.expeditionRoad", error));
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  if (!reading) return null;
  const { step, road } = reading;

  const arrived = placeArrived(step.totalM, step.sessionM);
  if (arrived) {
    return (
      <YStack testID="victory-road-place" gap="2">
        <Image
          source={arrived.image}
          style={{ width: "100%", aspectRatio: 4 / 3, borderRadius: 12 }}
          contentFit="cover"
          accessible={false}
        />
        <AppText fontSize={13} fontWeight="700" color="resourceGold">
          {t("road.arrived")}
        </AppText>
        <AppText fontFamily="heading" fontWeight="700" fontSize={20} color="text">
          {t(`road.places.${arrived.slug}.name`)}
        </AppText>
        <AppText fontSize={14} color="textSecondary">
          {t(`road.places.${arrived.slug}.line`)}
        </AppText>
      </YStack>
    );
  }

  const next = nextPlace(step.totalM);
  const line = next
    ? t("road.next", {
        place: t(`road.places.${next.place.slug}.name`),
        distance: formatDistance(next.remainingM, unit, language),
      })
    : road && roadLine(road, language, t);
  if (!line) return null;
  return (
    <AppText
      testID="victory-expedition-road"
      fontSize={13}
      color="textSecondary"
      style={{ textAlign: "center" }}
    >
      {line}
    </AppText>
  );
}
