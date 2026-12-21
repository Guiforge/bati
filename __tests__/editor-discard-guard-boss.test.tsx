import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { Keyboard, StyleSheet } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";

import BossEditor from "@/app/bosses/edit";
import { interceptTabPress } from "@/components/common/useTabLeaveGuard";
import { rawColors } from "@/constants/rawColors";
import config from "@/tamagui.config";

/**
 * The boss editor's "discard your changes?" guard, driven the way the router drives it: the
 * `usePreventRemove` callback is captured (the other editor suites stub it away) and fired.
 * The boss editor registers no tab guard. Nothing here stubs the guard itself.
 */

jest.mock("@/i18n", () => ({ i18n: { changeLanguage: jest.fn(), t: (key: string) => key } }));
jest.mock("@/src/i18n/deviceLanguage", () => ({ getDevicePreferredAppLanguage: () => "en" }));
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));

const mockBack = jest.fn();
const mockParams: { id?: string | string[] } = {};
const mockRemove: { enabled: boolean; cb: (e: { repeat: () => void }) => void } = {
  enabled: false,
  cb: () => undefined,
};
let mockFocused = true;
jest.mock("expo-router", () => ({
  useRouter: () => ({ back: mockBack }),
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
jest.mock("@/stores/settings", () => ({
  useSettingsStore: (selector?: (s: { language: string; reducedMotion: boolean }) => unknown) => {
    const state = { language: "en", reducedMotion: false };
    return selector ? selector(state) : state;
  },
}));

const monster = (key: string) => ({
  key,
  bossImagePath: `assets/images/bosses/${key}.jpg`,
  weakness: null,
  resistance: null,
});
jest.mock("@/db/heroAdventures", () => ({
  listMonsters: jest
    .fn()
    .mockResolvedValue(["shadow_serpent", "iron_golem", "stone_golem"].map((k) => monster(k))),
  listOfferedMonsters: jest
    .fn()
    .mockResolvedValue(["shadow_serpent", "iron_golem"].map((k) => monster(k))),
}));
jest.mock("@/db/heroBosses", () => ({
  HeroBossInUseError: class extends Error {
    using: unknown[];
    constructor(using: unknown[] = []) {
      super("in use");
      this.using = using;
    }
  },
  adventuresUsingBoss: jest.fn().mockResolvedValue([]),
  createHeroBoss: jest.fn().mockResolvedValue(1),
  updateHeroBoss: jest.fn().mockResolvedValue(undefined),
  deleteHeroBoss: jest.fn().mockResolvedValue(undefined),
  getHeroBoss: jest.fn(),
  emptyHeroBossDraft: (m: string) => ({
    name: "",
    monster: m,
    weakness: null,
    resistance: null,
    lines: { intro: [], idle: [], crit: [], enrage: [], defeat: [] },
    art: {},
  }),
}));
jest.mock("expo-image-picker", () => ({
  launchImageLibraryAsync: jest
    .fn()
    .mockResolvedValue({ canceled: false, assets: [{ uri: "file:///album/boss.jpg" }] }),
  MediaTypeOptions: { Images: "Images" },
}));
jest.mock("@/src/exercisePhoto", () => ({
  encodePhoto: jest.fn().mockResolvedValue("data:image/jpeg;base64,BOSS"),
}));

type Editor = Awaited<ReturnType<typeof render>>;
const bosses = () => require("@/db/heroBosses") as Record<string, jest.Mock>;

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
          <BossEditor />
        </TamaguiProvider>
      </SafeAreaProvider>,
    );
  });
  await waitFor(() => expect(result.getByTestId("boss-name")).toBeTruthy());
  return result;
}

const stored = {
  id: 4,
  uuid: "0192b000-0000-7000-8000-000000000004",
  name: "Gorgo",
  monster: "assets/images/bosses/stone_golem.jpg",
  monsterKey: "stone_golem",
  weakness: "chest",
  resistance: null,
  lines: { intro: [], idle: [], crit: [], enrage: [], defeat: [] },
  art: {},
  updatedAt: null,
};

