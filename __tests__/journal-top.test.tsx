import { fireEvent, render, screen, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { TamaguiProvider } from "tamagui";

import { SummaryView } from "@/components/journal/stats/SummaryView";
import type { JournalStats } from "@/components/journal/stats/useJournalStats";
import "@/i18n";
import config from "@/tamagui.config";

// The top of the Journal in each of its states: what was gained, what to beat (or not), and the
// doors to the other pages.

const mockPush = jest.fn();
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("expo-localization", () => ({
  getLocales: () => [{ languageCode: "en", languageTag: "en-US" }],
}));

const NOW = new Date(2026, 9, 18, 12);
const names = (enName: string) => ({
  enName,
  frName: enName,
  deName: enName,
  esName: enName,
  ruName: enName,
  zhName: enName,
});
const squat = {
  exercise: { id: 3, ...names("Squat"), imagePath: "" },
  unit: "reps",
  perSide: false,
  from: 15,
  to: 23,
};

const wallEntry = {
  exerciseId: 1,
  name: { en: "Push-ups", fr: "", de: "", es: "", ru: "", zh: "" },
  imagePath: "",
  type: "reps",
  perSide: false,
  best: 20,
  last: 12,
  // Today: the freshest record there is, which used to ring the row in gold.
  recordAt: new Date(2026, 9, 18),
  lastHitAt: new Date(2026, 9, 9),
  lastHitSessionId: 9,
  lastAt: new Date(2026, 9, 12),
  seasonBest: 20,
};

const base = {
  now: NOW,
  isFirstDay: false,
  comeback: null,
  progress: { gains: [squat], firsts: [] },
  lightWeek: false,
  wall: [wallEntry],
  flame: {
    current: 4,
    dormant: 0,
    best: 9,
    bestEndedOn: null,
    bestIsCurrent: false,
    inWindow: 2,
    quota: 2,
    litUntil: NOW,
    litDays: 20,
    litDaysLast30: 10,
  },
  flameSpan: null,
  handInWindow: 0,
  week: Array(7).fill(null),
  armour: [],
  firstSessionAt: new Date(2026, 0, 1),
  balance: { totalVolume: 0, muscles: [] },
  weeks: [],
  repsBySession: [],
  calendar: new Map(),
  level: { level: 2, currentLevelXp: 0, xpToNextLevel: 100, xpProgress: 0, title: {} },
  shelf: { unlocked: 1, total: 4, next: null },
  bosses: 0,
  practice: [],
  runs: [],
  cooperTests: [],
  canTest: false,
  chronicle: null,
  monthPicture: null,
  month: {
    current: { quests: 0, outings: 0, handOutings: 0, reps: 0, questSeconds: 0 },
    previous: { quests: 0, outings: 0, handOutings: 0, reps: 0, questSeconds: 0 },
    previousFrom: NOW,
    days: 31,
  },
} as unknown as JournalStats;

async function mount(over: Partial<JournalStats> = {}) {
  await render(
    <TamaguiProvider config={config} defaultTheme="dark_journal">
      <SummaryView stats={{ ...base, ...over }} />
    </TamaguiProvider>,
  );
}

const title = () => within(screen.getByTestId("journal-wall")).getAllByText(/./)[0]?.props.children;

afterEach(() => jest.clearAllMocks());

test("an ordinary day: the gain, then a target with no border on its row", async () => {
  await mount();
  expect(screen.getByTestId("journal-progress")).toHaveTextContent("15 →23repsSquat", {
    exact: false,
  });
  expect(screen.getByLabelText("Squat, from 15 to 23 reps")).toBeTruthy();
  expect(title()).toBe("To beat");
  const row = screen.getByTestId("journal-wall-row");
  expect(row).toHaveTextContent("21", { exact: false });
  expect(StyleSheet.flatten(row.props.style).borderTopWidth).toBeFalsy();
  // The date written is the last time the record was done, and it opens that session.
  await fireEvent.press(screen.getByTestId("journal-wall-record-day"));
  expect(mockPush).toHaveBeenCalledWith("/journal/9");
});

test("no gain, no card", async () => {
  await mount({ progress: { gains: [], firsts: [] } });
  expect(screen.queryByTestId("journal-progress")).toBeNull();
});

test("a light week sets no target", async () => {
  await mount({ lightWeek: true });
  expect(title()).toBe("Still standing");
  expect(screen.getByTestId("journal-wall-row")).not.toHaveTextContent("21", { exact: false });
});

test("a comeback says what was done, and the last results with no target", async () => {
  await mount({ comeback: { sessions: 546, outings: 1, imagePath: null } });
  expect(screen.getByTestId("journal-back")).toHaveTextContent("546sessions and 1 outing", {
    exact: false,
  });
  expect(title()).toBe("Where you were");
  const row = screen.getByTestId("journal-wall-row");
  expect(row).toHaveTextContent("12last time", { exact: false });
  // No target: the figure is the last result, and nothing is counted in reps to do.
  expect(row).not.toHaveTextContent("reps", { exact: false });
});

test("a beginner sees what was started, and nothing to beat", async () => {
  await mount({ progress: { gains: [], firsts: [{ ...squat, from: 12, to: 12 }] as never } });
  expect(screen.getByTestId("journal-progress")).toHaveTextContent("You have started", {
    exact: false,
  });
  expect(screen.queryByTestId("journal-wall")).toBeNull();
});

test("the first day keeps the wall of first records", async () => {
  await mount({ isFirstDay: true, progress: { gains: [], firsts: [] } });
  expect(title()).toBe("Your first records");
});

test("the links open the other pages, and the year's only when there is one", async () => {
  await mount();
  for (const [id, route] of [
    ["journal-chip-lifetime", "/journal/lifetime"],
    ["journal-chip-paths", "/paths"],
    ["journal-chip-oath", "/oath"],
    ["journal-level", "/journal/achievements"],
  ] as const) {
    await fireEvent.press(screen.getByTestId(id));
    expect(mockPush).toHaveBeenLastCalledWith(route);
  }
  expect(screen.queryByTestId("journal-chronicle")).toBeNull();
  expect(screen.queryByTestId("journal-chip-bosses")).toBeNull();
});

test("a year to open has its door", async () => {
  await mount({ chronicle: { year: 2026, from: NOW, to: NOW }, bosses: 2 });
  await fireEvent.press(screen.getByTestId("journal-chronicle"));
  expect(mockPush).toHaveBeenCalledWith("/chronicle");
  expect(screen.getByTestId("journal-chip-bosses")).toBeTruthy();
});

test("a walker back after a break reads the outings, and no zero", async () => {
  await mount({
    comeback: { sessions: 0, outings: 12, imagePath: null },
    progress: { gains: [], firsts: [] },
    wall: [],
  });
  const card = screen.getByTestId("journal-back");
  expect(card).toHaveTextContent(/12outings/);
  expect(card).not.toHaveTextContent("session", { exact: false });
  expect(screen.queryByTestId("journal-wall")).toBeNull();
});

test("with every record shown as a gain, the door to all records stays", async () => {
  await mount({ wall: [] });
  await fireEvent.press(screen.getByTestId("journal-wall-all-records"));
  expect(mockPush).toHaveBeenCalledWith("/journal/records");
});

test("a one-sided hold is read with its unit and its side", async () => {
  await mount({
    progress: { gains: [{ ...squat, unit: "time", perSide: true }] as never, firsts: [] },
  });
  expect(screen.getByLabelText("Squat, from 15 to 23s per side")).toBeTruthy();
});

test("the unfolded rule says until when the flame holds", async () => {
  await mount();
  await fireEvent.press(screen.getByTestId("journal-flame-line"));
  expect(screen.getByTestId("journal-flame-rule")).toHaveTextContent("through Oct 18", {
    exact: false,
  });
});

test("the week's armour names what is forged and what is missing, and shows on no other week", async () => {
  await mount({ armour: ["back", "legs"] });
  expect(screen.getByTestId("journal-armour-knight").props.accessibilityLabel).toBe(
    "Forged, Back, Legs. Missing, Arms, Shoulders, Chest, Abs",
  );
});

test("a full week says so, and a runner's week draws no empty armour", async () => {
  await mount({ armour: ["arms", "back", "shoulder", "chest", "abs", "legs"] });
  expect(screen.getByTestId("journal-armour")).toHaveTextContent("Full armour", { exact: false });
  await screen.unmount();
  await mount();
  expect(screen.queryByTestId("journal-armour")).toBeNull();
});
