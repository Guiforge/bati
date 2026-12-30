import { useTranslation } from "react-i18next";
import { useWindowDimensions } from "react-native";
import { XStack, YStack } from "tamagui";
import { AppButton } from "@/components/common/AppButton";
import { AppText } from "@/components/common/AppText";
import { Card } from "@/components/common/Card";
import { GameIcon } from "@/components/common/GameIcon";
import { SectionLabel } from "@/components/common/SectionLabel";
import { BuildingPainting } from "@/components/village/BuildingPainting";
import type { AppLanguage } from "@/src/i18n/deviceLanguage";
import { localizedName } from "@/src/i18n/localized";
import type { SaveResult } from "@/stores/session";
import { tierSentence } from "./bigFeastText";

/**
 * The village event as the headline: the buildings the session raised, drawn, and the way to see
 * them. Pictures first: a list of names and ranks told a new hero nothing.
 */
/** The longest word that holds in a quarter of the card on a 360 dp screen. */
const SHORT_WORD = 9;

export function VillageMoment({
  result,
  villageName,
  language,
  onViewVillage,
}: {
  result: Pick<SaveResult, "tierUp" | "villageGrowth">;
  villageName: string;
  language: AppLanguage;
  onViewVillage: () => void;
}) {
  const { t } = useTranslation();
  const { fontScale } = useWindowDimensions();
  const grown = result.villageGrowth;
  const fours =
    fontScale < 1.2 &&
    grown.every((b) =>
      localizedName(b, language)
        .split(" ")
        .every((word) => word.length <= SHORT_WORD),
    );
  // On the first night everything is new: said once by the title, not under each of them.
  const allNew = grown.every((b) => b.oldLevel === 0);
  return (
    <Card
      testID="victory-moment-village"
      width="100%"
      maxW={520}
      bg="surface"
      borderColor="resourceGold"
      gap="3"
    >
      <YStack gap="1">
        <SectionLabel>{t("session.village_grew")}</SectionLabel>
        <AppText fontSize={14} color="textSecondary">
          {t("session.village_grew_why")}
        </AppText>
      </YStack>
      {result.tierUp ? (
        <XStack items="center" gap="3">
          <GameIcon name="crown" size={32} color="resourceGold" />
          <AppText flex={1} fontSize={17} fontWeight="700" color="text">
            {tierSentence(t, result.tierUp.newTier, villageName, language)}
          </AppText>
        </XStack>
      ) : null}
      <XStack flexWrap="wrap" justify="center" rowGap={12}>
        {grown.map((b) => (
          <YStack
            key={b.code}
            testID={`victory-grown-${b.code}`}
            width={fours ? "25%" : "33%"}
            px={2}
            items="center"
            gap={2}
            accessible
          >
            <BuildingPainting building={b} size={64} />
            <AppText fontSize={13} fontWeight="700" color="text" text="center">
              {localizedName(b, language)}
            </AppText>
            {allNew ? null : (
              <AppText fontSize={12} color="resourceGold" text="center">
                {b.oldLevel === 0
                  ? t("session.tonight_badge_new")
                  : t("village.building_rank", { level: b.newLevel })}
              </AppText>
            )}
          </YStack>
        ))}
      </XStack>
      <AppButton testID="victory-see-village" variant="outline" onPress={onViewVillage}>
        {t("session.village_growth_cta")}
      </AppButton>
    </Card>
  );
}
