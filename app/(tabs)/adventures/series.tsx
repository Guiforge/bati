import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, type ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { XStack, YStack } from "tamagui";
import { GoalView } from "@/components/adventures/GoalView";
import { seriesOf } from "@/components/adventures/galleryRules";
import { ChapterCard } from "@/components/adventures/seriesParts";
import { dragCancelsPress } from "@/components/common/dragCancelsPress";
import { ScreenBackButton } from "@/components/common/ScreenBackButton";
import { Text } from "@/components/common/Text";
import { GOAL_STEPS } from "@/constants/goals";
import { type Adventure, listAdventures } from "@/db";
import { listChapters } from "@/db/chapters";
import { useReminderPace } from "@/hooks/useReminderPace";
import { reportError } from "@/src/reportError";
import { useSettingsStore } from "@/stores/settings";

/** One goal: its road when it has milestones, else its chapters in order. None is locked. */
export default function SeriesScreen() {
  const { theme } = useLocalSearchParams<{ theme: string }>();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const pace = useReminderPace();
  const language = useSettingsStore((s) => s.language);
  const [steps, setSteps] = useState<Adventure[]>([]);
  const scroll = useRef<ScrollViewInstance>(null);

  useEffect(() => {
    Promise.all([listAdventures(), listChapters()])
      .then(([adventures, chapters]) =>
        setSteps(seriesOf(adventures, chapters).find((s) => s.theme === theme)?.steps ?? []),
      )
      .catch((e: unknown) => reportError("adventures.series", e));
  }, [theme]);

  return (
    <YStack flex={1} bg="background" {...dragCancelsPress}>
      <XStack pt={insets.top + 12} px="4" pb="3" gap="2" items="center">
        <ScreenBackButton />
        <Text
          flex={1}
          accessibilityRole="header"
          fontFamily="heading"
          fontWeight="700"
          fontSize={24}
          color="text"
        >
          {t(`adventures.series_${theme}`)}
        </Text>
      </XStack>
      <ScrollView
        ref={scroll}
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: insets.bottom + 30,
          gap: 16,
        }}
      >
        {steps.length > 0 && theme in GOAL_STEPS ? (
          <GoalView
            theme={theme}
            adventures={steps}
            toTop={() => scroll.current?.scrollTo({ y: 0, animated: false })}
          />
        ) : (
          steps.map((a, i) => (
            <ChapterCard
              key={a.id}
              adventure={a}
              number={i + 1}
              pace={pace}
              language={language}
              onPress={() => router.push(`/adventures/${a.id}` as never)}
            />
          ))
        )}
      </ScrollView>
    </YStack>
  );
}
