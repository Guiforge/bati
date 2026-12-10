import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { BackHandler, Pressable, ScrollView, StyleSheet, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { H1, H2, XStack, YStack } from "tamagui";
import { VillagerLine } from "@/components/chorus/VillagerLine";
import { AppButton } from "@/components/common/AppButton";
import { AppText } from "@/components/common/AppText";
import { Button } from "@/components/common/Button";
import { FONT_CAPS } from "@/components/common/fontCaps";
import { GameIcon } from "@/components/common/GameIcon";
import { Minus, Pause, Plus } from "@/components/icons";
import { PainStopLink } from "@/components/session/PainStopLink";
import { REST_HEADER_HEIGHT } from "@/components/session/sessionArt";
import { getExerciseThumb } from "@/constants/assetMap";
import type { CompletedExerciseInput } from "@/db/completed";
import type { Exercise } from "@/db/exercises";
import { isOutdoors } from "@/db/expeditions";
import { formatSlotTarget, PER_SIDE, targetRangeFor } from "@/db/targets";
import { useCountdownCues } from "@/hooks/useCountdownCues";
import { useHaptics } from "@/hooks/useHaptics";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useSessionInstructions } from "@/hooks/useSessionInstructions";
import { formatTime, useSessionTimer } from "@/hooks/useSessionTimer";
import { localizedName } from "@/src/i18n/localized";
import { type IntervalKind, intervalStateAt, supersetStateAt } from "@/src/intervalTimer";
import { canPairSuperset, makeSupersetPlan } from "@/src/supersets";
import { useChorusStore } from "@/stores/chorus";
import { holdNeedingAnswer, useSessionStore } from "@/stores/session";
import { useSettingsStore } from "@/stores/settings";
import { BossRestStrip } from "./BossRestStrip";
import { CountInput } from "./CountInput";
import { ExerciseInstructionsModal } from "./ExerciseInstructions";
import { FocusToggle } from "./FocusToggle";
import { PlateCalculatorSheet } from "./PlateCalculatorSheet";
import { SessionSwapSheet } from "./SessionSwapSheet";
import { TimerBar } from "./TimerBar";
import { WarmupCalculatorSheet } from "./WarmupCalculatorSheet";

