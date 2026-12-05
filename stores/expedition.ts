import * as Haptics from "expo-haptics";
import { create } from "zustand";
import { formatClock, formatDistance } from "@/constants/distanceFormat";
import type { BuzzEvery } from "@/constants/outingDisplay";
import { hasOutdoorSlot } from "@/db/expeditions";
import { appendPoints, pointsOf } from "@/db/gps";
import type { DistanceUnit } from "@/db/preferences";
import type { Quest } from "@/db/quests";
import { i18n } from "@/i18n";
import {
  addListener,
  ensureNotificationPermission,
  isAvailable,
  type LocationFix,
  type ProgressUpdate,
  requestPermission,
  type StartOptions,
  setProgress,
  setReached,
  start as startNative,
  stop as stopNative,
} from "@/modules/bati-location";
import {
  DEFAULT_LIVE_VIEW,
  figureText,
  LAP_START,
  type Lap,
  type LiveView,
  nextLap,
  resolvePlaces,
} from "@/src/gps/liveFigures";
import {
  accept,
  EMPTY,
  goalClockMs,
  goalReached,
  METRES_PER_LEAGUE,
  type OutingGoal,
  type TrackState,
} from "@/src/gps/track";
import { reportError, reportEvent } from "@/src/reportError";

/**
 * The live half of an expedition: the fixes arriving while the hero is out.
 *
 * A store rather than a hook, because tracking has to outlive the screen. The hero can leave the
 * session view, lock the phone, take a call; a subscription mounted by a component would be torn
 * down by the first of those and the trace would end without a word.
 *
 * It owns two things that must not drift apart: the reducer's reading of the run, and the raw
 * points on their way to `gps_points`. The reading is what the screen shows; the points are what
 * survives. Writing the reading instead would mean a rule tuned against real data could never be
 * re-tuned, which is the whole reason this table stores raw fixes.
 */

/**
 * Fixes buffered before a write. Five seconds at 1 Hz, so a kill costs five seconds and not half
 * a minute (the audit of 20/10 lost 44 s of a walk to a kill). A write of five rows is one
 * statement; the service buffers nothing natively (`docs/designs/outing-doors.md`), so this
 * buffer is the whole window a process death can take.
 */
const FLUSH_EVERY = 5;

/** Fixes between two rewrites of the notification's line: the pocket's cost, kept at half a minute. */
const PROGRESS_EVERY_FIXES = 30;

/**
 * How often the notification's line is rewritten from the clock rather than from a fix.
 *
 * The same half-minute as the flush, and for the same reason: a pocket nobody looks at should
 * cost one update every thirty seconds, not one a second. Without it the line only ever moved
 * when a fix landed, so the walk that most needs a readout - the one where no fix ever lands -
 * was the one that never got one.
 */
const PROGRESS_EVERY_MS = PROGRESS_EVERY_FIXES * 1000;

/** Metres per second above which a fix is implausible, by how the hero is moving. */
const SPEED_CAP_MS = { onFoot: 8, mounted: 25 } as const;

type ExpeditionState = {
  /** The session these fixes belong to, or null when nothing is being tracked. */
  sessionUuid: string | null;
  /** The reducer's reading: distance, moving time, whether the hero has stopped. */
  track: TrackState;
  /** The most recent accepted fix, for an accuracy readout. */
  lastFix: LocationFix | null;
  /**
   * Every fix of this outing, in order, for the live map.
   *
   * The same list `pointsOf` reads back for the recap, raw and unfiltered, so both screens hand it
   * to `toTrace` and the line breaks in the same places while the hero walks and afterwards.
   *
   * ponytail: held whole in memory, about ten thousand objects on a three-hour ride. Thin it, or
   * keep only what `toTrace` needs, if a long ride ever shows up in a heap profile.
   */
  fixes: LocationFix[];
  /**
   * How fast the hero is going *now*, in metres per second, meaned over the last twenty seconds.
   * Null until the window has something in it.
   *
   * The receiver reports a speed on every fix, once a second, and until 2026-09-11 the only
   * figure the panel could print was the whole outing's average, which a hard four hundred metres
   * moves by six seconds per kilometre after an hour. So the screen answered "how fast has this
   * walk been" to a hero asking "how fast am I going".
   *
   * Meaned rather than raw: a single fix's speed jitters by a metre per second on a good
   * receiver, and a figure that flickers is one nobody reads. Twenty seconds is the window
   * `src/gps/trace.ts` already chose against a real device for the same reason.
   */
  recentSpeedMps: number | null;
  /**
   * Why the readout is not moving, in a code the panel turns into words: the service refused to
   * start, the hero denied the prompt, or the trace went quiet mid-walk (`gps-off`, `no-fix`).
   * The last two are transient and clear themselves the moment fixes come back.
   */
  error: string | null;
  /** Flipped once, the moment the goal was met. Read by the panel's status line. */
  goalReached: boolean;
  /**
   * What this outing shows, frozen by `begin` (see `LiveView`). `end()` leaves it in place, so
   * `beginTrackingIfOuting` writes a safe one before anything is awaited.
   */
  view: LiveView;
  /** Where the current league started on the moving clock (the "Lieue en cours" figure). */
  lap: Lap;
  begin: (
    sessionUuid: string,
    notification: Notification,
    mounted: boolean,
    unit: DistanceUnit,
    goal?: OutingGoal | null,
    haptics?: boolean,
    view?: LiveView,
    /** False: the hero went out without GPS. Nothing is asked, nothing starts, nothing is measured. */
    gps?: boolean,
  ) => Promise<boolean>;
  end: () => Promise<void>;
};

