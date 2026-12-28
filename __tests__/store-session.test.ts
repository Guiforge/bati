import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { PREP_SECONDS, WARMUP_SEQUENCE } from "@/constants/warmup";
import { outingSecondsToday, untracedSecondsToday } from "@/db/completed";
import { getCrest } from "@/db/crest";
import type { Exercise } from "@/db/exercises";
import { checkOathFulfilled, getOath } from "@/db/oaths";
import { preferences } from "@/db/preferences";
import { dropSlotSwap, saveQuestConfig } from "@/db/questConfig";
import type { Quest } from "@/db/quests";
import { countSessionsSince, getStreakInfo, updateStreakAfterSession } from "@/db/streaks";
import { computeSessionXp, MAX_SESSION_XP } from "@/db/xp";
import { useSessionRecovery } from "@/hooks/useSessionRecovery";
import { i18n } from "@/i18n";
import { DEFAULT_LIVE_VIEW } from "@/src/gps/liveFigures";
import { EMPTY } from "@/src/gps/track";
import { bindSession, useExpeditionStore } from "@/stores/expedition";
import { useSettingsStore } from "@/stores/settings";
import {
  beginTrackingIfOuting,
  FINAL_REST_SECONDS,
  holdNeedingAnswer,
  loadWarmup,
  offersClimb,
  recordedDurationSeconds,
  useSessionStore,
} from "../stores/session";

/** What the session store handed the expedition store when it loaded, read before any test runs. */
const boundAtLoad = jest.mocked(bindSession).mock.calls[0]?.[0];

// The real expedition store, with its `bindSession` watched: the session store calls it at load.
jest.mock("@/stores/expedition", () => {
  const actual = jest.requireActual("@/stores/expedition");
  return { ...actual, bindSession: jest.fn(actual.bindSession) };
});

// The phone's own keep-awake set (SecureStore in the app), swapped per case.
const mockKeepAwakeSet = jest.fn<Promise<string[]>, []>();
jest.mock("@/src/outingKeepAwake", () => ({
  keepAwakeSet: () => mockKeepAwakeSet() ?? Promise.resolve([]),
}));

// Mock DB client to prevent actual SQLite initialization
jest.mock("@/db/client", () => ({
  db: {},
  schema: {},
  runMigrations: jest.fn().mockResolvedValue(undefined),
}));

