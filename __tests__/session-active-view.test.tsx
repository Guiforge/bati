import assert from "node:assert/strict";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";

import { ActiveExerciseView } from "@/components/session/ActiveExerciseView";
import { rawColors } from "@/constants/rawColors";
import type { Quest } from "@/db/quests";
import { useSessionStore } from "@/stores/session";
import { useSettingsStore } from "@/stores/settings";
import config from "@/tamagui.config";

/**
 * Two things the running screen got wrong, both about a moment rather than a value.
 *
 * - A tap meant for the previous screen's button (GO, "I'm ready") landed on Done, which sits at
 *   the same place, right after the screen advanced on its own, and logged a set nobody did.
 * - A boss at 0 HP kept promising critical strikes and armour maths for damage that is now zero.
 */

jest.mock("@/hooks/useSetAside");
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("@/db/quests", () => ({}));
jest.mock("@/db/preferences", () => ({
  preferences: {
    getSavedSession: jest.fn().mockResolvedValue(null),
    setSavedSession: jest.fn().mockResolvedValue(undefined),
    clearSavedSession: jest.fn().mockResolvedValue(undefined),
    getWarmupEnabled: jest.fn().mockResolvedValue(false),
    getOwnedEquipment: jest.fn().mockResolvedValue(null),
    getSetAsideExercises: jest.fn().mockResolvedValue([]),
    getUpsideDownNoticeSeen: jest.fn().mockResolvedValue(true),
  },
}));
jest.mock("@/db", () => ({ preferences: {} }));
jest.mock("@/src/i18n/deviceLanguage", () => ({ getDevicePreferredAppLanguage: () => "en" }));
jest.mock("expo-router", () => ({
  useRouter: () => ({ back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
}));
jest.mock("@/db/gps", () => ({ appendPoints: jest.fn().mockResolvedValue(undefined) }));
jest.mock("@/modules/bati-location", () => ({
  isAvailable: () => false,
  start: () => false,
  stop: () => undefined,
  addListener: () => ({ remove: () => undefined }),
}));
jest.mock("@/src/sounds", () => ({ playCue: jest.fn(), warm: jest.fn() }));
jest.mock("@/db/exercises", () => ({
  listExercises: () => Promise.resolve([]),
  officialByName: () => undefined,
  pickableExercises: (all: unknown[]) => all,
  checkForNewRungs: jest.fn(),
  ADMIN_CREATOR: "Admin",
}));

import "@/i18n";

const exercise = (id: number, enName: string) => ({
  id,
  enName,
  frName: enName,
  enDescription: null,
  frDescription: null,
  imagePath: "assets/images/exercises/walk.webp",
  creator: "Admin",
  difficulty: "easy",
  equipment: "none",
  style: "strength",
  secondsPerRep: 3,
  muscles: ["core"],
  pattern: "carry",
  prerequisiteExerciseId: null,
  retiredAt: null,
});

const quest = {
  id: 1,
  enTitle: "Round",
  frTitle: "Ronde",
  rounds: 2,
  restSeconds: 30,
  exercises: [
    { exercise: exercise(1, "Pushups"), target: { type: "reps", value: 10 } },
    { exercise: exercise(2, "Squats"), target: { type: "reps", value: 10 } },
  ],
} as unknown as Quest;

const fight = (currentHp: number) => ({
  id: 1,
  adventureId: 1,
  totalHp: 100,
  currentHp,
  weaknessMuscle: "core",
  resistanceMuscle: null,
  defeatedAt: currentHp > 0 ? null : new Date(),
  createdAt: new Date(),
  updatedAt: new Date(),
  imagePath: "unknown-boss.webp",
  enName: "Gorgon",
  frName: "Gorgone",
  deName: "Gorgone",
  esName: "Gorgona",
  tier: 0,
  shiny: false,
});

async function mount(bossFight: ReturnType<typeof fight> | null = null, withQuest: Quest = quest) {
  useSettingsStore.setState({ language: "en", reducedMotion: true });
  useSessionStore.setState({
    quest: withQuest,
    status: "running",
    currentRoundIndex: 0,
    currentExerciseIndex: 0,
    bossFight: bossFight as never,
    warmupSequence: [],
    warmupIndex: 0,
    results: [],
    pendingDamage: [],
    timerStartTimestamp: null,
    timerDuration: 0,
    lastPauseTimestamp: null,
  });
  await act(async () => {
    await render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 0, left: 0, right: 0, bottom: 0 },
        }}
      >
        <TamaguiProvider config={config} defaultTheme="dark">
          <ActiveExerciseView />
        </TamaguiProvider>
      </SafeAreaProvider>,
    );
  });
}

