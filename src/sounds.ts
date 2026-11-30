import { batiBeeps } from "@/modules/bati-beeps";
import { reportError } from "@/src/reportError";

/**
 * The session countdown beeps, and the only place in the app that touches audio.
 *
 * Audio has been here twice before, both times through a library that wanted to be a media
 * player. First a `SOUNDS` map whose every entry was `null`, with `expo-audio` holding a
 * microphone and a foreground media service for it (out in 1.8.1, MR fdroid/fdroiddata!45076).
 * Then `expo-audio` again for these beeps, which built a MediaSession per player and took the
 * hero's headset buttons away from their music app (P-03, 2026-11-30). The beeps now go through
 * `modules/bati-beeps`, a SoundPool that owns no session and asks for no focus.
 *
 * The cue names are the module's: each maps to a `beep_<cue>.wav` in its `res/raw`.
 */
export type Cue = "tick" | "go" | "switch";

// The module is asked once and kept: `warm()` is a mount effect in two views, and
// ActiveExerciseView remounts per exercise.
let warmed = false;

/**
 * Decode the cues before anything needs to be heard.
 *
 * Doing this on the first beep would lose it: a sample still decoding plays nothing, so the "3" of
 * the first rest would go missing. Called from `useCountdownCues` on mount, so a hero who has
 * switched the beeps off never reaches the audio stack at all.
 */
export function warm(): void {
  if (warmed) return;
  try {
    batiBeeps()?.load();
    warmed = true;
  } catch (error) {
    // Left cold, so the next session view's mount tries again: a context lost at startup is
    // not a reason for a whole process without beeps.
    reportError("sound.warm", error);
  }
}

/** Play one cue. Never throws: a beep that will not play must not take a workout down. */
export function playCue(cue: Cue): void {
  // `warm()` always runs first, from a mount effect seconds before any second ticks over.
  if (!warmed) return;
  try {
    batiBeeps()?.play(cue);
  } catch (error) {
    reportError("sound.play", error);
  }
}
