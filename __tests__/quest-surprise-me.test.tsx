import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { TamaguiProvider } from "tamagui";

import QuestsGallery from "@/app/(tabs)/quests/index";
import type { Exercise } from "@/db/exercises";
import "@/i18n";
import config from "@/tamagui.config";

/**
 * "Surprise me" on the Quests tab: the dice opens the time choice, Generate deals a workout
 * from the catalogue, saves it as one of the hero's quests, and opens it. When nothing fits
 * the time given, the hero is told so and nothing is saved.
 *
 * Mock setup follows `title-on-art.test.tsx`, which renders this same gallery.
 */

jest.mock("@/hooks/useSetAside");
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({}),
  useFocusEffect: (effect: () => void) => {
    const React = require("react");
    React.useEffect(effect, [effect]);
  },
}));
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("@/components/chorus/screenCues", () => ({
  useScreenGuide: jest.fn(),
  useAmbientVisit: jest.fn(),
}));
jest.mock("@/components/chorus/VillagerLine", () => ({ VillagerLine: () => null }));
jest.mock("@/hooks/useReminderPace", () => ({
  useReminderPace: () => null,
  adventureWeeksLabel: () => null,
}));
// The gallery's list is virtualized and measures nothing under jest: a plain map renders rows.
jest.mock("@legendapp/list/react-native", () => ({
  LegendList: ({
    data,
    renderItem,
  }: {
    data: unknown[];
    renderItem: (a: { item: unknown; index: number }) => React.ReactNode;
  }) => {
    const { Fragment, createElement } = require("react");
    return data.map((item, index) =>
      createElement(Fragment, { key: index }, renderItem({ item, index })),
    );
  },
}));

const mockCreate = jest.fn().mockResolvedValue(7);
const mockListExercises = jest.fn();
const mockShowError = jest.fn();
jest.mock("@/db", () => ({
  ...jest.requireActual("@/db"),
  listQuestTemplates: () => Promise.resolve([]),
  listExercises: () => mockListExercises(),
  previewQuests: () => Promise.resolve(new Map()),
  createQuestTemplate: (...args: unknown[]) => mockCreate(...args),
  preferences: {
    getOwnedEquipment: () => Promise.resolve(null),
    getSetAsideExercises: () => Promise.resolve([]),
  },
  USER_QUEST_AUTHOR: "hero",
}));
jest.mock("@/db/questConfig", () => ({
  getAllQuestConfigs: () => Promise.resolve(new Map()),
  startingDifficulty: () => "medium",
}));
jest.mock("@/db/preferences", () => ({
  preferences: { getTrainingLevel: async () => "regular" },
}));
jest.mock("@/db/favourites", () => ({
  getFavouriteQuestIds: () => Promise.resolve(new Set()),
  toggleFavouriteQuest: jest.fn(),
}));
jest.mock("@/src/plus", () => ({ canCreate: async () => true }));
jest.mock("@/components/common/Toast", () => ({
  useToast: () => ({ showError: mockShowError, showSuccess: jest.fn(), showInfo: jest.fn() }),
}));

function makeExercise(id: number): Exercise {
  return {
    id,
    uuid: null,
    enName: `Movement ${id}`,
    frName: `Mouvement ${id}`,
    deName: `Bewegung ${id}`,
    esName: `Movimiento ${id}`,
    ruName: `Движение ${id}`,
    zhName: `动作${id}`,
    enDescription: "",
    frDescription: "",
    deDescription: "",
    esDescription: "",
    ruDescription: "",
    zhDescription: "",
    imagePath: "assets/placeholder.webp",
    creator: "Admin",
    difficulty: "medium",
    equipment: "none",
    style: "calisthenics",
    secondsPerRep: 3,
    muscles: [],
    pattern: null,
    measure: "reps",
    perSide: false,
    locomotion: null,
    prerequisiteExerciseId: null,
    retiredAt: null,
  };
}

async function openSurprise() {
  await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <QuestsGallery />
    </TamaguiProvider>,
  );
  await fireEvent.press(await screen.findByTestId("quests-surprise-me"));
  await screen.findByTestId("quests-surprise-minutes-20");
}

/** Drain the async generate's setState calls before the next test mounts. */
async function flush() {
  await act(async () => undefined);
}

describe("Surprise me", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCreate.mockResolvedValue(7);
    mockListExercises.mockResolvedValue(Array.from({ length: 8 }, (_, i) => makeExercise(i + 1)));
  });

  it("saves the dealt workout as one of the hero's quests and opens it", async () => {
    await openSurprise();
    await fireEvent.press(screen.getByTestId("quests-surprise-generate"));

    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
    const saved = mockCreate.mock.calls[0]?.[0] as {
      author: string;
      rounds: number;
      exercises: { exerciseId: number }[];
    };
    expect(saved.author).toBe("hero");
    expect(saved.rounds).toBe(3);
    expect(saved.exercises.length).toBeGreaterThan(0);
    expect(saved.exercises.length).toBeLessThanOrEqual(6);
    expect(saved.exercises.map((s) => s.exerciseId).sort()).toEqual(
      [...new Set(saved.exercises.map((s) => s.exerciseId))].sort(),
    );
    expect(mockPush).toHaveBeenCalledWith("/quests/7");
    expect(mockShowError).not.toHaveBeenCalled();
    await flush();
  });

  it("picks the chosen time: ten minutes deals a shorter workout than thirty", async () => {
    await openSurprise();
    await fireEvent.press(screen.getByTestId("quests-surprise-minutes-10"));
    expect(screen.getByTestId("quests-surprise-minutes-10").props.accessibilityState).toEqual({
      selected: true,
    });
    await fireEvent.press(screen.getByTestId("quests-surprise-generate"));

    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
    const ten = mockCreate.mock.calls[0]?.[0] as {
      rounds: number;
      exercises: unknown[];
    };
    expect(ten.exercises.length).toBeLessThan(6);
    expect(ten.rounds).toBe(3);
    await flush();
  });

  it("says so and saves nothing when nothing fits the time", async () => {
    mockListExercises.mockResolvedValue([{ ...makeExercise(1), retiredAt: new Date() }]);
    await openSurprise();
    await fireEvent.press(screen.getByTestId("quests-surprise-generate"));

    await waitFor(() => expect(mockShowError).toHaveBeenCalledTimes(1));
    expect(mockCreate).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
    await flush();
  });
});
