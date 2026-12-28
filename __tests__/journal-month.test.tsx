import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { TamaguiProvider } from "tamagui";

import { Charts } from "@/components/journal/stats/Charts";
import { SummaryView } from "@/components/journal/stats/SummaryView";
import type { JournalStats } from "@/components/journal/stats/useJournalStats";
import "@/i18n";
import config from "@/tamagui.config";

// The month in pictures, against the one before, and the charts folded away.

const mockPush = jest.fn();
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: (...a: unknown[]) => mockPush(...a) }),
  useFocusEffect: (effect: () => undefined | (() => void)) =>
    require("react").useEffect(effect, [effect]),
}));
const mockDays = jest.fn();
jest.mock("@/db/journal", () => ({
  ...jest.requireActual("@/db/journal"),
  getActivityDays: (...a: unknown[]) => mockDays(...a),
}));
const mockBalance = jest.fn();
jest.mock("@/db/muscleBalance", () => ({
  ...jest.requireActual("@/db/muscleBalance"),
  getMuscleBalance: (...a: unknown[]) => mockBalance(...a),
  getPatternBalance: async () => null,
}));
jest.mock("expo-localization", () => ({
  getLocales: () => [{ languageCode: "en", languageTag: "en-US" }],
}));

const figures = (quests: number, reps: number) => ({
  quests,
  outings: 0,
  handOutings: 0,
  reps,
  questSeconds: 1800,
});

/** October 2026, `day` of the month, with a quest on the 2nd and one written down the 1st. */
function stats(day: number, over: Partial<Record<keyof JournalStats, unknown>> = {}): JournalStats {
  return {
    now: new Date(2026, 9, day, 12),
    isFirstDay: false,
    comeback: null,
    progress: { gains: [], firsts: [] },
    lightWeek: false,
    wall: [],
    flame: { current: 4, dormant: 0, best: 9, inWindow: 2, quota: 2, litDays: 20 },
    flameSpan: null,
    handInWindow: 0,
    week: Array(7).fill(false),
    armour: [],
    calendar: new Map([
      [
        "2026-10-01",
        { sessionId: 3, quest: null, quests: 0, outings: 0, handOutings: 0, byHand: true },
      ],
      [
        "2026-10-02",
        {
          sessionId: 7,
          quest: { imagePath: null, title: { en: "Chop wood", fr: "" } },
          quests: 1,
          outings: 1,
          handOutings: 0,
          byHand: false,
        },
      ],
    ]),
    month: {
      current: figures(2, 40),
      previous: figures(3, 60),
      previousFrom: new Date(2026, 8, 1),
      days: day,
    },
    repsBySession: [{ at: new Date(2026, 9, 2), reps: 40 }],
    weeks: [{ family: "push", sets: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 6] }],
    firstSessionAt: new Date(2026, 2, 1),
    level: { level: 2, currentLevelXp: 0, xpToNextLevel: 100, xpProgress: 0, title: {} },
    shelf: { unlocked: 1, total: 4, next: null },
    bosses: 0,
    practice: [did(null, 2)],
    runs: [],
    cooperTests: [],
    canTest: false,
    chronicle: null,
    monthPicture: null,
    ...over,
  } as unknown as JournalStats;
}

const mount = async (value: JournalStats) =>
  await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <SummaryView stats={value} />
    </TamaguiProvider>,
  );

const mountCharts = async (value: JournalStats) =>
  await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <Charts stats={value} onSeeAll={mockSee} />
    </TamaguiProvider>,
  );

/** One row of the history. Measured unless it has no ground. */
const did = (outing: "run" | "walk" | "ride" | null, day: number, metres = 3000) => ({
  performedAt: new Date(2026, 9, day),
  outing,
  metres: outing ? metres : 0,
  seconds: 900,
  measured:
    outing && metres > 0
      ? { uuid: `${outing}${day}`, performedAt: new Date(2026, 9, day), metres, movingSeconds: 900 }
      : null,
});

const mockSee = jest.fn();
beforeEach(() => {
  jest.clearAllMocks();
  mockDays.mockResolvedValue(new Map());
  mockBalance.mockResolvedValue({
    totalVolume: 10,
    totalSessions: 3,
    muscles: [{ muscle: "chest", volume: 10, percentage: 100 }],
    weakAreas: [],
    unclassifiedResults: 0,
  });
});

test("a day says what it held and opens it", async () => {
  await mount(stats(18));
  const day = screen.getByTestId("journal-day-2026-10-02");
  expect(day.props.accessibilityLabel).toBe("October 2, Chop wood, outing");
  await fireEvent.press(day);
  expect(mockPush).toHaveBeenCalledWith("/journal/7");
  expect(screen.getByTestId("journal-day-2026-10-01").props.accessibilityLabel).toBe(
    "October 1, typed by hand",
  );
  await fireEvent.press(screen.getByTestId("journal-day-2026-10-05"));
  expect(mockPush).toHaveBeenCalledTimes(1);
});