/** An existing boss, opened and then renamed, so the form is dirty. */
async function mountDirty() {
  mockParams.id = "4";
  bosses().getHeroBoss?.mockResolvedValue(stored);
  const editor = await mount();
  await editor.findByDisplayValue("Gorgo");
  await fireEvent.changeText(editor.getByTestId("boss-name"), "Gorgo II");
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

beforeEach(() => {
  jest.clearAllMocks();
  mockFocused = true;
  mockParams.id = undefined;
  bosses().adventuresUsingBoss?.mockResolvedValue([]);
  bosses().updateHeroBoss?.mockResolvedValue(undefined);
  bosses().deleteHeroBoss?.mockResolvedValue(undefined);
});

describe("boss editor, leaving a dirty form", () => {
  it("guards only a form that changed", async () => {
    mockParams.id = "4";
    bosses().getHeroBoss?.mockResolvedValue(stored);
    const editor = await mount();
    await editor.findByDisplayValue("Gorgo");
    expect(mockRemove.enabled).toBe(false);
    await fireEvent.changeText(editor.getByTestId("boss-name"), "Gorgo II");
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
    bosses().updateHeroBoss?.mockReturnValue(new Promise(() => undefined));
    await press(editor, "boss-save");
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
    bosses().updateHeroBoss?.mockRejectedValue(new Error("disk"));
    await press(editor, "boss-save");
    expect(await editor.findByText("boss_editor.save_failed")).toBeTruthy();
    expect(editor.getByText("common.close")).toBeTruthy();
    await press(editor, "confirm-dialog-confirm");

    const repeat = jest.fn();
    await leave(repeat);
    expect(editor.getByText("quests.editor_discard_title")).toBeTruthy();
    expect(repeat).not.toHaveBeenCalled();
  });

  it("hardware back on a message closes it", async () => {
    const editor = await mountDirty();
    bosses().updateHeroBoss?.mockRejectedValue(new Error("disk"));
    await press(editor, "boss-save");
    expect(await editor.findByText("boss_editor.save_failed")).toBeTruthy();
    await back(editor);

    expect(editor.queryByTestId("confirm-dialog")).toBeNull();
  });

  it("registers no tab guard", async () => {
    await mountDirty();
    const preventDefault = jest.fn();
    await act(async () => {
      interceptTabPress(
        { target: "b", preventDefault },
        {
          getState: () => ({
            index: 0,
            routes: [
              { key: "a", name: "bosses" },
              { key: "b", name: "index" },
            ],
          }),
          navigate: jest.fn(),
        },
      );
      await Promise.resolve();
    });
    expect(preventDefault).not.toHaveBeenCalled();
  });
});

describe("boss editor, the delete question", () => {
  it("is destructive, and hardware back deletes nothing", async () => {
    const editor = await mountDirty();
    await press(editor, "boss-delete");
    expect(await editor.findByText("boss_editor.delete_body")).toBeTruthy();
    expect(
      StyleSheet.flatten(editor.getByTestId("confirm-dialog-confirm").props.style).backgroundColor,
    ).toBe(rawColors.error);
    await back(editor);

    expect(editor.queryByTestId("confirm-dialog")).toBeNull();
    expect(bosses().deleteHeroBoss).not.toHaveBeenCalled();
  });

  it("a failed delete asks again on the next removal", async () => {
    const editor = await mountDirty();
    bosses().deleteHeroBoss?.mockRejectedValue(new Error("locked"));
    await press(editor, "boss-delete");
    await editor.findByText("boss_editor.delete_body");
    await press(editor, "confirm-dialog-confirm");
    expect(await editor.findByText("errors.generic")).toBeTruthy();
    await press(editor, "confirm-dialog-confirm");

    const repeat = jest.fn();
    await leave(repeat);
    expect(editor.getByText("quests.editor_discard_title")).toBeTruthy();
    expect(repeat).not.toHaveBeenCalled();
  });

  it("a delete refused because an adventure ends on it says so, and asks again after", async () => {
    const editor = await mountDirty();
    const InUse = bosses().HeroBossInUseError as unknown as new (using: unknown[]) => Error;
    bosses().deleteHeroBoss?.mockRejectedValue(
      new InUse([{ enTitle: "Tale", frTitle: "Tale", deTitle: "Tale", esTitle: "Tale" }]),
    );
    await press(editor, "boss-delete");
    await editor.findByText("boss_editor.delete_body");
    await press(editor, "confirm-dialog-confirm");
    expect(await editor.findByText("boss_editor.in_use_title")).toBeTruthy();
    expect(editor.queryByText("common.cancel")).toBeNull();
    await back(editor);
    expect(editor.queryByTestId("confirm-dialog")).toBeNull();

    const repeat = jest.fn();
    await leave(repeat);
    expect(editor.getByText("quests.editor_discard_title")).toBeTruthy();
    expect(repeat).not.toHaveBeenCalled();
  });

  it("while the delete is in flight a removal goes through silently", async () => {
    const editor = await mountDirty();
    bosses().deleteHeroBoss?.mockReturnValue(new Promise(() => undefined));
    await press(editor, "boss-delete");
    await editor.findByText("boss_editor.delete_body");
    await press(editor, "confirm-dialog-confirm");

    const repeat = jest.fn();
    await leave(repeat);
    expect(repeat).toHaveBeenCalledTimes(1);
  });
});

describe("boss editor, the id param", () => {
  const opened = () => bosses().getHeroBoss?.mock.calls.map((c) => c[0]);
  beforeEach(() => bosses().getHeroBoss?.mockResolvedValue(null));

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

describe("boss editor, the name field", () => {
  it("is labelled, capped, tall enough, and red with a live line once refused empty", async () => {
    const editor = await mount();
    const field = () => editor.getByTestId("boss-name");
    expect(editor.getByText("adventures.editor_boss_name")).toBeTruthy();
    expect(field().props.maxLength).toBe(40);
    const style = () => StyleSheet.flatten(field().props.style);
    expect(style().minHeight).toBe(44);
    expect(style().height).toBe("auto");
    expect(style().borderTopColor).toBe(rawColors.borderStrong);

    await press(editor, "boss-save");
    expect(style().borderTopColor).toBe(rawColors.error);
    const line = editor.getByTestId("boss-name-error");
    expect(line).toHaveTextContent("boss_editor.name_missing");
    expect(line.props.accessibilityLiveRegion).toBe("polite");

    await fireEvent.changeText(field(), "Gorgo");
    expect(editor.queryByTestId("boss-name-error")).toBeNull();
    expect(bosses().createHeroBoss).not.toHaveBeenCalled();
  });
});
