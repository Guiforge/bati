import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { TextInput, useWindowDimensions } from "react-native";
import { getTokens, useTheme, XStack, YStack } from "tamagui";
import { AppButton } from "@/components/common/AppButton";
import { Paragraph } from "@/components/common/Paragraph";
import { Text } from "@/components/common/Text";
import { useToast } from "@/components/common/Toast";
import { useKeyboardHeight } from "@/components/common/useKeyboardHeight";
import { getVillagerAsset } from "@/constants/assetMap";
import { CONTENT_MAX_WIDTH } from "@/constants/layout";
import { preferences, type TrainingLevel } from "@/db";
import { useHaptics } from "@/hooks/useHaptics";
import { reportError } from "@/src/reportError";
import { useUserStore, VILLAGE_NAME_MAX_LENGTH, VILLAGE_NAME_MIN_LENGTH } from "@/stores/user";
import { FirstSession } from "./FirstSession";

const STEPS = ["name", "rule", "level", "session"] as const;
type Step = (typeof STEPS)[number];

/** Two answers, because the app only does two things with one (see `startingDifficulty`). */
const LEVELS = [
  { id: "beginner", labelKey: "onboarding.level_beginner" },
  { id: "regular", labelKey: "onboarding.level_regular" },
] as const satisfies readonly { id: TrainingLevel; labelKey: string }[];

/** Under this window height the figure would leave the village no room: the panel speaks alone. */
const FIGURE_MIN_HEIGHT = 600;

/**
 * The first minutes, told in the village itself: the Sage stands at the foot of the map and says
 * one thing at a time. The village's name, the one rule of the game, then where the hero starts
 * from, and last a real session to begin. The dock comes when he is done (`useUserStore.tour`); the tabs stay open to a hero who
 * would rather look around first.
 *
 * Every step is saved as it is answered, and the tour starts over if the app is killed in the
 * middle: nothing it asks is lost or asked wrong twice, the name comes back as it was typed.
 */
