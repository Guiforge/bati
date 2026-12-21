import { render, screen, userEvent, within } from "@testing-library/react-native";
import { TamaguiProvider } from "tamagui";

import AdventuresGallery from "@/app/(tabs)/adventures/index";
import "@/i18n";
import config from "@/tamagui.config";

/**
 * Every adventure under way shows its own progress on its poster. A hero can have a game
 * adventure and one of their own going at once (`docs/gameplay/adventures.md`), and the step track
 * used to be filled for the newest run only: the older poster stayed empty and never moved.
 */

jest.mock("@/hooks/useSetAside");
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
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

const mockAdventures = jest.fn();
let mockFinished = new Map<number, number>();
/** What the gallery reads for the runs under way: every run, newest first. */
const mockProgress = jest.fn<Promise<Progress[]>, []>();

/**
 * The old single-run read, answering for the newest run only. The fixed screen no longer calls
 * it; it stays mocked so the suite is red on a screen that still does.
 */
const mockNewestOnly = async () => {
  const [newest] = await mockProgress();
  if (!newest) return null;
  const status = (i: number) =>
    i < newest.completedCount ? "completed" : i === newest.currentIndex ? "active" : "locked";
  const steps = [0, 1, 2].map((stepIndex) => ({ stepIndex, status: status(stepIndex) }));
  return {
    adventureId: newest.adventureId,
    activeRun: { run: {}, steps, activeStep: steps.find((s) => s.status === "active") ?? null },
  };
};

