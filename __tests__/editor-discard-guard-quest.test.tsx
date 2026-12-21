import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { Keyboard, StyleSheet } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";

import { QuestEditor } from "@/app/(tabs)/quests/edit";
import { interceptTabPress } from "@/components/common/useTabLeaveGuard";
import { rawColors } from "@/constants/rawColors";
import config from "@/tamagui.config";

/**
 * The quest editor's "discard your changes?" guard, driven the way the router drives it: the
 * `usePreventRemove` callback is captured (the other editor suites stub it away) and fired, and the
 * tab bar's half goes through `interceptTabPress`. Nothing here stubs the guard itself.
 */

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("@/i18n", () => ({ i18n: { changeLanguage: jest.fn(), t: (key: string) => key } }));
jest.mock("@/src/i18n/deviceLanguage", () => ({ getDevicePreferredAppLanguage: () => "en" }));

jest.mock("@/db", () => ({
  adventuresUsingQuest: jest.fn().mockResolvedValue([]),
  clearQuestConfig: jest.fn().mockResolvedValue(undefined),
  createQuestTemplate: jest.fn(),
  deleteQuest: jest.fn(),
  getQuestConfig: jest.fn().mockResolvedValue(null),
  getQuestTemplateById: jest.fn(),
  heroFirst: (rows: unknown[]) => rows,
  listExercises: jest.fn().mockResolvedValue([]),
  pickableExercises: (rows: unknown[]) => rows,
  preferences: { getRestDefault: jest.fn().mockResolvedValue(null) },
  REST_RANGE: { min: 5, max: 300 },
  ROUNDS_RANGE: { min: 1, max: 10 },
  saveQuestConfig: jest.fn(),
  setQuestExercises: jest.fn().mockResolvedValue(undefined),
  TARGET_RANGE: { min: 1, max: 100 },
  targetRangeFor: () => ({ min: 1, max: 100 }),
  USER_QUEST_AUTHOR: "hero",
  updateQuestMeta: jest.fn(),
}));

const mockRemove: { enabled: boolean; cb: (e: { repeat: () => void }) => void } = {
  enabled: false,
  cb: () => undefined,
};
let mockFocused = true;
const mockParams: { id?: string | string[] } = {};
const mockBack = jest.fn();
const mockReplace = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ back: mockBack, replace: mockReplace, push: jest.fn() }),
  useFocusEffect: (cb: () => void) => require("react").useEffect(cb, []),
  useLocalSearchParams: () => mockParams,
  useNavigation: () => ({
    isFocused: () => mockFocused,
    addListener: () => () => undefined,
    dispatch: jest.fn(),
  }),
  usePreventRemove: (enabled: boolean, cb: (e: { repeat: () => void }) => void) => {
    mockRemove.enabled = enabled;
    mockRemove.cb = cb;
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

const db = () =>
  require("@/db") as {
    adventuresUsingQuest: jest.Mock;
    deleteQuest: jest.Mock;
    getQuestTemplateById: jest.Mock;
    updateQuestMeta: jest.Mock;
  };

const template = {
  id: 7,
  enTitle: "Porch forge",
  frTitle: "Porch forge",
  enDescription: "",
  frDescription: "",
  rounds: 1,
  restSeconds: 30,
  roundRestSeconds: null,
  imagePath: null,
  exercises: [{ exerciseId: 1, baseTarget: { type: "reps", min: 5, max: 5 } }],
};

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
  return result;
}

/** An existing quest, opened and then edited, so the form is dirty. */
async function mountDirty() {
  mockParams.id = "7";
  db().getQuestTemplateById.mockResolvedValue(template);
  const editor = await mount();
  await waitFor(() => expect(editor.getByTestId("quest-name").props.value).toBe("Porch forge"));
  await fireEvent.changeText(editor.getByTestId("quest-name"), "Porch forge 2");
  return editor;
}

const leave = (repeat: () => void) =>
  act(async () => {
    mockRemove.cb({ repeat });
    await Promise.resolve();
  });
type Editor = Awaited<ReturnType<typeof mount>>;
// A block body: `act` must not wait on a handler that is a promise which never settles.
const press = (editor: Editor, id: string) =>
  act(async () => {
    fireEvent.press(editor.getByTestId(id)).catch(() => undefined);
    await Promise.resolve();
  });
const back = (editor: Editor) =>
  act(async () => {
    fireEvent(editor.getByTestId("confirm-dialog"), "requestClose");
    await Promise.resolve();
  });

const tabs = (navigate: jest.Mock) => ({
  getState: () => ({
    index: 0,
    routes: [
      { key: "a", name: "quests" },
      { key: "b", name: "index" },
    ],
  }),
  navigate,
});
const tapTab = async (navigate = jest.fn()) => {
  const preventDefault = jest.fn();
  await act(async () => {
    interceptTabPress({ target: "b", preventDefault }, tabs(navigate));
    await Promise.resolve();
  });
  return { preventDefault, navigate };
};