// The real screen in a real Tamagui provider costs tens of seconds to mount: see the note in
// __tests__/session-outing-view.test.tsx.
jest.setTimeout(180_000);

afterEach(() => {
  jest.useRealTimers();
});

describe("Done, right after the screen appears", () => {
  const done = () => screen.getByTestId("session-complete-exercise");

  test("ignores a press inside the first 700 ms, then completes", async () => {
    jest.useFakeTimers();
    await mount();

    await act(() => {
      jest.advanceTimersByTime(100);
    });
    await act(() => fireEvent.press(done()));
    expect(useSessionStore.getState().results).toHaveLength(0);

    await act(() => {
      jest.advanceTimersByTime(700);
    });
    await act(() => fireEvent.press(done()));
    expect(useSessionStore.getState().results).toHaveLength(1);
  });
});

describe("the exercise name over the art", () => {
  test("sits in a récitatif, a header in the title font", async () => {
    await mount();

    const box = screen.getByTestId("exercise-hero-name");
    expect(StyleSheet.flatten(box.props.style).borderTopWidth).toBe(1);
    expect(within(box).getByRole("header")).toBeTruthy();
  });
});

describe("the reps stepper", () => {
  test("draws both signs as icons of one size, not as text glyphs", async () => {
    await mount();

    expect(screen.queryByText("\u2212")).toBeNull();
    expect(screen.queryByText("-")).toBeNull();
    expect(screen.queryByText("+")).toBeNull();
  });

  test("both controls are there, by label", async () => {
    await mount();

    expect(screen.getByLabelText("Decrease reps by one")).toBeTruthy();
    expect(screen.getByLabelText("Increase reps by one")).toBeTruthy();
  });

  test("the three tertiary links reach 44 dp through a vertical slop of 12 or more", async () => {
    const [first, ...rest] = quest.exercises;
    assert(first);
    const described = {
      ...quest,
      exercises: [
        { ...first, exercise: { ...first.exercise, enDescription: "Lower, then press up." } },
        ...rest,
      ],
    } as Quest;
    await mount(null, described);

    for (const id of ["session-how-to", "session-swap-exercise", "session-skip-exercise"]) {
      const slop = screen.getByTestId(id).props.hitSlop;
      const vertical = typeof slop === "number" ? [slop, slop] : [slop.top, slop.bottom];
      expect(vertical.every((v: number) => v >= 12)).toBe(true);
    }
  });
});