// One campfire per avatar archetype (scripts/generate-rest.py); a rest draws one at random.
const REST_ART = [
  require("../../assets/images/rest/rest_campfire.webp"),
  require("../../assets/images/rest/rest_campfire_archer.webp"),
  require("../../assets/images/rest/rest_campfire_archmage.webp"),
  require("../../assets/images/rest/rest_campfire_elder.webp"),
  require("../../assets/images/rest/rest_campfire_scout.webp"),
  require("../../assets/images/rest/rest_campfire_shadow.webp"),
];

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one screen, three rests (move, round, final) read top-to-bottom
export function RestView() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  // From 120 % the 112 dp clock and the 28 dp gaps left the set review half under the skip button
  // (persona audit 09): tighter column, smaller clock, so the review is whole above the fold.
  const large = useWindowDimensions().fontScale >= 1.2;
  const language = useSettingsStore((s) => s.language);
  const { selection, mediumImpact } = useHaptics();
  const reducedMotion = useReducedMotion();
  const quest = useSessionStore((s) => s.quest);
  const bossFight = useSessionStore((s) => s.bossFight);
  const currentExerciseIndex = useSessionStore((s) => s.currentExerciseIndex);
  const currentRoundIndex = useSessionStore((s) => s.currentRoundIndex);
  const skipRest = useSessionStore((s) => s.skipRest);
  const startIntervalMode = useSessionStore((s) => s.startIntervalMode);
  const intervalMode = useSessionStore((s) => s.intervalMode);
  const startSuperset = useSessionStore((s) => s.startSuperset);
  const superset = useSessionStore((s) => s.superset);
  const addRestTime = useSessionStore((s) => s.addRestTime);
  const results = useSessionStore((s) => s.results);
  const lastSetSkipped = useSessionStore((s) => s.lastSetSkipped);
  const status = useSessionStore((s) => s.status);
  const pauseSession = useSessionStore((s) => s.pauseSession);
  const resumeSession = useSessionStore((s) => s.resumeSession);
  const swapCurrentExercise = useSessionStore((s) => s.swapCurrentExercise);
  const { remainingSeconds, elapsedSeconds, progress } = useSessionTimer();
  // The block's round and phase, read off the same elapsed seconds the clock shows:
  // nothing here ticks on its own. A superset block reads off the same clock through its
  // own state, which also says which side of the pair the slice belongs to.
  const supersetState = superset ? supersetStateAt(superset, elapsedSeconds) : null;
  const interval =
    supersetState ?? (intervalMode ? intervalStateAt(intervalMode, elapsedSeconds) : null);
  // The rest behind the last set: the index points past the last movement, and nothing starts
  // when the clock runs out, only the summary. Also what a snapshot restored against a quest
  // edited shorter looks like, and ending there is right too.
  const isFinal = !quest?.exercises[currentExerciseIndex];
  // Declared above the auto-advance effect below on purpose: on the render where the rest hits
  // zero, this one runs first, so the "go" starts before skipRest() unmounts the screen. No "go"
  // before a summary.
  // The cues follow the slice, not the block: Tabata beeps 3-2-1 before each switch, EMOM
  // before each minute turns over, and the block's end still sounds "go" like a rest does.
  useCountdownCues(isFinal ? null : interval ? interval.phaseRemainingSeconds : remainingSeconds);
  const cue = useChorusStore((s) => s.cue);
  // During a rest this is the movement *about to start* — `completeExercise` advances the index
  // before handing over — which is exactly the one the "up next" card names.
  const instruction = useSessionInstructions();
  const [showHowTo, setShowHowTo] = useState(false);
  const [showPlates, setShowPlates] = useState(false);
  const [showWarmup, setShowWarmup] = useState(false);
  const [swapOpen, setSwapOpen] = useState(false);
  // Drawn once per rest: this view is mounted and unmounted by `displayStatus`, so the mount is
  // the rest, and the pick must not re-roll on every timer tick's render.
  const [restArt] = useState(() => REST_ART[Math.floor(Math.random() * REST_ART.length)]);

  // Once per rest, on mount — this view is mounted and unmounted by `displayStatus`, so the
  // component's own lifecycle is already "one rest". The chorus decides whether anyone actually
  // comes: rest is `ambient`, so it is behind a cooldown, a budget and a 35% draw. Most rests
  // stay empty on purpose, which is the only reason the ones that do not are worth looking at.
  useEffect(() => {
    cue("rest");
  }, [cue]);

  // The rest timer runs out on its own and nothing consumed the zero: useSessionTimer floors
  // `resting` at 0, so the screen parked on 0:00 and the next exercise never started unless you
  // tapped "skip". Same hands-free advance the warm-up and the countdown already do.
  // skipRest() re-checks the status itself, so a repeat render firing this is harmless.
  useEffect(() => {
    // The final rest's clock is `FINAL_REST_SECONDS`, never shown (a dead countdown behind the
    // last set was audit 2026-10-03): it ends on "See the results", or on its own for a hero who
    // walked away, because the summary is what saves the session.
    if (status !== "resting" || remainingSeconds > 0) return;
    skipRest();
  }, [status, remainingSeconds, skipRest]);

  // The swap sheet is a Tamagui Sheet, which listens to no hardware back, and a paused session lets
  // `app/session.tsx` navigate away on back. So while it is open, back closes it and resumes, and
  // says it handled the press (the last subscriber is asked first, before the session screen's).
  useEffect(() => {
    if (!swapOpen) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      setSwapOpen(false);
      resumeSession();
      return true;
    });
    return () => subscription.remove();
  }, [swapOpen, resumeSession]);

  if (!quest) return null;

  // In 'resting' state, currentExerciseIndex points to the UPCOMING exercise, or past the last
  // one on the final rest (`isFinal`), which has no up-next card.
  // Same reason: an exercise index back at zero on any round past the first means the round just
  // ended, so this is the longer rest and the screen says so.
  const isRoundRest = currentExerciseIndex === 0 && currentRoundIndex > 0;
  const nextEx = quest.exercises[currentExerciseIndex];
  const nextExName = nextEx ? localizedName(nextEx.exercise, language) : "";

  const lastResult = results[results.length - 1];
  // The set being corrected is the one just finished, not the up-next card's movement.
  const lastExercise = quest.exercises.find(
    (e) => e.exercise.id === lastResult?.exerciseId,
  )?.exercise;
  const copy = restCopy(isFinal, isRoundRest);
  const onlyBeforeAMovement = isFinal ? "none" : "flex";

  // What the block says while it runs: the round and the slice left in it for EMOM and
  // Tabata, the one instruction for AMRAP. The clock above still shows the whole block.
  // A superset block names the movement the slice belongs to, so the hero never has to
  // remember which half of the pair they are on.
  let intervalLine: string | null = null;
  if (
    superset &&
    supersetState &&
    supersetState.round !== null &&
    supersetState.totalRounds !== null
  ) {
    const roundText = t("session.interval_round", {
      current: supersetState.round,
      total: supersetState.totalRounds,
    });
    const side =
      supersetState.side === "a" ? superset.a : supersetState.side === "b" ? superset.b : null;
    intervalLine = side
      ? `${roundText} · ${localizedName(side, language)} · ${formatTime(supersetState.phaseRemainingSeconds)}`
      : `${roundText} · ${t("session.interval_rest")} ${formatTime(supersetState.phaseRemainingSeconds)}`;
  } else if (interval && interval.round !== null && interval.totalRounds !== null) {
    const roundText = t("session.interval_round", {
      current: interval.round,
      total: interval.totalRounds,
    });
    intervalLine =
      intervalMode?.kind === "emom"
        ? `${roundText} · ${t("session.interval_minute_left", {
            time: formatTime(interval.phaseRemainingSeconds),
          })}`
        : `${roundText} · ${t(
            interval.phase === "work" ? "session.interval_work" : "session.interval_rest",
          )} ${formatTime(interval.phaseRemainingSeconds)}`;
  } else if (interval) {
    intervalLine = t("session.interval_amrap_hint");
  }

  // Reading the movement stops the clock, and closing starts it again. Same pairing as the
  // running screen, and the same reason: the rest is the one moment reading was already free, so
  // a modal that let the countdown run through it took that back. See ActiveExerciseView for the
  // note on the paused overlay rendering underneath.
  const handleShowHowTo = () => {
    selection();
    pauseSession();
    setShowHowTo(true);
  };

  const handleCloseHowTo = () => {
    resumeSession();
    setShowHowTo(false);
  };

  // Same pairing as the how-to: the rest is the one moment the plates are worth working
  // out, and the clock must not run out under an open sheet and start the next movement.
  const handleOpenPlates = () => {
    selection();
    pauseSession();
    setShowPlates(true);
  };

  const handleClosePlates = () => {
    resumeSession();
    setShowPlates(false);
  };

  // Same pairing as the plates: the rest is the one moment the ramp is worth working
  // out, and the clock must not run out under an open sheet and start the next movement.
  const handleOpenWarmup = () => {
    selection();
    pauseSession();
    setShowWarmup(true);
  };

  const handleCloseWarmup = () => {
    resumeSession();
    setShowWarmup(false);
  };

  // The clock must not run out under an open sheet and start the movement being replaced, so the
  // rest is paused like it is for the how-to. A paused session refuses a swap
  // (`swapCurrentExercise` takes running or resting), so a pick resumes first, then swaps; the
  // sheet closes itself after, and its `onOpenChange(false)` resumes again, which is a no-op.
  // Closing without a pick (drag, backdrop) resumes through that same call.
  const handleOpenSwap = () => {
    selection();
    pauseSession();
    setSwapOpen(true);
  };

  const handleSwapOpenChange = (open: boolean) => {
    setSwapOpen(open);
    if (!open) resumeSession();
  };

  const handlePickSwap = (exercise: Exercise) => {
    resumeSession();
    swapCurrentExercise(exercise);
  };

  const handleSkipRest = () => {
    mediumImpact();
    skipRest();
  };

  const handleAddRestTime = (seconds: number) => {
    selection();
    addRestTime(seconds);
  };

  // A mode starts from the rest it replaces: the store re-clocks the rest to the block.
  const handleStartInterval = (kind: IntervalKind) => {
    selection();
    startIntervalMode({ kind });
  };

  // The pair a superset block runs on: the movement just finished and the one coming up.
  // Only when the two can be paired; an outing or a retired row never offers the button.
  const pair =
    lastExercise && nextEx && canPairSuperset(lastExercise, nextEx.exercise)
      ? makeSupersetPlan(lastExercise, nextEx.exercise)
      : null;

  const handleStartSuperset = () => {
    if (!pair) return;
    selection();
    startSuperset(pair);
  };

  return (
    // The root bleeds and an inner column carries the padding, the same shape the running screen
    // uses: the arena is full-bleed and starts at the screen's own top edge, so it cannot sit
    // inside a `px="4"` container.
    <YStack
      flex={1}
      bg="bgDark"
      pb={insets.bottom + 16}
      gap="4"
      transition={reducedMotion ? undefined : "quick"}
      opacity={reducedMotion ? undefined : "enter:0"}
    >
      {/* Campfire scene behind everything, quiet enough for the timer to stay readable: the same
          low-opacity treatment AppBackground gives new_city. */}
      <Image
        source={restArt}
        style={[StyleSheet.absoluteFill, { opacity: 0.3 }]}
        contentFit="cover"
        pointerEvents="none"
      />
      {/* The one view of the flow that had no pause: on iOS there is no hardware back, so
          mid-rest the session could not be paused at all. Same floating control as the
          running screen. */}
      <XStack position="absolute" t={insets.top + 8} r="4" z={10} gap="2">
        <FocusToggle />
        <Button
          testID="session-pause"
          size="3"
          opacity="press:0.7"
          hitSlop={8}
          circular
          icon={<Pause size={20} color="text" />}
          onPress={pauseSession}
          chromeless
          accessibilityLabel={t("session.pause_accessibility")}
          accessibilityRole="button"
        />
      </XStack>

      {/* The same header whether or not a boss is being fought.

          The arena used to replace it during a fight, on the reasoning that the boss is the
          screen's title. It is, on the screen where the work happens. A rest is not that screen:
          the monster took 46% of the height of a view whose subject is a countdown, and a second
          full-bleed painting bled through the column under it. The fight owns the exercise view
          and stops at its edge. */}
      <YStack
        height={insets.top + REST_HEADER_HEIGHT}
        pt={insets.top + 16}
        items="center"
        gap="2"
        transition={reducedMotion ? undefined : "bouncy"}
        opacity={reducedMotion ? undefined : "enter:0"}
        y={reducedMotion ? undefined : "enter:-20px"}
      >
        <GameIcon name="flame" size={40} color="resourceFire" />
        <H2
          maxFontSizeMultiplier={FONT_CAPS.label}
          color="text"
          fontWeight="700"
          fontSize={32}
          lineHeight="38px"
          text="center"
        >
          {t(copy.title)}
        </H2>
      </YStack>

      {bossFight ? <BossRestStrip /> : null}

      <YStack flex={1} px="4" gap="4">
        {/* Scrolls so the skip CTA below stays reachable: the timer, the set review and the
            up-next card are fixed-height siblings that never shrink, and a boss fight adds the
            arena on top of them.

            Two intervals rather than one. The clock is the task and the two cards are what you
            may do while it runs, so the cards sit close to each other and further from it. A
            single 24 everywhere said all three were peers, which is the one thing they are not,
            and it spent twelve points of a column that had none to spare. */}
        <ScrollView
          // The last set's count is a text field: without this, the first tap after typing it
          // only puts the keyboard away. See __tests__/keyboard-taps-guard.test.ts.
          keyboardShouldPersistTaps="handled"
          style={{ flex: 1 }}
          testID="rest-scroll"
          // Top-anchored, not centred: a centred column moved the timer's buttons and the
          // stepper whenever a villager arrived, and those are controls the hero is aiming at.
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: "flex-start",
            paddingTop: large ? 8 : 24,
            // Room under the villager's bubble: it ended flush with the scroll's edge, which
            // clipped its bottom corner square.
            paddingBottom: 16,
            gap: large ? 16 : 28,
          }}
        >
          {/* Timer. Not on the final rest: nothing is coming, so there is nothing to count to. */}
          {!isFinal && (
            <YStack items="center" gap="2">
              <H1
                testID="rest-timer"
                maxFontSizeMultiplier={FONT_CAPS.display}
                fontSize={large ? 88 : 112}
                fontWeight="700"
                fontFamily="body"
                fontVariant={["tabular-nums"]}
                color="text"
              >
                {formatTime(remainingSeconds)}
              </H1>
              <TimerBar
                value={progress}
                fill="primary"
                bg="surface2"
                borderWidth={1}
                borderColor="borderStrong"
                style={{ maxWidth: 360 }}
              />
              {/* Four buttons now: the row wraps on a narrow phone instead of pushing the
                  warm-up sheet's button off the edge. The +10s/+30s pair hides while a
                  block runs: the block's total is its preset, not a rest to stretch. */}
              <XStack gap="3" flexWrap="wrap" justify="center">
                {interval ? null : (
                  <>
                    <Button
                      size="3"
                      bg="surface"
                      borderWidth={1}
                      borderColor="borderStrong"
                      hitSlop={8}
                      onPress={() => handleAddRestTime(10)}
                    >
                      <AppText variant="label" fontWeight="700" color="text">
                        +10s
                      </AppText>
                    </Button>
                    <Button
                      size="3"
                      bg="surface"
                      borderWidth={1}
                      borderColor="borderStrong"
                      hitSlop={8}
                      onPress={() => handleAddRestTime(30)}
                    >
                      <AppText variant="label" fontWeight="700" color="text">
                        +30s
                      </AppText>
                    </Button>
                  </>
                )}
                <Button
                  testID="rest-plates-open"
                  size="3"
                  bg="surface"
                  borderWidth={1}
                  borderColor="borderStrong"
                  hitSlop={8}
                  onPress={handleOpenPlates}
                  accessibilityLabel={t("session.plate_calculator_open")}
                  accessibilityRole="button"
                >
                  <AppText variant="label" fontWeight="700" color="text">
                    {t("session.plate_calculator_open")}
                  </AppText>
                </Button>
                <Button
                  testID="rest-warmup-open"
                  size="3"
                  bg="surface"
                  borderWidth={1}
                  borderColor="borderStrong"
                  hitSlop={8}
                  onPress={handleOpenWarmup}
                  accessibilityLabel={t("session.warmup_calculator_open")}
                  accessibilityRole="button"
                >
                  <AppText variant="label" fontWeight="700" color="text">
                    {t("session.warmup_calculator_open")}
                  </AppText>
                </Button>
              </XStack>

              {/* The modes, under the clock: a rest can turn into a block, and a block says
                  where in it the hero is. */}
              {interval && intervalLine ? (
                <AppText testID="rest-interval-state" fontSize={16} fontWeight="700" color="text">
                  {intervalLine}
                </AppText>
              ) : (
                <XStack gap="3" flexWrap="wrap" justify="center">
                  <Button
                    testID="rest-interval-emom"
                    size="3"
                    bg="surface"
                    borderWidth={1}
                    borderColor="borderStrong"
                    hitSlop={8}
                    onPress={() => handleStartInterval("emom")}
                    accessibilityLabel={t("session.interval_emom")}
                    accessibilityRole="button"
                  >
                    <AppText variant="label" fontWeight="700" color="text">
                      {t("session.interval_emom")}
                    </AppText>
                  </Button>
                  <Button
                    testID="rest-interval-amrap"
                    size="3"
                    bg="surface"
                    borderWidth={1}
                    borderColor="borderStrong"
                    hitSlop={8}
                    onPress={() => handleStartInterval("amrap")}
                    accessibilityLabel={t("session.interval_amrap")}
                    accessibilityRole="button"
                  >
                    <AppText variant="label" fontWeight="700" color="text">
                      {t("session.interval_amrap")}
                    </AppText>
                  </Button>
                  <Button
                    testID="rest-interval-tabata"
                    size="3"
                    bg="surface"
                    borderWidth={1}
                    borderColor="borderStrong"
                    hitSlop={8}
                    onPress={() => handleStartInterval("tabata")}
                    accessibilityLabel={t("session.interval_tabata")}
                    accessibilityRole="button"
                  >
                    <AppText variant="label" fontWeight="700" color="text">
                      {t("session.interval_tabata")}
                    </AppText>
                  </Button>
                  {/* The pair is the movement just finished and the one coming up: a rest
                      with no last set, or a pair the rule refuses, offers no button. */}
                  {pair ? (
                    <Button
                      testID="rest-interval-superset"
                      size="3"
                      bg="surface"
                      borderWidth={1}
                      borderColor="borderStrong"
                      hitSlop={8}
                      onPress={handleStartSuperset}
                      accessibilityLabel={t("session.interval_superset")}
                      accessibilityRole="button"
                    >
                      <AppText variant="label" fontWeight="700" color="text">
                        {t("session.interval_superset")}
                      </AppText>
                    </Button>
                  ) : null}
                </XStack>
              )}
            </YStack>
          )}

          {/* What the hero may do while the clock runs, held together by the tighter interval:
                correct what was just logged, read what is next. Neither is the task. */}
          <YStack gap={12}>
            {/* Last Set Review, hidden after a skip. A skipped set writes no result, so
                  `results.at(-1)` is a set from an earlier round: the stepper would silently
                  correct something the hero is not looking at. */}
            {!!lastResult && !lastSetSkipped && (
              <LastSetCard
                result={lastResult}
                // A per-side set logs one side's worth: the figure says so, here as everywhere.
                name={
                  !lastExercise
                    ? ""
                    : lastExercise.perSide
                      ? `${localizedName(lastExercise, language)} · ${PER_SIDE[language]}`
                      : localizedName(lastExercise, language)
                }
              />
            )}

            {/* The pain rule, where a hero stalls: it lived on a page behind Settings, and "I
                couldn't" is the tap that says something may be wrong. In the review card's place,
                which a skip hides. Said once, and the one way out beside it is the stop that keeps
                the sets. */}
            {lastSetSkipped ? (
              <>
                <AppText testID="rest-pain-rule" fontSize={14} color="textSecondary">
                  {t("session.pain_rule")}
                </AppText>
                <YStack items="flex-start">
                  <PainStopLink />
                </YStack>
              </>
            ) : null}

            {/* Where the hero is: the movement about to start, in the running screen's own words. At
                a round rest the index is already the next round's first movement. */}
            {isFinal ? null : (
              <AppText
                testID="rest-position"
                variant="label"
                color="textSecondary"
                fontSize={12}
                fontWeight="700"
                letterSpacing={1}
              >
                {`${t("session.round_label", {
                  count: currentRoundIndex + 1,
                  total: quest.rounds,
                })} · ${t("session.exercise_label", {
                  count: currentExerciseIndex + 1,
                  total: quest.exercises.length,
                })}`}
              </AppText>
            )}

            {/* Up Next Card. Tappable: the rest is the one moment reading is free, and the movement
              the hero is about to do is the one worth reading about. Same modal the running
              screen opens from its artwork. */}
            <YStack
              testID="rest-up-next"
              display={onlyBeforeAMovement}
              bg="surface"
              p="4"
              rounded="3"
              borderWidth={1}
              borderColor="borderStrong"
              gap="2"
              opacity={reducedMotion ? "press:0.9" : "press:0.9 enter:0"}
              x={reducedMotion ? undefined : "enter:30px"}
              transition={reducedMotion ? undefined : "bouncy"}
              onPress={handleShowHowTo}
              accessibilityRole="button"
              accessibilityLabel={t("session.how_to_do_it")}
            >
              {/* The swap link sits on the label's row, inside the card: below it, in landscape, it
                  fell under the fold. Its own Pressable answers the press, not the card. */}
              <XStack items="center" justify="space-between">
                <AppText color="textSecondary" fontSize={12} fontWeight="700">
                  {t("session.up_next")}
                </AppText>
                {nextEx && !isOutdoors(nextEx.exercise.style) ? (
                  <Pressable
                    testID="rest-swap"
                    hitSlop={12}
                    onPress={handleOpenSwap}
                    accessibilityRole="button"
                    accessibilityLabel={t("quests.swap_exercise")}
                  >
                    <AppText fontSize={12} fontWeight="700" color="textSecondary" numberOfLines={1}>
                      {t("session.swap_short")}
                    </AppText>
                  </Pressable>
                ) : null}
              </XStack>
              <XStack gap="3" items="center">
                <YStack
                  width={50}
                  height={50}
                  bg="surface2"
                  rounded="3"
                  overflow="hidden"
                  items="center"
                  justify="center"
                  borderWidth={1}
                  borderColor="borderStrong"
                >
                  <Image
                    source={getExerciseThumb(nextEx?.exercise.imagePath ?? "")}
                    style={{ width: "100%", height: "100%" }}
                    contentFit="cover"
                    transition={150}
                  />
                </YStack>
                <YStack flex={1}>
                  <AppText fontWeight="700" fontSize={18} numberOfLines={1} color="text">
                    {nextExName}
                  </AppText>
                  <AppText color="textSecondary">
                    {nextEx ? formatSlotTarget(nextEx, language) : null}
                  </AppText>
                </YStack>
              </XStack>
            </YStack>
          </YStack>

          {/* A villager, if one came: last, so nothing the hero aims at depends on whether anyone
              did. In the flow, not tappable. */}
          <VillagerLine owner="rest" />
        </ScrollView>

        {/* Skip Button — the ScrollView's sibling, never inside it, so it stays reachable. */}
        <AppButton
          testID="session-skip-rest"
          height={64}
          fontSize={24}
          onPress={handleSkipRest}
          accessibilityLabel={t(copy.ctaLabel)}
          accessibilityRole="button"
        >
          {t(copy.cta)}
        </AppButton>
      </YStack>

      <ExerciseInstructionsModal
        instruction={instruction}
        visible={showHowTo}
        onClose={handleCloseHowTo}
      />

      {/* Mounted only while open: FormSheet keeps its close button in the tree when
          closed, and a second "common.close" beside the swap sheet's breaks the label
          the tests close a sheet by. A calculator keeps no state worth preserving. */}
      {showPlates ? <PlateCalculatorSheet open={showPlates} onClose={handleClosePlates} /> : null}

      {/* Mounted only while open, for the same reason as the plate sheet: a calculator
          keeps no state worth preserving. */}
      {showWarmup ? <WarmupCalculatorSheet open={showWarmup} onClose={handleCloseWarmup} /> : null}

      {nextEx ? (
        <SessionSwapSheet
          open={swapOpen}
          onOpenChange={handleSwapOpenChange}
          slot={nextEx}
          language={language}
          onPick={handlePickSwap}
        />
      ) : null}
    </YStack>
  );
}

