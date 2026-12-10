import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { Alert } from "react-native";
import { TamaguiProvider } from "tamagui";

import ExerciseDetails from "@/app/exercises/[id]";
import "@/i18n";
import config from "@/tamagui.config";

/**
 * Which of the two irreversible-looking buttons a hero is offered.
 *
 * Retire is the normal path; delete is the narrow one. Foreign keys are off on the device and
 * nine queries innerJoin `exercises`, so deleting a movement someone has already trained would
 * silently rewrite their volume, their village level and their records. The usage count is what
 * decides, and this asserts the screen actually asks it — not that a screen rendered.
 */

const mockGetExerciseById = jest.fn();
const mockGetExerciseUsage = jest.fn();

// Setting aside is not what this file is about.
jest.mock("@/hooks/useSetAside");
jest.mock("@/db/oaths", () => ({ getOath: () => Promise.resolve(null) }));

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({ id: "77" }),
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

jest.mock("@/components/common/Toast", () => ({
  useToast: () => ({
    showError: jest.fn(),
    showSuccess: jest.fn(),
    showInfo: jest.fn(),
    showToast: jest.fn(),
  }),
}));

jest.mock("@/db", () => ({
  preferences: { getSetAsideExercises: jest.fn().mockResolvedValue([]) },
  getExerciseById: (id: number) => mockGetExerciseById(id),
  getExerciseUsage: (id: number) => mockGetExerciseUsage(id),
  isUserExercise: (ex: { creator: string }) => ex.creator !== "Admin",
  retireUserExercise: jest.fn(),
  unretireUserExercise: jest.fn(),
  deleteUserExercise: jest.fn(),
}));

// The screen reads the hero's own numbers for this movement now, and `db/personalRecords` opens
// the database at import time. This file is about the hero's own actions, so the journal is empty.
jest.mock("@/db/personalRecords", () => ({
  getExerciseHistory: jest.fn().mockResolvedValue(new Map()),
  ghostKey: (id: number, type: string) => `${id}:${type}`,
}));

jest.mock("@/db/exercises", () => ({
  getChainTo: () => Promise.resolve(null),
  getNextProgression: () => Promise.resolve(null),
}));

const heroMovement = {
  id: 77,
  enName: "Archer Squat",
  frName: "Archer Squat",
  enDescription: "Wide stance, shift over one leg.",
  frDescription: "Wide stance, shift over one leg.",
  imagePath: "assets/placeholder.webp",
  creator: "hero",
  difficulty: "medium",
  equipment: "none",
  style: "strength",
  secondsPerRep: 3,
  muscles: ["legs"],
  pattern: null,
  prerequisiteExerciseId: null,
  retiredAt: null,
};

async function mountDetails() {
  let result!: ReturnType<typeof render>;
  await act(() => {
    result = render(
      <TamaguiProvider config={config} defaultTheme="dark">
        <ExerciseDetails />
      </TamaguiProvider>,
    );
  });
  return result;
}

