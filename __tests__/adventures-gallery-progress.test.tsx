import { render, screen, userEvent, within } from "@testing-library/react-native";
import { TamaguiProvider } from "tamagui";

import AdventuresGallery from "@/app/(tabs)/adventures/index";
import "@/i18n";
import config from "@/tamagui.config";

/**
 * The programmes gallery: one big card (the run under way, or the programme a new hero is offered),
 * the others as rows. A hero can have a game adventure and one of their own going at once
 * (`docs/gameplay/adventures.md`): each reads its own progress.
 */

jest.mock("@/hooks/useSetAside");
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: (...a: unknown[]) => mockPush(...a) }),
  useLocalSearchParams: () => ({}),
  useFocusEffect: (effect: () => void) => {
    const React = require("react");
    React.useEffect(effect, [effect]);
  },
}));
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("@/components/chorus/screenCues", () => ({
  useScreenGuide: jest.fn(),
  useAmbientVisit: jest.fn(),
}));
jest.mock("@/components/chorus/VillagerLine", () => ({ VillagerLine: () => null }));
jest.mock("@/hooks/useReminderPace", () => ({
  useReminderPace: () => null,
  adventureWeeksLabel: () => null,
}));
// The gallery's list is virtualized and measures nothing under jest: a plain map renders rows.
jest.mock("@legendapp/list/react-native", () => ({
  LegendList: ({
    data,
    renderItem,
    ListHeaderComponent,
  }: {
    data: unknown[];
    renderItem: (a: { item: unknown; index: number }) => React.ReactNode;
    ListHeaderComponent: React.ReactNode;
  }) => {
    const { Fragment, createElement } = require("react");
    return [
      createElement(Fragment, { key: "header" }, ListHeaderComponent),
      ...data.map((item, index) =>
        createElement(Fragment, { key: index }, renderItem({ item, index })),
      ),
    ];
  },
}));

type Progress = { adventureId: number; completedCount: number; currentIndex: number };

jest.mock("@/components/common/Toast", () => ({ useToast: () => ({ showError: jest.fn() }) }));

const mockAdventures = jest.fn();
const mockStartRun = jest.fn();
const mockLeaveRun = jest.fn();
const mockPush = jest.fn();
let mockFinished = new Map<number, number>();
/** What the gallery reads for the runs under way: every run, newest first. */
const mockProgress = jest.fn<Promise<Progress[]>, []>();

/** The run of one adventure, as its own progress says it. */
const mockRun = async (adventureId: number) => {
  const run = (await mockProgress()).find((p) => p.adventureId === adventureId);
  if (!run) return null;
  const steps = [0, 1, 2].map((stepIndex) => ({
    id: 40 + stepIndex,
    stepIndex,
    questId: 100 + stepIndex,
    status:
      stepIndex < run.completedCount
        ? "completed"
        : stepIndex === run.currentIndex
          ? "active"
          : "locked",
    completedAt: stepIndex < run.completedCount ? mockDoneAt : null,
  }));
  return { run: {}, steps, activeStep: steps.find((s) => s.status === "active") ?? null };
};
let mockDoneAt = new Date(1_000);

jest.mock("@/db", () => ({
  ...jest.requireActual("@/db"),
  listExercises: () => Promise.resolve([]),
  listAdventures: () => mockAdventures(),
  getActiveAdventureRun: (id: number) => mockRun(id),
  getAdventureDetails: async () => ({
    steps: [0, 1, 2].map((stepIndex) => ({ stepIndex, quest: { exercises: [] } })),
  }),
  offeredFirstStep: async () => null,
  missingStepQuests: async () => [],
  previewQuest: () => ({ seconds: 960, xp: 0, movements: [] }),
  startAdventureRun: (...a: unknown[]) => mockStartRun(...a),
  leaveAdventureRun: (...a: unknown[]) => mockLeaveRun(...a),
  activeRunProgress: () => mockProgress(),
  activeRunAdventureIds: async () => new Set((await mockProgress()).map((p) => p.adventureId)),
  getFinishedRunCountsByAdventure: () => Promise.resolve(mockFinished),
  getRecentSessionHistory: () => Promise.resolve([]),
}));
const mockChapters = jest.fn(async (): Promise<unknown[]> => []);
jest.mock("@/db/chapters", () => ({ listChapters: () => mockChapters() }));
jest.mock("@/db/quests", () => ({
  ...jest.requireActual("@/db/quests"),
  loadSlotJournal: async () => ({ served: new Map(), replaced: new Map(), history: new Map() }),
}));
jest.mock("@/db/questConfig", () => ({
  startingDifficulty: () => "medium",
}));
jest.mock("@/db/preferences", () => ({
  preferences: { getTrainingLevel: async () => "regular", getOwnedEquipment: async () => null },
}));

const quest = (id: number, title: string) => ({
  id,
  enTitle: title,
  frTitle: title,
  enDescription: "d",
  frDescription: "d",
  imagePath: null,
  rounds: 1,
  restSeconds: 30,
  author: "Admin",
  exercises: [],
});

