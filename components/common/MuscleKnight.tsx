import { useTranslation } from "react-i18next";
import { useWindowDimensions } from "react-native";
import Svg, { Path } from "react-native-svg";
import { XStack, YStack } from "tamagui";
import { Text } from "@/components/common/Text";
import { KNIGHT, type KnightPlate } from "@/constants/knightFigure";
import { rawColors } from "@/constants/rawColors";
import type { Exercise } from "@/db/exercises";
import { muscleNames } from "@/db/labels";
import { type QuestMuscles, questMuscles } from "@/db/questMuscles";
import type { MuscleCode } from "@/db/schema";
import type { AppLanguage } from "@/src/i18n/deviceLanguage";

const WIDTH = 68;
/** The figure's own units: `y` and height of what is drawn, 192 wide (scripts/knight-figure.py). */
const CROPS = {
  whole: [0, 396],
  /** Helmet to gauntlets, for a movement that leaves the legs alone. */
  top: [0, 258],
  /** Hips to feet. */
  legs: [205, 191],
} as const;
type Crop = keyof typeof CROPS;
/** What the longest name takes ("Abdominales", 102 dp at 15), and the swatch beside it. */
const LONGEST_NAME = 105;
const SWATCH = 18;
/** Ink between two plates, in figure units: about 0.9 dp once drawn. */
const INK = 2.6;

type Tone = { lit: string; shade: string; line: string; dash?: number[] };
type ToneKey = "off" | "missing" | "stretch" | "also" | "worn" | "main";

/** In drawing order: a plate's line overlaps its neighbour's, and the lit ones go on top. */
const TONES: Record<ToneKey, Tone> = {
  off: { lit: rawColors.ink800, shade: rawColors.surface2, line: rawColors.bgDark },
  /** A plate the hero has yet to earn: a dashed hole in the armour. */
  missing: {
    lit: rawColors.bgDark,
    shade: rawColors.bgDark,
    line: rawColors.textSecondary,
    dash: [7, 5],
  },
  /** A stretched muscle is outlined, not filled: nothing is being forged. */
  stretch: { lit: rawColors.ink800, shade: rawColors.surface2, line: rawColors.text },
  also: { lit: rawColors.knightAlso, shade: rawColors.knightAlsoShade, line: rawColors.bgDark },
  /** Worked, but not the most: also a plate that is simply forged. */
  worn: { lit: rawColors.text, shade: rawColors.knightWornShade, line: rawColors.bgDark },
  main: { lit: rawColors.knightMain, shade: rawColors.knightMainShade, line: rawColors.bgDark },
};
const DRAWN = Object.keys(TONES) as ToneKey[];

/** Which groups take which tone; a group named nowhere stays dark. */
type Armour = Partial<Record<Exclude<ToneKey, "off">, readonly MuscleCode[]>>;

function Knight({ side, armour, crop }: { side: keyof typeof KNIGHT; armour: Armour; crop: Crop }) {
  const [top, tall] = CROPS[crop];
  const { outline, slit, plates } = KNIGHT[side];
  const toneOf = (code: MuscleCode | "none") =>
    DRAWN.find((key) => key !== "off" && code !== "none" && armour[key]?.includes(code)) ?? "off";
  const all = Object.entries(plates) as [MuscleCode | "none", KnightPlate][];
  // One path per tone rather than one per plate.
  const layers = DRAWN.map((key) => ({
    key,
    of: all.filter(([code]) => toneOf(code) === key).map(([, plate]) => plate),
  })).filter((layer) => layer.of.length > 0);

  return (
    <Svg width={WIDTH} height={(WIDTH * tall) / 192} viewBox={`4 ${top} 192 ${tall}`}>
      <Path d={outline} fill={rawColors.muted} />
      {layers.flatMap(({ key, of }) => {
        const tone = TONES[key];
        const plate = of.map((p) => p.plate).join("");
        return [
          <Path key={key} d={plate} fill={tone.shade} />,
          <Path key={`${key}-lit`} d={of.map((p) => p.lit).join("")} fill={tone.lit} />,
          <Path
            key={`${key}-ink`}
            d={plate}
            fill="none"
            stroke={tone.line}
            strokeWidth={INK}
            strokeDasharray={tone.dash}
            strokeLinejoin="round"
          />,
        ];
      })}
      <Path d={slit} fill={rawColors.bgDark} />
    </Svg>
  );
}