test("no curve on the 3rd, one on the 4th", async () => {
  await mount(stats(3));
  expect(screen.getByTestId("journal-compare")).toBeTruthy();
  expect(screen.queryByTestId("journal-compare-curve")).toBeNull();
  await mount(stats(4));
  expect(screen.getByTestId("journal-compare-curve")).toBeTruthy();
});

test("nothing to set against an empty month", async () => {
  const value = stats(18);
  await mount({ ...value, month: { ...value.month, previous: figures(0, 0) as never } });
  expect(screen.queryByTestId("journal-compare")).toBeNull();
});

test("after a break: the last four weeks, no comparison, and the charts still at the foot", async () => {
  await mount(stats(18, { comeback: { sessions: 5, outings: 0, imagePath: null } }));
  // Four weeks ending with this one: from Monday the 21st of September to Sunday the 18th.
  expect(screen.getByTestId("journal-day-2026-09-21")).toBeTruthy();
  expect(screen.queryByTestId("journal-day-2026-09-20")).toBeNull();
  expect(screen.queryByTestId("journal-compare")).toBeNull();
});

test("with nothing done yet, the charts say what fills them", async () => {
  await mountCharts(stats(18, { isFirstDay: true, practice: [], repsBySession: [] }));
  expect(screen.getByTestId("journal-charts-empty")).toBeTruthy();
});

test("from the first session, every chart is there without a tap", async () => {
  await mountCharts(stats(18));
  expect(screen.getByTestId("journal-practice-total")).toHaveTextContent("15 min1 session");
  expect(screen.getByTestId("journal-weeks")).toBeTruthy();
  expect(await screen.findByTestId("journal-shares")).toBeTruthy();
  // No month before the first session.
  expect(screen.queryByTestId("journal-reps-bar-1")).toBeNull();
  await fireEvent.press(screen.getByTestId("journal-reps-bar-9"));
  expect(screen.getByTestId("journal-reps-read")).toHaveTextContent("October 2026: 40 reps");
  // One practice: nothing to choose from.
  expect(screen.queryByTestId("journal-charts-session")).toBeNull();
});

test.each([
  ["run", "9.00 km3 outings · 45 min · 5:00 /km", "Pace of each outing"],
  ["walk", "9.00 km3 outings · 45 min · 5:00 /km", "Pace of each outing"],
  ["ride", "9.00 km3 outings · 45 min · 12.0 km/h", "Speed of each outing"],
] as const)("a hero who only does one thing reads it: %s", async (kind, year, curve) => {
  const practice = [9, 5, 2].map((day) => did(kind, day));
  await mountCharts(stats(18, { practice, repsBySession: [] }));
  expect(screen.getByTestId("journal-practice-total")).toHaveTextContent(year);
  expect(screen.getByText(curve)).toBeTruthy();
  expect(screen.queryByTestId("journal-shares")).toBeNull();
  await fireEvent.press(screen.getByTestId("journal-practice-all"));
  expect(mockSee).toHaveBeenCalledWith(kind);
});

test("a walker without GPS reads their time", async () => {
  await mountCharts(stats(18, { practice: [did("walk", 5, 0), did("walk", 2, 0)] }));
  expect(screen.getByTestId("journal-practice-total")).toHaveTextContent("30 min2 outings");
  expect(screen.getByTestId("journal-practice-bar")).toHaveTextContent("Oct30 min2 outings");
  expect(screen.queryByTestId("journal-paces")).toBeNull();
});

test("two practices: the charts open on the main one, the other is a tap away", async () => {
  const practice = [did(null, 9), did("ride", 5), did("ride", 2)];
  await mountCharts(stats(18, { practice }));
  expect(screen.getByTestId("journal-practice-total")).toHaveTextContent(/2 outings/);
  await fireEvent.press(screen.getByTestId("journal-charts-session"));
  expect(screen.getByTestId("journal-practice-total")).toHaveTextContent(/1 session/);
  expect(screen.getByTestId("journal-reps")).toBeTruthy();
  expect(screen.queryByTestId("journal-charts-run")).toBeNull();
});

test("the balance page is a tile at the foot", async () => {
  await mount(stats(18));
  await fireEvent.press(screen.getByTestId("journal-work-link"));
  expect(mockPush).toHaveBeenCalledWith("/journal/balance");
});

test("a hero who never logged a rep has no door to the muscles", async () => {
  await mount(stats(18, { practice: [did("walk", 2)], repsBySession: [] }));
  expect(screen.queryByTestId("journal-work-link")).toBeNull();
});

test("a beginner's two weeks count what they show", async () => {
  await mount(stats(12));
  expect(screen.getByTestId("journal-calendar-count")).toHaveTextContent("2 sessions");
  const first = {
    exercise: { id: 3, enName: "Squat", imagePath: "" },
    unit: "reps",
    perSide: false,
    from: 5,
    to: 5,
  };
  await mount(stats(8, { progress: { gains: [], firsts: [first] } }));
  expect(screen.getByText("Two weeks")).toBeTruthy();
  expect(screen.getByTestId("journal-calendar-count")).toHaveTextContent("1 session · 1 outing");
});

