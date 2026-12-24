import { act, renderHook, waitFor } from "@testing-library/react-native";

import { useScreenGuide } from "@/components/chorus/screenCues";
import { useChorusStore } from "@/stores/chorus";
import { useSettingsStore } from "@/stores/settings";

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("@/src/widget", () => ({ requestWidgetsUpdate: jest.fn().mockResolvedValue(undefined) }));
// `useFocusEffect` is `useEffect` for a screen that is on top. With one hook rendered in
// isolation it is always on top, so the two are the same thing here.
let mockFocused = true;
jest.mock("expo-router", () => ({
  useFocusEffect: (effect: import("react").EffectCallback) =>
    (jest.requireActual("react") as typeof import("react")).useEffect(
      () => (mockFocused ? effect() : undefined),
      [effect],
    ),
}));
jest.mock("@/db", () => ({
  preferences: {
    getRecentCameoLines: jest.fn().mockResolvedValue([]),
    setRecentCameoLines: jest.fn().mockResolvedValue(undefined),
    getGuidesSeen: jest.fn().mockResolvedValue([]),
    setGuidesSeen: jest.fn().mockResolvedValue(undefined),
    getComebackGreetedAfter: jest.fn().mockResolvedValue(null),
    setComebackGreetedAfter: jest.fn().mockResolvedValue(undefined),
  },
}));

// Named rather than `Record<string, jest.Mock>`: under `noUncheckedIndexedAccess` an index
// signature makes every lookup possibly-undefined, and the point of the mock is that these six
// exist.
const { preferences: prefs } = jest.requireMock("@/db") as {
  preferences: {
    getGuidesSeen: jest.Mock;
    setGuidesSeen: jest.Mock;
    getComebackGreetedAfter: jest.Mock;
    setComebackGreetedAfter: jest.Mock;
  };
};

/**
 * Mount a hook and let its effect's promise chain settle.
 *
 * Both of these hooks read from the database before deciding whether to cue, so nothing has
 * happened yet when `renderHook` returns. Two microtask ticks cover read → decide → write.
 */
async function mountAndSettle(hook: () => void): Promise<void> {
  await act(async () => {
    // Awaited: this repo's testing-library render is thenable, and an unhandled one is a
    // floating promise that swallows whatever the first render threw.
    await renderHook(hook);
    await Promise.resolve();
  });
}

const TODAY = new Date("2026-08-23T10:00:00Z");

beforeEach(() => {
  jest.clearAllMocks();
  mockFocused = true;
  prefs.getGuidesSeen.mockResolvedValue([]);
  prefs.getComebackGreetedAfter.mockResolvedValue(null);
  jest.useFakeTimers().setSystemTime(TODAY);
  useSettingsStore.setState({ villagersEnabled: true });
  useChorusStore.setState({ current: null, recentKeys: [], lastVillager: null, lastCameoAt: 0 });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("useScreenGuide", () => {
  it("explains a screen the first time, and leaves marking it met to the drawer", async () => {
    await mountAndSettle(() => useScreenGuide("guide_village"));

    await waitFor(() => expect(useChorusStore.getState().current?.moment).toBe("guide_village"));
    // Not here: a raised cue is not a drawn one (guide-seen-when-drawn.test.tsx, `useGuideSeen`).
    expect(prefs.setGuidesSeen).not.toHaveBeenCalled();
  });

  it("never explains the same screen twice", async () => {
    prefs.getGuidesSeen.mockResolvedValue(["guide_village"]);

    await mountAndSettle(() => useScreenGuide("guide_village"));

    expect(useChorusStore.getState().current).toBeNull();
    expect(prefs.setGuidesSeen).not.toHaveBeenCalled();
  });

  /**
   * The bug this pins down shipped, and was found by reading the device database rather than the
   * code: four of the five guides were marked seen having never appeared. The tab navigator mounts
   * more than one screen, their guides raced, each overwrote the last — and every one of them
   * wrote its flag anyway. A once-in-a-lifetime tutorial has no second chance.
   */
  it("does not burn a guide that never got to be shown", async () => {
    useChorusStore.setState({
      current: {
        id: 9,
        owner: "rest",
        moment: "boss_defeated",
        villager: "watcher",
        pose: "salute",
        line: "…",
      },
    });

    await mountAndSettle(() => useScreenGuide("guide_adventures"));

    expect(prefs.setGuidesSeen).not.toHaveBeenCalled();
    expect(useChorusStore.getState().current?.moment).toBe("boss_defeated");
  });

  it("shows it on the next visit instead", async () => {
    useChorusStore.setState({
      current: {
        id: 9,
        owner: "rest",
        moment: "boss_defeated",
        villager: "watcher",
        pose: "salute",
        line: "…",
      },
    });
    await mountAndSettle(() => useScreenGuide("guide_adventures"));

    // The screen is quiet now — the same visit tomorrow gets the guide it was owed.
    useChorusStore.setState({ current: null });
    await mountAndSettle(() => useScreenGuide("guide_adventures"));

    expect(useChorusStore.getState().current?.moment).toBe("guide_adventures");
  });

  /**
   * The other half of the same bug. Yielding to *everything* meant a piece of village chatter on
   * the same screen — cued synchronously, while the guide is still reading its flag off disk —
   * was enough to hold the guide off on every single visit. Ambient is disposable by nature.
   */
  it("talks over village chatter, which is disposable, but never over an event", async () => {
    useChorusStore.setState({
      current: {
        id: 9,
        owner: "rest",
        moment: "menu_visit",
        villager: "sage",
        pose: "talk",
        line: "…",
      },
    });

    await mountAndSettle(() => useScreenGuide("guide_adventures"));

    expect(useChorusStore.getState().current?.moment).toBe("guide_adventures");
  });
});

describe("cue owners", () => {
  it("gives a guide to the screen that owns it", async () => {
    await mountAndSettle(() => useScreenGuide("guide_adventures"));
    await waitFor(() => expect(useChorusStore.getState().current?.owner).toBe("adventures"));
  });

  it("makes the screen name itself for the shared menu moment, and refuses without one", () => {
    jest.spyOn(Math, "random").mockReturnValue(0.01);
    expect(useChorusStore.getState().cue("menu_visit")).toBe(false);
    expect(useChorusStore.getState().cue("menu_visit", "quests")).toBe(true);
    expect(useChorusStore.getState().current?.owner).toBe("quests");
  });

  it("dismissOwned sends away its own cue and nobody else's", () => {
    jest.spyOn(Math, "random").mockReturnValue(0.01);
    useChorusStore.getState().cue("rest");
    useChorusStore.getState().dismissOwned("village");
    expect(useChorusStore.getState().current?.owner).toBe("rest");
    useChorusStore.getState().dismissOwned("rest");
    expect(useChorusStore.getState().current).toBeNull();
  });

  // The Village on a window with no room for the figure: a guide marked seen and never drawn is a
  // tutorial burnt unread (an 841x701 dp foldable).
  it("does not cue, nor mark seen, a guide its screen cannot draw", async () => {
    await mountAndSettle(() => useScreenGuide("guide_village", { enabled: false }));
    expect(useChorusStore.getState().current).toBeNull();
    expect(prefs.getGuidesSeen).not.toHaveBeenCalled();
    expect(prefs.setGuidesSeen).not.toHaveBeenCalled();
  });
});