describe("a boss that is already down", () => {
  test("drops the crit promise and the weak point, and says the rest is yours", async () => {
    await mount(fight(0));

    expect(screen.queryByText(/Critical hit/)).toBeNull();
    expect(screen.queryByText(/weak point/)).toBeNull();
    expect(screen.getByText(/cracked. The rest of this session is yours\./)).toBeTruthy();
    expect(screen.getByText(/1-2 reps left in the tank/)).toBeTruthy();
  });

  test("a live fight is unchanged", async () => {
    await mount(fight(60));

    expect(screen.getByText(/Critical hit/)).toBeTruthy();
    expect(screen.getByText(/weak point/)).toBeTruthy();
    expect(screen.queryByText(/is down\./)).toBeNull();
  });

  test("in a fight the reserve line comes first and the crit rule under it", async () => {
    await mount(fight(60));

    const lines = screen.getAllByText(/left in the tank|Critical hit/);
    expect(lines.map((l) => String(l.props.children))).toEqual([
      "Stop with 1-2 reps left in the tank, not at failure.",
      "Critical hit: 15% at one rep more, no further.",
    ]);
  });

  test("a refused skip shows the pain rule alone, no reserve and no crit", async () => {
    const [first] = quest.exercises;
    assert(first);
    await mount(fight(60), { ...quest, rounds: 1, exercises: [first] } as Quest);

    await fireEvent.press(screen.getByTestId("session-skip-exercise"));

    expect(screen.getByText("Sharp pain? Stop there.")).toBeTruthy();
    expect(screen.queryByText(/left in the tank/)).toBeNull();
    expect(screen.queryByText(/Critical hit/)).toBeNull();
  });

  // The fight reads what the app prescribed, whatever the stepper says. Promising crit odds on
  // the hero's own number would be a line the roll does not keep, so it says the cap instead.
  test("a target the hero changed says where the boss stops counting", async () => {
    const [first, ...rest] = quest.exercises;
    assert(first);
    const prescribed = first.target.value - 2;
    await mount(fight(60), { ...quest, exercises: [{ ...first, prescribed }, ...rest] } as Quest);

    expect(
      screen.getByText(`Target changed: the boss counts up to ${prescribed + 2} reps.`),
    ).toBeTruthy();
    expect(screen.queryByText(/Critical hit/)).toBeNull();
    expect(screen.getByText(/1-2 reps left in the tank/)).toBeTruthy();
  });
});

describe("the muscle a set is worth something for", () => {
  test("is the one that decides the hit, not the movement's first", async () => {
    const [first, ...rest] = quest.exercises;
    assert(first);
    await mount(
      { ...fight(100), weaknessMuscle: "chest" },
      {
        ...quest,
        exercises: [
          { ...first, exercise: { ...first.exercise, muscles: ["arms", "chest", "shoulder"] } },
          ...rest,
        ],
      },
    );

    expect(screen.getByText("Chest, weak point. 50% more damage.")).toBeTruthy();
  });
});

describe("Done is a seal", () => {
  const edge = () =>
    StyleSheet.flatten(screen.getByTestId("session-complete-exercise").props.style);

  test("carries the 3 px braise edge while the set is under target", async () => {
    await mount();
    expect(edge().borderBottomWidth).toBe(3);
    expect(edge().borderBottomColor).toBe(rawColors.primaryEdge);
  });

  test("past the target it is the green fill: no edge, an ink label", async () => {
    await mount();
    await act(() => {
      useSessionStore.setState({ timerStartTimestamp: Date.now() - 60_000, timerDuration: 5 });
    });
    expect(edge().borderBottomWidth).not.toBe(3);
    expect(screen.getByText("Finish")).toHaveStyle({ color: rawColors.bgDark });
  });
});

