import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { XStack, YStack } from "tamagui";
import { AppButton } from "@/components/common/AppButton";
import { AppText } from "@/components/common/AppText";
import { ProgressBar } from "@/components/common/ProgressBar";
import { Recitatif } from "@/components/common/Recitatif";
import { Info, Play, Sparkles, Target } from "@/components/icons";
import {
  ADVENTURE_ASSETS,
  type ArtSource,
  getAdventureAsset,
  getQuestAsset,
} from "@/constants/assetMap";
import { fade, rawColors } from "@/constants/rawColors";
import { reportError } from "@/src/reportError";
import { OathStrip } from "./OathStrip";
import { RestNote } from "./RestNote";
import { type SmartActionConfig, useSmartAction } from "./useSmartAction";
import { useStartQuest } from "./useStartQuest";

// The floor under which a scene stops being one. At 360x640 the strip, the quick actions and the
// tab bar leave it about 390, and a recovery card above it can take much of that: below this the
// column scrolls rather than crushing the title into the button. What it has to hold: the
// title's récitatif and kicker column over the art (they no longer take flow height), meta, reason, a 56 button, the rest line, the oath strip, and some art above them.
const STAGE_MIN_HEIGHT = 320;

/** The stage is always a scene. With nothing running, the on-ramp route's art stands in. */
function resolveCover(config: SmartActionConfig | null): ArtSource {
  const path = config?.scene?.imagePath;
  if (!path) return ADVENTURE_ASSETS.squire_path;
  return config?.variant === "quest" ? getQuestAsset(path) : getAdventureAsset(path);
}

function TonightNote({ text }: { text: string | undefined }) {
  if (!text) return null;
  return (
    <AppText testID="home-tonight" fontSize={12} color="textSecondary">
      {text}
    </AppText>
  );
}

/**
 * The one thing Home asks the hero to do tonight, shown as the thing itself.
 *
 * The scene names what the button starts, and the button starts it: a quest is one tap from Home
 * to its countdown, and the quest screen is behind Details for the hero who wants to look first.
 * An adventure, the gallery, and a quest that reads the position still only navigate, because each
 * has something to say on its own screen before a session can honestly begin.
 *
 * A card inset to the quick actions' edge rather than full bleed: the scene still takes every
 * spare dp of height, and the margin is what lets it read as one thing you can pick up.
 */
/** What stands under the title when the offer brings no sentence: nothing once the day is done. */
function fallbackSubtitle(done: boolean, t: ReturnType<typeof useTranslation>["t"]): string {
  return done ? "" : t("home.start_journey");
}

/** The stage's one action: the filled button, or a text link once the day is done. */
function StageAction({
  done,
  quiet,
  starts,
  label,
  onPress,
}: {
  done: boolean;
  /** Today's session is behind the hero: the button stays, without asking. */
  quiet: boolean;
  /** The button starts a session at once, like the tiles below that wear the same triangle. */
  starts: boolean;
  label: string;
  onPress: () => void;
}) {
  if (done) {
    return (
      <XStack
        testID="home-pick-quest"
        minH={48}
        items="center"
        opacity="press:0.7"
        onPress={onPress}
        accessibilityRole="button"
      >
        <AppText fontSize={14} fontWeight="700" color="primaryText">
          {label}
        </AppText>
      </XStack>
    );
  }
  return (
    // The one filled button on the screen
    <AppButton
      testID="home-start-session"
      fullWidth={false}
      flex={1}
      height={56}
      variant={quiet ? "outline" : "primary"}
      icon={starts ? <Play size={16} color="onPrimary" /> : undefined}
      onPress={onPress}
    >
      {label}
    </AppButton>
  );
}

function StageOath({ oathStrip }: { oathStrip: boolean | null }) {
  return oathStrip === null ? <YStack minH={44} /> : <OathStrip swornOnly={!oathStrip} />;
}

/**
 * `oathStrip` is the journal's answer (`db/disclosure.ts`): from the third session the strip also
 * invites to swear, before that it shows only an oath already sworn. Null while it is read: the
 * strip's height is held, nothing is asserted.
 */
