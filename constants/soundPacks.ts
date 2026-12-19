/**
 * The session sound packs. Each id has its five cues in `modules/bati-beeps` (`beep_<pack>_<cue>`),
 * built by `scripts/generate-sounds.py`. The first one is the default. A hero
 * from before the packs starts on `beeps`, written by migration 0093.
 */
export const SOUND_PACK_IDS = ["wood", "soft", "beeps"] as const;
export type SoundPackId = (typeof SOUND_PACK_IDS)[number];
