import { Image } from "expo-image";
import { useTranslation } from "react-i18next";
import { XStack, YStack } from "tamagui";
import { AppText } from "@/components/common/AppText";
import { FONT_CAPS } from "@/components/common/fontCaps";
import { getBossAsset } from "@/constants/assetMap";
import { bossDisplayName, bossGender } from "@/constants/bosses";
import { useBossArt } from "@/hooks/useBossArt";
import { useSessionStore } from "@/stores/session";
import { useSettingsStore } from "@/stores/settings";
import { BossHpGauge } from "./BossHpGauge";
import { getHpPercent, getPhaseFromHp } from "./bossPhase";
import { REST_BOSS_STRIP_HEIGHT } from "./sessionArt";

/**
 * The boss during a rest: a thumbnail, its name and the same health gauge the arena draws. The
 * arena itself stays off this screen (it took 46% of a view whose subject is the clock), so the
 * fight is still in sight for the half of it the hero spends sitting down.
 */
export function BossRestStrip() {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const fight = useSessionStore((s) => s.bossFight);
  const art = useBossArt(fight);
  if (!fight) return null;
  const isDown = fight.currentHp <= 0;
  const isEnraged = getPhaseFromHp(getHpPercent(fight.currentHp, fight.totalHp)) === 4;
  const name = bossDisplayName(fight, language);

  return (
    <XStack
      testID="rest-boss"
      height={REST_BOSS_STRIP_HEIGHT}
      px="4"
      gap="3"
      items="center"
      accessible
      accessibilityLabel={name}
    >
      <Image
        source={getBossAsset(fight.imagePath, fight.tier, isDown ? "defeated" : undefined, art)}
        style={{ width: REST_BOSS_STRIP_HEIGHT, height: REST_BOSS_STRIP_HEIGHT, borderRadius: 8 }}
        contentFit="cover"
        accessible={false}
      />
      <YStack flex={1} gap="1">
        {/* Felled by the last set, it says so for the rest of the session: an empty gauge alone
            read as a boss still standing. */}
        <XStack items="center" gap="2">
          <AppText
            flex={1}
            fontFamily="heading"
            fontWeight="700"
            fontSize={18}
            color="text"
            numberOfLines={1}
            maxFontSizeMultiplier={FONT_CAPS.label}
          >
            {name}
          </AppText>
          {isDown ? (
            <AppText
              testID="rest-boss-down"
              fontSize={12}
              fontWeight="700"
              color="resourceGold"
              textTransform="uppercase"
              maxFontSizeMultiplier={FONT_CAPS.label}
            >
              {t("boss.defeated", { context: bossGender(fight.imagePath, fight.bossName) })}
            </AppText>
          ) : null}
        </XStack>
        <BossHpGauge
          hp={fight.currentHp}
          maxHp={fight.totalHp}
          isEnraged={isEnraged}
          isDown={isDown}
        />
      </YStack>
    </XStack>
  );
}
