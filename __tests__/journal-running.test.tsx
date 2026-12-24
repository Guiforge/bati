import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { TamaguiProvider } from "tamagui";
import { CooperLine } from "@/components/journal/CooperLine";
import { RunCard } from "@/components/journal/stats/RunCard";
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
const stats = (over: Partial<JournalStats> = {}) =>
  ({
    now: new Date(2026, 9, 20),
    runs: [{ uuid: "a", performedAt: at, metres: 3000, movingSeconds: 900 }],
    cooperTests: [],
    canTest: false,
    ...over,
  }) as JournalStats;

const wrap = (ui: React.ReactElement) =>
  render(
    <TamaguiProvider config={config} defaultTheme="dark">
      {ui}
    </TamaguiProvider>,
  );

test("pace by month shows at once, best times only once they are read", async () => {
  await wrap(<RunCard stats={stats()} />);
  expect(screen.getByText("5:00 /km")).toBeTruthy();
  expect(screen.queryByTestId("journal-best-1")).toBeNull();
});

test("the best times read are shown, only the distances reached", async () => {
  mockFill.mockResolvedValue({ a: [292, null, null] });
  await wrap(<RunCard stats={stats()} />);
  await waitFor(() => expect(screen.getByText("4:52")).toBeTruthy());
  expect(screen.queryByTestId("journal-best-5")).toBeNull();
});

test("no door for a hero it is not proposed to", async () => {
  await wrap(<RunCard stats={stats()} />);
  expect(screen.queryByTestId("journal-cooper-door")).toBeNull();
});

test("the warning comes before anything is launched", async () => {
  await wrap(<RunCard stats={stats({ canTest: true })} />);
  await fireEvent.press(screen.getByTestId("journal-cooper-door"));
  expect(screen.getByText(/see a doctor first/)).toBeTruthy();
  expect(screen.getByText(/until “Goal met”/)).toBeTruthy();
  expect(screen.getByText(/replaces your run's goal/)).toBeTruthy();
  // The GPS is on: nothing to say about it.
  expect(screen.queryByText(/turns on GPS/)).toBeNull();
  expect(mockPrepare).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId("journal-cooper-start"));
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/quests/7"));
});

test("the door says it turns the GPS on, before the button, when it is off", async () => {
  mockGps.mockResolvedValue(false);
  await wrap(<RunCard stats={stats({ canTest: true })} />);
  await fireEvent.press(screen.getByTestId("journal-cooper-door"));
  expect(screen.getByText(/turns on GPS/)).toBeTruthy();
});

test("with a test on record, only the door shows until it is tapped", async () => {
  await wrap(
    <RunCard stats={stats({ canTest: true, cooperTests: [{ uuid: "a", metres: 2400 }] })} />,
  );
  expect(screen.getByTestId("journal-cooper-door")).toBeTruthy();
  expect(screen.queryByTestId("journal-cooper-warning")).toBeNull();
});

test("the bars say what they show", async () => {
  await wrap(<RunCard stats={stats()} />);
  expect(screen.getByText("pace by month")).toBeTruthy();
  expect(screen.getByText(/longer bar is faster/i)).toBeTruthy();
});

test("a confirmed test shows an estimated VO2max; a deleted session's test is ignored", async () => {
  await wrap(
    <RunCard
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
