import { fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";
import { PlateCalculatorSheet } from "@/components/session/PlateCalculatorSheet";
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
        <PlateCalculatorSheet open onClose={jest.fn()} />
      </TamaguiProvider>
    </SafeAreaProvider>,
  );
}

describe("PlateCalculatorSheet", () => {
  it("shows the plates for the default 100 kg on a 20 kg bar", async () => {
    await mountSheet();
    expect(screen.getByTestId("plate-result")).toBeTruthy();
    expect(screen.getByText("1 × 25 kg")).toBeTruthy();
    expect(screen.getByText("1 × 15 kg")).toBeTruthy();
    expect(screen.queryByTestId("plate-below-bar")).toBeNull();
  });

  it("shows the shortfall when the plates cannot make the load", async () => {
    await mountSheet();
    await fireEvent.changeText(screen.getByTestId("plate-total-input"), "101");
    expect(screen.getByText("session.plate_remainder:1/kg")).toBeTruthy();
  });

  it("switches to pounds and re-bars to 45 lb", async () => {
    await mountSheet();
    await fireEvent.press(screen.getByTestId("plate-unit-lb"));
    expect(screen.getByTestId("plate-bar-input")).toHaveProp("value", "45");
    expect(screen.getByText("1 × 25 lb")).toBeTruthy();
    expect(screen.getByText("1 × 2.5 lb")).toBeTruthy();
  });

  it("says the load is lighter than the bar instead of inventing plates", async () => {
    await mountSheet();
    await fireEvent.changeText(screen.getByTestId("plate-total-input"), "15");
    expect(screen.getByTestId("plate-below-bar")).toBeTruthy();
    expect(screen.queryByTestId("plate-result")).toBeNull();
  });

  it("shows nothing for the max until reps are typed", async () => {
    await mountSheet();
    expect(screen.queryByTestId("plate-one-rep-max")).toBeNull();
  });

  it("estimates the max from the load and the reps: 100 kg for 5 is 116.7", async () => {
    await mountSheet();
    await fireEvent.changeText(screen.getByTestId("plate-reps-input"), "5");
    expect(screen.getByText("session.plate_one_rep_max:116.7/kg")).toBeTruthy();
  });

  it("a single rep is the max itself, not Epley plus a thirtieth", async () => {
    await mountSheet();
    await fireEvent.changeText(screen.getByTestId("plate-reps-input"), "1");
    expect(screen.getByText("session.plate_one_rep_max:100.0/kg")).toBeTruthy();
  });

  it("shows nothing for a rep count that is not a whole number", async () => {
    await mountSheet();
    await fireEvent.changeText(screen.getByTestId("plate-reps-input"), "5.5");
    expect(screen.queryByTestId("plate-one-rep-max")).toBeNull();
  });
});
