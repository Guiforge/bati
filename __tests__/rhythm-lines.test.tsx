import assert from "node:assert/strict";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { addDays, format } from "date-fns";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";

/**
 * A programme's page leads to the reminder and to the oath (`RhythmLines`). What is judged is what
 * gets written, and that a line never says more than is true: a reminder paused or off, an oath of
 * another kind already in force.
 */
const mockPush = jest.fn();
/** Every focus effect mounted, to come back to the page as a hero does from another screen. */
const mockFocus = new Set<() => void>();
const comeBack = () =>
  act(async () => {
    for (const cb of mockFocus) cb();
    await Promise.resolve();
  });
jest.mock("expo-router", () => ({
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require("react");
    mockFocus.add(cb);
    useEffect(() => cb(), [cb]);
  },
  useRouter: () => ({ push: mockPush }),
  usePathname: () => "/adventures/1",
}));
jest.mock("@/db/client", () => ({ db: {}, schema: jest.requireActual("@/db/schema") }));
jest.mock("@/src/reportError", () => ({ reportError: jest.fn() }));
jest.mock("@/stores/settings", () => ({
  useSettingsStore: (selector: (s: { language: string }) => unknown) =>
    selector({ language: "en" }),
}));

const mockNative = {
  enabled: false,
  resumeDate: null as string | null,
  available: true,
  allowed: true,
};
jest.mock("@/modules/bati-reminders", () => ({
  isAvailable: () => mockNative.available,
  getState: () => ({ ...mockNative, plannedOn: null, log: [] }),
  areEnabled: () => mockNative.allowed,
  setEnabled: (on: boolean) => {
    mockNative.enabled = on;
  },
  is24Hour: () => true,
  pickTime: jest.fn().mockResolvedValue("07:15"),
}));
let mockGranted = true;
jest.mock("@/modules/bati-location", () => ({
  requestNotificationPermission: async () => ({ granted: mockGranted }),
}));
let mockDays: Record<string, string> = {};
jest.mock("@/db/reminders", () => ({
  ...jest.requireActual("@/db/reminders"),
  getReminderDays: async () => mockDays,
  getReminderSessions: async () => [],
  setReminderDays: (days: Record<string, string>) => {
    mockDays = days;
    return Promise.resolve();
  },
  reminderPrefs: { streakFrom: async () => null, setStreakFrom: async () => undefined },
}));
let mockWeekly: Record<string, unknown> | null = null;
let mockOath: Record<string, unknown> | null = null;
const mockSwear = jest.fn();
jest.mock("@/db/oaths", () => ({
  DEFAULT_WEEKLY_TARGET: 3,
  getOath: async () => mockWeekly,
  getOathProgress: async () => mockOath,
  swearOath: (input: unknown) => mockSwear(input),
}));
// The plan has nothing to offer: what is armed is `reminders-replan.test.ts`'s.
jest.mock("@/db/homeOffer", () => ({ decideHomeOffer: async () => null }));
jest.mock("@/db/handEntries", () => ({ firstMeasuredAt: async () => null }));
jest.mock("@/db/preferences", () => ({ preferences: { getLanguage: async () => "en" } }));
let mockPause: { until: string } | null = null;
jest.mock("@/db/pause", () => ({ getActivePause: async () => mockPause }));
let mockHeld = 0;
let mockQuota = 2;
jest.mock("@/db/streaks", () => ({
  getWeeklyQuota: async () => 2,
  getStreakInfo: async () => ({ quota: mockQuota, current: mockHeld, dormant: 0 }),
}));
jest.mock("@/src/deviceSync", () => ({ syncAccount: async () => null }));
jest.mock("@/src/widget", () => ({ requestWidgetsUpdate: async () => undefined }));

