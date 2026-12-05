const { withAndroidManifest } = require("expo/config-plugins");

/**
 * Drop the permissions our dependencies request and the app never uses.
 *
 * A release build once asked for **33** permissions, almost none of them this app's doing: libraries
 * declare permissions in their own manifests and the merger unions them all. Twenty of those went
 * when `expo-notifications` was removed — it had been dragging in Firebase, ShortcutBadger and the
 * Play install referrer for the sake of one local reminder. The list is 11 now, and these three are
 * what still has to be said out loud.
 *
 * That list is what a user sees on the install screen, and what
 * [Exodus Privacy](https://reports.exodus-privacy.eu.org) publishes. A long list reads as an app
 * that wants things, and a camera or a microphone it never opens is exactly the shape of what
 * privacy reports flag.
 *
 * `tools:node="remove"` deletes an entry during manifest merging. The library code stays and still
 * compiles; it simply no longer holds a permission it was never asked to exercise. This is the
 * lighter half of the job — removing the dependency removes the code, but a library that stays
 * for one feature should not also carry permissions for four others.
 *
 * Every entry below is justified by what the app actually calls:
 *
 * - **CAMERA** — only `modules/bati-scanner` uses it, and its one screen is behind the multiplayer
 *   flag (`src/multiplayer/flag.ts`). The lot that opens that screen to players deletes this entry,
 *   adds the permission to `fdroid/expected-permissions.txt`, to the test's ALLOWED and to the
 *   privacy policy. A local build testing the scanner sets EXPO_PUBLIC_MULTIPLAYER=1 at prebuild.
 * - **RECORD_AUDIO** — no audio library is a dependency any more: the countdown beeps are a
 *   SoundPool in `modules/bati-beeps`, after `expo-audio` came back once and took the hero's
 *   headset buttons with it. This marker stays as the belt: audio has returned twice already, and
 *   it must never return with a microphone.
 * - **MODIFY_AUDIO_SETTINGS** — what `expo-audio`'s library manifest declared, to change device
 *   audio routing (speakerphone, earpiece). Nothing here does that: a SoundPool plays on the media
 *   stream and needs no permission. Kept stripped so a future library cannot bring it back unseen.
 * - **SYSTEM_ALERT_WINDOW** — drawing over other apps, from the dev-client tooling. Nothing in a
 *   release build has any business with it.
 * - **READ_/WRITE_EXTERNAL_STORAGE** — declared by expo-image-picker and expo-file-system, capped
 *   at API 32. Every photo goes through the system photo picker (`PickVisualMedia`), every backup
 *   and import through the Storage Access Framework, and both hand back a granted `content://`
 *   URI: no storage permission is ever needed. A `file://` intent from an app that targets
 *   API 23 or older is the one thing this costs, on Android 8 and 9 only.
 *
 * If a feature ever needs one of these — taking an avatar photo with the camera, say — delete it
 * from the list rather than working around it. A permission removed here fails silently at
 * runtime, which is a miserable thing to debug from the symptom.
 */
const REMOVE = [
  // Until multiplayer ships. modules/bati-scanner declares it, and a permission on the install screen
  // for a screen nobody can reach is half a feature. See above, and the opt-in below.
  "android.permission.CAMERA",
  "android.permission.RECORD_AUDIO",
  "android.permission.MODIFY_AUDIO_SETTINGS",
  "android.permission.SYSTEM_ALERT_WINDOW",
  "android.permission.READ_EXTERNAL_STORAGE",
  "android.permission.WRITE_EXTERNAL_STORAGE",
];

module.exports = function withAndroidTrimPermissions(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    const remove =
      process.env.EXPO_PUBLIC_MULTIPLAYER === "1"
        ? REMOVE.filter((name) => name !== "android.permission.CAMERA")
        : REMOVE;

    // The merger only understands tools:node once the namespace is declared on the root element.
    manifest.$ = manifest.$ || {};
    manifest.$["xmlns:tools"] = manifest.$["xmlns:tools"] || "http://schemas.android.com/tools";

    const existing = manifest["uses-permission"] || [];
    // Keep anything already present that is not on the list, then add one removal marker each.
    // A marker for a permission no library declares is harmless, so the list needs no maintenance
    // when a dependency stops asking for something.
    manifest["uses-permission"] = [
      ...existing.filter((p) => !remove.includes(p.$?.["android:name"])),
      ...remove.map((name) => ({
        $: {
          "android:name": name,
          "tools:node": "remove",
          // Lint's ScopedStorage check reads the marker as a request for the permission it deletes.
          ...(name.endsWith("_EXTERNAL_STORAGE") ? { "tools:ignore": "ScopedStorage" } : {}),
        },
      })),
    ];

    return cfg;
  });
};