beforeEach(() => {
  jest.clearAllMocks();
  mockFocused = true;
  mockParams.id = undefined;
  db().adventuresUsingQuest.mockResolvedValue([]);
});

describe("quest editor, leaving a dirty form", () => {
  it("guards only a form that changed", async () => {
    mockParams.id = "7";
    db().getQuestTemplateById.mockResolvedValue(template);
    const editor = await mount();
    await waitFor(() => expect(editor.getByTestId("quest-name").props.value).toBe("Porch forge"));
    expect(mockRemove.enabled).toBe(false);
    await fireEvent.changeText(editor.getByTestId("quest-name"), "Porch forge 2");
    expect(mockRemove.enabled).toBe(true);
  });

  it("asks with the discard copy and does not leave", async () => {
    const editor = await mountDirty();
    const repeat = jest.fn();
    await leave(repeat);

    expect(editor.getByTestId("confirm-dialog")).toBeTruthy();
    expect(editor.getByText("quests.editor_discard_title")).toBeTruthy();
    expect(editor.getByText("quests.editor_discard_body")).toBeTruthy();
    expect(editor.getByText("quests.editor_discard")).toBeTruthy();
    expect(editor.getByText("common.cancel")).toBeTruthy();
    expect(repeat).not.toHaveBeenCalled();
  });

  it("lets a removal through silently when the screen is not focused", async () => {
    const editor = await mountDirty();
    mockFocused = false;
    const repeat = jest.fn();
    await leave(repeat);

    expect(repeat).toHaveBeenCalledTimes(1);
    expect(editor.queryByTestId("confirm-dialog")).toBeNull();
  });

  it("lets a removal through silently while its own save is in flight", async () => {
    const editor = await mountDirty();
    db().updateQuestMeta.mockReturnValue(new Promise(() => undefined));
    await press(editor, "quest-save");
    const repeat = jest.fn();
    await leave(repeat);

    expect(repeat).toHaveBeenCalledTimes(1);
    expect(editor.queryByTestId("confirm-dialog")).toBeNull();
  });

  it("dismisses the keyboard, then repeats, when the hero confirms", async () => {
    const editor = await mountDirty();
    const order: string[] = [];
    const dismiss = jest.spyOn(Keyboard, "dismiss").mockImplementation(() => {
      order.push("dismiss");
    });
    await leave(() => order.push("repeat"));
    await press(editor, "confirm-dialog-confirm");

    expect(order).toEqual(["dismiss", "repeat"]);
    expect(editor.queryByTestId("confirm-dialog")).toBeNull();
    dismiss.mockRestore();
  });

  it("keeps the hero on the form when they cancel", async () => {
    const editor = await mountDirty();
    const repeat = jest.fn();
    await leave(repeat);
    await press(editor, "confirm-dialog-cancel");

    expect(repeat).not.toHaveBeenCalled();
    expect(editor.queryByTestId("confirm-dialog")).toBeNull();
  });

  it("hardware back on the question closes it and leaves nothing behind", async () => {
    const editor = await mountDirty();
    const repeat = jest.fn();
    await leave(repeat);
    await back(editor);

    expect(editor.queryByTestId("confirm-dialog")).toBeNull();
    expect(repeat).not.toHaveBeenCalled();
  });

  it("a failed save asks again on the next removal", async () => {
    const editor = await mountDirty();
    db().updateQuestMeta.mockRejectedValue(new Error("disk"));
    await press(editor, "quest-save");
    expect(await editor.findByText("errors.generic")).toBeTruthy();
    expect(editor.getByText("common.close")).toBeTruthy();
    await press(editor, "confirm-dialog-confirm");

    const repeat = jest.fn();
    await leave(repeat);
    expect(editor.getByText("quests.editor_discard_title")).toBeTruthy();
    expect(repeat).not.toHaveBeenCalled();
  });

  it("hardware back on a message closes it", async () => {
    const editor = await mountDirty();
    db().updateQuestMeta.mockRejectedValue(new Error("disk"));
    await press(editor, "quest-save");
    expect(await editor.findByText("errors.generic")).toBeTruthy();
    await back(editor);

    expect(editor.queryByTestId("confirm-dialog")).toBeNull();
  });
});

