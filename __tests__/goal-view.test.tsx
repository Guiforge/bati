import { render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { TamaguiProvider } from "tamagui";
import { GoalView } from "@/components/adventures/GoalView";
import type { Adventure } from "@/db";
import config from "@/tamagui.config";

/** The road of a goal: asked once, then one button and no tick for what was only said. */
const mockPush = jest.fn();
const mockStart = jest.fn();
const mockGoal = jest.fn();
const mockSetStart = jest.fn();
const mockNext = jest.fn();

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: (...a: unknown[]) => mockPush(...a) }),
  useFocusEffect: (cb: () => void) => require("react").useEffect(cb, [cb]),
}));
jest.mock("@/components/common/Toast", () => ({ useToast: () => ({ showError: jest.fn() }) }));
jest.mock("@/components/adventures/nextSession", () => ({
  loadNextSession: (id: number) => mockNext(id),
}));
jest.mock("@/db", () => ({
  activeRunAdventureIds: async () => new Set(),
  getFinishedRunCountsByAdventure: async () => new Map([[5, 1]]),
  getRecentSessionHistory: async () => [],
  listExercises: async () => [],
  startAdventureRun: (...a: unknown[]) => mockStart(...a),
  suggestDifficultyFromSessions: () => ({ level: "medium" }),
}));
jest.mock("@/db/questConfig", () => ({ startingDifficulty: () => "medium" }));
jest.mock("@/db/preferences", () => ({
  preferences: {
    getTrainingLevel: async () => null,
    getOwnedEquipment: async () => null,
    setGoalStart: (...a: unknown[]) => mockSetStart(...a),
  },
}));
jest.mock("@/db/goals", () => ({
  loadGoal: () => mockGoal(),
  goalProgramme: (g: { current: number }) => (g.current >= 1 ? "Head Down" : "On Your Hands"),
}));

const adventure = (id: number, enTitle: string, boss: string) =>
  ({
    id,
    enTitle,
    frTitle: enTitle,
    creator: "Admin",
    kind: "boss",
    bossImagePath: boss,
    imagePath: null,
    stepsCount: 12,
    coverQuest: { enTitle, frTitle: enTitle, imagePath: null },
  }) as unknown as Adventure;
const adventures = [
  adventure(5, "On Your Hands", "bosses/wind_wraith.webp"),
  adventure(6, "Head Down", "bosses/upside_marquis.webp"),
];

const step = (label: string, value: number, programme: string, best: number | null = null) => ({
  movement: label,
  label,
  type: "time",
  value,
  programme,
  reached: false,
  best,
});
const goal = (declared: number | null, best: number | null = null) => ({
  steps: [
    step("wall", 30, "On Your Hands"),
    step("free", 5, "Head Down", best),
    step("free", 30, "Head Down", best),
    step("free", 60, "Head Down", best),
  ],
  declared,
  current: declared ?? 0,
});
const next = (adventureId: number) => ({
  adventureId,
  run: null,
  level: "medium",
  index: 0,
  done: 0,
  total: 12,
  seconds: 960,
  doneToday: false,
  unplayable: false,
  missingKit: [],
});

beforeEach(() => {
  jest.clearAllMocks();
  mockNext.mockImplementation(async (id: number) => next(id));
  mockStart.mockResolvedValue({ run: {}, steps: [], activeStep: { id: 1, questId: 56 } });
});

const toTop = jest.fn();
const open = () =>
  render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <GoalView theme="calisthenics" adventures={adventures} toTop={toTop} />
    </TamaguiProvider>,
  );

test("a hero never asked taps what they can do, and it is saved", async () => {
  mockGoal.mockResolvedValue(goal(null));
  mockSetStart.mockImplementation(async () => mockGoal.mockResolvedValue(goal(3, 34)));
  await open();
  await screen.findByText("Tap what you can already do");
  // "I'm starting out" and the four milestones.
  expect(screen.getAllByTestId("goal-step")).toHaveLength(5);
  await userEvent.setup().press(screen.getByLabelText(/^Without the wall, 30/));
  expect(mockSetStart).toHaveBeenCalledWith("calisthenics", 3);
  await waitFor(() => expect(screen.queryByText("Tap what you can already do")).toBeNull());
  expect(screen.getByText(/^Your record: 34/)).toBeTruthy();
  // The list is longer than a screen: the button it changed is above what was tapped.
  expect(toTop).toHaveBeenCalledTimes(1);
});

test("changing the starting point goes back to the question", async () => {
  mockGoal.mockResolvedValue(goal(3, 34));
  await open();
  await userEvent.setup().press(await screen.findByTestId("goal-change"));
  expect(screen.getByText("Tap what you can already do")).toBeTruthy();
  expect(toTop).toHaveBeenCalledTimes(1);
});

test("a hold on one hand says it is per side, its record too", async () => {
  const held = { ...step("shift", 10, "Head Down", 7), perSide: true };
  mockGoal.mockResolvedValue({ steps: [held], declared: null, current: 0 });
  await open();
  expect(await screen.findByText("Weight on one hand, 10s per side")).toBeTruthy();
  mockGoal.mockResolvedValue({ steps: [held], declared: 0, current: 0 });
  await open();
  expect(await screen.findByText("Your record: 7s per side")).toBeTruthy();
});

test("what was only said is not ticked, and the next milestone is the lit one", async () => {
  mockGoal.mockResolvedValue(goal(3, 34));
  await open();
  const rows = await screen.findAllByTestId("goal-step");
  expect(rows.map((r) => r.props.accessibilityState)).toEqual([
    { selected: false, checked: false },
    { selected: false, checked: false },
    { selected: false, checked: false },
    { selected: true, checked: false },
  ]);
  expect(screen.getAllByTestId("goal-gate")).toHaveLength(2);
});

test("the button opens the programme of the lit milestone", async () => {
  mockGoal.mockResolvedValue(goal(3, 34));
  await open();
  await userEvent.setup().press(await screen.findByText(/16 min/));
  await waitFor(() => expect(mockStart).toHaveBeenCalledWith({ adventureId: 6 }));
});
