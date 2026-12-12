import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { TamaguiProvider } from "tamagui";

import QuestsGallery from "@/app/(tabs)/quests/index";
import "@/i18n";
import config from "@/tamagui.config";

// The village's style buildings open this tab with `?style=`. The tab stays mounted between two
// links, so the params are a small store here: a fixed mock could not see a second tap.

type Params = { muscle?: string; outside?: string; style?: string };
const mockStore = { params: {} as Params, listeners: new Set<() => void>() };
const mockSetParams = (next: Params) => {
  mockStore.params = { ...mockStore.params, ...next };
  for (const l of mockStore.listeners) l();
};
const mockRouter = { push: jest.fn(), setParams: (next: Params) => mockSetParams(next) };

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("expo-router", () => {
  const React = require("react");
  return {
    useRouter: () => mockRouter,
    useLocalSearchParams: () =>
      React.useSyncExternalStore(
        (l: () => void) => {
          mockStore.listeners.add(l);
          return () => mockStore.listeners.delete(l);
        },
        () => mockStore.params,
      ),
    useFocusEffect: (effect: () => void) => React.useEffect(effect, [effect]),
  };
});
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("@/components/chorus/screenCues", () => ({
  useScreenGuide: jest.fn(),
  useAmbientVisit: jest.fn(),
}));
jest.mock("@/components/chorus/VillagerLine", () => ({ VillagerLine: () => null }));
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

const mockExercise = (id: number, style: string, muscle: string) => ({
  id,
  enName: `Move ${id}`,
  style,
  equipment: "none",
  difficulty: "medium",
  muscles: [muscle],
  pattern: null,
  secondsPerRep: 3,
});
const mockQuest = (id: number, title: string, exerciseId: number) => ({
  id,
  enTitle: title,
  enDescription: "d",
  imagePath: null,
  archetype: null,
  rounds: 1,
  restSeconds: 30,
  author: "Admin",
  exercises: [{ exerciseId, baseTarget: { type: "reps", min: 10, max: 10 } }],
});
const mockQuests = [mockQuest(1, "Still Grove", 1), mockQuest(2, "Iron Dawn", 2)];

jest.mock("@/db", () => ({
  ...jest.requireActual("@/db"),
  listQuestTemplates: () => Promise.resolve(mockQuests),
  listExercises: () =>
    Promise.resolve([mockExercise(1, "yoga", "back"), mockExercise(2, "strength", "chest")]),
  previewQuests: () => Promise.resolve(new Map()),
  getEligibleQuestIds: () => Promise.resolve(new Set()),
}));
jest.mock("@/db/questConfig", () => ({ getAllQuestConfigs: () => Promise.resolve(new Map()) }));
jest.mock("@/db/favourites", () => ({
  getFavouriteQuestIds: () => Promise.resolve(new Set()),
  toggleFavouriteQuest: jest.fn(),
}));

const mount = async (params: Params) => {
  mockStore.params = params;
  await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <QuestsGallery />
    </TamaguiProvider>,
  );
};
const follow = (params: Params) => act(async () => mockSetParams(params));

test("opens on the quests of one style (?style=yoga)", async () => {
  await mount({ style: "yoga" });

  expect(await screen.findByText("Still Grove")).toBeTruthy();
  expect(screen.queryByText("Iron Dawn")).toBeNull();
});

test.each(["juggling", "expedition"])("ignores ?style=%s", async (style) => {
  await mount({ style });

  expect(await screen.findByText("Still Grove")).toBeTruthy();
  expect(screen.getByText("Iron Dawn")).toBeTruthy();
});

test("a muscle building's link drops the style before it", async () => {
  await mount({ style: "yoga" });
  await screen.findByText("Still Grove");

  await follow({ muscle: "chest" });

  expect(screen.getByText("Iron Dawn")).toBeTruthy();
  expect(screen.queryByText("Still Grove")).toBeNull();
});

test("the same link applies again after the filters were cleared", async () => {
  await mount({ style: "yoga" });
  await screen.findByText("Still Grove");
  await fireEvent.press(screen.getByText("Clear"));
  expect(screen.getByText("Iron Dawn")).toBeTruthy();

  await follow({ style: "yoga" });

  expect(screen.queryByText("Iron Dawn")).toBeNull();
});
