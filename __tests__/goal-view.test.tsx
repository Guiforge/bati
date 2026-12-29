import { act, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { TamaguiProvider } from "tamagui";
import { GoalView } from "@/components/adventures/GoalView";
import type { Adventure } from "@/db";
import config from "@/tamagui.config";

/** A goal, one question at a time: where the hero stands, the offer they accept, then its own page. */
const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockRouter = {
  replace: (...a: unknown[]) => mockReplace(...a),
  push: (...a: unknown[]) => mockPush(...a),
};
/** Comes back into view, as after a screen pushed over it. */
let mockRefocus = () => {};
const mockStart = jest.fn();
const mockGoal = jest.fn();
const mockSetStart = jest.fn();
const mockNext = jest.fn();
const mockRunning = jest.fn();
const mockProgramme = jest.fn();

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("expo-router", () => ({
  // One object, as the real hook returns: a new one a render would re-run every focus effect.
  useRouter: () => mockRouter,
  useFocusEffect: (cb: () => void) => {
    mockRefocus = cb;
    require("react").useEffect(cb, [cb]);
  },
}));
jest.mock("@/components/common/Toast", () => ({ useToast: () => ({ showError: jest.fn() }) }));
jest.mock("@/components/adventures/nextSession", () => ({
  loadNextSession: (id: number) => mockNext(id),
}));
jest.mock("@/db", () => ({
  activeRunProgress: () => mockRunning(),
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
    enDescription: `${enTitle}: new to training? Play The Last Nail first.`,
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
const next = (adventureId: number, run: object | null = null) => ({
  adventureId,
  run,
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
const open = (change = false) =>
  render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <GoalView theme="calisthenics" adventures={adventures} change={change} />
    </TamaguiProvider>,
  );

test("a hero never asked taps what they can do, and it is saved", async () => {
  mockGoal.mockResolvedValue(goal(null));
  mockSetStart.mockImplementation(async () => mockGoal.mockResolvedValue(goal(3, 34)));
  await open();
  await screen.findByText("Tap the hardest thing you can already do");
  // "I'm starting out" and the four milestones.
  expect(screen.getAllByTestId("goal-step")).toHaveLength(5);
  await userEvent.setup().press(screen.getByLabelText(/^Without the wall, 30/));
  expect(mockSetStart).toHaveBeenCalledWith("calisthenics", 3);
  await waitFor(() =>
    expect(screen.queryByText("Tap the hardest thing you can already do")).toBeNull(),
  );
  // The programme is offered, and no session yet: the hero has not said yes.
  expect(screen.getByText("Head Down")).toBeTruthy();
  // Its advice is read before the yes: the programme's own page hides it once accepted.
  expect(screen.getByText(/^Head Down: new to training\?/)).toBeTruthy();
  expect(screen.getByText("34s")).toBeTruthy();
  expect(screen.getByText("1 min")).toBeTruthy();
  expect(screen.getByText("Your sessions, in turn")).toBeTruthy();
  expect(screen.getByTestId("goal-accept")).toBeTruthy();
  expect(mockReplace).not.toHaveBeenCalled();
});

test("changing the starting point goes back to the question", async () => {
  mockGoal.mockResolvedValue(goal(3, 34));
  await open();
  await userEvent.setup().press(await screen.findByTestId("goal-change"));
  expect(screen.getByText("Tap the hardest thing you can already do")).toBeTruthy();
});

test("the path is one tap away, and the question is still there on the way back", async () => {
  mockGoal.mockResolvedValue(goal(3, 34));
  await open();
  await userEvent.setup().press(await screen.findByTestId("goal-change"));
  await userEvent.setup().press(screen.getByTestId("goal-path"));
  expect(mockPush).toHaveBeenCalledWith("/paths?tree=push");
  await act(async () => mockRefocus());
  expect(screen.getByText("Tap the hardest thing you can already do")).toBeTruthy();
});

test("a hold on one hand says it is per side, and only what is proven is ticked", async () => {
  const held = { ...step("shift", 10, "Head Down"), perSide: true };
  const proven = { ...step("wall", 30, "On Your Hands"), reached: true };
  mockGoal.mockResolvedValue({ steps: [proven, held], declared: 2, current: 1 });
  await open(true);
  expect(await screen.findByText("Weight on one hand, 10s per side")).toBeTruthy();
  expect(screen.getAllByTestId("goal-step").map((r) => r.props.accessibilityState.checked)).toEqual(
    [false, true, false],
  );
});

test("accepting takes the programme and opens its page, with no screen in between", async () => {
  mockGoal.mockResolvedValue(goal(3, 34));
  await open();
  await userEvent.setup().press(await screen.findByTestId("goal-accept"));
  expect(mockStart).toHaveBeenCalledWith({ adventureId: 6 });
  await waitFor(() => expect(mockReplace.mock.calls).toEqual([["/adventures/6"]]));
});

test("a goal whose programme is accepted opens the programme's page", async () => {
  mockGoal.mockResolvedValue(goal(3, 34));
  taken();
  await open();
  await waitFor(() => expect(mockReplace.mock.calls).toEqual([["/adventures/6"]]));
  expect(screen.queryByTestId("goal-accept")).toBeNull();
});

test("asked again from the programme's page, then back to it", async () => {
  mockGoal.mockResolvedValue(goal(3, 34));
  mockSetStart.mockResolvedValue(undefined);
  taken();
  await open(true);
  await screen.findByText("Tap the hardest thing you can already do");
  expect(mockReplace).not.toHaveBeenCalled();
  await userEvent.setup().press(screen.getByLabelText(/^Without the wall, 30/));
  await waitFor(() => expect(mockReplace.mock.calls).toEqual([["/adventures/6"]]));
});

test("a session outside the table keeps its own name", async () => {
  mockGoal.mockResolvedValue(goal(3, 34));
  mockNext.mockImplementation(async (id: number) => ({ ...next(id), index: 3 }));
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
