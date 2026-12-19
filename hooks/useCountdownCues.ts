import { useEffect, useRef } from "react";
import { type Cue, playCue, warm } from "@/src/sounds";
import { useSettingsStore } from "@/stores/settings";

/**
 * Beep the last three seconds of a timer, and once more on zero.
 *
 * Written once and called from all three timed views rather than copied into each: the four lines
 * of counting are the easy half, and the `previousRef` lifecycle around them is where the mistakes
 * live — three copies would be three places to get the negative-seconds guard wrong.
 *
 * The caller passes `remainingSeconds` straight from `useSessionTimer`, which needs no guard of
 * its own for the cases that look like they need one:
 *
 * - **Overtime.** A timed exercise keeps counting past its target, so `remainingSeconds` goes
 *   negative. `-1` and below match neither branch: the cue fires once at zero and the set stays
 *   silent for as long as the hero holds it.
 * - **Rep-based exercises.** No timer runs, so `remainingSeconds` is a constant `0`. That is the
 *   one value the mount must stay quiet on (see below), which is why this takes no `isTimeBased`
 *   parameter — lucky, since `ActiveExerciseView` computes it below an early return.
 * - **Pause.** `resumeSession` shifts `timerStartTimestamp` by the paused duration, so the count
 *   is monotonically non-increasing across a pause. It can repeat a value — caught by the change
 *   test — but never climbs back through 3-2-1.
 * - **A jump.** Android stops the 10 Hz interval while the app is backgrounded, and React batches
 *   a burst of updates into one render, so a resume arrives as one large step. The range test
 *   handles it: a rest that slept through 3-2-1 announces its zero and nothing else.
 *
 * The two crossings that *do* repeat are meant to: `addRestTime(+30)` during a rest, and the
 * remount `ActiveExerciseView` does per exercise.
 *
 * `zeroCue` is what the zero sounds like, so a hero who is not looking knows what just changed:
 * `"go"` starts an effort, `"done"` ends one. A per-side hold counts down to its halfway mark with
 * `"switch"`, through this same hook, so the guards above hold for the switch too.
 *
 * `null` means "no countdown here", and is not the same as a countdown at zero. The two used to
 * share the value 0, so any countdown that stopped being one (a warm-up step that is no longer
 * per side, a hold swapped for a counted movement) moved from, say, -15 to 0 and sounded its zero:
 * a switch cue laid 40 ms over the step's real "go". Null is silent and forgets the last value, so
 * the countdown that follows starts as a mount.
 */
export function useCountdownCues(remainingSeconds: number | null, zeroCue: Cue = "go"): void {
  const soundEnabled = useSettingsStore((s) => s.soundEnabled);
  const soundPack = useSettingsStore((s) => s.soundPack);
  // `null` until the first run, which is what tells a mount apart from a tick.
  const previousRef = useRef<number | null>(null);

  useEffect(() => {
    if (soundEnabled) warm();
  }, [soundEnabled]);

  useEffect(() => {
    if (remainingSeconds === null) {
      previousRef.current = null;
      return;
    }
    const previous = previousRef.current;
    // Updated before the enabled check, deliberately: turning sound on at 0:02 should be heard
    // as "1", not as "2" and "1" fired back to back once the effect re-runs.
    previousRef.current = remainingSeconds;
    if (!soundEnabled || remainingSeconds === previous) return;

    // A mount inside the last three seconds still counts: `CountdownView` used to open on exactly
    // 3, and a session resumed from a pause late in a wait still does, so a blanket "the mount is
    // silent" rule would show a 3 on screen and beep only twice. Zero is the exception, and the
    // only one that matters: a rep-based exercise parks there forever, and so does a wait for GO
    // (no clock), and neither must ever sound like a set that just ended.
    if (previous === null && remainingSeconds === 0) return;

    if (remainingSeconds >= 1 && remainingSeconds <= 3) playCue("tick", soundPack);
    else if (remainingSeconds === 0) playCue(zeroCue, soundPack);
  }, [remainingSeconds, soundEnabled, soundPack, zeroCue]);
}
