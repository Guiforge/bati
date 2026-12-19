import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";

import { ActiveExerciseView } from "@/components/session/ActiveExerciseView";
import type { Quest } from "@/db/quests";
import { DEFAULT_LIVE_VIEW } from "@/src/gps/liveFigures";
import { useExpeditionStore } from "@/stores/expedition";
import { useSessionStore } from "@/stores/session";
import { useSettingsStore } from "@/stores/settings";
import config from "@/tamagui.config";

/**
 * An outing is time-based underneath, and for a while the screen said so twice.
 *
 * The comment above the panel claimed "an outing replaces the countdown entirely"; the gate only
 * ever covered the progress bar. So a hero walking round a lake got, stacked: the panel's 56px
 * distance, a 72px countdown that kept running while the panel's own moving clock auto-paused,
 * a "keep going" hint, and a ghost line offering last time's 900 seconds as something to beat.
 * At the target mark the countdown turned green and announced OVERTIME, with three ticks and a
 * "go" from a phone in a pocket, a third of the way round.
 *
 * The assertions are on what is on screen and what is not, in both directions: a gate that hid
 * the countdown from every timed set would pass half of this file, so the same set-up runs
 * again on a plain hold and asserts all four are back.
 */

// Setting aside is not what this file is about.
jest.mock("@/hooks/useSetAside");

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("@/db/quests", () => ({}));
jest.mock("@/db/preferences", () => ({
  preferences: {
    getSavedSession: jest.fn().mockResolvedValue(null),
    setSavedSession: jest.fn().mockResolvedValue(undefined),
    clearSavedSession: jest.fn().mockResolvedValue(undefined),
    getWarmupEnabled: jest.fn().mockResolvedValue(false),
    getOwnedEquipment: jest.fn().mockResolvedValue(null),
    getSetAsideExercises: jest.fn().mockResolvedValue([]),
  },
}));
jest.mock("@/db", () => ({ preferences: {} }));
jest.mock("@/src/i18n/deviceLanguage", () => ({ getDevicePreferredAppLanguage: () => "en" }));
jest.mock("expo-router", () => ({
  useRouter: () => ({ back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
  usePathname: () => "/session",
}));

// The panel's store, without its database half: @/db/gps would pull SQLite into a renderer that
// has none, and the native module does not exist off-device.
jest.mock("@/db/gps", () => ({ appendPoints: jest.fn().mockResolvedValue(undefined) }));
jest.mock("@/modules/bati-location", () => ({
  isAvailable: () => false,
  start: () => false,
  stop: () => undefined,
  addListener: () => ({ remove: () => undefined }),
}));

// `mock`-prefixed: jest lifts these factories above every other declaration, so any other name
// reaches them as `undefined`.
const mockPlayCue = jest.fn();
jest.mock("@/src/sounds", () => ({
  playCue: (cue: string) => mockPlayCue(cue),
  warm: jest.fn(),
}));

const mockWalk = {
  id: 1,
  enName: "Walk",
  frName: "Marche",
  enDescription: null,
  frDescription: null,
  imagePath: "assets/images/exercises/walk.webp",
  creator: "Admin",
  difficulty: "easy",
  equipment: "none",
  style: "expedition",
  secondsPerRep: 1,
  muscles: ["legs"],
  pattern: "carry",
  prerequisiteExerciseId: null,
  retiredAt: null,
};

const mockPlank = { ...mockWalk, id: 2, enName: "Plank", frName: "Planche", style: "strength" };

jest.mock("@/db/exercises", () => ({
  listExercises: () => Promise.resolve([]),
  officialByName: () => undefined,
  pickableExercises: (all: unknown[]) => all,
  checkForNewRungs: jest.fn(),
  ADMIN_CREATOR: "Admin",
}));

import "@/i18n";

/** The three seconds before the target: the one window `useCountdownCues` is meant to beep in. */
const THREE_SECONDS_LEFT = 897_000;
/**
 * A frozen clock, because the window this file aims at is three seconds wide and `useSessionTimer`
 * reads `Date.now()` on every render. Left on the wall clock, a slow machine walks the mount past
 * the mark and the control case stops beeping for a reason that has nothing to do with the code.
 */
const NOW = 1_700_000_000_000;

function questWith(exercise: typeof mockWalk): Quest {
  return {
    id: 1,
    enTitle: "The Warden's Round",
    frTitle: "La Ronde du Veilleur",
    rounds: 1,
    restSeconds: 30,
    exercises: [
      {
        exercise,
        target: { type: "time", value: 900 },
        ghost: { last: 900, best: 1200, at: 0, bestAt: 0, seasonBest: 1200, recent: [] },
      },
    ],
  } as unknown as Quest;
}

/** A walk first, then a hold: one quest that proves the screen decides per slot, not per session. */
function mixedQuest(): Quest {
  return {
    ...questWith(mockWalk),
    exercises: [
      { exercise: mockWalk, target: { type: "time", value: 900 } },
      { exercise: mockPlank, target: { type: "time", value: 60 } },
    ],
  } as unknown as Quest;
}

async function mountRunning(quest: Quest) {
  // Reduced motion, because the screen's entry springs run on real timers here: React Native's
  // Animated keeps updating an Animated(View) after the test that mounted it, and the suite spent
  // most of its wall clock waiting on transitions no assertion looks at.
  useSettingsStore.setState({ soundEnabled: true, language: "en", reducedMotion: true });
  useExpeditionStore.setState({ fixes: [] });
  useSessionStore.setState({
    quest,
    status: "running",
    currentRoundIndex: 0,
    currentExerciseIndex: 0,
    bossFight: null,
    warmupSequence: [],
    warmupIndex: 0,
    results: [],
    timerStartTimestamp: NOW - THREE_SECONDS_LEFT,
    timerDuration: 900,
    lastPauseTimestamp: null,
  });

  await act(async () => {
    // Awaited: this testing-library's `render` is thenable, and a floating one leaves every
    // `screen` query reporting "render function has not been called".
    await render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 0, left: 0, right: 0, bottom: 0 },
        }}
      >
        <TamaguiProvider config={config} defaultTheme="dark">
          <ActiveExerciseView />
        </TamaguiProvider>
      </SafeAreaProvider>,
    );
  });
}

