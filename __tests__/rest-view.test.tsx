import assert from "node:assert/strict";
import { act, fireEvent, render, within } from "@testing-library/react-native";
import { BackHandler, StyleSheet } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";
import { RestView } from "@/components/session/RestView";
import { rawColors } from "@/constants/rawColors";
import type { Quest } from "@/db/quests";
import { playCue } from "@/src/sounds";
import { useChorusStore } from "@/stores/chorus";
import { FINAL_REST_SECONDS, useSessionStore } from "@/stores/session";
import config from "@/tamagui.config";

/**
 * Regression: rest ended and the session stopped. `useSessionTimer` clamps `resting` at zero, so
 * the screen parked on 0:00 forever — nothing consumed that zero, and `skipRest()` only ever ran
 * from the button. The next exercise never started unless the hero tapped "skip rest".
 */

jest.mock("@/hooks/useSetAside");
// Options are printed after the key, so the counts on the position line can be read.
jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) =>
      options ? `${key}:${Object.values(options).join("/")}` : key,
  }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("@/db/quests", () => ({}));
// What the swap sheet loads: the catalogue it ranks, the equipment and the set-aside list. The store
// is the real one: the swap, the pause and the resume below are not stubbed.
const mockCatalogue = [
  {
    id: 99,
    enName: "Wall Push-Up",
    frName: "Pompe au mur",
    enDescription: null,
    frDescription: null,
    imagePath: "assets/images/exercises/walk.webp",
    creator: "Admin",
    difficulty: "easy",
    equipment: "none",
    style: "strength",
    secondsPerRep: 2,
    muscles: ["chest"],
    pattern: null,
    prerequisiteExerciseId: null,
    retiredAt: null,
  },
];
jest.mock("@/db/exercises", () => ({
  listExercises: () => Promise.resolve(mockCatalogue),
  officialByName: () => undefined,
  pickableExercises: (all: unknown[]) => all,
  checkForNewRungs: jest.fn(),
  ADMIN_CREATOR: "Admin",
}));
jest.mock("@/db/preferences", () => ({
  preferences: {
    getSavedSession: jest.fn().mockResolvedValue(null),
    setSavedSession: jest.fn().mockResolvedValue(undefined),
    clearSavedSession: jest.fn().mockResolvedValue(undefined),
    getWarmupEnabled: jest.fn().mockResolvedValue(false),
    getOwnedEquipment: jest.fn().mockResolvedValue(null),
    getSetAsideExercises: jest.fn().mockResolvedValue([]),
  },
}));
jest.mock("@/db", () => ({ preferences: {} }));
jest.mock("expo-router", () => ({ useIsFocused: () => true, usePathname: () => "/" }));
// `t` included because RestView cues a villager on mount and the chorus resolves its pools
// through i18next. A mock that describes less than the real module is how the last two
// suites went down — see the header of __tests__/store-settings.test.ts.
jest.mock("@/i18n", () => ({
  i18n: { changeLanguage: jest.fn(), t: (key: string) => key },
}));
jest.mock("@/src/i18n/deviceLanguage", () => ({ getDevicePreferredAppLanguage: () => "en" }));
jest.mock("@/src/sounds", () => ({ playCue: jest.fn(), warm: jest.fn() }));

const REST_SECONDS = 30;

const mockQuest = {
  id: 1,
  rounds: 2,
  restSeconds: REST_SECONDS,
  exercises: [
    {
      exercise: {
        id: 1,
        enName: "Pushups",
        frName: "Pompes",
        muscles: [],
        imagePath: "assets/placeholder.jpg",
        style: "strength",
        retiredAt: null,
      },
      target: { type: "reps", value: 10 },
    },
    {
      exercise: {
        id: 2,
        enName: "Plank",
        frName: "Planche",
        muscles: [],
        imagePath: "assets/placeholder.jpg",
        style: "strength",
        retiredAt: null,
      },
      target: { type: "reps", value: 12 },
    },
  ],
} as unknown as Quest;

async function mountRest() {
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
          <RestView />
        </TamaguiProvider>
      </SafeAreaProvider>,
    );
  });
  return result;
}

