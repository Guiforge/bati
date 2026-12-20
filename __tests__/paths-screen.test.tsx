import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { TamaguiProvider } from "tamagui";

import PathsScreen from "@/app/paths";
import "@/i18n";
import config from "@/tamagui.config";

const mockGetPathTrees = jest.fn();
const mockPush = jest.fn();
let mockParams: { tree?: string } = {};

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
  useLocalSearchParams: () => mockParams,
  usePathname: () => "/paths",
}));
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("@/stores/settings", () => ({
  useSettingsStore: (selector?: (s: { language: string }) => unknown) => {
    const state = { language: "en" };
    return selector ? selector(state) : state;
  },
}));
jest.mock("@/db/exercises", () => ({ getPathTrees: () => mockGetPathTrees() }));
// Runs the loader once, as a focus would.
jest.mock("@/hooks/useReloadOnChange", () => ({
  useReloadOnChange: (_c: string, load: (c: () => boolean) => Promise<unknown>) => {
    const { useEffect } = require("react");
    useEffect(() => {
      load(() => false).catch(() => undefined);
    }, []);
  },
}));

const move = (id: number, enName: string) => ({ id, enName, frName: enName, imagePath: "" });
const node = (
  id: number,
  enName: string,
  state: string,
  parentId: number | null,
  metTarget = 0,
) => ({
  exercise: move(id, enName),
  state,
  metTarget,
  required: 3,
  parentId,
  depth: parentId ? 1 : 0,
  summits: [],
  next: [],
  setAside: false,
});
const DATA = {
  lightened: false,
  trees: [
    {
      root: move(1, "Wall Push-Up"),
      lastWorkedAt: null,
      nodes: [node(1, "Wall Push-Up", "acquired", null), node(2, "Knee Push-Up", "current", 1, 2)],
    },
    {
      root: move(9, "Table Row"),
      lastWorkedAt: 5,
      nodes: [node(9, "Table Row", "current", null), node(10, "Inverted Row", "ahead", 9)],
    },
  ],
};

const renderScreen = () =>
  render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <PathsScreen />
    </TamaguiProvider>,
  );

describe("Paths screen", () => {
  beforeEach(() => {
    mockParams = {};
    mockGetPathTrees.mockResolvedValue(DATA);
  });

  test("opens on the tree worked last and names each state, not only colours it", async () => {
    await renderScreen();
    expect(await screen.findByLabelText("Table Row, in progress")).toBeTruthy();
    expect(screen.getByLabelText("Inverted Row, ahead")).toBeTruthy();
    expect(
      screen.queryByLabelText(
        "Knee Push-Up, in progress, Hit your target in 1 more session to acquire it.",
      ),
    ).toBeNull();
  });

  test("a tab changes the tree, and the counter shows at one session left", async () => {
    await renderScreen();
    await screen.findByLabelText("Table Row, in progress");
    await fireEvent.press(screen.getByRole("tab", { name: "Push" }));
    expect(
      await screen.findByLabelText(
        "Knee Push-Up, in progress, Hit your target in 1 more session to acquire it.",
      ),
    ).toBeTruthy();
    expect(screen.getByLabelText("Wall Push-Up, acquired")).toBeTruthy();
  });

  test("?tree= wins over the last worked tree", async () => {
    mockParams = { tree: "push" };
    await renderScreen();
    expect(await screen.findByLabelText("Wall Push-Up, acquired")).toBeTruthy();
  });

  test("a read error says so and draws no tab", async () => {
    mockGetPathTrees.mockRejectedValue(new Error("boom"));
    await renderScreen();
    await waitFor(() => expect(screen.getByText("Could not read your paths.")).toBeTruthy());
    expect(screen.queryByRole("tab")).toBeNull();
  });

  test("a tap opens the sheet, and its button opens the movement's page", async () => {
    mockParams = { tree: "push" };
    await renderScreen();
    await fireEvent.press(await screen.findByLabelText("Wall Push-Up, acquired"));
    await fireEvent.press(await screen.findByText("See the exercise"));
    expect(mockPush).toHaveBeenCalledWith("/exercises/1");
  });
});
