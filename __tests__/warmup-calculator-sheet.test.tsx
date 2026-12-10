import { fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";
import { WarmupCalculatorSheet } from "@/components/session/WarmupCalculatorSheet";
import config from "@/tamagui.config";

jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) =>
      options ? `${key}:${Object.values(options).join("/")}` : key,
  }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("expo-router", () => ({ usePathname: () => "/" }));

async function mountSheet() {
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <TamaguiProvider config={config} defaultTheme="dark">
        <WarmupCalculatorSheet open onClose={jest.fn()} />
      </TamaguiProvider>
    </SafeAreaProvider>,
  );
}

describe("WarmupCalculatorSheet", () => {
  it("shows the ramp for the default 100 kg on a 20 kg bar", async () => {
    await mountSheet();
    expect(screen.getByTestId("warmup-result")).toBeTruthy();
    expect(screen.getByText("40% · 8 journal.unit_reps · 40 kg")).toBeTruthy();
    expect(screen.getByText("60% · 5 journal.unit_reps · 60 kg")).toBeTruthy();
    expect(screen.getByText("80% · 3 journal.unit_reps · 80 kg")).toBeTruthy();
    expect(screen.getByText("1 × 10 kg")).toBeTruthy();
    expect(screen.getByText("1 × 20 kg")).toBeTruthy();
    expect(screen.queryByTestId("warmup-below-bar")).toBeNull();
  });

  it("rounds the shares to the nearest load the plates can make", async () => {
    await mountSheet();
    await fireEvent.changeText(screen.getByTestId("warmup-working-input"), "102.5");
    expect(screen.getByText("60% · 5 journal.unit_reps · 62.5 kg")).toBeTruthy();
  });

  it("switches to pounds and re-bars to 45 lb", async () => {
    await mountSheet();
    await fireEvent.press(screen.getByTestId("warmup-unit-lb"));
    expect(screen.getByTestId("warmup-bar-input")).toHaveProp("value", "45");
    // The unit switch keeps the typed weight: 100 lb on a 45 lb bar is a bar-only first
    // set, so type a real pound working weight to see the ramp in pounds.
    await fireEvent.changeText(screen.getByTestId("warmup-working-input"), "225");
    expect(screen.getByText("40% · 8 journal.unit_reps · 90 lb")).toBeTruthy();
    expect(screen.getByText("60% · 5 journal.unit_reps · 135 lb")).toBeTruthy();
    expect(screen.getByText("80% · 3 journal.unit_reps · 180 lb")).toBeTruthy();
  });

  it("says the load is lighter than the bar instead of ramping under it", async () => {
    await mountSheet();
    await fireEvent.changeText(screen.getByTestId("warmup-working-input"), "15");
    expect(screen.getByTestId("warmup-below-bar")).toBeTruthy();
    expect(screen.queryByTestId("warmup-result")).toBeNull();
  });

  it("a share on or under the bar is the bar alone", async () => {
    await mountSheet();
    await fireEvent.changeText(screen.getByTestId("warmup-working-input"), "30");
    expect(screen.getByTestId("warmup-set-40")).toBeTruthy();
    expect(screen.getByText("40% · 8 journal.unit_reps · 20 kg")).toBeTruthy();
    expect(screen.getAllByText("session.warmup_bar_only")).toHaveLength(2);
  });
});
