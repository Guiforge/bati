import { Image, type ImageContentPosition } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import type { TFunction } from "i18next";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { type ColorTokens, XStack, YStack } from "tamagui";
import { GameIcon } from "@/components/common/GameIcon";
import { Text } from "@/components/common/Text";
import { Shield, Target, Zap } from "@/components/icons";
import { BossHpGauge } from "@/components/session/BossHpGauge";
import { getHpPercent, getPhaseFromHp } from "@/components/session/bossPhase";
import { type BossAssetKey, getBossAsset, getBossKey } from "@/constants/assetMap";
import {
  bossArrivalLine,
  bossDepartureLine,
  bossDisplayName,
  bossGender,
} from "@/constants/bosses";
import { rawColors } from "@/constants/rawColors";
import { type BossFight, threatRank } from "@/db/bossFights";
import type { BossArt } from "@/db/bossVoice";
import { formatCount } from "@/db/targets";
import { useBossArt } from "@/hooks/useBossArt";
import type { AppLanguage } from "@/src/i18n/deviceLanguage";

const ART_HEIGHT = 140;
/**
 * Where the face is, in a square painting cut to a band. Standing, the head is at the top and a
 * centred crop beheaded it; fallen, it lies lower, at a height of its own (looked at one by one,
 * 2026-12-19).
 */
const FALLEN_FOCUS: Partial<Record<BossAssetKey, ImageContentPosition>> = {
  shadow_serpent: { top: "75%" },
  fire_dragon: { top: "70%" },
  iron_golem: { top: "40%" },
  wind_wraith: { top: "40%" },
  high_duchess: "top",
  steel_ram: { top: "25%" },
};

function focusOf(fight: BossFight, isDefeated: boolean, art: BossArt): ImageContentPosition {
  // A hero's own photo: nobody knows where its face is.
  if (Object.values(art).some(Boolean)) return "center";
  const key = getBossKey(fight.imagePath);
  if (isDefeated) return (key && FALLEN_FOCUS[key]) ?? "center";
  return key === "shadow_serpent" && fight.tier === 0 ? { top: "16%" } : "top";
}

/** threatRank is 1-4; identical glyphs still need stable keys. */
const THREAT_KEYS = ["threat-1", "threat-2", "threat-3", "threat-4"] as const;

/**
 * Who is waiting at the end of the campaign, and how far through it you already are.
 *
 * The adventure screen used to say `BOSS` in a primary-toned tag and nothing else — no portrait,
 * no name, no "you have it at 40 %" — so the only place a fight existed was mid-session, and there
 * was no reason to open the campaign again except to press start. This is where
 * `getBossFightByAdventure()` finally has a caller and `boss.fight_intro` finally has a home.
 *
 * A card, not an arena: this screen is card-based, and the full-bleed treatment belongs to the
 * session where the monster owns the screen. The portrait, the drain and the weakness are the same
 * facts read the same way, at a size that fits a browsing screen.
 */
