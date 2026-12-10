import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { TamaguiProvider } from "tamagui";
import config from "@/tamagui.config";

/**
 * The morning check-in is two questions on Home that move tonight's targets one step. The card
 * asks until today is answered, then collapses to one line; Change reopens it.
 */

jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("expo-router", () => ({
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require("react");
    useEffect(() => cb(), [cb]);
  },
}));
jest.mock("@/src/reportError", () => ({ reportError: jest.fn() }));
jest.mock("@/hooks/useHaptics", () => ({ useHaptics: () => ({ selection: jest.fn() }) }));
jest.mock("@/stores/settings", () => ({
  useSettingsStore: (selector?: (s: { language: string }) => unknown) => {
    const state = { language: "en" };
    return selector ? selector(state) : state;
  },
}));
let mockSaved: { date: string; sleepHours: number; soreness: number } | null = null;
const mockSave = jest.fn((input: { sleepHours: number; soreness: number }, _now: Date) => {
  mockSaved = { date: "2026-10-16", ...input };
  return Promise.resolve(mockSaved);
});
jest.mock("@/db/recovery", () => ({
  getRecoveryCheckIn: async () => mockSaved,
  recoveryStep: (c: { sleepHours: number; soreness: number } | null) => {
    if (c == null) return 0;
    if (c.sleepHours < 6 || c.soreness >= 2) return -1;
    if (c.sleepHours >= 8 && c.soreness === 0) return 1;
    return 0;
  },
  saveRecoveryCheckIn: (input: { sleepHours: number; soreness: number }, now: Date) =>
    mockSave(input, now),
  SLEEP_MAX_HOURS: 12,
  SLEEP_STEP_HOURS: 0.5,
}));

import { RecoveryCheckInCard } from "@/components/home/RecoveryCheckInCard";

async function mount(onAnswered = jest.fn()) {
  const view = await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <RecoveryCheckInCard onAnswered={onAnswered} />
    </TamaguiProvider>,
  );
  await waitFor(() => expect(screen.getByTestId("home-recovery")).toBeTruthy());
  return { view, onAnswered };
}

beforeEach(() => {
  mockSaved = null;
  mockSave.mockClear();
});

test("asks sleep and soreness while today is unanswered", async () => {
  await mount();
  expect(screen.getByText("home.recovery_title")).toBeTruthy();
  expect(screen.getByTestId("home-recovery-sleep-value")).toBeTruthy();
  for (const n of [0, 1, 2, 3]) {
    expect(screen.getByTestId(`home-recovery-soreness-${n}`)).toBeTruthy();
  }
  expect(screen.getByTestId("home-recovery-save")).toBeTruthy();
});

test("saving writes the answers, shows the one-line summary and calls onAnswered", async () => {
  const { onAnswered } = await mount();
  await fireEvent.press(screen.getByTestId("home-recovery-sleep-less"));
  await fireEvent.press(screen.getByTestId("home-recovery-sleep-less"));
  await fireEvent.press(screen.getByTestId("home-recovery-soreness-2"));
  await fireEvent.press(screen.getByTestId("home-recovery-save"));

  expect(mockSave).toHaveBeenCalledWith({ sleepHours: 6, soreness: 2 }, expect.any(Date));
  await waitFor(() => expect(onAnswered).toHaveBeenCalledTimes(1));
  // 6 h and sore: the summary is the easing one, and the form is gone.
  expect(screen.getByText("home.recovery_summary_ease")).toBeTruthy();
  expect(screen.queryByTestId("home-recovery-save")).toBeNull();
});

test("a saved check-in opens as the summary, and Change reopens the form", async () => {
  mockSaved = { date: "2026-10-16", sleepHours: 8, soreness: 0 };
  await mount();
  expect(screen.getByText("home.recovery_summary_push")).toBeTruthy();
  expect(screen.queryByTestId("home-recovery-save")).toBeNull();

  await fireEvent.press(screen.getByTestId("home-recovery-change"));
  expect(screen.getByTestId("home-recovery-save")).toBeTruthy();
  expect(screen.getByText("home.recovery_sleep_hours")).toBeTruthy();
});

test("the sleep stepper stops at 0 and at 12", async () => {
  await mount();
  for (let i = 0; i < 15; i += 1) {
    await fireEvent.press(screen.getByTestId("home-recovery-sleep-less"));
  }
  expect(screen.getByTestId("home-recovery-sleep-less")).toBeDisabled();
  for (let i = 0; i < 25; i += 1) {
    await fireEvent.press(screen.getByTestId("home-recovery-sleep-more"));
  }
  expect(screen.getByTestId("home-recovery-sleep-more")).toBeDisabled();
});
