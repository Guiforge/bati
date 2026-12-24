import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { TamaguiProvider } from "tamagui";
import { CooperLine } from "@/components/journal/CooperLine";
import { PracticeCard } from "@/components/journal/stats/PracticeCard";
import type { JournalStats } from "@/components/journal/stats/useJournalStats";
import "@/i18n";
import config from "@/tamagui.config";

// The Journal's running block: nothing said before it is read, the test never launched past its
// warning, and a run counted only when the hero says so.

const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush }),
  useFocusEffect: (effect: () => undefined | (() => void)) =>
    require("react").useEffect(effect, [effect]),
}));
jest.mock("expo-localization", () => ({
  getLocales: () => [{ languageCode: "en", languageTag: "en-US" }],
}));
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));

const mockGps = jest.fn();
jest.mock("@/db/preferences", () => ({
  ...jest.requireActual("@/db/preferences"),
  preferences: { getOutingGps: () => mockGps() },
}));
const mockFill = jest.fn();
const mockPrepare = jest.fn();
const mockRead = jest.fn();
const mockSet = jest.fn();
const mockSee = jest.fn();
jest.mock("@/db/runs", () => ({
  ...jest.requireActual("@/db/runs"),
  fillRunBests: (...a: unknown[]) => mockFill(...a),
  prepareCooperRun: () => mockPrepare(),
  readCooperCandidate: (...a: unknown[]) => mockRead(...a),
  setCooperTest: (...a: unknown[]) => mockSet(...a),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockFill.mockReturnValue(new Promise(() => undefined));
  mockPrepare.mockResolvedValue(7);
  mockGps.mockResolvedValue(true);
  mockSet.mockResolvedValue(undefined);
});

const at = new Date(2026, 9, 3, 12);
const stats = (over: Partial<JournalStats> = {}) => {
  const runs = over.runs ?? [{ uuid: "a", performedAt: at, metres: 3000, movingSeconds: 900 }];
  return {
    now: new Date(2026, 9, 20),
    runs,
    practice: runs.map((run) => ({
      performedAt: run.performedAt,
      outing: "run",
      metres: run.metres,
      seconds: run.movingSeconds,
      measured: run,
    })),
    cooperTests: [],
    canTest: false,
    ...over,
  } as JournalStats;
};

const wrap = (ui: React.ReactElement) =>
  render(
    <TamaguiProvider config={config} defaultTheme="dark">
      {ui}
    </TamaguiProvider>,
  );

test("pace by month shows at once, best times only once they are read", async () => {
  await wrap(<PracticeCard kind="run" year={2026} onSeeAll={mockSee} stats={stats()} />);
  expect(screen.getByTestId("journal-practice-bar")).toHaveTextContent(/5:00 \/km/);
  expect(screen.queryByTestId("journal-best-1")).toBeNull();
});

test("the best times read are shown, only the distances reached", async () => {
  mockFill.mockResolvedValue({ a: { times: [292, null, null], twelve: null } });
  await wrap(<PracticeCard kind="run" year={2026} onSeeAll={mockSee} stats={stats()} />);
  await waitFor(() => expect(screen.getByText("4:52")).toBeTruthy());
  expect(screen.queryByTestId("journal-best-5")).toBeNull();
  expect(screen.queryByTestId("journal-vo2-floor")).toBeNull();
});

test("ordinary runs give a VO2max floor for the year, until a test stands", async () => {
  mockFill.mockResolvedValue({ a: { times: [292, null, null], twelve: 2400 } });
  const view = await wrap(
    <PracticeCard kind="run" year={2026} onSeeAll={mockSee} stats={stats()} />,
  );
  await waitFor(() => expect(screen.getByText("42")).toBeTruthy());
  expect(screen.getByText(/best 12 minutes of 2026/)).toBeTruthy();
  await view.unmount();

  await wrap(
    <PracticeCard
      kind="run"
      year={2026}
      onSeeAll={mockSee}
      stats={stats({ cooperTests: [{ uuid: "a", metres: 2500 }] })}
    />,
  );
  await waitFor(() => expect(screen.getByText("4:52")).toBeTruthy());
  expect(screen.queryByTestId("journal-vo2-floor")).toBeNull();
});

test("the year opens on its figures, and three runs draw the pace", async () => {
  const run = (uuid: string, day: number, movingSeconds: number) => ({
    uuid,
    performedAt: new Date(2026, 8, day),
    metres: 3000,
    movingSeconds,
  });
  const three = [run("c", 20, 810), run("b", 10, 900), run("a", 1, 990)];
  await wrap(
    <PracticeCard kind="run" year={2026} onSeeAll={mockSee} stats={stats({ runs: three })} />,
  );
  expect(screen.getByTestId("journal-practice-total")).toHaveTextContent(
    "9.00 km3 outings · 45 min · 5:00 /km",
  );
  expect(screen.getByTestId("journal-paces")).toHaveProp(
    "accessibilityLabel",
    "Pace of each outing. 5:30 /km → 4:30 /km",
  );
  expect(screen.getByText("Quickest: 4:30 /km")).toBeTruthy();
});

test("no door for a hero it is not proposed to", async () => {
  await wrap(<PracticeCard kind="run" year={2026} onSeeAll={mockSee} stats={stats()} />);
  expect(screen.queryByTestId("journal-cooper-door")).toBeNull();
});

test("the warning comes before anything is launched", async () => {
  await wrap(
    <PracticeCard kind="run" year={2026} onSeeAll={mockSee} stats={stats({ canTest: true })} />,
  );
  await fireEvent.press(screen.getByTestId("journal-cooper-door"));
  expect(screen.getByText(/see a doctor first/)).toBeTruthy();
  expect(screen.getByText(/until “Goal met”/)).toBeTruthy();
  expect(screen.getByText(/replaces your run's goal/)).toBeTruthy();
  // The GPS is on: nothing to say about it.
  expect(screen.queryByText(/turns on GPS/)).toBeNull();
  expect(mockPrepare).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId("journal-cooper-start"));
  await waitFor(() =>
    expect(mockPush).toHaveBeenCalledWith("/quests/7?from=journal", { withAnchor: true }),
  );
});

test("the door says it turns the GPS on, before the button, when it is off", async () => {
  mockGps.mockResolvedValue(false);
  await wrap(
    <PracticeCard kind="run" year={2026} onSeeAll={mockSee} stats={stats({ canTest: true })} />,
  );
  await fireEvent.press(screen.getByTestId("journal-cooper-door"));
  expect(screen.getByText(/turns on GPS/)).toBeTruthy();
});

test("with a test on record, only the door shows until it is tapped", async () => {
  await wrap(
    <PracticeCard
      kind="run"
      year={2026}
      onSeeAll={mockSee}
      stats={stats({ canTest: true, cooperTests: [{ uuid: "a", metres: 2400 }] })}
    />,
  );
  expect(screen.getByTestId("journal-cooper-door")).toBeTruthy();
  expect(screen.queryByTestId("journal-cooper-warning")).toBeNull();
});

test("since the start: every run counted, a bar per year, and all of them a tap away", async () => {
  mockFill.mockResolvedValue({
    a: { times: [292, null, null], twelve: 2400 },
    b: { times: [280, null, null], twelve: 3000 },
  });
  const old = { uuid: "b", performedAt: new Date(2024, 5, 1), metres: 5000, movingSeconds: 1800 };
  await wrap(
    <PracticeCard
      kind="run"
      year={null}
      onSeeAll={mockSee}
      stats={stats({ runs: [...stats().runs, old] })}
    />,
  );
  expect(screen.getByTestId("journal-practice-total")).toHaveTextContent(
    "8.00 km2 outings · 45 min · 5:38 /km",
  );
  const [first, second, ...rest] = screen.getAllByTestId("journal-practice-bar");
  expect(first).toHaveTextContent(/2024.*6:00 \/km/);
  expect(second).toHaveTextContent(/2026.*5:00 \/km/);
  expect(rest).toEqual([]);
  // The best time is the best ever, the VO2max floor the last year's.
  await waitFor(() => expect(screen.getByText("4:40")).toBeTruthy());
  expect(screen.getByText(/best 12 minutes of 2026/)).toBeTruthy();
  expect(screen.getByText("42")).toBeTruthy();

  await fireEvent.press(screen.getByTestId("journal-practice-all"));
  expect(mockSee).toHaveBeenCalled();
});

test("since the start, the pace is one point per month", async () => {
  const run = (uuid: string, performedAt: Date, movingSeconds: number) => ({
    uuid,
    performedAt,
    metres: 3000,
    movingSeconds,
  });
  const runs = [
    run("d", new Date(2026, 8, 20), 810),
    run("c", new Date(2026, 8, 10), 990),
    run("b", new Date(2026, 0, 10), 930),
    run("a", new Date(2025, 5, 1), 990),
  ];
  await wrap(<PracticeCard kind="run" year={null} onSeeAll={mockSee} stats={stats({ runs })} />);
  // September is its two runs together, not the quickest of them.
  expect(screen.getByTestId("journal-paces")).toHaveProp(
    "accessibilityLabel",
    "Pace of each month. 5:30 /km → 5:00 /km",
  );
  expect(screen.getByText("Jun 2025")).toBeTruthy();
});

test("a confirmed test shows an estimated VO2max; a deleted session's test is ignored", async () => {
  await wrap(
    <PracticeCard
      kind="run"
      year={2026}
      onSeeAll={mockSee}
      stats={stats({
        cooperTests: [
          { uuid: "a", metres: 2400 },
          { uuid: "gone", metres: 3200 },
        ],
      })}
    />,
  );
  expect(screen.getByText("Estimated VO2max")).toBeTruthy();
  expect(screen.getByText("42")).toBeTruthy();
  expect(screen.queryByText(/3\.20 km/)).toBeNull();
});

test("a run is counted as a test by the hero's tap only", async () => {
  mockRead.mockResolvedValue({
    uuid: "a",
    confirmed: null,
    effort: { status: "ok", metres: 2400 },
  });
  await wrap(<CooperLine sessionId={1} reload={0} />);
  await waitFor(() => expect(screen.getByTestId("journal-cooper-count")).toBeTruthy());
  expect(mockSet).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId("journal-cooper-count"));
  expect(mockSet).toHaveBeenCalledWith("a", 2400);
});

test("a cut trace says so and offers nothing", async () => {
  mockRead.mockResolvedValue({ uuid: "a", confirmed: null, effort: { status: "cut" } });
  await wrap(<CooperLine sessionId={1} reload={0} />);
  await waitFor(() => expect(screen.getByText("Trace cut, no result")).toBeTruthy());
  expect(screen.queryByTestId("journal-cooper-count")).toBeNull();
});
