import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";

import { VictoryView } from "@/components/session/VictoryView";
import type { RoadStep } from "@/db/gps";
import type { Quest } from "@/db/quests";
import type { VillageBuilding } from "@/db/village";
import "@/i18n";
import { DEFAULT_LIVE_VIEW } from "@/src/gps/liveFigures";
import { EMPTY, type OutingGoal } from "@/src/gps/track";
import { useExpeditionStore } from "@/stores/expedition";
import { useSessionStore } from "@/stores/session";
import { useSettingsStore } from "@/stores/settings";
import config from "@/tamagui.config";

/**
 * The victory screen, for a hero who just walked.
 *
 * An outing used to end here on an XP number alone: the distance lived behind the Village tab
 * and the map behind two taps in the Journal. What is checked below is that the three figures
 * come from the tracker the save was paid from rather than from a fresh sum over `gps_points`,
 * that the road line survives a maxed road, and that the door to the map carries the session
 * whose points it is about to draw.
 *
 * Real translations here, unlike `victory-view.test.tsx`: the road line is interpolated copy, and
 * a `t` that hands back its own key cannot tell "12/15 leagues" from "42/null leagues".
 */

const mockPush = jest.fn();
const mockGetVillageBuildings = jest.fn<Promise<VillageBuilding[]>, []>();
const mockRoadStep = jest.fn<Promise<RoadStep | null>, [number]>();

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn() }),
  useIsFocused: () => true,
  usePathname: () => "/session",
}));
// The sheet that types a distance has its own suite; here it is the props the summary hands it.
const mockSheet = jest.fn();
jest.mock("@/components/journal/PastSessionSheet", () => ({
  PastSessionSheet: (props: unknown) => {
    mockSheet(props);
    return null;
  },
}));
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("@/db", () => ({ preferences: {} }));
jest.mock("@/db/gps", () => ({
  ...jest.requireActual("@/db/gps"),
  roadStep: (id: number) => mockRoadStep(id),
}));
// The comparison with the hero's own past is victory-view.test's; here there is none to read.
jest.mock("@/db/journal", () => ({ getQuestStanding: jest.fn().mockResolvedValue(null) }));
jest.mock("@/db/completed", () => ({
  getCompletedSessionById: jest.fn().mockResolvedValue(null),
  updateSessionFeedback: jest.fn(),
  UNTRACED_PAID_SECONDS_PER_DAY: 7200,
}));
jest.mock("@/db/adventures-narrative", () => ({
  getAdventureStepOutroNarrative: jest.fn().mockResolvedValue(null),
}));
const mockCreateQuestFromOuting = jest.fn<Promise<number>, [unknown, number]>();
jest.mock("@/db/quests", () => ({
  createQuestFromOuting: (...args: [unknown, number]) => mockCreateQuestFromOuting(...args),
}));
jest.mock("@/db/preferences", () => ({
  preferences: {
    getSavedSession: jest.fn().mockResolvedValue(null),
    setSavedSession: jest.fn().mockResolvedValue(undefined),
    clearSavedSession: jest.fn().mockResolvedValue(undefined),
    getWarmupEnabled: jest.fn().mockResolvedValue(false),
  },
}));
jest.mock("@/db/village", () => ({
  ...jest.requireActual("@/db/village"),
  getVillageBuildings: () => mockGetVillageBuildings(),
}));
// The next-milestone line reads the village too; this suite is about what the walk reads.
jest.mock("@/components/session/NextMilestone", () => ({ NextMilestone: () => null }));
jest.mock("@/src/i18n/deviceLanguage", () => ({ getDevicePreferredAppLanguage: () => "en" }));
jest.mock("@/hooks/useHaptics", () => ({
  useHaptics: () => ({ success: jest.fn(), selection: jest.fn() }),
}));
jest.mock("@/components/common/Toast", () => ({
  useToast: () => ({ showError: jest.fn(), showSuccess: jest.fn() }),
}));
jest.mock("@/components/session/ProgressionChart", () => ({ ProgressionChart: () => null }));

