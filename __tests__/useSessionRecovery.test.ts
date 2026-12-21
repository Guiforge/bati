import assert from "node:assert/strict";
import { act, renderHook, waitFor } from "@testing-library/react-native";

import type { CompletedExerciseInput } from "@/db/completed";
import { isWalkRunSession } from "@/db/expeditions";
import { deletePoints } from "@/db/gps";
import type { Quest } from "@/db/quests";
import { useSessionRecovery } from "@/hooks/useSessionRecovery";
import type { LocationFix } from "@/modules/bati-location";
import { accept, credited, EMPTY } from "@/src/gps/track";
import { useExpeditionStore } from "@/stores/expedition";
import { useSessionStore } from "@/stores/session";

/**
 * The app dying mid-session must not cost the hero their work. This covers the round trip:
 * save the live store, come back, restore it — plus the guards that decide when not to.
 *
 * Everything here goes through the store's own subscriber, because that is the only thing that
 * writes the slot in the app. An earlier version of this file drove a `saveSessionState()` helper
 * that nothing in the app called, and whose payload had drifted from the subscriber's — so these
 * tests passed while recovery was quietly losing fields.
 */

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("@/db/quests", () => ({}));
jest.mock("@/src/outingKeepAwake", () => ({ keepAwakeSet: jest.fn(async () => []) }));

// The points an interrupted outing had already filed. The card counts them; the sweep and the
// discard read the same module, so stubbing it is also what keeps a database out of this suite.
let mockPoints: LocationFix[] = [];
jest.mock("@/db/gps", () => ({
  pointsOf: jest.fn(async () => mockPoints),
  deletePoints: jest.fn(async () => undefined),
  sweepOrphanedPoints: jest.fn(async () => 0),
}));

// The service's events, so the notification's Finish can be pressed from here.
const mockListeners = new Map<string, () => void>();
jest.mock("@/modules/bati-location", () => ({
  ...jest.requireActual("@/modules/bati-location"),
  addListener: (event: string, listener: () => void) => {
    mockListeners.set(event, listener);
    return { remove: () => mockListeners.delete(event) };
  },
}));

// One in-memory slot standing in for the preferences row.
let mockSavedSlot: string | null = null;
jest.mock("@/db/preferences", () => ({
  preferences: {
    getSavedSession: jest.fn(async () => mockSavedSlot),
    // biome-ignore lint/suspicious/useAwait: mirrors preferences' real Promise<void> signature
    setSavedSession: jest.fn(async (v: string) => {
      mockSavedSlot = v;
    }),
    // biome-ignore lint/suspicious/useAwait: mirrors preferences' real Promise<void> signature
    clearSavedSession: jest.fn(async () => {
      mockSavedSlot = null;
    }),
    getDistanceUnit: jest.fn(async () => "metric"),
    getHapticsEnabled: jest.fn(async () => true),
    getOutingDisplay: jest.fn(async () => ({})),
  },
}));

const quest = {
  id: 7,
  enTitle: "Ash Ridge",
  frTitle: "Crête de Cendre",
  rounds: 3,
  exercises: [1, 2, 3, 4, 5].map((id) => ({ id, exercise: { id } })),
} as unknown as Quest;

/** One movement, outdoors: a walk, which is what the rounds-and-exercises line cannot describe. */
const outing = {
  id: 9,
  enTitle: "The Long Walk",
  frTitle: "La longue marche",
  rounds: 1,
  exercises: [
    {
      id: 30,
      target: { type: "time", value: 900 },
      exercise: { id: 30, style: "expedition", muscles: [], secondsPerRep: 1, difficulty: "easy" },
    },
  ],
} as unknown as Quest;

const NOW = 1_800_000_000_000;

const T0 = NOW - 3_600_000;

/** Ten minutes north at 1.4 m/s, past the start gate — about 840 m of ground. */
function tenMinutesOut(): LocationFix[] {
  const at = (over: Partial<LocationFix> & { t: number }): LocationFix => ({
    lat: 48.4728,
    lon: -2.4943,
    ele: 110,
    baro: null,
    acc: 4,
    speed: 1.4,
    distFromPrev: 0,
    ...over,
  });
  const fixes = [at({ t: T0, acc: 5 }), at({ t: T0 + 1000, acc: 5 }), at({ t: T0 + 3000, acc: 5 })];
  for (let i = 1; i <= 600; i++) {
    fixes.push(
      at({ t: T0 + 3000 + i * 1000, distFromPrev: 1.4, lat: 48.4728 + (i * 1.4) / 111_195 }),
    );
  }
  return fixes;
}

