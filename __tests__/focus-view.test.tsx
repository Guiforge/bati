import { act, fireEvent, render } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";
import { FocusView } from "@/components/session/FocusView";
import type { Quest } from "@/db/quests";
import { useSessionStore } from "@/stores/session";
import config from "@/tamagui.config";

/**
 * Focus mode strips the session to its timer, its current set and its next exercise — and
 * nothing else. These cases render the stripped view itself, not the screen that chooses it:
 * the choosing is one conditional in `app/session.tsx`, and the store flag it reads is proved
 * in `store-session.test.ts`.
 */

jest.mock("@/hooks/useSetAside");
jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) =>
      options ? `${key}:${Object.values(options).join("/")}` : key,
  }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("@/db/quests", () => ({}));
jest.mock("@/db/preferences", () => ({
  preferences: {
    getSavedSession: jest.fn().mockResolvedValue(null),
    setSavedSession: jest.fn().mockResolvedValue(undefined),
    clearSavedSession: jest.fn().mockResolvedValue(undefined),
    getWarmupEnabled: jest.fn().mockResolvedValue(false),
    getOwnedEquipment: jest.fn().mockResolvedValue(null),
    getSetAsideExercises: jest.fn().mockResolvedValue([]),
  },
}));
jest.mock("@/db", () => ({ preferences: {} }));
jest.mock("@/src/i18n/deviceLanguage", () => ({ getDevicePreferredAppLanguage: () => "en" }));
jest.mock("expo-router", () => ({
  useRouter: () => ({ back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
}));
jest.mock("@/db/gps", () => ({ appendPoints: jest.fn().mockResolvedValue(undefined) }));
jest.mock("@/modules/bati-location", () => ({
  isAvailable: () => false,
  start: () => false,
  stop: () => undefined,
  addListener: () => ({ remove: () => undefined }),
}));
jest.mock("@/src/sounds", () => ({ playCue: jest.fn(), warm: jest.fn() }));
jest.mock("@/db/exercises", () => ({
  listExercises: () => Promise.resolve([]),
  officialByName: () => undefined,
  pickableExercises: (all: unknown[]) => all,
  checkForNewRungs: jest.fn(),
  ADMIN_CREATOR: "Admin",
}));

import "@/i18n";

const exercise = (id: number, enName: string, style = "strength") => ({
  id,
  enName,
  frName: enName,
  enDescription: null,
  frDescription: null,
  imagePath: "assets/images/exercises/walk.webp",
  creator: "Admin",
  difficulty: "easy",
  equipment: "none",
  style,
  secondsPerRep: 3,
  muscles: ["core"],
  pattern: "core",
  perSide: false,
  prerequisiteExerciseId: null,
  retiredAt: null,
});

const quest = {
  id: 1,
  enTitle: "Round",
  frTitle: "Ronde",
  rounds: 2,
  restSeconds: 30,
  exercises: [
    { exercise: exercise(1, "Pushups"), target: { type: "reps", value: 10 } },
    { exercise: exercise(2, "Squats"), target: { type: "reps", value: 10 } },
    { exercise: exercise(3, "Plank"), target: { type: "time", value: 60 } },
  ],
} as unknown as Quest;

async function mountFocus() {
  let result!: ReturnType<typeof render>;
  await act(() => {
    result = render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 0, left: 0, right: 0, bottom: 0 },
        }}
      >
        <TamaguiProvider config={config} defaultTheme="dark">
          <FocusView />
        </TamaguiProvider>
      </SafeAreaProvider>,
    );
  });
  return result;
}

describe("FocusView", () => {
  let mounted: Awaited<ReturnType<typeof render>> | null = null;

  beforeEach(() => {
    jest.useFakeTimers();
    useSessionStore.setState({
      quest,
      status: "running",
      currentRoundIndex: 0,
      currentExerciseIndex: 0,
      focusMode: true,
      results: [],
      timerStartTimestamp: Date.now() - 5000,
      timerDuration: 0,
      lastPauseTimestamp: null,
    });
  });

  afterEach(async () => {
    await mounted?.unmount();
    mounted = null;
    jest.useRealTimers();
    useSessionStore.setState({ quest: null, status: "idle", focusMode: false });
  });

  it("shows the timer, the current set and the next exercise, and nothing else of the screen", async () => {
    const view = await mountFocus();
    mounted = view;

    expect(view.getByTestId("focus-timer").props.children).toMatch(/^\d+:\d\d$/);
    expect(view.getByTestId("focus-current").props.children).toBe("Pushups");
    expect(view.getByTestId("focus-next").props.children).toBe("Squats");
    expect(view.getByTestId("focus-position").props.children).toEqual(
      expect.arrayContaining(["session.round_label:1/2", "session.exercise_label:1/3"]),
    );
    // No swap, no instructions, no ghost line, no calculators: the stripped view owns none
    // of the running view's testIDs.
    expect(view.queryByTestId("session-swap")).toBeNull();
    expect(view.queryByTestId("session-progress-bar")).toBeNull();
  });

  it("names the first exercise of the next round once the round is done", async () => {
    useSessionStore.setState({ currentExerciseIndex: 2 });
    const view = await mountFocus();
    mounted = view;

    expect(view.getByTestId("focus-current").props.children).toBe("Plank");
    expect(view.getByTestId("focus-next").props.children).toBe("Pushups");
  });

  it("says last set when there is no next exercise", async () => {
    useSessionStore.setState({ currentRoundIndex: 1, currentExerciseIndex: 2 });
    const view = await mountFocus();
    mounted = view;

    expect(view.getByTestId("focus-next").props.children).toBe("session.focus_last");
  });

  it("Done logs a counted set at its target", async () => {
    const view = await mountFocus();
    mounted = view;

    await fireEvent.press(view.getByTestId("focus-done"));

    const results = useSessionStore.getState().results;
    expect(results).toHaveLength(1);
    expect(results[0]?.result.value).toBe(10);
  });

  it("the toggle leaves focus mode", async () => {
    const view = await mountFocus();
    mounted = view;

    await fireEvent.press(view.getByTestId("focus-toggle"));

    expect(useSessionStore.getState().focusMode).toBe(false);
  });

  describe("while resting", () => {
    beforeEach(() => {
      useSessionStore.setState({
        status: "resting",
        currentExerciseIndex: 1,
        timerStartTimestamp: Date.now() - 5000,
        timerDuration: 30,
      });
    });

    it("shows the rest, the movement about to start, and the skip", async () => {
      const view = await mountFocus();
      mounted = view;

      expect(view.getByTestId("focus-current").props.children).toBe("session.focus_rest");
      expect(view.getByTestId("focus-next").props.children).toBe("Squats");
      expect(view.getByTestId("focus-skip-rest")).toBeTruthy();
      expect(view.queryByTestId("focus-done")).toBeNull();
    });

    it("skipping the rest starts the next movement", async () => {
      const view = await mountFocus();
      mounted = view;

      await fireEvent.press(view.getByTestId("focus-skip-rest"));

      expect(useSessionStore.getState().status).toBe("running");
    });
  });
});
