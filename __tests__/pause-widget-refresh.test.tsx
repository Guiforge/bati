import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { TamaguiProvider } from "tamagui";
import PauseScreen from "@/app/pause";
import "@/i18n";
import config from "@/tamagui.config";

/**
 * The flame widget skips paused days, so starting or ending a pause moves what it should draw.
 * The screen used to replan the reminders and reload itself and leave the widget on the old
 * flame until the OS's next 30-minute tick.
 */

jest.mock("expo-router", () => ({
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require("react");
    useEffect(() => cb(), []);
  },
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), canGoBack: () => true }),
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

let mockActive: { from: string; until: string } | null = null;
const mockStartPause = jest.fn();
const mockEndPause = jest.fn();
const mockApplyFreeze = jest.fn();
jest.mock("@/db/pause", () => ({
  getActivePause: () => Promise.resolve(mockActive),
  getZone: () => Promise.resolve(null),
  startPause: (...a: unknown[]) => mockStartPause(...a),
  endPause: (...a: unknown[]) => mockEndPause(...a),
  startZone: jest.fn(),
  endZone: jest.fn(),
}));
// The repair lives in the flame module, which opens the real database on import: the screen
// test mocks the seam the way it mocks the pause one.
jest.mock("@/db/streaks", () => ({
  getStreakFreezes: () => Promise.resolve([]),
  applyStreakFreeze: (...a: unknown[]) => mockApplyFreeze(...a),
}));
jest.mock("@/db/reminders", () => ({ dayOf: (k: string) => new Date(`${k}T12:00:00`) }));
jest.mock("@/src/reminders", () => ({
  replanRemindersNow: jest.fn().mockResolvedValue(undefined),
}));

const mockWidgets = jest.fn();
jest.mock("@/src/widget", () => ({ requestWidgetsUpdate: () => mockWidgets() }));
jest.mock("@/src/reportError", () => ({ reportError: jest.fn() }));

async function mount() {
  await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <PauseScreen />
    </TamaguiProvider>,
  );
}

describe("pause screen and the widgets", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockWidgets.mockResolvedValue(undefined);
    mockStartPause.mockResolvedValue(undefined);
    mockEndPause.mockResolvedValue(undefined);
    mockApplyFreeze.mockResolvedValue({
      ok: true,
      freeze: { from: "2026-12-06", until: "2026-12-09", appliedOn: "2026-12-09" },
    });
  });

  test("starting a pause redraws the widgets", async () => {
    mockActive = null;
    await mount();
    await fireEvent.press(screen.getByTestId("pause-start"));
    await act(() => Promise.resolve());
    expect(mockStartPause).toHaveBeenCalledTimes(1);
    expect(mockWidgets).toHaveBeenCalledTimes(1);
  });

  test("ending a pause redraws the widgets", async () => {
    mockActive = { from: "2026-12-01", until: "2026-12-20" };
    await mount();
    await fireEvent.press(screen.getByTestId("pause-end"));
    await act(() => Promise.resolve());
    expect(mockEndPause).toHaveBeenCalledTimes(1);
    expect(mockWidgets).toHaveBeenCalledTimes(1);
  });

  test("repairing a stretch redraws the widgets", async () => {
    mockActive = null;
    await mount();
    await fireEvent.press(screen.getByTestId("freeze-start"));
    await act(() => Promise.resolve());
    expect(mockApplyFreeze).toHaveBeenCalledTimes(1);
    expect(mockWidgets).toHaveBeenCalledTimes(1);
  });
});