// This file mounts the real session screen inside a real Tamagui provider, and that costs about
// 45 s here no matter what the tests do: measured at six mounts and at two, with animations on
// and off, the number barely moves. It is the import graph and the provider, paid once, and the
// first test in the file is the one that pays it.
//
// So the timeout is not a guess about the assertions, it is the ceiling on that fixed cost when
// a hundred and twenty-nine other suites are sharing the machine, where the same suite has been
// measured at 160 s. Thirty seconds was enough until this branch added two mounts; then a
// pre-push run timed out and the next one passed, which is the worst shape a gate can take.
//
// Two things did help and are kept: six mounts became two, and reduced motion is on, which stops
// React Native's Animated from updating a view after the test that mounted it.
//
// ponytail: the real fix is for this screen to be testable without the whole provider tree, and
// that is a refactor of the screen, not of the test.
jest.setTimeout(180_000);

beforeEach(() => {
  mockPlayCue.mockClear();
  jest.spyOn(Date, "now").mockReturnValue(NOW);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("a walk, on the screen a hero stares at while walking", () => {
  // One mount, three statements about the same frame. They were three tests, and three mounts of
  // the real screen inside a real Tamagui provider cost thirty seconds between them on a loaded
  // machine, which is how this suite started timing out on cadence rather than on behaviour.
  test("reads as an outing: a panel, no countdown, the quest named, and silence", async () => {
    await mountRunning(questWith(mockWalk));

    // The panel is the readout, and it is there.
    expect(screen.getByText("Finding the sky")).toBeTruthy();
    // The movement's picture holds the slot until the sky gives a position, and the map takes it
    // over with the first fix. An empty dark slot in between read as a map that failed to load.
    expect(screen.queryByTestId("live-map")).toBeNull();
    await act(() => {
      useExpeditionStore.setState({
        fixes: [
          {
            t: NOW,
            lat: 43.6,
            lon: 1.44,
            ele: 100,
            baro: null,
            acc: 4,
            speed: 1.4,
            distFromPrev: 0,
          },
        ],
      });
    });
    expect(screen.getByTestId("live-map")).toBeTruthy();

    // The 72px numeral, its unit label, the hint under it, and the ghost line are all gone.
    expect(screen.queryByText("0:03")).toBeNull();
    expect(screen.queryByText(/left of/)).toBeNull();
    expect(screen.queryByText("Let go at the signal. That is the target.")).toBeNull();
    expect(screen.queryByText("Last time")).toBeNull();

    /**
     * An outing is one round of one movement, so the HUD's long form collapsed to "ROUND 1 / 1 ·
     * EXERCISE 1 / 1", and the percentage beside it measured a target the panel underneath
     * already refuses to print because on an outing the target is only a suggestion. Three pieces
     * of information, none of them one.
     */
    expect(screen.getByText("The Warden's Round")).toBeTruthy();
    expect(screen.queryByText(/ROUND 1 \/ 1/)).toBeNull();
    expect(screen.queryByText(/EXERCISE 1 \/ 1/)).toBeNull();
    expect(screen.queryByText("11%")).toBeNull();
    expect(screen.queryByText("100%")).toBeNull();

    // The cue fires from a phone in a pocket. Silence is the whole assertion.
    expect(mockPlayCue).not.toHaveBeenCalled();
  });
});

describe("a walk in the hero's big-numbers layout", () => {
  test("mounts no map and no picture, even once the sky gives a position", async () => {
    useExpeditionStore.setState({ view: { ...DEFAULT_LIVE_VIEW, layout: "bigFigures" } });
    await mountRunning(questWith(mockWalk));
    await act(() => {
      useExpeditionStore.setState({
        fixes: [
          {
            t: NOW,
            lat: 43.6,
            lon: 1.44,
            ele: 100,
            baro: null,
            acc: 4,
            speed: 1.4,
            distFromPrev: 0,
          },
        ],
      });
    });

    // The panel is still the readout, at the size the layout asks for; no tile is ever requested.
    expect(screen.getByText("Finding the sky")).toBeTruthy();
    expect(screen.queryByTestId("live-map")).toBeNull();
    expect(screen.getByTestId("expedition-big").props.style.fontSize).toBe(72);
    useExpeditionStore.setState({ view: DEFAULT_LIVE_VIEW });
  });
});

describe("a walk begun without GPS", () => {
  afterEach(() => {
    useSessionStore.setState({ gps: true });
    useExpeditionStore.setState({ view: DEFAULT_LIVE_VIEW });
  });

  test("mounts no map, in any layout, and keeps the big figure in the panel as a clock", async () => {
    useExpeditionStore.setState({ view: { ...DEFAULT_LIVE_VIEW, layout: "bigMap" } });
    await mountRunning(questWith(mockWalk));
    await act(() => {
      useSessionStore.setState({ gps: false });
    });
    expect(screen.queryByTestId("live-map")).toBeNull();
    expect(screen.queryByTestId("live-map-big")).toBeNull();
    expect(screen.getByTestId("expedition-big")).toBeTruthy();
    expect(screen.getByText("No GPS")).toBeTruthy();
  });

  const MINUTE = 60_000;
  const hold = () => fireEvent(screen.getByTestId("session-complete-exercise"), "longPress");
  const finish = () => fireEvent.press(screen.getByTestId("outing-duration-finish"));

  /** Twenty minutes and forty seconds on the clock: seconds the sheet does not show. */
  async function mountWithoutGps() {
    useSessionStore.setState({
      gps: false,
      startTime: NOW - (20 * MINUTE + 40_000),
      endTime: null,
      totalPausedTime: 0,
    });
    await mountRunning(questWith(mockWalk));
  }

  test("the hold asks for the length and ends nothing; left alone, the clock is kept", async () => {
    await mountWithoutGps();
    await act(hold);
    expect(screen.getByText("20 min")).toBeTruthy();
    expect(useSessionStore.getState().status).toBe("running");

    // The last one: the swap sheet, mounted before this one, has its own.
    await act(() => fireEvent.press(screen.getAllByLabelText("Close").at(-1) as never));
    expect(useSessionStore.getState().status).toBe("running");
    expect(useSessionStore.getState().results).toHaveLength(0);

    await act(hold);
    await act(finish);
    expect(useSessionStore.getState().status).toBe("finished");
    expect(useSessionStore.getState().results[0]?.result.value).toBe(20 * 60 + 40);
  });

  test("takes minutes off a clock that keeps running under the sheet", async () => {
    jest.useFakeTimers({ doNotFake: ["Date"] });
    try {
      await mountWithoutGps();
      await act(hold);
      await act(() => fireEvent.press(screen.getByLabelText("Decrease Duration")));
      await act(() => fireEvent.press(screen.getByLabelText("Decrease Duration")));
      expect(screen.getByText("18 min")).toBeTruthy();

      (Date.now as jest.Mock).mockReturnValue(NOW + MINUTE);
      await act(() => jest.advanceTimersByTime(1100));
      expect(screen.getByText("19 min")).toBeTruthy();
      await act(finish);
      expect(useSessionStore.getState().results[0]?.result.value).toBe(19 * 60);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe("an outing in two legs", () => {
  afterEach(() => useSessionStore.setState({ gps: true }));

  test("the hold ends the leg under way, with no length to ask for", async () => {
    useSessionStore.setState({ gps: false, startTime: NOW - 900_000, endTime: null });
    const legs = questWith(mockWalk);
    await mountRunning({ ...legs, exercises: [...legs.exercises, ...legs.exercises] });
    await act(() => fireEvent(screen.getByTestId("session-complete-exercise"), "longPress"));
    expect(screen.queryByTestId("outing-duration-finish")).toBeNull();
    expect(useSessionStore.getState().results).toHaveLength(1);
  });
});

describe("a walk in the hero's big-map layout", () => {
  const FIX = {
    t: NOW,
    lat: 43.6,
    lon: 1.44,
    ele: 100,
    baro: null,
    acc: 4,
    speed: 1.4,
    distFromPrev: 0,
  };

  test("the map takes the slack and the big figure floats on it, not in the panel", async () => {
    useExpeditionStore.setState({ view: { ...DEFAULT_LIVE_VIEW, layout: "bigMap" } });
    await mountRunning(questWith(mockWalk));
    // Before the first fix the figure already sits over the picture (the clock then).
    expect(screen.getByTestId("live-map-big")).toBeTruthy();
    await act(() => {
      useExpeditionStore.setState({ fixes: [FIX] });
    });

    expect(screen.getByTestId("live-map")).toBeTruthy();
    expect(screen.getByTestId("live-map-big")).toBeTruthy();
    expect(screen.queryByTestId("expedition-big")).toBeNull();
    useExpeditionStore.setState({ view: DEFAULT_LIVE_VIEW });
  });

  test("in a boss fight the arena owns the slot, so the panel keeps its big figure", async () => {
    useExpeditionStore.setState({ view: { ...DEFAULT_LIVE_VIEW, layout: "bigMap" } });
    await mountRunning(questWith(mockWalk));
    await act(() => {
      useSessionStore.setState({
        bossFight: {
          id: 1,
          adventureId: 1,
          totalHp: 100,
          currentHp: 80,
          weaknessMuscle: null,
          resistanceMuscle: null,
          defeatedAt: null,
          createdAt: new Date(NOW),
          updatedAt: new Date(NOW),
          imagePath: "assets/images/exercises/walk.webp",
          enName: "Boss",
          frName: "Boss",
          deName: "Boss",
          esName: "Boss",
          tier: 0,
          shiny: false,
        } as never,
      });
    });

    expect(screen.queryByTestId("live-map-big")).toBeNull();
    expect(screen.getByTestId("expedition-big")).toBeTruthy();
    useExpeditionStore.setState({ view: DEFAULT_LIVE_VIEW });
  });
});

describe("a plain hold, which still has a duration to count", () => {
  // Same reason as above: one mount, and the three things a workout still owes the hero.
  test("keeps the countdown, its rounds and its beeps", async () => {
    await mountRunning(questWith(mockPlank));

    expect(screen.queryByText("Finding the sky")).toBeNull();
    expect(screen.queryByTestId("live-map")).toBeNull();
    expect(screen.getByText("0:03")).toBeTruthy();
    // The caption names the target rather than the unit: the number counts down to it, and
    // "Seconds" left "0:03" as readable as an elapsed count. See docs/design/audits/2026-09-10.md.
    // Seconds under a minute, a clock from 60 s (`formatTarget`).
    expect(screen.getByText(/^left of (\d+s|\d+:\d{2})$/)).toBeTruthy();
    expect(screen.getByText("Let go at the signal. That is the target.")).toBeTruthy();
    expect(screen.getByText("Last time")).toBeTruthy();

    expect(screen.getByText("ROUND 1 / 1 · EXERCISE 1 / 1")).toBeTruthy();
    expect(screen.getByText("100%")).toBeTruthy();
    expect(screen.queryByText("The Warden's Round")).toBeNull();

    expect(mockPlayCue).toHaveBeenCalledWith("tick");
  });
});

/**
 * The end of a walk, which is the one gesture that cannot be a mistake.
 *
 * The phone is in a pocket for an outing and the screen no longer stays awake, so a tap is what
 * an accident produces, and the accident ends the session. Both halves are asserted, in both
 * directions: the tap writes nothing, the hold writes the set. A gate that simply stopped the
 * button from working would pass the first half alone.
 */
describe("finishing an outing", () => {
  test("ends on a hold, never on a tap, with nothing to swap or skip beside it", async () => {
    await mountRunning(questWith(mockWalk));

    // The gesture is the label. "Finish the outing" read as a tap, and a tap is the one thing this
    // button refuses, so heroes pressed it, felt a buzz and decided it was broken.
    expect(screen.getByText("Hold to finish")).toBeTruthy();
    expect(screen.queryByText("Finish the outing")).toBeNull();

    // Neither offer means anything outside: there is no other movement to walk with, and a walk
    // that did not happen is one the hero does not start.
    expect(screen.queryByTestId("session-swap-exercise")).toBeNull();
    expect(screen.queryByTestId("session-skip-exercise")).toBeNull();
    expect(screen.queryByText("Replace")).toBeNull();
    expect(screen.queryByText("I couldn't do this one")).toBeNull();

    // One step, so the bar is full from the first second: a reading of nothing.
    expect(screen.queryByTestId("session-progress-bar")).toBeNull();

    const finish = screen.getByTestId("session-complete-exercise");

    await fireEvent.press(finish);
    expect(useSessionStore.getState().results).toHaveLength(0);
    expect(useSessionStore.getState().status).toBe("running");

    await fireEvent(finish, "longPress");
    expect(useSessionStore.getState().results).toHaveLength(1);
    expect(useSessionStore.getState().status).toBe("finished");
  });

  test("a screen reader ends it too, and a second slot brings the bar back", async () => {
    await mountRunning(mixedQuest());

    // Two steps, so the bar measures something. Asserted on the mixed quest rather than in the
    // test above, so "no bar" is a statement about one-step quests and not about outings.
    expect(screen.getByTestId("session-progress-bar")).toBeTruthy();

    // Under TalkBack a long press is not reliable, and the notification's own Finish action is a
    // version away: without this, a hero reading the screen could only end a walk by throwing it
    // away. The action's name is what the handler matches on, so a rename that misses one half
    // fails here.
    await fireEvent(screen.getByTestId("session-complete-exercise"), "accessibilityAction", {
      nativeEvent: { actionName: "finishOuting" },
    });

    // A mixed quest holds the screen for its next exercise, so the walking leg is guarded: the
    // action asks first (pocket-guard.test.tsx holds the rest of that), and only the answer ends it.
    expect(useSessionStore.getState().results).toHaveLength(0);
    await fireEvent.press(screen.getByTestId("confirm-dialog-confirm"));

    expect(useSessionStore.getState().results).toHaveLength(1);
    expect(useSessionStore.getState().currentExerciseIndex).toBe(1);
  });
});

/**
 * A typed count, on the set it was typed for.
 *
 * Here and not in a file of its own because a mount of this screen costs about 45 s per file
 * (see the timeout above). What is asserted is the result the store banked, not the numeral: a
 * field that showed 150 and logged the target would pass a screen assertion.
 */
describe("a rep count typed past the target", () => {
  test("is the count the set logs", async () => {
    const pushups = { ...mockWalk, id: 3, enName: "Pushups", frName: "Pompes", style: "strength" };
    await mountRunning({
      ...questWith(pushups),
      exercises: [{ exercise: pushups, target: { type: "reps", value: 10 } }],
    } as unknown as Quest);

    const count = screen.getByTestId("session-reps-input");
    await act(() => fireEvent(count, "focus"));
    await act(() => fireEvent.changeText(count, "150"));
    // Past Done's guard against a stray tap right after the screen appears.
    const now = jest.spyOn(Date, "now").mockReturnValue(Date.now() + 1000);
    await fireEvent.press(screen.getByTestId("session-complete-exercise"));
    now.mockRestore();

    expect(useSessionStore.getState().results[0]?.result.value).toBe(150);
  });
});
