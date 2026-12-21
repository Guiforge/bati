import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { Keyboard } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";

import ExerciseEditor from "@/app/exercises/new";
import config from "@/tamagui.config";

/**
 * Two fields and a fold.
 *
 * The minimum a movement needs to exist is a name and how to do it. Everything else has a schema
 * default that is honest on its own — and the one that is not, an empty muscle list, is reported
 * out loud by the balance card rather than absorbed.
 */

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("@/db", () => ({ preferences: {} }));
jest.mock("@/i18n", () => ({ i18n: { changeLanguage: jest.fn(), t: (key: string) => key } }));
jest.mock("@/src/i18n/deviceLanguage", () => ({ getDevicePreferredAppLanguage: () => "en" }));

const mockCreate = jest.fn().mockResolvedValue(42);
const mockUpdate = jest.fn().mockResolvedValue(undefined);
const mockGetById = jest.fn().mockResolvedValue(null);

// Lazy wrappers, not `createUserExercise: mockCreate`: the `import` of the screen above is
// hoisted over these `const`s, so the factory runs while they are still undefined and the screen
// would bind `undefined` for the whole test file.
jest.mock("@/db/exercises", () => ({
  createUserExercise: (...args: unknown[]) => mockCreate(...args),
  updateUserExercise: (...args: unknown[]) => mockUpdate(...args),
  getExerciseById: (...args: unknown[]) => mockGetById(...args),
  isUserExercise: (ex: { creator: string }) => ex.creator !== "Admin",
  listExercises: async () => [
    {
      id: 900,
      creator: "Admin",
      enName: "Wall Sit",
      frName: "Chaise",
      deName: null,
      esName: null,
      ruName: null,
      zhName: null,
    },
  ],
  SECONDS_PER_REP_RANGE: { min: 1, max: 10 },
  DEFAULT_USER_EXERCISE_DRAFT: {
    muscles: [],
    style: "strength",
    difficulty: "medium",
    equipment: "none",
    pattern: null,
    measure: "reps",
    secondsPerRep: 3,
    imagePath: "assets/placeholder.webp",
  },
}));

const mockBack = jest.fn();
const mockParams: { id?: string } = {};
// What the screen last told `usePreventRemove`: whether to hold a removal, and what to do then.
type Prevented = { data: { action: unknown }; repeat: () => void };
let mockGuard: { prevent: boolean; onPrevented?: (e: Prevented) => void } = { prevent: false };
const mockNavigation = { dispatch: jest.fn() };
jest.mock("expo-router", () => ({
  useNavigation: () => mockNavigation,
  usePreventRemove: (prevent: boolean, onPrevented?: (e: Prevented) => void) => {
    mockGuard = { prevent, onPrevented };
    return () => undefined;
  },
  useRouter: () => ({
    back: (...args: unknown[]) => mockBack(...args),
    replace: jest.fn(),
    push: jest.fn(),
  }),
  useLocalSearchParams: () => mockParams,
}));

const mockShowError = jest.fn();
jest.mock("@/components/common/Toast", () => ({
  useToast: () => ({
    showError: (...args: unknown[]) => mockShowError(...args),
    showSuccess: jest.fn(),
    showInfo: jest.fn(),
    showToast: jest.fn(),
  }),
}));

async function mountEditor() {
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
          <ExerciseEditor />
        </TamaguiProvider>
      </SafeAreaProvider>,
    );
  });
  return result;
}

