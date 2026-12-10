// loadFromDatabase merges every stored preference at once. The bug class it guards
// against is "settings look right, then snap back to defaults": stored values
// losing to the initial state, or one failed read wiping all the others.
//
// Every read the store makes must be mocked here, including new ones: a missing
// mock throws while the Promise.all array is being built, which orphans the
// already-rejected reads and takes the whole jest worker down with it.
//
// The store reads getDevicePreferredAppLanguage() at module-load, so the mocks
// must be registered before the store is required. Same jest.doMock + lazy
// require pattern the db/* tests use.

/** What the OS says about reduce-motion. Swapped per test. */
let deviceReduceMotion: () => Promise<boolean> = () => Promise.resolve(false);

/**
 * The listeners Android's accessibility service would hold, and the handle it hands back.
 *
 * `reduceMotionChanged` is the whole reason the store watches at all, so the mock keeps the
 * handlers rather than swallowing them: a test can then be the OS changing its mind, which is
 * the thing no screenshot can show.
 */
const motionListeners: Array<(reducedMotion: boolean) => void> = [];
const removeMotionListener = jest.fn();

/** Android telling the app the hero just changed the setting. */
function osChangesReduceMotionTo(value: boolean) {
  for (const listener of motionListeners) listener(value);
}

const requestWidgetsUpdate = jest.fn<Promise<void>, []>();
const reportError = jest.fn();
const portLegacyAvatar = jest.fn<Promise<string | null>, [string]>();

const villagePrefs = {
  getVillageQualityLevel: jest.fn<Promise<unknown>, [unknown]>(),
  setVillageQualityLevel: jest.fn<Promise<void>, [unknown]>(),
};
let phoneMemory = { lowRam: false, totalMemBytes: 8 * 1024 ** 3 };

const keepAwake = {
  keepAwakeSet: jest.fn<Promise<string[]>, []>(),
  setKeepAwake: jest.fn<Promise<string[]>, [string, boolean]>(),
};

const prefs = {
  getLanguage: jest.fn<Promise<string | null>, []>(),
  getAvatarId: jest.fn<Promise<string | null>, []>(),
  getCustomAvatarUri: jest.fn<Promise<string | null>, []>(),
  getHapticsEnabled: jest.fn<Promise<boolean>, []>(),
  getVillagersEnabled: jest.fn<Promise<boolean>, []>(),
  getSoundEnabled: jest.fn<Promise<boolean>, []>(),
  getDistanceUnit: jest.fn<Promise<"metric" | "imperial">, []>(),
  getMapTilesEnabled: jest.fn<Promise<boolean>, []>(),
  getMapStyle: jest.fn<Promise<"ember" | "dark" | "fiord">, []>(),
  getUpdateCheckEnabled: jest.fn<Promise<boolean>, []>(),
  getPrepMode: jest.fn<Promise<"timer" | "tap">, []>(),
  getWarmupTransition: jest.fn<Promise<"auto" | "5" | "10" | "tap" | "off" | null>, []>(),
  getLanguageChosenOn: jest.fn<Promise<string | null>, []>(),
  getOutingDisplay: jest.fn<Promise<unknown>, []>(),
  setOutingDisplay: jest.fn().mockResolvedValue(undefined),
  setLanguage: jest.fn().mockResolvedValue(undefined),
  setAvatarId: jest.fn().mockResolvedValue(undefined),
  setCustomAvatarUri: jest.fn().mockResolvedValue(undefined),
  dropSupersededLegacyAvatar: jest.fn().mockResolvedValue(undefined),
  legacyAvatarToPort: jest.fn<Promise<string | null>, []>(),
  setHapticsEnabled: jest.fn().mockResolvedValue(undefined),
  setVillagersEnabled: jest.fn().mockResolvedValue(undefined),
  setSoundEnabled: jest.fn().mockResolvedValue(undefined),
  setDistanceUnit: jest.fn().mockResolvedValue(undefined),
  setMapTilesEnabled: jest.fn().mockResolvedValue(undefined),
  setMapStyle: jest.fn().mockResolvedValue(undefined),
  setUpdateCheckEnabled: jest.fn().mockResolvedValue(undefined),
  setPrepMode: jest.fn().mockResolvedValue(undefined),
  setWarmupTransition: jest.fn().mockResolvedValue(undefined),
};

