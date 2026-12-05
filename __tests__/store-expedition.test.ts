import type { LocationFix, NoFixEvent } from "@/modules/bati-location";
import { DEFAULT_LIVE_VIEW } from "@/src/gps/liveFigures";
import { accept, EMPTY } from "@/src/gps/track";

const mockListeners = new Map<string, (payload: never) => void>();
const mockAppendPoints = jest.fn().mockResolvedValue(undefined);
const mockStart = jest.fn().mockReturnValue(true);
const mockRequestPermission = jest.fn().mockResolvedValue({ granted: true, status: "granted" });
const mockRequestNotificationPermission = jest
  .fn()
  .mockResolvedValue({ granted: true, status: "granted" });
const mockStop = jest.fn();
const mockSetProgress = jest.fn();
const mockSetReached = jest.fn();
let mockAvailable = true;

const mockPointsOf = jest.fn().mockResolvedValue([]);
jest.mock("@/db/gps", () => ({
  appendPoints: (...a: never[]) => mockAppendPoints(...a),
  pointsOf: (...a: never[]) => mockPointsOf(...a),
}));
jest.mock("@/modules/bati-location", () => ({
  isAvailable: () => mockAvailable,
  start: (...a: never[]) => mockStart(...a),
  requestPermission: () => mockRequestPermission(),
  requestNotificationPermission: () => mockRequestNotificationPermission(),
  // Asked once per process by whichever door got there first, so the mock keeps the
  // call visible while the real one is the module's own business.
  // Swallows, because the real one does: a refused or broken notification grant must never
  // cancel a walk. Its breadcrumb is asserted where it now lives, in bati-location-module.
  ensureNotificationPermission: async () => {
    await mockRequestNotificationPermission().catch(() => undefined);
  },
  stop: () => mockStop(),
  setProgress: (...a: never[]) => mockSetProgress(...a),
  setReached: (...a: never[]) => mockSetReached(...a),
  addListener: (event: string, fn: (payload: never) => void) => {
    mockListeners.set(event, fn);
    return { remove: () => mockListeners.delete(event) };
  },
}));
const mockReportError = jest.fn();
const mockReportEvent = jest.fn();
jest.mock("@/src/reportError", () => ({
  reportError: (...a: never[]) => mockReportError(...a),
  reportEvent: (...a: never[]) => mockReportEvent(...a),
}));

/**
 * This store never imports the session store: `stores/session` imports this one, and the way back
 * was a require cycle logged at every launch (safe only while no module-scope code touched it).
 * What it needs from the session store, how long the hero has been out and the Finish action, is
 * bound by the session store itself through `bindSession`, and bound here by hand. The factory
 * below only records that something loaded the real module, which nothing here may.
 */
let mockElapsedSeconds = 0;
let mockSessionStoreLoaded = false;
const mockCompleteOuting = jest.fn();
jest.mock("@/stores/session", () => {
  mockSessionStoreLoaded = true;
  return {};
});

const mockHaptic = jest.fn().mockResolvedValue(undefined);
jest.mock("expo-haptics", () => ({
  notificationAsync: (...a: never[]) => mockHaptic(...a),
  NotificationFeedbackType: { Success: "success" },
}));

const NOTIFICATION = {
  title: "Bati",
  acquiring: "a",
  tracking: "t",
  paused: "p",
  gpsOff: "o",
  reached: "r",
  finish: "f",
  channel: "c",
  color: "#C2410C",
};

const T0 = 1_760_000_000_000;
/** A fix that walks north at 1.4 m/s, which is what a hero does. */
const walking = (i: number): LocationFix => ({
  t: T0 + i * 1000,
  lat: 48.4728 + i * 0.0000126,
  lon: -2.4943,
  ele: 110,
  baro: null,
  acc: 4,
  speed: 1.4,
  distFromPrev: i === 0 ? 0 : 1.4,
});

function emit(fix: LocationFix) {
  (mockListeners.get("onLocation") as (f: LocationFix) => void)(fix);
}