/**
 * The strings the service says on the hero's behalf, taken from the module rather than retyped.
 *
 * Written out by hand once, and the copy went stale the moment the notification learned a sixth
 * thing to say: the Finish action's label rode through here as an excess property, so forgetting
 * to pass it would have removed the button with nothing failing to compile. A type instead of a
 * test, which is the cheaper of the two and cannot rot.
 */
type Notification = NonNullable<StartOptions["notification"]>;

/** Whether anything in this quest happens outdoors, null-tolerant. The rule is in `db/expeditions`. */
export function isExpedition(quest: Quest | null): boolean {
  return quest ? hasOutdoorSlot(quest) : false;
}

/**
 * Everything that must not live in React state: the subscriptions, and the points not yet
 * written. Module scope rather than the store, because a re-render must never be able to drop a
 * fix on the floor.
 */
let subscriptions: { remove(): void }[] = [];
let buffer: LocationFix[] = [];
/** Fixes since the notification line was last rewritten, see `PROGRESS_EVERY_FIXES`. */
let fixesSinceProgress = 0;
/** The clock behind the notification's line, so it moves without a fix. Cleared by `end()`. */
let progressTimer: ReturnType<typeof setInterval> | null = null;
/**
 * Whole leagues already announced, a high-water mark rather than a count. Seeded by `begin()`.
 */
let leaguesCrossed = 0;

/** The last `SPEED_WINDOW_MS` of reported speeds, newest last. Cleared with the buffer. */
let speedWindow: { t: number; v: number }[] = [];

/** Same twenty seconds `src/gps/trace.ts` smooths over, and for the same receiver. */
const SPEED_WINDOW_MS = 20_000;

/**
 * The mean of what the receiver reported over the window, or null when it reported nothing.
 *
 * A fix with no speed is not a fix at zero: some receivers omit the field entirely, and counting
 * those as stopped drags the mean towards a standstill the hero is not at.
 */
function meanSpeed(now: number): number | null {
  speedWindow = speedWindow.filter((s) => now - s.t <= SPEED_WINDOW_MS);
  if (speedWindow.length === 0) return null;
  return speedWindow.reduce((sum, s) => sum + s.v, 0) / speedWindow.length;
}

/** Whole leagues in a reading. The only place the counter and the recap agree by construction. */
function leaguesOf(track: TrackState): number {
  return Math.floor(track.distanceM / METRES_PER_LEAGUE);
}

async function flush(sessionUuid: string): Promise<void> {
  if (buffer.length === 0) return;
  const batch = buffer;
  buffer = [];
  try {
    await appendPoints(sessionUuid, batch);
  } catch (error) {
    // Losing the ground covered is the one failure this whole path exists to prevent, so it is
    // never swallowed. The batch is gone either way: putting it back would mean an unbounded
    // buffer on a database that is already refusing writes.
    reportError("expedition.flush", error);
  }
}

/**
 * The two errors that are only about silence: a fix arriving, or the provider coming back, ends
 * them. A permission refusal or a service that would not start is not undone by a fix.
 */
function clearedTransient(error: string | null): string | null {
  return error === "gps-off" || error === "no-fix" ? null : error;
}

/** What this store needs from the session store, handed over by it (see `bindSession`). */
type SessionBridge = {
  /** `recordedDurationSeconds`: how long the hero has been out, by the journal's rule. */
  recordedSeconds: () => number;
  /** The Finish action on the notification: the session store concludes the outing. */
  completeOuting: () => void;
};
// ponytail: unbound until `stores/session` evaluates, which the app root always does before any
// outing can begin; a second consumer of this store that never loads it would read 0 s and a
// dead Finish button, and would bind its own.
let sessionBridge: SessionBridge | null = null;