beforeAll(() => {
  jest.resetModules();
  jest.doMock("@/db", () => ({ preferences: prefs }));
  jest.doMock("@/i18n", () => ({
    i18n: { changeLanguage: jest.fn().mockResolvedValue(undefined) },
  }));
  jest.doMock("@/src/widget", () => ({ requestWidgetsUpdate }));
  jest.doMock("@/src/customAvatar", () => ({ portLegacyAvatar }));
  jest.doMock("@/src/reportError", () => ({ reportError }));
  jest.doMock("@/src/outingKeepAwake", () => keepAwake);
  jest.doMock("@/db/preferences", () => villagePrefs);
  jest.doMock("@/modules/bati-save", () => ({ deviceMemory: () => phoneMemory }));
  jest.doMock("@/src/updateCheck", () => ({ appVersion: "2.5.0" }));
  // The *device* is mocked, not the module that reads it: the store and the home screen
  // widget must both resolve the language through the real `resolveAppLanguage`, and a test
  // that stubs that function out is a test that cannot see them disagree. "fr" so the device
  // fallback stays distinguishable from the "en" narrowing.
  jest.doMock("expo-localization", () => ({
    getLocales: () => [{ languageCode: "fr", languageTag: "fr-FR" }],
  }));
  jest.doMock("react-native", () => ({
    Platform: { constants: { Brand: "Fairphone", Model: "FP6" } },
    AccessibilityInfo: {
      isReduceMotionEnabled: () => deviceReduceMotion(),
      addEventListener: (event: string, handler: (value: boolean) => void) => {
        if (event === "reduceMotionChanged") motionListeners.push(handler);
        return { remove: removeMotionListener };
      },
    },
  }));
});

afterAll(() => {
  jest.resetModules();
});

function settingsStore() {
  return (require("@/stores/settings") as typeof import("@/stores/settings")).useSettingsStore;
}

/** Every read succeeds, returning something different from the store default. */
function storedSettings() {
  prefs.getLanguage.mockResolvedValue("fr");
  prefs.getAvatarId.mockResolvedValue("archmage");
  prefs.getCustomAvatarUri.mockResolvedValue("file:///stored-avatar.jpg");
  portLegacyAvatar.mockResolvedValue("data:image/jpeg;base64,AAAA");
  prefs.legacyAvatarToPort.mockResolvedValue(null);
  prefs.getHapticsEnabled.mockResolvedValue(false);
  prefs.getVillagersEnabled.mockResolvedValue(false);
  prefs.getSoundEnabled.mockResolvedValue(false);
  prefs.getDistanceUnit.mockResolvedValue("imperial");
  prefs.getMapTilesEnabled.mockResolvedValue(true);
  prefs.getMapStyle.mockResolvedValue("fiord");
  prefs.getUpdateCheckEnabled.mockResolvedValue(true);
  prefs.getPrepMode.mockResolvedValue("tap");
  prefs.getWarmupTransition.mockResolvedValue("10");
  prefs.getOutingDisplay.mockResolvedValue({ ride: { big: "rate" } });
  keepAwake.keepAwakeSet.mockResolvedValue(["ride"]);
  // Chosen on this very device answer: the stored language stands.
  prefs.getLanguageChosenOn.mockResolvedValue("fr");
}