/** The two figures alone, for a card that says the muscles some other way: silent to a reader. */
export function KnightPair({ armour, crop = "whole" }: { armour: Armour; crop?: Crop }) {
  return (
    <XStack gap="2" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Knight side="front" armour={armour} crop={crop} />
      <Knight side="back" armour={armour} crop={crop} />
    </XStack>
  );
}

type Font = "body" | "nocturne";

/** The square that names a tone in a legend. */
export function KnightSwatch({ tone }: { tone: Exclude<ToneKey, "off"> }) {
  const { lit, line, dash } = TONES[tone];
  const outlined = tone === "stretch" || tone === "missing";
  return (
    <YStack
      width={11}
      height={11}
      mt={4}
      rounded="1"
      borderWidth={outlined ? (dash ? 1 : 2) : 0}
      borderStyle={dash ? "dashed" : "solid"}
      style={{ backgroundColor: lit, borderColor: line }}
    />
  );
}

function Line({ tone, kicker, names, font }: KnightLine & { font: Font }) {
  const bold = font === "body" ? "700" : "500";
  return (
    <XStack gap="2" items="flex-start">
      <KnightSwatch tone={tone} />
      <YStack flex={1}>
        <Text fontFamily={font} fontSize={13} color="textSecondary">
          {kicker}
        </Text>
        <Text
          fontFamily={font}
          fontSize={15}
          lineHeight="20px"
          fontWeight={tone === "also" || tone === "missing" ? "400" : bold}
          color="text"
        >
          {names}
        </Text>
      </YStack>
    </XStack>
  );
}

type KnightLine = { tone: Exclude<ToneKey, "off">; kicker: string; names: string };

/** The knight and the names of what is lit. The names carry the meaning, never the tone alone. */
export function KnightLegend({
  armour,
  lines,
  font = "body",
  crop,
  testID,
}: {
  armour: Armour;
  lines: readonly KnightLine[];
  /** `nocturne` on the Journal's pages, which are set in it. */
  font?: Font;
  crop?: Crop;
  testID: string;
}) {
  const { fontScale } = useWindowDimensions();
  return (
    <XStack
      testID={testID}
      gap="3"
      pt="2"
      items="center"
      // The names go under the figures rather than break a word: small phones, large text.
      flexWrap="wrap"
      accessible
      accessibilityLabel={lines.map(({ kicker, names }) => `${kicker}, ${names}`).join(". ")}
    >
      <KnightPair armour={armour} crop={crop} />
      <YStack flex={1} minW={SWATCH + LONGEST_NAME * fontScale} gap="2">
        {lines.map((line) => (
          <Line key={line.tone} {...line} font={font} />
        ))}
      </YStack>
    </XStack>
  );
}

/**
 * What a quest works, or what a finished session did: each piece of armour is one of the six
 * muscle groups, lit when a movement touches it.
 */
export function MuscleKnight({
  muscles,
  language,
  font,
}: {
  muscles: QuestMuscles;
  language: AppLanguage;
  font?: Font;
}) {
  const { t } = useTranslation();
  const { kind, main, also } = muscles;
  const kicker = {
    main: t("quests.muscles_main"),
    even: t("quests.muscles_even"),
    stretch: t("quests.muscles_stretch"),
  }[kind];
  const tone = kind === "stretch" ? "stretch" : "main";
  const lines: KnightLine[] = [{ tone, kicker, names: muscleNames(main, language) }];
  if (also.length > 0) {
    lines.push({
      tone: "also",
      kicker: t("quests.muscles_also"),
      names: muscleNames(also, language),
    });
  }
  return (
    <KnightLegend
      testID="quest-muscles"
      armour={{ [tone]: main, also }}
      lines={lines}
      font={font}
    />
  );
}

/** What one movement works, on the half of the knight that shows it. */
export function ExerciseKnight({
  exercise,
  language,
}: {
  exercise: Pick<Exercise, "muscles" | "pattern">;
  language: AppLanguage;
}) {
  const { t } = useTranslation();
  const muscles = questMuscles([{ exercise }]);
  if (!muscles) return null;
  const stretch = muscles.kind === "stretch";
  const tone = stretch ? "stretch" : "main";
  const legs = muscles.main.includes("legs");
  return (
    <KnightLegend
      testID="exercise-muscles"
      armour={{ [tone]: muscles.main }}
      lines={[
        {
          tone,
          kicker: stretch ? t("quests.muscles_stretch") : t("exercises.muscles"),
          names: muscleNames(muscles.main, language),
        },
      ]}
      crop={!legs ? "top" : muscles.main.length === 1 ? "legs" : "whole"}
    />
  );
}
