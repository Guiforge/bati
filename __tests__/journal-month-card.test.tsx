import { fireEvent, render, screen } from "@testing-library/react-native";
import { TamaguiProvider } from "tamagui";
import "@/i18n";
import { MonthCard } from "@/components/journal/stats/MonthCard";
import config from "@/tamagui.config";

const mockPush = jest.fn();
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("@/stores/settings", () => ({
  useSettingsStore: (pick: (s: { language: string }) => unknown) => pick({ language: "en" }),
}));

test("names the finished month and opens its picture", async () => {
  await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <MonthCard
        window={{ year: 2027, from: new Date(2027, 0, 1), to: new Date(2027, 0, 31, 23, 59) }}
      />
    </TamaguiProvider>,
  );
  expect(screen.getByText("January")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Your month in one picture, January"));
  expect(mockPush).toHaveBeenCalledWith("/chronicle?span=month");
});