type StoreState = ReturnType<typeof useSessionStore.getState>;

const saveResult = {
  sessionId: 42,
  xpEarned: 100,
  levelUp: null,
  heroXp: { before: 50, after: 150 },
  villageGrowth: [],
  campaign: null,
  fulfilledOath: null,
  tierUp: null,
  newRecords: [],
  // What "Tonight" ranks: `saveSession` always returns these.
  standing: null,
  newRungs: [],
  newAchievements: [],
  oathBonusXp: 0,
  crestEvents: { secondJoins: null, stageUp: [] },
  crestReveal: null,
};

/** The High Road, at whatever floor a test needs it at. */
const road = (over: Partial<VillageBuilding>): VillageBuilding => ({
  code: "high_road",
  emoji: "🛤️",
  tier: 4,
  level: 2,
  enName: "High Road",
  frName: "Grand Chemin",
  deName: "Grand Chemin",
  esName: "Grand Chemin",
  ruName: "Grand Chemin",
  zhName: "Grand Chemin",
  unlockCondition: "leagues",
  relatedMuscle: null,
  driver: "leagues",
  metricValue: 12,
  nextTarget: 15,
  ...over,
});

const expeditionQuest = {
  id: 1,
  rounds: 1,
  restSeconds: 0,
  enTitle: "The Long Walk",
  frTitle: "La longue marche",
  deTitle: "La longue marche",
  esTitle: "La longue marche",
  ruTitle: "La longue marche",
  zhTitle: "La longue marche",
  enDescription: "Out and back",
  frDescription: "Aller et retour",
  deDescription: "Aller et retour",
  esDescription: "Aller et retour",
  ruDescription: "Aller et retour",
  zhDescription: "Aller et retour",
  imagePath: "assets/placeholder.jpg",
  exercises: [
    {
      exercise: { id: 7, style: "expedition", muscles: ["legs"], secondsPerRep: 1 },
      target: { type: "time", value: 1800 },
    },
  ],
} as unknown as Quest;

const strengthQuest = {
  ...expeditionQuest,
  exercises: [
    // Thirty reps at three seconds: a quest whose own estimate is long enough that the duration
    // the journal keeps is the measured one. A ten-rep set estimates at 30 s, and `sessionClock`
    // caps a workout at twice its estimate — so every session of it would be filed as one minute.
    {
      exercise: { style: "strength", muscles: ["chest"], secondsPerRep: 3 },
      target: { type: "reps", value: 30 },
    },
  ],
} as unknown as Quest;

async function mountVictory({
  quest = expeditionQuest,
  sessionSeconds = 25 * 60,
  goal = null,
  outing = null,
  newRecords = [],
}: {
  quest?: Quest;
  sessionSeconds?: number;
  /** What the hero asked for before setting off. `null` is a free outing, and only that. */
  goal?: OutingGoal | null;
  /** The ground the save priced, as `saveSession` reports it back. */
  outing?: {
    seconds: number;
    effortSeconds: number;
    locomotion: "walk" | "run" | "ride";
    measured: boolean;
    clockSeconds?: number;
    movingSeconds?: number;
    gapSeconds?: number;
  } | null;
  /** The records the save found, as `saveSession` reports them. */
  newRecords?: unknown[];
} = {}) {
  useSessionStore.setState({
    quest,
    goal,
    status: "finished",
    startTime: Date.now() - sessionSeconds * 1000,
    totalPausedTime: 0,
    adventureRunStepId: null,
    bossFight: null,
    results: [],
    sessionUuid: "0192-walk",
    saveSession: (async () => ({
      ...saveResult,
      outing,
      newRecords,
    })) as unknown as StoreState["saveSession"],
    quitSession: jest.fn() as unknown as StoreState["quitSession"],
  } as unknown as Partial<StoreState>);

  await act(async () => {
    await render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 0, left: 0, right: 0, bottom: 0 },
        }}
      >
        <TamaguiProvider config={config} defaultTheme="dark">
          <VictoryView />
        </TamaguiProvider>
      </SafeAreaProvider>,
    );
  });
}