describe("stores/expedition", () => {
  let store: typeof import("@/stores/expedition").useExpeditionStore;

  beforeEach(() => {
    jest.resetModules();
    mockListeners.clear();
    mockAppendPoints.mockClear();
    mockPointsOf.mockClear();
    mockPointsOf.mockResolvedValue([]);
    mockStart.mockClear();
    mockRequestPermission.mockClear();
    mockRequestNotificationPermission.mockClear();
    mockRequestNotificationPermission.mockResolvedValue({ granted: true, status: "granted" });
    mockRequestPermission.mockResolvedValue({ granted: true, status: "granted" });
    mockStop.mockClear();
    mockSetProgress.mockClear();
    mockSetReached.mockClear();
    mockReportError.mockClear();
    mockReportEvent.mockClear();
    mockHaptic.mockClear();
    mockAvailable = true;
    mockElapsedSeconds = 0;
    mockSessionStoreLoaded = false;
    const expedition = require("@/stores/expedition") as typeof import("@/stores/expedition");
    expedition.bindSession({
      recordedSeconds: () => mockElapsedSeconds,
      completeOuting: () => mockCompleteOuting(),
    });
    store = expedition.useExpeditionStore;
  });

  test("loading the store does not load the session store, which imports it", () => {
    expect(mockSessionStoreLoaded).toBe(false);
  });

  // The notification's line is now driven by an interval, and `end()` is the only thing that
  // clears it. A test that begins a run and never ends it would leave one ticking on a module
  // `resetModules` can no longer reach.
  afterEach(async () => {
    await store.getState().end();
  });

  test("starting subscribes and hands the service the on-foot speed cap", async () => {
    expect(await store.getState().begin("s1", NOTIFICATION, false, "metric")).toBe(true);
    expect(mockStart).toHaveBeenCalledWith(expect.objectContaining({ maxSpeedMs: 8 }));
    expect(mockListeners.has("onLocation")).toBe(true);
  });

  test("a mount gets the cap a bicycle needs, or a descent would be thrown away", async () => {
    await store.getState().begin("s1", NOTIFICATION, true, "metric");
    expect(mockStart).toHaveBeenCalledWith(expect.objectContaining({ maxSpeedMs: 25 }));
  });

  test("without a native half nothing starts, and the reason is readable", async () => {
    mockAvailable = false;
    expect(await store.getState().begin("s1", NOTIFICATION, false, "metric")).toBe(false);
    expect(store.getState().error).toBe("unavailable");
    expect(mockStart).not.toHaveBeenCalled();
  });

  test("without GPS no permission is asked, nothing starts, and no zero distance is invented", async () => {
    mockAvailable = false;
    const begun = await store
      .getState()
      .begin("s1", NOTIFICATION, false, "metric", null, true, DEFAULT_LIVE_VIEW, false);
    expect(begun).toBe(true);
    expect(mockRequestPermission).not.toHaveBeenCalled();
    expect(mockRequestNotificationPermission).not.toHaveBeenCalled();
    expect(mockStart).not.toHaveBeenCalled();
    expect(mockListeners.size).toBe(0);
    expect(store.getState()).toMatchObject({ error: null, sessionUuid: "s1", lastFix: null });
    expect(store.getState().track.distanceM).toBe(0);
    // No points are filed under it either: nothing was witnessed.
    await store.getState().end();
    expect(mockAppendPoints).not.toHaveBeenCalled();
  });

  test("fixes fold into the reading the screen shows", async () => {
    await store.getState().begin("s1", NOTIFICATION, false, "metric");
    // Three fixes open the start gate, then the walk is credited.
    for (let i = 0; i < 20; i++) emit(walking(i));

    const { track, lastFix } = store.getState();
    expect(track.startedAt).not.toBeNull();
    expect(track.distanceM).toBeGreaterThan(0);
    expect(track.paused).toBe(false);
    expect(lastFix?.t).toBe(T0 + 19 * 1000);
    // The live map draws from these. Every fix, the rejected ones too: the trace decides what
    // breaks the line, the same way it does on the recap.
    expect(store.getState().fixes).toHaveLength(20);
  });

  test("a distance goal buzzes once when the ground is covered, and says so in the notification", async () => {
    await store.getState().begin("s1", NOTIFICATION, false, "metric", {
      type: "distance",
      metres: 10,
    });
    // 1.4 m per fix; the start gate eats the first three, so ten metres land around fix 11.
    for (let i = 0; i < 20; i++) emit(walking(i));

    expect(store.getState().goalReached).toBe(true);
    expect(mockHaptic).toHaveBeenCalledTimes(1);
    expect(mockSetReached).toHaveBeenCalledTimes(1);
  });

  test("a time goal is measured in moving seconds", async () => {
    await store.getState().begin("s1", NOTIFICATION, false, "metric", {
      type: "time",
      seconds: 10,
    });
    for (let i = 0; i < 8; i++) emit(walking(i));
    expect(store.getState().goalReached).toBe(false);
    for (let i = 8; i < 20; i++) emit(walking(i));
    expect(store.getState().goalReached).toBe(true);
    expect(mockHaptic).toHaveBeenCalledTimes(1);
  });

  test("a time goal stays unmet on elapsed wall clock alone, once the hero stops moving", async () => {
    // A goal of 60 s of *moving* time. Walking stops at fix 10, 9.8 m from the anchor — short of
    // the 10 m that would reset it — so under 10 s of credited moving time and the goal unmet.
    await store.getState().begin("s1", NOTIFICATION, false, "metric", {
      type: "time",
      seconds: 60,
    });
    for (let i = 0; i < 11; i++) emit(walking(i));
    expect(store.getState().goalReached).toBe(false);

    // The hero stands still from here on: same spot as fix 10, one fix per second. The reducer
    // credits the window of doubt before auto-pause engages — `RULES.pauseAfterMs`, a floor pace
    // rather than an instant verdict — and then stops, so three and a half minutes of wall clock
    // must not buzz a goal that moving time never reached.
    for (let i = 11; i < 211; i++) emit({ ...walking(10), t: T0 + i * 1000, distFromPrev: 0 });
    expect(store.getState().goalReached).toBe(false);
    expect(mockHaptic).not.toHaveBeenCalled();
  });

  test("haptics off means no buzz, the notification still says it", async () => {
    await store
      .getState()
      .begin("s1", NOTIFICATION, false, "metric", { type: "distance", metres: 10 }, false);
    for (let i = 0; i < 20; i++) emit(walking(i));
    expect(store.getState().goalReached).toBe(true);
    expect(mockHaptic).not.toHaveBeenCalled();
    expect(mockSetReached).toHaveBeenCalledTimes(1);
  });

  test("no goal never reaches anything", async () => {
    await store.getState().begin("s1", NOTIFICATION, false, "metric");
    for (let i = 0; i < 40; i++) emit(walking(i));
    expect(store.getState().goalReached).toBe(false);
    expect(mockHaptic).not.toHaveBeenCalled();
    expect(mockSetReached).not.toHaveBeenCalled();
  });

  // The buffer is what a crash costs. Five seconds, never the run.
  test("points are written in batches of five rather than one at a time", async () => {
    await store.getState().begin("s1", NOTIFICATION, false, "metric");

    for (let i = 0; i < 4; i++) emit(walking(i));
    expect(mockAppendPoints).not.toHaveBeenCalled();

    emit(walking(4));
    expect(mockAppendPoints).toHaveBeenCalledTimes(1);
    expect(mockAppendPoints).toHaveBeenCalledWith("s1", expect.any(Array));
    expect(mockAppendPoints.mock.calls[0]?.[1]).toHaveLength(5);
  });

  test("a kill after thirty seconds costs at most five fixes, and the notification still updates every thirty", async () => {
    await store.getState().begin("s1", NOTIFICATION, false, "metric");
    mockSetProgress.mockClear();

    for (let i = 0; i < 33; i++) emit(walking(i));

    // Six full batches written, three fixes still in memory: that is all a kill could take.
    const written = mockAppendPoints.mock.calls.reduce((n, c) => n + (c[1] as unknown[]).length, 0);
    expect(written).toBe(30);
    expect(mockSetProgress).toHaveBeenCalledTimes(1);
  });

  test("ending writes what the buffer still holds, then stops the service", async () => {
    await store.getState().begin("s1", NOTIFICATION, false, "metric");
    for (let i = 0; i < 5; i++) emit(walking(i));

    await store.getState().end();

    expect(mockAppendPoints).toHaveBeenCalledWith("s1", expect.any(Array));
    expect(mockAppendPoints.mock.calls[0]?.[1]).toHaveLength(5);
    expect(mockStop).toHaveBeenCalled();
    expect(store.getState().sessionUuid).toBeNull();
  });

  test("after ending, a stray fix cannot land on the session that just closed", async () => {
    await store.getState().begin("s1", NOTIFICATION, false, "metric");
    emit(walking(0));
    await store.getState().end();
    mockAppendPoints.mockClear();
    mockPointsOf.mockClear();
    mockPointsOf.mockResolvedValue([]);

    expect(mockListeners.has("onLocation")).toBe(false);
  });

  /**
   * The OEM kills the app at 2.4 km, the hero taps resume, and only `startSession` ever started
   * the tracking - so the panel said "Finding the sky" for the rest of the walk and the reducer
   * finished with no witness at all. The points are on disk under the same name and the reducer
   * is pure, so replaying them is the reading; anything else is a second rule for the same walk.
   */
  test("a resumed outing picks the reading back up from the ground already measured", async () => {
    const walked = Array.from({ length: 20 }, (_, i) => walking(i));
    mockPointsOf.mockResolvedValue(walked);

    await store.getState().begin("s1", NOTIFICATION, false, "metric");

    expect(mockPointsOf).toHaveBeenCalledWith("s1");
    const { track, sessionUuid, lastFix } = store.getState();
    expect(sessionUuid).toBe("s1");
    expect(track.startedAt).not.toBeNull();
    expect(track.distanceM).toBeGreaterThan(20);
    expect(lastFix?.t).toBe(T0 + 19 * 1000);
    // The map comes back with the line already walked, not a dot where the hero resumed.
    expect(store.getState().fixes).toEqual(walked);

    // And it keeps going from there rather than from zero.
    // Ten more metres, the chord the reducer pays ground in.
    const before = store.getState().track.distanceM;
    for (let i = 20; i < 28; i++) emit(walking(i));
    expect(store.getState().track.distanceM).toBeGreaterThan(before);
    expect(store.getState().fixes).toHaveLength(28);
  });

  test("a resumed outing that already met its goal knows it", async () => {
    mockPointsOf.mockResolvedValue(Array.from({ length: 20 }, (_, i) => walking(i)));

    await store.getState().begin("s1", NOTIFICATION, false, "metric", {
      type: "distance",
      metres: 10,
    });

    expect(store.getState().goalReached).toBe(true);
  });

  // The reading is a convenience; the walk is the feature. A database that will not answer costs
  // the resumed total, never the tracking.
  test("a trace that cannot be read back still starts the walk", async () => {
    mockPointsOf.mockRejectedValue(new Error("db went away"));

    expect(await store.getState().begin("s1", NOTIFICATION, false, "metric")).toBe(true);
    expect(mockReportError).toHaveBeenCalledWith("expedition.resumeTrack", expect.any(Error));
    expect(store.getState().track.startedAt).toBeNull();
    expect(store.getState().track.distanceM).toBe(0);
  });

  /**
   * Two sorties in one process, the second refused. `begin` used to return on `permission`
   * before it reset anything, so the first walk's five kilometres were still in state at DONE:
   * credited to the High Road a second time, with the first run's pace on the victory screen.
   */
  test("a refused second outing never inherits the first one's ground", async () => {
    await store.getState().begin("s1", NOTIFICATION, false, "metric");
    for (let i = 0; i < 20; i++) emit(walking(i));
    expect(store.getState().track.distanceM).toBeGreaterThan(0);

    mockRequestPermission.mockResolvedValue({ granted: false, status: "denied" });
    expect(await store.getState().begin("s2", NOTIFICATION, false, "metric")).toBe(false);

    expect(store.getState().track.distanceM).toBe(0);
    expect(store.getState().track.startedAt).toBeNull();
    expect(store.getState().lastFix).toBeNull();
    expect(store.getState().fixes).toEqual([]);
  });

  test("and neither does one refused for having no native half", async () => {
    await store.getState().begin("s1", NOTIFICATION, false, "metric");
    for (let i = 0; i < 20; i++) emit(walking(i));

    mockAvailable = false;
    expect(await store.getState().begin("s2", NOTIFICATION, false, "metric")).toBe(false);

    expect(store.getState().track.distanceM).toBe(0);
  });

  /**
   * `start()` returning false is the service saying no - on API 31+ that is
   * ForegroundServiceStartNotAllowedException, and the panel used to sit on "Finding the sky"
   * for the length of a walk nothing was measuring.
   */
  test("a service that refuses to start leaves a reason on screen", async () => {
    mockStart.mockReturnValueOnce(false);

    expect(await store.getState().begin("s1", NOTIFICATION, false, "metric")).toBe(false);
    expect(store.getState().error).toBe("foreground-denied");
  });

  test("a native error is kept where a screen can read it", async () => {
    await store.getState().begin("s1", NOTIFICATION, false, "metric");
    (mockListeners.get("onError") as (e: { code: string; message: string }) => void)({
      code: "permission",
      message: "denied",
    });
    expect(store.getState().error).toBe("permission");
  });

  /**
   * The bug this file exists to make unrepeatable.
   *
   * Android does not grant location on its own, and for a while nothing in the shipped app ever
   * asked: `requestPermission` was called only from the `__DEV__` harness, where the grant had
   * already been given by hand. So the service refused, no point was ever written, the leagues
   * stayed at zero and the High Road never rose - and every test passed, because every test ran
   * where the permission was already there. A control that works everywhere except where it
   * ships.
   */
  /**
   * The notification used to say the same four words for an hour: `setState` only fires when the
   * *state* changes, and "On the road" does not change once a walk has started. The ground
   * covered is the only thing about it that moves, and it is the only reason to look.
   */
  test("the notification is told the ground covered, in the hero's own words", async () => {
    mockElapsedSeconds = 1924;
    await store.getState().begin("s1", NOTIFICATION, false, "metric");
    for (let i = 0; i < 30; i += 1) emit(walking(i));

    // Twice: once the moment the service starts, so the notification carries a number from the
    // first glance rather than a bare status word for half a minute, and once on the flush.
    expect(mockSetProgress).toHaveBeenCalledTimes(2);
    // The recorded duration travels as seconds, for the chronometer, and not inside the text.
    expect(mockSetProgress.mock.calls[0]?.[0]).toMatchObject({
      elapsedSeconds: 1924,
      clock: "32:04",
    });
    // Twenty-nine steps of 1.4 m, minus the gate the reducer holds open for the first three.
    expect(mockSetProgress.mock.calls.at(-1)?.[0].text).toMatch(/^\d+ m$/);
  });

  // The recovery card restarts the receiver before any session holds the walk: no clock to read.
  test("with no session holding the walk, the notification times it by its trace, not 0:00", async () => {
    mockElapsedSeconds = 0;
    await store.getState().begin("s1", NOTIFICATION, false, "metric");
    for (let i = 0; i < 30; i += 1) emit(walking(i));

    expect(mockSetProgress.mock.calls.at(-1)?.[0]).toMatchObject({
      text: expect.stringMatching(/^\d+ m$/),
      clock: expect.stringMatching(/^0:[12]\d$/),
    });
  });

  test("a distance goal rides as a fraction, and no goal as -1", async () => {
    await store.getState().begin("s1", NOTIFICATION, false, "metric", {
      type: "distance",
      metres: 1000,
    });
    for (let i = 0; i < 30; i += 1) emit(walking(i));
    const { goalPercent, shortText } = mockSetProgress.mock.calls.at(-1)?.[0] ?? {};
    expect(goalPercent).toBeGreaterThan(0);
    expect(goalPercent).toBeLessThan(10);
    // The Live Update's status-bar chip: the distance, short.
    expect(shortText).toMatch(/^\d+ m$/);
    await store.getState().end();

    mockSetProgress.mockClear();
    await store.getState().begin("s2", NOTIFICATION, false, "metric", null);
    for (let i = 0; i < 30; i += 1) emit(walking(i));
    expect(mockSetProgress.mock.calls.at(-1)?.[0].goalPercent).toBe(-1);
  });

  test("a met goal fills the bar", async () => {
    await store
      .getState()
      .begin("s1", NOTIFICATION, false, "metric", { type: "distance", metres: 10 });
    for (let i = 0; i < 20; i += 1) emit(walking(i));
    expect(mockSetProgress.mock.calls.at(-1)?.[0].goalPercent).toBe(100);
  });

  describe("the outing display", () => {
    const view = (over: Record<string, unknown> = {}) => ({
      big: "auto" as const,
      small: ["auto", "climb", "rate"] as ["auto", "climb", "rate"],
      layout: "map" as const,
      rate: "pace" as const,
      buzzEvery: 1 as const,
      routeGhost: false,
      locomotion: "walk" as const,
      walkRun: false,
      keepAwake: false,
      ...over,
    });
    const lastLine = () =>
      (mockSetProgress.mock.calls.at(-1)?.[0] as { text: string } | undefined)?.text ?? "";
    /** Thirty fixes: the flush writes the notification line once the buffer is full. */
    const walkSome = () => {
      for (let i = 0; i < 30; i += 1) emit(walking(i));
    };

    beforeEach(() => {
      mockElapsedSeconds = 1924;
    });

    test("begin stores the view it is given, before any early return", async () => {
      mockAvailable = false;
      const given = view({ big: "rate" });
      await store.getState().begin("s1", NOTIFICATION, false, "metric", null, true, given);
      expect(store.getState().view).toEqual(given);
      expect(store.getState().error).toBe("unavailable");
    });

    test("the default view keeps `clock · distance` for both goal shapes", async () => {
      for (const goal of [
        null,
        { type: "time" as const, seconds: 900 },
        { type: "distance" as const, metres: 3000 },
      ]) {
        mockSetProgress.mockClear();
        await store.getState().begin("s1", NOTIFICATION, false, "metric", goal);
        walkSome();
        expect(lastLine()).toMatch(/^\d+ m$/);
        await store.getState().end();
      }
    });

    test("a big `rate` puts the average in the line", async () => {
      await store
        .getState()
        .begin("s1", NOTIFICATION, false, "metric", null, true, view({ big: "rate" }));
      walkSome();
      expect(lastLine()).toMatch(/^\d+:\d\d \/km$/);
    });

    test("a speed reads km/h in the line when the big figure is the rate", async () => {
      await store
        .getState()
        .begin(
          "s1",
          NOTIFICATION,
          true,
          "metric",
          null,
          true,
          view({ big: "rate", locomotion: "ride", rate: "speed" }),
        );
      walkSome();
      expect(lastLine()).toMatch(/^[\d.]+ km\/h$/);
    });

    test("a remaining choice gives the distance left on a distance goal", async () => {
      await store
        .getState()
        .begin(
          "s1",
          NOTIFICATION,
          false,
          "metric",
          { type: "distance", metres: 1000 },
          true,
          view({ big: "remaining" }),
        );
      walkSome();
      const left = Number(/^(\d+) m$/.exec(lastLine())?.[1]);
      expect(left).toBeGreaterThan(900);
      expect(left).toBeLessThan(1000);
    });

    // The flip pushes its own line: "remaining" has nothing left to say there, so the next figure
    // takes its place instead of "0 m to go".
    test("remaining drops out the moment the goal is reached, in the line the flip pushes", async () => {
      await store
        .getState()
        .begin(
          "s1",
          NOTIFICATION,
          false,
          "metric",
          { type: "distance", metres: 20 },
          true,
          view({ big: "remaining" }),
        );
      for (let i = 0; i < 30 && !store.getState().goalReached; i += 1) emit(walking(i));
      expect(store.getState().goalReached).toBe(true);
      expect(mockSetReached).toHaveBeenCalledTimes(1);
      // The ground covered (a distance goal leads with it), not the 0 m still to go.
      expect(lastLine()).toMatch(/^(2\d) m$/);
    });

    test("a time goal's remaining is the moving time left", async () => {
      const goal = { type: "time" as const, seconds: 900 };
      await store
        .getState()
        .begin("s1", NOTIFICATION, false, "metric", goal, true, view({ big: "remaining" }));
      walkSome();
      expect(lastLine()).toMatch(/^\d+:\d\d$/);
      expect(lastLine()).not.toMatch(/^32:04/);
    });

    test("a time goal with big `auto` shows the first small that is not the clock", async () => {
      await store
        .getState()
        .begin(
          "s1",
          NOTIFICATION,
          false,
          "metric",
          { type: "time", seconds: 900 },
          true,
          view({ small: [null, "climb", "rate"] }),
        );
      walkSome();
      // The fixes carry a height, so the climb (0 m so far) is the first small that is not the clock.
      expect(lastLine()).toBe("0 m");
    });

    test("a walk-run never gets a rate, whatever the view asks", async () => {
      await store
        .getState()
        .begin(
          "s1",
          NOTIFICATION,
          false,
          "metric",
          null,
          true,
          view({ big: "rate", walkRun: true }),
        );
      walkSome();
      expect(lastLine()).toMatch(/^\d+ m$/);
    });

    test("the view is frozen: replacing the store's copy changes no later line", async () => {
      await store
        .getState()
        .begin("s1", NOTIFICATION, false, "metric", null, true, view({ big: "rate" }));
      store.setState({ view: view() });
      walkSome();
      expect(lastLine()).toMatch(/^\d+:\d\d \/km$/);
    });
  });

  // A walk-run is paced by the coach: the notification has never carried a rate, and this pins
  // it so the outing display cannot add one to a walk-run later.
  test("a walk-run's notification line is a clock and a distance, never a pace", async () => {
    mockElapsedSeconds = 1924;
    await store
      .getState()
      .begin("s1", NOTIFICATION, false, "metric", { type: "time", seconds: 900 });
    for (let i = 0; i < 30; i += 1) emit(walking(i));

    expect(mockSetProgress.mock.calls.length).toBeGreaterThan(0);
    for (const [{ text }] of mockSetProgress.mock.calls) {
      expect(text).not.toMatch(/\/km|\/mi|km\/h|mph/);
    }
  });

  /**
   * The line the whole feature is read through, on the walk that needs it most.
   *
   * A sortie whose sky never opens produces no fix, so nothing used to push the notification and
   * it repeated "Finding the sky" for an hour - the one surface readable without unlocking,
   * saying nothing about a walk that was happening. The clock is now what drives it, so the time
   * shows up with or without a fix, and it comes from the session store's rule rather than a
   * second one kept here.
   */
  test("the time rides as seconds, fix or no fix, and never as a word on the line", async () => {
    jest.useFakeTimers();
    try {
      mockElapsedSeconds = 65;
      await store.getState().begin("s1", NOTIFICATION, false, "metric");

      jest.advanceTimersByTime(30_000);
      // The state word is native's: repeating it here printed "Finding the sky" twice.
      expect(mockSetProgress).toHaveBeenLastCalledWith(
        expect.objectContaining({ text: "", elapsedSeconds: 65 }),
      );

      for (let i = 0; i < 5; i += 1) emit(walking(i));
      mockElapsedSeconds = 95;
      jest.advanceTimersByTime(30_000);
      expect(mockSetProgress).toHaveBeenLastCalledWith(
        expect.objectContaining({ text: expect.stringMatching(/^\d+ m$/), elapsedSeconds: 95 }),
      );

      await store.getState().end();
      mockSetProgress.mockClear();
      jest.advanceTimersByTime(60_000);
      expect(mockSetProgress).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  /**
   * Both mean "the trace is broken and the hero may still be walking". The reducer decides what
   * that costs; here they are worth a breadcrumb, because a GPS that drops out on a de-Googled
   * ROM is exactly the field report nobody can reproduce at a desk.
   */
  /**
   * The panel used to print the whole outing's average and call it pace, which after an hour a
   * hard four hundred metres moves by six seconds per kilometre. The receiver has been reporting
   * a speed on every fix the whole time.
   */
  describe("how fast the hero is going now", () => {
    test("means the last twenty seconds, so one jittery fix does not move the figure", async () => {
      const store = require("@/stores/expedition")
        .useExpeditionStore as typeof import("@/stores/expedition").useExpeditionStore;
      await store.getState().begin("s-speed", NOTIFICATION, false, "metric");

      for (let i = 0; i < 5; i++) emit(walking(i));
      expect(store.getState().recentSpeedMps).toBeCloseTo(1.4, 5);

      // One fix at a sprint, four seconds of walking around it: the mean moves, the reading does
      // not jump to the sprint.
      emit({ ...walking(5), speed: 5.6 });
      const mean = store.getState().recentSpeedMps;
      expect(mean).toBeGreaterThan(1.4);
      expect(mean).toBeLessThan(2.5);
    });

    test("forgets what is older than the window, so a walk after a run reads as a walk", async () => {
      const store = require("@/stores/expedition")
        .useExpeditionStore as typeof import("@/stores/expedition").useExpeditionStore;
      await store.getState().begin("s-window", NOTIFICATION, false, "metric");

      emit({ ...walking(0), speed: 5.6 });
      // Thirty seconds later, past the twenty second window, at a walk.
      emit({ ...walking(30), speed: 1.4 });

      expect(store.getState().recentSpeedMps).toBeCloseTo(1.4, 5);
    });

    test("says nothing rather than zero when the receiver reports no speed at all", async () => {
      const store = require("@/stores/expedition")
        .useExpeditionStore as typeof import("@/stores/expedition").useExpeditionStore;
      await store.getState().begin("s-none", NOTIFICATION, false, "metric");

      emit({ ...walking(0), speed: null });
      emit({ ...walking(1), speed: null });

      // Null, not 0: a receiver that omits the field is not a hero standing still, and the panel
      // falls back to the outing's average rather than printing a standstill.
      expect(store.getState().recentSpeedMps).toBeNull();
    });
  });

  describe("a trace that goes quiet", () => {
    test("leaves a breadcrumb when the provider is switched off", async () => {
      await store.getState().begin("s1", NOTIFICATION, false, "metric");

      (mockListeners.get("onProviderEnabled") as (e: { enabled: boolean }) => void)({
        enabled: false,
      });
      // An event, not an error: the hero switched it off, nothing in the app broke.
      expect(mockReportEvent).toHaveBeenCalledWith("expedition.providerOff", "provider disabled");
      // And says so where the hero is looking, not only in the log: the figures freeze either
      // way, and the notification two swipes away already said the GPS was off.
      expect(store.getState().error).toBe("gps-off");

      // Coming back is not news.
      mockReportEvent.mockClear();
      (mockListeners.get("onProviderEnabled") as (e: { enabled: boolean }) => void)({
        enabled: true,
      });
      expect(mockReportEvent).not.toHaveBeenCalled();
      expect(store.getState().error).toBeNull();
    });

    test("leaves one when no fix has arrived for a while", async () => {
      await store.getState().begin("s1", NOTIFICATION, false, "metric");
      emit({ ...walking(0), speed: 3 });
      expect(store.getState().recentSpeedMps).toBe(3);

      (mockListeners.get("onNoFixTimeout") as (e: NoFixEvent) => void)({
        sinceLastFixMs: 30_000,
        rejected: 0,
        reason: null,
      });
      expect(mockReportEvent).toHaveBeenCalledWith(
        "expedition.noFix",
        "no fix for 30000 ms, receiver silent",
      );
      expect(mockReportError).not.toHaveBeenCalled();
      expect(store.getState().error).toBe("no-fix");
      // The last window's pace is not how fast the hero is going thirty seconds later.
      expect(store.getState().recentSpeedMps).toBeNull();

      // A fix landing ends it: silence is the only thing either of these two errors is about.
      emit(walking(0));
      expect(store.getState().error).toBeNull();
    });

    // Fixes arriving and failing our filter is ours to tune, a silent receiver is not: the line
    // says which, and as a category, so two tunnels still merge into one entry.
    test("says when the silence was fixes the filter threw away", async () => {
      await store.getState().begin("s1", NOTIFICATION, false, "metric");
      emit(walking(0));

      (mockListeners.get("onNoFixTimeout") as (e: NoFixEvent) => void)({
        sinceLastFixMs: 30_000,
        rejected: 17,
        reason: "accuracy",
      });
      expect(mockReportEvent).toHaveBeenCalledWith(
        "expedition.noFix",
        "no fix for 30000 ms, fixes rejected (accuracy)",
      );
    });

    // The pill must not un-say a refusal the hero has to fix in Android's settings.
    test("a fix arriving does not clear a refused permission", async () => {
      await store.getState().begin("s1", NOTIFICATION, false, "metric");
      (mockListeners.get("onError") as (e: { code: string; message: string }) => void)({
        code: "permission",
        message: "denied",
      });

      emit(walking(0));
      expect(store.getState().error).toBe("permission");
    });
  });

  describe("the permission", () => {
    test("is asked for before the service is ever started", async () => {
      await store.getState().begin("s1", NOTIFICATION, false, "metric");

      expect(mockRequestPermission).toHaveBeenCalled();
      expect(mockRequestPermission.mock.invocationCallOrder[0]).toBeLessThan(
        mockStart.mock.invocationCallOrder[0] as number,
      );
    });

    /**
     * The notification is the feature's whole voice outdoors, and from API 33 it is invisible
     * without its own grant — but it is only the voice. A refused notification must never cost
     * the hero the walk, which is what bundling the two prompts into one request would have done.
     */
    test("for the notification is asked separately, and a refusal costs nothing", async () => {
      mockRequestNotificationPermission.mockResolvedValue({ granted: false, status: "denied" });

      expect(await store.getState().begin("s1", NOTIFICATION, false, "metric")).toBe(true);
      expect(mockRequestNotificationPermission).toHaveBeenCalled();
      expect(mockStart).toHaveBeenCalled();
      expect(store.getState().error).toBeNull();
    });

    test("refused, nothing starts and the panel is told why", async () => {
      mockRequestPermission.mockResolvedValue({ granted: false, status: "denied" });

      expect(await store.getState().begin("s1", NOTIFICATION, false, "metric")).toBe(false);
      expect(mockStart).not.toHaveBeenCalled();
      expect(store.getState().error).toBe("permission");
    });
  });

  /**
   * The league counter: one buzz per kilometre, in a pocket, with nothing on screen.
   *
   * The fixture walks 50 m every ten seconds rather than 1.4 m every second, because a league is
   * 715 fixes at walking pace and this is a unit test, not a walk.
   */
  test("the notification's Finish action hands the walk to the session store", async () => {
    // The one path a locked screen has. The service only knows that a thumb landed on a button;
    // how long the walk was, what it pays and what the journal says are the session store's to
    // answer, which is why this listener carries nothing and decides nothing.
    await store.getState().begin("s1", NOTIFICATION, false, "metric");
    mockCompleteOuting.mockClear();

    (mockListeners.get("onFinishRequested") as () => void)();

    expect(mockCompleteOuting).toHaveBeenCalledTimes(1);
  });

  describe("leagues", () => {
    const BASE_LAT = 48.4728;
    /** Degrees of latitude in 50 m, on the sphere `metresBetween` measures chords on. */
    const STRIDE_DEG = (50 / 6_371_000) * (180 / Math.PI);
    /** Fix `i`: 50 m further north than `i - 1`, ten seconds later. The gate opens on fix 1. */
    const striding = (i: number): LocationFix => ({
      t: T0 + i * 10_000,
      lat: BASE_LAT + i * STRIDE_DEG,
      lon: -2.4943,
      ele: 110,
      baro: null,
      acc: 4,
      speed: 5,
      distFromPrev: i === 0 ? 0 : 50,
    });
    /** Distance credited once fixes `0..i` have landed: the gate eats the first two. */
    const groundAfter = (i: number) => (i - 1) * 50;

    test("crossing a league buzzes once, and says nothing else", async () => {
      await store.getState().begin("s1", NOTIFICATION, false, "metric");
      for (let i = 0; i <= 30; i++) emit(striding(i));

      expect(store.getState().track.distanceM).toBeCloseTo(groundAfter(30));
      expect(mockHaptic).toHaveBeenCalledTimes(1);
      // The league is a buzz and only a buzz: the goal's word belongs to the goal.
      expect(mockSetReached).not.toHaveBeenCalled();
    });

    test("two leagues buzz twice", async () => {
      await store.getState().begin("s1", NOTIFICATION, false, "metric");
      for (let i = 0; i <= 45; i++) emit(striding(i));

      expect(store.getState().track.distanceM).toBeCloseTo(groundAfter(45));
      expect(mockHaptic).toHaveBeenCalledTimes(2);
    });

    // At twenty kilometres an hour a buzz per league is one every three minutes, in a bag.
    test("a view that buzzes every fifth league does not buzz for the first four", async () => {
      await store.getState().begin("s1", NOTIFICATION, true, "metric", null, true, {
        ...DEFAULT_LIVE_VIEW,
        buzzEvery: 5,
      });
      for (let i = 0; i <= 95; i++) emit(striding(i));
      expect(store.getState().track.distanceM).toBeCloseTo(groundAfter(95));
      expect(mockHaptic).not.toHaveBeenCalled();

      for (let i = 96; i <= 110; i++) emit(striding(i));
      expect(mockHaptic).toHaveBeenCalledTimes(1);
    });

    test("every fifth league on foot when the hero asks for it", async () => {
      await store.getState().begin("s1", NOTIFICATION, false, "metric", null, true, {
        ...DEFAULT_LIVE_VIEW,
        buzzEvery: 5,
      });
      for (let i = 0; i <= 95; i++) emit(striding(i));
      expect(mockHaptic).not.toHaveBeenCalled();
      for (let i = 96; i <= 110; i++) emit(striding(i));
      expect(mockHaptic).toHaveBeenCalledTimes(1);
    });

    test("at the goal only: no league buzz, and the goal still buzzes once", async () => {
      await store
        .getState()
        .begin("s1", NOTIFICATION, false, "metric", { type: "distance", metres: 4000 }, true, {
          ...DEFAULT_LIVE_VIEW,
          buzzEvery: 0,
        });
      for (let i = 0; i <= 70; i++) emit(striding(i));
      expect(store.getState().track.distanceM).toBeGreaterThan(3000);
      expect(mockHaptic).not.toHaveBeenCalled();
      for (let i = 71; i <= 90; i++) emit(striding(i));
      expect(store.getState().goalReached).toBe(true);
      expect(mockHaptic).toHaveBeenCalledTimes(1);
    });

    test("without a goal, at the goal only never buzzes", async () => {
      await store.getState().begin("s1", NOTIFICATION, false, "metric", null, true, {
        ...DEFAULT_LIVE_VIEW,
        buzzEvery: 0,
      });
      for (let i = 0; i <= 70; i++) emit(striding(i));
      expect(mockHaptic).not.toHaveBeenCalled();
    });

    /**
     * The trap the whole counter is built around. `begin` replays `gps_points` through the
     * reducer, so a walk the OS killed at three leagues comes back with three leagues of ground
     * in one go. A naive counter would buzz three times at the moment the hero resumes - for
     * kilometres already walked, in a pocket, with no way to tell what happened.
     */
    test("a resumed outing that already carried three leagues buzzes for the fourth, not the first three", async () => {
      mockPointsOf.mockResolvedValue(Array.from({ length: 62 }, (_, i) => striding(i)));

      await store.getState().begin("s1", NOTIFICATION, false, "metric");
      expect(store.getState().track.distanceM).toBeCloseTo(groundAfter(61)); // 3050 m
      expect(mockHaptic).not.toHaveBeenCalled();

      // The fourth league is crossed on the fix that reaches 4000 m, and only that one.
      for (let i = 62; i <= 81; i++) emit(striding(i));
      expect(store.getState().track.distanceM).toBeCloseTo(4000);
      expect(mockHaptic).toHaveBeenCalledTimes(1);
    });

    /**
     * Drift at a stop is not ground. The reducer advances the straight line from the anchor, so
     * the reading moves by a few metres of drift at most and takes them back when the window
     * closes. It used to advance the sum of every hop, which crept past a league marker.
     */
    test("drift at a stop just short of a league neither buzzes nor counts", async () => {
      await store.getState().begin("s1", NOTIFICATION, false, "metric");
      for (let i = 0; i <= 20; i++) emit(striding(i));
      expect(store.getState().track.distanceM).toBeCloseTo(950);

      // Standing at the light: a few metres of drift around the anchor, never ten from it. The
      // reducer advances the credit, so the reading creeps past 1000 m and buzzes.
      const drifting = (j: number): LocationFix => ({
        t: T0 + 20 * 10_000 + j * 1000,
        lat: BASE_LAT + 20 * STRIDE_DEG + (j % 2) * 0.000027,
        lon: -2.4943,
        ele: 110,
        baro: null,
        acc: 4,
        speed: 0.2,
        distFromPrev: 3,
      });
      for (let j = 1; j <= 40; j++) emit(drifting(j));
      expect(store.getState().track.paused).toBe(true);
      expect(store.getState().track.distanceM).toBeCloseTo(950);
      expect(mockHaptic).not.toHaveBeenCalled();

      // The hero walks off again, and the league is crossed on foot, once.
      for (let k = 1; k <= 13; k++) {
        emit({ ...striding(20 + k), t: T0 + 240_000 + k * 10_000 });
      }
      expect(store.getState().track.distanceM).toBeCloseTo(1600);
      expect(mockHaptic).toHaveBeenCalledTimes(1);
    });

    test("haptics off means the leagues pass in silence", async () => {
      await store.getState().begin("s1", NOTIFICATION, false, "metric", null, false);
      for (let i = 0; i <= 45; i++) emit(striding(i));

      expect(store.getState().track.distanceM).toBeCloseTo(groundAfter(45));
      expect(mockHaptic).not.toHaveBeenCalled();
    });

    describe("the current league", () => {
      test("starts at the moving clock of the fix that crossed a league", async () => {
        await store.getState().begin("s1", NOTIFICATION, false, "metric");
        expect(store.getState().lap).toEqual({ league: 0, fromMs: 0 });

        let crossedAt: number | null = null;
        for (let i = 0; i <= 30; i++) {
          emit(striding(i));
          const { track, lap } = store.getState();
          if (crossedAt === null && lap.league === 1) crossedAt = track.movingMs;
        }
        expect(crossedAt).not.toBeNull();
        expect(store.getState().lap.fromMs).toBe(crossedAt);
        expect(crossedAt).toBeGreaterThan(0);
      });

      test("a pause refund back under the league does not move the lap back", async () => {
        await store.getState().begin("s1", NOTIFICATION, false, "metric");
        for (let i = 0; i <= 22; i++) emit(striding(i));
        const crossed = store.getState().lap;
        expect(crossed.league).toBe(1);
        // Stand still past the pause window: the advance comes back out of distance and clock.
        for (let k = 1; k <= 8; k++) emit({ ...striding(22), t: T0 + 220_000 + k * 10_000 });
        expect(store.getState().lap).toEqual(crossed);
      });

      test("a resumed outing lands on the lap that started at its last crossing", async () => {
        const walked = Array.from({ length: 71 }, (_, i) => striding(i));
        mockPointsOf.mockResolvedValue(walked);
        await store.getState().begin("s1", NOTIFICATION, false, "metric");

        let track = EMPTY;
        let crossing = 0;
        for (const fix of walked) {
          track = accept(track, fix);
          if (crossing === 0 && track.distanceM >= 3000) crossing = track.movingMs;
        }
        expect(store.getState().lap.league).toBe(3);
        expect(crossing).toBeGreaterThan(0);
        expect(store.getState().lap.fromMs).toBe(crossing);
      });

      test("the notification line never carries a clock", async () => {
        await store.getState().begin("s1", NOTIFICATION, false, "metric", null, true, {
          ...DEFAULT_LIVE_VIEW,
          big: "lap",
        });
        for (let i = 0; i <= 30; i++) emit(striding(i));
        const lines = mockSetProgress.mock.calls
          .map(([update]) => String(update.text))
          .filter((line) => line !== "");
        expect(lines.length).toBeGreaterThan(0);
        for (const line of lines) {
          expect(line).toMatch(/^\d/);
          expect(line).not.toMatch(/^\d+:\d\d$/);
        }
      });
    });
  });
});
