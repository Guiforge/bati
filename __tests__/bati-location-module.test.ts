import * as fs from "node:fs";
import * as path from "node:path";
import {
  addListener,
  getPermissionStatus,
  isAvailable,
  requestNotificationPermission,
  requestPermission,
  setProgress,
  setReached,
  start,
  stop,
} from "@/modules/bati-location";

const MODULE_ROOT = path.resolve(__dirname, "..", "modules", "bati-location");

// The JS half has to survive the absence of its native half — that is the whole point of
// `requireOptionalNativeModule`. jest is exactly that situation, and so is iOS until premise P4
// of docs/designs/gps-without-google.md is paid: a GPS quest gets hidden, never crashed.
describe("bati-location, without its native half", () => {
  test("reports itself unavailable instead of throwing", () => {
    expect(isAvailable()).toBe(false);
  });

  test("refuses to start, and says nothing started", () => {
    expect(
      start({
        notification: {
          title: "Bati",
          acquiring: "…",
          tracking: "…",
          paused: "…",
          gpsOff: "…",
          reached: "…",
          finish: "…",
          channel: "…",
          color: "#C2410C",
        },
      }),
    ).toBe(false);
  });

  test("stopping something that never started is not an error", () => {
    expect(() => stop()).not.toThrow();
  });

  test("reports the permission denied rather than resolving undefined", async () => {
    // A caller branches on `granted`; without the fallback it would branch on `undefined?.granted`
    // and crash the screen that was meant to explain why GPS is unavailable.
    await expect(requestPermission()).resolves.toMatchObject({
      granted: false,
      canAskAgain: false,
    });
  });

  test("reports the notification permission denied too, and separately", async () => {
    // Separate from the location prompt because a hero who refuses the notification has still
    // granted the thing the feature needs; one shape for both answers so the caller branches once.
    await expect(requestNotificationPermission()).resolves.toMatchObject({
      granted: false,
      canAskAgain: false,
    });
  });

  test("asks for the notification once per process, whichever door got there first", async () => {
    // Two doors lead outside now: Home asks while the hero is still standing at the door, and
    // `begin` asks because the quest screen never did. Asked twice, a hero who refused at the tile
    // met the system dialog again over a chronometer already counting their walk.
    //
    // Rebuilt around a native that answers, because with none at all the guard is invisible: the
    // call resolves either way and only the count tells the two apart.
    jest.resetModules();
    const asked = jest.fn().mockResolvedValue({ granted: true });
    jest.doMock("expo", () => ({
      ...jest.requireActual("expo"),
      requireOptionalNativeModule: () => ({ requestNotificationPermission: asked }),
    }));

    const mod = require("@/modules/bati-location") as typeof import("@/modules/bati-location");
    await mod.ensureNotificationPermission();
    await mod.ensureNotificationPermission();
    await mod.ensureNotificationPermission();

    expect(asked).toHaveBeenCalledTimes(1);

    jest.dontMock("expo");
    jest.resetModules();
  });

  test("reports the location permission it already has, without asking for it", async () => {
    // The question a request cannot answer: by the time a request resolves, the dialog the
    // caller wanted to introduce has already been shown. Denied and unaskable with no native
    // half, so Home explains rather than staying quiet.
    await expect(getPermissionStatus()).resolves.toMatchObject({
      granted: false,
      canAskAgain: false,
    });
  });

  test("a notification grant that throws is a breadcrumb, not a cancelled walk", async () => {
    // It used to live in the expedition store and moved here with the call. A grant that stops
    // being asked for is a notification that stops appearing, and the walk it is the only screen
    // of would then say nothing for an hour.
    //
    // The only case where the native half is present *and* fails, so the module is rebuilt around
    // a native that rejects: with none at all, `requestNotificationPermission` resolves denied and
    // this path cannot be reached.
    jest.resetModules();
    const reportError = jest.fn();
    jest.doMock("@/src/reportError", () => ({ reportError }));
    jest.doMock("expo", () => ({
      ...jest.requireActual("expo"),
      requireOptionalNativeModule: () => ({
        requestNotificationPermission: () => Promise.reject(new Error("no permissions manager")),
      }),
    }));

    const mod = require("@/modules/bati-location") as typeof import("@/modules/bati-location");
    await expect(mod.ensureNotificationPermission()).resolves.toBeUndefined();
    expect(reportError).toHaveBeenCalledWith(
      "expedition.notificationPermission",
      expect.any(Error),
    );

    jest.dontMock("expo");
    jest.dontMock("@/src/reportError");
    jest.resetModules();
  });

  test("moving a notification that does not exist is not an error", () => {
    // Called from a flush that can race the hero tapping Done, and on every build with no
    // service at all.
    expect(() =>
      setProgress({
        text: "2.40 km",
        clock: "0:12",
        elapsedSeconds: 12,
        shortText: "2.40 km",
        goalPercent: -1,
      }),
    ).not.toThrow();
  });

  test("reaching a goal that has no notification to reach is not an error", () => {
    expect(() => setReached()).not.toThrow();
  });

  test("carries the finish button's word, and hands back its event", () => {
    // The label is JS's, like the other six: native owns no strings. An empty one is how a
    // build with no button says so, which is the orphan restart's case.
    expect(() =>
      start({
        notification: {
          title: "Bati",
          acquiring: "…",
          tracking: "…",
          paused: "…",
          gpsOff: "…",
          reached: "…",
          finish: "…",
          channel: "…",
          color: "#C2410C",
        },
      }),
    ).not.toThrow();
    expect(() => addListener("onFinishRequested", () => {}).remove()).not.toThrow();
  });

  test("hands back a subscription that can still be removed", () => {
    // Callers unsubscribe in a cleanup they do not get to make conditional.
    expect(() => addListener("onLocation", () => {}).remove()).not.toThrow();
  });
});

