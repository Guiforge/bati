import { act, fireEvent, render } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";
import VillagePage from "@/app/(tabs)/index";
import { VillagerCameo } from "@/components/chorus/VillagerCameo";
import { rawColors } from "@/constants/rawColors";
import { cameoLingerMs, TYPE_MS_PER_CHAR } from "@/constants/villagers";
import en from "@/locales/en.json";
import { useChorusStore } from "@/stores/chorus";
import { useSettingsStore } from "@/stores/settings";
import { useUserStore } from "@/stores/user";
import config from "@/tamagui.config";

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("@/db", () => ({
  preferences: {
    getRecentCameoLines: jest.fn().mockResolvedValue([]),
    setRecentCameoLines: jest.fn().mockResolvedValue(undefined),
    getGuidesSeen: jest.fn().mockResolvedValue([]),
    setGuidesSeen: jest.fn().mockResolvedValue(undefined),
  },
}));
// The page's own dock reads the journal; it has its own tests (session-shelf, home-day-one).
jest.mock("@/components/home/HomeDock", () => ({ HomeDock: () => null }));
jest.mock("@/db/disclosure", () => ({
  disclosure: () => Promise.resolve({ level: true, oathStrip: true }),
}));
jest.mock("@/hooks/useReloadOnChange", () => ({ useReloadOnChange: () => {} }));
jest.mock("@/i18n", () => ({ i18n: { changeLanguage: jest.fn() } }));
jest.mock("@/src/widget", () => ({ requestWidgetsUpdate: jest.fn().mockResolvedValue(undefined) }));

let mockFocused = true;
let mockSceneLoading = false;
const mockUnderneath = jest.fn();
// The real hero is itself pressable (it opens the whole painting), and the zone is its child.
const mockPainting = jest.fn();
const mockNavigation = { addListener: jest.fn(() => () => undefined) };
jest.mock("expo-router", () => ({
  useIsFocused: () => mockFocused,
  useLocalSearchParams: () => ({}),
  useNavigation: () => mockNavigation,
}));
jest.mock("@/components/chorus/screenCues", () => ({
  useScreenGuide: jest.fn(),
  useAmbientVisit: jest.fn(),
}));
// The scene is a stand-in shaped like the real one (the real one is covered in
// village-scene.test.tsx): a hero holding the figure, and a control below it that a press on the
// figure must never reach.
jest.mock("@/components/village/VillageScene", () => {
  const { View, Pressable, Text } = require("react-native");
  const { VillagerCameo } = require("@/components/chorus/VillagerCameo");
  return {
    VillageScene: () => (
      <View>
        <Pressable
          testID="village-hero"
          onPressIn={() => mockPainting()}
          onPress={() => mockPainting()}
        >
          {mockSceneLoading ? null : (
            <VillagerCameo band={{ top: 55, height: 300, figureHeight: 180 }} />
          )}
        </Pressable>
        <Pressable testID="under-the-villager" onPress={() => mockUnderneath()}>
          <Text>building</Text>
        </Pressable>
      </View>
    ),
  };
});

const WINDOW = { width: 390, height: 844 };

function villageTree() {
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, ...WINDOW },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <TamaguiProvider config={config} defaultTheme="dark">
        <VillagePage />
      </TamaguiProvider>
    </SafeAreaProvider>
  );
}

function renderVillage() {
  return render(villageTree());
}

function speakGuide(line: string) {
  useChorusStore.setState({
    current: {
      id: 2,
      owner: "village",
      moment: "guide_village",
      villager: "farmer",
      pose: "talk",
      line,
    },
  });
}

function speak() {
  useChorusStore.setState({
    current: {
      id: 1,
      owner: "village",
      moment: "rest",
      villager: "farmer",
      pose: "talk",
      line: en.villagers.farmer.rest[0] as string,
    },
  });
}