/** What the rest says: before a movement, before a new round, or before the summary. */
function restCopy(isFinal: boolean, isRoundRest: boolean) {
  if (isFinal) {
    return {
      title: "session.final_rest_title",
      cta: "session.see_summary",
      ctaLabel: "session.see_summary",
    } as const;
  }
  return {
    title: isRoundRest ? "session.round_rest_title" : "session.rest_title",
    cta: "session.skip_rest",
    ctaLabel: "session.skip_rest_accessibility",
  } as const;
}

/**
 * The set just logged, correctable while the clock runs: stepped by ± or typed.
 *
 * Time-based sets record whatever the timer read when you tapped "done", often a few seconds off
 * from what you actually held. Same ± control as reps, stepped by 1s: stopping the clock takes a
 * second or two, and a coarser step forced a wrong value.
 */
function LastSetCard({ result, name }: { result: CompletedExerciseInput; name: string }) {
  const { t } = useTranslation();
  const { selection } = useHaptics();
  const updateLastResult = useSessionStore((s) => s.updateLastResult);
  const keepLongHold = useSessionStore((s) => s.keepLongHold);
  // A hold that looks like a clock left running. Unanswered, the rest logs the target when it ends.
  const askAboutHold = useSessionStore(holdNeedingAnswer) === result;
  // A haptic per step, none per keystroke.
  const step = (value: number) => {
    selection();
    updateLastResult(value);
  };
  const isLastTimeBased = result.result.type === "time";
  // A per-side hold short of its target logged the weaker of its two sides (`perSideSet`): the
  // figure is lower than the hold felt, and without this line it reads as a mistake. Only when both
  // sides were worked (`pricing.perSide`) and one fell short: past the target it is an average.
  // Read off the value as it was logged, not as the stepper moves it: a figure the hero lowered
  // by hand is theirs, and the rule did not produce it.
  const [loggedValue] = useState(result.result.value);
  const weakerSide =
    isLastTimeBased &&
    result.pricing?.perSide === true &&
    result.target !== undefined &&
    loggedValue < result.target.value;

  return (
    <YStack bg="surface" p="4" rounded="3" borderWidth={1} borderColor="borderStrong" gap="2">
      <XStack justify="space-between" items="center" gap="3">
        <YStack testID="rest-adjust-label" flex={1} shrink={1}>
          {/* Names the set: "Up next" sits right below and would otherwise read as its subject. */}
          <AppText color="textSecondary" fontSize={12} fontWeight="700">
            {name}
          </AppText>
          <AppText fontSize={12} color="textSecondary">
            {isLastTimeBased ? t("session.adjust_seconds_hint") : t("session.adjust_reps_hint")}
          </AppText>
        </YStack>

        <XStack testID="rest-adjust-controls" items="center" gap="3" shrink={0}>
          <Button
            size="3"
            hitSlop={8}
            circular
            icon={<Minus size={16} />}
            accessibilityLabel={t("session.decrease_result_accessibility")}
            onPress={() => step(Math.max(1, result.result.value - 1))}
          />
          <XStack minW={42} items="baseline" justify="center">
            <CountInput
              testID="rest-result-input"
              value={result.result.value}
              onChange={updateLastResult}
              max={targetRangeFor(result.result.type, result.pricing?.style).max}
              fontSize={20}
              accessibilityLabel={t("session.result_count_accessibility")}
            />
            {isLastTimeBased ? (
              <AppText fontWeight="700" fontSize={20} color="text">
                s
              </AppText>
            ) : null}
          </XStack>
          <Button
            size="3"
            hitSlop={8}
            circular
            icon={<Plus size={16} />}
            accessibilityLabel={t("session.increase_result_accessibility")}
            onPress={() => step(result.result.value + 1)}
          />
        </XStack>
      </XStack>

      {weakerSide ? (
        <AppText testID="rest-weaker-side" fontSize={12} color="textSecondary">
          {t("session.per_side_weaker")}
        </AppText>
      ) : null}

      {askAboutHold && result.target ? (
        <XStack testID="rest-hold-check" items="center" gap="2" flexWrap="wrap">
          <AppText fontWeight="700" color="text" shrink={1}>
            {t("session.hold_check_question", { time: formatTime(result.result.value) })}
          </AppText>
          <Button
            testID="rest-hold-keep"
            size="3"
            hitSlop={8}
            onPress={() => {
              selection();
              keepLongHold();
            }}
          >
            <AppText color="text">{t("session.hold_check_keep")}</AppText>
          </Button>
          <Button
            testID="rest-hold-target"
            size="3"
            hitSlop={8}
            onPress={() => step(result.target?.value ?? 1)}
          >
            <AppText color="text">{t("session.hold_check_target")}</AppText>
          </Button>
        </XStack>
      ) : null}
    </YStack>
  );
}