describe("quest editor, the delete question", () => {
  it("is destructive, and hardware back deletes nothing", async () => {
    const editor = await mountDirty();
    await press(editor, "quest-delete");
    expect(await editor.findByText("quests.editor_delete_body")).toBeTruthy();
    expect(
      StyleSheet.flatten(editor.getByTestId("confirm-dialog-confirm").props.style).backgroundColor,
    ).toBe(rawColors.error);
    await back(editor);

    expect(editor.queryByTestId("confirm-dialog")).toBeNull();
    expect(db().deleteQuest).not.toHaveBeenCalled();
  });

  it("a failed delete asks again on the next removal", async () => {
    const editor = await mountDirty();
    db().deleteQuest.mockRejectedValue(new Error("locked"));
    await press(editor, "quest-delete");
    await editor.findByText("quests.editor_delete_body");
    await press(editor, "confirm-dialog-confirm");
    expect(await editor.findByText("errors.generic")).toBeTruthy();
    await press(editor, "confirm-dialog-confirm");

    const repeat = jest.fn();
    await leave(repeat);
    expect(editor.getByText("quests.editor_discard_title")).toBeTruthy();
    expect(repeat).not.toHaveBeenCalled();
  });

  it("while the delete is in flight a removal goes through silently", async () => {
    const editor = await mountDirty();
    db().deleteQuest.mockReturnValue(new Promise(() => undefined));
    await press(editor, "quest-delete");
    await editor.findByText("quests.editor_delete_body");
    await press(editor, "confirm-dialog-confirm");

    const repeat = jest.fn();
    await leave(repeat);
    expect(repeat).toHaveBeenCalledTimes(1);
  });
});

describe("quest editor, a press on another tab", () => {
  it("asks first, and the answer runs go() without touching the keyboard", async () => {
    const editor = await mountDirty();
    const dismiss = jest.spyOn(Keyboard, "dismiss").mockImplementation(() => undefined);
    const { preventDefault, navigate } = await tapTab();

    expect(preventDefault).toHaveBeenCalled();
    expect(editor.getByText("quests.editor_discard_title")).toBeTruthy();
    expect(navigate).not.toHaveBeenCalled();
    await press(editor, "confirm-dialog-confirm");

    expect(navigate).toHaveBeenCalledWith("index");
    expect(dismiss).not.toHaveBeenCalled();
    // The skip is set: a second press goes straight through.
    expect((await tapTab()).preventDefault).not.toHaveBeenCalled();
    dismiss.mockRestore();
  });

  it("cancel keeps the hero on the form", async () => {
    const editor = await mountDirty();
    const { navigate } = await tapTab();
    await press(editor, "confirm-dialog-cancel");

    expect(navigate).not.toHaveBeenCalled();
    expect((await tapTab()).preventDefault).toHaveBeenCalled();
  });
});

describe("quest editor, the quest-new door (returnOnSave)", () => {
  it("registers no tab guard, but the remove guard still asks", async () => {
    const editor = await mount(true);
    await fireEvent.changeText(editor.getByTestId("quest-name"), "Dawn");

    expect(mockRemove.enabled).toBe(true);
    expect((await tapTab()).preventDefault).not.toHaveBeenCalled();
    const repeat = jest.fn();
    await leave(repeat);
    expect(editor.getByText("quests.editor_discard_title")).toBeTruthy();
    expect(repeat).not.toHaveBeenCalled();
  });
});

describe("quest editor, the id param", () => {
  const opened = () => db().getQuestTemplateById.mock.calls.map((c) => c[0]);
  beforeEach(() => db().getQuestTemplateById.mockResolvedValue(null));

  it.each([
    [undefined, []],
    ["9", [9]],
    [["9", "x"], [9]],
    ["abc", []],
    ["", [0]],
  ])("%j opens %j", async (id, calls) => {
    mockParams.id = id;
    await mount();
    expect(opened()).toEqual(calls);
  });

  it("is ignored by the quest-new door", async () => {
    mockParams.id = "9";
    await mount(true);
    expect(opened()).toEqual([]);
  });
});

describe("quest editor, the name and story fields", () => {
  it("the name is labelled, hinted, red with a live line once refused empty", async () => {
    const editor = await mount();
    const field = () => editor.getByTestId("quest-name");
    expect(editor.getByText("quests.editor_name")).toBeTruthy();
    expect(field().props.placeholder).toBe("quests.editor_name_placeholder");
    const style = () => StyleSheet.flatten(field().props.style);
    expect(style().borderTopColor).toBe(rawColors.borderStrong);

    await press(editor, "quest-save");
    expect(style().borderTopColor).toBe(rawColors.error);
    const line = editor.getByTestId("quest-name-error");
    expect(line).toHaveTextContent("quests.editor_incomplete_name");
    expect(line.props.accessibilityLiveRegion).toBe("polite");

    await fireEvent.changeText(field(), "Dawn");
    expect(editor.queryByTestId("quest-name-error")).toBeNull();
  });

  it("the story is labelled, capped at 280 and takes several lines", async () => {
    const editor = await mount();
    const story = editor.getByTestId("quest-description");
    expect(editor.getByText("quests.editor_description")).toBeTruthy();
    expect(story.props.placeholder).toBe("quests.editor_description_placeholder");
    expect(story.props.maxLength).toBe(280);
    expect(story.props.multiline).toBe(true);
    expect(StyleSheet.flatten(story.props.style).paddingTop).toBe(8);
  });
});