import { RhythmLines } from "@/components/adventures/RhythmLines";
import { ToastProvider } from "@/components/common/Toast";
import "@/i18n";
import config from "@/tamagui.config";

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 800 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};
async function mount(left = 12) {
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <TamaguiProvider config={config} defaultTheme="dark">
        <ToastProvider>
          <RhythmLines left={left} />
        </ToastProvider>
      </TamaguiProvider>
    </SafeAreaProvider>,
  );
  await screen.findByTestId("adventure-rhythm");
}
const oath = (over: Record<string, unknown>) => ({
  oath: { metric: "weekly_sessions", weeklyTarget: 3 },
  target: 4,
  isFulfilled: false,
  exerciseName: null,
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockFocus.clear();
  mockSwear.mockResolvedValue({});
  Object.assign(mockNative, { enabled: false, resumeDate: null, available: true, allowed: true });
  mockPause = null;
  mockWeekly = null;
  mockQuota = 2;
  mockGranted = true;
  mockDays = {};
  mockOath = null;
  mockHeld = 0;
});

test("the days chosen are saved with the reminder on, and the line says them", async () => {
  await mount();
  await fireEvent.press(screen.getByTestId("adventure-rhythm-days"));
  await fireEvent.press(screen.getByTestId("settings-reminder-day-fri"));
  await fireEvent.press(screen.getByTestId("rhythm-days-set"));
  expect(await screen.findByText("Mon and Wed")).toBeTruthy();
  expect(screen.getByText("Reminder at 18:00")).toBeTruthy();
  expect(mockDays).toEqual({ mon: "18:00", wed: "18:00" });
  expect(mockNative.enabled).toBe(true);
  // From here on, the days are changed where everything about them is.
  await fireEvent.press(screen.getByTestId("adventure-rhythm-days"));
  expect(mockPush).toHaveBeenCalledWith("/settings?section=reminder");
});

test("without Android's permission nothing is saved, and the sheet says why", async () => {
  mockGranted = false;
  await mount();
  await fireEvent.press(screen.getByTestId("adventure-rhythm-days"));
  await fireEvent.press(screen.getByTestId("rhythm-days-set"));
  expect(await screen.findByTestId("settings-reminder-note-denied")).toBeTruthy();
  expect(mockDays).toEqual({});
  expect(mockNative.enabled).toBe(false);
});

test("a paused or switched off reminder is never announced as one that rings", async () => {
  mockDays = { mon: "18:00" };
  await mount();
  expect(screen.getByText("Off on this device")).toBeTruthy();
  await screen.unmount();
  Object.assign(mockNative, {
    enabled: true,
    resumeDate: format(addDays(new Date(), 5), "yyyy-MM-dd"),
  });
  await mount();
  expect(screen.getByText(/^Paused/)).toBeTruthy();
  expect(screen.queryByText(/^Reminder at/)).toBeNull();
});

// Seven days of reminders once swore seven sessions a week, which no flame survives.
test.each([
  [["mon"], 2, 6],
  [["mon", "tue", "wed"], 3, 4],
  [["sun", "mon", "tue", "wed", "thu", "fri", "sat"], 4, 3],
])("days %j offer an oath of %i a week", async (days, weekly, weeks) => {
  mockDays = Object.fromEntries(days.map((d) => [d, "18:00"]));
  await mount();
  // The line gives the very number the sheet opens on.
  expect(screen.getByText(`For example, ${weekly} sessions a week`)).toBeTruthy();
  await fireEvent.press(screen.getByTestId("adventure-rhythm-oath"));
  await fireEvent.press(screen.getByTestId("rhythm-oath-swear"));
  await waitFor(() =>
    expect(mockSwear).toHaveBeenCalledWith({
      metric: "weekly_sessions",
      target: weeks,
      weeklyTarget: weekly,
    }),
  );
});

test("the oath covers the sessions left, at the number picked, and says what the flame will ask", async () => {
  mockHeld = 12;
  await mount(5);
  await fireEvent.press(screen.getByTestId("adventure-rhythm-oath"));
  await fireEvent.press(screen.getByTestId("rhythm-oath-2"));
  expect(screen.getByTestId("rhythm-oath-flame")).toHaveTextContent(/ask for 2 sessions a week/);
  expect(screen.queryByTestId("oath-flame-recount")).toBeNull();
  await fireEvent.press(screen.getByTestId("rhythm-oath-4"));
  expect(await screen.findByTestId("oath-flame-recount")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("rhythm-oath-swear"));
  await waitFor(() =>
    expect(mockSwear).toHaveBeenCalledWith({
      metric: "weekly_sessions",
      target: 2,
      weeklyTarget: 4,
    }),
  );
});