export function VillageTour({
  bottomInset,
  hidden,
}: {
  bottomInset: number;
  /** A building's panel is up: the Sage steps aside, and is where he was when it closes. */
  hidden: boolean;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const { height } = useWindowDimensions();
  const { selection, success } = useHaptics();
  const { showError } = useToast();
  const keyboard = useKeyboardHeight();
  const villageName = useUserStore((s) => s.villageName);
  const setVillageName = useUserStore((s) => s.setVillageName);
  const endTour = useUserStore((s) => s.endTour);

  const [step, setStep] = useState<Step>("name");
  const [name, setName] = useState(villageName);
  const trimmed = name.trim();
  const named = trimmed.length >= VILLAGE_NAME_MIN_LENGTH;

  const failed = (context: string) => (error: unknown) => {
    reportError(context, error);
    showError(t("onboarding.save_error"));
  };

  const saveName = (next: Step) => {
    if (!named) return;
    selection();
    setVillageName(trimmed)
      .then(() => setStep(next))
      .catch(failed("onboarding.villageName"));
  };

  const saveLevel = (level: TrainingLevel) => {
    success();
    // The answer first: the session shown next is chosen with it.
    preferences
      .setTrainingLevel(level)
      .then(() => setStep("session"))
      .catch(failed("onboarding.level"));
  };

  // Straight to the last question: it holds the safety line, which nobody should miss, and sets how
  // hard the first session is. Skipped there or after, the tour is over.
  const skip = () => {
    if (step === "level" || step === "session") endTour().catch(failed("onboarding.finish"));
    else if (step === "name" && named) saveName("level");
    else setStep("level");
  };

  return (
    <YStack
      testID="village-tour"
      position="absolute"
      l={0}
      r={0}
      b={Math.max(0, keyboard - bottomInset)}
      items="center"
      opacity={hidden ? 0 : 1}
      pointerEvents={hidden ? "none" : "box-none"}
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? "no-hide-descendants" : "auto"}
    >
      <YStack width="100%" maxW={CONTENT_MAX_WIDTH} px="3" pb="3" pointerEvents="box-none">
        {height >= FIGURE_MIN_HEIGHT && keyboard === 0 ? (
          <Image
            source={getVillagerAsset("sage", step === "rule" ? "cheer" : "talk")}
            // His feet go behind the panel, so he stands in the village and not on a box.
            style={{ width: 135, height: 180, marginBottom: -28, marginLeft: 8 }}
            contentFit="contain"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          />
        ) : null}
        <YStack bg="parchment" rounded="3" p="4" gap="3">
          <TourHead step={step} onSkip={skip} />
          <YStack gap={2} accessible accessibilityLiveRegion="polite">
            <Text fontSize={12} fontWeight="700" color="ink800">
              {t("villagers.names.sage")}
            </Text>
            <Paragraph testID="tour-line" color="bgDark" fontSize={17} lineHeight="24px">
              {t(`onboarding.tour_${step}`)}
            </Paragraph>
          </YStack>

          {step === "name" ? (
            <>
              <TextInput
                testID="onboarding-village-name"
                value={name}
                onChangeText={(text) => setName(text.slice(0, VILLAGE_NAME_MAX_LENGTH))}
                // Typing replaces the drawn name instead of adding to it.
                selectTextOnFocus
                placeholder={t("onboarding.village_name_placeholder")}
                placeholderTextColor={theme.ink800?.val}
                accessibilityLabel={t("onboarding.village_name_placeholder")}
                maxLength={VILLAGE_NAME_MAX_LENGTH}
                returnKeyType="done"
                onSubmitEditing={() => saveName("rule")}
                style={{
                  minHeight: 52,
                  paddingHorizontal: 14,
                  borderRadius: getTokens().radius["3"].val,
                  borderWidth: 1.5,
                  borderColor: theme.ink800?.val,
                  color: theme.bgDark?.val,
                  fontFamily: "Alegreya_700Bold",
                  fontSize: 22,
                }}
              />
              <AppButton
                testID="onboarding-village-continue"
                onPress={() => saveName("rule")}
                disabled={!named}
              >
                {t("onboarding.next")}
              </AppButton>
            </>
          ) : null}

          {step === "rule" ? (
            <AppButton
              testID="onboarding-rule-continue"
              onPress={() => {
                selection();
                setStep("level");
              }}
            >
              {t("onboarding.tour_rule_cta")}
            </AppButton>
          ) : null}

          {step === "level" ? (
            <YStack gap="2">
              {LEVELS.map(({ id, labelKey }) => (
                <AppButton
                  key={id}
                  testID={`onboarding-level-${id}`}
                  // Two answers of equal weight: neither is the recommended one.
                  variant="outline"
                  onPress={() => saveLevel(id)}
                >
                  {t(labelKey)}
                </AppButton>
              ))}
              {/* The box holds the target's height: on Android an underlined Text with a minimum
                  height draws its line through the words. */}
              <YStack
                testID="onboarding-safety-line"
                accessible
                minH={48}
                justify="center"
                onPress={() => router.push("/safety" as never)}
                accessibilityRole="button"
              >
                <Text color="ink800" fontSize={12} lineHeight="16px" textDecorationLine="underline">
                  {t("onboarding.safety_line")}
                </Text>
              </YStack>
            </YStack>
          ) : null}

          {step === "session" ? <FirstSession onLeave={endTour} /> : null}
        </YStack>
      </YStack>
    </YStack>
  );
}

/** How long it is, and the way out, on every step: a hero who wants to move, moves. */
function TourHead({ step, onSkip }: { step: Step; onSkip: () => void }) {
  const { t } = useTranslation();
  return (
    <XStack items="center" justify="space-between" mt={-8} mb={-12}>
      <XStack
        testID="tour-progress"
        gap={6}
        accessible
        accessibilityLabel={t("onboarding.tour_progress", {
          current: STEPS.indexOf(step) + 1,
          total: STEPS.length,
        })}
      >
        {STEPS.map((id) => (
          <YStack
            key={id}
            width={id === step ? 18 : 6}
            height={6}
            rounded={3}
            bg="ink800"
            opacity={id === step ? 1 : 0.35}
          />
        ))}
      </XStack>
      <YStack
        testID="onboarding-tour-skip"
        accessible
        minH={48}
        minW={48}
        items="flex-end"
        justify="center"
        onPress={onSkip}
        accessibilityRole="button"
        accessibilityLabel={t("onboarding.skip")}
      >
        <Text color="ink800" fontSize={14} fontWeight="700">
          {t("onboarding.skip")}
        </Text>
      </YStack>
    </XStack>
  );
}