describe("the Village's floating villager", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockFocused = true;
    mockSceneLoading = false;
    mockUnderneath.mockClear();
    mockPainting.mockClear();
    useSettingsStore.setState({ reducedMotion: false });
    useUserStore.setState({ hasFinishedOnboarding: true });
    useChorusStore.setState({ current: null });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it("draws nothing at all when nobody is speaking", async () => {
    const { queryByTestId } = await renderVillage();
    expect(queryByTestId("villager-cameo")).toBeNull();
    expect(queryByTestId("villager-zone")).toBeNull();
  });

  // A guide has one chance: met when the figure is drawn saying it, never while the scene loads
  // or on a window with no band for the figure.
  it("marks the guide seen once the figure says it, and not before", async () => {
    const { preferences } = jest.requireMock("@/db") as { preferences: Record<string, jest.Mock> };
    const flush = () =>
      act(async () => {
        for (let i = 0; i < 5; i++) await Promise.resolve();
      });
    preferences.setGuidesSeen?.mockClear();

    mockSceneLoading = true;
    const { rerender } = await renderVillage();
    speakGuide(en.villagers.farmer.guide_village[0] as string);
    await flush();
    expect(preferences.setGuidesSeen).not.toHaveBeenCalled();

    await rerender(
      <SafeAreaProvider>
        <TamaguiProvider config={config} defaultTheme="dark">
          <VillagerCameo band={null} />
        </TamaguiProvider>
      </SafeAreaProvider>,
    );
    await act(async () => speakGuide(en.villagers.farmer.guide_village[0] as string));
    await flush();
    expect(preferences.setGuidesSeen).not.toHaveBeenCalled();

    mockSceneLoading = false;
    speakGuide(en.villagers.farmer.guide_village[0] as string);
    await rerender(villageTree());
    await flush();
    expect(preferences.setGuidesSeen).toHaveBeenCalledWith(["guide_village"]);
  });

  // Read once in a hero's life: a clock that ran out was a guide lost to a slow reader.
  it("keeps a guide until a touch, however long that takes", async () => {
    const { getByTestId, queryByTestId } = await renderVillage();
    await act(() => {
      speakGuide(en.villagers.farmer.guide_village[0] as string);
    });
    await act(() => {
      jest.advanceTimersByTime(10 * 60_000);
    });
    expect(getByTestId("villager-cameo")).toBeTruthy();
    await act(() => {
      fireEvent(getByTestId("villager-zone"), "pressIn");
    });
    expect(queryByTestId("villager-cameo")).toBeNull();
  });

  it("speaks in a parchment bubble with dark ink", async () => {
    const { getByTestId, getByText } = await renderVillage();
    await act(() => {
      speak();
    });
    const bubble = StyleSheet.flatten(getByTestId("villager-bubble").props.style);
    expect(bubble.backgroundColor).toBe(rawColors.parchment);
    const text = StyleSheet.flatten(getByTestId("villager-line").props.style);
    expect(text.color).toBe(rawColors.bgDark);
    expect([undefined, "400"]).toContain(text.fontWeight);
    expect(getByText("villagers.names.farmer")).toHaveStyle({ color: rawColors.ink800 });
  });

  it("shows the line", async () => {
    const { getByText } = await renderVillage();
    await act(() => {
      speak();
    });
    expect(getByText(en.villagers.farmer.rest[0] as string)).toBeTruthy();
  });

  it("is sent away on press-in, and the press stops there", async () => {
    const { getByTestId, queryByTestId } = await renderVillage();
    await act(() => {
      speak();
    });

    await act(() => {
      fireEvent(getByTestId("villager-zone"), "pressIn");
    });

    expect(useChorusStore.getState().current).toBeNull();
    expect(queryByTestId("villager-cameo")).toBeNull();
    // The zone takes the press itself: the painting it stands in (pressable, it opens the scene)
    // never hears of it.
    expect(mockPainting).not.toHaveBeenCalled();
    expect(mockUnderneath).not.toHaveBeenCalled();
  });

  it("makes the zone one generous button for a screen reader, with the sentence readable", async () => {
    const { getByTestId, getByText } = await renderVillage();
    await act(() => {
      speakGuide(en.villagers.farmer.guide_village[0] as string);
    });
    await act(() => {
      jest.advanceTimersByTime(TYPE_MS_PER_CHAR * 3);
    });

    const zone = getByTestId("villager-zone");
    expect(zone.props.accessibilityRole).toBe("button");
    // The sentence is in the label, not the hint: a user with hints off must still hear it. The
    // whole sentence, not the part typed so far.
    expect(zone.props.accessibilityLabel).toContain(en.villagers.farmer.guide_village[0] as string);
    expect(zone.props.accessibilityLabel).toContain("villagers.names.farmer");
    expect(zone.props.accessibilityHint).toBe("villagers.send_away");
  });

  // TalkBack and VoiceOver activate with a click, which calls `onPress` and never `onPressIn`.
  it("is sent away by an accessibility activation too", async () => {
    const { getByTestId, getByText } = await renderVillage();
    await act(() => {
      speak();
    });
    await fireEvent.press(getByTestId("villager-zone"));
    expect(useChorusStore.getState().current).toBeNull();
    expect(mockPainting).not.toHaveBeenCalled();
  });

  // The scene is a skeleton while it loads and the figure is not mounted: the page, which is, owns
  // the cue, or a guide cued then would be typed on the next tab's line.
  it("dismisses the Village's cue on blur even while the scene is still loading", async () => {
    mockSceneLoading = true;
    const { rerender } = await renderVillage();
    await act(() => {
      speakGuide(en.villagers.farmer.guide_village[0] as string);
    });
    expect(useChorusStore.getState().current).not.toBeNull();

    mockFocused = false;
    await act(async () => {
      await rerender(villageTree());
    });
    expect(useChorusStore.getState().current).toBeNull();
  });

  it("names the speaker in the bubble", async () => {
    const { getByText } = await renderVillage();
    await act(() => {
      speak();
    });
    expect(getByText("villagers.names.farmer")).toBeTruthy();
  });

  it("does not adopt another screen's cue", async () => {
    const { queryByTestId } = await renderVillage();
    await act(() => {
      useChorusStore.setState({
        current: {
          id: 5,
          owner: "adventures",
          moment: "guide_adventures",
          villager: "watcher",
          pose: "talk",
          line: "Not for the Village.",
        },
      });
    });
    expect(queryByTestId("villager-cameo")).toBeNull();
    expect(useChorusStore.getState().current?.owner).toBe("adventures");
  });

  it("asks for no guide on a window with no room for the figure", async () => {
    const { useScreenGuide, useAmbientVisit } = jest.requireMock(
      "@/components/chorus/screenCues",
    ) as { useScreenGuide: jest.Mock; useAmbientVisit: jest.Mock };
    useScreenGuide.mockClear();
    useAmbientVisit.mockClear();
    // 841x701 dp, an unfolded foldable: the hero is a short band with no room above the title.
    const dims = jest.spyOn(require("react-native"), "useWindowDimensions").mockReturnValue({
      width: 841,
      height: 701,
      scale: 1,
      fontScale: 1,
    });
    await renderVillage();
    dims.mockRestore();
    expect(useScreenGuide).toHaveBeenCalledWith("guide_home", { enabled: false });
    expect(useScreenGuide).toHaveBeenCalledWith("guide_village", { enabled: false });
    expect(useAmbientVisit).toHaveBeenCalledWith("village_visit", { enabled: false });
  });

  it("lets a press elsewhere reach the screen, and sends the villager away on the way", async () => {
    const { getByTestId, queryByTestId } = await renderVillage();
    await act(() => {
      speak();
    });

    const watch = getByTestId("village-touch-watch");
    let claimed = true;
    await act(() => {
      claimed = watch.props.onStartShouldSetResponderCapture();
    });
    expect(claimed).toBe(false);
    expect(useChorusStore.getState().current).toBeNull();
    expect(queryByTestId("villager-cameo")).toBeNull();

    await fireEvent.press(getByTestId("under-the-villager"));
    expect(mockUnderneath).toHaveBeenCalledTimes(1);
  });

  it("does not take a first tap to finish the line: one press-in and it is gone, mid-sentence", async () => {
    const { getByTestId, getByText } = await renderVillage();
    await act(() => {
      speakGuide(en.villagers.farmer.guide_village[0] as string);
    });
    await act(() => {
      jest.advanceTimersByTime(TYPE_MS_PER_CHAR * 5);
    });
    await act(() => {
      fireEvent(getByTestId("villager-zone"), "pressIn");
    });
    expect(useChorusStore.getState().current).toBeNull();
  });

  it("leaves on its own after the linger", async () => {
    const { queryByText } = await renderVillage();
    await act(() => {
      speak();
    });
    await act(() => {
      jest.advanceTimersByTime(cameoLingerMs(en.villagers.farmer.rest[0] as string, "ambient") - 1);
    });
    // Still up a millisecond before: the line's length, not the flat floor, decides.
    expect(useChorusStore.getState().current).not.toBeNull();
    await act(() => {
      jest.advanceTimersByTime(2);
    });
    expect(queryByText(en.villagers.farmer.rest[0] as string)).toBeNull();
    expect(useChorusStore.getState().current).toBeNull();
  });

  it("leaves when the hero leaves the Village", async () => {
    const { rerender } = await renderVillage();
    await act(() => {
      speak();
    });
    mockFocused = false;
    await act(async () => {
      await rerender(villageTree());
    });
    expect(useChorusStore.getState().current).toBeNull();
  });

  // A first visit showed no guide. The Village tab stays mounted once visited, and its figure
  // took every cue raised while it was unfocused for its own and dismissed it: that screen's guide
  // was cued, then sent away by a screen nobody was looking at.
  it("does not dismiss a cue raised for another screen while the Village is not focused", async () => {
    mockFocused = false;
    const { queryByTestId } = await renderVillage();
    await act(() => {
      useChorusStore.setState({
        current: {
          id: 6,
          owner: "adventures",
          moment: "guide_adventures",
          villager: "watcher",
          pose: "talk",
          line: en.villagers.watcher.guide_adventures[0] as string,
        },
      });
    });
    // Long enough to type it out and outlive any linger: an unfocused Village must never draw it
    // or time it out.
    await act(() => {
      jest.advanceTimersByTime(60_000);
    });
    expect(queryByTestId("villager-cameo")).toBeNull();
    expect(useChorusStore.getState().current?.owner).toBe("adventures");
  });

  it("types a guide out, and not under reduced motion", async () => {
    const guide = en.villagers.farmer.guide_village[0] as string;
    const { getByTestId, getByText } = await renderVillage();
    await act(() => {
      speakGuide(guide);
    });
    await act(() => {
      jest.advanceTimersByTime(TYPE_MS_PER_CHAR * 5);
    });
    expect(getByTestId("villager-line").props.children).not.toBe(guide);
  });

  it("does not type at all under reduced motion", async () => {
    useSettingsStore.setState({ reducedMotion: true });
    const guide = en.villagers.farmer.guide_village[0] as string;
    const { getByTestId, getByText } = await renderVillage();
    await act(() => {
      speakGuide(guide);
    });
    expect(getByTestId("villager-line").props.children).toBe(guide);
  });
});

describe("cameo band", () => {
  it("leaves the villager home when there is no band", async () => {
    // Not rendered by the Village stand-in with a band: render the figure bare with none.
    useChorusStore.setState({ current: null });
    const { queryByTestId } = await render(
      <TamaguiProvider config={config} defaultTheme="dark">
        <VillagerCameo band={null} />
      </TamaguiProvider>,
    );
    await act(() => {
      speak();
    });
    expect(queryByTestId("villager-zone")).toBeNull();
    expect(useChorusStore.getState().current).toBeNull();
  });
});