const aResult = { exerciseId: 1, roundIndex: 0, sortOrder: 0 } as unknown as CompletedExerciseInput;

/** A session in progress: round 2, exercise 3, started ten minutes ago. */
function liveSession(overrides: Record<string, unknown> = {}) {
  useSessionStore.setState({
    quest,
    userLevel: "medium",
    adventureRunStepId: null,
    bossFight: null,
    bossStartHp: null,
    pendingDamage: [],
    lastDamageResult: null,
    status: "running",
    prePauseStatus: null,
    warmupSequence: [],
    warmupIndex: 0,
    currentRoundIndex: 1,
    currentExerciseIndex: 2,
    startTime: NOW - 600_000,
    totalPausedTime: 0,
    lastPauseTimestamp: null,
    timerStartTimestamp: NOW - 30_000,
    timerDuration: 60,
    results: [],
    ...overrides,
  });
}

/**
 * Bank the live session the way the app does: through the subscriber. A result landing is a
 * progress change, which is what it listens for.
 */
async function bankLiveSession(overrides: Record<string, unknown> = {}) {
  liveSession(overrides);
  await act(() => {
    useSessionStore.setState((s) => ({ results: [...s.results, aResult] }));
  });
  await waitFor(() => expect(mockSavedSlot).not.toBeNull());
}

/** The process died: nothing of the session is left in memory, only the slot it had written. */
async function diePreservingSlot() {
  const slot = mockSavedSlot;
  useSessionStore.setState({ quest: null, status: "idle", sessionUuid: null });
  await new Promise((r) => setTimeout(r, 20));
  mockSavedSlot = slot;
}

