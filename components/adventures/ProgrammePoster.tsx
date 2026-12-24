import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, useWindowDimensions } from "react-native";
import { XStack, YStack } from "tamagui";
import { BossMedallion } from "@/components/adventures/BossMedallion";
import { starsFor } from "@/components/adventures/replayStars";
import { Text } from "@/components/common/Text";
import { COVERS, posterTextOnArt } from "@/constants/adventureShelves";
import type { ArtSource } from "@/constants/assetMap";
import { fade, rawColors } from "@/constants/rawColors";

const FILL = { width: "100%", height: "100%" } as const;
const ART_RATIO = { aspectRatio: 700 / 470 } as const;
/** The dark corner behind the words, from the top left towards the middle of the painting. */
const VEIL = [
  fade(rawColors.bgDark, 0.88),
  fade(rawColors.bgDark, 0.7),
  rawColors.bgDarkClear,
] as const;
const VEIL_STOPS = [0, 0.4, 0.75] as const;
const SHADOW = {
  textShadowColor: rawColors.bgDark,
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 4,
} as const;

function Words({
  title,
  headline,
  unit,
  subline,
  onArt,
}: {
  title: string | null;
  headline: string | null;
  /** "weeks", small beside its figure. */
  unit: string | null;
  subline: string | null;
  onArt: boolean;
}) {
  const style = onArt ? SHADOW : undefined;
  return (
    <YStack
      {...(onArt
        ? { position: "absolute", t: "2", l: "3", width: 170 }
        : { px: "4", pt: "3", self: "stretch" })}
    >
      {title ? (
        <YStack testID="adventure-card-title">
          <Text
            accessibilityRole="header"
            fontFamily="heading"
            fontWeight="700"
            fontSize={onArt ? 18 : 22}
            color="text"
            style={style}
          >
            {title}
          </Text>
        </YStack>
      ) : null}
      {headline ? (
        <XStack items="flex-end" flexWrap="wrap" columnGap="1-5">
          <Text
            testID="adventure-card-headline"
            fontFamily="heading"
            fontWeight="700"
            fontSize={unit ? 40 : headline.length > 12 ? 26 : 36}
            color="text"
            style={style}
          >
            {headline}
          </Text>
          {unit ? (
            <Text
              fontFamily="heading"
              fontWeight="700"
              fontSize={18}
              color="text"
              pb="1-5"
              style={style}
            >
              {unit}
            </Text>
          ) : null}
        </XStack>
      ) : null}
      {subline ? (
        <Text fontSize={16} color="text" style={style}>
          {subline}
        </Text>
      ) : null}
    </YStack>
  );
}

/** One continuous bar, gold for the sessions walked. */
function Bar({ done, total, label }: { done: number; total: number; label: string }) {
  return (
    <XStack
      testID="adventure-progress"
      height={8}
      rounded={4}
      overflow="hidden"
      bg="surface2"
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
    >
      <YStack flex={done} bg="resourceGold" />
      <YStack flex={Math.max(total - done, 0)} />
    </XStack>
  );
}

/** The painting, the words on its calm corner when there is one, the replay stars. */
function Art({
  enTitle,
  cover,
  words,
  finishedCount,
}: {
  enTitle: string;
  cover: ArtSource;
  /** Null when they sit under the painting. */
  words: ReactNode;
  finishedCount: number;
}) {
  const { t } = useTranslation();
  const frame = COVERS[enTitle]?.frame;
  const stars = starsFor(finishedCount);
  return (
    <YStack style={ART_RATIO} overflow="hidden" bg="background">
      <Image
        source={cover}
        recyclingKey={enTitle}
        style={frame ? { position: "absolute", ...frame } : FILL}
        contentFit="cover"
        contentPosition={frame ? "top" : "center"}
        accessible={false}
      />
      {words ? (
        <>
          <LinearGradient
            colors={VEIL}
            locations={VEIL_STOPS}
            start={{ x: 0, y: 0 }}
            end={{ x: 0.8, y: 0.8 }}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
          {words}
        </>
      ) : null}
      {stars ? (
        <XStack position="absolute" t="3" r="3" bg="bgDark" rounded="2" px="2" py="1">
          <Text
            fontSize={14}
            fontWeight="700"
            color="resourceGold"
            accessibilityLabel={t("adventures.completed_times", { count: finishedCount })}
          >
            {stars}
          </Text>
        </XStack>
      ) : null}
    </YStack>
  );
}

/** "Chapter 1 of 2 · Boss to beat", the bar, and the monster at its end. */
function Road({
  chapterLabel,
  boss,
  progress,
}: {
  chapterLabel: string | null;
  boss: ArtSource | null;
  progress: { done: number; total: number } | null;
}) {
  const { t } = useTranslation();
  if (!(progress || chapterLabel || boss)) return null;
  return (
    <XStack items="center" gap="3" px="4" pt="3">
      <YStack flex={1} gap="2">
        <XStack flexWrap="wrap" columnGap="1">
          {chapterLabel ? (
            <Text testID="adventure-chapter-number" fontSize={12} color="textSecondary">
              {chapterLabel}
            </Text>
          ) : null}
          {boss ? (
            <Text fontSize={12} color="textSecondary">
              {chapterLabel ? "· " : ""}
              {t("adventures.boss_to_beat")}
            </Text>
          ) : null}
        </XStack>
        {progress ? (
          <Bar
            done={progress.done}
            total={progress.total}
            label={t("adventures.step_progress", {
              current: Math.min(progress.done + 1, progress.total),
              total: progress.total,
            })}
          />
        ) : null}
      </YStack>
      {boss ? <BossMedallion art={boss} /> : null}
    </XStack>
  );
}

/**
 * The big card of a programme, on the gallery and at the head of its page: the painting, where the
 * hero is, the bar with the monster at its end. Buttons are the caller's, under it: a button inside
 * a pressable card swallows the card's tap on Android.
 */
export function ProgrammePoster({
  enTitle,
  cover,
  title,
  headline,
  unit = null,
  subline,
  finishedCount = 0,
  chapterLabel,
  boss,
  progress,
  onPress,
}: {
  enTitle: string;
  cover: ArtSource | null;
  /** Null where the page names it itself. */
  title: string | null;
  headline: string | null;
  unit?: string | null;
  subline: string | null;
  finishedCount?: number;
  chapterLabel: string | null;
  boss: ArtSource | null;
  progress: { done: number; total: number } | null;
  onPress?: () => void;
}) {
  const { width, fontScale } = useWindowDimensions();
  const onArt = cover !== null && posterTextOnArt(enTitle, width, fontScale);
  const words = (
    <Words title={title} headline={headline} unit={unit} subline={subline} onArt={onArt} />
  );
  const below = onArt ? null : words;

  return (
    <YStack
      testID="adventure-poster-open"
      opacity={onPress ? "press:0.92" : undefined}
      onPress={onPress}
      accessibilityRole={onPress ? "button" : undefined}
    >
      {/* A hero's adventure without a cover has no painting to hold a place for. */}
      {cover ? (
        <Art
          enTitle={enTitle}
          cover={cover}
          words={onArt ? words : null}
          finishedCount={finishedCount}
        />
      ) : null}
      {below}
      <Road chapterLabel={chapterLabel} boss={boss} progress={progress} />
    </YStack>
  );
}