export function BossPanel({ fight, language }: { fight: BossFight; language: AppLanguage }) {
  const { t } = useTranslation();
  const art = useBossArt(fight);

  const hpPercent = getHpPercent(fight.currentHp, fight.totalHp);
  const isDefeated = fight.defeatedAt != null || fight.currentHp <= 0;
  // Once hit, the panel says what the hero has done to it rather than how it boasts.
  const dealt = isDefeated ? 0 : fight.totalHp - fight.currentHp;
  const isEnraged = getPhaseFromHp(hpPercent) === 4 && !isDefeated;

  return (
    <YStack
      rounded="3"
      overflow="hidden"
      borderWidth={1}
      borderColor={`${isEnraged ? "error" : "borderStrong"}`}
      bg="surface"
    >
      <YStack height={ART_HEIGHT} width="100%" position="relative">
        <Image
          // A defeated boss shows its fallen painting — the panel becomes proof, not threat.
          source={getBossAsset(
            fight.imagePath,
            fight.tier,
            isDefeated ? "defeated" : undefined,
            art,
          )}
          style={{ width: "100%", height: "100%" }}
          contentFit="cover"
          contentPosition={focusOf(fight, isDefeated, art)}
          transition={150}
        />

        <LinearGradient
          colors={["transparent", rawColors.surface]}
          locations={[0, 0.9]}
          style={{ position: "absolute", left: 0, right: 0, bottom: -1, height: ART_HEIGHT * 0.7 }}
          pointerEvents="none"
        />

        <XStack position="absolute" b="3" l="4" r="4" items="flex-end" gap="2">
          <Text
            flex={1}
            fontFamily="heading"
            fontWeight="700"
            fontSize={22}
            lineHeight="26px"
            color="text"
            numberOfLines={2}
          >
            {bossDisplayName(fight, language)}
          </Text>
          {isDefeated ? (
            <Text fontSize={12} fontWeight="700" color="resourceGold" textTransform="uppercase">
              {t("boss.defeated", { context: bossGender(fight.imagePath, fight.bossName) })}
            </Text>
          ) : null}
        </XStack>
      </YStack>

      <YStack px="4" py="3" gap="2">
        <BossHpGauge
          hp={fight.currentHp}
          maxHp={fight.totalHp}
          isEnraged={isEnraged}
          isDown={isDefeated}
          testIDPrefix="boss-panel-hp"
        />

        <XStack items="center" gap="2">
          <Text
            flex={1}
            fontSize={dealt > 0 ? 14 : 12}
            color={`${dealt > 0 ? "text" : "textSecondary"}`}
          >
            {bossLine(fight, dealt, language, t)}
          </Text>
          {/* Threat, as bolts, from the pool the hero is actually facing — level scaling and
              rematch tier included. The Golem's 278 and a legendary Ranger's 2230 are different
              fights, and this is where the hero decides to walk in. */}
          {isDefeated || dealt > 0 ? null : (
            <XStack
              items="center"
              gap={2}
              accessibilityLabel={t("boss.threat", { rank: threatRank(fight.totalHp) })}
            >
              {THREAT_KEYS.slice(0, threatRank(fight.totalHp)).map((k) => (
                <Zap key={k} size={12} color="error" />
              ))}
            </XStack>
          )}
        </XStack>

        {/* How to beat it, until it is beaten. */}
        {isDefeated ? null : <Traits fight={fight} isEnraged={isEnraged} hint={dealt === 0} />}
      </YStack>
    </YStack>
  );
}

/** Proof once it has been hit, its own words before and after. */
function bossLine(fight: BossFight, dealt: number, language: AppLanguage, t: TFunction) {
  if (dealt > 0) return t("boss.damage_dealt", { hp: formatCount(language, dealt) });
  if (fight.defeatedAt != null || fight.currentHp <= 0) {
    return bossDepartureLine(fight, language) ?? t("boss.victory_subtitle");
  }
  return fight.bossLines?.intro[0] ?? bossArrivalLine(fight, language) ?? t("boss.fight_intro");
}

/**
 * The two facts that change how you fight it, and which the session screen shows on the arena's
 * own status line. Naming them here is what makes them a plan rather than a surprise halfway
 * through a set.
 */
function Traits({
  fight,
  isEnraged,
  hint,
}: {
  fight: BossFight;
  isEnraged: boolean;
  hint: boolean;
}) {
  const { t } = useTranslation();

  if (!(fight.weaknessMuscle || fight.resistanceMuscle || isEnraged)) return null;

  return (
    <YStack gap="1-5">
      <XStack items="center" gap="3" flexWrap="wrap">
        {isEnraged ? (
          <Trait icon={<GameIcon name="flame" size={13} color="error" />} color="error">
            {t("boss.enraged", { context: bossGender(fight.imagePath, fight.bossName) })}
          </Trait>
        ) : null}
        {fight.weaknessMuscle ? (
          <Trait icon={<Target size={12} color="primaryText" />} color="primaryText">
            {t("boss.weakness")} · {t(`muscles.${fight.weaknessMuscle}`)}
          </Trait>
        ) : null}
        {fight.resistanceMuscle ? (
          <Trait icon={<Shield size={12} color="textSecondary" />}>
            {t("boss.resistance")} · {t(`muscles.${fight.resistanceMuscle}`)}
          </Trait>
        ) : null}
      </XStack>
      {/* The causal rule the labels never stated: muscle choice drives damage. Said here,
          on the pre-fight panel, where the hero still has time to pick accordingly. */}
      {hint && (fight.weaknessMuscle || fight.resistanceMuscle) ? (
        <Text fontSize={11} color="textSecondary" opacity={0.8}>
          {t("boss.matchup_hint")}
        </Text>
      ) : null}
    </YStack>
  );
}

function Trait({
  icon,
  color = "textSecondary",
  children,
}: {
  icon: ReactNode;
  color?: ColorTokens;
  children: ReactNode;
}) {
  return (
    <XStack items="center" gap="1">
      {icon}
      <Text fontSize={11} fontWeight="700" color={color}>
        {children}
      </Text>
    </XStack>
  );
}
