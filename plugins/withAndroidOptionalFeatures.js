const { withAndroidManifest } = require("expo/config-plugins");

/**
 * Tell Google Play that no hardware feature is a requirement to install.
 *
 * Play filters the store by `<uses-feature>`, and it infers some on its own: `screenOrientation
 * ="portrait"` implies `android.hardware.screen.portrait`, and the location permissions imply
 * `android.hardware.location` (plus `.gps` for the fine one), all *required*. That hides the app
 * from Chromebooks and landscape-only tablets, and from devices without GPS, while the app runs
 * on them: the GPS outing is one feature among many, and training needs none of it.
 * `aapt2 dump badging` on a release APK lists them as `uses-implied-feature`.
 *
 * Camera and autofocus are already declared optional by modules/bati-scanner.
 * F-Droid does not filter on features, so this changes nothing there.
 *
 * `__tests__/android-adaptive.test.ts` asserts the committed manifest carries them.
 */
const OPTIONAL = [
  "android.hardware.screen.portrait",
  "android.hardware.location",
  "android.hardware.location.gps",
  // maplibre declares it optional today; stated here so a library bump cannot make it required.
  "android.hardware.wifi",
];

module.exports = function withAndroidOptionalFeatures(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    manifest["uses-feature"] = manifest["uses-feature"] ?? [];
    for (const name of OPTIONAL) {
      if (manifest["uses-feature"].some((f) => f.$?.["android:name"] === name)) continue;
      manifest["uses-feature"].push({ $: { "android:name": name, "android:required": "false" } });
    }
    return cfg;
  });
};