jest.mock("@/db", () => ({
  ...jest.requireActual("@/db"),
  listExercises: () => Promise.resolve([]),
  previewQuests: () => Promise.resolve(new Map()),
  listAdventures: () => mockAdventures(),
  getAnyActiveAdventureRun: () => mockNewestOnly(),
  activeRunProgress: () => mockProgress(),
  activeRunAdventureIds: async () => new Set((await mockProgress()).map((p) => p.adventureId)),
  getFinishedRunCountsByAdventure: () => Promise.resolve(mockFinished),
  getRecentSessionHistory: () => Promise.resolve([]),
}));
const mockChapters = jest.fn(async (): Promise<unknown[]> => []);
jest.mock("@/db/chapters", () => ({ listChapters: () => mockChapters() }));
jest.mock("@/db/questConfig", () => ({
  getAllQuestConfigs: () => Promise.resolve(new Map()),
  startingDifficulty: () => "medium",
}));
jest.mock("@/db/preferences", () => ({
  preferences: { getTrainingLevel: async () => "regular" },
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

/** Each poster's progress label by its title, undefined when the poster carries none. */
const progressByTitle = () =>
  Object.fromEntries(
    ["The Long Road", "Bare Road"].map((title) => {
      const card = screen
        .queryAllByTestId("adventures-adventure-card")
        .find((c) => within(c).queryByText(title));
      const track = card ? within(card).queryAllByLabelText(/^Session \d of \d$/)[0] : undefined;
      return [title, track?.props.accessibilityLabel];
    }),
  );

beforeEach(() => {
  mockAdventures.mockResolvedValue([adventure(1, "The Long Road"), adventure(2, "Bare Road")]);
});

describe("the step track of an adventure under way", () => {
  test("two runs under way: each poster reads its own progress", async () => {
    // The newest run is first, as the gallery reads them.
    mockProgress.mockResolvedValue([
      { adventureId: 2, completedCount: 1, currentIndex: 1 },
      { adventureId: 1, completedCount: 2, currentIndex: 2 },
    ]);
    await mount();
    await screen.findByText("The Long Road");

    expect(progressByTitle()).toEqual({
      "The Long Road": "Session 3 of 3",
      "Bare Road": "Session 2 of 3",
    });
  });

  test("one run under way: only its poster carries a progress", async () => {
    mockProgress.mockResolvedValue([{ adventureId: 1, completedCount: 1, currentIndex: 1 }]);
    await mount();
    await screen.findByText("The Long Road");

    expect(progressByTitle()).toEqual({
      "The Long Road": "Session 2 of 3",
      "Bare Road": undefined,
    });
  });

  test("no run under way: no poster carries a progress", async () => {
    mockProgress.mockResolvedValue([]);
    await mount();
    await screen.findByText("The Long Road");

    expect(progressByTitle()).toEqual({ "The Long Road": undefined, "Bare Road": undefined });
  });
});

describe("the sections", () => {
  /** Headers, posters (#title), rows (-title), chapter rows (>title), the coming line, in order. */
  const shown = () =>
    screen
      .getAllByTestId(/^adventures-(adventure-(card|line)|chapter-row|[a-z]+-header|soon)$/)
      .map((node) => {
        const id = node.props.testID as string;
        if (id === "adventures-adventure-card") {
          return `#${within(node).getAllByText(/^(The .*)$/)[0]?.props.children}`;
        }
        if (id === "adventures-adventure-line") {
          return `-${(node.props.accessibilityLabel as string).split(", ")[1]}`;
        }
        if (id === "adventures-chapter-row") {
          return `>${(node.props.accessibilityLabel as string).split(", ")[1]}`;
        }
        return id.replace("adventures-", "");
      });

  const gallery = [
    { ...adventure(1, "The Squire's Path"), enDescription: "d1" },
    { ...adventure(2, "The Golem"), enDescription: "d2" },
    { ...adventure(3, "The Highest Branch"), enDescription: "d3" },
    { ...adventure(4, "The Mine"), enDescription: "d4", author: "hero", isActive: 1 },
  ];

  afterEach(() => {
    mockFinished = new Map();
  });

  test("a new hero meets the programmes first, then the short adventures as rows", async () => {
    mockAdventures.mockResolvedValue(gallery);
    mockProgress.mockResolvedValue([]);
    await mount();
    await screen.findByText("The Golem");

    expect(shown()).toEqual([
      "programmes-header",
      "#The Highest Branch",
      "soon",
      "short-header",
      "-The Squire's Path",
      "-The Golem",
      "yours-header",
      "#The Mine",
    ]);
    expect(screen.getByText("Coming soon: cardio and calisthenics")).toBeTruthy();
  });

  test("a goal keeps its adventures and what is under way, and All brings the rest back", async () => {
    mockAdventures.mockResolvedValue(gallery);
    mockProgress.mockResolvedValue([{ adventureId: 1, completedCount: 1, currentIndex: 1 }]);
    await mount();
    await screen.findByText("Work towards your first pull-up");

    await userEvent.press(screen.getByTestId("adventures-filter-strength"));
    expect(shown()).toEqual([
      "active-header",
      "#The Squire's Path",
      "programmes-header",
      "#The Highest Branch",
    ]);

    await userEvent.press(screen.getByTestId("adventures-filter-full_body"));
    expect(shown()).toEqual(["active-header", "#The Squire's Path", "short-header", "-The Golem"]);

    await userEvent.press(screen.getByTestId("adventures-filter-all"));
    expect(shown()).toContain("#The Mine");
  });

  test("under way leads once, and a finished one moves to the past", async () => {
    mockAdventures.mockResolvedValue(gallery);
    mockFinished = new Map([
      [1, 1],
      [2, 2],
    ]);
    mockProgress.mockResolvedValue([{ adventureId: 2, completedCount: 1, currentIndex: 1 }]);
    await mount();
    await screen.findByText("The Golem");

    expect(shown()).toEqual([
      "active-header",
      "#The Golem",
      "programmes-header",
      "#The Highest Branch",
      "soon",
      "yours-header",
      "#The Mine",
      "past-header",
      "-The Squire's Path",
    ]);
  });

  test("everything finished: every adventure is still there, as a row", async () => {
    mockAdventures.mockResolvedValue(gallery.slice(0, 3));
    mockFinished = new Map([
      [1, 1],
      [2, 1],
      [3, 1],
    ]);
    mockProgress.mockResolvedValue([]);
    await mount();
    await screen.findByText("The Golem");

    expect(shown()).toEqual([
      "soon",
      "past-header",
      "-The Squire's Path",
      "-The Golem",
      "-The Highest Branch",
    ]);
  });

  describe("with a second chapter", () => {
    const second = { ...adventure(9, "The Second"), enDescription: "d9" };
    const chapter = (waiting: boolean) => ({
      adventure: second,
      number: 2,
      after: gallery[2],
      begun: false,
      waiting,
      byJournal: false,
    });
    afterEach(() => mockChapters.mockResolvedValue([]));

    test("its turn not come, it hangs inside the chapter before's card, numbered", async () => {
      mockAdventures.mockResolvedValue([...gallery, second]);
      mockChapters.mockResolvedValue([chapter(true)]);
      mockProgress.mockResolvedValue([]);
      await mount();
      await screen.findByText("The Golem");
      expect(shown().slice(0, 3)).toEqual([
        "programmes-header",
        "#The Highest Branch",
        ">The Second",
      ]);
      expect(screen.getByText("Chapter 1 of 2")).toBeTruthy();
      // Its place under the poster says the order; the words are for a screen reader.
      expect(screen.getByTestId("adventures-chapter-row").props.accessibilityLabel).toBe(
        "Chapter 2, The Second, After chapter 1",
      );
      // One card for the series: the second chapter is not a poster of its own.
      expect(screen.getAllByText("The Second")).toHaveLength(1);
    });

    test("under way, the series still travels as one card at the top", async () => {
      mockAdventures.mockResolvedValue([...gallery, second]);
      mockChapters.mockResolvedValue([chapter(true)]);
      mockProgress.mockResolvedValue([{ adventureId: 3, completedCount: 7, currentIndex: 7 }]);
      await mount();
      await screen.findByText("The Golem");
      expect(shown().slice(0, 3)).toEqual(["active-header", "#The Highest Branch", ">The Second"]);
    });

    test("open by the journal, chapter 1 still leads, the same shape as every series", async () => {
      mockAdventures.mockResolvedValue([...gallery, second]);
      mockChapters.mockResolvedValue([chapter(false)]);
      mockProgress.mockResolvedValue([]);
      await mount();
      await screen.findByText("The Golem");
      expect(shown().slice(0, 3)).toEqual([
        "programmes-header",
        "#The Highest Branch",
        ">The Second",
      ]);
      expect(screen.queryByText(/After chapter 1/)).toBeNull();
    });

    test("chapter 1 played, the series stays one card and the row says so", async () => {
      mockAdventures.mockResolvedValue([...gallery, second]);
      mockChapters.mockResolvedValue([chapter(false)]);
      mockFinished = new Map([[3, 1]]);
      mockProgress.mockResolvedValue([]);
      await mount();
      await screen.findByText("The Golem");
      const row = screen.getByTestId("adventures-chapter-row");
      expect(row.props.accessibilityLabel).toBe("Chapter 1, Work towards your first pull-up, ★");
      expect(screen.queryByTestId("adventures-past-header")).toBeNull();
    });
  });

  describe("the boss", () => {
    test("a programme shows the painted monster at its end, without its name", async () => {
      mockAdventures.mockResolvedValue([
        { ...gallery[2], kind: "boss", bossImagePath: "assets/images/bosses/stone_golem.webp" },
      ]);
      mockProgress.mockResolvedValue([]);
      await mount();
      const medallion = await screen.findByTestId("adventure-boss-medallion");
      expect(medallion.props.accessibilityLabel).toBe("A boss at the end");
    });

    test("a route promises no one", async () => {
      mockAdventures.mockResolvedValue([gallery[2]]);
      mockProgress.mockResolvedValue([]);
      await mount();
      await screen.findByText("The Highest Branch");
      expect(screen.queryByTestId("adventure-boss-medallion")).toBeNull();
    });
  });
});
