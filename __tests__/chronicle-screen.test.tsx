import "./helpers/gestureRuntime";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { GestureHandlerRootView, State } from "react-native-gesture-handler";
import { fireGestureHandler, getByGestureTestId } from "react-native-gesture-handler/jest-utils";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";
import ChronicleScreen from "@/app/chronicle";
import { monthWords } from "@/components/chronicle/monthWords";
import { monthPanelOf, panelsOf } from "@/components/chronicle/panels";
import { Towers } from "@/components/chronicle/Towers";
import { getVillageTierAsset } from "@/constants/assetMap";
import type { Chronicle } from "@/db/chronicle";
import { bestMonth, catMonth } from "@/db/chroniclePanels";
import { i18n } from "@/i18n";
import config from "@/tamagui.config";

/**
 * The chronicle screen draws the year's card and sends exactly that picture. The figures
 * themselves are `getChronicle`'s (`__tests__/chronicle.test.ts`) and their list `chronicleStats`'s
 * (`__tests__/share-stats.test.ts`); here they are a fixed year.
 */
const mockGet = jest.fn();
const mockCapture = jest.fn();
const mockShare = jest.fn();
const mockShowError = jest.fn();
let mockParams: { span?: string } = {};
const mockMonthToOpen = jest.fn();
const mockSettings = { language: "en", distanceUnit: "metric" };

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock("expo-localization", () => ({
  getLocales: () => [{ languageCode: "en", languageTag: "en-US" }],
}));
jest.mock("@/stores/settings", () => ({
  useSettingsStore: (pick: (s: typeof mockSettings) => unknown) => pick(mockSettings),
}));
jest.mock("@/db/chronicle", () => ({
  ...jest.requireActual("@/db/chronicle"),
  getChronicle: (...args: unknown[]) => mockGet(...args),
  monthToOpen: (...args: unknown[]) => mockMonthToOpen(...args),
}));
jest.mock("expo-sharing", () => ({
  isAvailableAsync: () => Promise.resolve(true),
  shareAsync: (...args: unknown[]) => mockShare(...args),
}));
jest.mock("react-native-view-shot", () => ({
  captureRef: (...args: unknown[]) => mockCapture(...args),
}));
jest.mock("@/src/reportError", () => ({ reportError: jest.fn() }));
jest.mock("@/components/common/Toast", () => ({
  useToast: () => ({ showError: mockShowError, showSuccess: jest.fn() }),
}));

const year: Chronicle = {
  year: 2026,
  since: new Date(2026, 9, 8),
  to: new Date(2026, 11, 15),
  figures: {
    quests: 9,
    outings: 0,
    handOutings: 0,
    reps: 0,
    questSeconds: 5400,
    timedQuests: 9,
    outingSeconds: 0,
    leaguesM: 0,
    xp: 400,
    records: 2,
    latestRecord: null,
  },
  bosses: 0,
  longestFlame: 12,
  villageTier: 2,
  startTier: 2,
  months: [],
  exercise: null,
  kills: [],
  feat: null,
};

/** A year with something to say in every panel. */
const full: Chronicle = {
  ...year,
  startTier: 1,
  bosses: 3,
  months: [4, 0, 9, 6].map((sessions, i) => ({ start: new Date(2026, 8 + i, 1), sessions })),
  exercise: {
    exercise: {
      id: 1,
      enName: "Pull-ups",
      frName: "Tractions",
      deName: "Klimmzüge",
      esName: "Dominadas",
      ruName: "Подтягивания",
      zhName: "引体向上",
      imagePath: "pullups",
    },
    unit: "reps",
    from: 2,
    to: 8,
    perSide: false,
  },
  kills: [
    { adventureId: 1, title: { en: "Emberscale" } as never, imagePath: "fire_dragon", times: 2 },
    { adventureId: 2, title: { en: "Rootfather" } as never, imagePath: "stone_golem", times: 1 },
  ],
  feat: { kind: "outing", metres: 18_400, at: new Date(2026, 8, 12), outing: "walk" },
};

// A new event each time: expo-image writes on the one it is given.
const loaded = () => ({
  nativeEvent: {
    cacheType: "none",
    source: { url: "", width: 1024, height: 1024, mediaType: null },
  },
});
const load = (testID: string) =>
  act(async () => {
    for (const image of screen.getAllByTestId(testID)) await fireEvent(image, "load", loaded());
  });
const press = (testID: string) =>
  act(async () => {
    await fireEvent.press(screen.getByTestId(testID));
  });

