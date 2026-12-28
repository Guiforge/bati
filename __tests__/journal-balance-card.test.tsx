import { fireEvent, render, screen } from "@testing-library/react-native";
import { TamaguiProvider } from "tamagui";

import { MuscleBalanceCard } from "@/components/journal/MuscleBalanceCard";
import "@/i18n";
import config from "@/tamagui.config";

const mockBalance = jest.fn();
jest.mock("expo-router", () => ({
  useFocusEffect: (effect: () => void) => require("react").useEffect(effect, [effect]),
}));
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("expo-localization", () => ({
  getLocales: () => [{ languageCode: "en", languageTag: "en-US" }],
}));
jest.mock("@/db/muscleBalance", () => ({
  ...jest.requireActual("@/db/muscleBalance"),
  getMuscleBalance: (...a: unknown[]) => mockBalance(...a),
  getPatternBalance: async () => null,
}));

const mount = async (totalSessions: number) => {
  mockBalance.mockResolvedValue({
    totalSessions,
    totalVolume: totalSessions * 10,
    muscles: [],
    weakAreas: [],
    unclassifiedResults: 0,
  });
  await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <MuscleBalanceCard />
    </TamaguiProvider>,
  );
};

test.each([0, 2])("with %i session, the page says how many of three are done", async (done) => {
  await mount(done);
  expect(await screen.findByText(new RegExp(`${done} of 3`))).toBeTruthy();
});

test("a hero with little this month still reads all their training", async () => {
  await mount(1);
  await screen.findByText(/1 of 3/);
  mockBalance.mockResolvedValue({
    totalSessions: 90,
    totalVolume: 100,
    muscles: [
      { muscle: "legs", volume: 96, percentage: 96 },
      { muscle: "back", volume: 4, percentage: 4 },
    ],
    weakAreas: ["back"],
    unclassifiedResults: 0,
  });
  await fireEvent.press(screen.getByTestId("journal-shares-all"));
  expect(mockBalance).toHaveBeenLastCalledWith("all");
  expect(await screen.findByText("96%")).toBeTruthy();
  // "Behind" is a verdict on the last thirty days, which is what the quests offered go by.
  expect(screen.queryByText(/behind/)).toBeNull();
});

test("a muscle behind is a hole in the armour, over thirty days only", async () => {
  mockBalance.mockResolvedValue({
    totalSessions: 5,
    totalVolume: 100,
    muscles: [
      { muscle: "legs", volume: 96, percentage: 96 },
      { muscle: "back", volume: 4, percentage: 4 },
    ],
    weakAreas: ["back"],
    unclassifiedResults: 0,
  });
  const view = await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <MuscleBalanceCard />
    </TamaguiProvider>,
  );
  await screen.findByText("96%");
  expect(JSON.stringify(view.toJSON())).toContain("strokeDasharray");
  await fireEvent.press(screen.getByTestId("journal-shares-all"));
  await screen.findByText("96%");
  expect(JSON.stringify(view.toJSON())).not.toContain("strokeDasharray");
});