describe("RestView", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    useSessionStore.setState({
      quest: mockQuest,
      status: "resting",
      // Resting already points at the UPCOMING exercise — completeExercise moved the index
      // before handing over to this screen.
      currentRoundIndex: 0,
      currentExerciseIndex: 1,
      results: [],
      timerStartTimestamp: Date.now(),
      timerDuration: REST_SECONDS,
      intervalMode: null,
      superset: null,
      lastPauseTimestamp: null,
      prePauseStatus: null,
      bossFight: null,
      lastDamageResult: null,
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe("a boss fight", () => {
    it("keeps the boss on screen during the rest, with its health, and none without a fight", async () => {
      const quiet = await mountRest();
      expect(quiet.queryByTestId("rest-boss")).toBeNull();
      await quiet.unmount();

      await act(() => {
        useSessionStore.setState({
          bossFight: {
            id: 1,
            adventureId: 1,
            totalHp: 200,
            currentHp: 120,
            weaknessMuscle: null,
            resistanceMuscle: null,
            imagePath: "assets/placeholder.jpg",
            enName: "Ember Drake",
            frName: "Drake de braise",
            deName: "Drake",
            esName: "Drake",
            ruName: "Drake",
            zhName: "Drake",
            tier: 0,
            shiny: false,
          } as unknown as NonNullable<ReturnType<typeof useSessionStore.getState>["bossFight"]>,
        });
      });
      const view = await mountRest();
      const strip = view.getByTestId("rest-boss");
      expect(within(strip).getByText("Ember Drake")).toBeTruthy();
      expect(within(strip).getByTestId("boss-hp-fill")).toBeTruthy();
    });
  });

  describe("where the hero is, and the way to replace what comes next", () => {
    it("says the round and the exercise about to start, on a move rest", async () => {
      const view = await mountRest();
      expect(view.getByTestId("rest-position")).toHaveTextContent(
        "session.round_label:1/2 · session.exercise_label:2/2",
      );
    });

    it("says the next round and its first exercise, on a round rest", async () => {
      await act(() => {
        useSessionStore.setState({ currentRoundIndex: 1, currentExerciseIndex: 0 });
      });
      const view = await mountRest();
      expect(view.getByTestId("rest-position")).toHaveTextContent(
        "session.round_label:2/2 · session.exercise_label:1/2",
      );
    });

    it("says nothing of the sort, and offers no swap, on the final rest", async () => {
      useSessionStore.setState({
        currentRoundIndex: 1,
        currentExerciseIndex: mockQuest.exercises.length,
        timerDuration: FINAL_REST_SECONDS,
      });
      const view = await mountRest();
      expect(view.queryByTestId("rest-position")).toBeNull();
      expect(view.queryByTestId("rest-swap")).toBeNull();
    });

    it("offers no swap for an outing's slot", async () => {
      const [first, second] = mockQuest.exercises;
      assert(first && second);
      useSessionStore.setState({
        quest: {
          ...mockQuest,
          exercises: [first, { ...second, exercise: { ...second.exercise, style: "expedition" } }],
        } as unknown as Quest,
      });
      const view = await mountRest();
      expect(view.queryByTestId("rest-swap")).toBeNull();
    });

    it("pauses the clock while the sheet is open, and a pick changes the movement that comes next", async () => {
      const view = await mountRest();

      await fireEvent.press(view.getByTestId("rest-swap"));
      expect(useSessionStore.getState().status).toBe("paused");

      await fireEvent.press(await view.findByLabelText("Wall Push-Up"));

      // Real store: the pick resumed first (a paused session refuses a swap), then swapped.
      const state = useSessionStore.getState();
      expect(state.status).toBe("resting");
      expect(state.quest?.exercises[state.currentExerciseIndex]?.exercise.id).toBe(99);
      expect(within(view.getByTestId("rest-up-next")).getByText("Wall Push-Up")).toBeTruthy();
    });

    it("closing the sheet without a pick resumes the rest and changes nothing", async () => {
      const view = await mountRest();
      await fireEvent.press(view.getByTestId("rest-swap"));

      await fireEvent.press(await view.findByLabelText("common.close"));

      const state = useSessionStore.getState();
      expect(state.status).toBe("resting");
      expect(state.quest?.exercises[1]?.exercise.id).toBe(2);
    });

    it("opens the plate calculator from the rest, pausing the clock, and closing resumes", async () => {
      // Closed by hardware back, not by the close label: the swap sheet's FormSheet
      // keeps its own "common.close" in the tree while closed, so the label finds
      // two once the plate sheet is open. Back is the path a hero actually takes
      // on Android, and it is the sheet's own handler that answers it.
      const handlers: (() => boolean)[] = [];
      const add = jest.spyOn(BackHandler, "addEventListener").mockImplementation((_event, fn) => {
        handlers.push(fn as () => boolean);
        return { remove: () => handlers.splice(handlers.indexOf(fn as () => boolean), 1) } as never;
      });
      const view = await mountRest();
      await fireEvent.press(view.getByTestId("rest-plates-open"));
      expect(useSessionStore.getState().status).toBe("paused");
      expect(view.getByTestId("plate-calculator-sheet")).toBeTruthy();
      expect(view.getByTestId("plate-result")).toBeTruthy();

      let handled = false;
      await act(() => {
        handled = handlers[handlers.length - 1]?.() ?? false;
      });

      expect(handled).toBe(true);
      expect(useSessionStore.getState().status).toBe("resting");
      add.mockRestore();
    });

    // Android back with the sheet open used to reach the session screen's own handler, which lets
    // the navigation go back from a paused session: out of the session, from a sheet.
    it("hardware back with the sheet open closes it and resumes, without leaving", async () => {
      const handlers: (() => boolean)[] = [];
      const add = jest.spyOn(BackHandler, "addEventListener").mockImplementation((_event, fn) => {
        handlers.push(fn as () => boolean);
        return { remove: () => handlers.splice(handlers.indexOf(fn as () => boolean), 1) } as never;
      });
      const view = await mountRest();
      expect(handlers).toHaveLength(0);

      await fireEvent.press(view.getByTestId("rest-swap"));
      expect(handlers.length).toBeGreaterThan(0);

      // The last subscriber is asked first, and it has handled the press.
      let handled = false;
      await act(() => {
        handled = handlers[handlers.length - 1]?.() ?? false;
      });

      expect(handled).toBe(true);
      expect(useSessionStore.getState().status).toBe("resting");
      expect(view.getByTestId("rest-timer")).toBeTruthy();
      add.mockRestore();
    });
  });

  // 112 px at 130 % is wider than a 360 dp screen: the one figure known to overflow.
  it("caps the timer's font scale at 1", async () => {
    const view = await mountRest();
    expect(view.getByTestId("rest-timer").props.maxFontSizeMultiplier).toBe(1);
  });

  // A villager moved +10s/+30s up and the set stepper down about 50 dp: the column was centred and
  // the line sat in the middle of it. The controls must not depend on whether anyone came.
  it("keeps everything the hero aims at where it is, villager or not", async () => {
    const view = await mountRest();
    const bare = JSON.stringify(view.toJSON());
    expect(bare).not.toContain("villager-line-block");

    await act(() => {
      useChorusStore.setState({
        current: {
          id: 1,
          owner: "rest",
          moment: "rest",
          villager: "farmer",
          pose: "talk",
          line: "A line in the rest.",
        },
      });
    });
    const withVillager = JSON.stringify(view.toJSON());

    expect(withVillager).toContain("villager-line-block");
    // Same place for the controls, and the line comes after the last of them.
    expect(withVillager.indexOf('"rest-up-next"')).toBe(bare.indexOf('"rest-up-next"'));
    expect(withVillager.indexOf("+10s")).toBe(bare.indexOf("+10s"));
    expect(withVillager.indexOf("villager-line-block")).toBeGreaterThan(
      withVillager.indexOf('"rest-up-next"'),
    );
    // Top-anchored: a centred column re-centres around whatever is added to it.
    const scroll = view.getByTestId("rest-scroll");
    expect(JSON.stringify(scroll.props.contentContainerStyle)).toContain('"flex-start"');
  });

  it("keeps the up-next card on the radius scale", async () => {
    const view = await mountRest();
    const flat = StyleSheet.flatten(view.getByTestId("rest-up-next").props.style);
    expect(flat.borderTopLeftRadius).toBe(7);
  });

  it("puts the seal under I'm ready", async () => {
    const view = await mountRest();
    const flat = StyleSheet.flatten(view.getByTestId("session-skip-rest").props.style);
    expect(flat.borderBottomWidth).toBe(3);
    expect(flat.borderBottomColor).toBe(rawColors.primaryEdge);
  });

  it("names the rest after the round when a round just ended", async () => {
    // Mid-round: the index points at the second exercise of round 0.
    const midRound = await mountRest();
    expect(midRound.queryByText(/round_rest_title/)).toBeNull();

    // Round boundary: back to exercise 0, one round further in.
    await act(() => {
      useSessionStore.setState({ currentRoundIndex: 1, currentExerciseIndex: 0 });
    });
    expect(midRound.queryByText(/round_rest_title/)).not.toBeNull();
  });

  /**
   * The wiring, not the counting. `useCountdownCues` is proven on its own in
   * __tests__/countdown-cues.test.ts and the setting is proven in __tests__/store-settings.test.ts;
   * nothing proved this screen actually calls the hook. Delete the one line in RestView and every
   * other test here still passes — which is exactly how the 1.8.1 Sound Effects switch stayed
   * wired to a map of nulls for seven months.
   */
  it("counts its last three seconds out loud, then announces the zero", async () => {
    const mockedPlayCue = playCue as jest.MockedFunction<typeof playCue>;
    mockedPlayCue.mockClear();

    await mountRest();

    // One second per act(), not one 31-second jump: React batches the state updates inside a
    // single act, so a jump renders once with the final value and the screen would only ever
    // announce the zero. The hook is right either way — it fires "go" alone on a skip, which is
    // what an app returning from the background does — but the ticks are only observable when
    // the render happens per second, which is what really happens on a phone.
    for (let second = 0; second <= REST_SECONDS; second++) {
      await act(() => {
        jest.advanceTimersByTime(1000);
      });
    }

    expect(mockedPlayCue.mock.calls.map(([cue]) => cue)).toEqual(["tick", "tick", "tick", "go"]);
  });

  it("logs a count typed over the last set", async () => {
    // The set the hero just finished, logged at its target of 10. They did 40.
    useSessionStore.setState({
      results: [
        {
          exerciseId: 1,
          result: { type: "reps", value: 10 },
          target: { type: "reps", value: 10 },
        },
      ] as never,
    });
    const view = await mountRest();

    const count = view.getByTestId("rest-result-input");
    await act(() => fireEvent(count, "focus"));
    await act(() => fireEvent.changeText(count, "40"));

    expect(useSessionStore.getState().results[0]?.result.value).toBe(40);
  });

  // Stopping the clock takes a second or two, so a hold is corrected to the second, not by fives.
  it("steps a hold by one second", async () => {
    useSessionStore.setState({
      results: [
        { exerciseId: 1, result: { type: "time", value: 32 }, target: { type: "time", value: 30 } },
      ] as never,
    });
    const view = await mountRest();

    await fireEvent.press(view.getByLabelText("session.decrease_result_accessibility"));
    expect(useSessionStore.getState().results[0]?.result.value).toBe(31);
    await fireEvent.press(view.getByLabelText("session.increase_result_accessibility"));
    expect(useSessionStore.getState().results[0]?.result.value).toBe(32);
  });

  // A per-side hold short of its target logged its weaker side: lower than the hold felt, so the
  // card says why. Not when only one side was worked, nor when both passed the target (an average).
  it.each([
    ["both sides, one short", true, 5, true],
    ["one side only", false, 5, false],
    ["both sides past the target", true, 25, false],
  ])("explains the weaker side: %s", async (_case, bothSides, value, shown) => {
    useSessionStore.setState({
      results: [
        {
          exerciseId: 1,
          result: { type: "time", value },
          target: { type: "time", value: 20 },
          pricing: {
            secondsPerRep: 3,
            difficulty: "medium",
            style: "strength",
            perSide: bothSides,
          },
        },
      ] as never,
    });
    const view = await mountRest();

    expect(view.queryByTestId("rest-weaker-side") !== null).toBe(shown);
  });

  // A figure the hero lowers by hand is theirs, not the weaker-side rule's.
  it("does not explain a value the hero lowered with the stepper", async () => {
    useSessionStore.setState({
      results: [
        {
          exerciseId: 1,
          result: { type: "time", value: 22 },
          target: { type: "time", value: 20 },
          pricing: { secondsPerRep: 3, difficulty: "medium", style: "strength", perSide: true },
        },
      ] as never,
    });
    const view = await mountRest();
    await act(() => useSessionStore.getState().updateLastResult(17));

    expect(useSessionStore.getState().results[0]?.result.value).toBe(17);
    expect(view.queryByTestId("rest-weaker-side")).toBeNull();
  });

  it("stays resting while the timer still has time on it", async () => {
    await mountRest();

    await act(() => {
      jest.advanceTimersByTime((REST_SECONDS - 5) * 1000);
    });

    expect(useSessionStore.getState().status).toBe("resting");
  });

  it("starts the next exercise on its own when the rest timer reaches zero", async () => {
    await mountRest();

    await act(() => {
      jest.advanceTimersByTime((REST_SECONDS + 1) * 1000);
    });

    const state = useSessionStore.getState();
    expect(state.status).toBe("running");
    // The index was already advanced before rest began — auto-advancing must not skip an
    // exercise on top of it.
    expect(state.currentExerciseIndex).toBe(1);
  });

  // The rest behind the last set: the count is still correctable, nothing is up next, there is
  // no clock to wait out (it was a dead 28 s countdown, audit 2026-10-03), and the way out is the
  // summary.
  describe("after the last set", () => {
    const finalRest = (value = 12, target = 12) =>
      useSessionStore.setState({
        currentRoundIndex: 1,
        currentExerciseIndex: mockQuest.exercises.length,
        timerDuration: FINAL_REST_SECONDS,
        results: [
          {
            exerciseId: 2,
            result: { type: "reps", value },
            target: { type: "reps", value: target },
          },
        ] as never,
      });

    it("offers the correction and the summary, with no countdown", async () => {
      const mockedPlayCue = playCue as jest.MockedFunction<typeof playCue>;
      mockedPlayCue.mockClear();
      finalRest();
      const view = await mountRest();

      expect(view.getByText("session.final_rest_title")).toBeTruthy();
      expect(view.getByTestId("rest-result-input")).toBeTruthy();
      expect(view.getByTestId("session-skip-rest")).toBeTruthy();
      expect(view.queryByTestId("rest-up-next")).toBeNull();
      expect(view.queryByText(/^\d+:\d{2}$/)).toBeNull();
      expect(view.queryByText("+10s")).toBeNull();

      await act(() => {
        jest.advanceTimersByTime((REST_SECONDS + 5) * 1000);
      });

      // A quest's rest is not its clock: the hero corrects, then opens the summary.
      expect(useSessionStore.getState().status).toBe("resting");
      expect(mockedPlayCue).not.toHaveBeenCalled();

      await act(() => fireEvent.press(view.getByTestId("session-skip-rest")));
      expect(useSessionStore.getState().status).toBe("finished");
    });

    // A hero who walked away still reaches the summary, which is what saves the session.
    it("ends on its own after the long, unshown grace", async () => {
      (playCue as jest.MockedFunction<typeof playCue>).mockClear();
      finalRest();
      await mountRest();

      await act(() => {
        jest.advanceTimersByTime((FINAL_REST_SECONDS + 1) * 1000);
      });

      expect(useSessionStore.getState().status).toBe("finished");
      expect(playCue).not.toHaveBeenCalled();
    });

    it("still settles an unanswered runaway hold when the summary is opened", async () => {
      useSessionStore.setState({
        currentRoundIndex: 1,
        currentExerciseIndex: mockQuest.exercises.length,
        results: [
          {
            exerciseId: 2,
            roundIndex: 1,
            result: { type: "time", value: 362 },
            target: { type: "time", value: 35 },
          },
        ] as never,
      });
      const view = await mountRest();
      expect(view.queryByTestId("rest-hold-check")).not.toBeNull();

      await act(() => fireEvent.press(view.getByTestId("session-skip-rest")));

      expect(useSessionStore.getState().status).toBe("finished");
      expect(useSessionStore.getState().results[0]?.result.value).toBe(35);
    });
  });

  // Right above "Up next: <another movement>", an unnamed "did you do more or less?" read as a
  // question about the next one.
  it("names the movement just finished on the adjust row, not the next one", async () => {
    useSessionStore.setState({
      results: [
        { exerciseId: 1, result: { type: "reps", value: 10 }, target: { type: "reps", value: 10 } },
      ] as never,
    });
    const view = await mountRest();

    const label = view.getByTestId("rest-adjust-label");
    expect(within(label).getByText("Pushups")).toBeTruthy();
    expect(within(label).queryByText("Plank")).toBeNull();
    // The up-next card still names the next one.
    expect(within(view.getByTestId("rest-up-next")).getByText("Plank")).toBeTruthy();
  });

  describe("a hold that ran far past its target", () => {
    const hold = (value: number) =>
      useSessionStore.setState({
        results: [
          {
            exerciseId: 2,
            roundIndex: 0,
            result: { type: "time", value },
            target: { type: "time", value: 35 },
          },
        ] as never,
      });

    it("asks only when the hold is suspicious", async () => {
      hold(40);
      const view = await mountRest();
      expect(view.queryByTestId("rest-hold-check")).toBeNull();

      await act(() => hold(362));
      expect(view.queryByTestId("rest-hold-check")).not.toBeNull();
    });

    it("logs the target on one answer and keeps the held time on the other", async () => {
      hold(362);
      const view = await mountRest();

      await act(() => fireEvent.press(view.getByTestId("rest-hold-target")));
      expect(useSessionStore.getState().results[0]?.result.value).toBe(35);
      expect(view.queryByTestId("rest-hold-check")).toBeNull();

      await act(() => hold(362));
      await act(() => fireEvent.press(view.getByTestId("rest-hold-keep")));
      expect(useSessionStore.getState().results[0]?.result.value).toBe(362);
      expect(view.queryByTestId("rest-hold-check")).toBeNull();
    });
  });

  // At Android font scale 1.3 the label column grew until it pushed the stepper's "+" off the
  // card: it had no flex, so it never gave way. The label shrinks and wraps, the controls do not.
  it("lets the adjust label shrink and keeps the stepper whole", async () => {
    useSessionStore.setState({
      results: [
        { exerciseId: 1, result: { type: "reps", value: 10 }, target: { type: "reps", value: 10 } },
      ] as never,
    });
    const view = await mountRest();

    const label = StyleSheet.flatten(view.getByTestId("rest-adjust-label").props.style);
    const controls = StyleSheet.flatten(view.getByTestId("rest-adjust-controls").props.style);
    expect(label.flexShrink).toBe(1);
    expect(controls.flexShrink).toBe(0);
  });

  // The pain rule lived on a page behind Settings. "I couldn't" is the tap that says something
  // may be wrong, so the rest that follows it is where the rule is said.
  it("says the pain rule after a skipped set, and at no other rest", async () => {
    const rested = await mountRest();
    expect(rested.queryByTestId("rest-pain-rule")).toBeNull();
    // A normal rest gains nothing.
    expect(rested.queryByTestId("session-pain-stop")).toBeNull();
    await rested.unmount();

    useSessionStore.setState({ lastSetSkipped: true });
    const skipped = await mountRest();
    // Translations are keys in this suite (see the `@/i18n` mock above).
    expect(skipped.getByText("session.pain_rule")).toBeTruthy();
    expect(skipped.getByTestId("session-pain-stop")).toBeTruthy();
  });

  describe("interval modes", () => {
    it("offers EMOM, AMRAP and Tabata on a rest with a movement after it", async () => {
      const view = await mountRest();
      expect(view.getByTestId("rest-interval-emom")).toBeTruthy();
      expect(view.getByTestId("rest-interval-amrap")).toBeTruthy();
      expect(view.getByTestId("rest-interval-tabata")).toBeTruthy();
      expect(view.queryByTestId("rest-interval-state")).toBeNull();
    });

    it("offers no mode on the final rest: nothing comes after it", async () => {
      useSessionStore.setState({
        currentRoundIndex: 1,
        currentExerciseIndex: mockQuest.exercises.length,
        timerDuration: FINAL_REST_SECONDS,
      });
      const view = await mountRest();
      expect(view.queryByTestId("rest-interval-emom")).toBeNull();
      expect(view.queryByTestId("rest-interval-superset")).toBeNull();
      expect(view.queryByTestId("rest-interval-state")).toBeNull();
    });

    it("offers a Superset button pairing the last movement with the next one", async () => {
      // Resting points at the upcoming Plank; the set just logged was Pushups.
      useSessionStore.setState({
        results: [
          {
            exerciseId: 1,
            roundIndex: 0,
            result: { type: "reps", value: 10 },
            target: { type: "reps", value: 10 },
          },
        ] as never,
      });
      const view = await mountRest();
      expect(view.getByTestId("rest-interval-superset")).toBeTruthy();
    });

    it("offers no Superset button with no set behind the rest", async () => {
      const view = await mountRest();
      expect(view.queryByTestId("rest-interval-superset")).toBeNull();
    });

    it("a Superset tap re-clocks the rest to the block and names the side", async () => {
      useSessionStore.setState({
        results: [
          {
            exerciseId: 1,
            roundIndex: 0,
            result: { type: "reps", value: 10 },
            target: { type: "reps", value: 10 },
          },
        ] as never,
      });
      const view = await mountRest();
      await act(() => fireEvent.press(view.getByTestId("rest-interval-superset")));
      const superset = useSessionStore.getState().superset;
      expect(superset?.a.id).toBe(1);
      expect(superset?.b.id).toBe(2);
      expect(superset?.rounds).toBe(3);
      expect(useSessionStore.getState().timerDuration).toBe(270);
      expect(view.getByTestId("rest-timer")).toHaveTextContent("4:30");
      expect(view.getByTestId("rest-interval-state")).toHaveTextContent(
        "session.interval_round:1/3 · Pushups · 0:30",
      );
      expect(view.queryByTestId("rest-interval-superset")).toBeNull();
      expect(view.queryByText("+10s")).toBeNull();
    });

    it("a Tabata tap re-clocks the rest to the block and says the round", async () => {
      const view = await mountRest();
      await act(() => fireEvent.press(view.getByTestId("rest-interval-tabata")));
      expect(useSessionStore.getState().intervalMode).toEqual({ kind: "tabata" });
      expect(useSessionStore.getState().timerDuration).toBe(240);
      expect(view.getByTestId("rest-timer")).toHaveTextContent("4:00");
      expect(view.getByTestId("rest-interval-state")).toHaveTextContent(
        "session.interval_round:1/8 · session.interval_work 0:20",
      );
      // The chips are gone once a block runs, and so are the +10s/+30s buttons: the
      // block's total is its preset, not a rest to stretch.
      expect(view.queryByTestId("rest-interval-tabata")).toBeNull();
      expect(view.queryByText("+10s")).toBeNull();
      expect(view.queryByText("+30s")).toBeNull();
    });

    it("an EMOM tap says the minute, an AMRAP tap says the one instruction", async () => {
      const view = await mountRest();
      await act(() => fireEvent.press(view.getByTestId("rest-interval-emom")));
      expect(view.getByTestId("rest-interval-state")).toHaveTextContent(
        "session.interval_round:1/5 · session.interval_minute_left:1:00",
      );
      await view.unmount();

      useSessionStore.setState({ intervalMode: null, timerDuration: REST_SECONDS });
      const again = await mountRest();
      await act(() => fireEvent.press(again.getByTestId("rest-interval-amrap")));
      expect(again.getByTestId("rest-interval-state")).toHaveTextContent(
        "session.interval_amrap_hint",
      );
    });
  });
});