async function mount() {
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 400, height: 800 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <TamaguiProvider config={config} defaultTheme="dark">
        <GestureHandlerRootView>
          <ChronicleScreen />
        </GestureHandlerRootView>
      </TamaguiProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  jest.useFakeTimers({ now: new Date(2026, 11, 15, 10), doNotFake: ["nextTick", "setImmediate"] });
  mockCapture.mockResolvedValue("file:///card.png");
  mockShare.mockResolvedValue(undefined);
});

afterEach(() => jest.useRealTimers());

test("draws the year, from the hero's first session, with its figures", async () => {
  mockGet.mockResolvedValue(year);
  await mount();
  await screen.findByTestId("chronicle-card");
  expect(screen.getByText("Your 2026")).toBeTruthy();
  expect(screen.getByTestId("chronicle-span").props.children).toContain("October 8");
  expect(screen.getByText("9")).toBeTruthy();
  expect(screen.getByText("12")).toBeTruthy();
  // The village painted is the one the year ended on.
  expect([screen.getByTestId("chronicle-painting").props.source].flat()).toEqual([
    getVillageTierAsset(year.villageTier),
  ]);
  // December asks for the year so far.
  expect(mockGet).toHaveBeenCalledWith(
    expect.objectContaining({ year: 2026, from: new Date(2026, 0, 1) }),
  );
});

test("every figure and label carries a trailing space, the room Android needs to keep it on one line", async () => {
  // Emulator, French: "jours, plus longue flamme" in a cell exactly as wide as the text was
  // drawn a pixel narrower than measured, and "flamme" went to a line the cell had no room for.
  mockGet.mockResolvedValue(year);
  await mount();
  await screen.findByTestId("chronicle-card");
  for (const text of ["sessions", "9", "days, longest flame", "12"]) {
    expect(screen.getByText(text).props.children).toBe(`${text} `);
  }
});

test("holds the send until the village is painted, so the picture never has a hole", async () => {
  mockGet.mockResolvedValue(year);
  await mount();
  await screen.findByTestId("chronicle-card");
  await act(async () => {
    await fireEvent.press(screen.getByTestId("chronicle-send"));
  });
  expect(mockCapture).not.toHaveBeenCalled();
});

test("sends the card as drawn, as a picture", async () => {
  mockGet.mockResolvedValue(year);
  await mount();
  await screen.findByTestId("chronicle-card");
  await load("chronicle-painting");
  await load("chronicle-tiggy");
  await act(async () => {
    await fireEvent.press(screen.getByTestId("chronicle-send"));
  });
  expect(mockCapture).toHaveBeenCalledTimes(1);
  expect(mockShare).toHaveBeenCalledWith("file:///card.png", expect.anything());
});

test("a capture that fails tells the hero, and the button can be pressed again", async () => {
  mockCapture.mockRejectedValueOnce(new Error("no surface"));
  mockGet.mockResolvedValue(year);
  await mount();
  await screen.findByTestId("chronicle-card");
  await load("chronicle-painting");
  await load("chronicle-tiggy");
  await act(async () => {
    await fireEvent.press(screen.getByTestId("chronicle-send"));
  });
  expect(mockShowError).toHaveBeenCalledWith("The picture could not be made. Try again.");
  expect(mockShare).not.toHaveBeenCalled();
  await act(async () => {
    await fireEvent.press(screen.getByTestId("chronicle-send"));
  });
  expect(mockCapture).toHaveBeenCalledTimes(2);
});

test("a painting that fails to load is reported and does not lock the send", async () => {
  const { reportError } = require("@/src/reportError") as { reportError: jest.Mock };
  mockGet.mockResolvedValue(year);
  await mount();
  await screen.findByTestId("chronicle-card");
  await act(async () => {
    await fireEvent(screen.getByTestId("chronicle-painting"), "error", {
      nativeEvent: { error: "decode failed" },
    });
  });
  expect(reportError).toHaveBeenCalledWith("chronicle.painting", expect.anything());
  await load("chronicle-tiggy");
  await act(async () => {
    await fireEvent.press(screen.getByTestId("chronicle-send"));
  });
  expect(mockCapture).toHaveBeenCalledTimes(1);
});

test("a year that is a single day so far names that day once", async () => {
  mockGet.mockResolvedValue({
    ...year,
    since: new Date(2026, 11, 15, 8),
    to: new Date(2026, 11, 15, 10),
  });
  await mount();
  await screen.findByTestId("chronicle-card");
  expect(screen.getByTestId("chronicle-span").props.children).toBe("December 15");
});

