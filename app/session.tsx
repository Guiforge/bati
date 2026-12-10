import { useKeepAwake } from "expo-keep-awake";
import { Redirect } from "expo-router";
import { useEffect } from "react";
import { BackHandler } from "react-native";
import { YStack } from "tamagui";
import { ActiveExerciseView } from "@/components/session/ActiveExerciseView";
import { BossTauntOverlay } from "@/components/session/BossTauntOverlay";
import { CancelStartBanner } from "@/components/session/CancelStartBanner";
import { CountdownView } from "@/components/session/CountdownView";
import { FocusView } from "@/components/session/FocusView";
import { PainStopView } from "@/components/session/PainStopView";
import { PausedOverlay } from "@/components/session/PausedOverlay";
import { RestView } from "@/components/session/RestView";
import { VictoryView } from "@/components/session/VictoryView";
import { WarmupView } from "@/components/session/WarmupView";
import { useBossHitHaptics } from "@/hooks/useBossHitHaptics";
import { screenStaysOn } from "@/src/gps/liveFigures";
import { useExpeditionStore } from "@/stores/expedition";
import { useSessionStore } from "@/stores/session";

/**
 * The screen stays lit for a workout, and for an outing only when the hero chose it.
 *
 * `useKeepAwake()` is a hook, so it cannot be put behind an `if`; a child that exists only when
 * `screenStaysOn` says so can. An outing is off by default: the phone spends the hour in a
 * pocket, where a lit screen is battery and an unlocked handset against a thigh, and letting the
 * OS lock it is the pocket lock (premise 7). A hero who clipped the phone to a handlebar can keep
 * it lit for that activity, on this phone (Settings, "Affichage des sorties"); on foot the pocket
 * guard then replaces the OS lock (a confirmation to finish, a map that ignores fingers). The
 * tracking is held up by the foreground service alone, which is what the privacy page says.
 */
function KeepAwake() {
  useKeepAwake();
  return null;
}

export default function SessionScreen() {
  const status = useSessionStore((s) => s.status);
  const prePauseStatus = useSessionStore((s) => s.prePauseStatus);
  const quest = useSessionStore((s) => s.quest);
  const painStop = useSessionStore((s) => s.stopReason === "pain");
  const pauseSession = useSessionStore((s) => s.pauseSession);
  const resumeSession = useSessionStore((s) => s.resumeSession);
  const currentRoundIndex = useSessionStore((s) => s.currentRoundIndex);
  const currentExerciseIndex = useSessionStore((s) => s.currentExerciseIndex);
  const focusMode = useSessionStore((s) => s.focusMode);
  const view = useExpeditionStore((s) => s.view);
  useBossHitHaptics();

  // Handle Android Hardware Back Button
  useEffect(() => {
    const onBackPress = () => {
      if (
        status === "warmup" ||
        status === "countdown" ||
        status === "running" ||
        status === "resting"
      ) {
        pauseSession();
        return true; // Prevent default behavior (exit)
      }
      // Paused: leaving the screen would leave the session open in the background (a quest's
      // timers, an outing's GPS) with nothing on Home to say so. A session ends by a button;
      // back on the pause overlay is "resume".
      if (status === "paused") {
        resumeSession();
        return true;
      }
      // Finished: let the victory screen handle navigation.
      return false;
    };

    const subscription = BackHandler.addEventListener("hardwareBackPress", onBackPress);
    return () => subscription.remove();
  }, [status, pauseSession, resumeSession]);

  // Safety check: Redirect if no active quest (e.g. user navigated here manually or reload)
  // We allow "finished" status to stay so the Victory screen persists.
  if (!quest && status !== "finished") {
    return <Redirect href="/" />;
  }

  // Determine what to show underneath the overlay if paused
  const displayStatus = status === "paused" ? prePauseStatus : status;

  return (
    <YStack flex={1} bg="background">
      {quest !== null && screenStaysOn(quest, view) && <KeepAwake />}
      <BossTauntOverlay />
      {displayStatus === "warmup" && <WarmupView />}
      {displayStatus === "countdown" && <CountdownView />}
      {/* Keyed on the step: with restSeconds 0 the store goes running -> running without a rest
          screen in between, so the view stayed mounted and its rep counter kept the previous
          exercise's value instead of the new target. */}
      {displayStatus === "running" &&
        (focusMode ? (
          <FocusView key={`${currentRoundIndex}:${currentExerciseIndex}`} />
        ) : (
          <ActiveExerciseView key={`${currentRoundIndex}:${currentExerciseIndex}`} />
        ))}
      {displayStatus === "resting" && (focusMode ? <FocusView /> : <RestView />)}
      {status === "finished" && (painStop ? <PainStopView /> : <VictoryView />)}

      {/* Overlay sits on top of the active view when paused */}
      <PausedOverlay />

      {/* Absolute, so the five seconds it lives never move the figure underneath it. */}
      <CancelStartBanner />
    </YStack>
  );
}
