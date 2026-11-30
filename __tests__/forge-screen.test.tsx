import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";
import "@/i18n";
import ForgeScreen from "@/app/forge";
import { ForgeButton } from "@/components/forge/ForgeButton";
import { VillageDetailSheet } from "@/components/village/VillageDetailSheet";
import { rawColors } from "@/constants/rawColors";
import type { VillageBuilding } from "@/db/village";
import config from "@/tamagui.config";

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn() };
const mockQuests = jest.fn();
const mockAdventures = jest.fn();
const mockExercises = jest.fn();
const mockBuildings = jest.fn();
const mockBosses = jest.fn();
const mockParams: { section?: string } = {};

jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (cb: () => void) => {
    require("react").useEffect(cb, []);
  },
}));
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("@/db/quests", () => ({
  ...jest.requireActual("@/db/quests"),
  listQuestTemplates: () => mockQuests(),
}));
jest.mock("@/db/adventures", () => ({
  listAdventures: () => mockAdventures(),
  listFinishedRunSummaries: jest.fn().mockResolvedValue([]),
}));
jest.mock("@/db/exercises", () => ({
  ...jest.requireActual("@/db/exercises"),
  listExercises: () => mockExercises(),
}));
jest.mock("@/db/heroBosses", () => ({ listHeroBosses: () => mockBosses() }));
jest.mock("@/db/village", () => ({
  ...jest.requireActual("@/db/village"),
  getVillageBuildings: () => mockBuildings(),
}));
jest.mock("@/db/completed", () => ({
  getRecentContributingSessions: jest.fn().mockResolvedValue([]),
}));
jest.mock("@/components/common/Toast", () => ({
  useToast: () => ({ showError: jest.fn(), showSuccess: jest.fn() }),
}));
jest.mock("@/src/reportError", () => ({ reportError: jest.fn() }));

const wrap = (node: React.ReactNode) => (
  <SafeAreaProvider
    initialMetrics={{
      frame: { x: 0, y: 0, width: 360, height: 640 },
      insets: { top: 0, left: 0, right: 0, bottom: 0 },
    }}
  >
    <TamaguiProvider config={config} defaultTheme="dark">
      {node}
    </TamaguiProvider>
  </SafeAreaProvider>
);

const quest = (id: number, author: string) => ({
  id,
  author,
  enTitle: `Quest ${id}`,
  frTitle: `Quête ${id}`,
});
const adventure = (id: number, author: string, isActive = 1) => ({
  id,
  author,
  isActive,
  enTitle: `Tale ${id}`,
  frTitle: `Conte ${id}`,
});
const exercise = (id: number, creator: string, retiredAt: Date | null = null) => ({
  id,
  creator,
  retiredAt,
  enName: `Move ${id}`,
  frName: `Mouvement ${id}`,
  imagePath: "assets/images/exercises/squat.webp",
});

beforeEach(() => {
  jest.clearAllMocks();
  delete mockParams.section;
  mockQuests.mockResolvedValue([]);
  mockAdventures.mockResolvedValue([]);
  mockExercises.mockResolvedValue([]);
  mockBuildings.mockResolvedValue([]);
  mockBosses.mockResolvedValue([]);
});