describe("VictoryView, the walk it just celebrated", () => {
  beforeEach(() => {
    mockPush.mockClear();
    mockGetVillageBuildings.mockReset();
    mockGetVillageBuildings.mockResolvedValue([road({})]);
    mockRoadStep.mockReset();
    mockRoadStep.mockResolvedValue({ totalM: 12_500, sessionM: 2500 });
    useSettingsStore.setState({ language: "en", distanceUnit: "metric", outingDisplay: {} });
    // 2.5 km in 25 minutes of moving. Left in the store on purpose: `end()` stops the
    // subscriptions, it never clears the reading `saveSession` was paid from.
    useExpeditionStore.setState({
      track: { ...EMPTY, distanceM: 2500, movingMs: 1_500_000 },
      view: DEFAULT_LIVE_VIEW,
    });
  });

  test("reports the ground, the moving time and the pace the save was paid from", async () => {
    await mountVictory();

    expect(screen.getByTestId("victory-expedition-distance")).toHaveTextContent("2.50 km");
    expect(screen.getByTestId("victory-expedition-moving")).toHaveTextContent("25:00");
    expect(screen.getByTestId("victory-expedition-pace")).toHaveTextContent("10:00 /km");
  });

  // The victory reads the view frozen at the start, the one the panel read, so a ride plus indoor
  // quest (no stored activity) says km/h here whatever the Walk tab says.
  test("the victory reads the frozen view's rate, not the settings", async () => {
    useExpeditionStore.setState({ view: { ...DEFAULT_LIVE_VIEW, rate: "speed" } });

    await mountVictory();

    expect(screen.getByTestId("victory-expedition-pace")).toHaveTextContent("6.0 km/h");
  });

  test("a walk the hero reads in km/h says so on the victory screen", async () => {
    useExpeditionStore.setState({ view: { ...DEFAULT_LIVE_VIEW, rate: "speed" } });

    await mountVictory();

    expect(screen.getByTestId("victory-expedition-pace")).toHaveTextContent("6.0 km/h");
  });

  test("the same walk reads in miles when the hero asked for miles", async () => {
    useSettingsStore.setState({ distanceUnit: "imperial" });
    useExpeditionStore.setState({ track: { ...EMPTY, distanceM: 3218.688, movingMs: 1_500_000 } });

    await mountVictory();

    expect(screen.getByTestId("victory-expedition-distance")).toHaveTextContent("2.00 mi");
    expect(screen.getByTestId("victory-expedition-pace")).toHaveTextContent("12:30 /mi");
  });

  // 455.4 m in 201.6 s live is 455 m in 201 s once saved: the Journal divides the row, so must this.
  test("the pace is the one the saved row gives, not the live floats'", async () => {
    useSettingsStore.setState({ distanceUnit: "imperial" });
    useExpeditionStore.setState({ track: { ...EMPTY, distanceM: 455.4, movingMs: 201_600 } });

    await mountVictory();

    // The live floats read 11:52.
    expect(screen.getByTestId("victory-expedition-pace")).toHaveTextContent("11:51 /mi");
  });

  test("an outing that crosses a threshold shows the place it reached", async () => {
    mockRoadStep.mockResolvedValue({ totalM: 5300, sessionM: 2500 });

    await mountVictory();

    const place = screen.getByTestId("victory-road-place");
    expect(place).toHaveTextContent(/New place/);
    expect(place).toHaveTextContent(/The Forgotten Orchard/);
    expect(place).toHaveTextContent(/They bear fruit all the same\./);
    expect(screen.queryByTestId("victory-expedition-road")).toBeNull();
  });

  test("otherwise the next place and the ground left to it", async () => {
    await mountVictory();

    expect(mockRoadStep).toHaveBeenCalledWith(42);
    expect(screen.queryByTestId("victory-road-place")).toBeNull();
    expect(screen.getByTestId("victory-expedition-road")).toHaveTextContent(
      "Next place: The Bare Hills, 2.50 km to go",
    );
  });

  test("a session that credited no ground says nothing about the road", async () => {
    mockRoadStep.mockResolvedValue(null);

    await mountVictory();

    expect(screen.getByTestId("victory-expedition")).toBeTruthy();
    expect(screen.queryByTestId("victory-expedition-road")).toBeNull();
    expect(screen.queryByTestId("victory-road-place")).toBeNull();
  });

  test("past the last place the building speaks again, without printing null once maxed", async () => {
    mockRoadStep.mockResolvedValue({ totalM: 6_000_000, sessionM: 2500 });
    mockGetVillageBuildings.mockResolvedValue([
      road({ level: 10, metricValue: 6000, nextTarget: null }),
    ]);

    await mountVictory();

    const line = screen.getByTestId("victory-expedition-road");
    expect(line).toHaveTextContent(/High Road · 6000 leagues covered beyond the walls/);
    expect(line).not.toHaveTextContent("null");
  });

  // The map has to be handed the session its points were filed under: `gps_points.sessionId` is
  // the uuid, not the row id, and a recap opened on the wrong one draws someone else's walk.
  test("a longest outing is a line in Tonight, in the unit the hero reads", async () => {
    const record = {
      isNewRecord: true,
      recordType: "longest_outing",
      newValue: 3218.688,
      previousValue: 1200,
      perSide: false,
    };
    useSettingsStore.setState({ distanceUnit: "imperial" });
    await mountVictory({ newRecords: [record] });
    expect(screen.getByText("Longest outing: 2.00 mi")).toBeTruthy();
    expect(screen.queryByText(/3[.,]22 km|3219/)).toBeNull();
  });

  test("the same record reads in kilometres for a metric hero", async () => {
    const record = {
      isNewRecord: true,
      recordType: "longest_outing",
      newValue: 3218.688,
      previousValue: null,
      perSide: false,
    };
    await mountVictory({ newRecords: [record] });
    expect(screen.getByText("Longest outing: 3.22 km")).toBeTruthy();
  });

  test("the door to the map carries the session the points were filed under", async () => {
    await mountVictory();

    await fireEvent.press(screen.getByTestId("victory-expedition-recap"));

    expect(mockPush).toHaveBeenCalledWith("/recap?session=0192-walk");
  });

  /**
   * The screen must show the duration the journal is about to keep. `sessionClock` clamps a walk
   * to its moving time plus twenty minutes of red lights, so twelve minutes of walking with forty
   * minutes of stops is 32 min in the journal — and this screen said 52, one tap earlier.
   */
  test("reports the duration that gets recorded, not the wall clock", async () => {
    // `startedAt` is what makes this a witnessed run: without it the reducer has no opinion and
    // the clock decides, which is the workout path and a different rule. `lastAt` is the other
    // end of the same witness — an outing is timed by its trace, first fix to last, because the
    // session's own clock cannot answer for the stretch a killed process was not there for.
    const setOff = Date.now() - 52 * 60_000;
    useExpeditionStore.setState({
      track: {
        ...EMPTY,
        startedAt: setOff,
        lastAt: setOff + 52 * 60_000,
        distanceM: 1500,
        movingMs: 720_000,
      },
    });

    await mountVictory({ sessionSeconds: 52 * 60 });

    expect(screen.getByTestId("victory-stat-row")).toHaveTextContent(/32:00/);
    expect(screen.queryByText("52:00")).toBeNull();
  });

  test("says how much of the total was moving once the two differ (D-58)", async () => {
    const setOff = Date.now() - 52 * 60_000;
    useExpeditionStore.setState({
      track: {
        ...EMPTY,
        startedAt: setOff,
        lastAt: setOff + 52 * 60_000,
        distanceM: 1500,
        movingMs: 720_000,
      },
    });

    await mountVictory({
      sessionSeconds: 52 * 60,
      outing: {
        seconds: 720,
        effortSeconds: 720,
        locomotion: "walk",
        measured: true,
        movingSeconds: 720,
        gapSeconds: 0,
      },
    });

    expect(screen.getByTestId("victory-stat-row")).toHaveTextContent(/of which 12:00 moving/);
  });

  /**
   * The rate, said out loud. A hero who walks an hour and reads "+300" has no way to know why,
   * and the research this app's progression is built on is explicit that a reward read as
   * controlling erodes the motivation a reward read as informative builds. So the conversion is
   * on screen: this much moving, counted as this much effort.
   */
  test("says what the walk was counted as, not just what it paid", async () => {
    // Same clock as the "of which" line of the time card: 97 s read "2 min" here and "1:37" there.
    await mountVictory({
      outing: {
        seconds: 3600,
        effortSeconds: 900,
        locomotion: "walk",
        measured: true,
        movingSeconds: 3600,
        gapSeconds: 0,
      },
    });

    expect(screen.getByTestId("victory-stat-row")).toHaveTextContent(
      /60:00 moving · counted as 15 min of effort/,
    );
    expect(screen.queryByTestId("victory-gap-paid")).toBeNull();
  });

  test("a walk through a building says the silence apart from the moving time (R-02)", async () => {
    await mountVictory({
      sessionSeconds: 20 * 60,
      outing: {
        seconds: 1200,
        effortSeconds: 300,
        locomotion: "walk",
        measured: true,
        movingSeconds: 300,
        gapSeconds: 900,
      },
    });

    const row = screen.getByTestId("victory-stat-row");
    expect(row).toHaveTextContent(/of which 5:00 moving/);
    expect(row).toHaveTextContent(/and 15:00 without signal, counted as unmeasured time/);
    expect(row).toHaveTextContent(/5:00 moving · counted as 5 min of effort/);
  });

  test("an outing nothing measured says clock time, never moving time", async () => {
    await mountVictory({
      outing: {
        seconds: 141,
        effortSeconds: 60,
        locomotion: "walk",
        measured: false,
        clockSeconds: 141,
      },
    });

    expect(screen.getByTestId("victory-stat-row")).toHaveTextContent(
      /2:21 on the clock · counted as 1 min of effort/,
    );
    expect(screen.queryByText(/moving · counted/)).toBeNull();
  });

  test("an outing past the daily allowance prints the real clock, the effort keeps the cap", async () => {
    await mountVictory({
      outing: {
        seconds: 7200,
        effortSeconds: 1800,
        locomotion: "walk",
        measured: false,
        clockSeconds: 4 * 3600,
      },
    });

    expect(screen.getByTestId("victory-stat-row")).toHaveTextContent(
      /240:00 on the clock · counted as 30 min of effort/,
    );
  });

  test("a day whose unmeasured allowance is spent says so, in place of a bare +0 XP", async () => {
    await mountVictory({
      outing: {
        seconds: 0,
        effortSeconds: 0,
        locomotion: "walk",
        measured: false,
        clockSeconds: 3600,
      },
    });

    expect(screen.getByTestId("victory-stat-row")).toHaveTextContent(
      /Your 2 h of unmeasured time today are already counted\./,
    );
    expect(screen.queryByText(/on the clock/)).toBeNull();
  });

  test("a workout is not told what it was counted as - it was counted as itself", async () => {
    await mountVictory({ quest: strengthQuest });

    expect(screen.queryByText(/counted as/)).toBeNull();
  });

  test("a quest that never left the walls says nothing about ground or pace", async () => {
    await mountVictory({ quest: strengthQuest });

    expect(screen.queryByTestId("victory-expedition")).toBeNull();
    expect(mockGetVillageBuildings).not.toHaveBeenCalled();
  });

  // Nothing floats over this screen any more (the villager is a line in the banner). The summary
  // is still worth reading first: it renders before the stat tiles.
  test("renders above the stat tiles, in view without scrolling past them", async () => {
    await mountVictory();

    const tree = JSON.stringify(screen.toJSON());
    const summaryIndex = tree.indexOf('"victory-expedition"');
    const statRowIndex = tree.indexOf('"victory-stat-row"');

    expect(summaryIndex).toBeGreaterThan(-1);
    expect(statRowIndex).toBeGreaterThan(-1);
    expect(summaryIndex).toBeLessThan(statRowIndex);
  });
});

