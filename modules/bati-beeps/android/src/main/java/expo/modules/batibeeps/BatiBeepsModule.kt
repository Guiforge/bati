package expo.modules.batibeeps

import android.media.AudioAttributes
import android.media.SoundPool
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * The session countdown beeps, through a SoundPool and nothing else.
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
  private var pool: SoundPool? = null

  /** Cue name to SoundPool sample id. A sample still decoding plays nothing, which is the contract. */
  private val samples = mutableMapOf<String, Int>()

  override fun definition() =
    ModuleDefinition {
      Name("BatiBeeps")

      /** Decodes the three cues once. Repeat calls do nothing: the pool lives as long as the module. */
      Function("load") {
        if (pool != null) return@Function
        val context = appContext.reactContext ?: return@Function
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
        for ((cue, res) in CUES) samples[cue] = made.load(context, res, 1)
        pool = made
      }

      /** Fire and forget. An unknown cue, or one played before `load`, is silent. */
      Function("play") { cue: String ->
        val id = samples[cue] ?: return@Function
        pool?.play(id, 1f, 1f, 1, 0, 1f)
      }

      OnDestroy {
        pool?.release()
        pool = null
        samples.clear()
      }
    }

  private companion object {
    // Names match `Cue` in src/sounds.ts. `beep_` because `switch` alone is a Java keyword,
    // which aapt refuses as a resource name.
    val CUES =
      mapOf(
        "tick" to R.raw.beep_tick,
        "go" to R.raw.beep_go,
        "switch" to R.raw.beep_switch,
      )
  }
}