// Mock DB calls
jest.mock("@/db", () => ({
  completeAdventureRunStep: jest.fn(),
  getAdventureIdForRunStep: jest.fn().mockResolvedValue(null),
}));
jest.mock("@/db/completed", () => ({
  createCompletedSession: jest.fn().mockResolvedValue(1),
  markSessionWithNewRecords: jest.fn().mockResolvedValue(undefined),
  addBonusXpToSession: jest.fn().mockResolvedValue(null),
  // Only the warm-up reads this, to rotate which movement fills each phase. Pinned to 0 so the
  // sequence these cases walk is stable.
  getSessionAggregates: jest.fn().mockResolvedValue({ totalSessions: 0 }),
  // What the day's earlier outings already credited. Zero, so every case here is the first
  // outing of its day and the decay does not enter the numbers it asserts.
  //
  // This factory is flat on purpose — no `requireActual` spread — so anything `saveSession`
  // starts calling has to be added by hand. Forget one and fifteen cases die on
  // "is not a function", which is exactly how this line came to exist.
  outingSecondsToday: jest.fn().mockResolvedValue(0),
  // The seconds of the day's outings nothing witnessed, and the room the day pays for (0078).
  untracedSecondsToday: jest.fn().mockResolvedValue(0),
  UNTRACED_PAID_SECONDS_PER_DAY: 7200,
}));
// The rest of what saveSession touches on its way through. Stubbed so the store's own
// behaviour — what it banks, commits and clears — is what these cases actually measure.
jest.mock("@/db/exercises", () => ({
  checkForNewRungs: jest.fn().mockResolvedValue([]),
  // The warm-up asks what the hero cannot do before it picks anything. A hero who owns
  // everything is the shape these tests are written against; the filter itself is proved in
  // warmup-build and against the real catalogue in content-invariants.
  unavailableMovements: jest.fn().mockResolvedValue(new Set<string>()),
}));
jest.mock("@/db/oaths", () => ({
  checkOathFulfilled: jest.fn().mockResolvedValue(null),
  getOath: jest.fn().mockResolvedValue(null),
  oathWeekStart: (oath: { weekStartsOn?: number }) => oath.weekStartsOn ?? 1,
  OATH_XP_BONUS: 50,
}));
jest.mock("@/db/questConfig", () => ({
  ...jest.requireActual("@/db/questConfig"),
  saveQuestConfig: jest.fn().mockResolvedValue(undefined),
  dropSlotSwap: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("@/db/queryCache", () => ({
  ...jest.requireActual("@/db/queryCache"),
  clearShortLivedQueries: jest.fn(),
}));
jest.mock("@/db/userLevel", () => ({
  getTotalXp: jest.fn().mockResolvedValue(0),
  calculateLevelFromXp: jest.fn().mockReturnValue(1),
}));
jest.mock("@/db/village", () => ({
  getVillageBuildings: jest.fn().mockResolvedValue([]),
  // The lost-rises step (PR1 item 4) reads the claimed key and writes the pre-session levels into it.
  getClaimedStages: jest.fn().mockResolvedValue({}),
  claimStage: jest.fn().mockResolvedValue({}),
  // PR3 item 2: the codes a session took from 0 to 1, kept for the map's arrival.
  markNewBuilt: jest.fn().mockResolvedValue(undefined),
  diffVillageGrowth: jest.fn().mockReturnValue([]),
  diffVillageTier: jest.fn().mockReturnValue(null),
}));
jest.mock("@/src/widget", () => ({
  requestWidgetsUpdate: jest.fn().mockResolvedValue(undefined),
}));
// Spread the real module, stub only the one function these tests want deterministic. A flat mock
// listing constants by hand made every symbol added to `db/xp.ts` arrive `undefined` with no error
// anywhere — `Math.min(undefined, xp)` is NaN, and the failure surfaces three asserts later.
// Same idiom as `@/db/bossFights` above.
jest.mock("@/db/xp", () => ({
  ...jest.requireActual("@/db/xp"),
  computeSessionXp: jest.fn().mockReturnValue(100),
}));
jest.mock("@/db/preferences", () => ({
  preferences: {
    getSavedSession: jest.fn().mockResolvedValue(null),
    setSavedSession: jest.fn().mockResolvedValue(undefined),
    clearSavedSession: jest.fn().mockResolvedValue(undefined),
    // Off by default here so the existing cases start on the countdown; the warm-up has its
    // own cases below.
    getLanguage: jest.fn().mockResolvedValue("en"),
    getWarmupEnabled: jest.fn().mockResolvedValue(false),
    // Read by beginTrackingIfOuting, only exercised by the outing cases below.
    getDistanceUnit: jest.fn().mockResolvedValue("metric"),
    getHapticsEnabled: jest.fn().mockResolvedValue(true),
    getOutingDisplay: jest.fn().mockResolvedValue({}),
    getBigFeastsShown: jest.fn().mockResolvedValue([]),
  },
}));
// `computeDamage` stays real — it is pure maths and the store's damage behaviour is only
// meaningful if the numbers are the ones the app actually uses. Only the two functions that
// touch the database are stubbed.
jest.mock("@/db/bossFights", () => ({
  ...jest.requireActual("@/db/bossFights"),
  getOrCreateBossFight: jest.fn().mockResolvedValue(null),
  persistSessionDamage: jest.fn().mockResolvedValue(true),
  finishBossFight: jest.fn().mockResolvedValue(true),
}));
jest.mock("@/db/personalRecords", () => ({
  checkForNewRecords: jest.fn().mockResolvedValue([]),
  getSessionStanding: jest.fn().mockResolvedValue(null),
}));
// Every half of the outing path reads this module: the store deletes an abandoned trace, the
// expedition store appends and replays points, the recovery hook sweeps orphans.
jest.mock("@/db/gps", () => ({
  deletePoints: jest.fn().mockResolvedValue(undefined),
  sweepOrphanedPoints: jest.fn().mockResolvedValue(0),
  appendPoints: jest.fn().mockResolvedValue(undefined),
  pointsOf: jest.fn().mockResolvedValue([]),
}));
jest.mock("@/src/reportError", () => ({ reportError: jest.fn() }));
jest.mock("@/db/streaks", () => {
  const flame = {
    current: 1,
    best: 1,
    isActive: true,
    lastWorkoutDate: null,
    inWindow: 1,
    quota: 2,
    dormant: 0,
  };
  return {
    getFlameLevel: jest.requireActual("@/db/streaks").getFlameLevel,
    countSessionsSince: jest.fn().mockResolvedValue(0),
    getStreakInfo: jest.fn().mockResolvedValue(flame),
    updateStreakAfterSession: jest.fn().mockResolvedValue(flame),
  };
});
jest.mock("@/db/crest", () => ({ getCrest: jest.fn().mockResolvedValue(null) }));
jest.mock("@/db/villageNews", () => ({
  readVillageNews: jest.fn().mockResolvedValue({ age: null, anniversary: null }),
}));
jest.mock("@/db/achievements", () => ({
  checkForNewAchievements: jest.fn().mockResolvedValue([]),
}));

// A `setState` on the expedition store copies a spied `begin` into a new state object, which
// `restoreAllMocks` then never reaches. `beginTrackingIfOuting` does one (the interim view), so
// every case starts from the real `begin`.
const realBegin = useExpeditionStore.getState().begin;

describe("useSessionStore", () => {
  const store = useSessionStore;

  const mockQuest = {
    id: 1,
    rounds: 2,
    restSeconds: 30,
    roundRestSeconds: 90,
    exercises: [
      {
        exercise: { id: 1, enName: "Pushups", muscles: [] },
        target: { type: "reps", value: 10 },
      },
      {
        exercise: { id: 2, enName: "Plank", muscles: [] },
        target: { type: "time", value: 60 },
      },
    ],
  } as unknown as Quest;

  beforeEach(() => {
    useExpeditionStore.setState({ begin: realBegin, view: DEFAULT_LIVE_VIEW });
    store.setState({
      quest: null,
      status: "idle",
      currentRoundIndex: 0,
      currentExerciseIndex: 0,
      results: [],
      startTime: null,
      endTime: null,
      totalPausedTime: 0,
      lastPauseTimestamp: null,
      timerStartTimestamp: null,
      timerDuration: undefined,
      prePauseStatus: null,
      bossFight: null,
      lastDamageResult: null,
      adventureRunStepId: null,
      userLevel: "medium",
    });
  });

  test("the crest read before a save does not outlive the session it belonged to", async () => {
    const kept = { crest: null };
    store.setState({ crestSeenBefore: kept });
    await store.getState().startSession(mockQuest, "medium");
    expect(store.getState().crestSeenBefore).toBeNull();

    store.setState({ crestSeenBefore: kept });
    store.getState().quitSession();
    expect(store.getState().crestSeenBefore).toBeNull();
  });

  test("a new session does not inherit the last one's result, whose feast would open again", async () => {
    store.setState({
      status: "finished",
      savedResult: { heroXp: { before: 0, after: 1 } } as never,
    });
    await store.getState().startSession(mockQuest, "medium");
    expect(store.getState().savedResult).toBeNull();
  });

  test("startSession initializes state correctly", async () => {
    await store.getState().startSession(mockQuest, "medium");

    const state = store.getState();
    expect(state.status).toBe("countdown");
    expect(state.quest).toEqual(mockQuest);
    expect(state.currentRoundIndex).toBe(0);
    expect(state.currentExerciseIndex).toBe(0);
    expect(state.timerDuration).toBe(PREP_SECONDS); // The start screen's wait
  });

  test("finishCountdown transitions to running", async () => {
    await store.getState().startSession(mockQuest, "medium");
    store.getState().finishCountdown();

    expect(store.getState().status).toBe("running");
  });

  test("completeExercise advances to next exercise", async () => {
    await store.getState().startSession(mockQuest, "medium");
    store.getState().finishCountdown();
    await store.getState().completeExercise(10);

    const state = store.getState();
    expect(state.currentExerciseIndex).toBe(1);
    expect(state.results.length).toBe(1);
    expect(state.results[0]?.result.value).toBe(10);
  });

  // A first side cut short ("Next side") belongs to its set: the rest after it carries none, so a
  // recovery snapshot of that rest does not hand a stale second-side length to anything.
  test("a set's cut-short first side is forgotten when its rest begins", async () => {
    await store.getState().startSession(mockQuest, "medium");
    store.getState().finishCountdown();
    store.setState({ firstSideSeconds: 12 });

    await store.getState().completeExercise(10);

    expect(store.getState().status).toBe("resting");
    expect(store.getState().firstSideSeconds).toBeNull();
  });

  // Both guards below were added when noUncheckedIndexedAccess showed the store indexing
  // `quest.exercises` and `results` without checking. They are reachable: a saved session
  // restored against a quest that has since been edited lands exactly here. Doing nothing is
  // the right answer — banking a result against an exercise that no longer exists would write
  // a row pointing at nothing — but "does nothing" has to be asserted or it is indistinguishable
  // from a crash that was swallowed.
  test("completeExercise does nothing when the index is past the quest's exercises", async () => {
    await store.getState().startSession(mockQuest, "medium");
    store.getState().finishCountdown();
    store.setState({ currentExerciseIndex: 99 });

    await store.getState().completeExercise(10);

    expect(store.getState().results).toHaveLength(0);
    expect(store.getState().currentExerciseIndex).toBe(99);
  });

  test("updateLastResult does nothing when there is no last result", async () => {
    await store.getState().startSession(mockQuest, "medium");
    store.getState().finishCountdown();

    store.getState().updateLastResult(42);

    expect(store.getState().results).toHaveLength(0);
  });

  test("completeExercise triggers rest between rounds", async () => {
    await store.getState().startSession(mockQuest, "medium");
    store.getState().finishCountdown();
    await store.getState().completeExercise(10);
    await store.getState().completeExercise(60);

    const state = store.getState();
    expect(state.status).toBe("resting");
    expect(state.timerDuration).toBe(90); // The longer round rest
  });

  test("a rest inside a round is the short one", async () => {
    await store.getState().startSession(mockQuest, "medium");
    store.getState().finishCountdown();
    await store.getState().completeExercise(10);

    const state = store.getState();
    expect(state.status).toBe("resting");
    expect(state.timerDuration).toBe(30);
    expect(state.currentRoundIndex).toBe(0);
  });

  test("a round rest of zero skips the rest screen, it does not fall back", async () => {
    await store
      .getState()
      .startSession({ ...mockQuest, roundRestSeconds: 0 } as unknown as Quest, "medium");
    store.getState().finishCountdown();
    await store.getState().completeExercise(10);
    expect(store.getState().timerDuration).toBe(30); // still rests between exercises
    await store.getState().completeExercise(60);

    const state = store.getState();
    expect(state.status).toBe("running");
    expect(state.currentRoundIndex).toBe(1);
    expect(state.currentExerciseIndex).toBe(0);
  });

  test("skipRest starts next round", async () => {
    await store.getState().startSession(mockQuest, "medium");
    store.getState().finishCountdown();
    await store.getState().completeExercise(10);
    await store.getState().completeExercise(60);
    store.getState().skipRest();

    const state = store.getState();
    expect(state.status).toBe("running");
    expect(state.currentRoundIndex).toBe(1);
    expect(state.currentExerciseIndex).toBe(0);
  });

  describe("restsCutShort: what makes the victory screen offer the rest setting", () => {
    /** Into the rest after `index - 1`, `taken` seconds ago, and out of it. */
    const leaveRest = (index: number, taken: number) => {
      store.setState({
        status: "resting",
        currentExerciseIndex: index,
        timerStartTimestamp: Date.now() - taken * 1000,
        timerDuration: 30,
      });
      store.getState().skipRest();
      return store.getState().restsCutShort;
    };
    beforeEach(async () => {
      await store.getState().startSession(mockQuest, "medium");
      store.getState().finishCountdown();
    });

    test("counts a rest left 5 s early or more, not one that ran out", () => {
      expect(leaveRest(1, 10)).toBe(1);
      expect(leaveRest(1, 24)).toBe(2);
      expect(leaveRest(1, 27)).toBe(2);
      expect(leaveRest(1, 30)).toBe(2);
    });

    test("a rest made longer and left after the quest's own number is a full rest", () => {
      store.setState({
        status: "resting",
        currentExerciseIndex: 1,
        timerStartTimestamp: Date.now() - 40_000,
        timerDuration: 30,
      });
      store.getState().addRestTime(30);
      store.getState().skipRest();
      expect(store.getState().restsCutShort).toBe(0);
    });

    test("neither the rest between rounds nor the one behind the last set counts", () => {
      expect(leaveRest(0, 1)).toBe(0);
      expect(leaveRest(mockQuest.exercises.length, 1)).toBe(0);
    });

    test("a new session starts from zero", async () => {
      expect(leaveRest(1, 1)).toBe(1);
      // A live session refuses a second start, so the first one ends before it.
      store.setState({ status: "finished" });
      await store.getState().startSession(mockQuest, "medium");
      expect(store.getState().restsCutShort).toBe(0);
    });
  });

  /**
   * The report: the last squat of a session went straight to the summary, which had already saved
   * the count, so the one set with no rest screen after it was the one set nobody could correct.
   */
  test("the last set rests like any other, so its count can still be corrected", async () => {
    await store.getState().startSession(mockQuest, "medium");
    store.setState({
      status: "running",
      currentRoundIndex: 1,
      currentExerciseIndex: 1,
      totalPausedTime: 0,
    });

    store.getState().completeExercise(40);
    expect(store.getState().status).toBe("resting");
    // No countdown is shown behind the last set, but it still has a clock: a hero who walks away
    // reaches the summary (and the save) on their own, instead of resting until the snapshot expires.
    expect(store.getState().timerDuration).toBe(FINAL_REST_SECONDS);

    store.getState().updateLastResult(55);
    // Ten seconds spent correcting it: the session ended at the set, not at the tap.
    store.setState({ timerStartTimestamp: Date.now() - 10_000 });
    store.getState().skipRest();

    const state = store.getState();
    expect(state.status).toBe("finished");
    expect(state.results.at(-1)?.result.value).toBe(55);
    expect(state.totalPausedTime).toBeGreaterThanOrEqual(10_000);
  });

  /**
   * F11: "Temps total 1:59" above "Séance la plus longue 2 min 21 s", one session, one screen. The
   * victory screen read the clock when it opened and `saveSession` read it again when it ran, and
   * under two minutes the save waits behind "that was short": the journal got the reading time.
   * Both doors to "finished" stamp the end, and both readers stop there.
   */
  describe("the pain stop", () => {
    const completed = require("@/db/completed") as { createCompletedSession: jest.Mock };

    beforeEach(async () => {
      await store.getState().startSession(mockQuest, "medium");
      store.getState().skipWarmup();
      store.getState().finishCountdown();
      store.getState().completeExercise(10);
      completed.createCompletedSession.mockClear();
    });

    test("ends the session where it stands and keeps the sets as they are", async () => {
      const done = store.getState().results;

      store.getState().stopForPain();

      expect(store.getState().status).toBe("finished");
      expect(store.getState().stopReason).toBe("pain");
      expect(store.getState().results).toEqual(done);

      await store.getState().saveSession(null);
      const row = completed.createCompletedSession.mock.calls[0]?.[0];
      expect(row.stopReason).toBe("pain");
      expect(row.exercises).toEqual(done);
      expect(row.rounds).toBe(mockQuest.rounds);
    });

    test("a session ended the normal way writes no reason", async () => {
      store.setState({ status: "finished", endTime: Date.now() });
      await store.getState().saveSession(null);
      expect(completed.createCompletedSession.mock.calls[0]?.[0].stopReason).toBeNull();
    });

    test("a pause under way is not session time", () => {
      const now = jest.spyOn(Date, "now");
      now.mockReturnValue(5_000_000);
      store.getState().pauseSession();
      now.mockReturnValue(5_600_000);

      store.getState().stopForPain();

      expect(store.getState().endTime).toBe(5_000_000);
      expect(store.getState().prePauseStatus).toBeNull();
      now.mockRestore();
    });

    test("does not outlive the session, in either direction", async () => {
      store.getState().stopForPain();
      store.getState().quitSession();
      expect(store.getState().stopReason).toBeNull();

      store.getState().stopForPain(); // Idle: nothing to stop.
      expect(store.getState().stopReason).toBeNull();
      expect(store.getState().status).toBe("idle");

      await store.getState().startSession(mockQuest, "medium");
      expect(store.getState().stopReason).toBeNull();
    });
  });

  describe("a short session kept after a delay", () => {
    const completed = require("@/db/completed") as { createCompletedSession: jest.Mock };
    const T0 = 1_760_000_000_000;
    let now: jest.SpyInstance<number, []>;

    // With a pace per rep, so the journal's own ceiling (twice the estimate) is a real number.
    const paced = {
      ...mockQuest,
      exercises: mockQuest.exercises.map((qex) => ({
        ...qex,
        exercise: { ...qex.exercise, secondsPerRep: 3 },
      })),
    } as unknown as Quest;

    beforeEach(async () => {
      now = jest.spyOn(Date, "now").mockReturnValue(T0);
      await store.getState().startSession(paced, "medium");
      store.getState().finishCountdown();
      store.getState().completeExercise(10);
      // On the last set, with one behind it: a session with nothing in it cannot be skipped out of.
      store.setState({ status: "running", currentRoundIndex: 1, currentExerciseIndex: 1 });
      completed.createCompletedSession.mockClear();
    });
    afterEach(() => now.mockRestore());

    /** The hero reads the question for 31 s, taps "Keep it", and the journal row is written. */
    const keptAfterReading = async () => {
      const onVictoryScreen = recordedDurationSeconds();
      now.mockReturnValue(Date.now() + 31_000);
      await store.getState().saveSession(null);
      const row = completed.createCompletedSession.mock.calls[0]?.[0];
      return { onVictoryScreen, inJournal: row.durationSeconds as number };
    };

    test("ended from the rest behind the last set: one duration, on the screen and in the journal", async () => {
      now.mockReturnValue(T0 + 90_000);
      store.getState().completeExercise(40);
      // Ten seconds correcting the count, which the clock already leaves out.
      now.mockReturnValue(T0 + 100_000);
      store.getState().skipRest();
      expect(store.getState().status).toBe("finished");

      const { onVictoryScreen, inJournal } = await keptAfterReading();
      expect(onVictoryScreen).toBe(90);
      expect(inJournal).toBe(90);
      // And a second look at the screen's figure, after the save, has not moved either.
      expect(recordedDurationSeconds()).toBe(90);
    });

    test("ended on the last tap, with no rest behind it: the same", async () => {
      now.mockReturnValue(T0 + 75_000);
      store.getState().skipExercise();
      expect(store.getState().status).toBe("finished");

      const { onVictoryScreen, inJournal } = await keptAfterReading();
      expect(onVictoryScreen).toBe(75);
      expect(inJournal).toBe(75);
    });

    test("the next session starts its own clock", async () => {
      now.mockReturnValue(T0 + 75_000);
      store.getState().skipExercise();
      expect(store.getState().endTime).toBe(T0 + 75_000);
      await store.getState().startSession(paced, "medium");

      expect(store.getState().endTime).toBeNull();
    });
  });

  test("a skipped last set has nothing to correct and ends at once", async () => {
    await store.getState().startSession(mockQuest, "medium");
    store.getState().finishCountdown();
    store.getState().completeExercise(10);
    store.setState({ status: "running", currentRoundIndex: 1, currentExerciseIndex: 1 });

    store.getState().skipExercise();

    expect(store.getState().status).toBe("finished");
  });

  test("pauseSession and resumeSession work", async () => {
    await store.getState().startSession(mockQuest, "medium");
    store.getState().finishCountdown();
    store.getState().pauseSession();

    expect(store.getState().status).toBe("paused");
    expect(store.getState().prePauseStatus).toBe("running");

    store.getState().resumeSession();

    expect(store.getState().status).toBe("running");
  });

  test("updateLastResult clamps values to be > 0", async () => {
    await store.getState().startSession(mockQuest, "medium");
    store.getState().finishCountdown();
    await store.getState().completeExercise(10);
    store.getState().updateLastResult(0);

    let results = store.getState().results;
    expect(results[results.length - 1]?.result.value).toBe(1);

    store.getState().updateLastResult(-5);

    results = store.getState().results;
    expect(results[results.length - 1]?.result.value).toBe(1);
  });

  test("the recovery snapshot preserves the active timer start", async () => {
    store.setState({
      quest: mockQuest,
      status: "resting",
      startTime: 1000,
      totalPausedTime: 0,
      timerStartTimestamp: 2000,
      timerDuration: 30,
    });

    // The store's subscriber is the only writer of the slot; a result landing is the
    // progress change it saves on.
    store.setState((s) => ({ results: [...s.results, s.results[0] ?? ({} as never)] }));

    await waitFor(() => expect(preferences.setSavedSession).toHaveBeenCalled());
    const saved = JSON.parse(
      (preferences.setSavedSession as jest.Mock).mock.calls.at(-1)?.[0] ?? "{}",
    );
    expect(saved.timerStartTimestamp).toBe(2000);
  });

  /**
   * Regression: `startSession` only loaded a boss when handed an `adventureId`, and no caller
   * ever had one — an adventure step carries its run step id and nothing else. The whole boss
   * system (HP bar, damage, taunts, defeat, village banners) was unreachable in the app while
   * its own tests passed.
   */
  describe("boss fights", () => {
    const dbMock = require("@/db") as { getAdventureIdForRunStep: jest.Mock };
    const bossMock = require("@/db/bossFights") as { getOrCreateBossFight: jest.Mock };

    const boss = {
      id: 7,
      adventureId: 42,
      totalHp: 100,
      currentHp: 100,
      weaknessMuscle: null,
      resistanceMuscle: null,
      defeatedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      imagePath: "assets/placeholder.jpg",
    };

    beforeEach(() => {
      dbMock.getAdventureIdForRunStep.mockClear().mockResolvedValue(42);
      bossMock.getOrCreateBossFight.mockClear().mockResolvedValue(boss);
    });

    afterEach(() => {
      dbMock.getAdventureIdForRunStep.mockResolvedValue(null);
      bossMock.getOrCreateBossFight.mockResolvedValue(null);
    });

    test("never starts over a live session, because its name is what the fixes are filed under", async () => {
      // An outing paused by the hardware back button still holds its uuid, and every GPS point
      // written so far is filed under it. `startSession` used to overwrite both unconditionally,
      // and the guard lived on the Home tile alone: the hero going back to change a walk's goal,
      // through the quest screen, lost the walk. Now the store refuses, and the caller lands the
      // hero on the session that is already running.
      await store.getState().startSession(mockQuest, "medium");
      const live = store.getState().sessionUuid;
      store.setState({ status: "running" });

      await store.getState().startSession(mockQuest, "hard");

      expect(store.getState().sessionUuid).toBe(live);
      expect(store.getState().userLevel).toBe("medium");
    });

    test("resolves the adventure from the run step alone", async () => {
      await store.getState().startSession(mockQuest, "medium", { adventureRunStepId: 5 });

      expect(dbMock.getAdventureIdForRunStep).toHaveBeenCalledWith(5);
      expect(bossMock.getOrCreateBossFight).toHaveBeenCalledWith(42, "medium");
      expect(store.getState().bossFight).toEqual(boss);
    });

    test("takes an explicit adventureId without a lookup", async () => {
      await store.getState().startSession(mockQuest, "medium", { adventureId: 42 });

      expect(dbMock.getAdventureIdForRunStep).not.toHaveBeenCalled();
      // The run's difficulty travels with it: the HP pool is scaled by it at creation.
      expect(bossMock.getOrCreateBossFight).toHaveBeenCalledWith(42, "medium");
    });

    /**
     * A boss killed on an earlier step stays killed: the remaining sessions of the campaign are
     * ordinary training. Carrying the dead fight in put a 0-HP arena (taunts included) on every
     * one of those screens.
     */
    test("a session against an already-dead boss carries no fight at all", async () => {
      bossMock.getOrCreateBossFight.mockResolvedValue({
        ...boss,
        currentHp: 0,
        defeatedAt: new Date(),
      });

      await store.getState().startSession(mockQuest, "medium", { adventureId: 42 });

      expect(store.getState().bossFight).toBeNull();
      expect(store.getState().bossStartHp).toBeNull();
    });

    // The path the app calls: every muscle of the movement reaches the boss, not the first alone.
    test("push-ups hit a chest weakness, and a correction re-lands it", async () => {
      const rand = jest.spyOn(Math, "random").mockReturnValue(0.99); // never a crit
      bossMock.getOrCreateBossFight.mockResolvedValue({
        ...boss,
        weaknessMuscle: "chest",
        resistanceMuscle: "arms",
      });
      const pushups = {
        ...mockQuest,
        exercises: [
          {
            exercise: { id: 1, enName: "Pushups", muscles: ["arms", "chest", "shoulder"] },
            target: { type: "reps", value: 10 },
          },
        ],
      } as unknown as Quest;
      await store.getState().startSession(pushups, "medium", { adventureId: 42 });

      store.getState().completeExercise(8);
      expect(store.getState().pendingDamage[0]).toMatchObject({ damage: 12, muscle: "chest" });

      store.getState().updateLastResult(10);
      expect(store.getState().pendingDamage[0]).toMatchObject({ damage: 15, muscle: "chest" });
      expect(store.getState().bossFight?.currentHp).toBe(85);

      rand.mockRestore();
    });

    // The journal records the corrected reps; the boss takes damage for them up to two past the
    // prescribed ten, and no further (`damagingValue`): the fight does not pay for grinding reps.
    test("correcting the last result re-lands the banked hit", async () => {
      const rand = jest.spyOn(Math, "random").mockReturnValue(0.99); // never a crit
      await store.getState().startSession(mockQuest, "medium", { adventureId: 42 });

      store.getState().completeExercise(8);
      expect(store.getState().pendingDamage).toHaveLength(1);
      expect(store.getState().pendingDamage[0]?.damage).toBe(8);
      expect(store.getState().bossFight?.currentHp).toBe(92);

      store.getState().updateLastResult(15);
      const state = store.getState();
      expect(state.results.at(-1)?.result.value).toBe(15);
      expect(state.pendingDamage).toHaveLength(1);
      expect(state.pendingDamage[0]?.damage).toBe(12);
      expect(state.bossFight?.currentHp).toBe(88);

      rand.mockRestore();
    });

    // A hold left running (a 60 s plank logged at 362 s) is not a feat. The rest screen asks; an
    // unanswered rest logs the target, and the boss takes damage for that, not for the raw hold.
    describe("a hold left running", () => {
      const holdThenRest = async (seconds: number) => {
        await store.getState().startSession(mockQuest, "medium", { adventureId: 42 });
        // The plank slot of round one: the index moves to the next round on completion.
        store.setState({ status: "running", currentExerciseIndex: 1 });
        store.getState().completeExercise(seconds);
      };

      test("an unanswered suspicious hold logs the target and recomputes the boss damage", async () => {
        const rand = jest.spyOn(Math, "random").mockReturnValue(0.99); // never a crit
        await holdThenRest(60);
        const control = store.getState().pendingDamage[0]?.damage;
        store.setState({ status: "idle" });

        await holdThenRest(362);
        expect(store.getState().status).toBe("resting");
        // The hit is already the target's, before the rest is answered: a hold lands its
        // prescribed seconds and nothing past them. It used to land all 362 and be rewound here.
        const raw = store.getState().pendingDamage.at(-1)?.damage;
        expect(raw).toBe(control);

        store.getState().skipRest();

        const state = store.getState();
        expect(state.results.at(-1)?.result.value).toBe(60);
        expect(state.pendingDamage.at(-1)?.damage).toBe(control);
        expect(state.bossFight?.currentHp).toBe(100 - (control ?? 0) * state.pendingDamage.length);
        rand.mockRestore();
      });

      test("keeping the held time survives the end of the rest", async () => {
        await holdThenRest(362);
        store.getState().keepLongHold();

        store.getState().skipRest();

        expect(store.getState().results.at(-1)?.result.value).toBe(362);
      });

      // Keeping moves nothing else the snapshot watches, so a crash after "Keep it" recovered a
      // rest that then logged the target over the hero's answer.
      test("keeping the held time is written to the recovery snapshot", async () => {
        await holdThenRest(362);
        (preferences.setSavedSession as jest.Mock).mockClear();

        store.getState().keepLongHold();

        await waitFor(() => expect(preferences.setSavedSession).toHaveBeenCalled());
        const saved = JSON.parse(
          (preferences.setSavedSession as jest.Mock).mock.calls.at(-1)?.[0] ?? "{}",
        );
        expect(saved.longHoldKept).toBe(true);
      });

      // No rest screen, no question: the target is logged on the spot, as an unanswered rest does.
      test("a quest without rests logs the target straight away", async () => {
        const noRest = { ...mockQuest, restSeconds: 0, roundRestSeconds: 0 } as unknown as Quest;
        await store.getState().startSession(noRest, "medium");
        store.setState({ status: "running", currentExerciseIndex: 1 });

        store.getState().completeExercise(362);

        expect(store.getState().status).toBe("running");
        expect(store.getState().results.at(-1)?.result.value).toBe(60);
      });

      test("a normal overshoot is left alone", async () => {
        await holdThenRest(150);

        store.getState().skipRest();

        expect(store.getState().results.at(-1)?.result.value).toBe(150);
      });
    });

    test("starts a plain quest with no boss and no lookup", async () => {
      await store.getState().startSession(mockQuest, "medium");

      expect(dbMock.getAdventureIdForRunStep).not.toHaveBeenCalled();
      expect(store.getState().bossFight).toBeNull();
    });

    // A failed lookup must not take the session down with it.
    test("still starts the session when the lookup throws", async () => {
      dbMock.getAdventureIdForRunStep.mockRejectedValue(new Error("no db"));

      await store.getState().startSession(mockQuest, "medium", { adventureRunStepId: 5 });

      expect(store.getState().status).toBe("countdown");
      expect(store.getState().bossFight).toBeNull();
    });
  });

  describe("warm-up", () => {
    const prefs = require("@/db/preferences").preferences as {
      getWarmupEnabled: jest.Mock;
      getTrainingLevel: jest.Mock;
    };

    beforeEach(() => {
      useSettingsStore.setState({ warmupTransition: "5" });
    });

    afterEach(() => {
      prefs.getWarmupEnabled.mockResolvedValue(false);
      useSettingsStore.setState({ prepMode: "timer", warmupTransition: "5" });
    });

    // Auto: ten seconds while the movements are new, then five. The count is the journal's
    // before this session, held for the whole warm-up.
    test.each([
      [0, 10],
      [2, 10],
      [3, 5],
    ])("an auto transition after %i sessions runs %i seconds", async (sessions, seconds) => {
      const db = require("@/db/completed") as { getSessionAggregates: jest.Mock };
      db.getSessionAggregates.mockResolvedValueOnce({ totalSessions: sessions });
      useSettingsStore.setState({ warmupTransition: "auto" });
      prefs.getWarmupEnabled.mockResolvedValue(true);
      await store.getState().startSession(mockQuest, "medium");

      store.getState().nextWarmupStep();

      expect(store.getState().warmupSessionsBefore).toBe(sessions);
      expect(store.getState().warmupPrep).toBe(true);
      expect(store.getState().timerDuration).toBe(seconds);
    });

    // The report, four times over: the first movement's thirty seconds started on the tap on
    // Start, before the hero had seen what the movement was.
    const seen = (sessions: number) => {
      const db = require("@/db/completed") as { getSessionAggregates: jest.Mock };
      db.getSessionAggregates.mockResolvedValueOnce({ totalSessions: sessions });
    };

    // The hero's very first warm-up waits for GO, whatever prepMode says: nobody has read the
    // movement yet. Every later session keeps the setting.
    test("the very first session waits for GO even with the ten-second wait chosen", async () => {
      seen(0);
      prefs.getWarmupEnabled.mockResolvedValue(true);

      await store.getState().startSession(mockQuest, "medium");

      expect(store.getState().warmupPrep).toBe(true);
      expect(store.getState().timerStartTimestamp).toBeNull();
      store.getState().startWarmupMove();
      store.getState().nextWarmupStep();
      // The transition after it is the setting's own: five seconds of a clock, not a tap.
      expect(store.getState().timerStartTimestamp).not.toBeNull();
    });

    test("a second session opens on the ten-second wait again", async () => {
      seen(1);
      prefs.getWarmupEnabled.mockResolvedValue(true);

      await store.getState().startSession(mockQuest, "medium");

      expect(store.getState().timerStartTimestamp).not.toBeNull();
      expect(store.getState().timerDuration).toBe(PREP_SECONDS);
    });

    test("a session opens on the wait before the first movement, not on its clock", async () => {
      seen(1);
      prefs.getWarmupEnabled.mockResolvedValue(true);

      await store.getState().startSession(mockQuest, "medium");

      expect(store.getState().status).toBe("warmup");
      expect(store.getState().warmupIndex).toBe(0);
      expect(store.getState().warmupPrep).toBe(true);
      expect(store.getState().timerDuration).toBe(PREP_SECONDS);
    });

    test("the wait hands over to the movement with its whole clock", async () => {
      prefs.getWarmupEnabled.mockResolvedValue(true);
      await store.getState().startSession(mockQuest, "medium");

      store.getState().startWarmupMove();

      expect(store.getState().warmupIndex).toBe(0);
      expect(store.getState().warmupPrep).toBe(false);
      expect(store.getState().timerDuration).toBe(WARMUP_SEQUENCE[0].seconds);
    });

    // Issue #198: with no gap the hero paused by hand to get from a plank to a wall sit. Each
    // movement after the first opens on a transition, five seconds unless Settings says otherwise.
    test("it walks the sequence through a transition before each movement, then opens the start screen", async () => {
      prefs.getWarmupEnabled.mockResolvedValue(true);
      await store.getState().startSession(mockQuest, "medium");

      for (let i = 1; i < WARMUP_SEQUENCE.length; i++) {
        store.getState().startWarmupMove();
        store.getState().nextWarmupStep();
        expect(store.getState().warmupIndex).toBe(i);
        expect(store.getState().warmupPrep).toBe(true);
        expect(store.getState().timerDuration).toBe(5);
        expect(store.getState().timerStartTimestamp).not.toBeNull();
      }

      store.getState().nextWarmupStep();
      expect(store.getState().status).toBe("countdown");
      expect(store.getState().timerDuration).toBe(PREP_SECONDS);
    });

    test("a transition hands over to the movement with its whole clock", async () => {
      prefs.getWarmupEnabled.mockResolvedValue(true);
      await store.getState().startSession(mockQuest, "medium");
      store.getState().startWarmupMove();
      store.getState().nextWarmupStep();

      store.getState().startWarmupMove();

      expect(store.getState().warmupIndex).toBe(1);
      expect(store.getState().warmupPrep).toBe(false);
      expect(store.getState().timerDuration).toBe(WARMUP_SEQUENCE[1]?.seconds);
    });

    test("a ten-second transition runs ten seconds", async () => {
      useSettingsStore.setState({ warmupTransition: "10" });
      prefs.getWarmupEnabled.mockResolvedValue(true);
      await store.getState().startSession(mockQuest, "medium");

      store.getState().nextWarmupStep();

      expect(store.getState().warmupPrep).toBe(true);
      expect(store.getState().timerDuration).toBe(10);
    });

    // The first wait follows `prepMode`, the ones after it their own setting: a timer before the
    // first movement does not make the transitions run on one.
    test("a transition set to GO has no clock, whatever the first wait does", async () => {
      useSettingsStore.setState({ warmupTransition: "tap" });
      seen(1);
      prefs.getWarmupEnabled.mockResolvedValue(true);
      await store.getState().startSession(mockQuest, "medium");
      expect(store.getState().timerDuration).toBe(PREP_SECONDS);

      store.getState().startWarmupMove();
      store.getState().nextWarmupStep();

      expect(store.getState().warmupPrep).toBe(true);
      expect(store.getState().timerStartTimestamp).toBeNull();

      store.getState().pauseSession();
      store.getState().resumeSession();
      expect(store.getState().warmupPrep).toBe(true);
      expect(store.getState().timerStartTimestamp).toBeNull();
    });

    test("a transition paused halfway resumes with what was left of it", async () => {
      prefs.getWarmupEnabled.mockResolvedValue(true);
      await store.getState().startSession(mockQuest, "medium");
      store.getState().nextWarmupStep();
      const startedAt = store.getState().timerStartTimestamp;
      assert(startedAt !== null);

      const now = jest.spyOn(Date, "now").mockReturnValue(startedAt + 2_000);
      store.getState().pauseSession();
      now.mockReturnValue(startedAt + 62_000);
      store.getState().resumeSession();
      now.mockRestore();

      expect(store.getState().status).toBe("warmup");
      expect(store.getState().warmupPrep).toBe(true);
      expect(store.getState().timerStartTimestamp).toBe(startedAt + 60_000);
      expect(store.getState().timerDuration).toBe(5);
    });

    // A get-ready countdown before each movement made a continuous warm-up a series of standing
    // waits (audit 2026-10-03): "off" keeps that chaining for whoever wants it.
    test("with transitions off it walks straight from movement to movement", async () => {
      useSettingsStore.setState({ warmupTransition: "off" });
      prefs.getWarmupEnabled.mockResolvedValue(true);
      await store.getState().startSession(mockQuest, "medium");

      for (let i = 1; i < WARMUP_SEQUENCE.length; i++) {
        store.getState().startWarmupMove();
        store.getState().nextWarmupStep();
        expect(store.getState().status).toBe("warmup");
        expect(store.getState().warmupIndex).toBe(i);
        expect(store.getState().warmupPrep).toBe(false);
        expect(store.getState().timerDuration).toBe(WARMUP_SEQUENCE[i]?.seconds);
      }

      store.getState().nextWarmupStep();
      expect(store.getState().status).toBe("countdown");
      expect(store.getState().timerDuration).toBe(PREP_SECONDS);
    });

    test("Next on the first wait passes that movement for the second's transition", async () => {
      prefs.getWarmupEnabled.mockResolvedValue(true);
      await store.getState().startSession(mockQuest, "medium");

      store.getState().nextWarmupStep();

      expect(store.getState().warmupIndex).toBe(1);
      expect(store.getState().warmupPrep).toBe(true);
      expect(store.getState().timerStartTimestamp).not.toBeNull();
    });

    test("GO does nothing once the movement is running", async () => {
      prefs.getWarmupEnabled.mockResolvedValue(true);
      await store.getState().startSession(mockQuest, "medium");
      store.getState().startWarmupMove();
      const running = store.getState().timerStartTimestamp;

      store.getState().startWarmupMove();

      expect(store.getState().timerStartTimestamp).toBe(running);
    });

    test("a wait for GO has no clock, in the warm-up and on the start screen", async () => {
      useSettingsStore.setState({ prepMode: "tap" });
      prefs.getWarmupEnabled.mockResolvedValue(true);

      await store.getState().startSession(mockQuest, "medium");
      expect(store.getState().warmupPrep).toBe(true);
      expect(store.getState().timerStartTimestamp).toBeNull();

      store.getState().skipWarmup();
      expect(store.getState().status).toBe("countdown");
      expect(store.getState().timerStartTimestamp).toBeNull();
    });

    // Paused and resumed on a wait for GO, the wait must still be waiting: a clock conjured out
    // of the pause would start the movement on its own.
    test("a wait for GO survives a pause without growing a clock", async () => {
      useSettingsStore.setState({ prepMode: "tap" });
      prefs.getWarmupEnabled.mockResolvedValue(true);
      await store.getState().startSession(mockQuest, "medium");

      store.getState().pauseSession();
      store.getState().resumeSession();

      expect(store.getState().status).toBe("warmup");
      expect(store.getState().warmupPrep).toBe(true);
      expect(store.getState().timerStartTimestamp).toBeNull();
    });

    test("the warm-up the quest screen shows is the one that plays", async () => {
      prefs.getWarmupEnabled.mockResolvedValue(true);

      const shown = await loadWarmup(mockQuest);
      await store.getState().startSession(mockQuest, "medium");

      expect(shown.steps.length).toBeGreaterThan(0);
      expect(store.getState().warmupSequence).toEqual(shown.steps);
    });

    test("the quest screen shows no warm-up when it is switched off", async () => {
      prefs.getWarmupEnabled.mockResolvedValue(false);

      expect((await loadWarmup(mockQuest)).steps).toEqual([]);
    });

    // "Not for me" (issue #145): the movement in front of the hero, and every other step the
    // hero just set aside with it, leave what is left of this warm-up.
    test("dropping the first steps takes them out and opens the first wait on what is left", async () => {
      prefs.getWarmupEnabled.mockResolvedValue(true);
      await store.getState().startSession(mockQuest, "medium");
      const before = store.getState().warmupSequence.map((s) => s.exerciseName);
      const [first, ...rest] = before;
      const last = rest.at(-1);
      assert(first && last);

      store.getState().startWarmupMove();
      store.getState().dropWarmupSteps(new Set([first, last]));

      expect(store.getState().warmupSequence.map((s) => s.exerciseName)).toEqual(
        before.filter((name) => name !== first && name !== last),
      );
      expect(store.getState().warmupIndex).toBe(0);
      expect(store.getState().warmupPrep).toBe(true);
      expect(store.getState().timerDuration).toBe(PREP_SECONDS);
    });

    // The replacement first movement is new: it waits for GO when the hero asked, even with
    // transitions off, instead of starting its clock unread.
    test("Not for me on the first wait keeps a wait for GO, transitions off or not", async () => {
      useSettingsStore.setState({ prepMode: "tap", warmupTransition: "off" });
      prefs.getWarmupEnabled.mockResolvedValue(true);
      await store.getState().startSession(mockQuest, "medium");
      const first = store.getState().warmupSequence[0]?.exerciseName;
      assert(first);

      store.getState().dropWarmupSteps(new Set([first]));

      expect(store.getState().warmupIndex).toBe(0);
      expect(store.getState().warmupPrep).toBe(true);
      expect(store.getState().timerStartTimestamp).toBeNull();
    });

    test("dropping a later step opens the transition of what now stands there", async () => {
      prefs.getWarmupEnabled.mockResolvedValue(true);
      await store.getState().startSession(mockQuest, "medium");
      store.getState().nextWarmupStep();
      const second = store.getState().warmupSequence[1]?.exerciseName;
      assert(second);

      store.getState().dropWarmupSteps(new Set([second]));

      expect(store.getState().warmupIndex).toBe(1);
      expect(store.getState().warmupPrep).toBe(true);
      expect(store.getState().timerDuration).toBe(5);
    });

    test("a step already passed goes too, so Previous cannot walk back onto it", async () => {
      prefs.getWarmupEnabled.mockResolvedValue(true);
      await store.getState().startSession(mockQuest, "medium");
      const [first, second] = store.getState().warmupSequence.map((s) => s.exerciseName);
      assert(first && second);
      store.getState().nextWarmupStep();
      store.getState().nextWarmupStep();

      store.getState().dropWarmupSteps(new Set([first]));
      store.getState().previousWarmupStep();
      store.getState().previousWarmupStep();

      expect(store.getState().warmupSequence[store.getState().warmupIndex]?.exerciseName).toBe(
        second,
      );
    });

    test("dropping the last step left ends the warm-up on the start screen", async () => {
      prefs.getWarmupEnabled.mockResolvedValue(true);
      await store.getState().startSession(mockQuest, "medium");
      const sequence = store.getState().warmupSequence;
      for (let i = 1; i < sequence.length; i++) store.getState().nextWarmupStep();
      const last = sequence.at(-1);
      assert(last);

      store.getState().dropWarmupSteps(new Set([last.exerciseName]));

      expect(store.getState().status).toBe("countdown");
    });

    test("skipping goes straight to the start screen and journals nothing", async () => {
      prefs.getWarmupEnabled.mockResolvedValue(true);
      await store.getState().startSession(mockQuest, "medium");

      store.getState().skipWarmup();

      expect(store.getState().status).toBe("countdown");
      expect(store.getState().warmupPrep).toBe(false);
      // A warm-up is preparation, not work: no result may reach the journal from it.
      expect(store.getState().results).toEqual([]);
    });

    // The first movement included: its longer wait was for reading it, and the hero has.
    test("stepping back returns to the previous movement's transition", async () => {
      prefs.getWarmupEnabled.mockResolvedValue(true);
      await store.getState().startSession(mockQuest, "medium");

      store.getState().startWarmupMove();
      store.getState().nextWarmupStep();
      store.getState().startWarmupMove();
      store.getState().previousWarmupStep();

      expect(store.getState().status).toBe("warmup");
      expect(store.getState().warmupIndex).toBe(0);
      expect(store.getState().warmupPrep).toBe(true);
      expect(store.getState().timerDuration).toBe(5);
    });

    test("stepping back on the first movement does nothing", async () => {
      prefs.getWarmupEnabled.mockResolvedValue(true);
      await store.getState().startSession(mockQuest, "medium");

      store.getState().previousWarmupStep();

      expect(store.getState().status).toBe("warmup");
      expect(store.getState().warmupIndex).toBe(0);
    });

    test("quitting resets the warm-up position", async () => {
      prefs.getWarmupEnabled.mockResolvedValue(true);
      await store.getState().startSession(mockQuest, "medium");
      store.getState().nextWarmupStep();

      store.getState().quitSession();

      expect(store.getState().warmupIndex).toBe(0);
      expect(store.getState().warmupPrep).toBe(false);
    });

    test("quitting deletes the discarded trace only after the expedition flushed its buffer", async () => {
      const gps = require("@/db/gps") as { deletePoints: jest.Mock };
      gps.deletePoints.mockClear();
      await store.getState().startSession(mockQuest, "medium");
      const uuid = store.getState().sessionUuid;
      const order: string[] = [];
      let release: () => void = () => {};
      const end = jest.fn(
        () =>
          new Promise<void>((resolve) => {
            release = () => {
              order.push("end");
              resolve();
            };
          }),
      );
      gps.deletePoints.mockImplementationOnce(() => {
        order.push("delete");
        return Promise.resolve();
      });
      const state = useExpeditionStore.getState();
      useExpeditionStore.setState({ end } as never);

      store.getState().quitSession();
      expect(gps.deletePoints).not.toHaveBeenCalled();
      release();
      await new Promise((r) => setTimeout(r, 0));

      expect(order).toEqual(["end", "delete"]);
      expect(gps.deletePoints).toHaveBeenCalledWith(uuid);
      useExpeditionStore.setState({ end: state.end } as never);
    });

    test("turning it off starts on the countdown, as before", async () => {
      prefs.getWarmupEnabled.mockResolvedValue(false);

      await store.getState().startSession(mockQuest, "medium");

      expect(store.getState().status).toBe("countdown");
    });
  });

  /**
   * Damage used to be written to the database the instant an exercise was completed, which made
   * the boss's HP a fact before the session that caused it existed. Two ways to exploit that:
   * replay a round and its damage counted twice, or quit before the victory screen and the
   * damage stuck with no session to account for it. Hits are now banked in memory and committed
   * once, in `saveSession`.
   */
  describe("boss damage is only owed until the session is saved", () => {
    const bossMock = require("@/db/bossFights") as { persistSessionDamage: jest.Mock };

    const boss = {
      id: 3,
      adventureId: 42,
      totalHp: 1000,
      currentHp: 1000,
      weaknessMuscle: null,
      resistanceMuscle: null,
      defeatedAt: null,
    };

    beforeEach(() => {
      bossMock.persistSessionDamage.mockClear();
      store.setState({
        quest: mockQuest,
        status: "running",
        startTime: 1000,
        bossFight: { ...boss } as never,
        bossStartHp: 1000,
        felledByFinalBlow: false,
        pendingDamage: [],
        currentRoundIndex: 0,
        currentExerciseIndex: 0,
        results: [],
        savedSessionId: null,
        crestSeenBefore: null,
      });
    });

    test("a hit lands on screen without reaching the database", async () => {
      await store.getState().completeExercise(10);

      const state = store.getState();
      expect(state.pendingDamage).toHaveLength(1);
      expect(state.bossFight?.currentHp).toBeLessThan(1000);
      expect(bossMock.persistSessionDamage).not.toHaveBeenCalled();
    });

    test("restarting a round gives back exactly the HP that round took off", async () => {
      // Round 1, both exercises.
      await store.getState().completeExercise(10);
      await store.getState().completeExercise(60);
      const afterRoundOne = store.getState().bossFight?.currentHp ?? 0;
      expect(store.getState().currentRoundIndex).toBe(1);

      // Round 2, one exercise in — then the hero restarts it.
      await store.getState().completeExercise(10);
      expect(store.getState().bossFight?.currentHp).toBeLessThan(afterRoundOne);

      store.getState().restartRound();

      const state = store.getState();
      // Back to where round 2 began, not lower.
      expect(state.bossFight?.currentHp).toBe(afterRoundOne);
      // Only round 1's hits survive.
      expect(state.pendingDamage.every((hit) => hit.roundIndex === 0)).toBe(true);
    });

    // `computeDamage` banks the full blow while the HP stop at 0. A correction or a restart must
    // give back what the hit really removed, or a boss felled by an overkill comes back to life
    // in memory (no Triumph, a live boss on the victory screen) while the database has it dead.
    describe("a refund is what the hit really removed", () => {
      const pushups = {
        id: 1,
        rounds: 3,
        restSeconds: 30,
        roundRestSeconds: 90,
        exercises: [
          {
            exercise: { id: 1, enName: "Pushups", muscles: [] },
            target: { type: "reps", value: 10 },
          },
        ],
      } as unknown as Quest;
      let rand: jest.SpyInstance;

      const fight = (hp: number) => ({ ...boss, totalHp: hp, currentHp: hp });
      const hp = () => store.getState().bossFight?.currentHp;
      const dead = () => store.getState().bossFight?.defeatedAt;
      const fightAndHit = (bossHp: number, reps: number[]) => {
        store.setState({ quest: pushups, bossFight: fight(bossHp) as never, bossStartHp: bossHp });
        for (const r of reps) store.getState().completeExercise(r);
      };

      beforeEach(() => {
        rand = jest.spyOn(Math, "random").mockReturnValue(0.99); // never a crit
      });
      afterEach(() => rand.mockRestore());

      test("an overkill corrected down but still lethal keeps the boss dead", () => {
        fightAndHit(25, [10, 10, 12]); // 5 HP left, the killing set of 12 removes 5
        expect(hp()).toBe(0);
        expect(dead()).toBeTruthy();

        store.getState().updateLastResult(11);

        expect(hp()).toBe(0);
        expect(dead()).toBeTruthy();
      });

      test("a correction low enough to spare the boss leaves its real HP", () => {
        fightAndHit(25, [10, 10, 10]); // 25 -> 15 -> 5 -> 0, the last removes 5 only
        expect(hp()).toBe(0);

        store.getState().updateLastResult(3);
        expect(hp()).toBe(2);
        expect(dead()).toBeNull();

        store.getState().updateLastResult(12); // and up again: dead, the log says 12
        expect(hp()).toBe(0);
        expect(dead()).toBeTruthy();
        expect(store.getState().pendingDamage.at(-1)?.damage).toBe(12);
      });

      test("the logged damage stays the full blow", () => {
        fightAndHit(25, [10, 10, 12]);
        store.getState().updateLastResult(11);
        expect(store.getState().pendingDamage.map((h) => h.damage)).toEqual([10, 10, 11]);
      });

      test("restarting the round that felled the boss gives back only what it took", () => {
        fightAndHit(25, [10, 10, 12]); // round 2 removes 5 of the 12
        expect(hp()).toBe(0);
        expect(store.getState().currentRoundIndex).toBe(2);

        store.getState().restartRound();

        expect(hp()).toBe(5);
        expect(dead()).toBeNull();
      });

      test("a hit saved before `removed` existed refunds its damage, as it always did", () => {
        store.setState({
          quest: pushups,
          bossFight: { ...fight(100), currentHp: 92 } as never,
          currentRoundIndex: 0,
          results: [
            {
              exerciseId: 1,
              roundIndex: 0,
              sortOrder: 0,
              result: { type: "reps", value: 8 },
              target: { type: "reps", value: 10 },
              prescribed: 10,
            },
          ] as never,
          pendingDamage: [
            {
              roundIndex: 0,
              exerciseId: 1,
              damage: 8,
              isCritical: false,
              muscle: null,
              style: "rep",
            },
          ] as never,
        });

        store.getState().updateLastResult(10);

        expect(hp()).toBe(90);
      });
    });

    test("quitting takes the damage with it", async () => {
      await store.getState().completeExercise(10);
      expect(store.getState().pendingDamage).toHaveLength(1);

      store.getState().quitSession();

      expect(store.getState().pendingDamage).toEqual([]);
      expect(store.getState().bossFight).toBeNull();
      expect(bossMock.persistSessionDamage).not.toHaveBeenCalled();
    });

    test("saving commits the banked hits once, against the session that earned them", async () => {
      await store.getState().completeExercise(10);
      await store.getState().completeExercise(60);

      await store.getState().saveSession(null);

      expect(bossMock.persistSessionDamage).toHaveBeenCalledTimes(1);
      const [fightId, hits, sessionId] = bossMock.persistSessionDamage.mock.calls[0];
      expect(fightId).toBe(3);
      expect(hits).toHaveLength(2);
      expect(sessionId).toBe(1);
      // Emptied, so the victory screen's retry cannot land them a second time.
      expect(store.getState().pendingDamage).toEqual([]);
    });

    /**
     * persistSessionDamage drops hits without throwing when the fight row is gone or the boss is
     * already dead. Clearing on that answer is how a session's work disappears with no log row and
     * no error to find weeks later — so the hits stay, and the drop is reported.
     */
    test("hits the database refused are kept, not silently dropped", async () => {
      const reporter = require("@/src/reportError") as { reportError: jest.Mock };
      reporter.reportError.mockClear();
      bossMock.persistSessionDamage.mockResolvedValueOnce(false);

      await store.getState().completeExercise(10);
      await store.getState().saveSession(null);

      expect(store.getState().pendingDamage).toHaveLength(1);
      expect(reporter.reportError).toHaveBeenCalledWith(
        "session.commitPendingDamage",
        expect.any(Error),
      );
    });

    /**
     * The session's name has to be the same one from its first second to the journal, because
     * an expedition files a GPS point every second under `gps_points.sessionId` and there is no
     * row to point at until the very end. A uuid minted at save time would leave every one of
     * those points belonging to a session that, as far as any query is concerned, never
     * happened — which is precisely how the first draft of this design described a resume it
     * could not have delivered.
     */
    test("the session carries one name from its first second into the journal", async () => {
      const completed = require("@/db/completed") as { createCompletedSession: jest.Mock };
      completed.createCompletedSession.mockClear();

      // Through the real door, not the fixture: the point is that starting a session is what
      // mints the name, and that the same one survives to the row.
      //
      // Idle first, because this describe's setup leaves a session running and the store now
      // refuses to start one over a live one: overwriting `sessionUuid` orphans every GPS fix
      // filed under it. Nothing in this test is about that guard, so it starts from a clean one.
      store.setState({ status: "idle" });
      await store.getState().startSession(mockQuest, "medium");
      const atStart = store.getState().sessionUuid;
      expect(atStart).toEqual(expect.any(String));

      store.setState({
        results: [{ exerciseId: 1, sortOrder: 0, result: { type: "reps", value: 10 } }],
      });
      await store.getState().saveSession(null);

      expect(completed.createCompletedSession).toHaveBeenCalledWith(
        expect.objectContaining({ uuid: atStart }),
      );
    });

    test("only a lightened quest is saved as lightened, so a light week judges the rest (D-52)", async () => {
      const completed = require("@/db/completed") as { createCompletedSession: jest.Mock };
      completed.createCompletedSession.mockClear();
      for (const lightened of [true, undefined]) {
        store.setState({ status: "idle" });
        await store.getState().startSession({ ...mockQuest, lightened } as Quest, "medium");
        store.setState({
          results: [{ exerciseId: 1, sortOrder: 0, result: { type: "reps", value: 10 } }],
        });
        await store.getState().saveSession(null);
      }
      expect(completed.createCompletedSession.mock.calls.map((c) => c[0].lightened)).toEqual([
        true,
        false,
      ]);
    });

    /**
     * saveSession is a dozen awaits long and is not one transaction, so a failure halfway
     * through leaves the session row written — and the victory screen offers a retry button for
     * exactly that case. Without this, the retry banks the workout a second time.
     */
    test("a retry after a partial failure resumes the session, it does not bank a second one", async () => {
      const completed = require("@/db/completed") as { createCompletedSession: jest.Mock };
      const records = require("@/db/personalRecords") as { checkForNewRecords: jest.Mock };
      completed.createCompletedSession.mockClear();

      // First attempt dies after the session row is in.
      records.checkForNewRecords.mockRejectedValueOnce(new Error("db went away"));
      await expect(store.getState().saveSession(null)).rejects.toThrow("db went away");
      expect(completed.createCompletedSession).toHaveBeenCalledTimes(1);

      const result = await store.getState().saveSession(null);

      // Still one row: the retry reused it.
      expect(completed.createCompletedSession).toHaveBeenCalledTimes(1);
      expect(result.sessionId).toBe(1);
    });

    describe("the welcome after a week away", () => {
      const flame = (over: object) => ({
        current: 1,
        best: 1,
        isActive: true,
        lastWorkoutDate: null,
        inWindow: 1,
        quota: 2,
        dormant: 0,
        ...over,
      });
      const daysAgo = (n: number) =>
        new Date(Date.now() - n * 86_400_000).toLocaleDateString("en-CA");

      beforeEach(() => {
        store.setState({ streakSeenBefore: null });
      });

      test("a gap of a week is on the result, read before the streak is recounted", async () => {
        const order: string[] = [];
        (getStreakInfo as jest.Mock).mockImplementationOnce(() => {
          order.push("read");
          return Promise.resolve(flame({ lastWorkoutDate: daysAgo(12) }));
        });
        (updateStreakAfterSession as jest.Mock).mockImplementationOnce(() => {
          order.push("recount");
          return Promise.resolve(flame({ lastWorkoutDate: daysAgo(0) }));
        });

        const result = await store.getState().saveSession(null);

        expect(order).toEqual(["read", "recount"]);
        expect(result.returningAfter).toEqual({ days: 12, since: daysAgo(12) });
      });

      test("six days is not a gap, and a first session is not a return", async () => {
        (getStreakInfo as jest.Mock).mockResolvedValueOnce(flame({ lastWorkoutDate: daysAgo(6) }));
        expect((await store.getState().saveSession(null)).returningAfter).toBeNull();

        store.setState({ streakSeenBefore: null });
        (getStreakInfo as jest.Mock).mockResolvedValueOnce(flame({ lastWorkoutDate: null }));
        expect((await store.getState().saveSession(null)).returningAfter).toBeNull();
      });

      test("a retry keeps the gap the first pass saw, though the day now holds this session", async () => {
        const records = require("@/db/personalRecords") as { checkForNewRecords: jest.Mock };
        (getStreakInfo as jest.Mock).mockResolvedValueOnce(flame({ lastWorkoutDate: daysAgo(12) }));
        records.checkForNewRecords.mockRejectedValueOnce(new Error("db went away"));
        await expect(store.getState().saveSession(null)).rejects.toThrow("db went away");

        // A second read would find no last workout at all (the default), and no gap.
        const reads = (getStreakInfo as jest.Mock).mock.calls.length;
        const result = await store.getState().saveSession(null);

        expect((getStreakInfo as jest.Mock).mock.calls.length).toBe(reads);
        expect(result.returningAfter).toEqual({ days: 12, since: daysAgo(12) });
      });

      test("a flame that was banked and burns again says so, and the week kept is its own fact", async () => {
        (getStreakInfo as jest.Mock).mockResolvedValueOnce(
          flame({ lastWorkoutDate: daysAgo(20), current: 0, dormant: 45, inWindow: 1, quota: 2 }),
        );
        (updateStreakAfterSession as jest.Mock).mockResolvedValueOnce(
          flame({ current: 46, dormant: 0, inWindow: 2, quota: 2 }),
        );

        // Quota 2: one session this calendar week before, two after.
        (countSessionsSince as jest.Mock).mockResolvedValueOnce(1).mockResolvedValueOnce(2);

        const result = await store.getState().saveSession(null);

        expect(result.flameRelit).toBe(46);
        expect(result.weekKept).toBe(true);
      });

      test("the week is kept once, on the session that reaches the quota of the calendar week", async () => {
        // Quota 3, a steady hero: Monday, Wednesday, Friday, then a fourth session.
        const week = async (before: number, after: number) => {
          store.setState({ streakSeenBefore: null });
          (getStreakInfo as jest.Mock).mockResolvedValueOnce(flame({ quota: 3 }));
          (countSessionsSince as jest.Mock)
            .mockResolvedValueOnce(before)
            .mockResolvedValueOnce(after);
          return (await store.getState().saveSession(null)).weekKept;
        };
        expect(await week(0, 1)).toBe(false);
        expect(await week(1, 2)).toBe(false);
        expect(await week(2, 3)).toBe(true);
        expect(await week(3, 4)).toBe(false);
      });

      test("a flame back at one or two days is banked, not relit: the chip and Tonight agree", async () => {
        (getStreakInfo as jest.Mock).mockResolvedValueOnce(
          flame({ lastWorkoutDate: daysAgo(20), current: 0, dormant: 45 }),
        );
        (updateStreakAfterSession as jest.Mock).mockResolvedValueOnce(
          flame({ current: 2, dormant: 0 }),
        );

        const result = await store.getState().saveSession(null);

        expect(result.flameRelit).toBeNull();
      });

      test("the week is counted on the oath's frozen week, once, for before and after", async () => {
        (getOath as jest.Mock).mockResolvedValueOnce({ weekStartsOn: 0 });
        (getStreakInfo as jest.Mock).mockResolvedValueOnce(flame({ quota: 3 }));
        (countSessionsSince as jest.Mock).mockClear();

        await store.getState().saveSession(null);

        const calls = (countSessionsSince as jest.Mock).mock.calls;
        expect(calls).toHaveLength(2);
        expect(calls[0]?.[0].getDay()).toBe(0);
        expect(calls[1]?.[0].getTime()).toBe(calls[0]?.[0].getTime());
      });

      test("an unreadable week count is not a kept week", async () => {
        (getStreakInfo as jest.Mock).mockResolvedValueOnce(flame({ quota: 1 }));
        (countSessionsSince as jest.Mock)
          .mockRejectedValueOnce(new Error("db went away"))
          .mockResolvedValueOnce(1);

        const result = await store.getState().saveSession(null);

        expect(result.weekKept).toBe(false);
      });

      test("a first read that failed stays unknown on a retry, which does not read the row's day", async () => {
        const records = require("@/db/personalRecords") as { checkForNewRecords: jest.Mock };
        (getStreakInfo as jest.Mock).mockRejectedValueOnce(new Error("db went away"));
        records.checkForNewRecords.mockRejectedValueOnce(new Error("db went away"));
        await expect(store.getState().saveSession(null)).rejects.toThrow("db went away");

        const reads = (getStreakInfo as jest.Mock).mock.calls.length;
        (getStreakInfo as jest.Mock).mockResolvedValueOnce(flame({ lastWorkoutDate: daysAgo(12) }));
        const result = await store.getState().saveSession(null);

        expect((getStreakInfo as jest.Mock).mock.calls.length).toBe(reads);
        expect(result.returningAfter).toBeNull();
        // The queued value was never consumed: drop it so it does not leak into the next case.
        await getStreakInfo();
      });

      test("an unreadable flame says nothing and does not fail the save", async () => {
        (getStreakInfo as jest.Mock).mockRejectedValueOnce(new Error("db went away"));

        const result = await store.getState().saveSession(null);

        expect(result.returningAfter).toBeNull();
        expect(result.flameRelit).toBeNull();
        expect(result.weekKept).toBe(false);
      });
    });

    test("the crest is read before and after the write, and the diff comes back", async () => {
      const completed = require("@/db/completed") as { createCompletedSession: jest.Mock };
      completed.createCompletedSession.mockClear();
      const order: string[] = [];
      completed.createCompletedSession.mockImplementationOnce(() => {
        order.push("write");
        return Promise.resolve(1);
      });
      const seen = (animal: "bear") => ({
        animal,
        stage: "young",
        manual: false,
        quarters: null,
        second: null,
        evidence: {
          firstEight: { strength: 8, calisthenics: 0, yoga: 0, run: 0, ride: 0 },
          firstEightOrder: ["strength"],
          totals: { strength: 8, calisthenics: 0, yoga: 0, run: 0, ride: 0 },
          first: animal,
          secondFromSessions: null,
          boarQuarters: null,
        },
      });
      (getCrest as jest.Mock)
        .mockReset()
        .mockImplementationOnce(() => {
          order.push("before");
          return Promise.resolve(null);
        })
        .mockImplementationOnce(() => {
          order.push("after");
          return Promise.resolve(seen("bear"));
        });

      const result = await store.getState().saveSession(null);

      expect(order).toEqual(["before", "write", "after"]);
      expect(result.crestReveal).toEqual({
        animal: "bear",
        quarters: null,
        firstEight: [["strength", 8]],
        late: false,
      });
      (getCrest as jest.Mock).mockReset().mockResolvedValue(null);
    });

    test("a retry keeps the crest the first pass read, so the stage card survives", async () => {
      const records = require("@/db/personalRecords") as { checkForNewRecords: jest.Mock };
      const at = (stage: "young" | "adult") => ({
        animal: "bear",
        stage,
        manual: false,
        quarters: null,
        second: null,
        evidence: {
          firstEight: { strength: 8, calisthenics: 0, yoga: 0, run: 0, ride: 0 },
          firstEightOrder: ["strength"],
          totals: { strength: 40, calisthenics: 0, yoga: 0, run: 0, ride: 0 },
          first: "bear",
          secondFromSessions: null,
          boarQuarters: null,
        },
      });
      (getCrest as jest.Mock)
        .mockReset()
        .mockResolvedValueOnce(at("young"))
        .mockResolvedValue(at("adult"));
      records.checkForNewRecords.mockRejectedValueOnce(new Error("db went away"));
      await expect(store.getState().saveSession(null)).rejects.toThrow("db went away");

      const result = await store.getState().saveSession(null);

      expect(result.crestEvents.stageUp).toEqual([
        { animal: "bear", stage: "adult", n: 40, practice: "strength" },
      ]);
      (getCrest as jest.Mock).mockReset().mockResolvedValue(null);
    });

    test("the rare coat is read on the crest AFTER the session and returned (the path the app calls)", async () => {
      const crest = (longestFlame: number) => ({
        animal: "bear",
        stage: "adult",
        manual: false,
        quarters: null,
        second: null,
        longestFlame,
        evidence: {
          firstEight: { strength: 8, calisthenics: 0, yoga: 0, run: 0, ride: 0 },
          firstEightOrder: ["strength"],
          totals: { strength: 60, calisthenics: 0, yoga: 0, run: 0, ride: 0 },
          first: "bear",
          secondFromSessions: null,
          boarQuarters: null,
        },
      });
      // bear-adult-rare ships, so the card is not silent.
      try {
        // The session is the one that lifts the longest flame to Eternal (5): before, it is 4.
        (getCrest as jest.Mock)
          .mockReset()
          .mockResolvedValueOnce(crest(4))
          .mockResolvedValue(crest(5));
        const result = await store.getState().saveSession(null);
        expect(result.rareCoat).toEqual({ animal: "bear", stage: "adult" });
      } finally {
        (getCrest as jest.Mock).mockReset().mockResolvedValue(null);
      }
    });

    test("the legendary feast is read on the crest AFTER the session: a hero already past 500 gets it once", async () => {
      const shown = preferences.getBigFeastsShown as jest.Mock;
      const crest = {
        animal: "bear",
        stage: "legendary",
        manual: false,
        quarters: null,
        second: null,
        longestFlame: 0,
        evidence: {
          firstEight: { strength: 8, calisthenics: 0, yoga: 0, run: 0, ride: 0 },
          firstEightOrder: ["strength"],
          totals: { strength: 650, calisthenics: 0, yoga: 0, run: 0, ride: 0 },
          first: "bear",
          secondFromSessions: null,
          boarQuarters: null,
        },
      };
      try {
        // Legendary before and after: no stage crossed tonight, only the state says it.
        (getCrest as jest.Mock).mockReset().mockResolvedValue(crest);
        const result = await store.getState().saveSession(null);
        expect(result.crestEvents.stageUp).toEqual([]);
        expect(result.crestLegendary).toEqual([
          { animal: "bear", stage: "legendary", n: 500, practice: "strength" },
        ]);

        store.setState({ savedSessionId: null, crestSeenBefore: null });
        shown.mockResolvedValueOnce(["legendary:strength"]);
        expect((await store.getState().saveSession(null)).crestLegendary).toEqual([]);
      } finally {
        (getCrest as jest.Mock).mockReset().mockResolvedValue(null);
      }
    });

    test("the reveal needs the crest and a key without it; an unreadable key says nothing", async () => {
      const { reportError } = require("@/src/reportError") as { reportError: jest.Mock };
      const crest = {
        animal: "bear",
        stage: "young",
        manual: false,
        quarters: null,
        second: null,
        evidence: {
          firstEight: { strength: 8, calisthenics: 0, yoga: 0, run: 0, ride: 0 },
          firstEightOrder: ["strength"],
          totals: { strength: 300, calisthenics: 0, yoga: 0, run: 0, ride: 0 },
          first: "bear",
          secondFromSessions: null,
          boarQuarters: null,
        },
      };
      const shown = preferences.getBigFeastsShown as jest.Mock;
      (getCrest as jest.Mock).mockReset().mockResolvedValue(crest);

      const first = await store.getState().saveSession(null);
      expect(first.crestReveal).toMatchObject({
        animal: "bear",
        firstEight: [["strength", 8]],
        late: true,
      });
      store.setState({ savedSessionId: null, crestSeenBefore: null });
      shown.mockResolvedValueOnce(["reveal"]);
      const seen = await store.getState().saveSession(null);
      expect(seen.crestReveal).toBeNull();
      // The key travels with the result, so "Tonight" can tell a tier already shown.
      expect(seen.bigFeastsShown).toEqual(["reveal"]);
      // And stays in the store while the session is finished: the big feast's route reads it
      // there.
      expect(store.getState().savedResult).toBe(seen);

      store.setState({ savedSessionId: null, crestSeenBefore: null });
      reportError.mockClear();
      shown.mockRejectedValueOnce(new Error("no key"));
      const result = await store.getState().saveSession(null);
      expect(result.sessionId).toBe(1);
      expect(result.crestReveal).toBeNull();
      expect(reportError).toHaveBeenCalledWith("session.bigFeastsShown", expect.any(Error));
      (getCrest as jest.Mock).mockReset().mockResolvedValue(null);
      // A quit takes it away: nothing finished is left for a link to open.
      store.getState().quitSession();
      expect(store.getState().savedResult).toBeNull();
    });

    test("a crest that cannot be read never blocks the save", async () => {
      const { reportError } = require("@/src/reportError") as { reportError: jest.Mock };
      reportError.mockClear();
      (getCrest as jest.Mock).mockReset().mockRejectedValue(new Error("no crest"));

      const result = await store.getState().saveSession(null);

      expect(result.sessionId).toBe(1);
      expect(result.crestEvents).toEqual({ secondJoins: null, stageUp: [] });
      expect(result.crestReveal).toBeNull();
      expect(reportError).toHaveBeenCalledWith("session.crest", expect.any(Error));
      (getCrest as jest.Mock).mockReset().mockResolvedValue(null);
    });

    test("the Age and the anniversary are read once, after the save, with the key the phone holds", async () => {
      const { readVillageNews } = require("@/db/villageNews") as { readVillageNews: jest.Mock };
      const shown = preferences.getBigFeastsShown as jest.Mock;
      const news = {
        age: { level: 50, source: "none", reachedAtLevel: null, practice: null, movement: null },
        anniversary: { years: 3, sessions: 120, best: null },
      };
      readVillageNews.mockClear().mockResolvedValueOnce(news);
      shown.mockResolvedValueOnce(["age:40"]);

      const result = await store.getState().saveSession(null);

      expect(result.age).toEqual(news.age);
      expect(result.anniversary).toEqual(news.anniversary);
      expect(readVillageNews).toHaveBeenCalledTimes(1);
      expect(readVillageNews).toHaveBeenCalledWith(["age:40"], expect.any(Date), null);
    });

    test("years that cannot be read say nothing and never block the save", async () => {
      const { reportError } = require("@/src/reportError") as { reportError: jest.Mock };
      const { readVillageNews } = require("@/db/villageNews") as { readVillageNews: jest.Mock };
      reportError.mockClear();
      readVillageNews.mockRejectedValueOnce(new Error("no journal"));

      const result = await store.getState().saveSession(null);

      expect(result.sessionId).toBe(1);
      expect(result.age).toBeNull();
      expect(result.anniversary).toBeNull();
      expect(reportError).toHaveBeenCalledWith("session.villageNews", expect.any(Error));
    });

    test("a boss already dead when the session opened takes no further hits", async () => {
      store.setState({
        bossFight: { ...boss, currentHp: 0, defeatedAt: new Date() } as never,
      });

      await store.getState().completeExercise(10);

      expect(store.getState().pendingDamage).toEqual([]);
    });

    /**
     * The final blow: finishing the campaign IS the kill. Without this, a hero who trained under
     * target finished every step to a victory screen and a live boss that no remaining step could
     * ever kill — the exact bug the pacing was supposed to make impossible.
     */
    test("finishing the campaign's last step fells whatever is left of the boss", async () => {
      const dbMock = require("@/db") as { completeAdventureRunStep: jest.Mock };
      const finishMock = require("@/db/bossFights") as { finishBossFight: jest.Mock };
      finishMock.finishBossFight.mockClear();
      dbMock.completeAdventureRunStep.mockResolvedValueOnce({
        adventureId: 42,
        runId: 9,
        isFinished: true,
        nextRunStepId: null,
        nextQuestId: null,
      });
      store.setState({ adventureRunStepId: 5 });

      await store.getState().completeExercise(10);
      await store.getState().saveSession(null);

      expect(finishMock.finishBossFight).toHaveBeenCalledWith(3, 1);
      const state = store.getState();
      expect(state.bossFight?.currentHp).toBe(0);
      expect(state.bossFight?.defeatedAt).toBeInstanceOf(Date);
    });

    test("a resumed session completes its step with the quest the snapshot carried", async () => {
      const dbMock = require("@/db") as { completeAdventureRunStep: jest.Mock };
      dbMock.completeAdventureRunStep.mockClear();
      dbMock.completeAdventureRunStep.mockResolvedValueOnce({
        adventureId: 42,
        runId: 9,
        isFinished: false,
        nextRunStepId: null,
        nextQuestId: null,
      });
      // What `restoreSnapshot` does: the saved quest and run step id land in state together.
      store.setState({ adventureRunStepId: 5 });
      const questId = store.getState().quest?.id;
      assert(questId != null);

      await store.getState().completeExercise(10);
      await store.getState().saveSession(null);

      expect(dbMock.completeAdventureRunStep).toHaveBeenCalledWith(
        expect.objectContaining({ runStepId: 5, questId }),
      );
    });

    /**
     * The Triumph is what HP are for: empty the pool with your own damage and the killing session
     * pays a bonus. The final blow still guarantees the kill for everyone else — reward for
     * pushing, never punishment for training under target.
     */
    test("emptying the pool yourself is a Triumph and pays its bonus", async () => {
      const completed = require("@/db/completed") as { addBonusXpToSession: jest.Mock };
      const bossFights = require("@/db/bossFights") as {
        finishBossFight: jest.Mock;
        TRIUMPH_XP_BONUS: number;
      };
      const dbMock = require("@/db") as { completeAdventureRunStep: jest.Mock };
      completed.addBonusXpToSession.mockClear();
      bossFights.finishBossFight.mockClear();
      // The store's own damage brings the boss to zero: 10 HP left, one 10-rep set.
      store.setState({
        adventureRunStepId: 5,
        bossFight: { ...boss, currentHp: 10 } as never,
        bossStartHp: 10,
      });
      dbMock.completeAdventureRunStep.mockResolvedValueOnce({
        adventureId: 42,
        runId: 9,
        isFinished: true,
        nextRunStepId: null,
        nextQuestId: null,
      });
      // The stored row is already dead when the final blow checks it — nothing left to fell.
      bossFights.finishBossFight.mockResolvedValueOnce(false);

      await store.getState().completeExercise(10);
      expect(store.getState().bossFight?.currentHp).toBe(0);

      const result = await store.getState().saveSession(null);

      expect(completed.addBonusXpToSession).toHaveBeenCalledWith(1, bossFights.TRIUMPH_XP_BONUS);
      expect(result.xpEarned).toBeGreaterThanOrEqual(bossFights.TRIUMPH_XP_BONUS);
      expect(store.getState().felledByFinalBlow).toBe(false);
    });

    test.each([
      ["a fight restored from the previous build (no author)", undefined, true],
      ["an adventure of the game", "Admin", true],
      ["an adventure the hero wrote", "hero", false],
    ])("the Triumph of %s pays its bonus: %s", async (_name, author, pays) => {
      const completed = require("@/db/completed") as { addBonusXpToSession: jest.Mock };
      const bossFights = require("@/db/bossFights") as { finishBossFight: jest.Mock };
      const dbMock = require("@/db") as { completeAdventureRunStep: jest.Mock };
      completed.addBonusXpToSession.mockClear();
      store.setState({
        adventureRunStepId: 5,
        bossFight: { ...boss, currentHp: 10, ...(author ? { author } : {}) } as never,
        bossStartHp: 10,
        triumphBonusPaid: false,
      });
      dbMock.completeAdventureRunStep.mockResolvedValueOnce({
        adventureId: 42,
        runId: 9,
        isFinished: true,
        nextRunStepId: null,
        nextQuestId: null,
      });
      bossFights.finishBossFight.mockResolvedValueOnce(false);

      await store.getState().completeExercise(10);
      await store.getState().saveSession(null);

      expect(completed.addBonusXpToSession.mock.calls.length > 0).toBe(pays);
    });

    test("a final-blow kill is not a Triumph and pays no bonus", async () => {
      const completed = require("@/db/completed") as { addBonusXpToSession: jest.Mock };
      const dbMock = require("@/db") as { completeAdventureRunStep: jest.Mock };
      completed.addBonusXpToSession.mockClear();
      store.setState({ adventureRunStepId: 5 });
      dbMock.completeAdventureRunStep.mockResolvedValueOnce({
        adventureId: 42,
        runId: 9,
        isFinished: true,
        nextRunStepId: null,
        nextQuestId: null,
      });

      await store.getState().completeExercise(10);
      await store.getState().saveSession(null);

      expect(completed.addBonusXpToSession).not.toHaveBeenCalled();
      expect(store.getState().felledByFinalBlow).toBe(true);
    });

    test("a mid-campaign step deals no final blow", async () => {
      const dbMock = require("@/db") as { completeAdventureRunStep: jest.Mock };
      const finishMock = require("@/db/bossFights") as { finishBossFight: jest.Mock };
      finishMock.finishBossFight.mockClear();
      dbMock.completeAdventureRunStep.mockResolvedValueOnce({
        adventureId: 42,
        runId: 9,
        isFinished: false,
        nextRunStepId: 6,
        nextQuestId: 2,
      });
      store.setState({ adventureRunStepId: 5 });

      await store.getState().completeExercise(10);
      await store.getState().saveSession(null);

      expect(finishMock.finishBossFight).not.toHaveBeenCalled();
      expect(store.getState().bossFight?.currentHp).toBeGreaterThan(0);
    });
  });

  /**
   * Issue #33's second half. `CHECK (resultValue > 0)` made "1" the only way past a movement out
   * of reach, and that 1 then fed muscle volume, the weak-area read and the targets generated
   * from them — the app teaching its own journal a lie.
   */
  describe("a set the hero could not do", () => {
    beforeEach(() => {
      store.setState({
        quest: mockQuest as unknown as Quest,
        status: "running",
        currentRoundIndex: 0,
        currentExerciseIndex: 0,
        results: [],
        lastSetSkipped: false,
        startTime: Date.now(),
      });
    });

    test("writes no result at all, rather than a 1", () => {
      store.getState().completeExercise(10);
      store.getState().skipExercise();

      const { results } = store.getState();
      expect(results).toHaveLength(1);
      expect(results[0]?.sortOrder).toBe(0);
      expect(store.getState().lastSetSkipped).toBe(true);
    });

    test("advances exactly like a completed set would", () => {
      store.getState().skipExercise();

      // Same landing as `completeExercise`: the second slot, with the rest screen in between.
      expect(store.getState().currentExerciseIndex).toBe(1);
      expect(store.getState().status).toBe("resting");
    });

    test("banks no boss damage", () => {
      store.setState({
        bossFight: { id: 1, totalHp: 100, currentHp: 100, defeatedAt: null } as never,
        pendingDamage: [],
      });

      store.getState().skipExercise();

      expect(store.getState().pendingDamage).toHaveLength(0);
      expect(store.getState().bossFight?.currentHp).toBe(100);
    });

    // "I can already do this", then "I couldn't": the pin must not outlive the evening, or the
    // quest serves the same wall next time and the way back is on a screen the hero is not on.
    test("skipping a movement the hero pinned over their rung gives the pin up", () => {
      const quest = store.getState().quest;
      assert(quest);
      const [first, ...rest] = quest.exercises;
      assert(first);
      const pinnedOver = { ...first.exercise, id: 99, enName: "Dead Bug" };
      store.setState({ quest: { ...quest, exercises: [{ ...first, pinnedOver }, ...rest] } });
      (dropSlotSwap as jest.Mock).mockClear();

      store.getState().skipExercise();

      expect(dropSlotSwap).toHaveBeenCalledWith(quest.id, first.id);
    });

    test("skipping a movement that was never pinned touches no saved config", () => {
      (dropSlotSwap as jest.Mock).mockClear();

      store.getState().skipExercise();

      expect(dropSlotSwap).not.toHaveBeenCalled();
    });

    test("completing a set afterwards clears the flag the rest screen reads", () => {
      store.getState().skipExercise();
      expect(store.getState().lastSetSkipped).toBe(true);

      store.getState().completeExercise(8);
      expect(store.getState().lastSetSkipped).toBe(false);
    });

    /**
     * A session with nothing in it cannot be written, and the victory screen would sit on a retry
     * that can never succeed. Quit is the way out of a workout the hero cannot do.
     */
    test("the last remaining set is not skippable on an empty journal", () => {
      store.setState({
        currentRoundIndex: (mockQuest as unknown as Quest).rounds - 1,
        currentExerciseIndex: (mockQuest as unknown as Quest).exercises.length - 1,
        results: [],
      });

      store.getState().skipExercise();

      expect(store.getState().status).toBe("running");
      expect(store.getState().results).toHaveLength(0);
    });
  });

  // "Too easy?": a strong hero with an empty journal is served the bottom of every path. The rest
  // after a first set with reps to spare offers the rung above, never a max.
  describe("too easy? moving up a rung", () => {
    const climbing = {
      ...mockQuest,
      exercises: [
        {
          id: 11,
          exercise: { id: 1, enName: "Knee Push-Up", muscles: [] },
          target: { type: "reps", value: 10 },
          images: [],
          substitutedFor: { id: 3, enName: "Push-ups", target: { type: "reps", value: 10 } },
          climb: {
            exercise: { id: 5, enName: "Incline Push-Up", muscles: [] },
            target: { type: "reps", value: 8 },
            top: 14,
          },
        },
        mockQuest.exercises[1],
      ],
    } as unknown as Quest;
    const slot = climbing.exercises[0];
    const set = (value: number, sortOrder = 0) =>
      ({
        exerciseId: 1,
        roundIndex: 0,
        sortOrder,
        result: { type: "reps", value },
        target: { type: "reps", value: 10 },
      }) as never;

    test("offered after a first set with reps to spare, not after one that only met it", () => {
      const easy = set(13);
      expect(offersClimb(slot, easy, [easy], 3)).toBe(true);
      const met = set(12);
      expect(offersClimb(slot, met, [met], 3)).toBe(false);
      const missed = set(8);
      expect(offersClimb(slot, missed, [missed], 3)).toBe(false);
    });

    test("met at the top of the band is easy enough too", () => {
      assert(slot);
      const atTop = { ...slot, target: { type: "reps", value: 14 } } as typeof slot;
      const met = set(14);
      expect(offersClimb(atTop, met, [met], 3)).toBe(true);
    });

    // Skipped twice, done in round 3: the climb would land after the last round, never run.
    test("a slot's first set in the last round never offers it", () => {
      const late = { ...(set(15) as object), roundIndex: 2 } as never;
      expect(offersClimb(slot, late, [late], 3)).toBe(false);
      const middle = { ...(set(15) as object), roundIndex: 1 } as never;
      expect(offersClimb(slot, middle, [middle], 3)).toBe(true);
    });

    test("a quest of one round never offers it: the slot does not come back", () => {
      const easy = set(15);
      expect(offersClimb(slot, easy, [easy], 1)).toBe(false);
    });

    test("only after the slot's first set, and never on a pinned or written movement", () => {
      assert(slot);
      const first = set(10);
      const second = set(15);
      expect(offersClimb(slot, second, [first, second], 3)).toBe(false);
      const easy = set(15);
      expect(offersClimb({ ...slot, pinnedOver: { id: 1 } } as never, easy, [easy], 3)).toBe(false);
      expect(offersClimb({ ...slot, climb: undefined }, easy, [easy], 3)).toBe(false);
    });

    test("taken at the rest, the slot runs the rung above from the next round, offered no more", async () => {
      store.setState({
        quest: climbing,
        status: "running",
        currentRoundIndex: 0,
        currentExerciseIndex: 0,
        results: [],
        startTime: Date.now(),
      });
      await store.getState().completeExercise(13);
      expect(store.getState().status).toBe("resting");

      store.getState().climbSlot(0);

      const climbed = store.getState().quest?.exercises[0];
      expect(climbed?.exercise.enName).toBe("Incline Push-Up");
      expect(climbed?.target).toEqual({ type: "reps", value: 8 });
      expect(climbed?.prescribed).toBeUndefined();
      expect(climbed?.climb).toBeUndefined();
      // Due from round two, where it first runs (`ladderNeutralSets`).
      expect(climbed?.swaps?.arrivals[5]).toBe(1);
      // The set already done keeps its own movement.
      expect(store.getState().results[0]?.exerciseId).toBe(1);
    });

    test("never mid-set", () => {
      store.setState({ quest: climbing, status: "running", currentExerciseIndex: 0 });
      store.getState().climbSlot(0);
      expect(store.getState().quest?.exercises[0]?.exercise.id).toBe(1);
    });
  });

  describe("changing the movement mid-session", () => {
    const easier = {
      id: 99,
      enName: "Wall Push-Up",
      frName: "Pompe au mur",
      difficulty: "easy",
      secondsPerRep: 2,
      muscles: ["chest"],
    } as unknown as Exercise;

    beforeEach(() => {
      store.setState({
        quest: mockQuest as unknown as Quest,
        status: "running",
        currentRoundIndex: 0,
        currentExerciseIndex: 0,
        results: [],
        startTime: Date.now(),
      });
    });

    test("replaces the movement ahead and drops the art that belonged to the old one", () => {
      store.getState().swapCurrentExercise(easier);

      const slot = store.getState().quest?.exercises[0];
      expect(slot?.exercise.enName).toBe("Wall Push-Up");
      expect(slot?.images).toEqual([]);
    });

    // The roadmap's "un remplacement fait au repos change bien l'exo qui suit".
    test("a replacement made during the rest is the movement that starts after it", async () => {
      await store.getState().completeExercise(10);
      expect(store.getState().status).toBe("resting");
      expect(store.getState().currentExerciseIndex).toBe(1);

      store.getState().swapCurrentExercise(easier);
      store.getState().skipRest();

      expect(store.getState().status).toBe("running");
      expect(store.getState().quest?.exercises[1]?.exercise.id).toBe(easier.id);
      // The movement it replaces was done once and is left alone.
      expect(store.getState().results[0]?.exerciseId).toBe(1);
    });

    // What the rest screen really does: it pauses the clock while the sheet is open, and a
    // paused session refuses a swap, so the pick has to resume first.
    test("a paused rest refuses the swap, and resuming first makes it count", async () => {
      await store.getState().completeExercise(10);
      store.getState().pauseSession();
      expect(store.getState().status).toBe("paused");

      store.getState().swapCurrentExercise(easier);
      expect(store.getState().quest?.exercises[1]?.exercise.id).toBe(2);

      store.getState().resumeSession();
      expect(store.getState().status).toBe("resting");
      store.getState().swapCurrentExercise(easier);
      store.getState().skipRest();

      expect(store.getState().quest?.exercises[1]?.exercise.id).toBe(easier.id);
    });

    // A target lowered to 1 on the quest screen keeps its "the app asked for ten" through a
    // swap. Dropped, the 1 became what was prescribed on the new movement, and one rep was a
    // clean session on its rung.
    test("carries what the app prescribed across a swap that keeps the hero's number", () => {
      const quest = store.getState().quest;
      assert(quest);
      const [first, ...rest] = quest.exercises;
      assert(first);
      store.setState({
        quest: {
          ...quest,
          exercises: [{ ...first, target: { ...first.target, value: 1 }, prescribed: 10 }, ...rest],
        },
      });

      // Counted, like the movement it replaces: a swap that changes the unit asks a fresh target.
      store.getState().swapCurrentExercise({ ...easier, measure: "reps" });
      store.getState().completeExercise(1);

      expect(store.getState().quest?.exercises[0]?.prescribed).toBe(10);
      expect(store.getState().results[0]?.prescribed).toBe(10);
    });

    test("leaving a hard movement asked once gives the easier one a set worth doing", () => {
      const quest = store.getState().quest;
      assert(quest);
      const [first, ...rest] = quest.exercises;
      assert(first);
      const slot = {
        ...first,
        exercise: { ...first.exercise, difficulty: "hard" as const },
        target: { type: "reps" as const, value: 1 },
        band: { type: "reps" as const, min: 1, max: 1, easier: { min: 6, max: 10 } },
      };
      store.setState({ quest: { ...quest, exercises: [slot, ...rest] } });

      store.getState().swapCurrentExercise({ ...easier, difficulty: "medium", measure: "reps" });
      expect(store.getState().quest?.exercises[0]?.target).toEqual({ type: "reps", value: 8 });
    });

    // And through any number of swaps: the slot stops saying what the quest wrote at the first
    // one, so it is remembered there. Two swaps to reach the written movement gave the default.
    test("the written movement keeps its own target through another swap first", () => {
      const quest = store.getState().quest;
      assert(quest);
      const [first, ...rest] = quest.exercises;
      assert(first);
      const written = { ...easier, id: 98, enName: "Squat", measure: "reps" } as Exercise;
      const other = { ...easier, id: 201, measure: "time" } as Exercise;
      const substitutedFor = {
        id: 98,
        enName: "Squat",
        frName: "Squat",
        deName: "",
        esName: "",
        ruName: "",
        zhName: "",
        imagePath: "",
        target: { type: "reps" as const, value: 17 },
      };
      store.setState({
        quest: {
          ...quest,
          exercises: [{ ...first, target: { type: "time", value: 20 }, substitutedFor }, ...rest],
        },
      });

      store.getState().swapCurrentExercise(other);
      store.getState().swapCurrentExercise(written);
      expect(store.getState().quest?.exercises[0]?.target).toEqual({ type: "reps", value: 17 });

      // And back to the rung it started on: its own twenty seconds, not a default either.
      store.getState().swapCurrentExercise(first.exercise);
      expect(store.getState().quest?.exercises[0]?.target).toEqual({ type: "time", value: 20 });
    });

    // The second door to "Do X instead". From the quest screen the written movement comes with
    // what the quest wrote for it; from the swap sheet mid-session it came with the unit's
    // default, which was then the bar its rung was earned on.
    test("taking the written movement back asks what the quest wrote for it", () => {
      const quest = store.getState().quest;
      assert(quest);
      const [first, ...rest] = quest.exercises;
      assert(first);
      const written = { ...easier, id: 98, enName: "Squat", measure: "reps" } as Exercise;
      const substitutedFor = {
        id: 98,
        enName: "Squat",
        frName: "Squat",
        deName: "",
        esName: "",
        ruName: "",
        zhName: "",
        imagePath: "",
        target: { type: "reps" as const, value: 17 },
      };
      store.setState({
        quest: {
          ...quest,
          // Served a hold in the written movement's place, with the hero's own number on it.
          exercises: [
            { ...first, target: { type: "time", value: 20 }, prescribed: 30, substitutedFor },
            ...rest,
          ],
        },
      });

      store.getState().swapCurrentExercise(written);

      const slot = store.getState().quest?.exercises[0];
      expect(slot?.target).toEqual({ type: "reps", value: 17 });
      // The app's own number again: nothing of the hero's is left on it.
      expect(slot?.prescribed).toBeUndefined();
    });

    // A set is due from the round its movement *first* came in. Remembered on the slot, because
    // read off the rows a movement swapped in, skipped, swapped out and swapped back in looked
    // like it had just arrived, and the skip was forgiven.
    test("a movement swapped in, away and back keeps the round it first came in", () => {
      const original = store.getState().quest?.exercises[0]?.exercise;
      assert(original);
      const other = { ...easier, id: 201, measure: "reps" } as Exercise;
      const third = { ...easier, id: 202, measure: "reps" } as Exercise;
      // What the next set would be logged with: read through a set, the way the journal is.
      const arrival = () => {
        const round = store.getState().currentRoundIndex;
        store.setState({ currentExerciseIndex: 0, status: "running" });
        store.getState().completeExercise(10);
        const logged = store.getState().results.at(-1)?.swappedIn;
        store.setState({ currentExerciseIndex: 0, currentRoundIndex: round, status: "running" });
        return logged;
      };

      store.getState().swapCurrentExercise(other);
      expect(arrival()).toBe(0);

      store.setState({ currentRoundIndex: 1 });
      store.getState().swapCurrentExercise(third);
      expect(arrival()).toBe(1);

      store.setState({ currentRoundIndex: 2 });
      store.getState().swapCurrentExercise(other);
      expect(arrival()).toBe(0);

      // The movement the quest handed over is never marked, swapped back to or not.
      store.getState().swapCurrentExercise(original);
      expect(arrival()).toBeUndefined();
    });

    test("leaves results already logged exactly as they were", () => {
      store.getState().completeExercise(10);
      const before = store.getState().results;

      store.setState({ currentExerciseIndex: 0, status: "running" });
      store.getState().swapCurrentExercise(easier);

      expect(store.getState().results).toEqual(before);
      expect(store.getState().results[0]?.exerciseId).toBe(before[0]?.exerciseId);
    });

    /**
     * The trap this whole field exists for. `toXpSets` used to re-read the movement off the slot
     * at save time, so swapping to a harder one on the last round re-priced every set already
     * logged. Two sets, a swap, and the first two must still cost what they cost.
     */
    test("does not re-price the sets already done", () => {
      store.getState().completeExercise(10);

      const pricedAtCompletion = store.getState().results[0]?.pricing;
      expect(pricedAtCompletion).toEqual({
        secondsPerRep: (mockQuest as unknown as Quest).exercises[0]?.exercise.secondsPerRep,
        difficulty: (mockQuest as unknown as Quest).exercises[0]?.exercise.difficulty,
      });

      store.setState({ currentExerciseIndex: 0, status: "running" });
      store.getState().swapCurrentExercise(easier);

      // The slot changed; the set's own price did not.
      expect(store.getState().quest?.exercises[0]?.exercise.difficulty).toBe("easy");
      expect(store.getState().results[0]?.pricing).toEqual(pricedAtCompletion);
    });

    /**
     * The mid-session copy of the bug: the first slot is 10 reps, Superman is a hold. The set
     * the hero logs next is what records, volume, XP and the ladder will trust, so it is the
     * written row that has to carry the right unit — not just the screen.
     */
    test("a hold swapped into a rep slot arms a timer and logs seconds", () => {
      const superman = { ...easier, id: 98, enName: "Superman", measure: "time" } as Exercise;

      store.getState().swapCurrentExercise(superman);

      const slot = store.getState().quest?.exercises[0];
      expect(slot?.target).toEqual({ type: "time", value: 30 });
      expect(store.getState().timerDuration).toBe(30);
      expect(store.getState().timerStartTimestamp).not.toBeNull();

      store.getState().completeExercise(30);
      expect(store.getState().results[0]?.result).toEqual({ type: "time", value: 30 });
    });

    /**
     * A swap moves neither the indexes nor the result count the snapshot subscriber watched, so
     * a crash right after one recovered the movement the hero had just refused.
     */
    test("is written to the recovery snapshot before the next set lands", async () => {
      (preferences.setSavedSession as jest.Mock).mockClear();

      store.getState().swapCurrentExercise(easier);

      await waitFor(() => expect(preferences.setSavedSession).toHaveBeenCalled());
      const saved = JSON.parse(
        (preferences.setSavedSession as jest.Mock).mock.calls.at(-1)?.[0] ?? "{}",
      );
      expect(saved.quest.exercises[0].exercise.id).toBe(easier.id);
    });

    test("resets the timer to the unit the new movement is measured in", () => {
      store.setState({ timerStartTimestamp: 123, timerDuration: 45 });

      store.getState().swapCurrentExercise(easier);

      // mockQuest's first slot is rep-based, so a hold timer must not be left running on it.
      const isTimeBased = (mockQuest as unknown as Quest).exercises[0]?.target.type === "time";
      expect(store.getState().timerStartTimestamp === null).toBe(!isTimeBased);
    });

    /**
     * The sheet on the quest screen writes `quest:<id>:config`; this one deliberately does not.
     * That is configuration, posted cold before starting; this is a correction for tonight, made
     * mid-set on a movement that turned out to be out of reach. Persisting it pins the slot —
     * `applyQuestConfig` swaps before `currentRungFor` runs — and the progression substitution
     * issue #33 exists for would stop applying to the one slot the hero struggled on.
     */
    test("does not pin the slot in the quest's saved config", () => {
      store.getState().swapCurrentExercise(easier);

      expect(saveQuestConfig).not.toHaveBeenCalled();
    });

    test("swapping to the movement already there is a no-op", () => {
      const same = (mockQuest as unknown as Quest).exercises[0]?.exercise;
      const before = store.getState().quest;

      store.getState().swapCurrentExercise(same as never);

      expect(store.getState().quest).toBe(before);
    });
  });

  // The one uncovered link in the whole outing feature: the door the hero came through decides
  // the goal, and `beginTrackingIfOuting` is what carries it to the `begin` that buzzes against
  // it. `begin` gained two positional params late (`goal`, then `haptics`), so the arguments are
  // asserted by position, not merely presence.
  describe("beginTrackingIfOuting", () => {
    const outingQuest = {
      id: 9,
      rounds: 1,
      restSeconds: 0,
      roundRestSeconds: null,
      enTitle: "The Long Walk",
      frTitle: "La longue marche",
      exercises: [
        {
          exercise: { id: 30, enName: "Warden's Walk", muscles: [], style: "expedition" },
          target: { type: "time", value: 900 },
        },
      ],
    } as unknown as Quest;

    beforeEach(() => {
      mockKeepAwakeSet.mockResolvedValue([]);
      (preferences.getOutingDisplay as jest.Mock).mockResolvedValue({});
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    /** The walk leg plus push-ups: a mixed quest, which reads the activity really done. */
    const mixedQuest = {
      ...outingQuest,
      exercises: [
        ...outingQuest.exercises,
        {
          exercise: { id: 2, enName: "Push-up", muscles: [], style: "reps", locomotion: null },
          target: { type: "reps", value: 10 },
        },
      ],
    } as unknown as Quest;

    const viewPassed = (beginSpy: jest.SpyInstance) => {
      const call = beginSpy.mock.calls[0];
      assert(call);
      return call[6] as import("@/src/gps/liveFigures").LiveView;
    };

    test("begin gets the view of the activity really done, with the phone's screen choice", async () => {
      const beginSpy = jest.spyOn(useExpeditionStore.getState(), "begin").mockResolvedValue(true);
      (preferences.getOutingDisplay as jest.Mock).mockResolvedValue({
        walk: { big: "rate", layout: "bigFigures" },
        run: { big: "distance" },
      });
      mockKeepAwakeSet.mockResolvedValue(["walk"]);

      await store.getState().startSession(mixedQuest, "medium", { goal: null });
      await waitFor(() => expect(beginSpy).toHaveBeenCalled());

      // Walk + push-ups reads the Walk tab, not "nothing".
      expect(viewPassed(beginSpy)).toMatchObject({
        big: "rate",
        layout: "bigFigures",
        locomotion: "walk",
        walkRun: false,
        keepAwake: true,
      });
    });

    /** A ride: the seed movement that makes the outing mounted, and reads the Ride tab. */
    const rideQuest = {
      ...outingQuest,
      exercises: [
        {
          exercise: {
            id: 31,
            enName: "Outrider's Ride",
            creator: "Admin",
            muscles: [],
            style: "expedition",
            locomotion: "ride",
          },
          target: { type: "time", value: 900 },
        },
      ],
    } as unknown as Quest;

    test("pace or speed and the buzz cadence are frozen into the view, per activity", async () => {
      const beginSpy = jest.spyOn(useExpeditionStore.getState(), "begin").mockResolvedValue(true);
      (preferences.getOutingDisplay as jest.Mock).mockResolvedValue({
        walk: { rate: "speed", buzzEvery: 0 },
      });

      await store.getState().startSession(outingQuest, "medium", { goal: null });
      await waitFor(() => expect(beginSpy).toHaveBeenCalled());

      expect(viewPassed(beginSpy)).toMatchObject({ rate: "speed", buzzEvery: 0 });
    });

    test("a hero who set nothing keeps the original on foot: a pace and every league", async () => {
      const beginSpy = jest.spyOn(useExpeditionStore.getState(), "begin").mockResolvedValue(true);

      await store.getState().startSession(outingQuest, "medium", { goal: null });
      await waitFor(() => expect(beginSpy).toHaveBeenCalled());
      expect(viewPassed(beginSpy)).toMatchObject({ rate: "pace", buzzEvery: 1 });
    });

    test("and on a ride: a speed and every fifth league", async () => {
      const beginSpy = jest.spyOn(useExpeditionStore.getState(), "begin").mockResolvedValue(true);

      await store.getState().startSession(rideQuest, "medium", { goal: null });
      await waitFor(() => expect(beginSpy).toHaveBeenCalled());
      expect(viewPassed(beginSpy)).toMatchObject({
        locomotion: "ride",
        rate: "speed",
        buzzEvery: 5,
      });
    });

    test("a ride the hero set to buzz at the goal only, and to read a pace, does", async () => {
      const beginSpy = jest.spyOn(useExpeditionStore.getState(), "begin").mockResolvedValue(true);
      (preferences.getOutingDisplay as jest.Mock).mockResolvedValue({
        ride: { rate: "pace", buzzEvery: 0 },
      });

      await store.getState().startSession(rideQuest, "medium", { goal: null });
      await waitFor(() => expect(beginSpy).toHaveBeenCalled());

      expect(viewPassed(beginSpy)).toMatchObject({ rate: "pace", buzzEvery: 0 });
    });

    test("an activity the screen was not kept on for gets a screen that goes off", async () => {
      const beginSpy = jest.spyOn(useExpeditionStore.getState(), "begin").mockResolvedValue(true);
      mockKeepAwakeSet.mockResolvedValue(["ride"]);

      await store.getState().startSession(outingQuest, "medium", { goal: null });
      await waitFor(() => expect(beginSpy).toHaveBeenCalled());

      expect(viewPassed(beginSpy)).toMatchObject({ locomotion: "walk", keepAwake: false });
    });

    // The last outing's view must never be read while the preferences are still loading: a lit
    // screen carried over, or a pace on a walk-run right after a normal outing.
    test("the previous outing's view is replaced before any read resolves", async () => {
      const beginSpy = jest.spyOn(useExpeditionStore.getState(), "begin").mockResolvedValue(true);
      useExpeditionStore.setState({
        view: { ...DEFAULT_LIVE_VIEW, keepAwake: true, walkRun: false, big: "rate" },
      });
      // The reads stay pending until the test says so.
      let release: (v: string[]) => void = () => {};
      mockKeepAwakeSet.mockReturnValue(new Promise((resolve) => (release = resolve)));
      const walkRunQuest = {
        ...outingQuest,
        exercises: [{ ...(outingQuest.exercises[0] as object), walkRun: true }],
      } as unknown as Quest;
      store.setState({ goal: null });

      beginTrackingIfOuting(walkRunQuest, "uuid-stale", null);

      // Synchronously after the call, before a single read resolved.
      expect(useExpeditionStore.getState().view).toMatchObject({
        keepAwake: false,
        walkRun: true,
        locomotion: "walk",
      });
      expect(beginSpy).not.toHaveBeenCalled();

      release(["walk"]);
      await waitFor(() => expect(beginSpy).toHaveBeenCalled());
      expect(viewPassed(beginSpy)).toMatchObject({ keepAwake: true, walkRun: true });
    });

    test("the goal reaches begin by position, exactly as the door handed it over", async () => {
      const beginSpy = jest.spyOn(useExpeditionStore.getState(), "begin").mockResolvedValue(true);

      await store
        .getState()
        .startSession(outingQuest, "medium", { goal: { type: "distance", metres: 3000 } });
      await waitFor(() => expect(beginSpy).toHaveBeenCalled());

      const call = beginSpy.mock.calls[0];
      assert(call);
      const [sessionUuid, notification, mounted, unit, goal, haptics] = call;
      expect(typeof sessionUuid).toBe("string");
      expect(notification.reached).toBe(i18n.t("session.expedition_reached"));
      // The quest, not the app. This notification is the only screen an hour of walking has.
      expect(notification.title).toBe("The Long Walk");
      expect(mounted).toBe(false);
      expect(unit).toBe("metric");
      expect(goal).toEqual({ type: "distance", metres: 3000 });
      expect(haptics).toBe(true);
    });

    test("a walk starts by walking, with its timer already running", async () => {
      const beginSpy = jest.spyOn(useExpeditionStore.getState(), "begin").mockResolvedValue(true);

      await store.getState().startSession(outingQuest, "medium", { goal: null });
      await waitFor(() => expect(beginSpy).toHaveBeenCalled());

      // No 3..2..1: getting into position before a set of squats is what that screen is for.
      expect(store.getState().status).toBe("running");
      // And the timer of the slot itself, not the countdown's. Without it `useSessionTimer`
      // returns its idle state and the view completes the walk with a single second.
      expect(store.getState().timerStartTimestamp).not.toBeNull();
      expect(store.getState().timerDuration).toBe(900);
    });

    /**
     * The snapshot of the first second.
     *
     * The subscriber refuses to write during a countdown and treated leaving one as the first
     * sign of progress, which is the only sign an outing ever gives: one round, one movement, no
     * rest, so nothing else it watches ever moves. A walk now goes from `idle` straight to
     * `running` and never passes through a countdown at all, so without this the snapshot would
     * never be written, and `useSessionRecovery` would sweep the trace as an orphan.
     */
    test("a walk is written down as soon as it starts, not at its first pause", async () => {
      const beginSpy = jest.spyOn(useExpeditionStore.getState(), "begin").mockResolvedValue(true);
      (preferences.setSavedSession as jest.Mock).mockClear();

      await store.getState().startSession(outingQuest, "medium", { goal: null });
      await waitFor(() => expect(beginSpy).toHaveBeenCalled());

      await waitFor(() => expect(preferences.setSavedSession).toHaveBeenCalled());
      const written = JSON.parse(
        (preferences.setSavedSession as jest.Mock).mock.calls[0]?.[0] as string,
      ) as { goal: unknown; sessionUuid: string };
      // With the goal it set out with, which for this door is none at all.
      expect(written.goal).toBeNull();
      // Filed under the name its points are already using.
      expect(written.sessionUuid).toBe(store.getState().sessionUuid);
    });

    /**
     * The second walk of the evening, started before the first one was put away.
     *
     * The victory screen leaves `status` at `finished` until the hero quits it, and the tile on
     * Home starts a session from there without complaint. That transition writes no snapshot
     * either, unless it is named: an outing gives no other sign of progress.
     */
    test("a walk started from the victory screen is written down too", async () => {
      const beginSpy = jest.spyOn(useExpeditionStore.getState(), "begin").mockResolvedValue(true);
      store.setState({ status: "finished" });
      (preferences.setSavedSession as jest.Mock).mockClear();

      await store.getState().startSession(outingQuest, "medium", { goal: null });
      await waitFor(() => expect(beginSpy).toHaveBeenCalled());

      await waitFor(() => expect(preferences.setSavedSession).toHaveBeenCalled());
    });

    test("a workout indoors still counts down", async () => {
      await store.getState().startSession(mockQuest, "medium");

      expect(["countdown", "warmup"]).toContain(store.getState().status);
    });

    /**
     * The walk with no number on it.
     *
     * The store used to build the goal itself, falling back to whatever the slots added up to, so
     * "no goal" was a sentence it could not say: a hero who tapped a tile to go out was handed
     * the fifteen minutes the seed happens to draw at medium, and buzzed at them. The fallback
     * now lives with the door that knows the hero's answer, and `null` reaches the service whole.
     */
    test("a walk with no number on it reaches begin as a null goal", async () => {
      const beginSpy = jest.spyOn(useExpeditionStore.getState(), "begin").mockResolvedValue(true);

      await store.getState().startSession(outingQuest, "medium", { goal: null });
      await waitFor(() => expect(beginSpy).toHaveBeenCalled());

      const call = beginSpy.mock.calls[0];
      assert(call);
      expect(call[4]).toBeNull();
      // And nothing rebuilt it on the way: the slot's own 900 seconds stayed a suggestion.
      expect(store.getState().goal).toBeNull();
    });

    test("the goal is held in state, where the snapshot can reach it", async () => {
      const beginSpy = jest.spyOn(useExpeditionStore.getState(), "begin").mockResolvedValue(true);

      await store
        .getState()
        .startSession(outingQuest, "medium", { goal: { type: "time", seconds: 1800 } });
      await waitFor(() => expect(beginSpy).toHaveBeenCalled());

      // `SavedSessionState` is a `Pick`, so a goal that stopped being persisted would be a
      // compile error rather than a walk that comes back buzzing at the wrong moment.
      expect(store.getState().goal).toEqual({ type: "time", seconds: 1800 });
    });
  });

  /**
   * What a long walk is worth.
   *
   * Two findings of the engineering review of 2026-09-02, both true on main before it. A set may
   * only ever record an hour (`clampResultValue` against `TIME_TARGET_MAX`), which is right for a
   * plank and wrong for a walk: a two-hour ride was written down as one, and XP is paid on what
   * is written down. And a walk the OS killed came back with a stopwatch reset to zero, because
   * recovery pushes `timerStartTimestamp` forward by the whole downtime, so the view handed
   * `completeExercise` the seconds since the resume and the hero was paid for those alone.
   *
   * Both are fixed in the same place: an outing's result is not the view's stopwatch, it is the
   * duration the journal is about to write, and its ceiling is a walk's, not a hold's.
   */
  describe("an outing is paid for the whole of it", () => {
    const outing = {
      id: 9,
      rounds: 1,
      restSeconds: 0,
      roundRestSeconds: null,
      enTitle: "The Long Walk",
      frTitle: "La longue marche",
      exercises: [
        {
          exercise: { id: 30, enName: "Warden's Walk", muscles: [], style: "expedition" },
          target: { type: "time", value: 900 },
        },
      ],
    } as unknown as Quest;

    /** On the road for `seconds`, all of it moving, as the reducer would read it back. */
    const walked = (seconds: number, startedAt = Date.now() - seconds * 1000) => {
      useExpeditionStore.setState({
        track: {
          ...EMPTY,
          startedAt,
          lastAt: startedAt + seconds * 1000,
          distanceM: seconds * 1.4,
          movingMs: seconds * 1000,
        },
      });
    };

    // Swapped in rather than spied on, for the reason the resumed-walk case below spells out:
    // these cases write to the expedition store, zustand hands `setState` a fresh state object,
    // and a spy `restoreAllMocks` puts back on the old one rides along on the new one. The next
    // case then sees a `begin` that was already called.
    let realBegin: ReturnType<typeof useExpeditionStore.getState>["begin"];

    beforeEach(() => {
      realBegin = useExpeditionStore.getState().begin;
      const begin = jest.fn<Promise<boolean>, unknown[]>().mockResolvedValue(true);
      useExpeditionStore.setState({ begin: begin as unknown as typeof realBegin });
      // This describe sits outside `useSessionStore`'s own reset, so it inherits whatever status
      // the previous file left behind, and the store now refuses to start a session over a live
      // one. Idle is the state a hero opening a quest is actually in.
      useSessionStore.setState({ status: "idle" });
    });

    afterEach(() => {
      useExpeditionStore.setState({ begin: realBegin, track: EMPTY });
    });

    test("two hours on a mount are recorded as two hours, not as the hour a hold stops at", async () => {
      await store.getState().startSession(outing, "medium", {});
      walked(7200);

      store.getState().completeExercise(7200);

      expect(store.getState().results[0]?.result.value).toBe(7200);
    });

    test("a walk the OS killed is recorded by its trace, not by the clock since the resume", async () => {
      await store.getState().startSession(outing, "medium", {});
      // What recovery leaves behind: the downtime banked as pause, so the session's own clock
      // reads the minute since the hero pressed resume.
      store.setState({ startTime: Date.now() - 60_000, totalPausedTime: 0 });
      walked(45 * 60);

      // The number the view's stopwatch would have handed over.
      store.getState().completeExercise(60);

      expect(store.getState().results[0]?.result.value).toBe(45 * 60);
    });

    test("with no fix at all it keeps what the clock measured", async () => {
      await store.getState().startSession(outing, "medium", {});
      store.setState({ startTime: Date.now() - 45 * 60_000, totalPausedTime: 0 });

      store.getState().completeExercise(45 * 60);

      // Not the 30 minutes twice the 15-minute slot would allow: a walk with no witness is
      // still a walk, and the hero is believed.
      expect(store.getState().results[0]?.result.value).toBe(45 * 60);
    });

    test("but a phone forgotten overnight does not record nine hours", async () => {
      await store.getState().startSession(outing, "medium", {});
      store.setState({ startTime: Date.now() - 9 * 3600_000, totalPausedTime: 0 });

      store.getState().completeExercise(9 * 3600);

      expect(store.getState().results[0]?.result.value).toBe(4 * 3600);
    });

    test("a walk with no number on it writes no target to compare itself to", async () => {
      const beginSpy = jest.spyOn(useExpeditionStore.getState(), "begin").mockResolvedValue(true);
      await store.getState().startSession(outing, "medium", { goal: null });
      await waitFor(() => expect(beginSpy).toHaveBeenCalled());
      walked(30 * 60);

      store.getState().completeExercise(30 * 60);

      // The slot's own 900 seconds are a suggestion the hero never saw. Written down, the
      // journal would tick it green as a target met.
      expect(store.getState().results[0]?.target).toBeUndefined();
      expect(store.getState().results[0]?.result.value).toBe(30 * 60);
    });

    test("a walk that had a goal keeps it, to be measured against", async () => {
      const beginSpy = jest.spyOn(useExpeditionStore.getState(), "begin").mockResolvedValue(true);
      await store
        .getState()
        .startSession(outing, "medium", { goal: { type: "time", seconds: 900 } });
      await waitFor(() => expect(beginSpy).toHaveBeenCalled());
      walked(30 * 60);

      store.getState().completeExercise(30 * 60);

      expect(store.getState().results[0]?.target).toEqual({ type: "time", value: 900 });
    });

    // The notification's own way out, which is the only one a locked phone in a pocket has.
    // It reaches a store rather than a component: nothing is mounted, and nothing has a
    // stopwatch to hand over.
    test("finishing from the notification records the same duration as the button on screen", async () => {
      await store.getState().startSession(outing, "medium", {});
      store.setState({ startTime: Date.now() - 60_000, totalPausedTime: 0 });
      walked(45 * 60);

      store.getState().completeOuting();

      expect(store.getState().results[0]?.result.value).toBe(45 * 60);
      expect(store.getState().status).toBe("finished");
    });

    // Without GPS the clock is the duration, so the pause the hero finished from was not walked.
    test("finishing a walk without GPS while paused leaves the pause out", async () => {
      await store.getState().startSession(outing, "medium", { gps: false });
      store.setState({
        startTime: Date.now() - 60 * 60_000,
        totalPausedTime: 0,
        status: "paused",
        prePauseStatus: "running",
        lastPauseTimestamp: Date.now() - 20 * 60_000,
      });

      store.getState().completeOuting();

      expect(store.getState().results[0]?.result.value).toBe(40 * 60);
      expect(store.getState().status).toBe("finished");
    });

    test("the same tap arriving during a workout indoors writes nothing", async () => {
      await store.getState().startSession(mockQuest, "medium");
      store.getState().finishCountdown();

      store.getState().completeOuting();

      expect(store.getState().results).toHaveLength(0);
      expect(store.getState().status).toBe("running");
    });

    test("and arriving with no session at all is not a crash", () => {
      // A service the OS restarted can outlive the session that started it: the tap is late,
      // the store is idle, and the honest answer is nothing.
      expect(() => store.getState().completeOuting()).not.toThrow();
      expect(store.getState().results).toHaveLength(0);
      expect(store.getState().status).toBe("idle");
    });

    /**
     * The two-leg outing the editor allows and the trace cannot answer for.
     *
     * A single line on a map cannot say which of its metres were the walk and which were the run,
     * so handing each leg the session's whole duration would bill an hour twice. And a Finish
     * action that advances to the next leg is not a Finish action.
     */
    test("a walk in two legs keeps the view's own number, and cannot be finished blind", async () => {
      const twoLegs = {
        ...outing,
        exercises: [outing.exercises[0], { ...outing.exercises[0] }],
      } as unknown as Quest;

      await store.getState().startSession(twoLegs, "medium", { goal: null });
      walked(45 * 60);

      store.getState().completeExercise(120);
      expect(store.getState().results[0]?.result.value).toBe(120);

      const before = store.getState().results.length;
      store.getState().completeOuting();
      expect(store.getState().results).toHaveLength(before);
    });

    test("an indoor hold still stops at an hour", () => {
      store.setState({
        quest: mockQuest,
        status: "running",
        currentExerciseIndex: 1,
        startTime: Date.now() - 7200_000,
        results: [],
      });

      store.getState().completeExercise(7200);

      expect(store.getState().results[0]?.result.value).toBe(3600);
    });
  });

  /**
   * The interrupted walk.
   *
   * `startSession` was the only caller that ever started the tracking, so the OEM killing the app
   * at 2.4 km and the hero tapping resume gave a session whose panel said "Finding the sky" for
   * the rest of the way, whose reducer finished with no witness (`leaguesM: null`) and whose
   * recap still drew the kilometres already in `gps_points`. One outing, two lengths.
   */
  describe("resuming an interrupted session", () => {
    const outing = {
      id: 9,
      rounds: 1,
      restSeconds: 0,
      roundRestSeconds: null,
      enTitle: "The Long Walk",
      frTitle: "La longue marche",
      exercises: [
        {
          exercise: { id: 30, enName: "Warden's Walk", muscles: [], style: "expedition" },
          target: { type: "time", value: 900 },
        },
      ],
    } as unknown as Quest;

    const snapshot = (over: Record<string, unknown> = {}) =>
      JSON.stringify({
        quest: outing,
        userLevel: "medium",
        sessionUuid: "0192-walk",
        goal: { type: "distance", metres: 3000 },
        adventureRunStepId: null,
        bossFight: null,
        bossStartHp: null,
        pendingDamage: [],
        lastDamageResult: null,
        status: "running",
        prePauseStatus: null,
        warmupSequence: [],
        warmupIndex: 0,
        currentRoundIndex: 0,
        currentExerciseIndex: 0,
        startTime: Date.now() - 600_000,
        totalPausedTime: 0,
        restTakenSeconds: 0,
        timerStartTimestamp: null,
        timerDuration: 0,
        results: [],
        lastSetSkipped: false,
        savedAt: Date.now(),
        ...over,
      });

    afterEach(() => {
      (preferences.getSavedSession as jest.Mock).mockResolvedValue(null);
      jest.restoreAllMocks();
    });

    test("starts measuring again, on the name the points are already filed under", async () => {
      const beginSpy = jest.spyOn(useExpeditionStore.getState(), "begin").mockResolvedValue(true);
      (preferences.getSavedSession as jest.Mock).mockResolvedValue(snapshot());

      const { result } = await renderHook(() => useSessionRecovery());
      await act(async () => {
        await result.current.recoverSession();
      });

      const call = beginSpy.mock.calls[0];
      assert(call);
      // The same uuid: a second name would file the rest of the walk under a session nothing
      // ever reads, and the sweep would take it.
      expect(call[0]).toBe("0192-walk");
      expect(useSessionStore.getState().sessionUuid).toBe("0192-walk");
      // And the goal the hero set, which is in the snapshot for exactly this reason.
      expect(call[4]).toEqual({ type: "distance", metres: 3000 });
    });

    /**
     * The half-hour a resumed walk used to lose.
     *
     * An expedition is one round of one movement, so the subscriber writes its snapshot once, at
     * the countdown, and never again — `savedAt` is the *start* of the walk, not the moment it
     * died. Recovery banks everything since as pause, so the session clock of a walk killed at 45
     * minutes read the ten since the hero pressed resume, while the reducer, replaying the points
     * from `gps_points`, read the whole thing. The victory screen printed "Total 10:00" over
     * "Moving 45:xx" and the journal kept the ten.
     */
    test("times a resumed walk by its trace, not by the clock the downtime ate", async () => {
      const completed = require("@/db/completed") as { createCompletedSession: jest.Mock };
      // Swapped in rather than spied on: this case writes to the expedition store, and zustand
      // hands `setState` a fresh state object each time — a spy `restoreAllMocks` puts back on
      // the old one is still on the new one, and the next case sees a `begin` that was already
      // called. Put back by hand below, on whichever object is current by then.
      const realBegin = useExpeditionStore.getState().begin;
      const begin = jest.fn<Promise<boolean>, unknown[]>().mockResolvedValue(true);
      useExpeditionStore.setState({ begin: begin as unknown as typeof realBegin });
      const setOff = Date.now() - 55 * 60_000;
      (preferences.getSavedSession as jest.Mock).mockResolvedValue(
        snapshot({ startTime: setOff, savedAt: setOff + 3000 }),
      );

      const { result } = await renderHook(() => useSessionRecovery());
      await act(async () => {
        await result.current.recoverSession();
      });
      // Fire and forget in the hook, and it must land inside this case: the next one asserts
      // that a workout starts nothing, and a stray resume arriving late is that test failing.
      await waitFor(() => expect(begin).toHaveBeenCalled());
      // The whole walk landed in `totalPausedTime`, which is what made the two halves disagree.
      expect(useSessionStore.getState().totalPausedTime).toBeGreaterThan(54 * 60_000);

      // What the reducer reads back from the points: 55 minutes on the road, 50 of them moving.
      useExpeditionStore.setState({
        track: {
          ...EMPTY,
          startedAt: setOff,
          lastAt: setOff + 55 * 60_000,
          distanceM: 5000,
          movingMs: 50 * 60_000,
          ascentM: 212.4,
          climbFrom: 180,
        },
      });
      completed.createCompletedSession.mockClear();

      await useSessionStore.getState().saveSession(null);

      const row = completed.createCompletedSession.mock.calls[0]?.[0];
      // The trace's own span, capped by moving time plus the stops it is allowed to hide.
      expect(row.durationSeconds).toBe(55 * 60);
      // And the two numbers the recap will print, both written here rather than replayed there.
      expect(row.leaguesM).toBe(5000);
      expect(row.movingSeconds).toBe(50 * 60);
      // The climb rides with them, in whole metres.
      expect(row.ascentM).toBe(212);

      useExpeditionStore.setState({ begin: realBegin });
    });

    /**
     * The walk that came back with a number nobody chose.
     *
     * A resumed outing rebuilds its tracking from the snapshot, and the goal is in there for
     * exactly this reason: rebuilt from the quest instead, it would come back as whatever the
     * slots add up to, so a hero who set out with no number would be buzzed at fifteen minutes by
     * a target the seed drew for them. `?? null` is the whole of it, and nothing was watching it.
     */
    test("a resumed walk with no goal comes back with no goal", async () => {
      const beginSpy = jest.spyOn(useExpeditionStore.getState(), "begin").mockResolvedValue(true);
      (preferences.getSavedSession as jest.Mock).mockResolvedValue(snapshot({ goal: null }));

      const { result } = await renderHook(() => useSessionRecovery());
      await act(async () => {
        await result.current.recoverSession();
      });
      await waitFor(() => expect(beginSpy).toHaveBeenCalled());

      expect(beginSpy.mock.calls[0]?.[4]).toBeNull();
      expect(useSessionStore.getState().goal).toBeNull();
    });

    test("a workout indoors starts nothing", async () => {
      const beginSpy = jest.spyOn(useExpeditionStore.getState(), "begin").mockResolvedValue(true);
      (preferences.getSavedSession as jest.Mock).mockResolvedValue(snapshot({ quest: mockQuest }));

      const { result } = await renderHook(() => useSessionRecovery());
      await act(async () => {
        await result.current.recoverSession();
      });

      expect(beginSpy).not.toHaveBeenCalled();
    });
  });

  /**
   * The service, the wake lock and the 1 Hz GPS belong to the session, not to the victory
   * screen's question. `saveSession` was the only end of that road and it sits behind "was that
   * really a session?": a hero who quit after 30 s, tapped DONE and put the phone away without
   * answering kept a permanent notification and a live trace until the process died — and every
   * fix in between landed on the finished session, so "Keep" twenty minutes later credited the
   * walk home.
   */
  test("the measure stops when the session ends, not when the question is answered", async () => {
    const outing = {
      id: 9,
      rounds: 1,
      restSeconds: 0,
      roundRestSeconds: null,
      enTitle: "The Long Walk",
      frTitle: "La longue marche",
      exercises: [
        {
          exercise: { id: 30, enName: "Warden's Walk", muscles: [], style: "expedition" },
          target: { type: "time", value: 900 },
        },
      ],
    } as unknown as Quest;

    jest.spyOn(useExpeditionStore.getState(), "begin").mockResolvedValue(true);
    const endSpy = jest.spyOn(useExpeditionStore.getState(), "end").mockResolvedValue(undefined);

    await store.getState().startSession(outing, "medium", {});
    store.getState().finishCountdown();
    endSpy.mockClear();

    store.getState().completeExercise(900);

    expect(store.getState().status).toBe("finished");
    await waitFor(() => expect(endSpy).toHaveBeenCalled());
    jest.restoreAllMocks();
  });

  /**
   * "Walk 5 min + push-ups" is a quest the editor allows, and `isExpedition` calls it an outing
   * because one slot is. Measuring it is right; capping its effort at the walk's moving seconds
   * is not — `computeSessionXp` scaled the whole session down to five minutes and ~70 % of the
   * push-ups' XP vanished with nothing on screen to explain it. Two predicates, two questions.
   */
  test("a mixed quest is measured like an outing and paid like a workout", async () => {
    const mixed = {
      id: 12,
      rounds: 1,
      restSeconds: 0,
      roundRestSeconds: null,
      enTitle: "Walk and push",
      frTitle: "Marche et pompes",
      exercises: [
        {
          exercise: {
            id: 30,
            enName: "Warden's Walk",
            muscles: [],
            style: "expedition",
            secondsPerRep: 1,
          },
          target: { type: "time", value: 300 },
        },
        {
          exercise: {
            id: 31,
            enName: "Pushups",
            muscles: ["chest"],
            style: "strength",
            secondsPerRep: 3,
          },
          target: { type: "reps", value: 20 },
        },
      ],
    } as unknown as Quest;

    jest.spyOn(useExpeditionStore.getState(), "begin").mockResolvedValue(true);
    // Five minutes of walking inside ten on the road, witnessed. The ground is measured either
    // way: that half is right. `startedAt`/`lastAt` are the trace's own span, which is what
    // `sessionClock` times an outing by — a state with a reading and no span is not one the
    // reducer can produce.
    const outsideAt = Date.now() - 600_000;
    useExpeditionStore.setState({
      track: {
        ...EMPTY,
        startedAt: outsideAt,
        lastAt: outsideAt + 600_000,
        distanceM: 500,
        movingMs: 300_000,
      },
    });
    (computeSessionXp as jest.Mock).mockClear();

    await store.getState().startSession(mixed, "medium", {});
    store.setState({ startTime: Date.now() - 600_000, totalPausedTime: 0, restTakenSeconds: 0 });

    await store.getState().saveSession(null);

    const call = (computeSessionXp as jest.Mock).mock.calls[0];
    assert(call);
    // Ten minutes of session, not the walk's five: the push-ups happened in the other five.
    expect(call[0].effortCeilingSeconds).toBe(600);
    // And the walk is a walk. It has no marker — the session holds real work, so its minutes
    // belong in the training average — and it does have a rate, because the five minutes spent
    // walking are still walking and pricing them at a movement's difficulty weight is the
    // mistake this whole rework exists to end.
    expect(call[0].outing).toEqual({ seconds: 300, locomotion: "walk" });
    jest.restoreAllMocks();
  });

  /**
   * PR1 item 4 (LOST-RISES). A building that rises in a session while the claimed key does not know it is drawn at
   * its new level at once, so the rise is never played. On the first pass of a save, every built building the key
   * lacks is claimed at its level BEFORE the session, so the rise is there to be celebrated. A claim never goes down:
   * a wrong write cannot be repaired, so the cases below are exact about what is written, and when.
   */
  describe("the village's lost rises: the claims written before a save", () => {
    const village = require("@/db/village") as {
      getVillageBuildings: jest.Mock;
      getClaimedStages: jest.Mock;
      claimStage: jest.Mock;
    };
    const completed = require("@/db/completed") as { createCompletedSession: jest.Mock };
    const records = require("@/db/personalRecords") as { checkForNewRecords: jest.Mock };
    const { reportError } = require("@/src/reportError") as { reportError: jest.Mock };
    type Built = { code: string; level: number };
    const b = (code: string, level: number): Built => ({ code, level });
    /** The claimed key as the preference holds it: what claimStage merges into, never down. */
    let key: Record<string, number> = {};
    /** What each claimStage call was given, as [code, level] pairs, in order. */
    const written = () =>
      village.claimStage.mock.calls.map(([items]: [Built[]]) =>
        items.map((i) => [i.code, i.level] as const).sort(),
      );
    const world = (before: Built[], after: Built[], claimed: Record<string, number>) => {
      key = { ...claimed };
      village.getVillageBuildings
        .mockReset()
        .mockResolvedValueOnce(before)
        .mockResolvedValue(after);
      village.getClaimedStages.mockReset().mockImplementation(() => Promise.resolve({ ...key }));
      village.claimStage.mockReset().mockImplementation((items: Built[]) => {
        for (const { code, level } of items) key[code] = Math.max(key[code] ?? 0, level);
        return Promise.resolve({ ...key });
      });
    };
    const prepare = async () => {
      store.setState({
        quest: mockQuest,
        status: "running",
        startTime: 1000,
        bossFight: null,
        pendingDamage: [],
        currentRoundIndex: 0,
        currentExerciseIndex: 0,
        results: [],
        savedSessionId: null,
        crestSeenBefore: null,
      });
      await store.getState().completeExercise(10);
      await store.getState().completeExercise(60);
    };

    beforeEach(() => {
      reportError.mockClear();
      completed.createCompletedSession.mockClear();
      records.checkForNewRecords.mockClear();
    });
    afterEach(() => {
      village.getVillageBuildings.mockReset().mockResolvedValue([]);
      village.getClaimedStages.mockReset().mockResolvedValue({});
      village.claimStage.mockReset().mockResolvedValue({});
    });

    test("first pass: every built building the key lacks is claimed at its level BEFORE the session", async () => {
      // the session raises forge 2 to 3 and builds the farm; campfire is claimed (at 3, below its derived 4), quarry unbuilt
      world(
        [b("forge", 2), b("campfire", 4), b("quarry", 0), b("well", 5)],
        [b("forge", 3), b("campfire", 4), b("quarry", 0), b("well", 6), b("farm", 1)],
        { campfire: 3 },
      );
      await prepare();
      await store.getState().saveSession(null);
      // forge at 2 and well at 5, not their after levels; campfire is already claimed, quarry has no level, farm did not exist
      expect(written()).toEqual([
        [
          ["forge", 2],
          ["well", 5],
        ],
      ]);
      expect(key).toEqual({ campfire: 3, forge: 2, well: 5 });
    });

    test("the rise is then there to play: forge drawn at 2 after the session, not 3", async () => {
      world([b("forge", 2)], [b("forge", 3)], { campfire: 3 });
      await prepare();
      await store.getState().saveSession(null);
      const { drawnLevel } = jest.requireActual("@/db/village") as typeof import("@/db/village");
      expect(drawnLevel({ code: "forge", level: 3 }, key)).toBe(2);
    });

    test("the claims are written, and awaited, before the session row exists", async () => {
      world([b("forge", 2)], [b("forge", 3)], { campfire: 3 });
      let release: () => void = () => {};
      village.claimStage.mockImplementation(
        () =>
          new Promise((resolve) => {
            release = () => resolve({});
          }),
      );
      await prepare();
      const saving = store.getState().saveSession(null);
      await act(async () => {
        await new Promise((r) => setImmediate(r));
      });
      expect(village.claimStage).toHaveBeenCalledTimes(1);
      expect(completed.createCompletedSession).not.toHaveBeenCalled();
      release();
      await saving;
      expect(completed.createCompletedSession).toHaveBeenCalledTimes(1);
    });

    test("an empty key writes nothing: the first visit keeps its full priming (guard)", async () => {
      world([b("forge", 2), b("well", 5)], [b("forge", 3), b("well", 5)], {});
      await prepare();
      await store.getState().saveSession(null);
      expect(village.claimStage).not.toHaveBeenCalled();
    });

    test("a code already claimed is left alone, whatever its derived level (guard)", async () => {
      world([b("forge", 4), b("well", 5)], [b("forge", 5), b("well", 5)], { forge: 1, well: 5 });
      await prepare();
      await store.getState().saveSession(null);
      expect(village.claimStage).not.toHaveBeenCalled();
      expect(key).toEqual({ forge: 1, well: 5 });
    });

    test("nothing built, nothing to claim (guard)", async () => {
      world([b("forge", 0)], [b("forge", 1)], { campfire: 3 });
      await prepare();
      await store.getState().saveSession(null);
      expect(village.claimStage).not.toHaveBeenCalled();
    });

    test("a retry after a failure past the session row writes nothing more, whatever the levels read on it", async () => {
      world([b("forge", 2)], [b("forge", 3)], { campfire: 3 });
      await prepare();
      records.checkForNewRecords.mockRejectedValueOnce(new Error("db went away"));
      await expect(store.getState().saveSession(null)).rejects.toThrow("db went away");
      expect(village.claimStage).toHaveBeenCalledTimes(1);
      // the retry reads the village again, after the row is written: forge reads 3 now, and the key lost nothing
      village.getVillageBuildings.mockReset().mockResolvedValue([b("forge", 3), b("well", 4)]);
      await store.getState().saveSession(null);
      expect(village.claimStage).toHaveBeenCalledTimes(1);
      expect(key).toEqual({ campfire: 3, forge: 2 });
      expect(completed.createCompletedSession).toHaveBeenCalledTimes(1);
    });

    test("a failure before the session row, retried, claims once: the key already holds the first pass", async () => {
      world([b("forge", 2)], [b("forge", 3)], { campfire: 3 });
      await prepare();
      const { getTotalXp } = require("@/db/userLevel") as { getTotalXp: jest.Mock };
      // dies after the claims, before the row: savedSessionId is still null on the retry
      getTotalXp.mockRejectedValueOnce(new Error("db went away"));
      await expect(store.getState().saveSession(null)).rejects.toThrow("db went away");
      expect(completed.createCompletedSession).not.toHaveBeenCalled();
      expect(key).toEqual({ campfire: 3, forge: 2 });
      village.getVillageBuildings.mockReset().mockResolvedValue([b("forge", 2), b("well", 4)]);
      await store.getState().saveSession(null);
      // forge is in the key now and is not written again; the well, built meanwhile and unknown to the key, is
      expect(
        written()
          .flat()
          .filter(([code]) => code === "forge"),
      ).toHaveLength(1);
      expect(key.forge).toBe(2);
    });

    test("claimStage rejecting is reported and the save goes through", async () => {
      world([b("forge", 2)], [b("forge", 3)], { campfire: 3 });
      const boom = new Error("preference write failed");
      village.claimStage.mockRejectedValue(boom);
      await prepare();
      const result = await store.getState().saveSession(null);
      expect(reportError).toHaveBeenCalledWith(expect.any(String), boom);
      expect(result.sessionId).toBe(1);
      expect(completed.createCompletedSession).toHaveBeenCalledTimes(1);
    });

    test("an unreadable key is reported and the save goes through, with nothing written", async () => {
      world([b("forge", 2)], [b("forge", 3)], { campfire: 3 });
      const boom = new Error("preference read failed");
      village.getClaimedStages.mockRejectedValue(boom);
      await prepare();
      const result = await store.getState().saveSession(null);
      expect(reportError).toHaveBeenCalledWith(expect.any(String), boom);
      expect(village.claimStage).not.toHaveBeenCalled();
      expect(result.sessionId).toBe(1);
    });

    describe("first construction (villageNewBuilt)", () => {
      const markNewBuilt = () =>
        (require("@/db/village") as { markNewBuilt: jest.Mock }).markNewBuilt;
      beforeEach(() => markNewBuilt().mockClear());

      test("the codes that went 0 to 1 are written, and only those", async () => {
        world(
          [b("forge", 0), b("farm", 0), b("well", 2), b("quarry", 0)],
          [b("forge", 1), b("farm", 0), b("well", 3), b("quarry", 2)],
          { well: 2 },
        );
        await prepare();
        await store.getState().saveSession(null);
        expect(markNewBuilt()).toHaveBeenCalledTimes(1);
        expect([...markNewBuilt().mock.calls[0][0]].sort()).toEqual(["forge", "quarry"]);
      });

      test("a session that builds nothing writes nothing (guard: an old building is never a signal)", async () => {
        world([b("forge", 2), b("farm", 0)], [b("forge", 3), b("farm", 0)], { forge: 2 });
        await prepare();
        await store.getState().saveSession(null);
        expect(markNewBuilt()).not.toHaveBeenCalled();
      });

      test("a building at level 1 before and after, absent from the claimed key, is not a signal", async () => {
        world([b("forge", 1)], [b("forge", 1)], { well: 2 });
        await prepare();
        await store.getState().saveSession(null);
        expect(markNewBuilt()).not.toHaveBeenCalled();
      });

      test("a retry past the session row writes nothing: before already holds the session", async () => {
        world([b("forge", 0)], [b("forge", 1)], { well: 2 });
        await prepare();
        records.checkForNewRecords.mockRejectedValueOnce(new Error("db went away"));
        await expect(store.getState().saveSession(null)).rejects.toThrow("db went away");
        expect(markNewBuilt()).not.toHaveBeenCalled();
        village.getVillageBuildings.mockReset().mockResolvedValue([b("forge", 1)]);
        await store.getState().saveSession(null);
        expect(markNewBuilt()).not.toHaveBeenCalled();
      });

      test("a failed write is reported and never fails the save", async () => {
        world([b("forge", 0)], [b("forge", 1)], { well: 2 });
        const boom = new Error("preference write failed");
        markNewBuilt().mockRejectedValueOnce(boom);
        await prepare();
        const result = await store.getState().saveSession(null);
        expect(markNewBuilt()).toHaveBeenCalledTimes(1);
        expect(reportError).toHaveBeenCalledWith(expect.any(String), boom);
        expect(result.sessionId).toBe(1);
      });
    });

    test("no engine flag lives in the store (guard)", () => {
      const source = readFileSync("stores/session.ts", "utf8");
      expect(source).not.toMatch(/isoPoc|RITUEL|INTEGRATION|BATIMENT_MOTEUR/);
    });
  });
});

/**
 * How many seconds of ground a session may claim. The rule lives here rather than in `db/xp.ts`
 * because here is the only place that holds both the recorded results and the GPS trace.
 */
/**
 * "Beat your targets" is measured against what the quest proposed. For an outing that is the
 * suggested duration, and no part of what the hero already walked that day.
 */
describe("the at-target reading of an outing", () => {
  beforeEach(() => {
    jest.spyOn(useExpeditionStore.getState(), "begin").mockResolvedValue(true);
    (computeSessionXp as jest.Mock).mockClear();
    useSessionStore.setState({ status: "idle" });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("quotes the suggested duration, not the two hours actually walked", async () => {
    const walk = {
      id: 41,
      rounds: 1,
      restSeconds: 0,
      roundRestSeconds: null,
      enTitle: "The round",
      frTitle: "La ronde",
      exercises: [
        {
          exercise: {
            id: 30,
            enName: "Warden's Walk",
            muscles: [],
            style: "expedition",
            secondsPerRep: 1,
            locomotion: "walk",
          },
          // Suggested 45 minutes; the hero walks two hours.
          target: { type: "time", value: 2700 },
        },
      ],
    } as unknown as Quest;

    const startedAt = Date.now() - 7_200_000;
    useExpeditionStore.setState({
      track: { ...EMPTY, startedAt, lastAt: Date.now(), distanceM: 10_000, movingMs: 7_200_000 },
    });
    await useSessionStore.getState().startSession(walk, "medium", {});
    useSessionStore.setState({ startTime: startedAt, totalPausedTime: 0, restTakenSeconds: 0 });
    await useSessionStore.getState().saveSession(null);

    // `computeSessionXp` is mocked in this file, so what is measured is what the store asks it.
    const atTarget = (computeSessionXp as jest.Mock).mock.calls[1];
    assert(atTarget);
    expect(atTarget[0].outing).toEqual({ seconds: 2700, locomotion: "walk" });
    expect(atTarget[0].priorOutingSecondsToday).toBe(0);
  });
});

/**
 * Going out without GPS is a button (0078), so the time nothing witnessed is paid up to two hours a
 * day: a timer left running on a table must not pay the four hours an unwitnessed outing may claim.
 */
describe("an outing without GPS", () => {
  const walk = {
    id: 41,
    rounds: 1,
    restSeconds: 0,
    roundRestSeconds: null,
    enTitle: "The round",
    frTitle: "La ronde",
    exercises: [
      {
        exercise: {
          id: 30,
          enName: "Warden's Walk",
          muscles: [],
          style: "expedition",
          secondsPerRep: 1,
          locomotion: "walk",
        },
        target: { type: "time", value: 2700 },
      },
    ],
  } as unknown as Quest;

  beforeEach(() => {
    useExpeditionStore.setState({ track: EMPTY });
    (computeSessionXp as jest.Mock).mockClear();
    (untracedSecondsToday as jest.Mock).mockResolvedValue(0);
    useSessionStore.setState({ status: "idle" });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    (untracedSecondsToday as jest.Mock).mockResolvedValue(0);
  });

  test("starts the expedition store with gps false, and remembers it for a resume", async () => {
    const begin = jest.spyOn(useExpeditionStore.getState(), "begin").mockResolvedValue(true);
    begin.mockClear();
    await useSessionStore.getState().startSession(walk, "medium", { gps: false });
    await waitFor(() => expect(begin).toHaveBeenCalled());
    expect(begin.mock.calls.at(-1)?.[7]).toBe(false);
    expect(useSessionStore.getState().gps).toBe(false);
  });

  test("a workout and an outing begun with GPS keep gps true", async () => {
    jest.spyOn(useExpeditionStore.getState(), "begin").mockResolvedValue(true);
    await useSessionStore.getState().startSession(walk, "medium", {});
    expect(useSessionStore.getState().gps).toBe(true);
  });

  async function finish(seconds: number) {
    (computeSessionXp as jest.Mock).mockClear();
    useSessionStore.setState({ status: "idle" });
    jest.spyOn(useExpeditionStore.getState(), "begin").mockResolvedValue(true);
    await useSessionStore.getState().startSession(walk, "medium", { gps: false });
    useSessionStore.setState({ startTime: Date.now() - seconds * 1000, totalPausedTime: 0 });
    useSessionStore.getState().completeExercise(seconds);
    await useSessionStore.getState().saveSession(null);
    return (computeSessionXp as jest.Mock).mock.calls[0]?.[0];
  }

  test("reports the real clock beside the capped seconds, for the XP card", async () => {
    useSessionStore.setState({ status: "idle" });
    jest.spyOn(useExpeditionStore.getState(), "begin").mockResolvedValue(true);
    await useSessionStore.getState().startSession(walk, "medium", { gps: false });
    useSessionStore.setState({ startTime: Date.now() - 4 * 3600 * 1000, totalPausedTime: 0 });
    useSessionStore.getState().completeExercise(4 * 3600);
    const result = await useSessionStore.getState().saveSession(null);
    expect(result?.outing).toMatchObject({
      seconds: 7200,
      clockSeconds: 4 * 3600,
      measured: false,
    });
  });

  test("pays the whole of an hour on a day with nothing yet", async () => {
    expect((await finish(3600)).outing).toEqual({ seconds: 3600, locomotion: "walk" });
  });

  test("pays only the two hours of a day, however long the timer ran", async () => {
    expect((await finish(4 * 3600)).outing.seconds).toBe(7200);
  });

  test("pays only what the day has left of its two hours", async () => {
    (untracedSecondsToday as jest.Mock).mockResolvedValue(5400);
    expect((await finish(3 * 3600)).outing.seconds).toBe(1800);
    (untracedSecondsToday as jest.Mock).mockResolvedValue(9000);
    expect((await finish(3600)).outing.seconds).toBe(0);
  });

  /**
   * The timer left running at home, or started before the bike was out: the hero takes the extra
   * minutes off as the outing ends, and every reader of the session sees the corrected length.
   */
  describe("ended at the length the hero says", () => {
    const MINUTES_25 = 25 * 60;

    async function endAt(
      lastedSeconds: number,
      {
        clockSeconds,
        gps = false,
        paused = false,
      }: { clockSeconds: number; gps?: boolean; paused?: boolean },
    ) {
      const { createCompletedSession } = require("@/db/completed") as {
        createCompletedSession: jest.Mock;
      };
      createCompletedSession.mockClear();
      const now = Date.now();
      jest.spyOn(Date, "now").mockReturnValue(now);
      jest.spyOn(useExpeditionStore.getState(), "begin").mockResolvedValue(true);
      await useSessionStore.getState().startSession(walk, "medium", { gps });
      useSessionStore.setState({
        startTime: now - clockSeconds * 1000,
        totalPausedTime: 0,
        status: paused ? "paused" : "running",
        lastPauseTimestamp: paused ? now - 600_000 : null,
      });
      useSessionStore.getState().completeOuting(lastedSeconds);
      const logged = useSessionStore.getState().results[0]?.result.value;
      await useSessionStore.getState().saveSession(null);
      return {
        logged,
        saved: createCompletedSession.mock.calls[0]?.[0].durationSeconds,
        paid: (computeSessionXp as jest.Mock).mock.calls[0]?.[0].outing.seconds,
      };
    }

    const all = (seconds: number) => ({ logged: seconds, saved: seconds, paid: seconds });

    test("the set, the journal and the pay all take the shorter length", async () => {
      expect(await endAt(MINUTES_25, { clockSeconds: 3 * 3600 })).toEqual(all(MINUTES_25));
    });

    test("past the four hours an unwitnessed outing may claim too", async () => {
      expect(await endAt(MINUTES_25, { clockSeconds: 9 * 3600 })).toEqual(all(MINUTES_25));
    });

    test("from a pause, whose own time is not taken off twice", async () => {
      expect(await endAt(MINUTES_25, { clockSeconds: 3 * 3600, paused: true })).toEqual(
        all(MINUTES_25),
      );
    });

    test("never longer than the clock, and never against a GPS", async () => {
      expect(await endAt(3600, { clockSeconds: 1800 })).toEqual(all(1800));
      (computeSessionXp as jest.Mock).mockClear();
      useSessionStore.setState({ status: "idle" });
      expect((await endAt(MINUTES_25, { clockSeconds: 3600, gps: true })).saved).toBe(3600);
    });
  });
});

/**
 * R-02: the silence of a GPS outing (a building, a tunnel) is paid like a walk with the GPS off,
 * under the same two hours a day. Keeping the GPS on must never pay less than switching it off.
 */
describe("an outing whose GPS went quiet", () => {
  const walkSlot = {
    exercise: {
      id: 30,
      enName: "Warden's Walk",
      muscles: [],
      style: "expedition",
      secondsPerRep: 1,
      locomotion: "walk",
    },
    target: { type: "time", value: 1200 },
  };
  const walk = {
    id: 42,
    rounds: 1,
    restSeconds: 0,
    roundRestSeconds: null,
    enTitle: "The round",
    frTitle: "La ronde",
    exercises: [walkSlot],
  } as unknown as Quest;
  const mixed = {
    ...walk,
    id: 43,
    exercises: [
      walkSlot,
      {
        exercise: { id: 2, enName: "Push-up", muscles: [], style: "reps", locomotion: null },
        target: { type: "reps", value: 10 },
      },
    ],
  } as unknown as Quest;
  const completed = () => require("@/db/completed") as { createCompletedSession: jest.Mock };

  /** Five minutes walked, then fifteen inside with no fix, the trace's last fix at the end. */
  async function finish(quest: Quest, { pausedMs = 0 } = {}) {
    (computeSessionXp as jest.Mock).mockClear();
    completed().createCompletedSession.mockClear();
    useSessionStore.setState({ status: "idle" });
    jest.spyOn(useExpeditionStore.getState(), "begin").mockResolvedValue(true);
    await useSessionStore.getState().startSession(quest, "medium", {});
    const start = Date.now() - 20 * 60_000;
    useSessionStore.setState({ startTime: start, totalPausedTime: pausedMs });
    useExpeditionStore.setState({
      track: {
        ...EMPTY,
        startedAt: start,
        lastAt: start + 20 * 60_000,
        distanceM: 420,
        movingMs: 5 * 60_000,
        gapMs: 15 * 60_000,
      },
    });
    useSessionStore.getState().completeExercise(20 * 60);
    const result = await useSessionStore.getState().saveSession(null);
    return {
      result,
      xp: (computeSessionXp as jest.Mock).mock.calls[0]?.[0],
      row: completed().createCompletedSession.mock.calls[0]?.[0],
    };
  }

  beforeEach(() => {
    (untracedSecondsToday as jest.Mock).mockResolvedValue(0);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    useExpeditionStore.setState({ track: EMPTY });
    (untracedSecondsToday as jest.Mock).mockResolvedValue(0);
  });

  test("pays the fifteen silent minutes beside the five walked, and writes them down", async () => {
    const { result, xp, row } = await finish(walk);
    expect(xp.outing.seconds).toBe(20 * 60);
    expect(row.untracedSeconds).toBe(15 * 60);
    // The distance is what the fixes saw, nothing invented across the hole.
    expect(row.leaguesM).toBe(420);
    expect(row.movingSeconds).toBe(5 * 60);
    expect(row.durationSeconds).toBe(20 * 60);
    expect(result?.outing).toMatchObject({ movingSeconds: 300, gapSeconds: 900, measured: true });
  });

  test("shares the day's two hours with walks that had no GPS", async () => {
    (untracedSecondsToday as jest.Mock).mockResolvedValue(7200 - 5 * 60);
    const { xp, row } = await finish(walk);
    expect(xp.outing.seconds).toBe(10 * 60);
    expect(row.untracedSeconds).toBe(5 * 60);
  });

  test("pays nothing of a silence the clock did not run through (a manual pause)", async () => {
    const { xp, row } = await finish(walk, { pausedMs: 15 * 60_000 });
    expect(xp.outing.seconds).toBe(5 * 60);
    expect(row.untracedSeconds).toBeNull();
  });

  test("a mixed quest's indoor sets are not a silence to pay", async () => {
    const { xp, row } = await finish(mixed);
    expect(xp.outing.seconds).toBe(5 * 60);
    expect(row.untracedSeconds).toBeNull();
  });
});

/**
 * The oath's card says what the row received. A flat bonus is clamped at the session ceiling, so
 * on a session worth 1900 XP the oath adds 100, and "+250 XP" would be a figure nobody was paid.
 */
describe("an oath kept on a session near the ceiling", () => {
  afterEach(() => {
    (computeSessionXp as jest.Mock).mockReturnValue(100);
    // The suites below read `mock.calls[0]`: leave them no call of this one's.
    (computeSessionXp as jest.Mock).mockClear();
    (checkOathFulfilled as jest.Mock).mockResolvedValue(null);
    useSessionStore.setState({ status: "idle" });
  });

  test("reports the XP the ceiling left room for", async () => {
    useSessionStore.setState({ status: "idle" });
    (computeSessionXp as jest.Mock).mockReturnValue(MAX_SESSION_XP - 20);
    (checkOathFulfilled as jest.Mock).mockImplementation(
      async (pay: (tx: unknown) => Promise<unknown>) => {
        await pay({});
        return { oath: {}, isFulfilled: true };
      },
    );
    const quest = {
      id: 7,
      rounds: 1,
      restSeconds: 0,
      roundRestSeconds: null,
      enTitle: "Q",
      frTitle: "Q",
      exercises: [
        {
          exercise: { id: 1, enName: "Push-up", muscles: [], style: "strength", secondsPerRep: 3 },
          target: { type: "reps", value: 10 },
        },
      ],
    } as unknown as Quest;
    await useSessionStore.getState().startSession(quest, "medium", {});

    const result = await useSessionStore.getState().saveSession(null);

    // OATH_XP_BONUS is mocked at 50 in this file: 20 of it fits.
    expect(result.oathBonusXp).toBe(20);
    expect(result.xpEarned).toBe(MAX_SESSION_XP);
  });
});

describe("what a session may claim it walked", () => {
  const legOf = (): { seconds: number; locomotion: string } | null =>
    (computeSessionXp as jest.Mock).mock.calls[0]?.[0]?.outing ?? null;

  function outingQuest(slots: number, rounds = 1): Quest {
    return {
      id: 40,
      rounds,
      restSeconds: 0,
      roundRestSeconds: null,
      enTitle: "The long way",
      frTitle: "Le long chemin",
      exercises: Array.from({ length: slots }, (_, i) => ({
        exercise: {
          id: 30 + i,
          enName: "Warden's Walk",
          muscles: [],
          style: "expedition",
          secondsPerRep: 1,
          locomotion: "walk",
        },
        target: { type: "time", value: 3600 },
      })),
    } as unknown as Quest;
  }

  /** A trace of `movingSeconds` moving inside `elapsedSeconds` on the road. */
  function witnessed(movingSeconds: number, elapsedSeconds: number): void {
    const startedAt = Date.now() - elapsedSeconds * 1000;
    useExpeditionStore.setState({
      track: {
        ...EMPTY,
        startedAt,
        lastAt: startedAt + elapsedSeconds * 1000,
        distanceM: movingSeconds * 1.4,
        movingMs: movingSeconds * 1000,
      },
    });
  }

  beforeEach(() => {
    jest.spyOn(useExpeditionStore.getState(), "begin").mockResolvedValue(true);
    (computeSessionXp as jest.Mock).mockClear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("the outing lasted from the tap on start, not from the first fix (D-58)", async () => {
    // Ten minutes of trace, whose first fix locked five minutes after the hero tapped start.
    witnessed(600, 600);
    await useSessionStore.getState().startSession(outingQuest(1), "medium", {});
    const firstFix = useExpeditionStore.getState().track.startedAt ?? 0;
    useSessionStore.setState({
      startTime: firstFix - 300_000,
      totalPausedTime: 0,
      restTakenSeconds: 0,
    });

    expect(recordedDurationSeconds()).toBe(900);
  });

  test("the trace bounds it - forty minutes on a bus is ten minutes of walking", async () => {
    witnessed(600, 2400);
    await useSessionStore.getState().startSession(outingQuest(1), "medium", {});
    useSessionStore.setState({
      startTime: Date.now() - 2_400_000,
      totalPausedTime: 0,
      restTakenSeconds: 0,
    });
    await useSessionStore.getState().saveSession(null);

    expect(legOf()).toEqual({ seconds: 600, locomotion: "walk" });
  });

  /**
   * Six slots, one leg. Priced a slot at a time each would have started from a fresh day and
   * paid six first hours: 1800 XP for six hours worth 750, on a quest shape the editor already
   * allows (`app/(tabs)/quests/edit.tsx` has a rounds stepper and no style filter on its picker).
   */
  test("a quest with six ways out still covers one session's ground", async () => {
    witnessed(6 * 3600, 6 * 3600);
    await useSessionStore.getState().startSession(outingQuest(6), "medium", {});
    useSessionStore.setState({
      startTime: Date.now() - 6 * 3600 * 1000,
      totalPausedTime: 0,
      restTakenSeconds: 0,
    });
    await useSessionStore.getState().saveSession(null);

    const leg = legOf();
    assert(leg);
    expect(leg.seconds).toBe(6 * 3600);
  });

  /**
   * A retry runs `saveSession` from the top, and `ensureSessionRow` hands back the row the first
   * attempt wrote. Without the exclusion the session reads as its own predecessor and is paid the
   * second band for the first band's work.
   */
  test("a retry does not count itself as the day's earlier outing", async () => {
    witnessed(1800, 1800);
    await useSessionStore.getState().startSession(outingQuest(1), "medium", {});
    useSessionStore.setState({
      startTime: Date.now() - 1_800_000,
      totalPausedTime: 0,
      restTakenSeconds: 0,
      savedSessionId: 77,
    });
    await useSessionStore.getState().saveSession(null);

    expect(outingSecondsToday).toHaveBeenCalledWith(77);
  });
});

// The expedition store cannot import this one (a require cycle), so this one hands itself over at
// load. Without it the outing notification reads 0:00 forever and its Finish button does nothing.
test("loading the session store binds the expedition store's bridge", () => {
  // Captured once, at import: `clearAllMocks` in a beforeEach may have wiped the call since.
  expect(boundAtLoad).toBeDefined();
  expect(typeof boundAtLoad?.recordedSeconds()).toBe("number");
  expect(typeof boundAtLoad?.completeOuting).toBe("function");
});

// A per-side hold logs the average of its sides past the target (`perSideSet`), so a second side
// left running for minutes is halved before the long-hold check sees it. 30 s a side, then four
// minutes on the second: the average is 135, under the bar, but the second side is 240.
test("a per-side second side left running is asked about, not halved past the check", () => {
  const set = (perSide: boolean) => ({
    results: [
      {
        exerciseId: 1,
        roundIndex: 0,
        sortOrder: 0,
        result: { type: "time" as const, value: 135 },
        target: { type: "time" as const, value: 30 },
        pricing: {
          secondsPerRep: 3,
          difficulty: "medium" as const,
          style: "strength" as const,
          perSide,
        },
        performedAt: new Date(),
      },
    ],
    lastSetSkipped: false,
    longHoldKept: false,
  });
  expect(holdNeedingAnswer(set(true))).not.toBeNull();
  expect(holdNeedingAnswer(set(false))).toBeNull();
});

describe("+10s on the first side of a per-side hold", () => {
  const sidePlank = {
    id: 1,
    rounds: 2,
    restSeconds: 30,
    roundRestSeconds: 30,
    exercises: [
      {
        exercise: {
          id: 3,
          style: "strength",
          difficulty: "medium",
          secondsPerRep: 3,
          muscles: ["abs"],
          perSide: true,
        },
        target: { type: "time", value: 30 },
      },
    ],
  } as unknown as Quest;
  const state = () => useSessionStore.getState();
  const wait = (seconds: number) => jest.advanceTimersByTime(seconds * 1000);

  beforeEach(() => {
    jest.useFakeTimers({ now: new Date(2026, 11, 18, 12, 0), doNotFake: ["nextTick"] });
    useSessionStore.setState({
      quest: sidePlank,
      status: "running",
      startTime: Date.now(),
      currentRoundIndex: 0,
      currentExerciseIndex: 0,
      results: [],
      pendingDamage: [],
      bossFight: null,
      firstSideSeconds: null,
      lastSetSkipped: false,
      longHoldKept: false,
      timerStartTimestamp: Date.now(),
      timerDuration: 68,
    });
  });
  afterEach(() => {
    useSessionStore.setState({ status: "idle", quest: null, results: [] });
    jest.useRealTimers();
  });

  test("makes both sides longer, five times at most, and leaves the target alone", () => {
    state().extendSide();
    expect(state().timerDuration).toBe(40 + 8 + 40);
    for (let i = 0; i < 6; i++) state().extendSide();
    expect(state().timerDuration).toBe(80 + 8 + 80);
    expect(state().quest?.exercises[0]?.target.value).toBe(30);
  });

  test("does nothing once the first side is over", () => {
    wait(30);
    state().extendSide();
    expect(state().timerDuration).toBe(68);
    wait(10);
    state().extendSide();
    expect(state().timerDuration).toBe(68);
  });

  test("Next side still goes to the switch after it", () => {
    state().extendSide();
    wait(35);
    state().nextSide();
    expect(state().firstSideSeconds).toBe(35);
    // At the end of a 40 s first side, with the switch and a 35 s second side left.
    expect(Date.now() - (state().timerStartTimestamp ?? 0)).toBe(40_000);
    expect(state().timerDuration).toBe(40 + 8 + 35);
    // Nothing left to make longer.
    state().extendSide();
    expect(state().timerDuration).toBe(40 + 8 + 35);
  });

  test("is in the recovery snapshot", async () => {
    (preferences.setSavedSession as jest.Mock).mockClear();
    state().extendSide();
    await Promise.resolve();
    const saved = JSON.parse(
      (preferences.setSavedSession as jest.Mock).mock.calls.at(-1)?.[0] ?? "{}",
    );
    expect(saved.timerDuration).toBe(88);
  });

  test("a hold made as long as it goes keeps its time, with no question asked", () => {
    state().completeExercise(80, 2);
    expect(holdNeedingAnswer(state())).toBeNull();
    state().skipRest();
    expect(state().results[0]?.result.value).toBe(80);
    // And the next round starts on the quest's own target.
    expect(state().timerDuration).toBe(68);
  });

  test("a second side left running is still asked about", () => {
    state().completeExercise((80 + 300) / 2, 2);
    expect(holdNeedingAnswer(state())).not.toBeNull();
  });

  test("it lands no harder on the boss, and XP stops a quarter past the target", () => {
    const real = jest.requireActual("@/db/xp") as typeof import("@/db/xp");
    const hold = (seconds: number) => {
      useSessionStore.setState({
        status: "running",
        results: [],
        pendingDamage: [],
        bossFight: {
          id: 7,
          totalHp: 1000,
          currentHp: 1000,
          weaknessMuscle: null,
          resistanceMuscle: null,
          defeatedAt: null,
        } as never,
      });
      state().completeExercise(seconds, 2);
      const set = state().results[0];
      assert(set?.target && set.pricing);
      const xp = real.computeSessionXp({
        // Twenty rounds, so the session floor hides nothing.
        sets: Array.from({ length: 20 }, () => ({
          exercise: set.pricing as import("@/db/xp").XpSet["exercise"],
          target: set.target as import("@/db/targets").Target,
          result: set.result,
        })),
        effortCeilingSeconds: 100_000,
        userLevel: "medium",
      });
      return { damage: state().pendingDamage[0]?.damage, xp };
    };
    const rand = jest.spyOn(Math, "random").mockReturnValue(0.99);
    const met = hold(30);
    const extended = hold(80);
    rand.mockRestore();
    expect(extended.damage).toBe(met.damage);
    expect(extended.xp).toBeLessThanOrEqual(Math.ceil(met.xp * 1.25));
  });
});

/**
 * The lists the store keeps by hand: the run fields `startSession` and `quitSession` both reset,
 * and the 28 the crash snapshot carries. Written before the lists are shared, so that the
 * refactor is held to what the two copies did, key for key.
 */
describe("field lists", () => {
  const store = useSessionStore;

  const quest = {
    id: 1,
    rounds: 2,
    restSeconds: 30,
    roundRestSeconds: 90,
    exercises: [
      {
        exercise: { id: 1, enName: "Pushups", muscles: [] },
        target: { type: "reps", value: 10 },
      },
      {
        exercise: { id: 2, enName: "Plank", muscles: [] },
        target: { type: "time", value: 60 },
      },
    ],
  } as unknown as Quest;

  const outingQuest = {
    id: 9,
    rounds: 1,
    restSeconds: 0,
    roundRestSeconds: null,
    enTitle: "The Long Walk",
    frTitle: "La longue marche",
    exercises: [
      {
        exercise: { id: 30, enName: "Warden's Walk", muscles: [], style: "expedition" },
        target: { type: "time", value: 900 },
      },
    ],
  } as unknown as Quest;

  /** The run fields at rest: what a store holds before a session and after `quitSession`. */
  const RUN_AT_REST = {
    quest: null,
    sessionUuid: null,
    adventureRunStepId: null,
    bossFight: null,
    bossStartHp: null,
    felledByFinalBlow: false,
    pendingDamage: [],
    lastDamageResult: null,
    status: "idle",
    prePauseStatus: null,
    warmupSequence: [],
    warmupIndex: 0,
    warmupPrep: false,
    currentRoundIndex: 0,
    currentExerciseIndex: 0,
    startTime: null,
    endTime: null,
    totalPausedTime: 0,
    restTakenSeconds: 0,
    restsCutShort: 0,
    lastPauseTimestamp: null,
    timerStartTimestamp: null,
    timerDuration: 0,
    results: [],
    lastSetSkipped: false,
    goal: null,
    savedSessionId: null,
    crestSeenBefore: null,
    streakSeenBefore: null,
    savedResult: null,
    triumphBonusPaid: false,
    stopReason: null,
  };

  /** What a session `quitSession` leaves alone: the hero's choices, not the run. */
  const KEPT_AT_REST = {
    userLevel: "medium",
    longHoldKept: false,
    firstSideSeconds: null,
    warmupSessionsBefore: 0,
    gps: true,
  };

  /** Every run field away from its value at rest. */
  const RUN_DIRTY = {
    quest,
    sessionUuid: "dirty-uuid",
    adventureRunStepId: 4,
    bossFight: { id: 1, currentHp: 5 },
    bossStartHp: 9,
    felledByFinalBlow: true,
    pendingDamage: [{ damage: 3 }],
    lastDamageResult: { damage: 3 },
    status: "finished",
    prePauseStatus: "running",
    warmupSequence: [{ name: "Jacks", seconds: 30 }],
    warmupIndex: 2,
    warmupPrep: true,
    currentRoundIndex: 1,
    currentExerciseIndex: 1,
    startTime: 111,
    endTime: 222,
    totalPausedTime: 333,
    restTakenSeconds: 44,
    restsCutShort: 5,
    lastPauseTimestamp: 555,
    timerStartTimestamp: 666,
    timerDuration: 77,
    results: [{ exerciseId: 1 }],
    lastSetSkipped: true,
    goal: { type: "distance", metres: 3000 },
    savedSessionId: 88,
    crestSeenBefore: { crest: null },
    streakSeenBefore: { current: 2 },
    savedResult: { sessionId: 88 },
    triumphBonusPaid: true,
    stopReason: "pain",
  };

  /** Every choice the hero made, away from its value at rest. */
  const KEPT_DIRTY = {
    userLevel: "hard",
    longHoldKept: true,
    firstSideSeconds: 12,
    warmupSessionsBefore: 7,
    gps: false,
  };

  const dirty = () => store.setState({ ...RUN_DIRTY, ...KEPT_DIRTY } as never);

  /** Only the data of the store: the actions are not state. */
  const data = (keys: readonly string[]) =>
    Object.fromEntries(
      keys.map((k) => [k, (store.getState() as unknown as Record<string, unknown>)[k]]),
    );

  beforeEach(() => {
    useExpeditionStore.setState({ begin: realBegin, view: DEFAULT_LIVE_VIEW });
    store.setState(store.getInitialState(), true);
    (preferences.setSavedSession as jest.Mock).mockClear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("the store opens on the values it has always opened on", () => {
    const initial = store.getInitialState();
    const fields = Object.fromEntries(
      Object.entries(initial).filter(([, v]) => typeof v !== "function"),
    );
    expect(fields).toStrictEqual({ ...RUN_AT_REST, ...KEPT_AT_REST });
  });

  test("quitSession puts every run field back to its value at rest", () => {
    dirty();
    store.getState().quitSession();
    expect(data(Object.keys(RUN_AT_REST))).toStrictEqual(RUN_AT_REST);
  });

  test("quitSession leaves the hero's choices alone", () => {
    dirty();
    store.getState().quitSession();
    expect(data(Object.keys(KEPT_DIRTY))).toStrictEqual(KEPT_DIRTY);
  });

  test("quitSession hands out fresh arrays each time, never one shared between resets", () => {
    store.getState().quitSession();
    const { results, pendingDamage, warmupSequence } = store.getState();
    store.getState().quitSession();
    expect(store.getState().results).not.toBe(results);
    expect(store.getState().pendingDamage).not.toBe(pendingDamage);
    expect(store.getState().warmupSequence).not.toBe(warmupSequence);
  });

  test("startSession wipes what the last run left behind, and nothing else it did not set", async () => {
    dirty();
    await store.getState().startSession(quest, "medium");

    // What the start itself decides (quest, uuid, clock, opening) is checked elsewhere; every
    // other run field is back at rest.
    const decided = [
      "quest",
      "sessionUuid",
      "startTime",
      "status",
      "timerStartTimestamp",
      "timerDuration",
    ];
    const left = Object.keys(RUN_AT_REST).filter((k) => !decided.includes(k));
    expect(data(left)).toStrictEqual(
      Object.fromEntries(left.map((k) => [k, RUN_AT_REST[k as keyof typeof RUN_AT_REST]])),
    );
  });

  test("startSession's opening wins over the reset: a countdown with its wait", async () => {
    dirty();
    await store.getState().startSession(quest, "medium");
    expect(store.getState().status).toBe("countdown");
    expect(store.getState().timerDuration).toBe(PREP_SECONDS);
    expect(store.getState().timerStartTimestamp).not.toBeNull();
  });

  test("startSession sets what it was given", async () => {
    dirty();
    await store.getState().startSession(quest, "hard", { gps: false });
    const state = store.getState();
    expect(state.quest).toEqual(quest);
    expect(state.userLevel).toBe("hard");
    expect(state.gps).toBe(false);
    expect(state.sessionUuid).not.toBeNull();
    expect(state.sessionUuid).not.toBe("dirty-uuid");
    expect(state.startTime).not.toBe(111);
  });

  test("startSession keeps a held long hold and a cut first side on a workout", async () => {
    dirty();
    await store.getState().startSession(quest, "medium");
    expect(store.getState().longHoldKept).toBe(true);
    expect(store.getState().firstSideSeconds).toBe(12);
  });

  test("startSession on an outing forgets the first side", async () => {
    jest.spyOn(useExpeditionStore.getState(), "begin").mockResolvedValue(true);
    dirty();
    await store.getState().startSession(outingQuest, "medium", { goal: null });
    expect(store.getState().status).toBe("running");
    expect(store.getState().firstSideSeconds).toBeNull();
    expect(store.getState().longHoldKept).toBe(true);
  });

  test("the crash snapshot holds these 28 keys then savedAt, in this order, as the state has them", async () => {
    const keys = [
      "quest",
      "userLevel",
      "sessionUuid",
      "adventureRunStepId",
      "bossFight",
      "bossStartHp",
      "pendingDamage",
      "lastDamageResult",
      "status",
      "prePauseStatus",
      "warmupSequence",
      "warmupIndex",
      "warmupPrep",
      "warmupSessionsBefore",
      "currentRoundIndex",
      "currentExerciseIndex",
      "startTime",
      "endTime",
      "totalPausedTime",
      "restTakenSeconds",
      "timerStartTimestamp",
      "timerDuration",
      "results",
      "lastSetSkipped",
      "longHoldKept",
      "firstSideSeconds",
      "goal",
      "gps",
    ];
    // A live run with every field of the snapshot away from rest, and the fields the snapshot
    // must NOT carry (saved id, pause stamp, crest...) away from rest too.
    store.setState({ ...RUN_DIRTY, ...KEPT_DIRTY, status: "running" } as never);

    await waitFor(() => expect(preferences.setSavedSession).toHaveBeenCalled());
    const calls = (preferences.setSavedSession as jest.Mock).mock.calls;
    const saved = JSON.parse(calls[calls.length - 1][0]);

    expect(Object.keys(saved)).toEqual([...keys, "savedAt"]);
    expect(saved).toMatchObject(JSON.parse(JSON.stringify(data(keys))));
  });
});
