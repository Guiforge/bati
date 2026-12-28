import { render, screen, within } from "@testing-library/react-native";
import { TamaguiProvider } from "tamagui";

import AdventuresGallery from "@/app/(tabs)/adventures/index";
import "@/i18n";
import config from "@/tamagui.config";

/** The big card of the programmes names itself once, as a heading. */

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
  }: {
    data: unknown[];
    renderItem: (a: { item: unknown; index: number }) => React.ReactNode;
  }) => {
    const { Fragment, createElement } = require("react");
    return data.map((item, index) =>
      createElement(Fragment, { key: index }, renderItem({ item, index })),
    );
  },
}));

const mockAdventures = jest.fn();

jest.mock("@/db", () => ({
  ...jest.requireActual("@/db"),
  listExercises: () => Promise.resolve([]),
  previewQuests: () => Promise.resolve(new Map()),
  listAdventures: () => mockAdventures(),
  activeRunProgress: () => Promise.resolve([]),
  activeRunAdventureIds: () => Promise.resolve(new Set()),
  getFinishedRunCountsByAdventure: () => Promise.resolve(new Map()),
  getRecentSessionHistory: () => Promise.resolve([]),
}));
jest.mock("@/db/chapters", () => ({ listChapters: async () => [] }));
jest.mock("@/db/questConfig", () => ({
  getAllQuestConfigs: () => Promise.resolve(new Map()),
  startingDifficulty: () => "medium",
}));
jest.mock("@/db/preferences", () => ({
  SETTLED_AFTER_SESSIONS: 3,
  preferences: { getTrainingLevel: async () => "regular", getOwnedEquipment: async () => null },
}));
jest.mock("@/components/adventures/nextSession", () => ({ loadNextSession: async () => null }));
jest.mock("@/components/common/Toast", () => ({ useToast: () => ({ showError: jest.fn() }) }));

const quest = (id: number, title: string, imagePath: string | null) => ({
  id,
  enTitle: title,
  frTitle: title,
  enDescription: "d",
  frDescription: "d",
  imagePath,
  rounds: 1,
  restSeconds: 30,
  author: "Admin",
  exercises: [],
});

const adventure = (id: number, title: string, imagePath: string | null) => ({
  id,
  enTitle: title,
  frTitle: title,
  enDescription: "d",
  frDescription: "d",
  imagePath,
  kind: "route",
  stepsCount: 3,
  focus: { archetype: null, muscles: [] },
  kit: [],
  bossTotalHp: null,
  coverQuest: quest(id, title, imagePath),
});

async function mount(ui: React.ReactElement) {
  await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      {ui}
    </TamaguiProvider>,
  );
}

// The words sit on the painting only for the covers with a calm corner, on a wide screen with a
// small font (`posterTextOnArt`, tested in programme-gallery-rules). Either way they are said once.
describe("the big card", () => {
  test("wears the goal as its heading, the second card being a row", async () => {
    mockAdventures.mockResolvedValue([
      {
        ...adventure(1, "The Last Nail", "assets/images/adventures/unknown.webp"),
        author: "Admin",
      },
      adventure(2, "Bare Road", null),
    ]);
    await mount(<AdventuresGallery />);

    const box = await screen.findByTestId("adventure-card-title");
    expect(within(box).getByRole("header")).toBeTruthy();
    expect(within(box).getByText("Work towards a real push-up")).toBeTruthy();
    expect(screen.getAllByTestId("adventure-card-title")).toHaveLength(1);
    expect(screen.getByTestId("adventures-adventure-line")).toBeTruthy();
  });

  test("the yoga programme never says Mobility", async () => {
    mockAdventures.mockResolvedValue([
      {
        ...adventure(1, "The Evening Lanterns", null),
        author: "Admin",
        focus: { archetype: "mobility", muscles: [] },
      },
    ]);
    await mount(<AdventuresGallery />);

    await screen.findByTestId("adventure-card-title");
    expect(screen.queryByText("Mobility")).toBeNull();
  });
});
