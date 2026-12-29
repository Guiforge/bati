import { Image } from "expo-image";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, useWindowDimensions } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { H1, XStack, YStack } from "tamagui";
import { AppButton } from "@/components/common/AppButton";
import { AppText } from "@/components/common/AppText";
import { Button } from "@/components/common/Button";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { FONT_CAPS } from "@/components/common/fontCaps";
import { GameIcon } from "@/components/common/GameIcon";
import { Paragraph } from "@/components/common/Paragraph";
import { Crosshair, Minus, Pause, Plus } from "@/components/icons";
import { formatShare } from "@/components/journal/journalFormat";
import { slotCaption } from "@/components/quests/substitutionCaption";
import { OutingDurationSheet } from "@/components/session/OutingDurationSheet";
import { PainStopLink } from "@/components/session/PainStopLink";
import { getExerciseAsset, getExerciseThumb } from "@/constants/assetMap";
import { bossDisplayName } from "@/constants/bosses";
import { fade, rawColors } from "@/constants/rawColors";
import { CRIT_CHANCE_ONE_REP, DAMAGE_REPS_PAST_TARGET, decidingMuscle } from "@/db/bossFights";
import { isOutdoors, isOutingSession } from "@/db/expeditions";
import { formatSlotTarget, prescribedValue, TARGET_RANGE } from "@/db/targets";
import { useBossArt } from "@/hooks/useBossArt";
import { useCountdownCues } from "@/hooks/useCountdownCues";
import { useHaptics } from "@/hooks/useHaptics";
import { useKickUp } from "@/hooks/useKickUp";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useSessionInstructions } from "@/hooks/useSessionInstructions";
import { formatOvertime, formatTime, useSessionTimer } from "@/hooks/useSessionTimer";
import { useSideSwitch } from "@/hooks/useSideSwitch";
import { pocketGuarded } from "@/src/gps/liveFigures";
import { localizedName, localizedTitle } from "@/src/i18n/localized";
import {
  canExtendSide,
  perSideSet,
  SECOND_SIDE_GRACE_SECONDS,
  SIDE_SWITCH_SECONDS,
  type SidePhase,
  sideLength,
  sidePhase,
} from "@/src/perSide";
import { useExpeditionStore } from "@/stores/expedition";
import { isTheWholeWalk, recordedDurationSeconds, useSessionStore } from "@/stores/session";
import { useSettingsStore } from "@/stores/settings";
import { BossArena } from "./BossArena";
import { getHpPercent, getPhaseFromHp, getPhaseLook } from "./bossPhase";
import { CountInput } from "./CountInput";
import { ExerciseHero } from "./ExerciseHero";
import { ExerciseInstructionsModal } from "./ExerciseInstructions";
import { ExpeditionPanel } from "./ExpeditionPanel";
import { GhostLine } from "./GhostLine";
import { LiveMap } from "./LiveMap";
import { MapBigFigure } from "./MapBigFigure";
import { SessionSwapSheet } from "./SessionSwapSheet";
import { SwitchGlow } from "./SwitchGlow";
import { sessionArtHeight } from "./sessionArt";
import { TimerBar } from "./TimerBar";
import { UpsideDownNotice } from "./UpsideDownNotice";

/** The floating HUD row's height under the status bar, kept clear when no map or picture is there. */
const HUD_CLEARANCE = 56;

/** How long before the switch the first side says it is coming. */
const SIDE_SWITCH_WARNING_SECONDS = 5;

/**
 * A tap aimed at the previous screen's button (GO, "I'm ready") that arrives just after it
 * advanced on its own lands where Done now sits. Done ignores presses for this long after a new
 * exercise becomes active.
 */
const DONE_GUARD_MS = 700;

/** The seconds a hold counts for: one side's worth on a per-side hold (`src/perSide.ts`). */
function heldSeconds(
  elapsedSeconds: number,
  perSide: boolean,
  sideSeconds: number,
  firstSideSeconds: number | null,
): number {
  return perSide
    ? perSideSet(elapsedSeconds, sideSeconds, firstSideSeconds).seconds
    : elapsedSeconds;
}

/**
 * The timer bar on a per-side hold: each side fills from empty over its own length, and the switch
 * drains its eight seconds. Anything else reads the whole clock.
 */