/**
 * The too-short prompt used to say "You were out for 95 seconds" to every quest — expedition
 * copy, a raw second count, and a gendered French verb the rest of the app avoids.
 */
describe("VictoryView, the session too short to be one", () => {
  beforeEach(() => {
    mockGetVillageBuildings.mockReset();
    mockGetVillageBuildings.mockResolvedValue([road({})]);
    useSettingsStore.setState({ language: "en", distanceUnit: "metric" });
  });

  test("tells the hero how long they trained, not how many seconds elapsed", async () => {
    await mountVictory({ quest: strengthQuest, sessionSeconds: 115 });

    expect(screen.getByText(/You trained for 1 min 55s\./)).toBeTruthy();
    expect(screen.queryByText(/115 seconds/)).toBeNull();
  });
});

/**
 * The bridge (docs/designs/outing-doors.md, T17, and rule 8 of the audit).
 *
 * The hero who walked for thirty-two minutes without asking for anything is offered that walk
 * again, as a quest. Three of the four tests below are negative: the offer must not appear after
 * a workout, must not appear after an outing that already had a goal, and must not file twice.
 * A rule that only says "yes" to one case is a rule nothing keeps honest.
 */
describe("VictoryView, the bridge from a free outing to a quest", () => {
  beforeEach(() => {
    mockCreateQuestFromOuting.mockReset();
    mockCreateQuestFromOuting.mockResolvedValue(99);
    mockGetVillageBuildings.mockReset();
    mockGetVillageBuildings.mockResolvedValue([road({})]);
    useSettingsStore.setState({ language: "en", distanceUnit: "metric" });
    useExpeditionStore.setState({ track: { ...EMPTY, distanceM: 2500, movingMs: 1_500_000 } });
  });

  test("a quest that never left the walls is not offered as an outing", async () => {
    await mountVictory({ quest: strengthQuest });

    expect(screen.queryByTestId("victory-make-quest")).toBeNull();
  });

  test("an outing the hero had already set a goal for is not offered again", async () => {
    await mountVictory({ goal: { type: "time", seconds: 1800 } });

    expect(screen.queryByTestId("victory-make-quest")).toBeNull();
  });

  test("a free outing is filed with the duration it measured, and says so on the spot", async () => {
    await mountVictory();

    await fireEvent.press(screen.getByTestId("victory-make-quest"));

    expect(mockCreateQuestFromOuting).toHaveBeenCalledTimes(1);
    const [filedQuest, seconds] = mockCreateQuestFromOuting.mock.calls[0] ?? [];
    expect(filedQuest).toMatchObject({ id: 1, enTitle: "The Long Walk" });
    // The measured duration, to the second the clock happened to land on.
    expect(seconds).toBeGreaterThanOrEqual(25 * 60 - 2);
    expect(seconds).toBeLessThanOrEqual(25 * 60);

    // It says it is done, and it stays where the hero is: no navigation away from the recap.
    expect(screen.getByTestId("victory-made-quest")).toBeTruthy();
    expect(screen.queryByTestId("victory-make-quest")).toBeNull();
    expect(mockPush).not.toHaveBeenCalled();
  });

  test("a double tap files one quest, not two", async () => {
    await mountVictory();

    const button = screen.getByTestId("victory-make-quest");
    // Both taps in one act, unawaited between: a hero's second tap lands before the first one's
    // promise has come back, which is exactly the frame the guard exists for.
    await act(async () => {
      await Promise.all([fireEvent.press(button), fireEvent.press(button)]);
    });

    expect(mockCreateQuestFromOuting).toHaveBeenCalledTimes(1);
  });
});