test("after more than four weeks away: no empty grid, and the months before are a tap away", async () => {
  const comeback = { sessions: 5, outings: 0, imagePath: null };
  await mount(stats(18, { comeback, calendar: new Map() }));
  expect(screen.queryByTestId("journal-day-2026-10-18")).toBeNull();
  await fireEvent.press(screen.getByTestId("journal-calendar-back"));
  expect(screen.getByTestId("journal-day-2026-10-18")).toBeTruthy();
});

test("on the 31st of March, the mark is February's last day", async () => {
  const value = stats(18);
  await mountCharts({
    ...value,
    now: new Date(2026, 2, 31, 12),
    month: { ...value.month, previousFrom: new Date(2026, 1, 1), days: 31 },
    repsBySession: [{ at: new Date(2026, 2, 2), reps: 40 }],
  });
  expect(screen.getByText("Feb up to day 28: 60")).toBeTruthy();
});

test("the calendar goes back month by month to the first session, and forward to today", async () => {
  const august = {
    sessionId: 4,
    quest: null,
    quests: 1,
    outings: 2,
    handOutings: 0,
    byHand: false,
  };
  mockDays.mockResolvedValue(new Map([["2026-08-05", august]]));
  await mount(stats(18, { firstSessionAt: new Date(2026, 7, 5) }));
  expect(screen.queryByTestId("journal-calendar-next")).toBeNull();

  await fireEvent.press(screen.getByTestId("journal-calendar-back"));
  await fireEvent.press(screen.getByTestId("journal-calendar-back"));
  expect(screen.getByText("August")).toBeTruthy();
  // The month's last instant, not the first of the next.
  const [from, to] = mockDays.mock.calls.at(-1) as [Date, Date];
  expect([from.getMonth(), from.getDate(), to.getMonth(), to.getDate()]).toEqual([7, 1, 7, 31]);
  await waitFor(() =>
    expect(screen.getByTestId("journal-calendar-count")).toHaveTextContent("1 session · 2 outings"),
  );
  await fireEvent.press(screen.getByTestId("journal-day-2026-08-05"));
  expect(mockPush).toHaveBeenCalledWith("/journal/4");
  // The first session's month: nothing before it.
  expect(screen.queryByTestId("journal-calendar-back")).toBeNull();

  await fireEvent.press(screen.getByTestId("journal-calendar-next"));
  await fireEvent.press(screen.getByTestId("journal-calendar-next"));
  expect(screen.getByTestId("journal-calendar-count")).toHaveTextContent("2 sessions");
  expect(screen.queryByTestId("journal-calendar-next")).toBeNull();
});

test("a month still being read counts nothing", async () => {
  mockDays.mockReturnValue(new Promise(() => undefined));
  await mount(stats(18));
  await fireEvent.press(screen.getByTestId("journal-calendar-back"));
  expect(screen.queryByTestId("journal-calendar-count")).toBeNull();
});

test("the stats open since the start, and one choice sets every card to a year", async () => {
  const last = { ...did(null, 2), performedAt: new Date(2025, 5, 2) };
  await mountCharts(
    stats(18, {
      firstSessionAt: new Date(2025, 4, 2),
      practice: [did(null, 2), did("run", 1), last],
      repsBySession: [
        { at: new Date(2025, 5, 2), reps: 70 },
        { at: new Date(2026, 9, 2), reps: 40 },
      ],
    }),
  );
  expect(screen.getByTestId("journal-practice-total")).toHaveTextContent(/2 sessions/);
  await fireEvent.press(screen.getByTestId("journal-reps-bar-2025"));
  expect(screen.getByTestId("journal-reps-read")).toHaveTextContent("2025: 70 reps");
  // Last month's mark is a month's: none beside years.
  expect(screen.queryByText("Sep up to day 18: 60")).toBeNull();

  await fireEvent.press(screen.getByTestId("journal-period-2025"));
  expect(screen.getByTestId("journal-practice-total")).toHaveTextContent(/1 session/);
  expect(screen.getByTestId("journal-reps-read")).toHaveTextContent("Tap a bar");
  expect(screen.queryByTestId("journal-reps-bar-3")).toBeNull();
  await fireEvent.press(screen.getByTestId("journal-reps-bar-5"));
  expect(screen.getByTestId("journal-reps-read")).toHaveTextContent("June 2025: 70 reps");
  // The year is over: every month to December, and no mark of the running month.
  expect(screen.getByTestId("journal-reps-bar-11")).toBeTruthy();
  expect(screen.queryByText("Sep up to day 18: 60")).toBeNull();

  await fireEvent.press(screen.getByTestId("journal-period-2026"));
  expect(screen.getByText("Sep up to day 18: 60")).toBeTruthy();

  // Running holds one year: nothing to choose, and a year it lacks is not kept.
  await fireEvent.press(screen.getByTestId("journal-period-2025"));
  await fireEvent.press(screen.getByTestId("journal-charts-run"));
  expect(screen.queryByTestId("journal-period-all")).toBeNull();
  expect(screen.getByTestId("journal-practice-total")).toHaveTextContent(/1 outing/);
});
