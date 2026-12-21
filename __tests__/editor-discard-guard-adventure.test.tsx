import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { Keyboard, StyleSheet } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";

import AdventureEditor from "@/app/(tabs)/adventures/edit";
import { interceptTabPress } from "@/components/common/useTabLeaveGuard";
import { rawColors } from "@/constants/rawColors";
import config from "@/tamagui.config";

/**
 * The adventure editor's "discard your changes?" guard, driven the way the router drives it: the
 * `usePreventRemove` callback is captured (the other editor suites stub it away) and fired, and the
 * tab bar's half goes through `interceptTabPress`. Nothing here stubs the guard itself.
 */

jest.mock("@/i18n", () => ({ i18n: { changeLanguage: jest.fn(), t: (key: string) => key } }));
jest.mock("@/src/i18n/deviceLanguage", () => ({ getDevicePreferredAppLanguage: () => "en" }));
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));

const mockReplace = jest.fn();
const mockBack = jest.fn();
const mockDismissTo = jest.fn();
const mockParams: { id?: string | string[] } = {};
const mockPush = jest.fn();
const mockRemove: { enabled: boolean; cb: (e: { repeat: () => void }) => void } = {
  enabled: false,
  cb: () => undefined,
};
let mockFocused = true;
jest.mock("expo-router", () => ({
  useRouter: () => ({
    back: mockBack,
    dismissTo: mockDismissTo,
    replace: mockReplace,
    push: mockPush,
  }),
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
const mockShowSuccess = jest.fn();
jest.mock("@/components/common/Toast", () => ({
  useToast: () => ({
    showError: jest.fn(),
    showSuccess: mockShowSuccess,
    showInfo: jest.fn(),
    showToast: jest.fn(),
  }),
}));
jest.mock("@/hooks/useReminderPace", () => ({
  useReminderPace: () => null,
  adventureWeeksLabel: () => null,
}));
jest.mock("@/stores/settings", () => ({
  useSettingsStore: (selector?: (s: { language: string; reducedMotion: boolean }) => unknown) => {
    const state = { language: "en", reducedMotion: false };
    return selector ? selector(state) : state;
  },
}));

const quest = (id: number, title: string) => ({
  id,
  enTitle: title,
  frTitle: title,
  deTitle: title,
  esTitle: title,
  author: id > 100 ? "hero" : "Admin",
  imagePath: null,
  exercises: [],
});
const QUESTS = [quest(1, "Squire"), quest(2, "Ranger"), quest(101, "Porch forge")];

jest.mock("@/db", () => ({
  getRecentSessionHistory: jest.fn().mockResolvedValue([]),
  listExercises: jest.fn().mockResolvedValue([]),
  listQuestTemplates: jest.fn(),
  previewQuests: jest.fn().mockResolvedValue(new Map()),
  suggestDifficultyFromSessions: jest.fn().mockReturnValue({ level: "medium", adjusted: false }),
}));
jest.mock("@/db/bossFights", () => ({ bossHpForQuests: jest.fn().mockResolvedValue(321) }));
const mockOuting = jest.fn(() => false);
jest.mock("@/db/expeditions", () => ({ isOutingQuest: () => mockOuting() }));
jest.mock("@/db/preferences", () => ({ preferences: { getTrainingLevel: async () => "regular" } }));
jest.mock("@/db/questConfig", () => ({
  getAllQuestConfigs: async () => new Map(),
  startingDifficulty: () => "medium",
}));
jest.mock("@/db/quests", () => ({
  USER_QUEST_AUTHOR: "hero",
  isUserQuest: (q: { author: string }) => q.author === "hero",
  trainingFocus: () => ({ archetype: null, muscles: [] }),
}));
jest.mock("@/db/heroAdventures", () => {
  const monsters = [
    {
      key: "shadow_serpent",
      bossImagePath: "assets/images/bosses/shadow_serpent.jpg",
      weakness: "abs",
      resistance: "legs",
    },
    {
      key: "iron_golem",
      bossImagePath: "assets/images/bosses/iron_golem.jpg",
      weakness: "chest",
      resistance: "back",
    },
  ];
  return {
    ...jest.requireActual("@/db/heroAdventures"),
    createHeroAdventure: jest.fn().mockResolvedValue(5),
    updateHeroAdventure: jest.fn().mockResolvedValue(undefined),
    retireHeroAdventure: jest.fn().mockResolvedValue(undefined),
    loadHeroAdventureDraft: jest.fn(),
    listMonsters: jest.fn().mockResolvedValue(monsters),
    listOfferedMonsters: jest.fn().mockResolvedValue(monsters),
    recentSessionQuests: jest.fn().mockResolvedValue([]),
  };
});
const mockBosses = jest.fn();
jest.mock("@/db/heroBosses", () => ({ listHeroBosses: () => mockBosses() }));
// The sheet is a modal the test cannot drive; its contract is `onPick` of a quest.
jest.mock("@/components/adventures/QuestPickerSheet", () => ({
  QuestPickerSheet: ({
    quests,
    onPick,
    onCreate,
    open,
  }: {
    quests: { id: number; enTitle: string }[];
    onPick: (q: unknown) => void;
    onCreate: () => void;
    open: boolean;
  }) => {
    const { Text } = require("react-native");
    return open ? (
      <>
        <Text testID="quest-picker-new" onPress={onCreate}>
          New quest
        </Text>
        {quests.map((q) => (
          <Text key={q.id} testID={`pick-${q.id}`} onPress={() => onPick(q)}>
            {q.enTitle}
          </Text>
        ))}
      </>
    ) : null;
  },
}));

type Editor = Awaited<ReturnType<typeof render>>;
const hero = () => require("@/db/heroAdventures") as Record<string, jest.Mock>;

async function mount() {
  let result!: Editor;
  await act(async () => {
    result = await render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 0, left: 0, right: 0, bottom: 0 },
        }}
      >
        <TamaguiProvider config={config} defaultTheme="dark">
          <AdventureEditor />
        </TamaguiProvider>
      </SafeAreaProvider>,
    );
  });
  await waitFor(() => expect(hero().listMonsters).toHaveBeenCalled());
  return result;
}

