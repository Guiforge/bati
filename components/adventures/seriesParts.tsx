import { Image } from "expo-image";
import { useTranslation } from "react-i18next";
import { XStack, YStack } from "tamagui";
import { coverOf, leadOf, weeksOf } from "@/components/adventures/adventureWords";
import { BossMedallion } from "@/components/adventures/BossMedallion";
import { bossArt } from "@/components/adventures/bossOf";
import { Text } from "@/components/common/Text";
import { ChevronRight } from "@/components/icons";
import { COVERS } from "@/constants/adventureShelves";
import { GOAL_STEPS } from "@/constants/goals";
import type { Adventure } from "@/db";
import type { AppLanguage } from "@/stores/settings";

/** A painting that fills its box, framed on what the thumbnail frames. */
export function Painting({ adventure: a }: { adventure: Adventure }) {
  const cover = coverOf(a);
  return cover ? (
    <Image
      source={cover}
      recyclingKey={String(a.id)}
      style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
      contentFit="cover"
      contentPosition={COVERS[a.enTitle]?.thumb ?? "center"}
      accessible={false}
    />
  ) : null;
}

/** Two posters to a row, one goal each: the painting of the last chapter, where the road leads. */
export function GoalPosters({
  groups,
  pace,
  stacked,
  onOpen,
}: {
  groups: { theme: string; steps: Adventure[] }[];
  pace: number | null | undefined;
  stacked: boolean;
  onOpen: (theme: string, steps: Adventure[]) => void;
}) {
  const { t } = useTranslation();
  return (
    <XStack px="5" flexWrap="wrap" justify="space-between" rowGap="3">
      {groups.map(({ theme, steps }) => {
        const last = steps.at(-1);
        const name = t(`adventures.series_${theme}`);
        const facts = [
          GOAL_STEPS[theme]
            ? t("adventures.goal_steps", { count: GOAL_STEPS[theme].length })
            : t("adventures.chapters_count", { count: steps.length }),
          // The weeks of the programmes, beside the last milestone's picture, would promise it by then.
          GOAL_STEPS[theme] ? null : weeksOf(steps, pace, t),
        ].filter(Boolean);
        return (
          <YStack
            key={theme}
            testID="adventures-goal-poster"
            width={stacked ? "100%" : "48.3%"}
            rounded="4"
            overflow="hidden"
            bg="surface"
            opacity="press:0.92"
            accessibilityRole="button"
            accessibilityLabel={[name, ...facts].join(", ")}
            onPress={() => onOpen(theme, steps)}
          >
            <YStack height={150} bg="background">
              {last ? <Painting adventure={last} /> : null}
            </YStack>
            <YStack p="3" gap="1">
              <Text fontFamily="heading" fontWeight="700" fontSize={18} color="text">
                {name}
              </Text>
              {facts.map((fact) => (
                <Text key={fact} fontSize={13} color="textSecondary">
                  {fact}
                </Text>
              ))}
            </YStack>
          </YStack>
        );
      })}
    </XStack>
  );
}

/** A chapter on the page of its series: its painting, its goal, the boss at its end. */
export function ChapterCard({
  adventure: a,
  number,
  pace,
  language,
  onPress,
}: {
  adventure: Adventure;
  number: number;
  pace: number | null | undefined;
  language: AppLanguage;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const boss = bossArt(a);
  const lead = leadOf(a, language, t);
  const facts = [t("adventures.chapter_number", { number }), weeksOf([a], pace, t)]
    .filter(Boolean)
    .join(" · ");
  return (
    <YStack
      testID="adventures-chapter-card"
      rounded="4"
      overflow="hidden"
      bg="surface"
      opacity="press:0.92"
      accessibilityRole="button"
      accessibilityLabel={[lead, facts, boss ? t("adventures.boss_at_end") : null]
        .filter(Boolean)
        .join(", ")}
      onPress={onPress}
    >
      <YStack height={180} bg="background">
        <Painting adventure={a} />
      </YStack>
      <XStack p="4" gap="3" items="center">
        <YStack flex={1} gap="1">
          <Text fontSize={13} color="textSecondary">
            {facts}
          </Text>
          <Text fontFamily="heading" fontWeight="700" fontSize={22} color="text">
            {lead}
          </Text>
        </YStack>
        {boss ? <BossMedallion art={boss} size={72} /> : <ChevronRight size={20} color="text" />}
      </XStack>
    </YStack>
  );
}