test("an oath in force is shown and never replaced from here; a kept one makes room", async () => {
  mockOath = oath({ oath: { metric: "sessions" }, target: 50 });
  await mount();
  expect(screen.getByText("50 sessions logged")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("adventure-rhythm-oath"));
  expect(mockPush).toHaveBeenCalledWith("/oath");
  await screen.unmount();
  mockOath = oath({ isFulfilled: true });
  await mount();
  await fireEvent.press(screen.getByTestId("adventure-rhythm-oath"));
  expect(await screen.findByTestId("rhythm-oath-swear")).toBeTruthy();
});

test("a build without the reminder module keeps the oath alone", async () => {
  mockNative.available = false;
  await mount();
  expect(screen.queryByTestId("adventure-rhythm-days")).toBeNull();
  expect(screen.getByTestId("adventure-rhythm-oath")).toBeTruthy();
});

// Settings turns the switch off when Android took the permission back, and says so. This page did it
// first and silently, so Settings had nothing left to say.
test("a permission taken back is told, and the switch left for Settings to explain", async () => {
  mockDays = { mon: "18:00" };
  Object.assign(mockNative, { enabled: true, allowed: false });
  await mount();
  expect(screen.getByText("Off on this device")).toBeTruthy();
  expect(mockNative.enabled).toBe(true);
});

test("of two pauses, the line gives the later date, as the plan does", async () => {
  const day = (n: number) => format(addDays(new Date(), n), "yyyy-MM-dd");
  mockDays = { mon: "18:00" };
  mockPause = { until: day(1) };
  Object.assign(mockNative, { enabled: true, resumeDate: day(7) });
  await mount();
  const later = format(addDays(new Date(), 7), "MMM d");
  expect(screen.getByText(new RegExp(`^Paused.*${later}`))).toBeTruthy();
});

test("an oath given up elsewhere lowers the flame's bar, and swearing again warns", async () => {
  mockHeld = 12;
  mockQuota = 4;
  await mount();
  await fireEvent.press(screen.getByTestId("adventure-rhythm-oath"));
  expect(screen.queryByTestId("oath-flame-recount")).toBeNull();
  mockQuota = 2;
  await comeBack();
  expect(await screen.findByTestId("oath-flame-recount")).toBeTruthy();
});

test("sworn first, the oath's number is how many days are suggested", async () => {
  await mount();
  mockWeekly = { metric: "weekly_sessions", weeklyTarget: 2, fulfilledAt: null };
  await comeBack();
  await fireEvent.press(screen.getByTestId("adventure-rhythm-days"));
  await fireEvent.press(screen.getByTestId("rhythm-days-set"));
  await waitFor(() => expect(Object.keys(mockDays)).toHaveLength(2));
});

test("a screen reader hears the days in full", async () => {
  mockDays = { mon: "18:00", wed: "18:00" };
  mockNative.enabled = true;
  await mount();
  expect(screen.getByLabelText("Monday and Wednesday. Reminder at 18:00")).toBeTruthy();
});

test("a number touched and not sworn is forgotten: the sheet opens on the line's own", async () => {
  await mount();
  await fireEvent.press(screen.getByTestId("adventure-rhythm-oath"));
  await fireEvent.press(screen.getByTestId("rhythm-oath-4"));
  // The oath's sheet is the second of the two mounted.
  const close = screen.getAllByLabelText("Close").at(-1);
  assert(close);
  await fireEvent.press(close);
  await fireEvent.press(screen.getByTestId("adventure-rhythm-oath"));
  expect(screen.getByTestId("rhythm-oath-3").props["aria-checked"]).toBe(true);
});

test("two taps swear once", async () => {
  await mount();
  await fireEvent.press(screen.getByTestId("adventure-rhythm-oath"));
  const swear = screen.getByTestId("rhythm-oath-swear");
  await act(async () => {
    await Promise.all([fireEvent.press(swear), fireEvent.press(swear)]);
  });
  await waitFor(() => expect(mockSwear).toHaveBeenCalledTimes(1));
});