const draft = {
  title: "Tale",
  description: "",
  imagePath: "the_golem",
  end: { kind: "route" },
  steps: [
    { questId: 1, narrative: "a", outro: "back" },
    { questId: 2, narrative: "b", outro: "" },
  ],
  frozen: false,
};

/** An existing adventure, opened and then renamed, so the form is dirty. */
async function mountDirty() {
  mockParams.id = "9";
  hero().loadHeroAdventureDraft?.mockResolvedValue(draft);
  const editor = await mount();
  await editor.findByDisplayValue("Tale");
  await fireEvent.changeText(editor.getByTestId("adventure-name"), "Tale 2");
  return editor;
}

const leave = (repeat: () => void) =>
  act(async () => {
    mockRemove.cb({ repeat });
    await Promise.resolve();
  });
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

const tapTab = async (navigate = jest.fn()) => {
  const preventDefault = jest.fn();
  await act(async () => {
    interceptTabPress(
      { target: "b", preventDefault },
      {
        getState: () => ({
          index: 0,
          routes: [
            { key: "a", name: "adventures" },
            { key: "b", name: "index" },
          ],
        }),
        navigate,
      },
    );
    await Promise.resolve();
  });
  return { preventDefault, navigate };
};

beforeEach(() => {
  jest.clearAllMocks();
  mockFocused = true;
  mockBosses.mockResolvedValue([]);
  mockParams.id = undefined;
  mockOuting.mockReturnValue(false);
  (require("@/db") as { listQuestTemplates: jest.Mock }).listQuestTemplates.mockResolvedValue(
    QUESTS,
  );
  hero().recentSessionQuests?.mockResolvedValue([]);
  hero().updateHeroAdventure?.mockResolvedValue(undefined);
  hero().retireHeroAdventure?.mockResolvedValue(undefined);
});