describe("a per-side hold", () => {
  const sidePlank = {
    ...quest,
    exercises: [
      {
        exercise: { ...exercise(3, "Side Plank"), perSide: true },
        target: { type: "time", value: 30 },
      },
    ],
  } as unknown as Quest;

  // The store runs side, switch, side (`setTimer`, `src/perSide.ts`); the view counts each phase
  // down, beeps the switch rather than the end-of-set "done", starts the second side on a "go", and
  // logs one side's worth.
  test("counts each side, gives a switch between them, and logs per side", async () => {
    const { playCue } = jest.requireMock("@/src/sounds") as { playCue: jest.Mock };
    const tick = async (seconds: number) => {
      // A second at a time: one big jump lands in one render, which the hook answers with the
      // zero alone, as it does for a phone that slept through the ticks.
      for (let second = 0; second < seconds; second++) {
        await act(() => {
          jest.advanceTimersByTime(1_000);
        });
      }
    };
    jest.useFakeTimers();
    await mount(null, sidePlank);
    await act(() => {
      useSettingsStore.setState({ soundEnabled: true });
      useSessionStore.setState({ timerStartTimestamp: Date.now(), timerDuration: 68 });
    });
    const scaleX = () =>
      (
        StyleSheet.flatten(screen.getByTestId("exercise-hero-art").props.style).transform as
          | { scaleX?: number }[]
          | undefined
      )?.[0]?.scaleX;
    const sideLine = () => screen.getByTestId("session-side").props.children;
    const glow = () =>
      StyleSheet.flatten(screen.getByTestId("session-switch-glow").props.style).opacity;
    expect(glow()).toBe(0);
    expect(sideLine()).toBe("Side 1 of 2");
    expect(screen.getByText("left of 30s per side")).toBeTruthy();
    // On the first side the hint says what comes next, not that the clock runs on past it.
    expect(screen.getByText("When this side ends, 8 s to switch.")).toBeTruthy();
    expect(scaleX()).toBe(1);

    // The switch is announced before it comes.
    await tick(25);
    expect(sideLine()).toBe("Get ready to switch sides");
    // 25 of the first side's 30 s.
    expect(screen.getByTestId("timer-bar").props.accessibilityValue.now).toBe(83);
    // The edges light up with it.
    expect(glow()).toBe(1);

    await tick(5);
    // The big figure counts the switch itself, bare, never as a side's 0:08.
    expect(screen.getByTestId("session-switch-count").props.children).toBe("8");
    expect(screen.getByTestId("session-switch-title").props.children).toBe("Switch sides");
    // And go out when the switch starts: the change itself is the signal.
    expect(glow()).toBe(0);
    expect(sideLine()).toBe("Side 1 done, side 2 next");
    expect(screen.queryByText("0:08")).toBeNull();
    // The bar drains the switch's own eight seconds.
    expect(screen.getByTestId("timer-bar").props.accessibilityValue.now).toBe(100);
    expect(screen.queryByText("left of 30s per side")).toBeNull();
    expect(screen.queryByText("Let go at the signal. That is the target.")).toBeNull();
    // The figure turns at the switch, so the hero sees the second side while getting into it.
    expect(scaleX()).toBe(-1);
    expect(playCue.mock.calls.map(([cue]) => cue)).toEqual(["tick", "tick", "tick", "switch"]);

    await tick(4);
    expect(screen.getByTestId("session-switch-count").props.children).toBe("4");
    expect(screen.getByTestId("timer-bar").props.accessibilityValue.now).toBe(50);

    await tick(4);
    expect(sideLine()).toBe("Go, side 2");
    expect(screen.getByText("0:30")).toBeTruthy();
    // The second side fills from empty, not from where the whole clock stood.
    expect(screen.getByTestId("timer-bar").props.accessibilityValue.now).toBe(0);
    // And nothing below the figure grows while the hero gets into it.
    expect(screen.queryByText("Let go at the signal. That is the target.")).toBeNull();
    expect(playCue.mock.calls.map(([cue]) => cue).slice(4)).toEqual(["tick", "tick", "tick", "go"]);

    await tick(3);
    expect(sideLine()).toBe("Side 2 of 2");

    // 49 s in, eleven into the second side: the weaker side is what the next target builds on.
    await act(() => {
      jest.advanceTimersByTime(8_000);
    });
    await act(() => fireEvent.press(screen.getByTestId("session-complete-exercise")));
    expect(useSessionStore.getState().results[0]?.result.value).toBe(11);
    // Both sides were worked, so both are paid.
    expect(useSessionStore.getState().results[0]?.pricing?.perSide).toBe(true);
  });

  // The hero who trains without looking: the end of a set must not sound like the end of a rest.
  test("the end of a timed set sounds done, not go", async () => {
    const { playCue } = jest.requireMock("@/src/sounds") as { playCue: jest.Mock };
    jest.useFakeTimers();
    await mount(null, sidePlank);
    await act(() => {
      useSettingsStore.setState({ soundEnabled: true });
      useSessionStore.setState({ timerStartTimestamp: Date.now(), timerDuration: 68 });
    });
    for (let second = 0; second < 70; second++) {
      await act(() => {
        jest.advanceTimersByTime(1_000);
      });
    }

    // The last side's countdown, and silence in the overtime after it.
    expect(playCue.mock.calls.map(([cue]) => cue).slice(-4)).toEqual([
      "tick",
      "tick",
      "tick",
      "done",
    ]);
  });

  // 10 s on the first side, 5 on the second, with no time spent waiting on a clock for a side that
  // is over: "Next side" goes straight to the switch, and the weaker side is what gets logged.
  test("Next side cuts the first side short, and the weaker side is logged", async () => {
    const tick = async (seconds: number) => {
      for (let second = 0; second < seconds; second++) {
        await act(() => {
          jest.advanceTimersByTime(1_000);
        });
      }
    };
    jest.useFakeTimers();
    await mount(null, sidePlank);
    await act(() => {
      useSessionStore.setState({ timerStartTimestamp: Date.now(), timerDuration: 68 });
    });
    await tick(10);
    await act(() => fireEvent.press(screen.getByTestId("session-next-side")));
    await tick(1);
    expect(screen.getByTestId("session-switch-title").props.children).toBe("Switch sides");
    // Nothing left to cut short, and the link keeps its place so the row does not move.
    // Hidden from screen readers too, hence the hidden-elements query.
    expect(screen.queryByTestId("session-next-side")).toBeNull();
    expect(
      screen.getByTestId("session-next-side", { includeHiddenElements: true }).props
        .accessibilityState?.disabled,
    ).toBe(true);

    // The second already ticked above is the first of the switch's eight. The second side is as
    // long as the first one was.
    await tick(7);
    expect(screen.getByText("0:10")).toBeTruthy();
    expect(screen.getByText("left of 10s per side")).toBeTruthy();

    await tick(5);
    await act(() => fireEvent.press(screen.getByTestId("session-complete-exercise")));
    expect(useSessionStore.getState().results[0]?.result.value).toBe(5);
    expect(useSessionStore.getState().results[0]?.pricing?.perSide).toBe(true);
  });

  // Tapped on the last second of the first side, after its 3-2-1: the switch sounds once, and no
  // tick slips in before it. The clock used to read the store a render late, so for one render the
  // view paired the new second side with the old count and beeped a "2" between the "1" and the
  // switch.
  test("Next side in the last seconds sounds the switch alone", async () => {
    const { playCue } = jest.requireMock("@/src/sounds") as { playCue: jest.Mock };
    jest.useFakeTimers();
    await mount(null, sidePlank);
    await act(() => {
      useSettingsStore.setState({ soundEnabled: true });
      useSessionStore.setState({ timerStartTimestamp: Date.now(), timerDuration: 68 });
    });
    for (let second = 0; second < 29; second++) {
      await act(() => {
        jest.advanceTimersByTime(1_000);
      });
    }
    const before = playCue.mock.calls.length;

    await act(() => fireEvent.press(screen.getByTestId("session-next-side")));
    await act(() => {
      jest.advanceTimersByTime(1_000);
    });

    expect(playCue.mock.calls.slice(before).map(([cue]) => cue)).toEqual(["switch"]);
  });

  describe("+10s", () => {
    const tick = async (seconds: number) => {
      for (let second = 0; second < seconds; second++) {
        await act(() => {
          jest.advanceTimersByTime(1_000);
        });
      }
    };
    const start = async () => {
      jest.useFakeTimers();
      await mount(null, sidePlank);
      await act(() => {
        useSessionStore.setState({
          timerStartTimestamp: Date.now(),
          timerDuration: 68,
          firstSideSeconds: null,
        });
      });
    };
    const extend = () => act(() => fireEvent.press(screen.getByTestId("session-extend-side")));
    const done = () => act(() => fireEvent.press(screen.getByTestId("session-complete-exercise")));
    const logged = () => useSessionStore.getState().results[0];

    test("gives ten more seconds to each side, and logs them", async () => {
      await start();
      await tick(10);
      await extend();
      expect(screen.getByText("0:30")).toBeTruthy();
      expect(screen.getByText("left of 40s per side")).toBeTruthy();

      await tick(30);
      expect(screen.getByTestId("session-switch-title")).toBeTruthy();
      expect(screen.queryByTestId("session-extend-side")).toBeNull();

      await tick(8);
      expect(screen.getByText("0:40")).toBeTruthy();
      expect(screen.queryByTestId("session-extend-side")).toBeNull();
      await tick(40);
      await done();
      expect(logged()?.result.value).toBe(40);
      expect(logged()?.pricing?.perSide).toBe(true);
    });

    test("is named for a screen reader, and goes dead after five taps", async () => {
      await start();
      const button = () => screen.getByLabelText("10 more seconds on each side");
      expect(button()).not.toBeDisabled();
      for (let i = 0; i < 5; i++) await extend();
      expect(screen.getByText("left of 1:20 per side")).toBeTruthy();
      expect(button()).toBeDisabled();
    });

    test("the weaker side still counts", async () => {
      await start();
      await extend();
      await tick(40 + 8 + 35);
      await done();
      expect(logged()?.result.value).toBe(35);
    });

    test("stopped on a first side made longer, it is one side of work", async () => {
      await start();
      await extend();
      await tick(35);
      await done();
      expect(logged()?.result.value).toBe(35);
      expect(logged()?.pricing?.perSide).toBe(false);
    });

    test("tapped during the 3-2-1, the countdown starts over and no switch sounds", async () => {
      const { playCue } = jest.requireMock("@/src/sounds") as { playCue: jest.Mock };
      await start();
      await act(() => {
        useSettingsStore.setState({ soundEnabled: true });
      });
      await tick(28);
      playCue.mockClear();
      await extend();
      await tick(8);
      expect(playCue).not.toHaveBeenCalled();
      await tick(4);
      expect(playCue.mock.calls.map(([cue]) => cue)).toEqual(["tick", "tick", "tick", "switch"]);
    });
  });

  // The hero who stops on the first side because it hurts held what they held. Halving it would
  // write a false record at the worst moment.
  test("a set stopped on the first side logs the time held", async () => {
    jest.useFakeTimers();
    await mount(null, sidePlank);
    await act(() => {
      useSessionStore.setState({ timerStartTimestamp: Date.now(), timerDuration: 68 });
    });
    await act(() => {
      jest.advanceTimersByTime(25_000);
    });
    await act(() => fireEvent.press(screen.getByTestId("session-complete-exercise")));
    expect(useSessionStore.getState().results[0]?.result.value).toBe(25);
    // One side of work is paid as one: no doubled XP or blow for a side never done.
    expect(useSessionStore.getState().results[0]?.pricing?.perSide).toBe(false);
  });
});