const DEFAULTS = {
  language: "fr" as const, // from the mocked device language
  avatarId: "guardian" as const,
  hapticsEnabled: true,
  reducedMotion: false,
  villagersEnabled: true,
  soundEnabled: true,
  distanceUnit: "metric" as const,
  // The two booleans here whose default is a refusal: between them they decide whether the app
  // makes a network request at all.
  mapTilesEnabled: false,
  mapStyle: "ember" as const,
  updateCheckEnabled: false,
  prepMode: "timer" as const,
  warmupTransition: "auto" as const,
  outingDisplay: {},
  outingKeepAwake: [],
  isLoaded: false,
};

describe("useSettingsStore", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    deviceReduceMotion = () => Promise.resolve(false);
    requestWidgetsUpdate.mockResolvedValue(undefined);
    settingsStore().setState({ ...DEFAULTS });
  });

  test("stored values win over the defaults, every one of them", async () => {
    storedSettings();

    await settingsStore().getState().loadFromDatabase();

    expect(settingsStore().getState()).toMatchObject({
      language: "fr",
      avatarId: "archmage",
      hapticsEnabled: false,
      villagersEnabled: false,
      soundEnabled: false,
      distanceUnit: "imperial",
      mapTilesEnabled: true,
      mapStyle: "fiord",
      updateCheckEnabled: true,
      prepMode: "tap",
      warmupTransition: "10",
      outingDisplay: { ride: { big: "rate" } },
      outingKeepAwake: ["ride"],
      isLoaded: true,
    });
    // A choice already made is never rewritten by the default.
    expect(prefs.setWarmupTransition).not.toHaveBeenCalled();
  });

  // Issue #198: a hero who never chose gets auto, unless they already asked every wait to
  // be theirs, in which case a clock appearing between movements would overrule them.
  test.each([
    ["timer", "auto"],
    ["tap", "tap"],
  ] as const)(
    "a warm-up transition never chosen follows a %s first wait: %s",
    async (prep, expected) => {
      storedSettings();
      prefs.getPrepMode.mockResolvedValue(prep);
      prefs.getWarmupTransition.mockResolvedValue(null);

      await settingsStore().getState().loadFromDatabase();

      expect(settingsStore().getState().warmupTransition).toBe(expected);
      expect(prefs.setWarmupTransition).toHaveBeenCalledWith(expected);
    },
  );

  test("the outing display is written before the state says it, and a failed write says nothing", async () => {
    await settingsStore()
      .getState()
      .setOutingDisplay({ run: { big: "distance" } });
    expect(prefs.setOutingDisplay).toHaveBeenCalledWith({ run: { big: "distance" } });
    expect(settingsStore().getState().outingDisplay).toEqual({ run: { big: "distance" } });

    prefs.setOutingDisplay.mockRejectedValueOnce(new Error("disk"));
    await settingsStore().getState().setOutingDisplay({});
    expect(settingsStore().getState().outingDisplay).toEqual({ run: { big: "distance" } });
    expect(reportError).toHaveBeenCalledWith("settings.outingDisplay", expect.any(Error));
  });

  test("the keep-awake set follows what the module stored", async () => {
    keepAwake.setKeepAwake.mockResolvedValueOnce(["walk"]);
    await settingsStore().getState().setOutingKeepAwake("walk", true);
    expect(keepAwake.setKeepAwake).toHaveBeenCalledWith("walk", true);
    expect(settingsStore().getState().outingKeepAwake).toEqual(["walk"]);
  });

  // An install from before `customAvatar` kept the image picker's cache path, which no backup
  // carried and Android could purge: it becomes a data URI on the first launch that can read it.
  test("an avatar stored as a cache path is ported to a data URI at launch", async () => {
    storedSettings();
    prefs.legacyAvatarToPort.mockResolvedValue("file:///stored-avatar.jpg");
    portLegacyAvatar.mockResolvedValue("data:image/jpeg;base64,AAAA");

    await settingsStore().getState().loadFromDatabase();
    await new Promise(process.nextTick);

    expect(portLegacyAvatar).toHaveBeenCalledWith("file:///stored-avatar.jpg");
    expect(settingsStore().getState().customAvatarUri).toBe("data:image/jpeg;base64,AAAA");
  });

  test.each(["https://attacker.example/p.png", "file:///data/user/0/x/bati.v3.db"])(
    "a restored avatar that is a URL or a file is never ported (%s)",
    async (restored) => {
      storedSettings();
      prefs.getCustomAvatarUri.mockResolvedValue(restored);
      prefs.legacyAvatarToPort.mockResolvedValue(null);

      await settingsStore().getState().loadFromDatabase();
      await new Promise(process.nextTick);

      expect(portLegacyAvatar).not.toHaveBeenCalled();
    },
  );

  test("an avatar already portable is left alone", async () => {
    storedSettings();
    prefs.getCustomAvatarUri.mockResolvedValue("data:image/jpeg;base64,BBBB");

    await settingsStore().getState().loadFromDatabase();

    expect(portLegacyAvatar).not.toHaveBeenCalled();
    // A restore or merge may have brought it in over an unported path: that path goes.
    expect(prefs.dropSupersededLegacyAvatar).toHaveBeenCalled();
    expect(settingsStore().getState().customAvatarUri).toBe("data:image/jpeg;base64,BBBB");
  });

  test("a language that was never chosen falls back to the device, not to en", async () => {
    storedSettings();
    prefs.getLanguage.mockResolvedValue(null);

    await settingsStore().getState().loadFromDatabase();

    expect(settingsStore().getState().language).toBe("fr");
  });

  test("a stored language the app does not ship reads as en", async () => {
    storedSettings();
    prefs.getLanguage.mockResolvedValue("ja");

    await settingsStore().getState().loadFromDatabase();

    // Not the device's "fr": an explicit stored choice is honoured, then narrowed.
    expect(settingsStore().getState().language).toBe("en");
  });

  // Android 13+ lists every app language in its own settings. A language picked there after one
  // was picked in the app is the newer choice; before the anchor existed, it did nothing at all.
  test("a language picked in Android's settings after the app's own choice wins", async () => {
    storedSettings();
    prefs.getLanguage.mockResolvedValue("de");
    prefs.getLanguageChosenOn.mockResolvedValue("en"); // the device said en then, fr now

    await settingsStore().getState().loadFromDatabase();

    expect(settingsStore().getState().language).toBe("fr");
    expect(prefs.setLanguage).toHaveBeenCalledWith("fr", "fr");
  });

  // Issue #189: the first frame after the splash spoke the device's language, then
  // switched to the stored one about a second later. The splash hides on `isLoaded`,
  // and `loadFromDatabase` used to flip that flag and only then ask i18next to switch,
  // so the frame the splash uncovered was still in the device's language. The switch
  // has to land before the flag does, and this test watches the order, not the outcome:
  // at the moment `isLoaded` first turns true, i18next must already have been told.
  test("i18next speaks the stored language before the splash gate opens", async () => {
    storedSettings();
    prefs.getLanguage.mockResolvedValue("de");
    prefs.getLanguageChosenOn.mockResolvedValue("fr");
    const { i18n } = require("@/i18n") as {
      i18n: { changeLanguage: jest.Mock };
    };
    let callsAtLoad = -1;
    const unsubscribe = settingsStore().subscribe((state) => {
      if (state.isLoaded && callsAtLoad === -1) {
        callsAtLoad = i18n.changeLanguage.mock.calls.length;
      }
    });

    await settingsStore().getState().loadFromDatabase();
    unsubscribe();

    expect(settingsStore().getState().language).toBe("de");
    expect(i18n.changeLanguage).toHaveBeenCalledWith("de");
    expect(callsAtLoad).toBe(1);
  });

  test("a language picked in Android's settings applies while the app is open", async () => {
    storedSettings();
    prefs.getLanguage.mockResolvedValue("de");
    prefs.getLanguageChosenOn.mockResolvedValue("en");
    settingsStore().setState({ language: "de", isLoaded: true });

    await settingsStore().getState().refreshLanguage();

    expect(settingsStore().getState().language).toBe("fr");
    expect(requestWidgetsUpdate).toHaveBeenCalled();
  });

  test("an anchor that fails to save is reported and the language still loads", async () => {
    storedSettings();
    prefs.getLanguage.mockResolvedValue("de");
    prefs.getLanguageChosenOn.mockResolvedValue(null);
    const failure = new Error("disk full");
    prefs.setLanguage.mockRejectedValueOnce(failure);

    await settingsStore().getState().loadFromDatabase();
    await new Promise((resolve) => setImmediate(resolve));

    expect(settingsStore().getState().language).toBe("de");
    expect(reportError).toHaveBeenCalledWith("settings.languageAnchor", failure);
  });

  test("the app's own choice holds while the device says what it said then", async () => {
    storedSettings();
    prefs.getLanguage.mockResolvedValue("de");

    await settingsStore().getState().loadFromDatabase();

    expect(settingsStore().getState().language).toBe("de");
    expect(prefs.setLanguage).not.toHaveBeenCalled();
  });

  test("a choice made before the anchor existed is kept, and anchored", async () => {
    storedSettings();
    prefs.getLanguage.mockResolvedValue("de");
    prefs.getLanguageChosenOn.mockResolvedValue(null);

    await settingsStore().getState().loadFromDatabase();

    expect(settingsStore().getState().language).toBe("de");
    expect(prefs.setLanguage).toHaveBeenCalledWith("de", "fr");
  });

  test("junk in the avatar column normalizes instead of leaking through", async () => {
    storedSettings();
    prefs.getAvatarId.mockResolvedValue("not-an-avatar");

    await settingsStore().getState().loadFromDatabase();

    // normalizeAvatarId falls back to avatarIds[0] ("shadow"), not the store's
    // initial "guardian" default — an unknown id snaps to the first valid avatar.
    expect(settingsStore().getState().avatarId).toBe("shadow");
  });

  test("a failed read still marks the store loaded so the app does not hang", async () => {
    storedSettings();
    prefs.getAvatarId.mockRejectedValue(new Error("db is gone"));

    await settingsStore().getState().loadFromDatabase();

    const state = settingsStore().getState();
    expect(state.isLoaded).toBe(true);
    // The catch sets only isLoaded, so every other field keeps its initial default.
    expect(state.avatarId).toBe("guardian");
  });

  /**
   * Every animated component honours `reducedMotion`, and the OS is the only thing that sets it.
   * A stored override used to be read here and preferred over the device, but no screen ever
   * wrote it — so it was permanently null and the app ignored a hero who had asked Android for
   * fewer animations.
   */
  test("reduced motion follows the device", async () => {
    storedSettings();
    deviceReduceMotion = () => Promise.resolve(true);

    await settingsStore().getState().loadFromDatabase();

    expect(settingsStore().getState().reducedMotion).toBe(true);
  });

  test("a device that will not answer leaves animations on", async () => {
    storedSettings();
    deviceReduceMotion = () => Promise.reject(new Error("no accessibility bridge"));

    await settingsStore().getState().loadFromDatabase();

    expect(settingsStore().getState().reducedMotion).toBe(false);
    expect(settingsStore().getState().isLoaded).toBe(true);
  });

  /**
   * A device that answers *late* is not a device that says no.
   *
   * The probe gives the accessibility service a second before the splash stops waiting for it,
   * and that second used to be the whole answer: a slow service meant `false`, so a hero who had
   * asked Android for fewer animations got them anyway, with nothing to do about it but relaunch
   * until a cold start happened to be quick. Takes a real second, because the timeout it is about
   * is a real one.
   */
  test("an answer that arrives after the splash gave up still counts", async () => {
    storedSettings();
    let answer: (value: boolean) => void = () => {};
    deviceReduceMotion = () =>
      new Promise<boolean>((resolve) => {
        answer = resolve;
      });

    await settingsStore().getState().loadFromDatabase();

    // The first frame was not held hostage: the app opened on the default.
    expect(settingsStore().getState().reducedMotion).toBe(false);
    expect(settingsStore().getState().isLoaded).toBe(true);

    answer(true);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(settingsStore().getState().reducedMotion).toBe(true);
  });

  /**
   * Reading the OS once is not following the OS. The preference was read at cold start and never
   * again, so turning "Remove animations" on in Android's settings and coming back to Bati found
   * it still animating.
   */
  test("the OS changing its mind reaches the store without a relaunch", async () => {
    storedSettings();
    deviceReduceMotion = () => Promise.resolve(false);

    await settingsStore().getState().loadFromDatabase();
    expect(settingsStore().getState().reducedMotion).toBe(false);

    osChangesReduceMotionTo(true);
    expect(settingsStore().getState().reducedMotion).toBe(true);

    // And back, because a hero who turns it off is also asking for something.
    osChangesReduceMotionTo(false);
    expect(settingsStore().getState().reducedMotion).toBe(false);
  });

  /**
   * Two writers for one value, so one of them has to outrank the other.
   *
   * A cold start whose accessibility service is slow can finish its read *after* the hero has
   * already changed the setting, and hand back what it saw before they touched it. Written the
   * obvious way, that stale photograph lands last and wins, and the app forgets what it was just
   * told. The watch is the authority the moment it has spoken.
   */
  test("a stale probe answer never overwrites what the OS has since said", async () => {
    storedSettings();
    let answer: (value: boolean) => void = () => {};
    deviceReduceMotion = () =>
      new Promise<boolean>((resolve) => {
        answer = resolve;
      });

    // Reduce motion is on at the OS, but the service is too slow to say so before the splash
    // gives up, so the app opens on the default.
    await settingsStore().getState().loadFromDatabase();
    expect(settingsStore().getState().reducedMotion).toBe(false);

    // The hero turns it back off while that read is still in flight. Nothing visible changes,
    // but the OS has now spoken, and what it said is current.
    osChangesReduceMotionTo(false);

    // The read finally lands, carrying `true`: what the setting was before they touched it.
    answer(true);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(settingsStore().getState().reducedMotion).toBe(false);
  });

  /**
   * The same rule on the other path. `loadFromDatabase` runs again on a root remount, and its own
   * read can time out again, so the value it carries is a default rather than an answer. Writing
   * that over a live one turns the setting off under a hero who never touched it.
   */
  test("a later load never overwrites what the OS has said either", async () => {
    storedSettings();
    deviceReduceMotion = () => Promise.resolve(false);
    await settingsStore().getState().loadFromDatabase();

    osChangesReduceMotionTo(true);
    expect(settingsStore().getState().reducedMotion).toBe(true);

    // The root layout remounts; this time the service never answers at all.
    deviceReduceMotion = () => new Promise<boolean>(() => {});
    await settingsStore().getState().loadFromDatabase();

    expect(settingsStore().getState().reducedMotion).toBe(true);
  });

  /**
   * One subscription for the process. `loadFromDatabase` runs again whenever the root layout
   * remounts, and a watch attached per call would stack copies of itself that nothing removes.
   */
  test("the watch is attached once, however often the load runs", async () => {
    storedSettings();

    await settingsStore().getState().loadFromDatabase();
    await settingsStore().getState().loadFromDatabase();
    await settingsStore().getState().loadFromDatabase();

    expect(motionListeners).toHaveLength(1);
    expect(removeMotionListener).not.toHaveBeenCalled();
  });

  test("every setter updates the store and writes through to the database", async () => {
    const s = () => settingsStore().getState();

    await s().setLanguage("fr");
    await s().setAvatarId("scout");
    await s().setHapticsEnabled(false);
    await s().setCustomAvatarUri("file:///picked.jpg");
    await s().setVillagersEnabled(false);
    await s().setSoundEnabled(false);
    await s().setDistanceUnit("imperial");
    await s().setMapTilesEnabled(true);
    await s().setMapStyle("dark");
    await s().setUpdateCheckEnabled(true);
    await s().setPrepMode("tap");
    await s().setWarmupTransition("off");

    expect(s()).toMatchObject({
      language: "fr",
      avatarId: "scout",
      hapticsEnabled: false,
      customAvatarUri: "file:///picked.jpg",
      villagersEnabled: false,
      soundEnabled: false,
      distanceUnit: "imperial",
      mapTilesEnabled: true,
      mapStyle: "dark",
      updateCheckEnabled: true,
      prepMode: "tap",
      warmupTransition: "off",
    });

    expect(prefs.setLanguage).toHaveBeenCalledWith("fr", "fr");
    expect(prefs.setAvatarId).toHaveBeenCalledWith("scout");
    expect(prefs.setHapticsEnabled).toHaveBeenCalledWith(false);
    expect(prefs.setCustomAvatarUri).toHaveBeenCalledWith("file:///picked.jpg");
    expect(prefs.setVillagersEnabled).toHaveBeenCalledWith(false);
    expect(prefs.setSoundEnabled).toHaveBeenCalledWith(false);
    expect(prefs.setDistanceUnit).toHaveBeenCalledWith("imperial");
    expect(prefs.setMapTilesEnabled).toHaveBeenCalledWith(true);
    expect(prefs.setMapStyle).toHaveBeenCalledWith("dark");
    expect(prefs.setUpdateCheckEnabled).toHaveBeenCalledWith(true);
    expect(prefs.setPrepMode).toHaveBeenCalledWith("tap");
    expect(prefs.setWarmupTransition).toHaveBeenCalledWith("off");
  });

  /**
   * The store's own default is the refusal, not just the database's. `loadFromDatabase` failing
   * halfway leaves every field on its initial value, and the one field where that matters is
   * this one: a store that woke up saying "the map is allowed" would have the recap fetching
   * tiles off a read that never completed.
   */
  /**
   * The store's *own* initial value, read before any test has written one. Every other assertion
   * in this file starts from `DEFAULTS`, which is a copy — and a copy is exactly what would keep
   * saying "off" the day the store said "on". This is the one field where that difference is a
   * network request nobody asked for, so it is read from the module.
   */
  test("both network switches start refused in the store the app actually creates", () => {
    expect(settingsStore().getInitialState().mapTilesEnabled).toBe(false);
    expect(settingsStore().getInitialState().updateCheckEnabled).toBe(false);
  });

  test("a failed load leaves both network switches refused", async () => {
    storedSettings();
    prefs.getMapTilesEnabled.mockRejectedValue(new Error("db is gone"));

    await settingsStore().getState().loadFromDatabase();

    expect(settingsStore().getState().mapTilesEnabled).toBe(false);
    expect(settingsStore().getState().updateCheckEnabled).toBe(false);
    expect(settingsStore().getState().isLoaded).toBe(true);
  });

  /**
   * The widgets resolve the language themselves, but only when something redraws them, and the
   * OS tick is 30 minutes away. Storing the choice without poking them left FLAMME on the home
   * screen of a hero who had just switched to English — the tail of F-Droid MR !45076 finding 4,
   * where re-adding the widget was the only cure. Asserts the poke, not the stored string.
   */
  test("switching the language redraws the home screen widgets", async () => {
    await settingsStore().getState().setLanguage("en");

    expect(requestWidgetsUpdate).toHaveBeenCalledTimes(1);
  });

  test("a widget that refuses to redraw does not fail the language change", async () => {
    requestWidgetsUpdate.mockRejectedValue(new Error("no launcher"));

    await expect(settingsStore().getState().setLanguage("en")).resolves.toBeUndefined();
    expect(prefs.setLanguage).toHaveBeenCalledWith("en", "fr");
    // And it is not swallowed: a widget that stops redrawing has to leave a trace somewhere.
    await Promise.resolve();
    expect(reportError).toHaveBeenCalledWith("widget.update", expect.any(Error));
  });
});

