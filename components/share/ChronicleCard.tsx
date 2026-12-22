import { useTranslation } from "react-i18next";
import { Image as RNImage, StyleSheet, View } from "react-native";
import { XStack, YStack } from "tamagui";
import { pictureOf, reached } from "@/components/chronicle/exerciseWords";
import { Caption, PanelImage } from "@/components/chronicle/Panel";
import { panelsOf } from "@/components/chronicle/panels";
import { Towers } from "@/components/chronicle/Towers";
import { useSettled } from "@/components/chronicle/useSettled";
import { VillageImage } from "@/components/chronicle/VillageImage";
import type { VillagePicture } from "@/components/chronicle/VillagePictures";
import { NKicker, NKickerQuiet, NMuted, NNum, NText, NTitle } from "@/components/journal/nocturne";
import { getVillageTierAsset } from "@/constants/assetMap";
import { formatDay } from "@/constants/dateFormatters";
import type { Chronicle } from "@/db/chronicle";
import { localizedName } from "@/src/i18n/localized";
import { useSettingsStore } from "@/stores/settings";
import { CardFrame, CardStats } from "./ShareCard";
import { chronicleStats } from "./shareStats";

/** `VillagePictures`' own shape. */
const MAP_RATIO = 480 / 620;

/**
 * The year as a picture to send: the village it ended on, then what built it.
 *
 * Drawn like `ShareCard`, for a stranger's chat: dates are dates, nothing is tappable and the
 * name of the app is a signature at the foot. One shape for every hero: the figures that measured
 * nothing are left out of the list, never out of the layout.
 */
export function ChronicleCard({
  chronicle,
  width,
  village,
  onPainted,
}: {
  chronicle: Chronicle;
  width: number;
  /** The hero's own village; the tier's painting stands in when there is none to be had. */
  village: VillagePicture;
  /** Every picture is drawn: a capture before it would send a hole where the village is. */
  onPainted: () => void;
}) {
  const { t } = useTranslation();
  const asset = RNImage.resolveAssetSource(getVillageTierAsset(chronicle.villageTier));
  const ratio = asset?.width && asset.height ? asset.height / asset.width : 1;
  const language = useSettingsStore((s) => s.language);
  const unit = useSettingsStore((s) => s.distanceUnit);
  const stats = chronicleStats(chronicle, t, language, unit);
  const { exercise, months } = chronicle;
  const movement = exercise && pictureOf(exercise);
  const settled = useSettled(movement ? 3 : 2, onPainted);
  const arrived = chronicle.since > new Date(chronicle.year, 0, 1);
  const alone = panelsOf(chronicle).length === 1;
  // As its own panel: under three months there is no shape to draw.
  const shaped = months.filter((m) => m.sessions > 0).length >= 3;
  const day = (date: Date) => formatDay(language, date, { month: "long", day: "numeric" });

  return (
    <CardFrame testID="chronicle-card" width={width}>
      <Caption>
        {t(
          alone && arrived
            ? "chronicle.panels.final_caption_first"
            : "chronicle.panels.final_caption",
        )}
      </Caption>
      {/* At the picture's own ratio, whole: a 2:1 band cut a quarter off the top and bottom of
          the village, and a square cut the sides off the hamlet, which is not square. */}
      <View style={{ width, height: Math.round(width * (village === null ? ratio : MAP_RATIO)) }}>
        <VillageImage
          testID="chronicle-painting"
          picture={village}
          tier={chronicle.villageTier}
          onSettled={settled}
        />
      </View>

      <YStack p={17} gap={6}>
        {/* Tiggy in the room the title leaves, where she costs the picture no line of its own. */}
        <XStack gap={12} items="center">
          <YStack flex={1} gap={6}>
            <NKicker>{t("chronicle.title")}</NKicker>
            <NText fontWeight="500" fontSize={22} lineHeight="28px">
              {t("chronicle.heading", { year: chronicle.year })}
            </NText>
            <NMuted testID="chronicle-span">
              {/* A year that is one day so far is that day, not "December 15 to December 15". */}
              {day(chronicle.since) === day(chronicle.to)
                ? day(chronicle.to)
                : t("chronicle.span", { from: day(chronicle.since), to: day(chronicle.to) })}
            </NMuted>
          </YStack>
          <View style={styles.tiggy}>
            <PanelImage
              testID="chronicle-tiggy"
              source={require("@/assets/images/notices/tiggy_on_the_register.webp")}
              onSettled={settled}
            />
          </View>
        </XStack>

        <CardStats stats={stats} />

        {shaped ? (
          <YStack mt={11} rounded={8} overflow="hidden">
            <Towers months={months} width={width - 36} height={104} small />
          </YStack>
        ) : null}
        {exercise ? (
          <XStack mt={11} gap={12} items="center">
            {movement ? (
              <View style={styles.movement}>
                <PanelImage source={movement} onSettled={settled} />
              </View>
            ) : null}
            <YStack flex={1}>
              <NTitle fontSize={17}>{localizedName(exercise.exercise, language)}</NTitle>
              <NNum color="resourceGold">{reached(exercise, language)}</NNum>
            </YStack>
          </XStack>
        ) : null}

        <NKickerQuiet mt={11}>Bati</NKickerQuiet>
      </YStack>
    </CardFrame>
  );
}

const styles = StyleSheet.create({
  movement: { width: 60, height: 60, borderRadius: 4, overflow: "hidden" },
  tiggy: { width: 72, height: 64, borderRadius: 4, overflow: "hidden" },
});