const adventure = (id: number, title: string) => ({
  id,
  enTitle: title,
  frTitle: title,
  enDescription: "d",
  frDescription: "d",
  author: "Admin",
  imagePath: null,
  kind: "route",
  stepsCount: 3,
  focus: { archetype: null, muscles: [] },
  kit: [],
  bossTotalHp: null,
  coverQuest: quest(id, title),
});

async function mount() {
  await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <AdventuresGallery />
    </TamaguiProvider>,
  );
}

/** Headers, the big card (#), the chapter announced (>), rows (-), the coming line, in order. */
const shown = () =>
  screen
    .getAllByTestId(/^adventures-(adventure-(card|line)|next-up|[a-z]+-header|soon)$/)
    .map((node) => {
      const id = node.props.testID as string;
      if (id === "adventures-adventure-card") {
        return `#${within(within(node).getByTestId("adventure-card-title")).getByRole("header").props.children}`;
      }
      if (id === "adventures-adventure-line") {
        return `-${(node.props.accessibilityLabel as string).split(", ")[0]}`;
      }
      if (id === "adventures-next-up") return `>${node.props.accessibilityLabel}`;
      return id.replace("adventures-", "");
    });

const gallery = [
  { ...adventure(1, "The Squire's Path"), stepsCount: 5 },
  adventure(2, "The Golem"),
  { ...adventure(3, "The Last Nail"), stepsCount: 12 },
  { ...adventure(4, "The Mine"), author: "hero", isActive: 1 },
];
const squire = "Ease into training";
const golem = "Test yourself in two sessions";
const nail = "Work towards a real push-up";

beforeEach(() => {
  mockAdventures.mockResolvedValue(gallery);
  mockProgress.mockResolvedValue([]);
  mockFinished = new Map();
  mockDoneAt = new Date(1_000);
  mockStartRun.mockReset();
  mockLeaveRun.mockReset().mockResolvedValue(undefined);
  mockPush.mockClear();
});

const open = async () => {
  await mount();
  await screen.findByTestId("adventures-soon");
};

test("a new hero is offered a programme to begin, then the short ones", async () => {
  await open();
  expect(shown()).toEqual([
    "newcomer-header",
    `#${nail}`,
    "short-header",
    `-${squire}`,
    `-${golem}`,
    "yours-header",
    "-The Mine",
    "soon",
  ]);
  expect(await screen.findByText("Start · ≈ 16 min")).toBeTruthy();
});

test("the run under way takes the big card, its button opens the run step", async () => {
  mockProgress.mockResolvedValue([{ adventureId: 1, completedCount: 1, currentIndex: 1 }]);
  // What the tap reads has walked one step further than what the card was drawn with.
  mockStartRun.mockImplementation(async () => {
    const run = await mockRun(1);
    return { ...run, activeStep: null, steps: [{ id: 42, questId: 102, status: "active" }] };
  });
  await open();

  expect(shown().slice(0, 2)).toEqual([`#${squire}`, "programmes-header"]);
  expect(await screen.findByText("Session 2")).toBeTruthy();
  expect(screen.getByLabelText("Session 2 of 3")).toBeTruthy();

  await userEvent.press(screen.getByText("Continue · ≈ 16 min"));
  // The run is read again at the tap, and the step's id travels, or nothing would advance.
  expect(mockStartRun).toHaveBeenCalledWith({ adventureId: 1 });
  expect(mockPush).toHaveBeenCalledWith("/quests/102?level=medium&runStepId=42&adventureId=1", {
    withAnchor: true,
  });
});

test("the run under way can be stopped from the card, once confirmed", async () => {
  mockProgress.mockResolvedValue([{ adventureId: 1, completedCount: 1, currentIndex: 1 }]);
  await open();

  await userEvent.press(await screen.findByLabelText("Stop this programme"));
  await userEvent.press(screen.getByTestId("confirm-dialog-cancel"));
  expect(mockLeaveRun).not.toHaveBeenCalled();

  await userEvent.press(screen.getByTestId("adventures-leave"));
  mockProgress.mockResolvedValue([]);
  await userEvent.press(screen.getByTestId("confirm-dialog-confirm"));
  expect(mockLeaveRun).toHaveBeenCalledWith(1);
  // The gallery is read again: a hero with nothing under way is offered one to begin.
  expect(await screen.findByText("Start · ≈ 16 min")).toBeTruthy();
  expect(screen.queryByTestId("adventures-leave")).toBeNull();
});

test("two runs under way: the newest on the card, the other a row with its own progress", async () => {
  mockProgress.mockResolvedValue([
    { adventureId: 2, completedCount: 1, currentIndex: 1 },
    { adventureId: 1, completedCount: 2, currentIndex: 2 },
  ]);
  await open();

  expect(shown().slice(0, 3)).toEqual([`#${golem}`, "active-header", `-${squire}`]);
  expect(screen.getByText("Session 3 of 5")).toBeTruthy();
});