/** Called once by `stores/session`, which imports this module and so can hand itself over. */
export function bindSession(bridge: SessionBridge): void {
  sessionBridge = bridge;
}

/**
 * What the notification says besides its state word, and the only surface an outing in a pocket
 * has.
 *
 * The clock is not in `text`: the service draws it as a running chronometer from `elapsedSeconds`
 * (and shows `clock` itself while paused), so the line carries the first figure that is not time.
 * Before the first fix `text` is empty, because the state word already says the sky is not open:
 * repeating it here printed "Finding the sky" twice.
 *
 * The seconds are `recordedDurationSeconds()`, the rule the panel and the journal already read,
 * so the notification cannot tell a third story about how long the hero has been out. It arrives
 * through `bindSession` rather than an import: `stores/session` imports this store, and the way
 * back was a require cycle, safe only while nothing used the other side at module scope.
 */
function progressUpdate(
  track: TrackState,
  unit: DistanceUnit,
  view: LiveView,
  goal: OutingGoal | null,
  reached: boolean,
): ProgressUpdate {
  // Zero while no session holds the walk (the recovery card restarted the receiver and waits):
  // the trace's own span then, or the notification read 0:00 over a walk already under way.
  const traceSeconds =
    track.startedAt !== null && track.lastAt !== null ? (track.lastAt - track.startedAt) / 1000 : 0;
  const recordedSeconds = sessionBridge?.recordedSeconds() || Math.floor(traceSeconds);
  const base = {
    clock: formatClock(recordedSeconds * 1000),
    elapsedSeconds: recordedSeconds,
    shortText: formatDistance(track.distanceM, unit, i18n.language),
    goalPercent: goalPercentOf(goal, track, reached),
  };
  // `startedAt` is set by the first fix the gate accepts, so null is exactly "no sky yet" - the
  // same test the panel's status line makes.
  if (track.startedAt === null) return { ...base, text: "", shortText: "" };
  // The notification's words come from i18n at `begin`, so its number follows the same language.
  const ctx = {
    track,
    recordedSeconds,
    recentSpeedMps: null,
    goal,
    goalReached: reached,
    unit,
    language: i18n.language,
    rate: view.rate,
    walkRun: view.walkRun,
    lapFromMs: null,
  };
  // The clock is already carried by the chronometer, so the figure is the first one that is not
  // it: the hero's big number, else their first small one, else the distance. The lap is a clock
  // too: `32:04 · 3:12` is two unlabelled clocks, the confusion that removed moving time from the
  // panel. That is why `lapFromMs` is null here and the line skips it.
  const places = resolvePlaces(view, ctx);
  const figure =
    [places.big, ...places.small].find((m) => m !== "time" && m !== "lap") ?? "distance";
  return { ...base, text: figureText(figure, ctx, false) };
}

/** How much of the goal is met, 0 to 100, or -1 for a quest with none: the Live Update's bar. */
function goalPercentOf(goal: OutingGoal | null, track: TrackState, reached: boolean): number {
  if (goal === null) return -1;
  if (reached) return 100;
  const done =
    goal.type === "time"
      ? goalClockMs(track) / (goal.seconds * 1000)
      : track.distanceM / goal.metres;
  return Math.max(0, Math.min(100, Math.floor(done * 100)));
}

/**
 * The moment the goal flips from unmet to met, once. The phone is in a pocket right now, so the
 * buzz is the whole message and the notification is what explains it when the hero looks.
 * Haptics off is respected: a hero who turned them off for buttons did not ask for a walk to be
 * silent, but the setting has one meaning in this app and this is not the place to give it a
 * second.
 *
 * The state word ("Goal reached") is native's to own from here on, via `setReached` — see
 * `BatiLocationService.notification()`. This only ever pushes the figure.
 */
function announceGoalReached(
  track: TrackState,
  unit: DistanceUnit,
  haptics: boolean,
  view: LiveView,
  goal: OutingGoal | null,
): void {
  if (haptics) buzz("expedition.goalHaptic");
  setReached();
  setProgress(progressUpdate(track, unit, view, goal, true));
}

/** The one haptic call in this file, so a walk cannot end up with two ways of buzzing. */
function buzz(context: string): void {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch((e) =>
    reportError(context, e),
  );
}

