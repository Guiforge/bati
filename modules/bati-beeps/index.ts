import { requireOptionalNativeModule } from "expo";

/** The countdown beeps (see BatiBeepsModule.kt): a SoundPool, no MediaSession, no audio focus. */
export type BatiBeeps = {
  /** Decodes the cues. Idempotent. */
  load(): void;
  /** Plays one cue; silent when unknown or still decoding. */
  play(cue: string): void;
};

/** The module, or null on a build without it (jest, web). */
export function batiBeeps(): BatiBeeps | null {
  return requireOptionalNativeModule<BatiBeeps>("BatiBeeps");
}