describe("Forge page", () => {
  test("empty: no sentence, the smith is the one voice; a button per section, bosses after adventures, and the import door", async () => {
    await render(wrap(<ForgeScreen />));
    await screen.findByTestId("forge-quests-new");
    expect(screen.queryByText(/yet\.$/)).toBeNull();
    expect(screen.queryByTestId("forge-quests-all")).toBeNull();
    // Nothing made, nothing to send: the way out for everything is not offered.
    expect(screen.queryByTestId("forge-share")).toBeNull();

    // Quests, then adventures, then bosses, then exercises, then the import.
    const order = [
      "forge-quests",
      "forge-adventures",
      "forge-bosses",
      "forge-exercises",
      "forge-import",
    ].map((id) => JSON.stringify(screen.toJSON()).indexOf(`"testID":"${id}"`));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(order.every((i) => i >= 0)).toBe(true);

    await fireEvent.press(screen.getByTestId("forge-quests-new"));
    await fireEvent.press(screen.getByTestId("forge-adventures-new"));
    await fireEvent.press(screen.getByTestId("forge-exercises-new"));
    await fireEvent.press(screen.getByTestId("forge-bosses-new"));
    expect(mockRouter.push.mock.calls.map((c) => c[0])).toEqual([
      "/quests/edit",
      "/adventures/edit",
      "/exercises/new",
      "/bosses/edit",
    ]);
    // Into a tab's stack with its gallery under it, or back falls through to Home.
    expect(mockRouter.push.mock.calls.map((c) => c[1])).toEqual([
      { withAnchor: true },
      { withAnchor: true },
      undefined,
      undefined,
    ]);
  });

  test("some made, some not: the empty sections say so, and only once the read is in", async () => {
    mockQuests.mockResolvedValue([quest(10, "hero")]);
    await render(wrap(<ForgeScreen />));
    await screen.findByText("Quest 10");
    // One thing made is enough to send: the share button opens the list to tick from.
    await fireEvent.press(screen.getByTestId("forge-share"));
    expect(mockRouter.push).toHaveBeenCalledWith("/pack-share");
    expect(screen.getByText("You haven't written an adventure yet.")).toBeTruthy();
    expect(screen.getByText("You haven't made an exercise yet.")).toBeTruthy();
    expect(screen.getByText("You haven't made a boss yet.")).toBeTruthy();
  });

  test("while it reads, it asserts nothing", async () => {
    mockQuests.mockReturnValue(new Promise(() => undefined));
    await render(wrap(<ForgeScreen />));
    await screen.findByTestId("forge-quests-new");
    expect(screen.queryByText(/yet\.$/)).toBeNull();
    expect(screen.queryByTestId("forge-load-failed")).toBeNull();
  });

  test("a read that fails is reported and does not claim the hero has made nothing", async () => {
    const failure = new Error("disk");
    mockQuests.mockRejectedValue(failure);
    await render(wrap(<ForgeScreen />));
    await screen.findByTestId("forge-load-failed");
    expect(require("@/src/reportError").reportError).toHaveBeenCalledWith("forge.load", failure);
    expect(screen.queryByText(/yet\.$/)).toBeNull();
  });

  test("full: only the hero's own, the last three, each row opening its own screen", async () => {
    mockQuests.mockResolvedValue([
      quest(1, "Admin"),
      quest(10, "hero"),
      quest(11, "hero"),
      quest(12, "hero"),
      quest(13, "hero"),
    ]);
    mockAdventures.mockResolvedValue([
      adventure(2, "Admin"),
      adventure(20, "hero"),
      adventure(21, "hero", 0),
    ]);
    mockExercises.mockResolvedValue([
      exercise(3, "Admin"),
      exercise(30, "hero"),
      exercise(31, "hero", new Date()),
    ]);
    mockBosses.mockResolvedValue(
      [1, 2, 3, 4].map((id) => ({ id, name: `Boss ${id}`, monster: "fire_dragon" })),
    );
    await render(wrap(<ForgeScreen />));
    await screen.findByText("Quest 13");

    expect(screen.getByText("Quest 11")).toBeTruthy();
    expect(screen.queryByText("Quest 10")).toBeNull();
    expect(screen.queryByText("Quest 1")).toBeNull();
    expect(screen.getByText("Tale 20")).toBeTruthy();
    expect(screen.queryByText("Tale 21")).toBeNull();
    expect(screen.getByText("Move 30")).toBeTruthy();
    expect(screen.queryByText("Move 31")).toBeNull();
    expect(screen.getByText("Boss 4")).toBeTruthy();
    expect(screen.queryByText("Boss 1")).toBeNull();

    await fireEvent.press(screen.getByTestId("forge-quests-13"));
    await fireEvent.press(screen.getByTestId("forge-adventures-20"));
    await fireEvent.press(screen.getByTestId("forge-exercises-30"));
    await fireEvent.press(screen.getByTestId("forge-bosses-4"));
    // "See all" only where there is more than the three shown: four quests, four bosses.
    expect(screen.queryByTestId("forge-adventures-all")).toBeNull();
    expect(screen.queryByTestId("forge-exercises-all")).toBeNull();
    await fireEvent.press(screen.getByTestId("forge-quests-all"));
    await fireEvent.press(screen.getByTestId("forge-bosses-all"));
    expect(mockRouter.push.mock.calls.map((c) => c[0])).toEqual([
      "/quests/13",
      "/adventures/20",
      "/exercises/30",
      "/bosses/edit?id=4",
      "/quests",
      "/bosses",
    ]);
  });
});