describe("exercise editor", () => {
  beforeEach(() => {
    mockBack.mockClear();
    mockCreate.mockClear();
    mockUpdate.mockClear();
    mockShowError.mockClear();
    mockGetById.mockResolvedValue(null);
    delete mockParams.id;
    mockGuard = { prevent: false };
  });

  /** A back press, the way expo-router plays it: through unless held, and held until `repeat`. */
  const leave = async () => {
    let left = !mockGuard.prevent;
    const action = { type: "GO_BACK" };
    await act(() => {
      if (left) return;
      mockGuard.onPrevented?.({
        data: { action },
        repeat: () => {
          left = true;
          mockNavigation.dispatch(action);
        },
      });
    });
    return left;
  };

  it("asks before dropping a typed name, and not before an untouched form", async () => {
    const editor = await mountEditor();
    expect(await leave()).toBe(true);

    await act(async () => fireEvent.changeText(editor.getByTestId("exercise-name"), "Archer"));
    expect(await leave()).toBe(false);
    expect(editor.getByText("quests.editor_discard_title")).toBeTruthy();
  });

  it("leaves on discard without touching the keyboard", async () => {
    const editor = await mountEditor();
    const dismiss = jest.spyOn(Keyboard, "dismiss").mockImplementation(() => undefined);
    await act(async () => fireEvent.changeText(editor.getByTestId("exercise-name"), "Archer"));
    expect(await leave()).toBe(false);
    await act(async () => fireEvent.press(editor.getByText("quests.editor_discard")));

    expect(mockNavigation.dispatch).toHaveBeenCalledWith({ type: "GO_BACK" });
    expect(dismiss).not.toHaveBeenCalled();
    dismiss.mockRestore();
  });

  it("says when the catalogue already has the name, whatever the case, and still saves", async () => {
    const editor = await mountEditor();
    await act(async () => fireEvent.changeText(editor.getByTestId("exercise-name"), "Archer"));
    expect(editor.queryByTestId("exercise-name-taken")).toBeNull();

    await act(async () => fireEvent.changeText(editor.getByTestId("exercise-name"), " wall sit "));
    await waitFor(() => expect(editor.getByTestId("exercise-name-taken")).toBeTruthy());
    await act(async () => fireEvent.press(editor.getByTestId("exercise-save")));
    await waitFor(() => expect(mockCreate).toHaveBeenCalled());
  });

  it("lets its own save leave without asking", async () => {
    const editor = await mountEditor();
    await act(async () => fireEvent.changeText(editor.getByTestId("exercise-name"), "Archer"));
    await act(async () => fireEvent.press(editor.getByTestId("exercise-save")));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(await leave()).toBe(true);
    expect(editor.queryByText("quests.editor_discard_title")).toBeNull();
  });

  it("saves with nothing but a name and a how-to", async () => {
    const editor = await mountEditor();

    await act(async () =>
      fireEvent.changeText(editor.getByTestId("exercise-name"), "Archer Squat"),
    );
    await act(async () =>
      fireEvent.changeText(
        editor.getByTestId("exercise-description"),
        "Wide stance, shift over one leg.",
      ),
    );
    await act(async () => fireEvent.press(editor.getByTestId("exercise-save")));

    await waitFor(() => {
      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Archer Squat",
          description: "Wide stance, shift over one leg.",
          muscles: [],
          style: "strength",
          secondsPerRep: 3,
        }),
      );
    });
    expect(mockBack).toHaveBeenCalled();
  });

  // "Seconds per rep" under "Measured in: Seconds" asked a question a hold has no answer to.
  it("hides seconds per rep for a movement measured in seconds, and keeps the stored value valid", async () => {
    const editor = await mountEditor();
    await act(async () => fireEvent.changeText(editor.getByTestId("exercise-name"), "Plank"));
    await act(async () => fireEvent.press(editor.getByTestId("exercise-details-toggle")));
    expect(editor.queryByText("exercise_editor.seconds_per_rep")).not.toBeNull();

    await act(async () => fireEvent.press(editor.getByTestId("exercise-measure-time")));
    expect(editor.queryByText("exercise_editor.seconds_per_rep")).toBeNull();

    await act(async () => fireEvent.press(editor.getByTestId("exercise-save")));
    await waitFor(() => {
      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({ measure: "time", secondsPerRep: 3 }),
      );
    });
  });

  it("refuses a blank name and says so", async () => {
    const editor = await mountEditor();

    await act(async () => fireEvent.changeText(editor.getByTestId("exercise-name"), "   "));
    await act(async () => fireEvent.press(editor.getByTestId("exercise-save")));

    expect(mockCreate).not.toHaveBeenCalled();
    expect(mockShowError).toHaveBeenCalled();
  });

  it("carries a muscle picked in the fold into the draft", async () => {
    const editor = await mountEditor();

    await act(async () =>
      fireEvent.changeText(editor.getByTestId("exercise-name"), "Horse Stance"),
    );
    await act(async () => fireEvent.press(editor.getByTestId("exercise-details-toggle")));
    await act(async () => fireEvent.press(editor.getByTestId("exercise-muscle-legs")));
    await act(async () => fireEvent.press(editor.getByTestId("exercise-save")));

    await waitFor(() => {
      expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ muscles: ["legs"] }));
    });
  });

  it("carries one side, then the other, into the draft", async () => {
    const editor = await mountEditor();

    await act(async () =>
      fireEvent.changeText(editor.getByTestId("exercise-name"), "Copenhagen Plank"),
    );
    await act(async () => fireEvent.press(editor.getByTestId("exercise-details-toggle")));
    await act(async () => fireEvent.press(editor.getByTestId("exercise-per-side")));
    await act(async () => fireEvent.press(editor.getByTestId("exercise-save")));

    await waitFor(() => {
      expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ perSide: true }));
    });
  });

  it("loads a hero movement for editing and updates it in place", async () => {
    mockParams.id = "7";
    mockGetById.mockResolvedValue({
      id: 7,
      enName: "Punch",
      frName: "Punch",
      enDescription: "Straight from the hip.",
      frDescription: "Straight from the hip.",
      imagePath: "assets/placeholder.webp",
      creator: "hero",
      difficulty: "medium",
      equipment: "none",
      style: "strength",
      secondsPerRep: 3,
      muscles: ["arms"],
      pattern: null,
      prerequisiteExerciseId: null,
      retiredAt: null,
    });

    const editor = await mountEditor();

    await waitFor(() => {
      expect(editor.getByTestId("exercise-name").props.value).toBe("Punch");
    });

    await act(async () => fireEvent.press(editor.getByTestId("exercise-save")));

    await waitFor(() => {
      expect(mockUpdate).toHaveBeenCalledWith(
        7,
        expect.objectContaining({ name: "Punch", muscles: ["arms"] }),
      );
    });
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("refuses to load seed content into the editor", async () => {
    mockParams.id = "1";
    mockGetById.mockResolvedValue({
      id: 1,
      enName: "Squat",
      frName: "Squat",
      enDescription: "",
      frDescription: "",
      imagePath: "",
      creator: "Admin",
      difficulty: "medium",
      equipment: "none",
      style: "strength",
      secondsPerRep: 3,
      muscles: [],
      pattern: "squat",
      prerequisiteExerciseId: null,
      retiredAt: null,
    });

    const editor = await mountEditor();

    // A content update must never be clobbered — the form stays empty rather than offering it.
    await waitFor(() => {
      expect(mockGetById).toHaveBeenCalled();
    });
    expect(editor.getByTestId("exercise-name").props.value).toBe("");
  });

  it("keeps the picture choices behind the preview, and picking one closes them", async () => {
    const editor = await mountEditor();

    // Collapsed: the preview is the whole control, so the form below starts at the name
    // rather than at a wall of thumbnails.
    expect(editor.queryByTestId("image-choice-lunge")).toBeNull();

    await act(async () => fireEvent.press(editor.getByTestId("image-choice-preview")));
    expect(editor.getByTestId("image-choice-lunge")).toBeTruthy();

    await act(async () => fireEvent.press(editor.getByTestId("image-choice-lunge")));
    expect(editor.queryByTestId("image-choice-lunge")).toBeNull();

    await act(async () =>
      fireEvent.changeText(editor.getByTestId("exercise-name"), "Squat de l'archer"),
    );
    await act(() => fireEvent.press(editor.getByTestId("exercise-save")));

    await waitFor(() => {
      expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ imagePath: "lunge" }));
    });
  });
});
