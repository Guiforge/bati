import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { H1, XStack, YStack } from "tamagui";
import { AppButton } from "@/components/common/AppButton";
import { AppText } from "@/components/common/AppText";
import { Button } from "@/components/common/Button";
import { FONT_CAPS } from "@/components/common/fontCaps";
import { Pause, SkipBack, SkipForward } from "@/components/icons";
import { getExerciseAsset } from "@/constants/assetMap";
import { secondsAhead } from "@/constants/warmup";
import { type Exercise, listExercises, officialByName } from "@/db/exercises";
import { SECONDS_SUFFIX } from "@/db/targets";
import { useCountdownCues } from "@/hooks/useCountdownCues";
import { useHaptics } from "@/hooks/useHaptics";
import { describeExercise } from "@/hooks/useSessionInstructions";
import { formatTime, useSessionTimer } from "@/hooks/useSessionTimer";
import { useSetAside } from "@/hooks/useSetAside";
import { useSideSwitch } from "@/hooks/useSideSwitch";
import { useSessionStore } from "@/stores/session";
import { useSettingsStore } from "@/stores/settings";
import { MovementDescription, PrepView } from "./PrepView";
import { TimerBar } from "./TimerBar";

/**
 * The dynamic warm-up, before the start screen (roadmap §14 H2).
 *
 * Every movement is two screens: the wait, which shows what the movement is before its clock
 * runs, then the movement itself. The first wait is ten seconds or GO (`prepMode`; always GO for the
 * hero's very first session), the ones
 * after it the transition chosen in Settings (`warmupTransition`, issue #198), which can also be
 * off. Nothing advances by touch otherwise: a phone on the floor gets the whole warm-up hands-free.
 *
 * Movements come from the seeded catalogue, so their names and art are already bilingual and on
 * disk — nothing here is a second kind of content. Nothing is journaled either: the hero's
 * volume, records and boss damage all start at the first real exercise.
 */
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one screen, two states read top-to-bottom
export function WarmupView() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const language = useSettingsStore((s) => s.language);
  const transition = useSettingsStore((s) => s.warmupTransition);
  const sessionsBefore = useSessionStore((s) => s.warmupSessionsBefore);
  const { selection } = useHaptics();

  const warmupIndex = useSessionStore((s) => s.warmupIndex);
  // Built per quest at startSession — a squat day and a handstand day do not warm up the same.
  const warmupSequence = useSessionStore((s) => s.warmupSequence);
  const warmupPrep = useSessionStore((s) => s.warmupPrep);
  const timerStartTimestamp = useSessionStore((s) => s.timerStartTimestamp);
  const startWarmupMove = useSessionStore((s) => s.startWarmupMove);
  const nextWarmupStep = useSessionStore((s) => s.nextWarmupStep);
  const previousWarmupStep = useSessionStore((s) => s.previousWarmupStep);
  const skipWarmup = useSessionStore((s) => s.skipWarmup);
  const dropWarmupSteps = useSessionStore((s) => s.dropWarmupSteps);
  const { setAside } = useSetAside();
  const pauseSession = useSessionStore((s) => s.pauseSession);
  const { remainingSeconds, progress } = useSessionTimer();
  // Declared above the auto-advance effect below, the same way `RestView` does it: on the render
  // where a clock hits zero, this one runs first, so the cue starts before the store resets the
  // timer under it. A wait ends like a rest, on "go", and a movement like a timed set, on "done".
  // With the gap off, the end of a movement is the start of the next: only the last one is "done".
  const startsNext =
    warmupPrep || (transition === "off" && warmupIndex < warmupSequence.length - 1);
  useCountdownCues(remainingSeconds, startsNext ? "go" : "done");

  const [catalogue, setCatalogue] = useState<Exercise[]>([]);

  useEffect(() => {
    let cancelled = false;
    listExercises()
      .then((all) => {
        if (!cancelled) setCatalogue(all);
      })
      .catch(() => {
        // Labels fall back to the English constant; the warm-up still runs.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // The clock runs out on its own, which keeps the sequence moving hands-free: a wait that ends
  // starts its movement, a movement that ends opens the next wait.
  //
  // `remainingSeconds` is the only dependency, and the store is read here rather than through the
  // selectors above, on purpose. The render where a movement becomes a wait still shows the
  // movement's zero, because `useSessionTimer` only reads the new timer in its own effect: with
  // `warmupPrep` in this list, that flip re-ran the effect on the stale zero and the wait was
  // skipped before it was ever shown. A clock reaching zero is the event; the rest is state.
  //
  // No clock means the wait is for GO, and a zero that is not a clock must never move anything.
  useEffect(() => {
    if (remainingSeconds > 0) return;
    const session = useSessionStore.getState();
    if (session.status !== "warmup" || session.timerStartTimestamp === null) return;
    if (session.warmupPrep) session.startWarmupMove();
    else session.nextWarmupStep();
  }, [remainingSeconds]);

  const step = warmupSequence[warmupIndex];

  // A warm-up with no step to show is a dead end: the screen renders nothing and no timer ever
  // fires to move it along, so the hero is stranded on black with their session still open.
  // It happened to every recovered warm-up, back when the sequence was not part of the snapshot.
  // Leaving for the start screen is the honest recovery: a warm-up is not journaled anyway.
  useEffect(() => {
    if (!step) skipWarmup();
  }, [step, skipWarmup]);

  // Seed rows only: since `0035` a hero can own a name too, and the warm-up prescribes the
  // seeded movement, and teaching someone their own half-written note would be worse than the
  // English fallback.
  const exercise = step ? officialByName(catalogue, step.exerciseName) : undefined;

  // One-sided movements (`exercises.perSide`) are fifteen seconds a side, switched the same way a
  // quest's per-side hold is: see `useSideSwitch`.
  const perSide = exercise?.perSide === true;
  const sided = !warmupPrep && perSide;
  const half = step ? Math.floor(step.seconds / 2) : 0;
  useSideSwitch(remainingSeconds, half, 0, sided);

  if (!step) return null;

  const instruction = exercise ? describeExercise(exercise, language) : null;
  const label = instruction?.name ?? step.exerciseName;
  const eachSide = perSide ? t("session.each_side", { seconds: half }) : null;
  const switched = sided && remainingSeconds <= half;

  // The whole warm-up still ahead, so "2 of 6" says how long it is rather than how many. The wait
  // on screen is not counted: counted in, the line ticked down before anything had started and the
  // screen read as a movement already running (audit 2026-10-11, F3). The transitions still ahead
  // are, so the line starts on the length the quest screen announced (`WarmupPreview`).
  const later = secondsAhead(warmupSequence.slice(warmupIndex + 1), transition, sessionsBefore);
  const left = (warmupPrep ? step.seconds : Math.max(0, remainingSeconds)) + later;

  const isFirst = warmupIndex === 0;

  return (
    <YStack flex={1} bg="background" pt={insets.top + 16} pb={insets.bottom + 16} px="5" gap="4">
      <XStack justify="space-between" items="center">
        <AppText fontSize={13} fontWeight="700" color="textSecondary" letterSpacing={1}>
          {t("session.warmup_title")}
        </AppText>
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

      {warmupPrep ? (
        <PrepView
          pinned
          kicker={t("session.prep_title", {
            current: warmupIndex + 1,
            total: warmupSequence.length,
          })}
          instruction={instruction}
          fallbackName={label}
          target={eachSide ?? `${step.seconds}${SECONDS_SUFFIX[language]}`}
          remainingSeconds={timerStartTimestamp === null ? null : remainingSeconds}
          onGo={() => {
            selection();
            startWarmupMove();
          }}
          goTestID="session-prep-go"
        />
      ) : (
        <>
          {/* Scrolls rather than overlaps: at a 130% font on a 360x640 screen the movement and its
              description are taller than the space between the header and the step controls, and
              a centred box spilled over both. `flexGrow` keeps it centred while it fits. */}
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }}>
            <YStack style={{ flexGrow: 1 }} items="center" justify="center" gap="4">
              {exercise ? (
                <Image
                  source={getExerciseAsset(exercise.imagePath)}
                  // The second side faces the other way, as in a quest's per-side hold (`ExerciseHero`).
                  style={{
                    width: 180,
                    height: 180,
                    borderRadius: 16,
                    transform: [{ scaleX: switched ? -1 : 1 }],
                  }}
                  contentFit="cover"
                />
              ) : null}

              <YStack items="center" gap="1">
                <AppText
                  testID="warmup-name"
                  fontFamily="heading"
                  fontWeight="700"
                  fontSize={20}
                  color="text"
                  style={{ textAlign: "center" }}
                >
                  {label}
                </AppText>
                {eachSide ? (
                  <AppText
                    testID="warmup-sides"
                    fontSize={15}
                    fontWeight="700"
                    color={switched ? "warning" : "textSecondary"}
                  >
                    {switched
                      ? t("session.switch_sides")
                      : t("session.each_side", { seconds: half })}
                  </AppText>
                ) : null}
              </YStack>

              {/* Still here during the movement: the wait showed it, and a glance mid-movement is
              cheaper than a pause. */}
              {instruction?.description ? (
                <MovementDescription text={instruction.description} />
              ) : null}
            </YStack>
          </ScrollView>
          {/* Pinned under the scroll, not inside it: at 360x640 and a 130% font the picture and the
            description fill the scroll, and the countdown was only reachable by swiping. */}
          <YStack items="center" gap="4">
            <H1
              testID="warmup-clock"
              maxFontSizeMultiplier={FONT_CAPS.display}
              color="text"
              fontFamily="body"
              fontSize={64}
              fontWeight="700"
              fontVariant={["tabular-nums"]}
            >
              {formatTime(Math.max(0, remainingSeconds))}
            </H1>

            <TimerBar value={progress} fill="primary" bg="surface" />
          </YStack>
        </>
      )}

      <XStack items="center" justify="center" gap="5">
        <Button
          testID="session-warmup-prev"
          size="4"
          opacity={`${isFirst ? 0.35 : 1} press:0.7`}
          bg="surface"
          borderWidth={1}
          borderColor="borderStrong"
          circular
          icon={<SkipBack size={20} color="text" />}
          disabled={isFirst}
          aria-disabled={isFirst}
          onPress={() => {
            selection();
            previousWarmupStep();
          }}
          accessibilityLabel={t("session.warmup_prev_accessibility")}
          accessibilityRole="button"
        />

        <YStack items="center" minW={96}>
          <AppText fontSize={13} color="textSecondary">
            {t("session.warmup_step", {
              current: warmupIndex + 1,
              total: warmupSequence.length,
            })}
          </AppText>
          <AppText testID="warmup-left" fontSize={13} color="textSecondary">
            {t("session.warmup_left", { time: formatTime(left) })}
          </AppText>
        </YStack>

        <Button
          testID="session-warmup-next"
          size="4"
          bg="surface"
          borderWidth={1}
          borderColor="borderStrong"
          opacity="press:0.7"
          circular
          icon={<SkipForward size={20} color="text" />}
          onPress={() => {
            selection();
            nextWarmupStep();
          }}
          accessibilityLabel={t("session.warmup_next_accessibility")}
          accessibilityRole="button"
        />
      </XStack>

      {/* Where issue #145 happened: a hero who cannot jump met Star Jump here, had only Next and
          Skip, and skipped every warm-up after. This sets the movement aside for good and moves
          on, so the next warm-up is built without it. A seed row only: the warm-up names nothing
          else, and an unresolved name has nothing to set aside.
          A text action, the shape of the session's own "Replace": it acts for good, and stacked
          as a second outline button over Skip it weighed the same as a one-off skip (UX audit
          on #145). A failed write drops nothing, so the step stays where it was. */}
      {exercise ? (
        <Pressable
          testID="session-warmup-not-for-me"
          hitSlop={12}
          onPress={() => {
            selection();
            // The toast's "Put back" returns it to the list only: this warm-up carries on without
            // the step, and the next one is built with it. Putting the step back mid-way would
            // reshuffle what the hero already saw coming, or arrive after the warm-up has ended.
            setAside(exercise, () => {
              // Nothing on screen to undo: the step is gone from this warm-up either way.
            })
              .then((ok) => {
                if (ok) dropWarmupSteps(new Set([exercise.enName]));
              })
              .catch(() => {
                // Reported by `useSetAside`, which never rejects.
              });
          }}
          accessibilityRole="button"
          style={{ alignSelf: "center" }}
        >
          <AppText py="2" fontSize={14} fontWeight="700" color="textSecondary">
            {t("setAside.not_for_me")}
          </AppText>
        </Pressable>
      ) : null}

      {/* A control, and shaped like one: it used to be the smallest, dimmest text on the screen,
          which is how the hurried-lifter audit found it (2026-09-10). */}
      <AppButton
        testID="session-skip-warmup"
        variant="outline"
        onPress={() => {
          selection();
          skipWarmup();
        }}
        accessibilityRole="button"
      >
        {t("session.warmup_skip")}
      </AppButton>
    </YStack>
  );
}