export function HomeStage({ oathStrip }: { oathStrip: boolean | null }) {
  const router = useRouter();
  const { t } = useTranslation();
  const { config, isLoading } = useSmartAction();
  const startQuest = useStartQuest();
  const [titleHeight, setTitleHeight] = useState(0);

  if (isLoading) {
    // Reserve the stage so the frame doesn't jump when the scene lands.
    return <YStack flex={1} minH={STAGE_MIN_HEIGHT} mx="4" mt="3" rounded={16} bg="surface" />;
  }

  const effectiveConfig: SmartActionConfig = config ?? {
    label: t("home.start_adventure"),
    subtext: t("home.no_active_adventure"),
    onPress: () => router.push("/adventures"),
    variant: "gallery",
    scene: null,
    startQuestId: null,
  };

  const { scene, startQuestId } = effectiveConfig;
  const title = scene?.title ?? t("home.start_journey");
  // The evening of a session (audit 2026-10-11, F5): nothing is asked, so no fallback sentence
  // and no filled button.
  const done = effectiveConfig.variant === "done";
  const subtitle = effectiveConfig.subtext || fallbackSubtitle(done, t);
  const label = effectiveConfig.label || t("home.play");
  const handlePress =
    startQuestId === null
      ? effectiveConfig.onPress
      : () => {
          startQuest(startQuestId).catch((error) => reportError("home.startQuest", error));
        };
  const progress = scene?.progress ?? null;
  const stepProgress = progress && progress.total > 0 ? (progress.done / progress.total) * 100 : 0;

  return (
    <YStack
      flex={1}
      minH={STAGE_MIN_HEIGHT}
      mx="4"
      mt="3"
      rounded="3"
      borderWidth={1.5}
      borderColor="borderStrong"
      overflow="hidden"
    >
      {/* Anchored to the bottom and 18% taller than the stage, so the top 15% of the art sits
          above it: 37 of the 45 covers have a near-black band baked into their top edge, which a
          156 dp crop never reached and a full-height scene shows as a hard line under the strip.
          The bottom bands go under the gradient's solid ground on their own.
          ponytail: one overscan for every cover; forge_dragon_blade's 21% band still shows a
          sliver. Re-crop that asset if it is ever the one on stage. */}
      <Image
        source={resolveCover(config)}
        style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "118%" }}
        contentFit="cover"
        transition={200}
      />
      {/* bgDark (the ink) as rgba: LinearGradient takes plain colors, not tokens. A touch of
          dark under the strip's edge, the art clear, then solid ground under the words. */}
      <LinearGradient
        colors={[
          fade(rawColors.bgDark, 0.25),
          fade(rawColors.bgDark, 0),
          fade(rawColors.bgDark, 0.78),
          rawColors.bgDark,
        ]}
        locations={[0, 0.2, 0.62, 1]}
        style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }}
      />

      <YStack flex={1}>
        {/* The picture and its title are a door too: they open where the scene leads, the
            adventure or the quest screen, and never the session, so a thumb resting on the art
            cannot start a workout. The buttons and the oath below keep their own taps. */}
        {/* Grows, never shrinks under its lines, and starts below the title painted over it: with
            flex={1} a notice and a rest line at 130% pushed the meta line up under the title. */}
        <YStack
          grow={1}
          pt={titleHeight}
          justify="flex-end"
          opacity="press:0.85"
          onPress={effectiveConfig.onPress}
          accessibilityRole="button"
          accessibilityLabel={title}
        >
          <YStack px="4" gap="1-5">
            {/* What the session is made of, then why it is the one being offered. */}
            {scene?.meta ? (
              <AppText fontSize={12} color="text">
                {scene.meta}
              </AppText>
            ) : null}

            {progress ? (
              // One count, not two: the sentence carries both numbers and says which is which,
              // the bar shows how much of it is behind them. Gold, because a step walked is
              // progression.
              <YStack gap="2">
                <AppText fontSize={12} fontWeight="700" color="text">
                  {subtitle}
                </AppText>
                <ProgressBar progress={stepProgress} height={4} color="resourceGold" />
              </YStack>
            ) : subtitle ? (
              // The reason is advice, not progression, so it is grey with a target, never gold:
              // the strongest colour on the screen used to go to its least actionable sentence.
              <XStack gap="1-5" items="flex-start">
                <YStack pt={2}>
                  <Target size={13} color="primaryText" />
                </YStack>
                <AppText flex={1} fontSize={12} lineHeight="17px" color="text">
                  {subtitle}
                </AppText>
              </XStack>
            ) : null}

            {/* The same number as the set's "to beat" and the wall's target. One line, so the
                stage's height budget (`STAGE_MIN_HEIGHT`) is not touched. */}
            <TonightNote text={scene?.tonight} />
          </YStack>
        </YStack>

        <XStack px="4" pt="4" gap="2-5" items="center">
          <StageAction
            done={done}
            quiet={effectiveConfig.rest !== undefined}
            starts={startQuestId !== null}
            label={label}
            onPress={handlePress}
          />
          {startQuestId === null ? null : (
            <YStack
              testID="home-quest-details"
              width={56}
              height={56}
              rounded="3"
              borderWidth={1}
              borderColor="glassBorder"
              bg="glassBg"
              items="center"
              justify="center"
              gap={2}
              opacity="press:0.8"
              onPress={effectiveConfig.onPress}
              accessibilityRole="button"
              accessibilityLabel={t("home.see_quest")}
            >
              <Info size={18} color="primaryText" />
              <AppText variant="label" fontSize={10} fontWeight="700" color="primaryText">
                {t("home.details")}
              </AppText>
            </YStack>
          )}
        </XStack>

        {/* Advice, never a gate: the button above still offers a session */}
        <RestNote today={effectiveConfig.rest} />

        <YStack mt="3">
          <StageOath oathStrip={oathStrip} />
        </YStack>
      </YStack>

      {/* Why this scene, when it is not the usual one: a first day, an adventure under way. Last,
          so it paints over the art, and deaf to touch, so a tap on it lands on the scene. */}
      {/* One column for the kicker and the title's récitatif, so they stack and cannot overlap. */}
      <YStack
        position="absolute"
        t="3"
        l="4"
        r="4"
        gap="2"
        pointerEvents="none"
        onLayout={(e) => setTitleHeight(e.nativeEvent.layout.y + e.nativeEvent.layout.height + 8)}
      >
        {scene?.kicker ? (
          <XStack
            self="flex-start"
            height={26}
            px="2-5"
            gap="1-5"
            items="center"
            rounded={13}
            bg="glassBg"
            borderWidth={1}
            borderColor="glassBorder"
          >
            <Sparkles size={11} color="primaryText" />
            <AppText
              variant="label"
              fontSize={10}
              fontWeight="700"
              letterSpacing={1.2}
              color="text"
              numberOfLines={1}
              shrink={1}
            >
              {scene.kicker.toUpperCase()}
            </AppText>
          </XStack>
        ) : null}
        {/* The stage button already carries the title as its label: hide this copy from readers. */}
        <YStack accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Recitatif numberOfLines={2}>{title}</Recitatif>
        </YStack>
      </YStack>
    </YStack>
  );
}
