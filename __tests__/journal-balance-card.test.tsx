import { render, screen } from "@testing-library/react-native";
import { TamaguiProvider } from "tamagui";

import { MuscleBalanceCard } from "@/components/journal/MuscleBalanceCard";
import "@/i18n";
import config from "@/tamagui.config";

const mockBalance = jest.fn();
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("expo-localization", () => ({
  getLocales: () => [{ languageCode: "en", languageTag: "en-US" }],
}));
jest.mock("@/db/muscleBalance", () => ({
  ...jest.requireActual("@/db/muscleBalance"),
  getMuscleBalance: () => mockBalance(),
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