test("a year without a session names the year, promises nothing, and offers nothing to send", async () => {
  mockGet.mockResolvedValue(null);
  await mount();
  const empty = await screen.findByTestId("chronicle-empty");
  expect(empty.props.children).toBe("No session in 2026.");
  expect(screen.queryByTestId("chronicle-card")).toBeNull();
  expect(screen.queryByTestId("chronicle-send")).toBeNull();
});

test("a failed read says it failed, never that the year was empty", async () => {
  mockGet.mockRejectedValue(new Error("locked"));
  await mount();
  await screen.findByTestId("chronicle-failed");
  expect(screen.queryByTestId("chronicle-empty")).toBeNull();
  expect(screen.queryByTestId("chronicle-send")).toBeNull();
});

test("outside December and January the screen says when the chronicle opens", async () => {
  jest.setSystemTime(new Date(2026, 10, 3));
  await mount();
  await screen.findByTestId("chronicle-closed");
  expect(mockGet).not.toHaveBeenCalled();
});

test("French writes the first of the month as an ordinal", async () => {
  mockSettings.language = "fr";
  mockGet.mockResolvedValue({ ...year, since: new Date(2026, 0, 1) });
  await mount();
  await screen.findByTestId("chronicle-card");
  expect(screen.getByTestId("chronicle-span").props.children).toContain("1er janvier");
  expect(screen.getByTestId("chronicle-span").props.children).toContain("15 décembre");
  mockSettings.language = "en";
});

describe("the panels", () => {
  test("a short year goes straight to the final picture, with no panel to turn", async () => {
    mockGet.mockResolvedValue(year);
    await mount();
    await screen.findByTestId("chronicle-card");
    expect(screen.queryByTestId("chronicle-next")).toBeNull();
    expect(screen.queryByTestId("chronicle-last")).toBeNull();
  });

  test("each fact has its panel, in order, down to the final picture", async () => {
    mockGet.mockResolvedValue(full);
    await mount();
    await screen.findByTestId("chronicle-panel");
    const titles: string[] = [];
    for (let i = 0; i < 5; i++) {
      titles.push([screen.getByTestId("chronicle-title").props.children].flat()[0]);
      await press("chronicle-next");
    }
    expect(titles).toEqual(["9 sessions", "Clearing", "Pull-ups", "3 bosses felled", "18.40 km"]);
    expect(screen.getByTestId("chronicle-card")).toBeTruthy();
    expect(screen.queryByTestId("chronicle-next")).toBeNull();
  });

  test("with no months to show, the village still leaves the first place to another", () => {
    expect(panelsOf({ ...full, months: [] })).toEqual([
      "exercise",
      "village",
      "bosses",
      "feat",
      "final",
    ]);
  });

  test("a tie at the top: no gold, and Tiggy on the latest of the two", async () => {
    const months = [4, 9, 9, 6].map((sessions, i) => ({
      start: new Date(2026, 8 + i, 1),
      sessions,
    }));
    expect(bestMonth(months)).toBeNull();
    expect(catMonth(months)).toBe(months[2]);
    mockGet.mockResolvedValue({ ...full, months });
    await mount();
    await screen.findByTestId("chronicle-panel");
    // Drawn apart: the panel waits for a layout jest never gives. Third slot of four, 320 wide.
    await render(
      <TamaguiProvider config={config} defaultTheme="dark">
        <Towers months={months} width={340} height={300} />
      </TamaguiProvider>,
    );
    const { left, width } = StyleSheet.flatten(screen.getByTestId("chronicle-cat").props.style);
    expect(left + width / 2).toBeCloseTo(10 + 80 * 2.5);
  });

  test("a swipe turns the card, a short one does not, and the pile shows until the last", async () => {
    mockGet.mockResolvedValue(full);
    await mount();
    await screen.findByTestId("chronicle-panel");
    const title = () => [screen.getByTestId("chronicle-title").props.children].flat()[0];
    const swipe = (translationX: number) =>
      act(async () => {
        fireGestureHandler(getByGestureTestId("chronicle-pan"), [
          { state: State.BEGAN, translationX: 0 },
          { state: State.ACTIVE, translationX },
          { state: State.END, translationX, velocityX: 0 },
        ]);
        await jest.advanceTimersByTimeAsync(600);
      });
    expect(screen.getByTestId("chronicle-pile")).toBeTruthy();
    await swipe(-40);
    expect(title()).toBe("9 sessions");
    await swipe(-200);
    expect(title()).toBe("Clearing");
    await swipe(200);
    expect(title()).toBe("9 sessions");
    // Nothing before the first card.
    await swipe(200);
    expect(title()).toBe("9 sessions");
    await press("chronicle-last");
    expect(screen.queryByTestId("chronicle-pile")).toBeNull();
  });

  test("the final picture is one tap away", async () => {
    mockGet.mockResolvedValue(full);
    await mount();
    await screen.findByTestId("chronicle-panel");
    await press("chronicle-last");
    expect(screen.getByTestId("chronicle-card")).toBeTruthy();
  });

  test("a panel is sent once every one of its pictures is drawn, and the next one waits for its own", async () => {
    mockGet.mockResolvedValue(full);
    await mount();
    await screen.findByTestId("chronicle-panel");
    // The first panel is drawn at once; the village is the second.
    await press("chronicle-next");
    await load("chronicle-village");
    await press("chronicle-send");
    expect(mockCapture).not.toHaveBeenCalled();
    await load("chronicle-village-before");
    await press("chronicle-send");
    expect(mockCapture).toHaveBeenCalledTimes(1);

    await press("chronicle-dot-3");
    await press("chronicle-send");
    expect(mockCapture).toHaveBeenCalledTimes(1);
    await load("chronicle-boss");
    await press("chronicle-send");
    expect(mockCapture).toHaveBeenCalledTimes(2);
  });

  test("a struck word is seen and never read aloud", async () => {
    mockGet.mockResolvedValue(full);
    await mount();
    await screen.findByTestId("chronicle-panel");
    await press("chronicle-dot-2");
    expect(screen.getByText("held on")).toBeTruthy();
    expect(screen.getByTestId("chronicle-caption").props.accessibilityLabel).toBe(
      "I meant to train with you. I kept count from my window.",
    );
  });
});