test("today's session done: the card counts what is walked and names the next one", async () => {
  mockDoneAt = new Date();
  mockProgress.mockResolvedValue([{ adventureId: 1, completedCount: 1, currentIndex: 1 }]);
  await open();

  expect(await screen.findByText("1 of 3")).toBeTruthy();
  expect(screen.getByTestId("adventure-done-today")).toBeTruthy();
  expect(screen.getByText("Session 2 · ≈ 16 min")).toBeTruthy();
  expect(screen.queryByText(/^Continue/)).toBeNull();
});

test("Finished shows the finished ones alone, and is offered only once there is one", async () => {
  await open();
  expect(screen.queryByTestId("adventures-filter-done")).toBeNull();

  mockFinished = new Map([[2, 2]]);
  await screen.unmount();
  await open();
  await userEvent.press(screen.getByTestId("adventures-filter-done"));
  expect(shown()).toEqual(["past-header", `-${golem}`]);
});

test("a goal keeps its adventures and what is under way, and All brings the rest back", async () => {
  mockProgress.mockResolvedValue([{ adventureId: 1, completedCount: 1, currentIndex: 1 }]);
  await open();

  await userEvent.press(screen.getByTestId("adventures-filter-strength"));
  expect(shown()).toEqual([`#${squire}`, "programmes-header", `-${nail}`]);

  await userEvent.press(screen.getByTestId("adventures-filter-all"));
  expect(shown()).toContain("-The Mine");
});

describe("with a second chapter", () => {
  const second = adventure(9, "The Second");
  const chapter = (waiting: boolean) => ({
    adventure: second,
    number: 2,
    after: gallery[2],
    begun: false,
    waiting,
    byJournal: false,
  });
  beforeEach(() => mockAdventures.mockResolvedValue([...gallery, second]));
  afterEach(() => mockChapters.mockResolvedValue([]));

  test("after the card's programme it is announced under it, once", async () => {
    mockChapters.mockResolvedValue([chapter(true)]);
    await open();

    expect(shown().slice(0, 3)).toEqual(["newcomer-header", `#${nail}`, ">Next, The Second"]);
    expect(screen.getByText(/Chapter 1 of 2/)).toBeTruthy();
  });

  test("neither begun nor on the big card: one card, both chapters in order", async () => {
    mockAdventures.mockResolvedValue([
      ...gallery,
      { ...adventure(5, "On Your Hands"), stepsCount: 12 },
      { ...adventure(6, "Head Down"), stepsCount: 12 },
    ]);
    mockChapters.mockResolvedValue([
      {
        ...chapter(true),
        adventure: adventure(6, "Head Down"),
        after: adventure(5, "On Your Hands"),
      },
    ]);
    await open();
    const card = within(screen.getByTestId("adventures-series"));
    expect(
      card
        .getAllByTestId("adventures-adventure-line")
        .map((n) => n.props.accessibilityLabel.split(", ").slice(1).join(", ")),
    ).toEqual(["Chapter 1", "Chapter 2"]);
  });

  test("version B: one poster per goal, opening its series, and no programme row", async () => {
    mockAdventures.mockResolvedValue([
      ...gallery,
      { ...adventure(5, "On Your Hands"), stepsCount: 12 },
      { ...adventure(6, "Head Down"), stepsCount: 12 },
    ]);
    mockChapters.mockResolvedValue([
      {
        ...chapter(true),
        adventure: adventure(6, "Head Down"),
        after: adventure(5, "On Your Hands"),
      },
    ]);
    await open();
    await userEvent.setup().press(screen.getByRole("button", { name: "B" }));
    const posters = screen.getAllByTestId("adventures-goal-poster");
    expect(posters.map((n) => n.props.accessibilityLabel.split(",")[0])).toEqual([
      "Push-ups",
      "Balance on your hands",
    ]);
    expect(screen.queryByTestId("adventures-series")).toBeNull();
    await userEvent.setup().press(screen.getByLabelText(/^Balance on your hands/));
    expect(mockPush).toHaveBeenCalledWith("/adventures/series?theme=calisthenics");
  });

  test("chapter 1 finished, it is a row that says its chapter", async () => {
    mockChapters.mockResolvedValue([chapter(false)]);
    mockFinished = new Map([[3, 1]]);
    // "Over weeks" holds the programmes: the second chapter is one by its title only.
    await open();
    expect(screen.getByLabelText(/^The Second, Chapter 2 of 2/)).toBeTruthy();
  });
});

describe("the boss", () => {
  const branch = {
    ...adventure(3, "The Highest Branch"),
    kind: "boss",
    bossImagePath: "assets/images/bosses/stone_golem.webp",
  };

  test("a programme shows the painted monster at its end, without its name", async () => {
    mockAdventures.mockResolvedValue([branch]);
    await open();
    const medallion = await screen.findByTestId("adventure-boss-medallion");
    expect(medallion.props.accessibilityLabel).toBe("A boss at the end");
  });

  test("a route promises no one", async () => {
    mockAdventures.mockResolvedValue([{ ...branch, kind: "route" }]);
    await open();
    expect(screen.queryByTestId("adventure-boss-medallion")).toBeNull();
  });
});
