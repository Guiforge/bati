import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";

import { QuestEditor } from "@/app/(tabs)/quests/edit";
import { interceptTabPress } from "@/components/common/useTabLeaveGuard";
import "@/i18n";
import config from "@/tamagui.config";

/**
 * The quest form's two ways round the movement picker: "New exercise" in its header, and the root
 * `/quest-new` door that the adventure editor uses (`returnOnSave`). State is asserted: what the
 * writer got, not which screen came next.
 */

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));

const mockCreate = jest.fn().mockResolvedValue(7);
const mockList = jest.fn();
jest.mock("@/db", () => ({
  adventuresUsingQuest: jest.fn().mockResolvedValue([]),
  clearQuestConfig: jest.fn(),
  createQuestTemplate: (...args: unknown[]) => mockCreate(...args),
  deleteQuest: jest.fn(),
  getQuestConfig: jest.fn(),
  getQuestTemplateById: jest.fn().mockResolvedValue(null),
  heroFirst: (rows: unknown[]) => rows,
  isUserExercise: (e: { creator: string }) => e.creator !== "Admin",
  listExercises: () => mockList(),
  pickableExercises: (rows: unknown[]) => rows,
  preferences: { getRestDefault: jest.fn().mockResolvedValue(null) },
  REST_RANGE: { min: 5, max: 300 },
  ROUNDS_RANGE: { min: 1, max: 10 },
  saveQuestConfig: jest.fn(),
  setQuestExercises: jest.fn(),
  TARGET_RANGE: { min: 1, max: 100 },
  targetRangeFor: () => ({ min: 1, max: 100 }),
  USER_QUEST_AUTHOR: "hero",
  updateQuestMeta: jest.fn(),
}));

const mockParams: { id?: string } = { id: "99" };
const mockPush = jest.fn();
const mockBack = jest.fn();
const mockReplace = jest.fn();
const mockFocus: { current: () => void } = { current: () => undefined };
jest.mock("expo-router", () => ({
  useRouter: () => ({ back: mockBack, replace: mockReplace, push: mockPush }),
  useFocusEffect: (cb: () => void) => {
    mockFocus.current = cb;
    require("react").useEffect(cb, []);
  },
  useLocalSearchParams: () => mockParams,
  useNavigation: () => ({ addListener: () => () => undefined, dispatch: jest.fn() }),
  usePreventRemove: () => () => undefined,
}));
jest.mock("@/components/common/Toast", () => ({
  useToast: () => ({
    showError: jest.fn(),
    showSuccess: jest.fn(),
    showInfo: jest.fn(),
    showToast: jest.fn(),
  }),
}));
// The sheet is a modal the test cannot drive; its contract is `header` and `onPick`.
jest.mock("@/components/quests/ExercisePickerSheet", () => ({
  ExercisePickerSheet: ({
    exercises,
    onPick,
    header,
    open,
  }: {
    exercises: { id: number; enName: string }[];
    onPick: (e: unknown) => void;
    header: unknown;
    open: boolean;
  }) => {
    const { Text } = require("react-native");
    return open ? (
      <>
        {header}
        {exercises.map((e) => (
          <Text key={e.id} testID={`pick-${e.id}`} onPress={() => onPick(e)}>
            {e.enName}
          </Text>
        ))}
      </>
    ) : null;
  },
}));

const exercise = (id: number, creator: string, retiredAt: Date | null = null) => ({
  id,
  creator,
  retiredAt,
  enName: `Move ${id}`,
  frName: `Move ${id}`,
  deName: `Move ${id}`,
  esName: `Move ${id}`,
  ruName: `Move ${id}`,
  zhName: `Move ${id}`,
  imagePath: "assets/placeholder.webp",
  measure: null,
  style: "calisthenics",
});
const SEED = [exercise(1, "Admin"), exercise(2, "hero")];

