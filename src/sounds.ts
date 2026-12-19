import type { Niveaux } from "@/components/village/engine/runtime/villageSound";
import type { SoundPackId } from "@/constants/soundPacks";
import { batiBeeps } from "@/modules/bati-beeps";
import { reportError } from "@/src/reportError";

/**
 * The session sounds, and the only place in the app that touches audio.
 *
 * Audio has been here twice before, both times through a library that wanted to be a media
 * player. First a `SOUNDS` map whose every entry was `null`, with `expo-audio` holding a
 * microphone and a foreground media service for it (out in 1.8.1, MR fdroid/fdroiddata!45076).
 * Then `expo-audio` again for these beeps, which built a MediaSession per player and took the
 * hero's headset buttons away from their music app (P-03, 2026-11-30). The beeps now go through
 * `modules/bati-beeps`, a SoundPool that owns no session and asks for no focus.
 *
 * `go` starts an effort, `done` ends one, `switch` changes sides, `end` closes the session. The
 * module names a sample `<pack>_<cue>`, its file `beep_<pack>_<cue>.ogg` in its `res/raw`.
 */
export type Cue = "tick" | "go" | "switch" | "done" | "end";

// The module is asked once and kept: `warm()` has several callers, and ActiveExerciseView
// remounts per exercise.
let warmed = false;

/**
 * Decode the cues before anything needs to be heard.
 *
 * Doing this on the first beep would lose it: a sample still decoding plays nothing, so the "3" of
 * the first rest would go missing. Every screen that plays a cue calls it first, and only with the
 * sounds on, so a hero who has switched them off never reaches the audio stack at all.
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

/**
 * Play one cue. Never throws: a beep that will not play must not take a workout down.
 *
 * The pack is handed in, not read from the settings store: the village engine imports this module,
 * and the store would bring the database into it.
 */
export function playCue(cue: Cue, pack: SoundPackId): void {
  // Cold means the sounds are off, or the load failed and was reported.
  if (!warmed) return;
  try {
    batiBeeps()?.play(`${pack}_${cue}`);
  } catch (error) {
    reportError("sound.play", error);
  }
}

// ---- The village (T32): silent for now ----
// ponytail: the village's ground sound, forge, mill and anvil blow ran on expo-audio, which is out
// (a MediaSession per player took the hero's headset buttons, P-03). They are no-ops until the
// loops are ported to `modules/bati-beeps` or another player that owns no session; the callers and
// the files under assets/sounds/village stay, so the port only has to fill these two bodies.

/** The volumes the village should have. Silent until the native port. */
export function setVillage(_niveaux: Niveaux): void {
  // silent on purpose, see above
}

/** The anvil blow of a building's reveal (T37). Silent until the native port. */
export function playHit(): void {
  // silent on purpose, see above
}