function sideBarValue(
  side: SidePhase | null,
  progress: number,
  firstSideSeconds: number,
  secondSideSeconds: number,
): number {
  if (!side) return progress;
  if (side.phase === "switch") return side.seconds / SIDE_SWITCH_SECONDS;
  const length = side.phase === "first" ? firstSideSeconds : secondSideSeconds;
  return length > 0 ? 1 - side.seconds / length : 1;
}

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: Main workout session view with multiple UI states
export function ActiveExerciseView() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width, height, fontScale } = useWindowDimensions();
  const language = useSettingsStore((s) => s.language);
  const { selection, heavyImpact } = useHaptics();
  const reducedMotion = useReducedMotion();

  const quest = useSessionStore((s) => s.quest);
  const currentRoundIndex = useSessionStore((s) => s.currentRoundIndex);
  const currentExerciseIndex = useSessionStore((s) => s.currentExerciseIndex);
  const completeExercise = useSessionStore((s) => s.completeExercise);
  const completeOuting = useSessionStore((s) => s.completeOuting);
  const skipExercise = useSessionStore((s) => s.skipExercise);
  const swapCurrentExercise = useSessionStore((s) => s.swapCurrentExercise);

  const [swapOpen, setSwapOpen] = useState(false);
  const pauseSession = useSessionStore((s) => s.pauseSession);
  const resumeSession = useSessionStore((s) => s.resumeSession);
  const nextSide = useSessionStore((s) => s.nextSide);
  const extendSide = useSessionStore((s) => s.extendSide);
  const timerDuration = useSessionStore((s) => s.timerDuration);
  const firstSideSeconds = useSessionStore((s) => s.firstSideSeconds);
  const bossFight = useSessionStore((s) => s.bossFight);
  const bossArt = useBossArt(bossFight);
  const lastDamageResult = useSessionStore((s) => s.lastDamageResult);

  // Get current exercise safely. Read here rather than below the early return, because the cues
  // need to know what kind of set this is before they are given a number to count down.
  const currentEx = quest?.exercises[currentExerciseIndex];
  /** An expedition measures ground rather than repetitions, and shows it. */
  const isOuting = isOutdoors(currentEx?.exercise.style);
  const view = useExpeditionStore((state) => state.view);
  // Out without GPS (`outing_gps`): no map, no picture to wait on the sky for, a clock and nothing else.
  const noGps = useSessionStore((s) => !s.gps);
  const [askingDuration, setAskingDuration] = useState(false);
  const bigNumbers = isOuting && (view.layout === "bigFigures" || noGps);
  /** The big figure floats on the map; in a boss fight the arena owns the slot, so not then. */
  const bigOnMap = !bossFight && isOuting && !noGps && view.layout === "bigMap";
  /** Screen on, on foot: ending takes a confirmation and the map ignores fingers. */
  const pocketLock =
    quest !== null && currentEx !== undefined && pocketGuarded(quest, currentEx, view);

  const { remainingSeconds, elapsedSeconds, isOvertime, progress, leadSeconds } = useSessionTimer();
  // Kicking up into a handstand: the clock waits, and so do the buttons that end or stretch the hold.
  const kickingUp = leadSeconds > 0;
  useKickUp(leadSeconds);
  // An outing has nothing to announce. Left on the real count, this fired three ticks and a zero
  // from a phone in a pocket at the target mark, while the hero was a third of the way round the
  // lake. A counted set has no countdown either, and says so with null rather than the 0 its idle
  // clock reads: swapping a hold for a counted movement mid-set made that 0 sound like the hold's.
  useCountdownCues(isOuting || currentEx?.target.type !== "time" ? null : remainingSeconds, "done");
  const targetValue = currentEx?.target.value ?? 0;
  // What the app asked for, when the hero set their own number over it: the fight reads this one.
  const prescribed = currentEx ? prescribedValue(currentEx) : 0;
  const targetChanged = prescribed !== targetValue;
  // One side, a short switch, then the other (`0068`, `src/perSide.ts`): the store runs the
  // clock for all three, and the numeral counts down the phase in progress.
  const perSideHold = !isOuting && currentEx?.target.type === "time" && currentEx.exercise.perSide;
  // No clock yet reads as zero left, which is the second side: nothing to turn before it starts.
  const clockStarted = useSessionStore((s) => s.timerStartTimestamp !== null);
  // What a side lasts on this clock: the target, plus what "+10s" added (`extendSide`).
  const sideSeconds =
    perSideHold && clockStarted ? sideLength(timerDuration, firstSideSeconds) : targetValue;
  // The second side matches the first: its full length, or what the first side lasted when "Next side"
  // cut it short (`nextSide`), since past that the weaker side is all that counts.
  const secondSideSeconds = firstSideSeconds ?? sideSeconds;
  const side = perSideHold && clockStarted ? sidePhase(remainingSeconds, secondSideSeconds) : null;
  /** What the numeral counts down: the side in progress, not the whole clock. */
  const sideRemainingSeconds = side ? side.seconds : remainingSeconds;
  // The switch read as a timer: a 0:08 counting down where the second side's clock would be, under
  // "keep going, the clock runs past the target". The product owner tried it and could not tell
  // which side he was on. So it is announced before it comes, says what it is while it lasts, and
  // the second side is greeted when it starts (audit of 2026-10-07, option B).
  const inSwitch = side?.phase === "switch";
  const firstSideLive = side?.phase === "first" && !kickingUp;
  const canExtend = canExtendSide(sideSeconds, targetValue);
  const switchSoon = side?.phase === "first" && side.seconds <= SIDE_SWITCH_WARNING_SECONDS;
  const secondSideStarting =
    side?.phase === "second" && secondSideSeconds - side.seconds < SECOND_SIDE_GRACE_SECONDS;
  useSideSwitch(remainingSeconds, secondSideSeconds, SIDE_SWITCH_SECONDS, perSideHold);
  const [adjustedReps, setAdjustedReps] = useState(targetValue);
  // Read once, not per tick: it decides whether the record has aged (`toBeat`).
  const [openedAt] = useState(() => new Date());
  // The last set of a session with nothing logged cannot be skipped (`skipExercise`), and the
  // tap used to do nothing at all, at the one moment a hero says they could not do any of it.
  // The answer takes the hint line's place, so nothing on the screen moves.
  const [skipRefused, setSkipRefused] = useState(false);
  // Counts ± taps, and keys the numeral's bounce. Keyed on the count itself, a typed "150"
  // remounted the field on its first digit and put the keyboard away.
  const [stepCount, setStepCount] = useState(0);
  const [showHowTo, setShowHowTo] = useState(false);
  // When this slot became active: `app/session.tsx` keys the view on the slot, so the mount is it.
  const shownAt = useRef(Date.now());
  // The same reader the paused screen uses, rather than a second derivation of "which movement
  // is this, drawn and described" built out of `currentEx` right here.
  const instruction = useSessionInstructions();

  if (!quest || !currentEx) return null;

  const isTimeBased = currentEx.target.type === "time";
  const ghost = currentEx.ghost;

  /**
   * What this set would log if the hero finished it now. The DB constraint is `resultValue > 0`,
   * which is where the floor comes from.
   *
   * One value, read by the button that writes it and by the line that compares it to the record:
   * two expressions would be two answers to "did that beat your best", and the one the hero sees
   * is the one that would be wrong.
   */
  const liveValue = Math.max(
    1,
    isTimeBased
      ? heldSeconds(elapsedSeconds, perSideHold, sideSeconds, firstSideSeconds)
      : adjustedReps,
  );

  const exerciseName = localizedName(currentEx.exercise, language);

  const belowLastKey =
    isOuting || currentEx.prescribed !== undefined
      ? null
      : currentEx.targetWhy === "rung_start"
        ? "session.below_last_rung"
        : currentEx.targetWhy === "comeback" && ghost && targetValue < ghost.last
          ? "session.below_last_comeback"
          : null;

  // Progress calculation
  const exercisesPerRound = quest.exercises.length;
  const totalSteps = exercisesPerRound * quest.rounds;
  const currentStep = currentRoundIndex * exercisesPerRound + currentExerciseIndex + 1;
  const progressPercent = (currentStep / totalSteps) * 100;

  // Reading the movement stops the clock, and closing starts it again. The pause was already the
  // one moment reading is free — it draws this same block — so a modal that answered "what is a
  // dead bug?" without stopping the timer charged the hero for not knowing. Paired here rather
  // than left to the paused screen's Resume: the hero asked to read, not to pause, so the way out
  // of reading has to be the way back into the set.
  //
  // The paused overlay renders underneath, invisible: two stacked `bgOverlay` at 0.92 leave it
  // under a percent of a percent. Both calls are batched with the visibility flag, so no render
  // ever shows one without the other.
  const handleShowHowTo = () => {
    selection();
    pauseSession();
    setShowHowTo(true);
  };

  const handleCloseHowTo = () => {
    resumeSession();
    setShowHowTo(false);
  };

  const handleComplete = () => {
    // Heavy haptic feedback on exercise completion
    heavyImpact();

    // An outing has one way to end, and the view is not it.
    //
    // The store times a walk by its trace, the same rule the journal reads, because the stopwatch
    // on screen restarts at zero after the OS kills the app. The button here and the Finish
    // action on the notification therefore call the same thing: the notification has no view to
    // compute anything with, and two ways to end one walk would be two durations for it.
    //
    // Asked of the *session*, where the button below asks it of the slot. `completeOuting` is
    // deaf to anything but a walk under way, because a broadcast can outlive the session that
    // started it, so a walk slot inside a longer quest keeps the ordinary path: the store has no
    // per-slot span to read off the trace, which is the shortcut `recordOf` already marks.
    if (isTheWholeWalk(quest)) {
      // Nothing but a clock timed it, and a clock runs on at home: the sheet asks, then ends it.
      if (noGps && recordedDurationSeconds() >= 60) setAskingDuration(true);
      else completeOuting();
      return;
    }

    // Elapsed seconds for a hold, the adjusted value for reps: `liveValue` above, which is the
    // same number the ghost line has been comparing to the record.
    // A per-side hold says how many sides were worked: tapping Done in the switch is one.
    completeExercise(
      liveValue,
      perSideHold ? perSideSet(elapsedSeconds, sideSeconds, firstSideSeconds).sides : undefined,
    );
  };

  const handleDonePress = () => {
    if (Date.now() - shownAt.current < DONE_GUARD_MS) return;
    handleComplete();
  };

  const handleSkip = () => {
    selection();
    const before = useSessionStore.getState();
    skipExercise();
    if (useSessionStore.getState() === before) setSkipRefused(true);
  };

  const handleAdjustReps = (delta: number) => {
    selection();
    setStepCount((n) => n + 1);
    setAdjustedReps((prev) => Math.max(1, prev + delta));
  };

  // Calculate overtime seconds for display
  const overtimeSeconds = isOvertime ? Math.abs(remainingSeconds) : 0;

  // An outing has no overtime. Its target is a suggestion the hero is free to walk past, and the
  // moment they do is the moment they are furthest from the phone: the countdown is already
  // hidden, so a green CTA reading "Finish" a third of the way round the lake announces an end
  // to a walk nobody had finished, with nothing on screen left to explain it.
  const isPastTarget = isOvertime && !isOuting;

  // A fight owns the room's colour. Without this the fire dragon is fought on the "shoulders"
  // pastel, because both branches read the exercise's muscle. Derived from the same pure function
  // the arena uses on the same inputs, so the scrim and the screen it fades into cannot drift.
  const phaseLook = bossFight
    ? getPhaseLook(getPhaseFromHp(getHpPercent(bossFight.currentHp, bossFight.totalHp)))
    : null;
  /**
   * The room is dark, whatever the muscle.
   *
   * The screen used to take the exercise's own pastel as its ground, so a leg day painted the
   * lower half of the session khaki and an arm day pink. On a card that is a tint; across a whole
   * screen, in a dark-mode-only game whose anti-references rule out "flat white dashboards", it
   * is the one place the app stops looking like itself, and the audit's player said so of the
   * screen he spends ninety percent of his time on.
   *
   * The boss keeps its phase colour: a room that reddens as the monster enrages is the register
   * this game *does* want, and it is the arena's own doing rather than a property of the muscle
   * being trained.
   */
  const screenBg = phaseLook?.bgToken ?? "bgDark";
  const screenBgRaw = phaseLook?.bgRaw ?? rawColors.bgDark;

  // The hero is the elastic part of the column: the counter and the CTA take their own height
  // and the picture gets everything left over, so nothing below it is ever clipped and a tall
  // screen shows more movement rather than more empty tint. This is only its floor, and it gives
  // way to a large font: at 130% on a 360x640 screen the text below grows by a third, the action
  // row wraps, and a fixed floor pushed Done under the navigation bar.
  // ponytail: scales with the font, not with what the column measures. Past ~150% on 640dp,
  // measure the column (onLayout) and give the hero what is left.
  const heroMinHeight = Math.round(
    // `|| 1`: a mocked window has no fontScale, and NaN would erase the floor.
    (sessionArtHeight(width, height) * 0.6) / Math.max(1, fontScale || 1),
  );
  const hero = (
    <ExerciseHero
      source={getExerciseAsset(currentEx.exercise.imagePath)}
      name={exerciseName}
      minHeight={heroMinHeight}
      fadeTo={screenBgRaw}
      topInset={insets.top}
      onPress={handleShowHowTo}
      accessibilityLabel={t("session.how_to_do_it")}
      // Turned from the switch on, so the hero sees how to set up the second side while getting
      // there, not once its clock is already running.
      mirrored={side !== null && side.phase !== "first"}
    />
  );
  // Against a boss, the muscle that decides the hit; otherwise the first one.
  const targetMuscle = bossFight
    ? decidingMuscle(bossFight, currentEx.exercise.muscles)
    : currentEx.exercise.muscles[0];
  // A boss at 0 HP takes no damage (computeDamage returns 0), so nothing about crits or armour
  // is true any more, though the fight stays in the store until the session saves.
  const fightLive = !!bossFight && bossFight.currentHp > 0 && !bossFight.defeatedAt;

  /**
   * What this set is worth against this monster, in words.
   *
   * The screen already knew: a target ring on one muscle and a shield on another, at the top of
   * the arena, two unlabelled glyphs with nothing connecting them to the movement in progress.
   * So a hero holding a Wall Sit against a boss that resists legs was told "Keep going!" while
   * the set was quietly worth half. The rule is `db/bossFights.ts`'s, 1.5x on a weakness and
   * 0.5x on a resistance, and this says which one is happening now (audit 2026-09-10, blocker 6).
   */
  const setStanding =
    fightLive && targetMuscle && bossFight.weaknessMuscle === targetMuscle
      ? t("session.boss_weak_point", { muscle: t(`muscles.${targetMuscle}`) })
      : fightLive && targetMuscle && bossFight.resistanceMuscle === targetMuscle
        ? t("session.boss_resisted", { muscle: t(`muscles.${targetMuscle}`) })
        : null;

  return (
    <YStack
      flex={1}
      bg={screenBg}
      pb={insets.bottom + 16}
      transition={reducedMotion ? undefined : "quick"}
      opacity={reducedMotion ? undefined : "enter:0"}
    >
      {/* The top of the screen is a picture, not a card — the same full-bleed slot either way. In
          a fight the arena owns it and the exercise rides on the arena's own scrim, so both images
          are on screen at once and the column is no taller than the hero branch. */}
      {bossFight ? (
        <BossArena
          currentHp={bossFight.currentHp}
          totalHp={bossFight.totalHp}
          bossImagePath={bossFight.imagePath}
          art={bossArt}
          bossName={bossDisplayName(bossFight, language)}
          heroBossName={bossFight.bossName}
          tier={bossFight.tier}
          shiny={bossFight.shiny}
          weaknessMuscle={bossFight.weaknessMuscle}
          resistanceMuscle={bossFight.resistanceMuscle}
          lastDamage={lastDamageResult}
        >
          {/* The exercise is still what you are doing — it just does it on the boss's ground.
              It used to shrink to a 52 px chip below the fold, so you could not see the movement
              you were performing. */}
          <XStack
            items="center"
            gap="2"
            opacity="press:0.8"
            onPress={handleShowHowTo}
            accessibilityRole="button"
            accessibilityLabel={t("session.how_to_do_it")}
          >
            <YStack
              width={36}
              height={36}
              rounded={18}
              overflow="hidden"
              borderWidth={1}
              borderColor="borderStrong"
            >
              <Image
                source={getExerciseThumb(currentEx.exercise.imagePath)}
                style={{ width: "100%", height: "100%" }}
                contentFit="cover"
                transition={150}
              />
            </YStack>
            <AppText flex={1} fontWeight="700" fontSize={16} color="text" numberOfLines={1}>
              {exerciseName}
            </AppText>
            {!!targetMuscle && (
              <XStack items="center" gap="1">
                <Crosshair size={12} color="textSecondary" />
                <AppText fontSize={12} color="textSecondary">
                  {t(`muscles.${targetMuscle}`)}
                </AppText>
              </XStack>
            )}
          </XStack>
        </BossArena>
      ) : isOuting ? (
        bigNumbers ? (
          // The hero chose big numbers: no map, no picture, no tile request. A spacer keeps the
          // floating HUD row clear of the panel.
          <YStack height={insets.top + HUD_CLEARANCE} />
        ) : (
          // The movement's picture until the sky gives a position, then the map in its place.
          <LiveMap
            minHeight={heroMinHeight}
            topInset={insets.top}
            placeholder={hero}
            locked={pocketLock}
            locomotion={currentEx?.exercise.locomotion ?? "walk"}
            overlay={bigOnMap ? <MapBigFigure /> : undefined}
          />
        )
      ) : (
        hero
      )}

      {/* The HUD: where you are, how far in, and the way out — one row floating over the art
          instead of the two-row header plus framed progress block plus its own label row that
          used to sit above the picture. Every value is the one that was already here; `ROUND`
          simply stopped being printed twice. */}
      <YStack position="absolute" t={insets.top + 8} l={0} r={0} px="4" gap="2" z={10}>
        <XStack items="center" justify="space-between" gap="2">
          {/* 12px, not 13: "TOUR 1 / 3 · EXERCICE 2 / 5" is the long form and it has to survive
              a 320dp screen without ellipsing away the exercise counter.

              An outing has one round and one movement, so that long form collapses to two counts
              of one, and the percentage beside it measures a target the panel below already
              refuses to print, because on an outing the target is a suggestion. The quest's own
              name is the one thing the row can say that the hero does not already know. */}
          <AppText
            color="text"
            fontSize={12}
            fontWeight="700"
            numberOfLines={1}
            flex={1}
            // Its own contrast, so the scrim above it can stop covering the movement. Same trade
            // ExerciseHero's title makes one gradient down.
            textShadowColor={fade(rawColors.shadowColor, 0.9)}
            textShadowOffset={{ width: 0, height: 1 }}
            textShadowRadius={6}
          >
            {isOuting
              ? localizedTitle(quest, language)
              : `${t("session.round_label", {
                  count: currentRoundIndex + 1,
                  total: quest.rounds,
                })} · ${t("session.exercise_label", {
                  count: currentExerciseIndex + 1,
                  total: exercisesPerRound,
                })}`}
          </AppText>
          <XStack items="center" gap="2">
            {isOuting ? null : (
              <AppText
                fontSize={12}
                fontWeight="700"
                color="textSecondary"
                textShadowColor={fade(rawColors.shadowColor, 0.9)}
                textShadowOffset={{ width: 0, height: 1 }}
                textShadowRadius={6}
              >
                {formatShare(language, progressPercent)}
              </AppText>
            )}
            <Button
              testID="session-pause"
              size="3"
              bg="hover:pastelBlue"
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
        </XStack>

        {/* Overall progress as a hairline: the bar was already the subtle element, a frame around
            it was never doing any work.

            A quest of one step has no progress to draw: the bar is full from the first second to
            the last, which is a full bar that means nothing. That is every outing, and the few
            single-movement quests besides. */}
        {totalSteps > 1 ? (
          <YStack
            testID="session-progress-bar"
            height={3}
            rounded="10"
            bg="bgOverlay"
            overflow="hidden"
          >
            <YStack
              height={3}
              width={`${progressPercent}%`}
              bg="text"
              opacity={0.55}
              transition={reducedMotion ? undefined : "bouncy"}
            />
          </YStack>
        ) : null}
      </YStack>

      {/* Content-sized on purpose — no flex. The hero above is the only elastic child, so this
          column's height is exactly what its children need and the CTA can never be pushed off
          screen. Give this flex back and Yoga splits the screen between it and the hero by grow
          factor instead of by content, which is how the CTA ended up below the fold.
          The boss branch is no exception: the arena grows (`flexGrow`, floored at its art cut), so
          the slack lands in the monster's painting, not as a void around the counter. */}
      <YStack
        px="4"
        pt="4"
        gap="4"
        // Once the hero is capped the slack splits around this block, not around the picture, so
        // the art stays pinned under the HUD.
        style={{ flexShrink: 1, minHeight: 0, marginVertical: "auto" }}
      >
        {/* An outing replaces the countdown entirely: what a hero wants at kilometre three is
            how far they have gone, not how much of a prescribed duration is left. The clock is
            still running underneath — `completeExercise` records the elapsed seconds either
            way — but it is not what the screen is about. */}
        {/* Scrolls only when the column does not fit (a 360x640 screen at a 130% font): it shrinks
            before the hero's floor does, and the CTA below stays pinned. Where it fits it is the
            same content-sized column as before. Top-aligned, so nothing is clipped at the head. */}
        <ScrollView
          testID="session-content-scroll"
          style={{ flexShrink: 1 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <YStack gap="4">
            {isOuting ? <ExpeditionPanel bigOnMap={bigOnMap} /> : null}

            {/* Within-exercise timer progress (only for time-based exercises) */}
            {isTimeBased && !isOuting && (
              <YStack gap="2">
                {/* No label row: the numeral below is the same figure at 72px. */}
                <TimerBar
                  // The phase in progress, like the numeral: each side fills from empty, and the switch
                  // drains its own eight seconds. On the whole clock the switch barely moved, and the
                  // second side opened at two thirds full.
                  value={sideBarValue(side, progress, sideSeconds, secondSideSeconds)}
                  fill={isOvertime ? "success" : inSwitch ? "warning" : "primary"}
                  fillOpacity={isOvertime ? 0.9 : 1}
                  bg="surface2"
                />
              </YStack>
            )}

            {/* Main Content — its own height, no scroll. It used to be a centred ScrollView, and
          centring inside a ScrollView clips the *top* of anything taller than the viewport, so
          the counter lost its head instead of gaining a scrollbar. The hero above is the
          elastic sibling now; if this ever overflows again, it is the hero's floor to lower,
          not a scroll to bring back.
          ponytail: a 640dp screen on a boss fight (fixed-height arena) in overtime with a ghost
          line is the ceiling. Past it, drop the ghost line or shrink the numeral. */}
            <YStack justify="center">
              <YStack items="center" justify="center" gap="2">
                {/* The exercise's name is on the artwork either way now — the hero paints it, and in a
              fight the arena carries it on its own scrim. Nothing repeats it here. */}
                <YStack items="center" gap="2" width="100%">
                  {/* The template named a harder movement and the hero is not on that rung yet
                (issue #33). Named here too: mid-session is where the substitution is felt, and
                a hero who thinks the app got it wrong is a hero who logs a lie. */}
                  {slotCaption(t, currentEx, language) ? (
                    <AppText fontSize={12} color="textSecondary" fontFamily="body" text="center">
                      {slotCaption(t, currentEx, language)}
                    </AppText>
                  ) : null}

                  {/* The written half of "how do I do this?". The picture is the other half, and it
                  is why this opens a modal instead of unfolding text under the counter — the art
                  is already on screen but cropped into a hero, and an accordion could not show
                  it. Tapping the art itself does the same thing; this row is what makes that
                  discoverable. */}
                  {/* Three links about the movement, on one row under its name.
                  "Replace" and "I couldn't do this one" used to sit one line above the
                  full-width Done button, in the landing zone of the thumb that hammers Done
                  between two sets: a mis-tap there swapped the exercise or wrote a failure. They
                  belong with "How to do it", which is the other thing a hero asks about the
                  movement rather than about the set, and the counter now stands between all
                  three and the button.
                  Regular weight: in bold the three wrap at 130 percent on a 360 dp screen, and the
                  second line pushes the counter under Done. */}
                  <XStack items="center" justify="center" gap="3" opacity={0.7} flexWrap="wrap">
                    {instruction?.description ? (
                      <Pressable
                        testID="session-how-to"
                        onPress={handleShowHowTo}
                        hitSlop={12}
                        accessibilityRole="button"
                        accessibilityLabel={t("session.how_to_do_it")}
                      >
                        <AppText py="2" fontSize={12} fontWeight="400" color="textSecondary">
                          {t("session.how_to_do_it")}
                        </AppText>
                      </Pressable>
                    ) : null}

                    {/* Not on an outing: a walk has no movement to swap and no set to fail. */}
                    {isOuting ? null : (
                      <>
                        {/* No "·" between the links: one travelling with the link after it started a
                        wrapped line ("· Je n'ai pas pu"), and the gap already separates them. */}
                        <XStack items="center" gap="3">
                          <Pressable
                            testID="session-swap-exercise"
                            hitSlop={12}
                            onPress={() => {
                              selection();
                              setSwapOpen(true);
                            }}
                            accessibilityRole="button"
                            accessibilityLabel={t("quests.swap_exercise")}
                          >
                            <AppText
                              py="2"
                              fontSize={12}
                              fontWeight="400"
                              color="textSecondary"
                              numberOfLines={1}
                            >
                              {t("session.swap_short")}
                            </AppText>
                          </Pressable>
                        </XStack>

                        <XStack items="center" gap="3">
                          <Pressable
                            testID="session-skip-exercise"
                            hitSlop={12}
                            onPress={handleSkip}
                            accessibilityRole="button"
                            accessibilityLabel={t("session.skip_exercise")}
                          >
                            <AppText
                              py="2"
                              fontSize={12}
                              fontWeight="400"
                              color="textSecondary"
                              numberOfLines={1}
                            >
                              {t("session.skip_exercise")}
                            </AppText>
                          </Pressable>
                        </XStack>

                        {/* The first side gave out before its target: go to the switch now instead of
                    waiting on a clock for a side that is over. Here with the other links, away
                    from Done, which would end the whole set and never offer the second side. */}
                        {/* Mounted for the whole per-side set and live on the first side only: a link that
                    left at the switch would shorten this row and move the counter and Done. Last in
                    the row, so once hidden it leaves no gap. */}
                        {perSideHold ? (
                          <XStack
                            items="center"
                            gap="3"
                            opacity={firstSideLive ? 1 : 0}
                            pointerEvents={firstSideLive ? "auto" : "none"}
                            accessibilityElementsHidden={!firstSideLive}
                            importantForAccessibility={
                              firstSideLive ? "auto" : "no-hide-descendants"
                            }
                          >
                            <Pressable
                              testID="session-next-side"
                              hitSlop={12}
                              disabled={!firstSideLive}
                              onPress={() => {
                                selection();
                                nextSide();
                              }}
                              accessibilityRole="button"
                              accessibilityLabel={t("session.next_side")}
                            >
                              <AppText
                                py="2"
                                fontSize={12}
                                fontWeight="400"
                                color="textSecondary"
                                numberOfLines={1}
                              >
                                {t("session.next_side")}
                              </AppText>
                            </Pressable>
                          </XStack>
                        ) : null}
                      </>
                    )}
                  </XStack>
                </YStack>

                {/* Big Counter — the loudest thing on the screen. The numerals set their own
              lineHeight: the heading default at this size leaves ~50dp of air between the
              figure and its unit label, which read as two separate things. so it needs no outline to be found,
              and on second thought no surface either. The border went first, then this: the box
              was `py="6"` twice over, 64dp of padding wrapped around an 80px numeral that was
              never going to be missed, and those 64dp were the reason the counter overflowed its
              own scroll view and got clipped on a boss fight. The number now sits straight on the
              room's colour — the exercise's muscle tint, or the boss phase — which is what the
              screen was already painting behind the box.

              Overtime loses nothing by it: the flame pair, the "overtime" label and the green
              numeral all still say so, so the state was never carried by the border alone. The
              only surfaces left in here are the two ± buttons, which is right — they are objects
              you press, and the count is not. It is typed into, for the set that went forty past
              the target: an underline says so, not a surface.

              An outing has no counter at all. It is time-based underneath, so this used to show
              a 72px countdown that did not pause while the panel's own moving clock did, then
              turned green and said OVERTIME at the target mark, a verdict on a walk the hero
              was still halfway through. The panel above is the readout. */}
                {isOuting ? null : (
                  <YStack width="100%" items="center" justify="center">
                    {isTimeBased ? (
                      <YStack width="100%" items="center" gap="2">
                        {isOvertime ? (
                          <>
                            {/* Overtime display - counting UP */}
                            <XStack items="center" gap="2">
                              <GameIcon name="flame" size={16} color="success" />
                              <AppText fontSize={14} fontWeight="700" color="textSecondary">
                                {t("session.overtime")}
                              </AppText>
                              <GameIcon name="flame" size={16} color="success" />
                            </XStack>
                            <H1
                              maxFontSizeMultiplier={FONT_CAPS.display}
                              fontSize={72}
                              lineHeight="80px"
                              fontWeight="700"
                              fontFamily="body"
                              fontVariant={["tabular-nums"]}
                              color="success"
                            >
                              {formatOvertime(overtimeSeconds)}
                            </H1>
                            <Paragraph fontWeight="700" color="textSecondary">
                              {t("session.target_reached")}
                            </Paragraph>
                          </>
                        ) : (
                          <>
                            {/* The switch keeps the big figure and counts its own seconds down, bare
                            and orange so it never reads as a side's 0:08. A word in its place left
                            the time to turn in a small line nobody read from the floor. */}
                            {kickingUp || (inSwitch && side) ? (
                              <H1
                                maxFontSizeMultiplier={FONT_CAPS.display}
                                testID={
                                  kickingUp ? "session-kick-up-count" : "session-switch-count"
                                }
                                fontSize={72}
                                lineHeight="80px"
                                fontWeight="700"
                                fontFamily="body"
                                fontVariant={["tabular-nums"]}
                                color="warning"
                              >
                                {String(kickingUp ? leadSeconds : side?.seconds)}
                              </H1>
                            ) : (
                              // Normal countdown
                              <XStack width="100%" items="center" justify="center">
                                <H1
                                  maxFontSizeMultiplier={FONT_CAPS.display}
                                  fontSize={72}
                                  lineHeight="80px"
                                  fontWeight="700"
                                  fontFamily="body"
                                  fontVariant={["tabular-nums"]}
                                  color="text"
                                >
                                  {formatTime(sideRemainingSeconds)}
                                </H1>
                                {/* Where a counted set has its "+", and a button of its size: it is
                                reached for from a plank. Out of the flow, so the figure stays
                                centred and nothing moves when the first side ends. */}
                                {firstSideLive ? (
                                  <YStack position="absolute" r={0} t={0} b={0} justify="center">
                                    <Button
                                      testID="session-extend-side"
                                      // Not `circular`: it forces the size back to 44.
                                      width={56}
                                      height={56}
                                      rounded={28}
                                      p={0}
                                      bg="surface2"
                                      borderWidth={0}
                                      opacity={`${canExtend ? 1 : 0.4} press:0.8`}
                                      scale="press:0.95"
                                      disabled={!canExtend}
                                      aria-disabled={!canExtend}
                                      onPress={() => {
                                        selection();
                                        extendSide();
                                      }}
                                      accessibilityLabel={t("session.extend_side_accessibility")}
                                      accessibilityRole="button"
                                    >
                                      <AppText variant="label" fontWeight="700" color="text">
                                        +10s
                                      </AppText>
                                    </Button>
                                  </YStack>
                                ) : null}
                              </XStack>
                            )}
                            {/* Not "Seconds". The number counts *down* to the target, and the hint
                            below it talks about carrying on past that target, so a caption that
                            only named the unit left the two readings of 0:24 (elapsed? left?)
                            equally available. The audit of 2026-09-10 read it as counting up. */}
                            {/* Not during the switch: its five seconds are not "left of 20 s per
                            side", and the line under the numeral already says what they are. */}
                            {/* The same component in every phase, so the line keeps its height. */}
                            {kickingUp || inSwitch ? (
                              <AppText
                                testID="session-switch-title"
                                fontSize={22}
                                lineHeight="28px"
                                fontWeight="700"
                                color="warning"
                                textTransform="uppercase"
                              >
                                {t(kickingUp ? "session.kick_up" : "session.switch_sides")}
                              </AppText>
                            ) : (
                              <Paragraph lineHeight="28px" fontWeight="700" color="textSecondary">
                                {t("session.seconds_left_of", {
                                  target: formatSlotTarget(
                                    {
                                      target: { ...currentEx.target, value: secondSideSeconds },
                                      exercise: currentEx.exercise,
                                    },
                                    language,
                                  ),
                                })}
                              </Paragraph>
                            )}
                            {/* One line height whatever it says: the art above is the elastic part of
                            the screen, so a line that grows or leaves makes the whole picture jump
                            while the hero is changing sides. */}
                            {side ? (
                              <AppText
                                testID="session-side"
                                lineHeight="28px"
                                // Bigger when it announces something: it is read from the floor.
                                fontSize={switchSoon || secondSideStarting ? 20 : 14}
                                fontWeight="700"
                                color={switchSoon || secondSideStarting ? "warning" : "text"}
                              >
                                {inSwitch
                                  ? t("session.side_two_next")
                                  : switchSoon
                                    ? t("session.side_switch_soon")
                                    : secondSideStarting
                                      ? t("session.side_two_go")
                                      : t("session.side_of", {
                                          side: side.phase === "first" ? 1 : 2,
                                        })}
                              </AppText>
                            ) : null}
                          </>
                        )}
                      </YStack>
                    ) : (
                      <YStack items="center" gap="2">
                        {/* The target, kept on screen: the numeral below follows the hero's taps. */}
                        <AppText fontSize={12} color="textSecondary">
                          {adjustedReps === targetValue
                            ? t("session.objective_label")
                            : t("session.objective_value", { value: targetValue })}
                        </AppText>
                        <XStack items="center" gap="4">
                          <Button
                            size="4"
                            bg="surface2"
                            borderWidth={0}
                            scale="press:0.95"
                            opacity={`${adjustedReps <= 1 ? 0.4 : 1} press:0.8`}
                            circular
                            onPress={() => handleAdjustReps(-1)}
                            disabled={adjustedReps <= 1}
                            aria-disabled={adjustedReps <= 1}
                            accessibilityLabel={t("session.decrease_reps_accessibility")}
                            accessibilityRole="button"
                          >
                            <Minus size={24} color="text" strokeWidth={2.5} />
                          </Button>
                          <YStack
                            items="center"
                            key={reducedMotion ? undefined : stepCount}
                            transition={reducedMotion ? undefined : "bouncy"}
                            scale={reducedMotion ? 1 : "1 enter:1.15"}
                          >
                            <CountInput
                              testID="session-reps-input"
                              value={adjustedReps}
                              onChange={setAdjustedReps}
                              max={TARGET_RANGE.max}
                              fontSize={80}
                              accessibilityLabel={t("session.reps_count_accessibility")}
                            />
                            <Paragraph fontWeight="700" color="textSecondary">
                              {currentEx.exercise.perSide
                                ? t("session.reps_per_side")
                                : t("session.reps")}
                            </Paragraph>
                          </YStack>
                          <Button
                            size="4"
                            bg="surface2"
                            borderWidth={0}
                            opacity="press:0.8"
                            scale="press:0.95"
                            circular
                            onPress={() => handleAdjustReps(1)}
                            accessibilityLabel={t("session.increase_reps_accessibility")}
                            accessibilityRole="button"
                          >
                            <Plus size={24} color="text" strokeWidth={2.5} />
                          </Button>
                        </XStack>
                        {adjustedReps !== targetValue && (
                          <AppText fontSize={12} color="textSecondary">
                            {t("session.adjust_reps_hint")}
                          </AppText>
                        )}
                        {/* In a fight the ± control *is* the decision, so say what it buys: the rule,
                  one rep more and no further, rather than a percentage that climbed with every
                  tap. The reserve line stays above it: the target is the middle of the quest's
                  range, not a record, so "one more" only counts if it leaves margin, and the
                  two read that way stacked. A refused skip keeps the pain rule alone. A target
                  the hero changed still fights on the prescribed one, so the line says where the
                  boss stops counting instead of promising odds on their number. */}
                        {skipRefused ? (
                          <>
                            <AppText
                              fontSize={12}
                              color="textSecondary"
                              style={{ textAlign: "center" }}
                            >
                              {t("session.pain_rule_last")}
                            </AppText>
                            <PainStopLink />
                          </>
                        ) : (
                          <>
                            <AppText
                              fontSize={12}
                              color="textSecondary"
                              style={{ textAlign: "center" }}
                            >
                              {t("session.reserve_hint")}
                            </AppText>
                            {fightLive ? (
                              <AppText
                                fontSize={12}
                                color="textSecondary"
                                style={{ textAlign: "center" }}
                              >
                                {targetChanged
                                  ? t("session.fight_target_changed", {
                                      count: prescribed + DAMAGE_REPS_PAST_TARGET,
                                    })
                                  : t("session.crit_rule_one", {
                                      one: Math.round(CRIT_CHANCE_ONE_REP * 100),
                                    })}
                              </AppText>
                            ) : null}
                          </>
                        )}
                      </YStack>
                    )}
                  </YStack>
                )}

                {/* Hint for time-based exercises: let go at the beep. It used to say the clock keeps
                running past the target, and in a fight that every second past it could crit,
                which paid for holding on after the position had gone. A hold lands whole at its
                target now and nothing more after it. */}
                {/* Not during the switch: the line speaks of a side being timed, and none is. On the
                first side it is wrong too (there is no beep to let go at, the switch comes), so
                it says what comes next. */}
                {isTimeBased && !isOuting && (
                  <AppText fontSize={12} color="textSecondary" style={{ textAlign: "center" }}>
                    {/* Kept, blank, during the switch and the second side up to its target: a line
                    that leaves lets the art above grow, and "keep going past the target" wraps to
                    two lines at a large font, so either one jumps the screen under a hero who is
                    getting into the second side. It comes back once the target is reached. */}
                    {skipRefused
                      ? t("session.pain_rule_last")
                      : inSwitch || (side?.phase === "second" && !isOvertime && !fightLive)
                        ? " "
                        : side?.phase === "first" && !fightLive
                          ? t("session.side_switch_ahead", { seconds: SIDE_SWITCH_SECONDS })
                          : !fightLive
                            ? t("session.hold_release_hint")
                            : targetChanged
                              ? t("session.fight_target_changed_time", { seconds: prescribed })
                              : t("session.hold_fight_hint")}
                  </AppText>
                )}
                {isTimeBased && !isOuting && skipRefused ? <PainStopLink /> : null}

                {bossFight && !fightLive ? (
                  <AppText fontSize={12} color="textSecondary" style={{ textAlign: "center" }}>
                    {t("session.boss_down", { boss: bossDisplayName(bossFight, language) })}
                  </AppText>
                ) : null}

                {/* Which way this set lands, when the monster cares. One line, in the colour of what
                it does: braise for a weak point, ash for armour. */}
                {setStanding ? (
                  <AppText
                    fontSize={12}
                    fontWeight="700"
                    color={
                      bossFight?.weaknessMuscle === targetMuscle ? "primaryText" : "textSecondary"
                    }
                    style={{ textAlign: "center" }}
                  >
                    {setStanding}
                  </AppText>
                ) : null}

                {/* What the hero already did on this movement, and the moment they pass it. Outside
                the reps/time ternary above so one line serves both units, and read straight off
                the quest — `getQuestById` put it there, so nothing is queried mid-workout and a
                recovered session keeps it.

                `liveValue` is what this set would log on the next tap, which is the whole reason
                the record can be announced here rather than on the victory screen.

                Not on an outing: `formatTarget` speaks the units of a prescribed set, so a walk
                got "last time 900s", a duration nobody set out to beat, under a panel that
                measures ground. */}
                {ghost && !isOuting ? (
                  <GhostLine
                    ghost={ghost}
                    type={currentEx.target.type}
                    live={liveValue}
                    objective={targetValue}
                    now={openedAt}
                    perSide={currentEx.exercise.perSide}
                    reducedMotion={reducedMotion}
                  />
                ) : null}
                {/* One sentence when the objective sits under what the hero did last time, so the
                drop is explained instead of read as a mistake. A number the hero set has no
                `targetWhy`, and so no sentence. */}
                {belowLastKey && !inSwitch ? (
                  <AppText fontSize={12} color="textSecondary" style={{ textAlign: "center" }}>
                    {t(belowLastKey, { name: exerciseName })}
                  </AppText>
                ) : null}
              </YStack>
            </YStack>
          </YStack>
        </ScrollView>

        {/* Footer Action */}
        {isOuting ? (
          <OutingFinishButton
            onFinish={handleComplete}
            guarded={pocketLock}
            variant={quest !== null && isOutingSession(quest) ? "outing" : "leg"}
            legLocomotion={currentEx?.exercise.locomotion === "run" ? "run" : "walk"}
          />
        ) : (
          <AppButton
            testID="session-complete-exercise"
            height={64}
            fontSize={24}
            backgroundColor={isPastTarget ? "success" : undefined}
            // Nothing is held yet: a tap would log one second.
            disabled={kickingUp}
            onPress={handleDonePress}
            accessibilityLabel={
              isPastTarget
                ? t("session.finish_exercise_accessibility")
                : t("session.complete_exercise_accessibility")
            }
            accessibilityRole="button"
          >
            {isPastTarget ? t("session.complete_overtime") : t("session.complete_button")}
          </AppButton>
        )}
      </YStack>

      <ExerciseInstructionsModal
        instruction={instruction}
        visible={showHowTo}
        onClose={handleCloseHowTo}
      />

      <SessionSwapSheet
        open={swapOpen}
        onOpenChange={setSwapOpen}
        slot={currentEx}
        language={language}
        onPick={swapCurrentExercise}
      />

      <UpsideDownNotice exercise={currentEx.exercise} />

      {noGps && quest !== null && isTheWholeWalk(quest) ? (
        <OutingDurationSheet open={askingDuration} onClose={() => setAskingDuration(false)} />
      ) : null}

      {/* Last, so it lies over everything, and touches nothing. */}
      <SwitchGlow visible={switchSoon} reducedMotion={reducedMotion} />
    </YStack>
  );
}

/** How long the hero holds before a walk is over. */
const HOLD_TO_FINISH_MS = 800;

/**
 * The name TalkBack announces in its actions menu, and the string the handler matches on. Custom
 * accessibility actions are matched by name, so the two have to be the same constant.
 */
const FINISH_ACTION = "finishOuting";

/** How long the finish confirmation waits for an answer before it closes with nothing written. */
const CONFIRM_FINISH_TIMEOUT_MS = 10_000;

/**
 * How a walk ends: held, not tapped.
 *
 * The phone spends an outing in a pocket, against a leg, screen off but not locked on a device
 * with no secure lock, and the session screen no longer keeps it awake. A tap is what a pocket
 * produces by accident, and the accident here throws away the walk. So the button ends the outing
 * on a hold, and a tap only buzzes.
 *
 * A button that does nothing for 799 ms is indistinguishable from a broken one, so the hold is
 * drawn while it lasts: the finish colour fills the button left to right, and lands with the same
 * heavy haptic every completed set gets. Under reduced motion the fill jumps rather than travels,
 * which is what every other animation on this screen does.
 *
 * TalkBack is the reason there are two ways in. A long press is not reliable under a screen
 * reader, and the notification's own "Finish" action is a version away: without a second path a
 * hero reading the screen could only end a walk by throwing it away. A named accessibility action
 * costs three props and no extra state, which the alternative - a tap plus a confirmation, gated
 * on `AccessibilityInfo.isScreenReaderEnabled()` - does not.
 *
 * The label is the gesture. It said "Finish the outing", which reads as a tap, and a tap is the
 * one thing this button refuses: heroes pressed it, felt a buzz and decided it was broken. Now it
 * says "Hold to finish", and the name TalkBack offers in its actions menu keeps the plain verb,
 * because there the action is chosen rather than held.
 */
function OutingFinishButton({
  onFinish,
  guarded,
  variant,
  legLocomotion,
}: {
  onFinish: () => void;
  /** The pocket guard: the screen stays on on foot, so the hold alone does not end anything. */
  guarded: boolean;
  /** `leg` on a mixed quest, where the hold ends the walk or run stretch and not the outing. */
  variant: "outing" | "leg";
  legLocomotion: "walk" | "run";
}) {
  const { t } = useTranslation();
  const { selection, heavyImpact } = useHaptics();
  const reducedMotion = useReducedMotion();

  // The confirmation. A pocket that held the button for 800 ms has a finger still down, and a
  // centred modal button needs a new touch; unanswered, it closes by itself and nothing was
  // written. The outing keeps tracking the whole time.
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!asking) return;
    const timer = setTimeout(() => setAsking(false), CONFIRM_FINISH_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [asking]);
  const requestFinish = () => {
    if (!guarded) {
      onFinish();
      return;
    }
    // Felt, so a pocket that triggered it is noticed.
    heavyImpact();
    setAsking(true);
  };

  const fill = useSharedValue(0);
  const fillStyle = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));

  const label = t("session.expedition_finish");
  const [width, setWidth] = useState(0);
  // 20 and not 24: "Maintiens pour terminer" is the long form, and it has to hold one line on a
  // 320dp screen.
  const holdLabel = (color: "onPrimary" | "bgDark") => (
    <AppText color={color} fontFamily="heading" fontSize={20} fontWeight="700" numberOfLines={1}>
      {t("session.expedition_hold_to_finish")}
    </AppText>
  );

  return (
    <>
      <Pressable
        testID="session-complete-exercise"
        // The fill travels even under reduced motion, and takes exactly as long either way.
        //
        // It is not decoration: it is the only thing that says the thumb is being counted, and a
        // button that does nothing for 799 ms is indistinguishable from a broken one. Jumping
        // straight to full on press was worse than nothing, painting the button in the colour that
        // means "done" everywhere else on this screen, at the moment nothing had been done.
        //
        // Reduced motion asks for no travel that carries no information. This one carries the only
        // information there is, so what it drops instead is the springy retreat: releasing puts it
        // back at once rather than gliding.
        onPressIn={() => {
          fill.value = withTiming(1, { duration: HOLD_TO_FINISH_MS });
        }}
        onPressOut={() => {
          fill.value = reducedMotion ? 0 : withTiming(0, { duration: 150 });
        }}
        // A tap is the wrong gesture, not a failed one: it answers, and the fill it starts is the
        // lesson. Nothing is written.
        onPress={() => selection()}
        onLongPress={requestFinish}
        delayLongPress={HOLD_TO_FINISH_MS}
        accessibilityRole="button"
        accessibilityLabel={t("session.expedition_hold_to_finish_a11y")}
        accessibilityActions={[{ name: FINISH_ACTION, label }]}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === FINISH_ACTION) requestFinish();
        }}
      >
        <YStack
          height={64}
          rounded="3"
          bg="primary"
          overflow="hidden"
          items="center"
          justify="center"
          onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        >
          {holdLabel("onPrimary")}
          {/* The sweep carries its own copy of the label, in ink: no single label colour reads on
            both the braise and the green (cream on green is 2.3:1), and the plate that used to
            solve it put a black box in the middle of the button. The copy is laid out at the
            button's full width, so the two labels coincide and the sweep's edge recolours the
            letters as it crosses them. */}
          <Animated.View
            style={[
              { position: "absolute", left: 0, top: 0, bottom: 0, overflow: "hidden" },
              fillStyle,
            ]}
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <YStack width={width} flex={1} bg="success" items="center" justify="center">
              {holdLabel("bgDark")}
            </YStack>
          </Animated.View>
        </YStack>
      </Pressable>
      <ConfirmDialog
        open={asking}
        title={t(
          variant === "outing"
            ? "session.expedition_finish_confirm_title"
            : "session.expedition_leg_confirm_title",
        )}
        body={t(
          variant === "outing"
            ? "session.expedition_finish_confirm_body"
            : `session.expedition_leg_confirm_body_${legLocomotion}`,
        )}
        confirmLabel={t(
          variant === "outing"
            ? "session.expedition_notification_finish"
            : "session.expedition_leg_confirm_done",
        )}
        cancelLabel={t("session.expedition_finish_confirm_keep")}
        onConfirm={() => {
          setAsking(false);
          onFinish();
        }}
        onCancel={() => setAsking(false)}
      />
    </>
  );
}
