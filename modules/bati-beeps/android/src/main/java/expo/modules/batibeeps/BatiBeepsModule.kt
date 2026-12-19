package expo.modules.batibeeps

import android.content.Context
import android.media.AudioAttributes
import android.media.SoundPool
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.ConcurrentHashMap

/**
 * The session sounds, through a SoundPool and nothing else.
 *
 * They used to go through expo-audio, and every `AudioPlayer` there builds a media3 MediaSession
 * with no option to opt out. Three beep players meant three active sessions, and Android hands the
 * headset's play/pause to the app that last played: after one countdown, the hero's headset
 * buttons stopped reaching Spotify and poked a paused tick instead (P-03, 2026-11-30, seen in
 * `dumpsys media_session` on a Fairphone 6).
 *
 * A SoundPool owns no MediaSession and requests no audio focus, so the beeps play under the
 * hero's music without pausing it and the headset keeps talking to the music app. USAGE_MEDIA
 * puts them on the media volume, which a phone on vibrate does not mute.
 */
class BatiBeepsModule : Module() {
  @Volatile private var pool: SoundPool? = null

  // The JS thread writes and reads these, SoundPool's load callback and OnDestroy run elsewhere.

  /** Cue name to SoundPool sample id. A sample still decoding plays nothing, which is the contract. */
  private val samples = ConcurrentHashMap<String, Int>()

  /**
   * Sample ids whose decode failed. Ids, not cue names: the decode can finish before `load` has
   * stored the id under its cue. `play` throws once for each, so JS reports it.
   */
  private val failed = ConcurrentHashMap.newKeySet<Int>()

  override fun definition() =
    ModuleDefinition {
      Name("BatiBeeps")

      /**
       * Decodes the cues once. Repeat calls do nothing: the pool lives as long as the module.
       * Throws rather than going quiet, so `src/sounds.ts` reports a hero whose beeps cannot load.
       */
      Function("load") {
        if (pool == null) {
          load(appContext.reactContext ?: throw Exceptions.ReactContextLost())
        }
      }

      /**
       * Fire and forget. An unknown cue, or one still decoding, is silent. A cue whose decode
       * failed throws once, so the failure reaches `reportError` without one report per beep.
       */
      Function("play") { cue: String ->
        val id = samples[cue]
        if (id != null && failed.remove(id)) {
          samples.remove(cue)
          throw BeepLoadException(cue)
        }
        if (id != null) pool?.play(id, 1f, 1f, 1, 0, 1f)
      }

      OnDestroy {
        pool?.release()
        pool = null
        samples.clear()
        failed.clear()
      }
    }

  private fun load(context: Context) {
    val made =
      SoundPool
        .Builder()
        .setMaxStreams(2)
        .setAudioAttributes(
          AudioAttributes
            .Builder()
            .setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build(),
        ).build()
    // `load` returning an id only means the file was queued; the decode reports here, later.
    made.setOnLoadCompleteListener { _, sampleId, status ->
      if (status != 0) failed.add(sampleId)
    }
    for ((cue, res) in CUES) {
      val id = made.load(context, res, 1)
      if (id == 0) {
        made.release()
        samples.clear()
        throw BeepLoadException(cue)
      }
      samples[cue] = id
    }
    pool = made
  }

  private companion object {
    // `<pack>_<cue>`: the packs of constants/soundPacks.ts, the cues of src/sounds.ts.
    val CUES =
      mapOf(
        "wood_tick" to R.raw.beep_wood_tick,
        "wood_go" to R.raw.beep_wood_go,
        "wood_switch" to R.raw.beep_wood_switch,
        "wood_done" to R.raw.beep_wood_done,
        "wood_end" to R.raw.beep_wood_end,
        "soft_tick" to R.raw.beep_soft_tick,
        "soft_go" to R.raw.beep_soft_go,
        "soft_switch" to R.raw.beep_soft_switch,
        "soft_done" to R.raw.beep_soft_done,
        "soft_end" to R.raw.beep_soft_end,
        "beeps_tick" to R.raw.beep_beeps_tick,
        "beeps_go" to R.raw.beep_beeps_go,
        "beeps_switch" to R.raw.beep_beeps_switch,
        "beeps_done" to R.raw.beep_beeps_done,
        "beeps_end" to R.raw.beep_beeps_end,
      )
  }
}

private class BeepLoadException(
  cue: String,
) : CodedException("ERR_BEEP_LOAD", "SoundPool could not load the $cue cue", null)
