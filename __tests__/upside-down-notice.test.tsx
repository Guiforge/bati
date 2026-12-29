import assert from "node:assert/strict";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";

import { UpsideDownNotice } from "@/components/session/UpsideDownNotice";
import type { Exercise } from "@/db/exercises";
import type { Quest } from "@/db/quests";
import { useSessionStore } from "@/stores/session";
import { useSettingsStore } from "@/stores/settings";
import config from "@/tamagui.config";

const TITLE = "You're about to go upside down";

const mockSeen = { value: false };
const mockSetSeen = jest.fn();

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("@/db", () => ({ preferences: {} }));
jest.mock("@/db/quests", () => ({}));
jest.mock("@/db/preferences", () => ({
  preferences: {
    getUpsideDownNoticeSeen: () => Promise.resolve(mockSeen.value),
    setUpsideDownNoticeSeen: () => {
      mockSetSeen();
      return Promise.resolve();
    },
    getSetAsideExercises: () => Promise.resolve([]),
    getSavedSession: jest.fn().mockResolvedValue(null),
    setSavedSession: jest.fn().mockResolvedValue(undefined),
  },
}));
jest.mock("@/db/exercises", () => ({
  listExercises: () => Promise.resolve([{ id: 7, enName: "Push-ups", creator: "Admin" }]),
  officialByName: () => mockPush(),
  ADMIN_CREATOR: "Admin",
}));
jest.mock("@/db/gps", () => ({ appendPoints: jest.fn() }));
jest.mock("@/modules/bati-location", () => ({
  isAvailable: () => false,
  start: () => false,
  stop: () => undefined,
  addListener: () => ({ remove: () => undefined }),
}));
jest.mock("@/src/sounds", () => ({ playCue: jest.fn(), warm: jest.fn() }));
jest.mock("@/src/i18n/deviceLanguage", () => ({ getDevicePreferredAppLanguage: () => "en" }));
jest.mock("expo-router", () => ({ usePathname: () => "/session" }));

import "@/i18n";

const movement = (id: number, enName: string, measure: "reps" | "time", difficulty: string) =>
  ({
    id,
    enName,
    frName: enName,
    creator: "Admin",
    difficulty,
    measure,
    style: "calisthenics",
    perSide: false,
    muscles: [],
  }) as unknown as Exercise;

const mockPush = () => movement(7, "Push-ups", "reps", "medium");
const hspu = movement(1, "Handstand Push-Up", "reps", "hard");
const squat = movement(2, "Squat", "reps", "medium");

async function mount(exercise: Exercise, status: "running" | "paused" = "running") {
  useSettingsStore.setState({ language: "en", reducedMotion: true });
  useSessionStore.setState({
    quest: {
      id: 1,
      rounds: 3,
      exercises: [
        {
          id: 1,
          exercise,
          images: [],
          target: { type: "reps", value: 1 },
          band: { type: "reps", min: 1, max: 1, easier: { min: 6, max: 10 } },
        },
      ],
    } as unknown as Quest,
    status,
    userLevel: "medium",
    currentRoundIndex: 0,
    currentExerciseIndex: 0,
    results: [],
  });
  await act(async () => {
    await render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 0, left: 0, right: 0, bottom: 0 },
        }}
      >
        <TamaguiProvider config={config} defaultTheme="dark">
          <UpsideDownNotice exercise={exercise} />
        </TamaguiProvider>
      </SafeAreaProvider>,
    );
  });
}

beforeEach(() => {
  mockSeen.value = false;
  mockSetSeen.mockClear();
});

test("stops the clock and is remembered once answered, not before", async () => {
  await mount(hspu);
  expect(screen.getByText(TITLE)).toBeTruthy();
  expect(useSessionStore.getState().status).toBe("paused");
  // Killed here, the app has not been answered: the next launch asks again.
  expect(mockSetSeen).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByText("Continue"));
  expect(mockSetSeen).toHaveBeenCalledTimes(1);
  // `seen` still reads false here: a slow write must not bring the notice back.
  expect(useSessionStore.getState().status).toBe("running");
});

test("the other answer swaps the movement, with a set worth doing", async () => {
  await mount(hspu);
  await fireEvent.press(screen.getByText("Do this instead: Push-ups"));
  const slot = useSessionStore.getState().quest?.exercises[0];
  assert(slot);
  expect(slot.exercise.id).toBe(7);
  expect(slot.target).toEqual({ type: "reps", value: 8 });
  // The next session turns them over again: it has to ask again.
  expect(mockSetSeen).not.toHaveBeenCalled();
  expect(useSessionStore.getState().status).toBe("running");
});

test("says nothing a second time", async () => {
  mockSeen.value = true;
  await mount(hspu);
  expect(screen.queryByText(TITLE)).toBeNull();
  expect(useSessionStore.getState().status).toBe("running");
});

test("says nothing on a movement with the feet down", async () => {
  await mount(squat);
  expect(screen.queryByText(TITLE)).toBeNull();
});

test("a session recovered in pause is asked when it resumes", async () => {
  await mount(hspu, "paused");
  expect(screen.queryByText(TITLE)).toBeNull();
  await act(async () => {
    useSessionStore.getState().resumeSession();
    await Promise.resolve();
  });
  expect(screen.getByText(TITLE)).toBeTruthy();
});

test("closed without an answer, it stays quiet for this session and asks again in the next", async () => {
  useSessionStore.setState({ startTime: 1000 });
  await mount(hspu);
  await fireEvent.press(screen.getByLabelText("Close"));
  expect(mockSetSeen).not.toHaveBeenCalled();
  expect(useSessionStore.getState().status).toBe("running");

  await screen.unmount();
  await mount(hspu);
  expect(screen.queryByText(TITLE)).toBeNull();

  await screen.unmount();
  useSessionStore.setState({ startTime: 2000 });
  await mount(hspu);
  expect(screen.getByText(TITLE)).toBeTruthy();
});

// The session's own back handler answers first: it resumes, and the notice used to pause it again.
test("the back button closes it too, without a loop", async () => {
  useSessionStore.setState({ startTime: 3000 });
  await mount(hspu);
  expect(useSessionStore.getState().status).toBe("paused");
  await act(async () => {
    useSessionStore.getState().resumeSession();
    await Promise.resolve();
  });
  await act(async () => {
    await Promise.resolve();
  });
  expect(useSessionStore.getState().status).toBe("running");
  expect(mockSetSeen).not.toHaveBeenCalled();
});