describe("adventure editor, leaving a dirty form", () => {
  it("guards only a form that changed", async () => {
    mockParams.id = "9";
    hero().loadHeroAdventureDraft?.mockResolvedValue(draft);
    const editor = await mount();
    await editor.findByDisplayValue("Tale");
    expect(mockRemove.enabled).toBe(false);
    await fireEvent.changeText(editor.getByTestId("adventure-name"), "Tale 2");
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
    hero().updateHeroAdventure?.mockReturnValue(new Promise(() => undefined));
    await press(editor, "adventure-save");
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
    hero().updateHeroAdventure?.mockRejectedValue(new Error("disk"));
    await press(editor, "adventure-save");
    expect(await editor.findByText("adventures.editor_error")).toBeTruthy();
    expect(editor.getByText("common.close")).toBeTruthy();
    await press(editor, "confirm-dialog-confirm");

    const repeat = jest.fn();
    await leave(repeat);
    expect(editor.getByText("quests.editor_discard_title")).toBeTruthy();
    expect(repeat).not.toHaveBeenCalled();
  });

  it("hardware back on a message closes it", async () => {
    const editor = await mountDirty();
    hero().updateHeroAdventure?.mockRejectedValue(new Error("disk"));
    await press(editor, "adventure-save");
    expect(await editor.findByText("adventures.editor_error")).toBeTruthy();
    await back(editor);

    expect(editor.queryByTestId("confirm-dialog")).toBeNull();
  });
});

describe("adventure editor, the retire question", () => {
  it("is not destructive, and hardware back retires nothing", async () => {
    const editor = await mountDirty();
    await press(editor, "editor-retire");
    expect(await editor.findByText("adventures.retire_body")).toBeTruthy();
    expect(editor.getByText("common.cancel")).toBeTruthy();
    expect(
      StyleSheet.flatten(editor.getByTestId("confirm-dialog-confirm").props.style).backgroundColor,
    ).not.toBe(rawColors.error);
    await back(editor);

    expect(editor.queryByTestId("confirm-dialog")).toBeNull();
    expect(hero().retireHeroAdventure).not.toHaveBeenCalled();
  });

  it("a failed retire asks again on the next removal", async () => {
    const editor = await mountDirty();
    hero().retireHeroAdventure?.mockRejectedValue(new Error("locked"));
    await press(editor, "editor-retire");
    await editor.findByText("adventures.retire_body");
    await press(editor, "confirm-dialog-confirm");
    expect(await editor.findByText("errors.generic")).toBeTruthy();
    await press(editor, "confirm-dialog-confirm");

    const repeat = jest.fn();
    await leave(repeat);
    expect(editor.getByText("quests.editor_discard_title")).toBeTruthy();
    expect(repeat).not.toHaveBeenCalled();
  });

  it("while the retire is in flight a removal goes through silently", async () => {
    const editor = await mountDirty();
    hero().retireHeroAdventure?.mockReturnValue(new Promise(() => undefined));
    await press(editor, "editor-retire");
    await editor.findByText("adventures.retire_body");
    await press(editor, "confirm-dialog-confirm");

    const repeat = jest.fn();
    await leave(repeat);
    expect(repeat).toHaveBeenCalledTimes(1);
  });
});

describe("adventure editor, a press on another tab", () => {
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

describe("adventure editor, the id param", () => {
  const opened = () => hero().loadHeroAdventureDraft?.mock.calls.map((c) => c[0]);
  beforeEach(() => hero().loadHeroAdventureDraft?.mockResolvedValue(null));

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
});

describe("adventure editor, the name and story fields", () => {
  it("the name is labelled, capped at 60, red with a live line once refused empty", async () => {
    const editor = await mount();
    const field = () => editor.getByTestId("adventure-name");
    expect(editor.getByText("adventures.editor_name")).toBeTruthy();
    expect(field().props.maxLength).toBe(60);
    const style = () => StyleSheet.flatten(field().props.style);
    expect(style().borderTopColor).toBe(rawColors.borderStrong);

    await press(editor, "adventure-save");
    expect(style().borderTopColor).toBe(rawColors.error);
    const line = editor.getByTestId("adventure-name-error");
    expect(line.props.accessibilityLiveRegion).toBe("polite");

    await fireEvent.changeText(field(), "Tale");
    expect(editor.queryByTestId("adventure-name-error")).toBeNull();
    expect(hero().createHeroAdventure).not.toHaveBeenCalled();
  });

  it("the story is labelled, capped at 280 and takes several lines", async () => {
    mockParams.id = "9";
    hero().loadHeroAdventureDraft?.mockResolvedValue({ ...draft, description: "A story." });
    const editor = await mount();
    const story = await editor.findByDisplayValue("A story.");
    expect(editor.getByText("adventures.editor_description")).toBeTruthy();
    expect(story.props.maxLength).toBe(280);
    expect(story.props.multiline).toBe(true);
    expect(StyleSheet.flatten(story.props.style).paddingTop).toBe(8);
  });
});