// Autolinking is invisible until a build fails at the far end of twenty minutes of Gradle. These
// three files are what expo-modules-autolinking looks for; asserting their shape here turns a
// build-time discovery into a test-time one.
describe("bati-location, as something autolinking can find", () => {
  test("declares the Kotlin module class it actually ships", () => {
    const config = JSON.parse(
      fs.readFileSync(path.join(MODULE_ROOT, "expo-module.config.json"), "utf8"),
    ) as { platforms: string[]; android: { modules: string[] } };

    expect(config.platforms).toEqual(["android"]);
    const [declared] = config.android.modules;
    expect(declared).toBe("expo.modules.batilocation.BatiLocationModule");

    const source = path.join(
      MODULE_ROOT,
      "android/src/main/java",
      `${declared?.replace(/\./g, "/")}.kt`,
    );
    expect(fs.existsSync(source)).toBe(true);
  });

  test("the finish action is named the same on both sides of the bridge", () => {
    // Nothing compiles this Kotlin before a release tag, and `sendEvent` throws at runtime on a
    // name the module never declared. Three strings have to agree, so three strings are read.
    const kotlin = (file: string) =>
      fs.readFileSync(
        path.join(MODULE_ROOT, "android/src/main/java/expo/modules/batilocation", file),
        "utf8",
      );

    expect(kotlin("BatiLocationService.kt")).toContain(
      'const val EVENT_FINISH = "onFinishRequested"',
    );
    expect(kotlin("BatiLocationModule.kt")).toContain("BatiLocationService.EVENT_FINISH");
    expect(kotlin("BatiLocationModule.kt")).toContain("BatiLocationService.EXTRA_FINISH");
  });

  test("its Gradle namespace matches the package the class lives in", () => {
    // A mismatch here compiles and then fails at runtime with a class that cannot be found,
    // which reads as an autolinking bug and is not one.
    const gradle = fs.readFileSync(path.join(MODULE_ROOT, "android/build.gradle"), "utf8");
    expect(gradle).toContain('namespace "expo.modules.batilocation"');
  });
});

// The notification's look is decided in Kotlin, which nothing compiles before a release tag: the
// text of the source is the only thing a test can read.
describe("bati-location, the outing notification", () => {
  const dir = path.join(MODULE_ROOT, "android/src/main/java/expo/modules/batilocation");
  const kotlin = fs
    .readdirSync(dir)
    .map((file) => fs.readFileSync(path.join(dir, file), "utf8"))
    .join("\n");

  test("wears the tower and no platform drawable", () => {
    expect(kotlin).not.toContain("android.R.drawable");
    expect(kotlin).toContain("R.drawable.ic_stat_bati");
    for (const density of ["mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi"]) {
      expect(
        fs.existsSync(
          path.join(MODULE_ROOT, `android/src/main/res/drawable-${density}/ic_stat_bati.png`),
        ),
      ).toBe(true);
    }
  });

  test("the channel is named by JS, not by the quest's title", () => {
    expect(kotlin).not.toContain("NotificationChannel(CHANNEL_ID, title");
    expect(kotlin).toContain("EXTRA_CHANNEL");
  });

  test("is a workout, public, and a promoted ongoing one with its permission", () => {
    expect(kotlin).toContain("CATEGORY_WORKOUT");
    expect(kotlin).toContain("VISIBILITY_PUBLIC");
    expect(kotlin).toContain("setRequestPromotedOngoing(true)");
    // Colorized notifications are never promoted.
    expect(kotlin).not.toContain("setColorized");
    const manifest = fs.readFileSync(
      path.join(MODULE_ROOT, "android/src/main/AndroidManifest.xml"),
      "utf8",
    );
    expect(manifest).toContain("android.permission.POST_PROMOTED_NOTIFICATIONS");
  });

  test("runs a chronometer re-based by every push, not swallowed by the early return", () => {
    expect(kotlin).toContain("setUsesChronometer(true)");
    expect(kotlin).toContain("REBASE_TOLERANCE_MS");
  });
});