describe("hero movement actions", () => {
  beforeEach(() => {
    mockGetExerciseById.mockResolvedValue(heroMovement);
    mockGetExerciseUsage.mockReset();
    jest.requireMock("@/db").preferences.getSetAsideExercises.mockResolvedValue([]);
  });

  it("offers delete only for a movement nothing has ever used", async () => {
    mockGetExerciseUsage.mockResolvedValue({ completedRows: 0, questRows: 0, preferenceRows: 0 });

    const screen = await mountDetails();

    await waitFor(() => expect(screen.getByTestId("exercise-delete")).toBeTruthy());
    expect(screen.queryByTestId("exercise-retire")).toBeNull();
  });

  it("offers retire instead once the movement has history", async () => {
    mockGetExerciseUsage.mockResolvedValue({ completedRows: 3, questRows: 0, preferenceRows: 0 });

    const screen = await mountDetails();

    await waitFor(() => expect(screen.getByTestId("exercise-retire")).toBeTruthy());
    expect(screen.queryByTestId("exercise-delete")).toBeNull();
  });

  it("offers retire when a quest still holds the movement, even with no results", async () => {
    mockGetExerciseUsage.mockResolvedValue({ completedRows: 0, questRows: 1, preferenceRows: 0 });

    const screen = await mountDetails();

    await waitFor(() => expect(screen.getByTestId("exercise-retire")).toBeTruthy());
  });

  it("offers retire when only a saved choice holds the movement", async () => {
    // A quest's swap and an oath's target are ids inside `user_preferences` JSON. This screen
    // used to name the two counts it knew about, so a third kind of reference read as "unused".
    mockGetExerciseUsage.mockResolvedValue({ completedRows: 0, questRows: 0, preferenceRows: 1 });

    const screen = await mountDetails();

    await waitFor(() => expect(screen.getByTestId("exercise-retire")).toBeTruthy());
    expect(screen.queryByTestId("exercise-delete")).toBeNull();
  });

  it("falls back to retire when the usage count cannot be read", async () => {
    // Unknown usage means the safe answer, not a missing button.
    mockGetExerciseUsage.mockRejectedValue(new Error("no database"));

    const screen = await mountDetails();

    await waitFor(() => expect(screen.getByTestId("exercise-retire")).toBeTruthy());
    expect(screen.queryByTestId("exercise-delete")).toBeNull();
  });

  it("offers nothing on seed content", async () => {
    mockGetExerciseById.mockResolvedValue({ ...heroMovement, creator: "Admin" });
    mockGetExerciseUsage.mockResolvedValue({ completedRows: 0, questRows: 0, preferenceRows: 0 });

    const screen = await mountDetails();

    await waitFor(() => expect(screen.getByText("Archer Squat")).toBeTruthy());
    expect(screen.queryByTestId("exercise-edit")).toBeNull();
    expect(screen.queryByTestId("exercise-delete")).toBeNull();
    expect(screen.queryByTestId("exercise-retire")).toBeNull();
  });

  it("offers only the way back on a retired movement", async () => {
    mockGetExerciseById.mockResolvedValue({ ...heroMovement, retiredAt: new Date() });
    mockGetExerciseUsage.mockResolvedValue({ completedRows: 0, questRows: 0, preferenceRows: 0 });

    const screen = await mountDetails();

    // "Retire" promised the door opens both ways; without this it was one-way and the
    // catalogue's "Retired" facet could find the movement without doing anything with it.
    await waitFor(() => expect(screen.getByTestId("exercise-restore")).toBeTruthy());
    expect(screen.queryByTestId("exercise-retire")).toBeNull();
    expect(screen.queryByTestId("exercise-delete")).toBeNull();
    expect(screen.getByTestId("exercise-edit")).toBeTruthy();
  });

  // "Don't suggest again" led a hero-made movement's page, above Edit (audit 2026-10-03). They
  // chose the movement; retire is theirs to use, and the page opens on Edit.
  it("leaves out 'Don't suggest again' on a hero movement and leads with Edit", async () => {
    mockGetExerciseUsage.mockResolvedValue({ completedRows: 0, questRows: 0, preferenceRows: 0 });

    const screen = await mountDetails();

    await waitFor(() => expect(screen.getByTestId("exercise-edit")).toBeTruthy());
    expect(screen.queryByTestId("exercise-set-aside")).toBeNull();
  });

  // Set aside before the button left hero movements: hiding the card took the only way back too.
  it("still lets a hero movement already set aside be put back", async () => {
    const { preferences } = jest.requireMock("@/db");
    preferences.getSetAsideExercises.mockResolvedValue([{ id: 77 }]);
    mockGetExerciseUsage.mockResolvedValue({ completedRows: 0, questRows: 0, preferenceRows: 0 });

    const screen = await mountDetails();

    await waitFor(() => expect(screen.getByTestId("exercise-put-back")).toBeTruthy());
  });

  it("still offers it on seed content", async () => {
    mockGetExerciseById.mockResolvedValue({ ...heroMovement, creator: "Admin" });
    mockGetExerciseUsage.mockResolvedValue({ completedRows: 0, questRows: 0, preferenceRows: 0 });

    const screen = await mountDetails();

    await waitFor(() => expect(screen.getByTestId("exercise-set-aside")).toBeTruthy());
  });

  it("offers 'This hurts' beside it on seed content", async () => {
    mockGetExerciseById.mockResolvedValue({ ...heroMovement, creator: "Admin" });
    mockGetExerciseUsage.mockResolvedValue({ completedRows: 0, questRows: 0, preferenceRows: 0 });

    const screen = await mountDetails();

    await waitFor(() => expect(screen.getByTestId("exercise-mark-painful")).toBeTruthy());
  });

  it("offers 'It stopped hurting' once marked painful, and no separate put-back", async () => {
    const { preferences } = jest.requireMock("@/db");
    preferences.getSetAsideExercises.mockResolvedValue([{ id: 77, at: 1, reason: "pain" }]);
    mockGetExerciseUsage.mockResolvedValue({ completedRows: 0, questRows: 0, preferenceRows: 0 });

    const screen = await mountDetails();

    // Unmarking puts it back: the two buttons would do the same thing, so there is one.
    await waitFor(() => expect(screen.getByTestId("exercise-unmark-painful")).toBeTruthy());
    expect(screen.queryByTestId("exercise-put-back")).toBeNull();
    expect(screen.queryByTestId("exercise-mark-painful")).toBeNull();
  });

  it("confirms in the app's own dialog, not the native alert", async () => {
    const alert = jest.spyOn(Alert, "alert");
    const { retireUserExercise } = jest.requireMock("@/db");
    retireUserExercise.mockResolvedValue(undefined);
    mockGetExerciseUsage.mockResolvedValue({ completedRows: 3, questRows: 0, preferenceRows: 0 });
    const screen = await mountDetails();
    await waitFor(() => expect(screen.getByTestId("exercise-retire")).toBeTruthy());

    await act(async () => fireEvent.press(screen.getByTestId("exercise-retire")));

    expect(alert).not.toHaveBeenCalled();
    expect(screen.getByText("Retire this exercise?")).toBeTruthy();
    expect(retireUserExercise).not.toHaveBeenCalled();

    await act(async () => fireEvent.press(screen.getByTestId("confirm-dialog-confirm")));
    expect(retireUserExercise).toHaveBeenCalledWith(77);
    alert.mockRestore();
  });

  it("cancels without acting", async () => {
    const { deleteUserExercise } = jest.requireMock("@/db");
    deleteUserExercise.mockClear();
    mockGetExerciseUsage.mockResolvedValue({ completedRows: 0, questRows: 0, preferenceRows: 0 });
    const screen = await mountDetails();
    await waitFor(() => expect(screen.getByTestId("exercise-delete")).toBeTruthy());

    await act(async () => fireEvent.press(screen.getByTestId("exercise-delete")));
    await act(async () => fireEvent.press(screen.getByTestId("confirm-dialog-cancel")));

    expect(deleteUserExercise).not.toHaveBeenCalled();
  });
});
