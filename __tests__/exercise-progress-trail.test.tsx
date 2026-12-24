import { fireEvent, render, screen } from "@testing-library/react-native";
import { TamaguiProvider } from "tamagui";
import { ProgressTrail } from "@/components/exercises/ProgressTrail";
import type { MovementUnit } from "@/db/movementSheet";
import config from "@/tamagui.config";
import "@/i18n";

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("react-native-svg", () => {
  const { View } = require("react-native");
  return { __esModule: true, default: View, Line: View, Path: View, Text: () => null };
});
jest.mock("@/components/common/ImageViewer", () => ({
  ImageViewer: ({ visible }: { visible: boolean }) => {
    const { View } = require("react-native");
    return visible ? <View testID="viewer" /> : null;
  },
}));
jest.mock("@/components/icons", () => ({ Target: () => null }));
jest.mock("@/stores/settings", () => ({
  useSettingsStore: (selector: (s: { language: string }) => unknown) =>
    selector({ language: "en" }),
}));

const day = (month: number, date: number) => new Date(2026, month, date, 12);

const unit = (over: Partial<MovementUnit> = {}): MovementUnit => ({
  type: "reps",
  points: [
    { sessionId: 1, best: 25, at: day(0, 5) },
    { sessionId: 2, best: 18, at: day(10, 1) },
    { sessionId: 3, best: 20, at: day(11, 20) },
  ],
  record: 25,
  lastHit: day(0, 5),
  hits: 1,
  held: true,
  start: 15,
  recent: 20,
  anchor: day(11, 20),
  last: [{ sessionId: 3, at: day(11, 20), sets: [13, 20, 14] }],
  ...over,
});

const mount = (over: Partial<MovementUnit> = {}, outing = false, perSide = false) =>
  render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <ProgressTrail
        unit={unit(over)}
        exercise={{ perSide }}
        name="Squat"
        image={1}
        outing={outing}
      />
    </TamaguiProvider>,
  );

beforeEach(() => mockPush.mockClear());

describe("the movement's sheet", () => {
  test("says the record, where the hero started and where they stand lately", async () => {
    await mount();
    expect(screen.getByTestId("movement-record").props.children).toBe("25");
    expect(screen.getByTestId("movement-since").props.children).toBe(
      "at the start 15 · these 3 months 20",
    );
  });

  test("a single session compares nothing", async () => {
    await mount({ start: null, recent: null });
    expect(screen.queryByTestId("movement-since")).toBeNull();
  });

  test.each([
    [{ held: true, hits: 1 }, "Record holds", /not beaten since/],
    [{ held: false, hits: 2 }, "Record matched", /^25 on /],
    // Reached once: nothing has been matched.
    [{ held: false, hits: 1 }, "Record", /^25 on /],
  ])("names the standing record %o", async (over, title, sub) => {
    await mount(over);
    expect(screen.getByText(title)).toBeTruthy();
    expect(screen.getByText(sub)).toBeTruthy();
  });

  test("an outing has its dots and sessions, no record, no gold", async () => {
    await mount({}, true);
    expect(screen.queryByTestId("movement-standing")).toBeNull();
    expect(screen.queryByTestId("movement-record")).toBeNull();
    expect(screen.queryByText(/record/i)).toBeNull();
    expect(screen.getByLabelText("Squat: sessions shown: 3")).toBeTruthy();
    expect(screen.getByTestId("movement-session")).toBeTruthy();
  });

  test("one rep is not 'reps', and a side is said on the record and the picked dot", async () => {
    await mount({ record: 1 });
    expect(screen.getByText("rep, your record")).toBeTruthy();
    await mount({}, false, true);
    expect(screen.getByText("record 25 per side")).toBeTruthy();
    const chart = screen.getByTestId("movement-chart");
    await fireEvent(chart, "accessibilityAction", { nativeEvent: { actionName: "decrement" } });
    expect(screen.getByText(/: 20 per side/)).toBeTruthy();
  });

  test("a screen reader steps through the dots", async () => {
    await mount();
    const step = (actionName: string) =>
      fireEvent(screen.getByTestId("movement-chart"), "accessibilityAction", {
        nativeEvent: { actionName },
      });
    await step("decrement");
    await step("decrement");
    await fireEvent.press(screen.getByText(/: 18/));
    expect(mockPush).toHaveBeenCalledWith("/journal/2");
    await step("increment");
    expect(screen.getByText(/: 20/)).toBeTruthy();
  });

  test("the thumbnail opens the art full screen", async () => {
    await mount();
    expect(screen.queryByTestId("viewer")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Squat: see it larger"));
    expect(screen.getByTestId("viewer")).toBeTruthy();
  });

  test("the range narrows the sessions drawn, and the chart says how many", async () => {
    await mount();
    expect(screen.getByLabelText("Squat: record 25, sessions shown: 3")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("movement-range-3m"));
    expect(screen.getByLabelText("Squat: record 25, sessions shown: 2")).toBeTruthy();
  });

  test("a press names the nearest session, and the line opens it", async () => {
    await mount();
    const chart = screen.getByTestId("movement-chart");
    await fireEvent(chart, "layout", { nativeEvent: { layout: { width: 300 } } });
    expect(screen.getByText("Tap a dot")).toBeTruthy();
    await fireEvent.press(chart, { nativeEvent: { locationX: 300, locationY: 40 } });
    await fireEvent.press(screen.getByText(/: 20/));
    expect(mockPush).toHaveBeenCalledWith("/journal/3");
  });

  test("lists the last sessions set by set, each opening its night", async () => {
    await mount();
    expect(screen.getByText("13 · 20 · 14")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("movement-session"));
    expect(mockPush).toHaveBeenCalledWith("/journal/3");
  });

  test("a hold reads as the rest of the app writes it", async () => {
    await mount({ type: "time", record: 75, start: 54, recent: 60 });
    expect(screen.getByTestId("movement-record").props.children).toBe("1:15");
    expect(screen.getByTestId("movement-since").props.children).toBe(
      "at the start 54s · these 3 months 1:00",
    );
  });
});