describe("a hold upside down", () => {
  const holdOf = (enName: string) =>
    ({
      ...quest,
      exercises: [{ exercise: exercise(4, enName), target: { type: "time", value: 40 } }],
    }) as unknown as Quest;
  const wait = (seconds: number) => act(async () => jest.advanceTimersByTime(seconds * 1000));
  const start = async (enName: string) => {
    await mount(null, holdOf(enName));
    await act(async () => useSessionStore.getState().finishCountdown());
  };

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("leaves five seconds to kick up, and counts none of them", async () => {
    await start("Free Handstand");
    expect(screen.getByTestId("session-kick-up-count")).toHaveTextContent("5");
    expect(screen.getByText("Kick up")).toBeTruthy();
    await wait(2);
    // Nothing is held: a tap here used to log a second.
    await fireEvent.press(screen.getByTestId("session-complete-exercise"));
    expect(useSessionStore.getState().results).toEqual([]);

    await wait(3);
    expect(screen.queryByTestId("session-kick-up-count")).toBeNull();
    expect(screen.getByText("0:40")).toBeTruthy();
    await wait(12);
    await fireEvent.press(screen.getByTestId("session-complete-exercise"));
    expect(useSessionStore.getState().results[0]?.result.value).toBe(12);
  });

  it("gives them again after a pause with nothing held, and keeps a hold under way", async () => {
    await start("Free Handstand");
    const { pauseSession, resumeSession } = useSessionStore.getState();
    await wait(3);
    await act(async () => pauseSession());
    await wait(60);
    await act(async () => resumeSession());
    expect(screen.getByTestId("session-kick-up-count")).toHaveTextContent("5");

    await wait(5 + 20);
    await act(async () => pauseSession());
    await wait(60);
    await act(async () => resumeSession());
    expect(screen.queryByTestId("session-kick-up-count")).toBeNull();
    expect(screen.getByText("0:20")).toBeTruthy();
  });

  it("starts any other hold at once", async () => {
    await start("Plank");
    expect(screen.queryByTestId("session-kick-up-count")).toBeNull();
    expect(screen.getByText("0:40")).toBeTruthy();
  });
});
