// Gives expo-image's view a `hardwareBitmaps` prop, right after install, so the village map can
// have Glide decode its images as hardware bitmaps.
//
// Glide 5 makes hardware decoding opt-in (Downsampler.ALLOW_HARDWARE_CONFIG defaults to false) and
// expo-image never opts in, so every image is a software bitmap: a malloced copy, and a texture
// HWUI uploads during each frame's sync whenever the app's images exceed its resource budget
// (twelve screens). On the Fairphone 6 the village map held 170 MiB of them at zoom level 1 and
// every frame paid the upload, 400 ms frames (perf/M9-20261129); with hardware bitmaps the same
// scene ran at 34 ms (perf/HW-20261129, PLAN.md item 1.1, DECISIONS.md rows 9 and 12).
//
// It is a prop, off by default, and only the village's hosts set it: react-native-view-shot draws
// the share cards on a software Canvas, which refuses hardware bitmaps, and loadAsync's results
// are read back with toBitmap(). Nothing else in the app changes.
//
// The view skips a hardware bitmap drawn on a software canvas instead of crashing.
//
// The pinned expo-image version does not move, so the SDK's native module pin holds; F-Droid runs
// this through `npm ci` like strip-play-services.mjs. Each anchor is checked: an expo-image bump
// that moves one fails the install instead of dropping the prop in silence.
// `__tests__/expo-image-hardware-bitmaps.test.ts` reads the installed files.

import * as fs from "node:fs";

const DIR = "node_modules/expo-image/android/src/main/java/expo/modules/image";
const EDITS = [
  {
    file: `${DIR}/ExpoImageViewWrapper.kt`,
    anchor: "import com.bumptech.glide.load.resource.bitmap.DownsampleStrategy\n",
    add: "import com.bumptech.glide.load.resource.bitmap.Downsampler\n",
  },
  {
    file: `${DIR}/ExpoImageViewWrapper.kt`,
    anchor: "  internal var decodeFormat: DecodeFormat = DecodeFormat.ARGB_8888\n",
    add: "  internal var hardwareBitmaps: Boolean = false\n",
  },
  {
    file: `${DIR}/ExpoImageViewWrapper.kt`,
    anchor: "      .priority(this@ExpoImageViewWrapper.priority.toGlidePriority())\n",
    add: "      .set(Downsampler.ALLOW_HARDWARE_CONFIG, hardwareBitmaps)\n",
  },
  {
    file: `${DIR}/ExpoImageModule.kt`,
    anchor: '      Prop("decodeFormat") { view: ExpoImageViewWrapper, format: DecodeFormat? ->\n',
    add: '      Prop("hardwareBitmaps") { view: ExpoImageViewWrapper, on: Boolean? ->\n        view.hardwareBitmaps = on == true\n      }\n\n',
    before: true,
  },
  {
    // A view with a colour filter is a hardware layer, and while a screen transitions the stack
    // can draw it through View's software drawing cache, a Canvas that refuses hardware bitmaps
    // (IllegalArgumentException, map to chronicle). That frame is a cache the layer repaints.
    file: `${DIR}/ExpoImageView.kt`,
    anchor: "    super.draw(canvas)\n",
    add: "    if (!canvas.isHardwareAccelerated && (drawable as? BitmapDrawable)?.bitmap?.config == android.graphics.Bitmap.Config.HARDWARE) return\n",
    before: true,
  },
];

for (const { file, anchor, add, before } of EDITS) {
  // Absent in a partial install, and there is nothing to do then.
  if (!fs.existsSync(file)) continue;
  const source = fs.readFileSync(file, "utf8");
  if (source.includes(add)) continue;
  if (!source.includes(anchor)) {
    console.error(
      `expo-image-hardware-bitmaps: anchor not found in ${file}; expo-image changed, re-read the script`,
    );
    process.exit(1);
  }
  fs.writeFileSync(file, source.replace(anchor, before ? add + anchor : anchor + add));
}