describe("the month's picture", () => {
  const window = {
    year: 2027,
    from: new Date(2027, 0, 1),
    to: new Date(+new Date(2027, 1, 1) - 1),
  };
  const january: Chronicle = {
    ...full,
    year: 2027,
    since: window.from,
    to: window.to,
    months: [{ start: window.from, sessions: 9 }],
  };
  const openOn = async (chronicle: Chronicle) => {
    mockParams = { span: "month" };
    mockMonthToOpen.mockResolvedValue(window);
    mockGet.mockResolvedValue(chronicle);
    await mount();
    await screen.findByTestId("chronicle-panel");
    return [screen.getByTestId("chronicle-title").props.children].flat()[0];
  };

  test("tells its finest fact, and says the month and its sessions", async () => {
    expect(await openOn(january)).toBe("3 bosses felled");
    expect(mockGet).toHaveBeenCalledWith(window);
    expect(screen.getByTestId("chronicle-sub").props.children).toBe("January: 9 sessions");
    expect(screen.queryByTestId("chronicle-next")).toBeNull();
    expect(screen.queryByTestId("chronicle-last")).toBeNull();
    await load("chronicle-boss");
    await press("chronicle-send");
    expect(mockCapture).toHaveBeenCalledTimes(1);
  });

  // An outing is no feat of a month's: the exercise goes first.
  test("no boss: the exercise, then the village that grew, then the tower alone", async () => {
    expect(monthPanelOf({ ...january, kills: [] })).toBe("exercise");
    expect(monthPanelOf({ ...january, kills: [], exercise: null })).toBe("village");
    expect(
      await openOn({ ...year, ...{ since: window.from, to: window.to }, months: january.months }),
    ).toBe("9 sessions");
    expect(screen.queryByTestId("chronicle-sub")).toBeNull();
  });

  test("the village that grew says before, not the first of January", async () => {
    await openOn({ ...january, kills: [], exercise: null, feat: null });
    expect(screen.getByText("Before")).toBeTruthy();
    expect(screen.queryByText("Your arrival")).toBeNull();
  });

  test("the chronicler's line changes from a month to the next", () => {
    const words = { t: i18n.t, language: "en", unit: "metric" } as const;
    const lines = [1, 2, 3].map(
      (m) => monthWords({ ...january, to: new Date(2027, m, 0) }, "months", words).caption,
    );
    expect(new Set(lines).size).toBe(3);
  });

  test("past its week, it says when it opens and not that nothing was done", async () => {
    mockParams = { span: "month" };
    mockMonthToOpen.mockResolvedValue(null);
    await mount();
    await screen.findByTestId("chronicle-closed");
    expect(screen.getByText(/first seven days/)).toBeTruthy();
    expect(mockGet).not.toHaveBeenCalled();
  });
});