/**
 * One buzz per league, the first time it is crossed and never again. Nothing on screen, no
 * string: the phone is in a pocket, and a buzz per kilometre is the whole message.
 *
 * A vibration rather than a cue from `src/sounds.ts`, which mixes under the hero's music on
 * purpose: a 70 ms tick is inaudible at running pace, and making it audible means taking audio
 * focus, a decision audio in this app has already paid for twice (see `src/sounds.ts`).
 *
 * `leaguesCrossed` is a high-water mark because credited distance can go *down*: closing a pause
 * window takes back what it advanced (`RULES.pauseAfterMs`), so a hero who stops just past the
 * ninth league would otherwise be buzzed a second time for the same kilometre on the way back up.
 *
 * How often is the hero's choice, frozen with the view when the outing begins (`LiveView`): by
 * default every league on foot and every fifth on a mount, because at twenty kilometres an hour a
 * buzz per league is one every three minutes, which stops being news and starts being the phone
 * fidgeting in a bag. 0 is "at the goal only": the goal's own buzz is another function.
 */
function announceLeague(track: TrackState, haptics: boolean, step: BuzzEvery): void {
  if (step === 0) return;
  const leagues = Math.floor(leaguesOf(track) / step) * step;
  if (leagues <= leaguesCrossed) return;
  leaguesCrossed = leagues;
  if (haptics) buzz("expedition.leagueHaptic");
}