beforeEach(() => {
  mockPoints = [];
  mockSavedSlot = null;
  jest.spyOn(Date, "now").mockReturnValue(NOW);
  useSessionStore.setState({
    quest: null,
    status: "idle",
    results: [],
    goal: null,
    sessionUuid: null,
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("the auto-save subscriber", () => {
  it("writes the live session so it can outlive the process", async () => {
    await bankLiveSession();

    const saved = JSON.parse(mockSavedSlot as string);
    expect(saved.quest.id).toBe(7);
    expect(saved.currentRoundIndex).toBe(1);
    expect(saved.currentExerciseIndex).toBe(2);
    expect(saved.savedAt).toBe(NOW);
  });

  it("banks progress when the hero moves to the next exercise", async () => {
    // A session is written the moment it is live, not at its first change: an outing is one
    // round of one movement, so it would otherwise never be written at all and its trace would
    // be swept as an orphan. Cleared here so the next write is the one this case is about.
    liveSession();
    await waitFor(() => expect(mockSavedSlot).not.toBeNull());
    const atStart = mockSavedSlot;

    useSessionStore.setState({ currentExerciseIndex: 3 });

    await waitFor(() => expect(mockSavedSlot).not.toBe(atStart));
    expect(JSON.parse(mockSavedSlot as string).currentExerciseIndex).toBe(3);
  });

  it("banks progress on pause", async () => {
    liveSession();
    useSessionStore.setState({ status: "paused", prePauseStatus: "running" });

    await waitFor(() => expect(mockSavedSlot).not.toBeNull());
  });

  it("holds off during the pre-start countdown", async () => {
    liveSession({ status: "countdown" });
    useSessionStore.setState({ status: "countdown", currentExerciseIndex: 3 });

    await new Promise((r) => setTimeout(r, 50));
    expect(mockSavedSlot).toBeNull();
  });

  it("saves nothing when there is no quest to save", async () => {
    liveSession({ quest: null });
    useSessionStore.setState({ currentExerciseIndex: 3 });

    await new Promise((r) => setTimeout(r, 50));
    expect(mockSavedSlot).toBeNull();
  });

  it("throws the save away once the session ends", async () => {
    await bankLiveSession();

    useSessionStore.setState({ status: "finished" });

    await waitFor(() => expect(mockSavedSlot).toBeNull());
  });
});

describe("useSessionRecovery", () => {
  it("offers nothing when no session was saved", async () => {
    const { result } = await renderHook(() => useSessionRecovery());

    await waitFor(() => expect(result.current.isChecking).toBe(false));
    expect(result.current.recoverableSession).toBeNull();
  });

  it("describes the interrupted session for the prompt", async () => {
    await bankLiveSession();

    const { result } = await renderHook(() => useSessionRecovery());
    await waitFor(() => expect(result.current.recoverableSession).not.toBeNull());

    const offer = result.current.recoverableSession;
    expect(offer?.questTitle).toBe("Ash Ridge");
    expect(offer?.questId).toBe(7);
    // 0-based indices become human counts — as numbers, not as a sentence. The hook used to
    // build "Round 2/3, Exercise 3/5" in English here whatever the hero's language, and this
    // assertion is what held it in place.
    expect(offer).toMatchObject({ round: 2, roundTotal: 3, exercise: 3, exerciseTotal: 5 });
    expect(offer?.elapsedTime).toBe(600);
  });

  /**
   * A walk is one round of one movement, so the offer read "Round 1/1, exercise 1/1" over a
   * clock counting from a snapshot an outing writes once, at the start: 0:03 for an hour on the
   * road. Neither says anything about the walk. The ground is in `gps_points` whether or not the
   * app was there to see the rest of it, and it is the only figure a walker recognises.
   */
  it("counts an interrupted outing in ground covered, not in rounds", async () => {
    mockPoints = tenMinutesOut();
    await bankLiveSession({
      quest: outing,
      sessionUuid: "0192-walk",
      currentRoundIndex: 0,
      currentExerciseIndex: 0,
    });

    const { result } = await renderHook(() => useSessionRecovery());
    await waitFor(() => expect(result.current.recoverableSession).not.toBeNull());

    // The reducer's metres, not a sum of `distFromPrev`: the card must not offer a bigger number
    // than the walk it resumes can ever be paid.
    expect(result.current.recoverableSession?.leaguesM).toBe(
      Math.round(tenMinutesOut().reduce(accept, EMPTY).distanceM),
    );
  });

  it("has no ground to count for a session that never left the walls", async () => {
    mockPoints = tenMinutesOut();
    await bankLiveSession({ sessionUuid: "0192-indoors" });

    const { result } = await renderHook(() => useSessionRecovery());
    await waitFor(() => expect(result.current.recoverableSession).not.toBeNull());

    expect(result.current.recoverableSession?.leaguesM).toBeNull();
  });

  it("drops a session left overnight instead of offering it", async () => {
    await bankLiveSession();

    // Five hours later — past the four-hour expiry.
    jest.spyOn(Date, "now").mockReturnValue(NOW + 5 * 60 * 60 * 1000);

    const { result } = await renderHook(() => useSessionRecovery());
    await waitFor(() => expect(result.current.isChecking).toBe(false));

    expect(result.current.recoverableSession).toBeNull();
    expect(mockSavedSlot).toBeNull();
  });

  it("survives a corrupted slot without offering anything", async () => {
    mockSavedSlot = "{not json";

    const { result } = await renderHook(() => useSessionRecovery());
    await waitFor(() => expect(result.current.isChecking).toBe(false));

    expect(result.current.recoverableSession).toBeNull();
  });

  it("restores the store paused, counting the downtime as pause", async () => {
    await bankLiveSession();

    // Away for two minutes. The store is left as-is: a crash never walks the session
    // back to "idle", and doing so here would trip the auto-clear subscriber.
    const away = 120_000;
    jest.spyOn(Date, "now").mockReturnValue(NOW + away);

    const { result } = await renderHook(() => useSessionRecovery());
    await waitFor(() => expect(result.current.recoverableSession).not.toBeNull());

    let recovered: boolean | undefined;
    await act(async () => {
      recovered = await result.current.recoverSession();
    });

    expect(recovered).toBe(true);
    const state = useSessionStore.getState();
    expect(state.quest?.id).toBe(7);
    expect(state.currentRoundIndex).toBe(1);
    // Always comes back paused, whatever it was doing when it died.
    expect(state.status).toBe("paused");
    expect(state.prePauseStatus).toBe("running");
    // The time away is pause time, and the timer is pushed forward by the same amount
    // so the hero does not lose the seconds they had already run.
    expect(state.totalPausedTime).toBe(away);
    expect(state.timerStartTimestamp).toBe(NOW - 30_000 + away);
    // Consumed: the slot now holds the restored session, stamped at the restore, so a second
    // recovery counts only the time after it and never the same downtime twice.
    const slot = JSON.parse(mockSavedSlot ?? "null");
    expect(slot?.savedAt).toBe(NOW + away);
    expect(slot?.totalPausedTime).toBe(away);
    expect(result.current.recoverableSession).toBeNull();
  });

  /**
   * Without a foreground service Android kills an app in a pocket, and the walk went on. The dead
   * time of such an outing is time out (bounded by the four hours of an outing nothing witnessed and
   * the day's two paid hours), and the saved choice rules, not the preference the hero may have
   * flipped since.
   */
  it.each([
    [false, 0],
    [true, 120_000],
  ])("an outing begun with gps %s banks %i ms of the downtime as pause", async (gps, banked) => {
    const begin = jest.fn(async () => true);
    useExpeditionStore.setState({ begin });
    await bankLiveSession({
      quest: outing,
      sessionUuid: "0192-pocket",
      gps,
      currentRoundIndex: 0,
      currentExerciseIndex: 0,
    });
    jest.spyOn(Date, "now").mockReturnValue(NOW + 120_000);

    const { result } = await renderHook(() => useSessionRecovery());
    await waitFor(() => expect(result.current.recoverableSession).not.toBeNull());
    await act(async () => {
      await result.current.recoverSession();
    });

    const state = useSessionStore.getState();
    expect(state.gps).toBe(gps);
    expect(state.totalPausedTime).toBe(banked);
    expect((begin.mock.calls as unknown[][]).at(-1)?.[7]).toBe(gps);
  });

  // The snapshot is written as the pause begins: a lunch in the middle of a walk is not walked.
  it("an outing without GPS that died paused banks the downtime as pause", async () => {
    useExpeditionStore.setState({ begin: jest.fn(async () => true) });
    await bankLiveSession({
      quest: outing,
      sessionUuid: "0192-lunch",
      gps: false,
      status: "paused",
      prePauseStatus: "running",
      lastPauseTimestamp: NOW,
      currentRoundIndex: 0,
      currentExerciseIndex: 0,
    });
    jest.spyOn(Date, "now").mockReturnValue(NOW + 90 * 60_000);

    const { result } = await renderHook(() => useSessionRecovery());
    await waitFor(() => expect(result.current.recoverableSession).not.toBeNull());
    expect(result.current.recoverableSession?.elapsedTime).toBe(600);
    await act(async () => {
      await result.current.recoverSession();
    });

    expect(useSessionStore.getState().totalPausedTime).toBe(90 * 60_000);
  });

  // Paused at a crossing, resumed, then killed forty minutes on: the forty minutes were walked.
  it("an outing without GPS resumed before it died counts the downtime as walked", async () => {
    useExpeditionStore.setState({ begin: jest.fn(async () => true) });
    await bankLiveSession({
      quest: outing,
      sessionUuid: "0192-crossing",
      gps: false,
      currentRoundIndex: 0,
      currentExerciseIndex: 0,
    });
    await act(() => {
      useSessionStore.setState({ status: "paused", prePauseStatus: "running" });
    });
    jest.spyOn(Date, "now").mockReturnValue(NOW + 60_000);
    await act(() => {
      useSessionStore.setState({ status: "running", totalPausedTime: 60_000 });
    });
    await waitFor(() => expect(JSON.parse(mockSavedSlot as string).status).toBe("running"));
    jest.spyOn(Date, "now").mockReturnValue(NOW + 41 * 60_000);

    const { result } = await renderHook(() => useSessionRecovery());
    await waitFor(() => expect(result.current.recoverableSession).not.toBeNull());
    await act(async () => {
      await result.current.recoverSession();
    });

    expect(useSessionStore.getState().totalPausedTime).toBe(60_000);
  });

  // One "Resume", not two: the card's tap is the hero's answer, and a walk was never paused.
  it.each([
    ["an outing that was walking", outing, "running", "running", null],
    ["an outing the hero had paused", outing, "paused", "paused", "running"],
    ["a workout", quest, "running", "paused", "running"],
  ] as const)("%s comes back %s -> %s", async (_name, q, savedStatus, back, prePause) => {
    useExpeditionStore.setState({ begin: jest.fn(async () => true) });
    await bankLiveSession({
      quest: q,
      sessionUuid: `0192-back-${savedStatus}-${q.id}`,
      gps: true,
      status: savedStatus,
      prePauseStatus: savedStatus === "paused" ? "running" : null,
      lastPauseTimestamp: savedStatus === "paused" ? NOW : null,
      currentRoundIndex: 0,
      currentExerciseIndex: 0,
    });

    await diePreservingSlot();
    const { result } = await renderHook(() => useSessionRecovery());
    await waitFor(() => expect(result.current.recoverableSession).not.toBeNull());
    await act(async () => {
      await result.current.recoverSession();
    });

    const state = useSessionStore.getState();
    expect(state.status).toBe(back);
    expect(state.prePauseStatus).toBe(prePause);
    // A second kill must still find it: a walk back running writes no pause, and a slot cleared
    // behind the restore left nothing to offer while the sweep took the trace.
    await waitFor(() =>
      expect(JSON.parse(mockSavedSlot ?? "null")?.sessionUuid).toBe(
        `0192-back-${savedStatus}-${q.id}`,
      ),
    );
  });

  // The audit of 20/10: 44 s without a point between the kill and the tap on "Resume".
  it("an interrupted outing measures again at launch, and resuming does not start it twice", async () => {
    const begin = jest.fn(async (..._args: unknown[]) => true);
    const end = jest.fn(async () => undefined);
    useExpeditionStore.setState({ begin, end });
    await bankLiveSession({
      quest: outing,
      sessionUuid: "0192-launch",
      gps: true,
      currentRoundIndex: 0,
      currentExerciseIndex: 0,
    });

    await diePreservingSlot();
    const { result } = await renderHook(() => useSessionRecovery());
    await waitFor(() => expect(result.current.recoverableSession).not.toBeNull());

    // No tap yet, and the receiver is already on the same trace.
    await waitFor(() => expect(begin).toHaveBeenCalledTimes(1));
    expect(begin.mock.calls[0]?.[0]).toBe("0192-launch");

    await act(async () => {
      await result.current.recoverSession();
    });
    expect(begin).toHaveBeenCalledTimes(1);

    // Discarding another one stops what the launch started before it deletes the ground.
    await bankLiveSession({
      quest: outing,
      sessionUuid: "0192-discard",
      gps: true,
      currentRoundIndex: 0,
      currentExerciseIndex: 0,
    });
    await diePreservingSlot();
    const second = await renderHook(() => useSessionRecovery());
    await waitFor(() => expect(begin).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(second.result.current.recoverableSession).not.toBeNull());
    await act(async () => {
      await second.result.current.discardSession();
    });
    expect(end).toHaveBeenCalled();
    expect(deletePoints).toHaveBeenCalledWith("0192-discard");
  });

  // The notification still offers Finish while the card waits, and the idle store refuses it.
  it("the notification's Finish before the card is answered stops the measuring, and the card still concludes", async () => {
    const begin = jest.fn(async (..._args: unknown[]) => true);
    const end = jest.fn(async () => undefined);
    useExpeditionStore.setState({ begin, end });
    await bankLiveSession({
      quest: outing,
      sessionUuid: "0192-early-finish",
      gps: true,
      currentRoundIndex: 0,
      currentExerciseIndex: 0,
    });
    await diePreservingSlot();
    const { result } = await renderHook(() => useSessionRecovery());
    await waitFor(() => expect(begin).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(result.current.recoverableSession).not.toBeNull());

    end.mockClear();
    mockListeners.get("onFinishRequested")?.();
    await waitFor(() => expect(end).toHaveBeenCalledTimes(1));
    expect(mockListeners.has("onFinishRequested")).toBe(false);
    // The walk is not thrown away: the card is still there to conclude it.
    expect(result.current.recoverableSession).not.toBeNull();
    expect(mockSavedSlot).not.toBeNull();

    // Resuming after that measures again, since nothing is any more.
    await act(async () => {
      await result.current.recoverSession();
    });
    expect(begin).toHaveBeenCalledTimes(2);
  });

  it("an outing begun without GPS starts nothing at launch", async () => {
    const begin = jest.fn(async () => true);
    useExpeditionStore.setState({ begin });
    await bankLiveSession({
      quest: outing,
      sessionUuid: "0192-nogps-launch",
      gps: false,
      currentRoundIndex: 0,
      currentExerciseIndex: 0,
    });

    const { result } = await renderHook(() => useSessionRecovery());
    await waitFor(() => expect(result.current.recoverableSession).not.toBeNull());
    await new Promise((r) => setTimeout(r, 20));

    expect(begin).not.toHaveBeenCalled();
  });

  // Phase 0 of the outing display: the walk-run flag and the goal both ride in the snapshot, so a
  // resumed walk-run is still one, and the one door that starts tracking gets them both.
  it("brings a walk-run back as a walk-run, with the goal it started with", async () => {
    const walkRunOuting = {
      ...outing,
      exercises: [{ ...(outing.exercises[0] as object), walkRun: true }],
    } as unknown as Quest;
    const begin = jest.fn(async () => true);
    useExpeditionStore.setState({ begin });
    await bankLiveSession({
      quest: walkRunOuting,
      sessionUuid: "uuid-walk-run",
      goal: { type: "time", seconds: 900 },
    });

    const { result } = await renderHook(() => useSessionRecovery());
    await waitFor(() => expect(result.current.recoverableSession).not.toBeNull());
    await act(async () => {
      await result.current.recoverSession();
    });

    await waitFor(() => expect(begin).toHaveBeenCalled());
    const state = useSessionStore.getState();
    assert(state.quest);
    expect(isWalkRunSession(state.quest, state.goal)).toBe(true);
    expect(begin.mock.calls[0]).toEqual(
      expect.arrayContaining(["uuid-walk-run", { type: "time", seconds: 900 }]),
    );
  });

  /**
   * The bug this pair exists for: the snapshot carried neither the warm-up sequence nor the
   * boss's opening HP, so a recovered warm-up rendered an empty screen and a recovered boss
   * arena had nothing to measure the day's damage against.
   */
  it("brings the warm-up sequence back, not just its index", async () => {
    await bankLiveSession({
      status: "warmup",
      warmupSequence: [
        { exerciseName: "Arm Circles", seconds: 30 },
        { exerciseName: "Leg Swings", seconds: 30 },
      ],
      warmupIndex: 1,
    });

    const { result } = await renderHook(() => useSessionRecovery());
    await waitFor(() => expect(result.current.recoverableSession).not.toBeNull());
    await act(async () => {
      await result.current.recoverSession();
    });

    const state = useSessionStore.getState();
    expect(state.warmupSequence).toHaveLength(2);
    expect(state.warmupIndex).toBe(1);
    expect(state.prePauseStatus).toBe("warmup");
  });

  // Recovered on the wait, a warm-up must come back on the wait: restored as the movement, it
  // would start a clock on a movement the hero had not been shown yet.
  it("brings a warm-up back on the wait it was showing", async () => {
    await bankLiveSession({
      status: "warmup",
      warmupSequence: [
        { exerciseName: "Arm Circles", seconds: 30 },
        { exerciseName: "Leg Swings", seconds: 30 },
      ],
      warmupIndex: 1,
      warmupPrep: true,
    });

    const { result } = await renderHook(() => useSessionRecovery());
    await waitFor(() => expect(result.current.recoverableSession).not.toBeNull());
    await act(async () => {
      await result.current.recoverSession();
    });

    expect(useSessionStore.getState().warmupPrep).toBe(true);
  });

  it("brings back the boss fight, its opening HP and the hits not yet banked", async () => {
    await bankLiveSession({
      bossFight: { id: 3, totalHp: 900, currentHp: 700 } as never,
      bossStartHp: 800,
      pendingDamage: [
        { roundIndex: 0, exerciseId: 1, damage: 60, isCritical: false, muscle: null },
        { roundIndex: 1, exerciseId: 2, damage: 40, isCritical: true, muscle: null },
      ],
    });

    const { result } = await renderHook(() => useSessionRecovery());
    await waitFor(() => expect(result.current.recoverableSession).not.toBeNull());
    await act(async () => {
      await result.current.recoverSession();
    });

    const state = useSessionStore.getState();
    expect(state.bossFight?.id).toBe(3);
    expect(state.bossStartHp).toBe(800);
    // Still owed to the boss — they are written when the session is saved, not before.
    expect(state.pendingDamage).toHaveLength(2);
    expect(state.pendingDamage.reduce((sum, h) => sum + h.damage, 0)).toBe(100);
  });

  it("reports failure when there is nothing to recover", async () => {
    const { result } = await renderHook(() => useSessionRecovery());
    await waitFor(() => expect(result.current.isChecking).toBe(false));

    let recovered: boolean | undefined;
    await act(async () => {
      recovered = await result.current.recoverSession();
    });

    expect(recovered).toBe(false);
  });

  it("discards the offer when the hero declines", async () => {
    await bankLiveSession();

    const { result } = await renderHook(() => useSessionRecovery());
    await waitFor(() => expect(result.current.recoverableSession).not.toBeNull());

    await act(async () => {
      await result.current.discardSession();
    });

    expect(mockSavedSlot).toBeNull();
    expect(result.current.recoverableSession).toBeNull();
  });
});

/**
 * The third door: a walk the OS killed, concluded from Home.
 *
 * The notification's own "Finish" needs a live JS runtime, so the case left over is the one where
 * the process died and the service did not: nothing ever ended the session. The card is what ends
 * it, and the only reason it may is that the walk left a trace saying what it did. That is also
 * why a workout gets neither the offer nor the longer window.
 */
describe("finishing an interrupted outing", () => {
  /** Bank an outing, then come back `awayMs` later with its trace already in the table. */
  async function walkKilledAt(awayMs: number, overrides: Record<string, unknown> = {}) {
    mockPoints = tenMinutesOut();
    await bankLiveSession({
      quest: outing,
      sessionUuid: "0192-walk",
      currentRoundIndex: 0,
      currentExerciseIndex: 0,
      // A minute on the session's own clock, against ten on the trace: the two numbers have to
      // disagree for the assertion below to mean anything.
      startTime: NOW - 60_000,
      ...overrides,
    });
    jest.spyOn(Date, "now").mockReturnValue(NOW + awayMs);

    const { result } = await renderHook(() => useSessionRecovery());
    await waitFor(() => expect(result.current.isChecking).toBe(false));
    return result;
  }

  it("still offers a walk finished last night when the phone is opened in the morning", async () => {
    const result = await walkKilledAt(6 * 60 * 60 * 1000);

    expect(result.current.recoverableSession?.isOuting).toBe(true);
    expect(mockSavedSlot).not.toBeNull();
  });

  it("throws away a workout of the same age, which has only its clock", async () => {
    await bankLiveSession();
    jest.spyOn(Date, "now").mockReturnValue(NOW + 6 * 60 * 60 * 1000);

    const { result } = await renderHook(() => useSessionRecovery());
    await waitFor(() => expect(result.current.isChecking).toBe(false));

    expect(result.current.recoverableSession).toBeNull();
    expect(mockSavedSlot).toBeNull();
  });

  it("does not offer to finish a workout, which has no witness of the hours it missed", async () => {
    await bankLiveSession();

    const { result } = await renderHook(() => useSessionRecovery());
    await waitFor(() => expect(result.current.recoverableSession).not.toBeNull());

    expect(result.current.recoverableSession?.isOuting).toBe(false);

    let finished: boolean | undefined;
    await act(async () => {
      finished = await result.current.finishSession();
    });

    // Refused at the hook too, not only hidden on the card: a workout must never be filed by a
    // path that reads a trace it does not have.
    expect(finished).toBe(false);
    expect(useSessionStore.getState().status).not.toBe("finished");
  });

  /**
   * The whole point of the third door. Recovery banks the downtime as pause, so the session's own
   * clock reads the single minute before the kill; the trace reads the ten minutes that were
   * actually walked. `recordOf` prices a timed outing with `recordedDurationSeconds()`, which
   * reads `sessionClock`, which reads the trace. This asserts that path end to end.
   */
  it("writes the walk with the duration its trace proves, not the one its clock kept", async () => {
    const result = await walkKilledAt(120_000);

    let finished: boolean | undefined;
    await act(async () => {
      finished = await result.current.finishSession();
    });

    expect(finished).toBe(true);
    const state = useSessionStore.getState();
    // Finished, which is the victory view, which is the one writer of a session row.
    expect(state.status).toBe("finished");
    // The walk's own set, landed last. (`bankLiveSession` puts one there to make the subscriber
    // fire, which is how every other case in this file banks a snapshot.)
    const walked = state.results.at(-1);
    expect(walked?.exerciseId).toBe(30);
    expect(walked?.result?.value).toBe(
      credited(tenMinutesOut().reduce(accept, EMPTY))?.elapsedSeconds,
    );
    // What the session's own clock would have said, had anyone asked it.
    expect(walked?.result?.value).not.toBe(60);
    // No target: nobody chose fifteen minutes, so the journal is not told the walk met one.
    expect(walked?.target).toBeUndefined();
    expect(mockSavedSlot).toBeNull();
  });

  it("still throws the walk's ground away when the hero declines instead", async () => {
    const result = await walkKilledAt(120_000);

    await act(async () => {
      await result.current.discardSession();
    });

    expect(deletePoints).toHaveBeenCalledWith("0192-walk");
    expect(mockSavedSlot).toBeNull();
    expect(result.current.recoverableSession).toBeNull();
  });
});

describe("the snapshot's fields, writer to reader", () => {
  // The keys of the 28, in the order the writer lists them: one value away from rest in each.
  const FIELDS = {
    quest: { id: 7, enTitle: "Ash Ridge", rounds: 3, exercises: [{ id: 1, exercise: { id: 1 } }] },
    userLevel: "hard",
    sessionUuid: "0192-fixture",
    adventureRunStepId: 4,
    bossFight: { id: 1, currentHp: 5 },
    bossStartHp: 9,
    pendingDamage: [{ damage: 3 }],
    lastDamageResult: { damage: 3 },
    status: "running",
    prePauseStatus: null,
    warmupSequence: [{ name: "Jacks", seconds: 30 }],
    warmupIndex: 1,
    warmupPrep: true,
    warmupSessionsBefore: 7,
    currentRoundIndex: 1,
    currentExerciseIndex: 0,
    startTime: NOW - 600_000,
    endTime: null,
    totalPausedTime: 5000,
    restTakenSeconds: 44,
    timerStartTimestamp: NOW - 30_000,
    timerDuration: 77,
    results: [],
    lastSetSkipped: true,
    longHoldKept: true,
    firstSideSeconds: 12,
    goal: { type: "distance", metres: 3000 },
    gps: false,
  };
  const KEYS = Object.keys(FIELDS);

  /** Back from the dead after a minute, with the app asked to resume. */
  async function resume() {
    jest.spyOn(Date, "now").mockReturnValue(NOW + 60_000);
    const { result } = await renderHook(() => useSessionRecovery());
    await waitFor(() => expect(result.current.recoverableSession).not.toBeNull());
    await act(async () => {
      await result.current.recoverSession();
    });
    return useSessionStore.getState() as unknown as Record<string, unknown>;
  }

  it("restores a snapshot written by the earlier code, every field as it was saved", async () => {
    // Captured as the writer builds it: these 28 keys in this order, then savedAt.
    mockSavedSlot = JSON.stringify({ ...FIELDS, savedAt: NOW });

    const state = await resume();

    // Always back paused, with the downtime banked and the clock pushed forward by it.
    expect(state.status).toBe("paused");
    expect(state.prePauseStatus).toBe("running");
    expect(state.totalPausedTime).toBe(5000 + 60_000);
    expect(state.timerStartTimestamp).toBe(NOW - 30_000 + 60_000);
    const asSaved = KEYS.filter(
      (k) => !["status", "prePauseStatus", "totalPausedTime", "timerStartTimestamp"].includes(k),
    );
    for (const k of asSaved) expect([k, state[k]]).toEqual([k, FIELDS[k as keyof typeof FIELDS]]);
  });

  it("the writer's own snapshot comes back the same way: nothing it carries is lost", async () => {
    useSessionStore.setState(FIELDS as never);
    await waitFor(() => expect(mockSavedSlot).not.toBeNull());
    expect(Object.keys(JSON.parse(mockSavedSlot as string))).toEqual([...KEYS, "savedAt"]);

    // The process dies: the store is emptied, only the slot is left.
    const slot = mockSavedSlot;
    useSessionStore.setState({
      quest: null,
      status: "idle",
      sessionUuid: null,
      warmupSequence: [],
      goal: null,
      gps: true,
      longHoldKept: false,
      firstSideSeconds: null,
      warmupSessionsBefore: 0,
      pendingDamage: [],
      bossFight: null,
    });
    await new Promise((r) => setTimeout(r, 20));
    mockSavedSlot = slot;

    const state = await resume();
    for (const k of ["quest", "userLevel", "sessionUuid", "bossFight", "warmupSequence", "goal"])
      expect([k, state[k]]).toEqual([k, FIELDS[k as keyof typeof FIELDS]]);
    for (const k of [
      "gps",
      "longHoldKept",
      "firstSideSeconds",
      "warmupSessionsBefore",
      "pendingDamage",
    ])
      expect([k, state[k]]).toEqual([k, FIELDS[k as keyof typeof FIELDS]]);
  });
});