test("the smith speaks on day one only; once something is made, his face alone", async () => {
  await render(wrap(<ForgeScreen />));
  await screen.findByTestId("forge-quests-new");
  expect(screen.getByText("The Smith")).toBeTruthy();
  expect(
    screen.getByText(
      "Everything gets forged here, even your monsters. Tell me what you need, I'll bring the fire.",
    ),
  ).toBeTruthy();
  expect(screen.queryByTestId("villager-bubble")).toBeTruthy();

  mockQuests.mockResolvedValue([quest(10, "hero")]);
  await render(wrap(<ForgeScreen />));
  await screen.findByText("Quest 10");
  expect(screen.queryByTestId("villager-bubble")).toBeNull();
  expect(screen.getByTestId("villager-medallion")).toBeTruthy();
});

// One filled button: the first section's "New …", the one the hero came for.
test.each([
  ["no section", undefined, "forge-quests-new"],
  ["exercises", "exercises", "forge-exercises-new"],
])("with %s, the one filled button is the first section's", async (_, section, filled) => {
  if (section) mockParams.section = section;
  await render(wrap(<ForgeScreen />));
  await screen.findByTestId("forge-quests-new");
  const ids = [
    "forge-quests-new",
    "forge-adventures-new",
    "forge-bosses-new",
    "forge-exercises-new",
  ];
  const fill = (id: string) =>
    StyleSheet.flatten(screen.getByTestId(id).props.style).backgroundColor as string | undefined;
  expect(ids.filter((id) => fill(id) === rawColors.primary)).toEqual([filled]);
});

test("the gallery button says Create and opens the Forge on its own section", async () => {
  await render(wrap(<ForgeButton section="exercises" />));
  expect(screen.getByText("Create")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("forge-open"));
  expect(mockRouter.push).toHaveBeenCalledWith("/forge?section=exercises");
});

// Audit 2026-11-20, F4: "Create" on the exercises opened the Forge on the quests.
test("the section a gallery asks for comes first, the others keep their order", async () => {
  mockParams.section = "exercises";
  await render(wrap(<ForgeScreen />));
  await screen.findByTestId("forge-quests-new");

  const order = ["forge-exercises", "forge-quests", "forge-adventures", "forge-bosses"].map((id) =>
    JSON.stringify(screen.toJSON()).indexOf(`"testID":"${id}"`),
  );
  expect([...order].sort((a, b) => a - b)).toEqual(order);
});

test("every row has a picture; a quest with no cover wears the gallery's medallion", async () => {
  mockQuests.mockResolvedValue([{ ...quest(1, "hero"), imagePath: null }]);
  mockExercises.mockResolvedValue([exercise(2, "hero")]);
  await render(wrap(<ForgeScreen />));

  await screen.findByTestId("forge-quests-1-thumb");
  expect(screen.getByTestId("forge-quests-1-image").props.source).toEqual([
    { testUri: "../../../assets/placeholder.webp" },
  ]);
  expect(screen.getByTestId("forge-exercises-2-thumb")).toBeTruthy();
  expect(screen.getByTestId("forge-exercises-2-image")).toBeTruthy();
});

describe("the village Forge building", () => {
  const building = (code: string, level: number) =>
    ({
      code,
      emoji: "🏠",
      tier: 2,
      level,
      enName: "x",
      frName: "x",
      unlockCondition: "default",
      relatedMuscle: code === "forge" ? "chest" : "back",
      driver: "muscle",
      metricValue: 0,
      nextTarget: 100,
    }) as unknown as VillageBuilding;

  const sheet = (b: VillageBuilding, onClose = jest.fn()) =>
    render(
      wrap(
        <VillageDetailSheet
          selected={{ kind: "building", building: b }}
          onClose={onClose}
          language="en"
          feeds={null}
          bottomInset={0}
        />,
      ),
    );

  test.each([0, 2])("enters the page, at level %i", async (level) => {
    const onClose = jest.fn();
    await sheet(building("forge", level), onClose);
    await fireEvent.press(await screen.findByText("Enter the forge"));
    expect(onClose).toHaveBeenCalled();
    expect(mockRouter.push).toHaveBeenCalledWith("/forge");
  });

  test("no other building carries it", async () => {
    await sheet(building("quarry", 1));
    await screen.findByText(/quarry|Quarry/i);
    expect(screen.queryByText("Enter the forge")).toBeNull();
  });
});

test("a section the Forge does not know, from a deep link, leaves the usual order", async () => {
  mockParams.section = "foo";
  await render(wrap(<ForgeScreen />));
  await screen.findByTestId("forge-quests-new");

  const order = ["forge-quests", "forge-adventures", "forge-bosses", "forge-exercises"].map((id) =>
    JSON.stringify(screen.toJSON()).indexOf(`"testID":"${id}"`),
  );
  expect([...order].sort((a, b) => a - b)).toEqual(order);
});
