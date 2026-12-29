# Maestro E2E Tests

This directory contains End-to-End tests using [Maestro](https://maestro.mobile.dev/).

## Prerequisites

1. Install Maestro CLI:

   ```bash
   curl -Ls "https://get.maestro.mobile.dev" | bash
   ```

2. Have an Android emulator or iOS simulator running, **started with a pinned
   locale** so runs reproduce (see [Locale](#locale) below):

   ```bash
   maestro start-device --platform=android --device-locale=en_US
   ```

3. Build and install the app:

   ```bash
   # For Android
   npx expo run:android

   # For iOS
   npx expo run:ios
   ```

## Running Tests

### Run all tests

```bash
maestro test .maestro/
```

### Run a single test

```bash
maestro test .maestro/app-launch.yaml
```

### Run with Maestro Studio (interactive mode)

```bash
maestro studio
```

### The screen must stay awake (important)

A dozing device screenshots as pure black, and every `assertVisible` fails on an element that is
genuinely on screen. It looks exactly like a startup crash. `scripts/maestro.sh` now wakes the
device and sets `svc power stayon usb` before running, but if you drive `maestro` directly:

```bash
adb shell input keyevent KEYCODE_WAKEUP
adb shell svc power stayon usb
```

Symptom to recognise: some flows pass and some fail on the *same* assertion in one run, and the
failure screenshots are entirely black.

### Dev build vs release build (important)

The flows use `launchApp: { clearState: true }`. That works cleanly against a
**release/preview APK** (self-contained JS) — the recommended CI target.

Against a **dev build** (`npx expo run:android`), `clearState` also wipes the
expo-dev-client's saved server URL, so the app boots to the "Development servers"
menu instead of the app. To run locally against a dev build you must have Metro
up and the client pointed at it:

```bash
# 1. Metro
npx expo start --dev-client --port 8081
# 2. Route the device's localhost to the host Metro (physical device or emulator)
adb reverse tcp:8081 tcp:8081
# 3. Load the JS bundle into the client once (or type localhost:8081 → Connect in
#    the dev-launcher menu):
adb shell am start -a android.intent.action.VIEW \
  -d "bati://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8081"
# 4. Then run flows WITHOUT the clearState launch (drive the already-loaded app),
#    or build a release APK for the full clearState flows.
```

## Fast local runs

Measured on 2026-09-13 on a Ryzen 7 7840U laptop: the suite takes 13 to 17 minutes on one
emulator, and the machine is idle through almost all of it. The time goes to Maestro waiting.

**Why it is slow.** Around every tap, Maestro waits for the view tree to stop changing. The
session screen's timer ticks every second and the village's embers loop forever, so on those
screens no tap ever settles: each one sits through Maestro's own ceiling, 10 to 18 s. Two taps
in the session loop were 54% of the suite. Taps on those screens therefore cap
`waitToSettleTimeoutMs: 500` (see `subflows/run-a-session.yaml`). Cap any new tap on a screen
that animates on its own, or it will cost ten seconds.

**Faster taps have a consequence.** A session under two minutes is not saved until the hero taps
"Keep it" (`TRIVIAL_SESSION_SECONDS` in `VictoryView`), and a flow walks one in well under two (1:36 measured).
`run-a-session.yaml` taps `session-victory-keep-short` for that reason. The flows used to pass
only because the wasted seconds pushed every session past two minutes.

**The setup that runs fast:**

```bash
# 1. A release APK under the dev id, for the emulator's ABI. Self-contained JS, so `clearState`
#    works and Metro is not needed. Rebuild after any app change.
cd android && ./gradlew assembleRelease -PbatiLocalId=.dev -PreactNativeArchitectures=x86_64 && cd ..

# 2. An x86_64 emulator on the host GPU. Software rendering (`swangle_indirect`) takes 8 to 12
#    CPU cores and makes animated screens several times slower; `swiftshader_indirect` and
#    `guest` crash outright on emulator 37.1.
emulator -avd <avd> -gpu host -no-snapshot -no-boot-anim &
adb install -r android/app/build/outputs/apk/release/app-release.apk

# 3. Run it.
npm run maestro   # on the emulator this worktree holds, see scripts/emu.sh
```

Keep the device's animations **on**: with the system animation scales at 0,
`village-sheet-check` failed on both runs tried, on a building sheet that did not open. Whether
that was the animations or the app losing the first building tap after a cold start (about one
time in six, see the comment in that flow) is not established.

**Two emulators halve it.** Start a second AVD on another port (`-port 5556`) and split the
suite: `maestro test .maestro/ --shard-split 2 --device emulator-5554,emulator-5556`. Measured
at 432 s against 801 s on one, with the CPU at 20%. That takes both from every other session:
run it only when `scripts/emu.sh list` is empty.

## `testID` convention

Flows target `testID`, never translated text. A flow that taps `text: "Continue"`
breaks the day someone runs the emulator in French — a `testID` never does.

**Rule:** kebab-case, screen-namespaced — `<screen>-<element>`.

| Example | Where |
|---------|-------|
| `onboarding-rule-continue` | second step of the Sage's tour, on the village |
| `home-start-session` | the recommended card, opens its page; `home-start-session-start` is its round button and starts it. Absent the evening of a session |
| `home-done-today` | the card in its place once a session was done today |
| `session-complete-exercise` | active exercise footer |
| `session-victory-continue` | victory screen |
| `tab-train`, `tab-home`, `tab-journal` | bottom tab bar; the village is `tab-home` |
| `train-quests` | switch at the head of the Train tab, to the sessions; the tab opens on the programmes |

`AppButton` spreads its rest props onto the underlying Tamagui `Button`, so
`testID` passes straight through — pass it at the call site, no component
changes needed.

Check what the device actually exposes with `maestro hierarchy`.

## Locale

The app picks its language from the **device** locale (`expo-localization` →
`getDevicePreferredAppLanguage()`), and `clearState: true` wipes any stored
preference. An emulator in `fr_FR` therefore renders a different app than one in
`en_US`.

Maestro has no per-flow locale setting — pin it when the device starts:

```bash
maestro start-device --platform=android --device-locale=en_US
```

For an already-running Android emulator, `adb shell` it or recreate the AVD with
the locale set. The durable fix is the convention above: assert on `testID`, and
locale drift can't fail a flow.

## Test Files

| File | Description |
|------|-------------|
| `app-launch.yaml` | Fresh install boots to the first onboarding screen |
| `main-journey.yaml` | The core loop: onboarding → home → session → victory |
| `explore-tabs.yaml` | Smoke: each of the 5 main tabs renders its screen |
| `journal-after-session.yaml` | A finished session reaches the journal, its report, and the Stats tab |
| `adventure-journey.yaml` | The campaign route into a workout: adventure → step → session |
| `adventure-builder.yaml` | Write a two-step route from the gallery, play step 1, assert the step statuses |
| `oath-flow.yaml` | Swear a preset oath from Home, then find it sworn |
| `session-interruptions.yaml` | Pause, resume, restart the round, and abandon mid-session |
| `big-feast-shown-once.yaml` | The animal's big feast opens on the 8th session and is written to `bigFeastsShown` (read on the dev screen); a 9th session opens none and the key does not move. Dev build, seeded with `scripts/village-states-push.sh a-avant` |
| `subflows/complete-onboarding.yaml` | Reusable onboarding walk, pulled in via `runFlow:` |
| `subflows/complete-a-session.yaml` | Reusable: quest details → whole session → dismiss victory |

Two journeys are deliberately **not** end-to-end tested, because a device flow cannot
observe them and unit tests can:

- **crash recovery** mid-session, which needs the process killed (`__tests__/useSessionRecovery.test.ts`)

## Screenshots

Screenshots are saved to `.maestro/screenshots/` after test runs.

## Tips

- Use `maestro studio` to interactively build and debug tests
- Use `maestro hierarchy` to inspect the current UI tree
- Add `--debug-output` flag for verbose logging