describe("VictoryView, an outing without GPS", () => {
  beforeEach(() => {
    mockPush.mockClear();
    mockSheet.mockClear();
    mockGetVillageBuildings.mockReset();
    mockGetVillageBuildings.mockResolvedValue([road({})]);
    useSettingsStore.setState({ language: "en", distanceUnit: "metric", outingDisplay: {} });
    useExpeditionStore.setState({ track: EMPTY, view: DEFAULT_LIVE_VIEW });
  });

  afterEach(() => {
    useSessionStore.setState({ gps: true });
  });

  async function mountWithoutGps() {
    await mountVictory({ sessionSeconds: 42 * 60 });
    await act(() => {
      useSessionStore.setState({ gps: false });
    });
  }

  test("shows the duration alone: no distance of zero, no pace, no map, no road", async () => {
    await mountWithoutGps();
    expect(screen.getByTestId("victory-expedition-duration")).toBeTruthy();
    expect(screen.getByText("42 min")).toBeTruthy();
    for (const gone of [
      "victory-expedition-distance",
      "victory-expedition-moving",
      "victory-expedition-pace",
      "victory-expedition-recap",
      "victory-expedition-road",
    ]) {
      expect(screen.queryByTestId(gone)).toBeNull();
    }
    expect(screen.queryByText(/0 m\b/)).toBeNull();
  });

  test("offers the distance as an outline button, and Continue stays the one primary", async () => {
    await mountWithoutGps();
    expect(screen.getByTestId("victory-add-distance")).toBeTruthy();
    expect(screen.getByText("Add the distance")).toBeTruthy();
    expect(screen.getAllByText("Continue")).toHaveLength(1);
  });

  test("the button opens the sheet in distance mode on the saved session", async () => {
    await mountWithoutGps();
    await fireEvent.press(screen.getByTestId("victory-add-distance"));
    const props = mockSheet.mock.calls.at(-1)?.[0] as {
      open: boolean;
      mode: string;
      target: { id: number; kind: string; distanceM: number | null };
    };
    expect(props).toMatchObject({ open: true, mode: "distance" });
    expect(props.target).toMatchObject({ id: 42, kind: "walk", distanceM: null });
  });

  test("once typed, the distance appears with the mark, the button goes, and the road is read again", async () => {
    await mountWithoutGps();
    await fireEvent.press(screen.getByTestId("victory-add-distance"));
    const props = mockSheet.mock.calls.at(-1)?.[0] as {
      onSaved: (result: unknown, metres: number | null) => void;
    };
    mockRoadStep.mockResolvedValue({ totalM: 3800, sessionM: 3800 });
    await act(() => {
      props.onSaved({ ok: true }, 3800);
    });
    expect(screen.getByText("3.80 km")).toBeTruthy();
    expect(screen.getByText("distance typed by hand")).toBeTruthy();
    expect(screen.queryByTestId("victory-add-distance")).toBeNull();
    expect(await screen.findByTestId("victory-road-place")).toHaveTextContent(/Blackbird Hedge/);
  });

  test("the rule is one tap away", async () => {
    await mountWithoutGps();
    await fireEvent.press(screen.getByTestId("victory-no-gps-rule-link"));
    expect(screen.getByTestId("victory-no-gps-rule").props.children).toMatch(
      /Without GPS, your outing counts by time/,
    );
  });
});
