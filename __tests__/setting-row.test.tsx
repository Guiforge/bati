import { render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("expo-router", () => ({ usePathname: () => "/settings" }));

import { SettingRow } from "@/components/settings/SettingRow";
import config from "@/tamagui.config";

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 800 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const wrap = (node: React.ReactNode) =>
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <TamaguiProvider config={config} defaultTheme="dark">
        {node}
      </TamaguiProvider>
    </SafeAreaProvider>,
  );

test("a plain row is a button named by its label, and shows its value", async () => {
  await wrap(
    <SettingRow testID="row" icon={null} label="Units" value="Metric" onPress={() => {}} />,
  );
  expect(screen.getByRole("button", { name: /Units/ })).toBeTruthy();
  expect(screen.getByText("Metric")).toBeTruthy();
  expect(screen.getByTestId("row").props.role).not.toBe("switch");
});

test("a switch row is a switch named by its label alone, and follows its state", async () => {
  const view = await wrap(
    <SettingRow testID="row" icon={null} label="Sound" checked onPress={() => {}} />,
  );
  expect(screen.getByRole("switch", { name: "Sound" }).props["aria-checked"]).toBe(true);
  await view.rerender(
    <SafeAreaProvider initialMetrics={METRICS}>
      <TamaguiProvider config={config} defaultTheme="dark">
        <SettingRow testID="row" icon={null} label="Sound" checked={false} onPress={() => {}} />
      </TamaguiProvider>
    </SafeAreaProvider>,
  );
  expect(screen.getByRole("switch", { name: "Sound" }).props["aria-checked"]).toBe(false);
});
