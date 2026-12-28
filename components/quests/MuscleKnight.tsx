import { useTranslation } from "react-i18next";
import { useWindowDimensions } from "react-native";
import Svg, { Path } from "react-native-svg";
import { XStack, YStack } from "tamagui";
import { Text } from "@/components/common/Text";
import { KNIGHT, KNIGHT_VIEWBOX, type KnightPlate } from "@/constants/knightFigure";
import { rawColors } from "@/constants/rawColors";
import { MUSCLE_LABELS } from "@/db/labels";
import type { QuestMuscles } from "@/db/questMuscles";
import type { MuscleCode } from "@/db/schema";
import type { AppLanguage } from "@/src/i18n/deviceLanguage";

const HEIGHT = 116;
const WIDTH = 56;
/** What the longest name takes ("Abdominales", 102 dp at 15), and the swatch beside it. */
const LONGEST_NAME = 105;
const SWATCH = 18;
/** Ink between two plates, in figure units: about 0.8 dp once drawn. */
const INK = 2.6;

type Tone = { lit: string; shade: string; line: string };

const MAIN: Tone = {
  lit: rawColors.text,
  shade: rawColors.knightMainShade,
  line: rawColors.bgDark,
};
const ALSO: Tone = {
  lit: rawColors.knightAlso,
  shade: rawColors.knightAlsoShade,
  line: rawColors.bgDark,
};
const OFF: Tone = { lit: rawColors.ink800, shade: rawColors.surface2, line: rawColors.bgDark };
/** A stretched muscle is outlined, not filled: nothing is being forged. */
const STRETCH: Tone = { ...OFF, line: rawColors.text };

function Knight({ side, muscles }: { side: keyof typeof KNIGHT; muscles: QuestMuscles }) {
  const { outline, slit, plates } = KNIGHT[side];
  const drawn = Object.entries(plates) as [MuscleCode | "none", KnightPlate][];
  const groups = (codes: readonly MuscleCode[]) =>
    drawn.filter(([code]) => code !== "none" && codes.includes(code));
  const lit = [...muscles.main, ...muscles.also];
  // One path per tone rather than one per plate. The lit groups come last: their line is on top.
  const layers = [
    { key: "off", tone: OFF, of: drawn.filter(([c]) => c === "none" || !lit.includes(c)) },
    { key: "also", tone: ALSO, of: groups(muscles.also) },
    { key: "main", tone: muscles.kind === "stretch" ? STRETCH : MAIN, of: groups(muscles.main) },
  ].filter((layer) => layer.of.length > 0);

  return (
    <Svg width={WIDTH} height={HEIGHT} viewBox={KNIGHT_VIEWBOX}>
      <Path d={outline} fill={rawColors.muted} />
      {layers.flatMap(({ key, tone, of }) => {
        const plate = of.map(([, p]) => p.plate).join("");
        return [
          <Path key={key} d={plate} fill={tone.shade} />,
          <Path key={`${key}-lit`} d={of.map(([, p]) => p.lit).join("")} fill={tone.lit} />,
          <Path
            key={`${key}-ink`}
            d={plate}
            fill="none"
            stroke={tone.line}
            strokeWidth={INK}
            strokeLinejoin="round"
          />,
        ];
      })}
      <Path d={slit} fill={rawColors.bgDark} />
    </Svg>
  );
}

function Line({ tone, kicker, names }: { tone: Tone; kicker: string; names: string }) {
  const outlined = tone === STRETCH;
  return (
    <XStack gap="2" items="flex-start">
      <YStack
        width={11}
        height={11}
        mt={4}
        rounded="1"
        borderWidth={outlined ? 2 : 0}
        style={{ backgroundColor: tone.lit, borderColor: tone.line }}
      />
      <YStack flex={1}>
        <Text fontSize={13} color="textSecondary">
          {kicker}
        </Text>
        <Text
          fontSize={15}
          lineHeight="20px"
          fontWeight={tone === ALSO ? "400" : "700"}
          color="text"
        >
          {names}
        </Text>
      </YStack>
    </XStack>
  );
}

/**
 * The knight on the quest screen, front and back: each piece of armour is one of the six muscle
 * groups, lit when a movement of the quest touches it. The names beside it carry the meaning, so
 * nothing rests on the tone alone.
 */
export function MuscleKnight({
  muscles,
  language,
}: {
  muscles: QuestMuscles;
  language: AppLanguage;
}) {
  const { t } = useTranslation();
  const { fontScale } = useWindowDimensions();
  const names = (codes: readonly MuscleCode[]) =>
    codes.map((code) => MUSCLE_LABELS[code][language]).join(", ");
  const kicker = {
    main: t("quests.muscles_main"),
    even: t("quests.muscles_even"),
    stretch: t("quests.muscles_stretch"),
  }[muscles.kind];
  const main = names(muscles.main);
  const also = names(muscles.also);

  return (
    <XStack
      testID="quest-muscles"
      gap="3"
      pt="2"
      items="center"
      // The names go under the figures rather than break a word: small phones, large text.
      flexWrap="wrap"
      accessible
      accessibilityLabel={[`${kicker}, ${main}`, also && `${t("quests.muscles_also")}, ${also}`]
        .filter(Boolean)
        .join(". ")}
    >
      <XStack gap="2">
        <Knight side="front" muscles={muscles} />
        <Knight side="back" muscles={muscles} />
      </XStack>
      <YStack flex={1} minW={SWATCH + LONGEST_NAME * fontScale} gap="2">
        <Line tone={muscles.kind === "stretch" ? STRETCH : MAIN} kicker={kicker} names={main} />
        {also ? <Line tone={ALSO} kicker={t("quests.muscles_also")} names={also} /> : null}
      </YStack>
    </XStack>
  );
}