export const useExpeditionStore = create<ExpeditionState>()((set, get) => ({
  sessionUuid: null,
  track: EMPTY,
  lastFix: null,
  fixes: [],
  recentSpeedMps: null,
  error: null,
  goalReached: false,
  view: DEFAULT_LIVE_VIEW,
  lap: LAP_START,

  begin: async (
    sessionUuid,
    notification,
    mounted,
    unit,
    goal = null,
    haptics = true,
    view = DEFAULT_LIVE_VIEW,
    gps = true,
  ) => {
    // The previous run is closed before this one can be refused. Both early exits below used to
    // return with the last outing's reading still in state: permission revoked between two
    // sorties in the same process, and DONE credited the first walk's kilometres a second time,
    // with its pace on the victory screen. Never hold game state a session has not earned.
    await get()
      .end()
      .catch((e) => reportError("expedition.restart", e));
    buffer = [];
    fixesSinceProgress = 0;
    leaguesCrossed = 0;
    speedWindow = [];
    set({
      track: EMPTY,
      lastFix: null,
      fixes: [],
      recentSpeedMps: null,
      error: null,
      goalReached: false,
      // Before the early returns below, so the "unavailable" and "permission" paths render from it.
      view,
      lap: LAP_START,
    });

    if (!gps) {
      // The hero chose to go out without the receiver: no location permission, no notification
      // permission (nothing will be posted), no service. The session store times the outing by
      // its clock, and the recap shows the time alone, never a distance of zero.
      set({ sessionUuid });
      return true;
    }

    if (!isAvailable()) {
      // No native half: iOS today, and jest. The quest still runs, it just measures nothing.
      set({ error: "unavailable" });
      return false;
    }

    /**
     * Ask before starting, because Android will not.
     *
     * This was missing and the whole feature was dead on a real install: the service refuses
     * without the grant, returns `permission`, and the hero walks an hour while nothing is
     * written. It went unnoticed because the only caller of `requestPermission` was the
     * `__DEV__` harness, where the grant had already been given by hand — a control that works
     * everywhere except where it ships.
     *
     * Asked here rather than on the quest screen so there is exactly one place that decides an
     * outing may begin. If the hero refuses, the session still runs and still counts as a
     * workout; it simply measures no ground, and the panel says so instead of showing a zero
     * that means nothing.
     */
    const permission = await requestPermission();
    if (!permission.granted) {
      set({ error: "permission" });
      return false;
    }
    // Once per process, whichever door asked first. See `ensureNotificationPermission`.
    await ensureNotificationPermission();

    /**
     * The ground already filed under this name.
     *
     * A session the OS killed mid-walk resumes with the same uuid and its points still in
     * `gps_points`, so the reading restarts from the terrain rather than from zero — otherwise
     * the recap draws 2.4 km the tracker says never happened, and the road is never paid. The
     * reducer is pure, so replaying the points *is* the state: no second rule to keep in step.
     * Empty, and one cheap query, for a uuid minted a second ago.
     */
    const priorFixes = await pointsOf(sessionUuid).catch((e: unknown) => {
      reportError("expedition.resumeTrack", e);
      return [] as LocationFix[];
    });
    // One loop for the track and the lap: a walk killed at 3.4 km resumes with the lap that
    // started at its 3 km crossing, not at zero.
    let resumed = EMPTY;
    let resumedLap = LAP_START;
    for (const fix of priorFixes) {
      resumed = accept(resumed, fix);
      resumedLap = nextLap(resumedLap, resumed);
    }
    // The replayed ground is already behind the hero: seeding the mark from it is what keeps a
    // walk the OS killed at eight kilometres from buzzing eight times on the way back in.
    leaguesCrossed = leaguesOf(resumed);

    set({
      sessionUuid,
      track: resumed,
      lap: resumedLap,
      lastFix: priorFixes[priorFixes.length - 1] ?? null,
      fixes: priorFixes,
      error: null,
      goalReached: goalReached(goal, resumed),
    });

    subscriptions = [
      addListener("onLocation", (fix) => {
        buffer.push(fix);
        if (fix.speed != null) speedWindow.push({ t: fix.t, v: fix.speed });
        const track = accept(get().track, fix);
        const wasReached = get().goalReached;
        const reached = wasReached || goalReached(goal, track);
        set({
          track,
          lap: nextLap(get().lap, track),
          lastFix: fix,
          fixes: [...get().fixes, fix],
          recentSpeedMps: meanSpeed(fix.t),
          goalReached: reached,
          error: clearedTransient(get().error),
        });

        if (reached && !wasReached) announceGoalReached(track, unit, haptics, view, goal);
        announceLeague(track, haptics, view.buzzEvery);

        // The notification keeps its own, slower cadence: one update every thirty fixes rather
        // than one a second, whatever the write rate is.
        fixesSinceProgress += 1;
        if (fixesSinceProgress >= PROGRESS_EVERY_FIXES) {
          fixesSinceProgress = 0;
          setProgress(progressUpdate(track, unit, view, goal, reached));
        }
        if (buffer.length >= FLUSH_EVERY) {
          flush(sessionUuid).catch((e) => reportError("expedition.flush", e));
        }
      }),
      addListener("onError", (error) => {
        set({ error: error.code });
        reportError("expedition.native", new Error(`${error.code}: ${error.message}`));
      }),
      // Both of these mean "the trace is broken, the hero may still be walking". They reach the
      // panel as well as the log: the figures freeze either way, and a hero who switched
      // location off mid-walk was left reading "On the road" over numbers that had stopped
      // moving, while the notification two swipes away said the GPS was off.
      addListener("onProviderEnabled", (event) => {
        if (event.enabled) {
          set({ error: clearedTransient(get().error) });
          return;
        }
        // The window's pace is only refreshed by a fix, so it would stay on screen under "GPS off"
        // for as long as the silence lasts. Null falls back to the average, which is still true.
        set({ error: "gps-off", recentSpeedMps: null });
        reportEvent("expedition.providerOff", "provider disabled");
      }),
      addListener("onNoFixTimeout", (event) => {
        set({ error: "no-fix", recentSpeedMps: null });
        // A category, not the count: the log merges identical lines, and a count that differs
        // each time would spend one of its twenty slots per tunnel.
        const why = event.rejected > 0 ? `fixes rejected (${event.reason})` : "receiver silent";
        reportEvent("expedition.noFix", `no fix for ${event.sinceLastFixMs} ms, ${why}`);
      }),
      // The way out that only a locked screen takes. The service asks, the session store
      // concludes: the duration, the XP and the journal row are its business, and its alone.
      addListener("onFinishRequested", () => {
        sessionBridge?.completeOuting();
      }),
    ];

    const started = startNative({
      notification,
      maxSpeedMs: mounted ? SPEED_CAP_MS.mounted : SPEED_CAP_MS.onFoot,
    });
    // A refusal the service can explain arrives on `onError`; a bare `false` explained nothing,
    // and the panel sat on "Finding the sky" for the length of a walk nothing was measuring.
    if (!started) set({ error: "foreground-denied" });
    if (started) {
      // Once immediately, then on the clock. Waiting for the first tick left the notification
      // saying only "on the road" for half a minute, which is the half minute a hero is most
      // likely to look at it: they have just set off and want to see that something started.
      const tick = () =>
        setProgress(progressUpdate(get().track, unit, view, goal, get().goalReached));
      tick();
      progressTimer = setInterval(tick, PROGRESS_EVERY_MS);
    }
    return started;
  },

  end: async () => {
    for (const subscription of subscriptions) subscription.remove();
    subscriptions = [];
    if (progressTimer !== null) clearInterval(progressTimer);
    progressTimer = null;
    stopNative();
    const { sessionUuid } = get();
    if (sessionUuid) await flush(sessionUuid);
    set({ sessionUuid: null });
  },
}));