async function mount(returnOnSave = false) {
  let result!: Awaited<ReturnType<typeof render>>;
  await act(async () => {
    result = await render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 0, left: 0, right: 0, bottom: 0 },
        }}
      >
        <TamaguiProvider config={config} defaultTheme="dark">
          <QuestEditor returnOnSave={returnOnSave} />
        </TamaguiProvider>
      </SafeAreaProvider>,
    );
  });
  await waitFor(() => expect(mockList).toHaveBeenCalled());
  return result;
}

const comeBack = () =>
  act(() => {
    mockFocus.current();
  });

async function leaveForTheMovementForm() {
  const editor = await mount();
  await fireEvent.changeText(editor.getByTestId("quest-name"), "Mine");
  await fireEvent.press(await editor.findByLabelText("Add an exercise"));
  await fireEvent.press(await editor.findByTestId("quest-new-exercise"));
  return editor;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockParams.id = "99";
  mockList.mockResolvedValue(SEED);
});

describe("New exercise from the quest form", () => {
  it("pushes the movement form, a root route", async () => {
    await leaveForTheMovementForm();
    expect(mockPush).toHaveBeenCalledWith("/exercises/new");
  });

  it("adds the movement the hero made on coming back, the rest of the draft intact", async () => {
    mockParams.id = undefined;
    const editor = await leaveForTheMovementForm();
    mockList.mockResolvedValue([...SEED, exercise(3, "hero")]);
    await comeBack();
    await waitFor(() => expect(editor.getByText("1. Move 3")).toBeTruthy());
    expect(editor.getByTestId("quest-name").props.value).toBe("Mine");
  });

  it("adds nothing when the hero comes back without making one, and reloads nothing", async () => {
    await mount();
    const loads = mockList.mock.calls.length;
    await comeBack();
    expect(mockList.mock.calls.length).toBe(loads);
  });

  it("adds nothing when more than one new movement arrived, or a seed or retired one", async () => {
    mockParams.id = undefined;
    const editor = await leaveForTheMovementForm();
    mockList.mockResolvedValue([
      ...SEED,
      exercise(3, "hero"),
      exercise(4, "hero"),
      exercise(5, "Admin"),
      exercise(6, "hero", new Date()),
    ]);
    await comeBack();
    await act(async () => undefined);
    expect(editor.queryByText(/^1\. /)).toBeNull();
  });
});

describe("the /quest-new door", () => {
  const save = async (editor: Awaited<ReturnType<typeof mount>>) => {
    await fireEvent.changeText(editor.getByTestId("quest-name"), "Mine");
    await fireEvent.press(editor.getByLabelText("Add an exercise"));
    await fireEvent.press(await editor.findByTestId("pick-1"));
    await fireEvent.press(editor.getByTestId("quest-save"));
  };

  it("goes back after creating instead of opening the quest, and ignores id", async () => {
    const editor = await mount(true);
    await save(editor);
    await waitFor(() => expect(mockCreate).toHaveBeenCalled());
    // Made for an adventure, so a limit on quests made by hand can tell (0098).
    expect(mockCreate.mock.calls[0]?.[0]).toMatchObject({ origin: "adventure" });
    expect(mockBack).toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
    // `id` is 99 in the params: a quest was created, not edited, and no delete is offered.
    expect(editor.queryByLabelText("Delete")).toBeNull();
  });

  it("the other door still opens the quest it created", async () => {
    mockParams.id = undefined;
    const editor = await mount(false);
    await save(editor);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/quests/7"));
    expect(mockCreate.mock.calls[0]?.[0]).toMatchObject({ origin: "created" });
    expect(mockBack).not.toHaveBeenCalled();
  });

  it("holds no tab-leave guard, so the draft underneath keeps its own", async () => {
    const editor = await mount(true);
    await fireEvent.changeText(editor.getByTestId("quest-name"), "Mine");
    const preventDefault = jest.fn();
    interceptTabPress(
      { target: "b", preventDefault },
      {
        getState: () => ({
          index: 0,
          routes: [
            { key: "a", name: "quests" },
            { key: "b", name: "index" },
          ],
        }),
        navigate: jest.fn(),
      },
    );
    expect(preventDefault).not.toHaveBeenCalled();
  });
});
