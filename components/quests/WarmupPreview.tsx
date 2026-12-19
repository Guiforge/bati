import { Image } from "expo-image";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { XStack, YStack } from "tamagui";
import { Card } from "@/components/common/Card";
import { Text } from "@/components/common/Text";
import { ChevronDown, ChevronUp, Flame } from "@/components/icons";
import { getExerciseThumb } from "@/constants/assetMap";
import { buildWarmup, PREP_SECONDS, secondsAhead, type WarmupQuest } from "@/constants/warmup";
import { formatDurationEstimate } from "@/db/estimate";
import { type Exercise, officialByName } from "@/db/exercises";
import { SECONDS_SUFFIX } from "@/db/targets";
import { localizedName } from "@/src/i18n/localized";
import { reportError } from "@/src/reportError";
import { loadWarmupContext } from "@/stores/session";
import { type AppLanguage, useSettingsStore } from "@/stores/settings";

/**
 * The warm-up this quest will play, readable before Start.
 *
 * "No details until I'm actually supposed to be doing them, there is no time to look them up
 * beforehand": the warm-up was the one part of a session nobody could see coming. `loadWarmup`
 * is the function `startSession` calls, on the same configured quest the Start button hands it,
 * so this is the list that plays and not a guess at it.
 *
 * Folded by default: it is the answer to a question some heroes have, not a step everyone takes.
 */
export function WarmupPreview({
  quest,
  catalogue,
  language,
}: {
  quest: WarmupQuest;
  catalogue: Exercise[];
  language: AppLanguage;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const prepMode = useSettingsStore((s) => s.prepMode);
  const transition = useSettingsStore((s) => s.warmupTransition);
  const [context, setContext] = useState<Awaited<ReturnType<typeof loadWarmupContext>> | null>(
    null,
  );
  const [open, setOpen] = useState(false);

  // On focus, and not once per `quest` object: the quest screen hands a freshly built one on
  // every level tap, every language change and the frame its catalogue lands, and each of those
  // was paying for three journal reads to redraw a list of four names. What the quest decides is
  // `buildWarmup`, which is pure and runs in the render below. Focus rather than mount because
  // each row opens its exercise, where the hero can set it aside: coming back must not still list it.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      loadWarmupContext()
        .then((next) => {
          if (!cancelled) setContext(next);
        })
        .catch((error) => {
          // The warm-up still plays; only the look ahead is lost.
          reportError("quest.warmupPreview", error);
        });
      return () => {
        cancelled = true;
      };
    }, []),
  );

  const steps =
    context === null || !context.enabled
      ? []
      : buildWarmup(quest, context.totalSessions, context.unavailable);

  // Off in Settings, or an outing: nothing will play, so nothing is announced.
  if (steps.length === 0) return null;

  // The waits that run on a clock: the first movement's, then a transition before each of the
  // others. A wait for GO is the hero's own time and is not announced.
  const [first, ...rest] = steps;
  const firstWait = prepMode === "timer" ? PREP_SECONDS : 0;
  const seconds =
    firstWait + (first?.seconds ?? 0) + secondsAhead(rest, transition, context?.totalSessions ?? 0);

  return (
    <Card testID="quest-warmup" gap="3">
      <XStack
        items="center"
        gap="3"
        opacity="press:0.8"
        onPress={() => setOpen(!open)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
      >
        <Flame size={20} color="resourceFire" />
        <Text flex={1} fontWeight="700" fontSize={16} color="text">
          {t("quests.warmup_section", {
            count: steps.length,
            duration: formatDurationEstimate(seconds, language),
          })}
        </Text>
        {open ? (
          <ChevronUp size={20} color="text" opacity={0.6} />
        ) : (
          <ChevronDown size={20} color="text" opacity={0.6} />
        )}
      </XStack>

      {open
        ? steps.map((step, i) => {
            // Seed rows only, the rule `WarmupView` resolves the same names by.
            const exercise = officialByName(catalogue, step.exerciseName);
            return (
              <XStack
                key={step.exerciseName}
                testID={`quest-warmup-step-${i}`}
                items="center"
                gap="3"
                opacity={exercise ? "press:0.8" : undefined}
                onPress={
                  exercise ? () => router.push(`/exercises/${exercise.id}` as never) : undefined
                }
                accessibilityRole={exercise ? "button" : undefined}
              >
                <YStack
                  width={42}
                  height={42}
                  bg="surface2"
                  rounded="3"
                  overflow="hidden"
                  borderWidth={1}
                  borderColor="borderStrong"
                >
                  {exercise ? (
                    <Image
                      source={getExerciseThumb(exercise.imagePath)}
                      style={{ width: "100%", height: "100%" }}
                      contentFit="cover"
                      transition={150}
                    />
                  ) : null}
                </YStack>
                <Text flex={1} fontSize={15} color="text" numberOfLines={1}>
                  {i + 1}. {exercise ? localizedName(exercise, language) : step.exerciseName}
                </Text>
                <Text fontSize={13} color="textSecondary">
                  {step.seconds}
                  {SECONDS_SUFFIX[language]}
                </Text>
              </XStack>
            );
          })
        : null}
    </Card>
  );
}