describe("village quality (SPEC Choosing the quality level 5 and 8)", () => {
  const DEVICE = { model: "Fairphone FP6", ramClass: "normal" };

  beforeEach(() => {
    villagePrefs.getVillageQualityLevel.mockReset();
    villagePrefs.setVillageQualityLevel.mockReset().mockResolvedValue(undefined);
    reportError.mockClear();
    phoneMemory = { lowRam: false, totalMemBytes: 8 * 1024 ** 3 };
    settingsStore().setState({ villageQuality: null });
  });

  test("setVillageQuality writes the setting with the device, then sets the state", async () => {
    const store = settingsStore();
    await store.getState().setVillageQuality("lite");
    expect(villagePrefs.setVillageQualityLevel).toHaveBeenCalledWith({
      level: "lite",
      source: "setting",
      appVersion: "2.5.0",
      device: DEVICE,
    });
    expect(store.getState().villageQuality).toEqual({ level: "lite", source: "setting" });
  });

  test("a rejected write leaves the state unchanged and reports it", async () => {
    const store = settingsStore();
    const failure = new Error("disk full");
    store.setState({ villageQuality: { level: "rich", source: "device" } });
    villagePrefs.setVillageQualityLevel.mockRejectedValue(failure);
    await store.getState().setVillageQuality("lite");
    expect(store.getState().villageQuality).toEqual({ level: "rich", source: "device" });
    expect(reportError).toHaveBeenCalledWith("settings.villageQualityWrite", failure);
  });

  test("the state is not set before the write settles", async () => {
    const store = settingsStore();
    let release: () => void = () => undefined;
    villagePrefs.setVillageQualityLevel.mockReturnValue(new Promise<void>((r) => (release = r)));
    const pending = store.getState().setVillageQuality("lite");
    await Promise.resolve();
    expect(store.getState().villageQuality).toBeNull();
    release();
    await pending;
    expect(store.getState().villageQuality).toEqual({ level: "lite", source: "setting" });
  });

  test("load reads the stored level for this device", async () => {
    const store = settingsStore();
    villagePrefs.getVillageQualityLevel.mockResolvedValue({
      level: "lite",
      source: "setting",
      appVersion: "2.4.0",
      device: DEVICE,
    });
    await store.getState().loadVillageQuality();
    expect(villagePrefs.getVillageQualityLevel).toHaveBeenCalledWith(DEVICE);
    expect(store.getState().villageQuality).toEqual({ level: "lite", source: "setting" });
  });

  test("load falls back to the device level when nothing is stored", async () => {
    const store = settingsStore();
    villagePrefs.getVillageQualityLevel.mockResolvedValue(null);
    phoneMemory = { lowRam: true, totalMemBytes: 2 * 1024 ** 3 };
    await store.getState().loadVillageQuality();
    expect(store.getState().villageQuality).toEqual({ level: "lite", source: "device" });
  });

  test("a failed read falls back to the device level and reports it", async () => {
    const store = settingsStore();
    const failure = new Error("locked");
    villagePrefs.getVillageQualityLevel.mockRejectedValue(failure);
    await store.getState().loadVillageQuality();
    expect(store.getState().villageQuality).toEqual({ level: "rich", source: "device" });
    expect(reportError).toHaveBeenCalledWith("settings.villageQualityRead", failure);
  });

  test("load on a roomy phone with nothing stored is rich from the device", async () => {
    const store = settingsStore();
    villagePrefs.getVillageQualityLevel.mockResolvedValue(null);
    await store.getState().loadVillageQuality();
    expect(store.getState().villageQuality).toEqual({ level: "rich", source: "device" });
  });
});
