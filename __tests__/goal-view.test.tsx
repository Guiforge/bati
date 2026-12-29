import { render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { TamaguiProvider } from "tamagui";
import { GoalView } from "@/components/adventures/GoalView";
import type { Adventure } from "@/db";
import config from "@/tamagui.config";

/** A goal, one question at a time: where the hero stands, the offer they accept, then today's session. */
const mockPush = jest.fn();
const mockStart = jest.fn();
const mockGoal = jest.fn();
const mockSetStart = jest.fn();
const mockNext = jest.fn();
const mockRunning = jest.fn();
const mockProgramme = jest.fn();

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
  activeRunProgress: () => mockRunning(),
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
  goalAim: jest.requireActual("@/db/goals").goalAim,
  loadGoal: () => mockGoal(),
  goalProgramme: (g: { current: number }, running: ReadonlySet<string>) => {
    mockProgramme([...running]);
    return g.current >= 1 ? "Head Down" : "On Your Hands";
  },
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
const quests = [
  "The Night Porch",
  "The Low Beam",
  "The Upside-Down Attic",
  "The Night Porch",
  "A quest nobody sorted",
].map((enTitle) => ({ enTitle, frTitle: enTitle }));
const slot = {
  id: 1,
  exercise: { id: 9, enName: "Free Handstand", frName: "ATR libre", imagePath: "", perSide: false },
  target: { type: "time", value: 20 },
};
const next = (adventureId: number, run: object | null = null) => ({
  adventureId,
  run,
  slots: [slot],
  rounds: 3,
  quests,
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
  mockRunning.mockResolvedValue([]);
  mockNext.mockImplementation(async (id: number) => next(id));
  mockStart.mockResolvedValue({ run: {}, steps: [], activeStep: { id: 1, questId: 56 } });
});

/** The programme is under way: the offer was accepted. */
const taken = () => mockNext.mockImplementation(async (id: number) => next(id, {}));
const open = () =>
  render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <GoalView theme="calisthenics" adventures={adventures} />
    </TamaguiProvider>,
  );

test("a hero never asked taps what they can do, and it is saved", async () => {
  mockGoal.mockResolvedValue(goal(null));
  mockSetStart.mockImplementation(async () => mockGoal.mockResolvedValue(goal(3, 34)));
  await open();
  await screen.findByText("Tap what you can already do");
  // "I'm starting out" and the four milestones.
  expect(screen.getAllByTestId("goal-step")).toHaveLength(5);
  // A question, not the road: no boss between two answers.
  expect(screen.queryByTestId("goal-gate")).toBeNull();
  await userEvent.setup().press(screen.getByLabelText(/^Without the wall, 30/));
  expect(mockSetStart).toHaveBeenCalledWith("calisthenics", 3);
  await waitFor(() => expect(screen.queryByText("Tap what you can already do")).toBeNull());
  // The programme is offered, and no session yet: the hero has not said yes.
  expect(screen.getByText("Head Down")).toBeTruthy();
  expect(screen.getByText("34s")).toBeTruthy();
  expect(screen.getByText("1 min")).toBeTruthy();
  expect(screen.getByText("Your sessions, in turn")).toBeTruthy();
  expect(screen.getByTestId("goal-accept")).toBeTruthy();
  expect(screen.queryByTestId("adventures-start")).toBeNull();
  expect(screen.queryByTestId("goal-slots")).toBeNull();
});

test("changing the starting point goes back to the question", async () => {
  mockGoal.mockResolvedValue(goal(3, 34));
  await open();
  await userEvent.setup().press(await screen.findByTestId("goal-change"));
  expect(screen.getByText("Tap what you can already do")).toBeTruthy();
});

test("a hold on one hand says it is per side, its record too", async () => {
  const held = { ...step("shift", 10, "Head Down", 7), perSide: true };
  mockGoal.mockResolvedValue({ steps: [held], declared: null, current: 0 });
  await open();
  expect(await screen.findByText("Weight on one hand, 10s per side")).toBeTruthy();
  mockGoal.mockResolvedValue({ steps: [held], declared: 0, current: 0 });
  taken();
  await open();
  expect(await screen.findByText("Your record: 7s per side")).toBeTruthy();
});

test("what was only said is not ticked, and the next milestone is the lit one", async () => {
  mockGoal.mockResolvedValue(goal(3, 34));
  taken();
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

test("accepting takes the programme, then shows its first session without opening it", async () => {
  mockGoal.mockResolvedValue(goal(3, 34));
  mockStart.mockImplementation(() => {
    taken();
    return Promise.resolve({ run: {}, steps: [], activeStep: { id: 1, questId: 56 } });
  });
  await open();
  await userEvent.setup().press(await screen.findByTestId("goal-accept"));
  expect(mockStart).toHaveBeenCalledWith({ adventureId: 6 });
  await screen.findByText("Head Down, session 1 of 12");
  expect(screen.getByText("Free Handstand")).toBeTruthy();
  expect(screen.getByText("3 × 20s")).toBeTruthy();
  expect(screen.queryByTestId("goal-accept")).toBeNull();
  expect(mockPush).not.toHaveBeenCalled();
});

test("once accepted, the button opens the session of the day", async () => {
  mockGoal.mockResolvedValue(goal(3, 34));
  taken();
  await open();
  await userEvent.setup().press(await screen.findByText("Start · ≈ 16 min"));
  await waitFor(() => expect(mockPush).toHaveBeenCalledTimes(1));
  expect(mockPush.mock.calls[0]?.[0]).toMatch(/^\/quests\/56\?/);
});

test("a session outside the table keeps its own name", async () => {
  mockGoal.mockResolvedValue(goal(3, 34));
  mockNext.mockImplementation(async (id: number) => ({ ...next(id, {}), index: 3 }));
  await open();
  expect(await screen.findByText("A quest nobody sorted")).toBeTruthy();
});

test("a programme accepted but never walked does not hold the hero to it", async () => {
  mockGoal.mockResolvedValue(goal(3, 34));
  mockRunning.mockResolvedValue([
    { adventureId: 5, completedCount: 2, currentIndex: 2 },
    { adventureId: 6, completedCount: 0, currentIndex: 0 },
  ]);
  await open();
  await screen.findByTestId("goal-accept");
  expect(mockProgramme).toHaveBeenCalledWith(["On Your Hands"]);
});
