import { act, fireEvent, render } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";

import { WarmupView } from "@/components/session/WarmupView";
import { PREP_SECONDS, WARMUP_SEQUENCE } from "@/constants/warmup";
import { listExercises } from "@/db/exercises";
import { playCue } from "@/src/sounds";
import { useSessionStore } from "@/stores/session";
import { useSettingsStore } from "@/stores/settings";
import config from "@/tamagui.config";

/**
 * Regression: the warm-up advances itself when its timer runs out, and `useSessionTimer`
 * used to report `remainingSeconds: 0` on the first render. The effect read that zero as
 * "this step is over" and fired `nextWarmupStep()` on mount, so every session started on the
 * second movement and the first one was never shown.
 */

// Setting aside is not what this file is about.
jest.mock("@/hooks/useSetAside");

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("@/db/quests", () => ({}));
jest.mock("@/db/exercises", () => ({
  listExercises: jest.fn().mockResolvedValue([]),
  // Mirrors the real one: seed rows only. The view must not resolve a warm-up step to a
  // same-named movement the hero wrote.
  officialByName: (catalogue: { enName: string; creator: string }[], enName: string) =>
    catalogue.find((e) => e.enName === enName && e.creator === "Admin"),
}));
jest.mock("@/db/preferences", () => ({
  preferences: {
    getSavedSession: jest.fn().mockResolvedValue(null),
    setSavedSession: jest.fn().mockResolvedValue(undefined),
    clearSavedSession: jest.fn().mockResolvedValue(undefined),
    getWarmupEnabled: jest.fn().mockResolvedValue(true),
  },
}));
jest.mock("@/db", () => ({ preferences: {} }));
jest.mock("@/i18n", () => ({ i18n: { changeLanguage: jest.fn() } }));
jest.mock("@/src/i18n/deviceLanguage", () => ({ getDevicePreferredAppLanguage: () => "en" }));
jest.mock("@/src/sounds", () => ({ playCue: jest.fn(), warm: jest.fn() }));
// The key, with the time it was handed: "what is left" is asserted on its number.
jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, opts?: { time?: string }) => (opts?.time ? `${key} ${opts.time}` : key),
  }),
}));

async function mountWarmup() {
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
          <WarmupView />
        </TamaguiProvider>
      </SafeAreaProvider>,
    );
  });
  return result;
}

/** One second per act(): a jump renders once with the final value, and the seconds between are lost. */
async function tickSeconds(seconds: number) {
  for (let second = 0; second < seconds; second++) {
    await act(() => {
      jest.advanceTimersByTime(1000);
    });
  }
}

const cues = () => (playCue as jest.MockedFunction<typeof playCue>).mock.calls.map(([cue]) => cue);

describe("WarmupView", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    (playCue as jest.Mock).mockClear();
    useSettingsStore.setState({ warmupTransition: "5" });
    // Mid-movement by default: most of what is pinned here is the movement's own clock. The
    // cases about the wait before it set it up themselves.
    useSessionStore.setState({
      status: "warmup",
      // The sequence lives in state now (built per quest by `buildWarmup`), so a test that
      // drives the store directly has to seed it — the view renders nothing without one.
      warmupSequence: WARMUP_SEQUENCE,
      warmupIndex: 0,
      warmupPrep: false,
      timerStartTimestamp: Date.now(),
      timerDuration: WARMUP_SEQUENCE[0].seconds,
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("stays on the first movement when it mounts", async () => {
    await mountWarmup();

    expect(useSessionStore.getState().warmupIndex).toBe(0);
    expect(useSessionStore.getState().warmupPrep).toBe(false);
  });

  // Issue #198: the next movement opens on its transition, which then starts it. Walked second by
  // second, because the render where a movement becomes a transition still reads the movement's
  // zero, and that zero must not end the transition before it is shown.
  it("a movement that runs out opens the next one's transition, which then starts it", async () => {
    await mountWarmup();

    await tickSeconds(WARMUP_SEQUENCE[0].seconds);
    expect(useSessionStore.getState().warmupIndex).toBe(1);
    expect(useSessionStore.getState().warmupPrep).toBe(true);
    expect(useSessionStore.getState().timerDuration).toBe(5);

    await tickSeconds(5);
    expect(useSessionStore.getState().warmupIndex).toBe(1);
    expect(useSessionStore.getState().warmupPrep).toBe(false);
    expect(useSessionStore.getState().timerDuration).toBe(WARMUP_SEQUENCE[1]?.seconds);
  });

  // A get-ready countdown before every movement made a continuous warm-up a series of waits
  // (audit 2026-10-03): "off" keeps the chaining for whoever wants it.
  it("with transitions off, a movement that runs out starts the next one on its clock", async () => {
    useSettingsStore.setState({ warmupTransition: "off" });
    await mountWarmup();

    await act(() => {
      jest.advanceTimersByTime(WARMUP_SEQUENCE[0].seconds * 1000 + 200);
    });

    expect(useSessionStore.getState().warmupIndex).toBe(1);
    expect(useSessionStore.getState().warmupPrep).toBe(false);
    expect(useSessionStore.getState().timerDuration).toBe(WARMUP_SEQUENCE[1]?.seconds);
  });

  // The transitions still ahead are warm-up time the quest screen announced (`WarmupPreview`), so
  // the line counts them; the wait on screen is not counted (F3, below).
  it("counts the transitions still ahead in what is left", async () => {
    const { getByTestId } = await mountWarmup();

    const total =
      WARMUP_SEQUENCE.reduce((sum, step) => sum + step.seconds, 0) +
      (WARMUP_SEQUENCE.length - 1) * 5;
    const clock = `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
    expect(getByTestId("warmup-left")).toHaveTextContent(new RegExp(clock));
  });

  // Audit 2026-10-11, F3: the wait was counted in, so the line ran down before anything had
  // started. What is left is the warm-up, whole, until the first movement's clock starts.
  it("holds what is left still during the wait", async () => {
    useSessionStore.setState({
      warmupPrep: true,
      timerStartTimestamp: Date.now(),
      timerDuration: PREP_SECONDS,
    });
    const { getByTestId } = await mountWarmup();

    const total =
      WARMUP_SEQUENCE.reduce((sum, step) => sum + step.seconds, 0) +
      (WARMUP_SEQUENCE.length - 1) * 5;
    const clock = `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
    expect(getByTestId("warmup-left")).toHaveTextContent(new RegExp(clock));
    await tickSeconds(3);
    expect(getByTestId("warmup-left")).toHaveTextContent(new RegExp(clock));
  });

  /**
   * The trap in the auto-advance: on the render where a movement becomes a wait, the timer still
   * reads the movement's zero. An effect that re-ran on that render took the zero for the end of
   * the wait and started the movement before the wait was ever shown. Walked through the whole
   * wait and five seconds into the movement, because "the wait was skipped" and "the movement was
   * skipped" are both claims about what happens after the transition.
   */
  it("the wait ends on its own and the movement then runs its whole clock", async () => {
    useSessionStore.setState({
      warmupPrep: true,
      timerStartTimestamp: Date.now(),
      timerDuration: PREP_SECONDS,
    });
    await mountWarmup();

    await tickSeconds(PREP_SECONDS);
    expect(useSessionStore.getState().warmupIndex).toBe(0);
    expect(useSessionStore.getState().warmupPrep).toBe(false);
    expect(useSessionStore.getState().timerDuration).toBe(WARMUP_SEQUENCE[0].seconds);

    await tickSeconds(5);
    expect(useSessionStore.getState().warmupIndex).toBe(0);
    expect(useSessionStore.getState().warmupPrep).toBe(false);
  });

  it("a wait for GO waits, and GO starts the movement", async () => {
    // No clock is what "wait for GO" is (prepTimer in stores/session.ts).
    useSessionStore.setState({ warmupPrep: true, timerStartTimestamp: null, timerDuration: 0 });
    const { getByTestId } = await mountWarmup();

    await tickSeconds(60);
    expect(useSessionStore.getState().warmupIndex).toBe(0);
    expect(useSessionStore.getState().warmupPrep).toBe(true);
    expect(cues()).toEqual([]);

    await fireEvent.press(getByTestId("session-prep-go"));

    expect(useSessionStore.getState().warmupPrep).toBe(false);
    expect(useSessionStore.getState().timerDuration).toBe(WARMUP_SEQUENCE[0].seconds);
  });

  /**
   * The report: no beep on any warm-up movement, only on the last one. This screen was the one
   * timed view that never called `useCountdownCues`. The wait counts down the same way, so the
   * sounds of a warm-up are the sounds of the rest of a session: 3-2-1, then "done" when a
   * movement ends and "go" when a transition does.
   */
  it("counts down every movement to done and every transition to go", async () => {
    await mountWarmup();

    await tickSeconds(WARMUP_SEQUENCE[0].seconds);
    expect(cues()).toEqual(["tick", "tick", "tick", "done"]);
    expect(useSessionStore.getState().warmupIndex).toBe(1);
    expect(useSessionStore.getState().warmupPrep).toBe(true);

    (playCue as jest.Mock).mockClear();
    await tickSeconds(5);
    expect(cues()).toEqual(["tick", "tick", "tick", "go"]);
    expect(useSessionStore.getState().warmupPrep).toBe(false);

    (playCue as jest.Mock).mockClear();
    await tickSeconds(WARMUP_SEQUENCE[1]?.seconds ?? 0);

    expect(cues()).toEqual(["tick", "tick", "tick", "done"]);
    expect(useSessionStore.getState().warmupIndex).toBe(2);
  });

  // With the gap off there is no wait to say "go": a "done" there would tell the hero to stop.
  it("with no gap, each movement's end starts the next, and only the last is done", async () => {
    useSettingsStore.setState({ warmupTransition: "off" });
    useSessionStore.setState({ warmupSequence: WARMUP_SEQUENCE.slice(0, 2) });
    await mountWarmup();

    await tickSeconds(WARMUP_SEQUENCE[0].seconds);
    expect(cues()).toEqual(["tick", "tick", "tick", "go"]);
    expect(useSessionStore.getState().warmupIndex).toBe(1);

    (playCue as jest.Mock).mockClear();
    await tickSeconds(WARMUP_SEQUENCE[1]?.seconds ?? 0);
    expect(cues()).toEqual(["tick", "tick", "tick", "done"]);
  });

  // "Slide one arm under the other", and nothing about the other arm: thirty seconds of one side.
  it("tells a one-sided movement when to switch sides", async () => {
    useSessionStore.setState({
      warmupSequence: [{ exerciseName: "Thread the Needle", seconds: 30 }, ...WARMUP_SEQUENCE],
      timerDuration: 30,
    });
    (listExercises as jest.Mock).mockResolvedValueOnce([
      { enName: "Thread the Needle", creator: "Admin", perSide: true, imagePath: "unknown" },
    ]);
    const { getByTestId } = await mountWarmup();

    // i18n is not initialised in tests, so `t()` echoes the key.
    expect(getByTestId("warmup-sides").props.children).toBe("session.each_side");

    await tickSeconds(15);

    expect(getByTestId("warmup-sides").props.children).toBe("session.switch_sides");

    // The step's end is its "done", alone. When the next step is not per side the switch countdown
    // stops, and it used to stop on the 0 that meant "no countdown": a switch cue 40 ms after the
    // zero, seen on the emulator, drowning it.
    (playCue as jest.Mock).mockClear();
    await tickSeconds(15);
    expect(cues()).toEqual(["tick", "tick", "tick", "done"]);
  });

  it("shows the movement's description on the wait, before its clock runs", async () => {
    useSessionStore.setState({
      warmupPrep: true,
      timerStartTimestamp: Date.now(),
      timerDuration: PREP_SECONDS,
    });
    (listExercises as jest.Mock).mockResolvedValueOnce([
      {
        enName: WARMUP_SEQUENCE[0].exerciseName,
        frName: "Jumping Jack",
        enDescription: "Jump while spreading your legs and raising your arms overhead.",
        frDescription: "Sautez en écartant les jambes et en levant les bras.",
        imagePath: "unknown",
        creator: "Admin",
      },
    ]);

    const { getByText } = await mountWarmup();

    expect(
      getByText("Jump while spreading your legs and raising your arms overhead."),
    ).toBeTruthy();
  });

  it("shows the whole description, not a truncated head", async () => {
    // A user wrote in about exactly this: they did not know the movement, and the three lines
    // this screen allowed cut the instructions off mid-sentence while the clock ran.
    const howTo =
      "Stand tall with your feet together and your arms at your sides, then jump your feet " +
      "wide while sweeping your arms overhead, and jump back. Keep the landing soft and the " +
      "rhythm even, because this step is here to raise your temperature rather than tire you.";

    (listExercises as jest.Mock).mockResolvedValueOnce([
      {
        enName: WARMUP_SEQUENCE[0].exerciseName,
        frName: "Jumping Jack",
        enDescription: howTo,
        frDescription: howTo,
        imagePath: "unknown",
        creator: "Admin",
      },
    ]);

    const { getByText } = await mountWarmup();

    expect(getByText(howTo).props.numberOfLines).toBeUndefined();
  });

  // Issue #145: the hero who cannot jump met the jump here and had only Next and Skip. "Not for
  // me" sets it aside and takes it out of what is left, so the wait opens on the next movement.
  it("Not for me takes the movement out of the warm-up and opens the next one's transition", async () => {
    const [first, second] = WARMUP_SEQUENCE;
    (listExercises as jest.Mock).mockResolvedValueOnce([
      {
        enName: first.exerciseName,
        frName: first.exerciseName,
        enDescription: "",
        frDescription: "",
        imagePath: "unknown",
        creator: "Admin",
      },
    ]);

    const { getByTestId } = await mountWarmup();
    await act(async () => {
      await fireEvent.press(getByTestId("session-warmup-not-for-me"));
    });

    const state = useSessionStore.getState();
    expect(state.warmupSequence.map((s) => s.exerciseName)).not.toContain(first.exerciseName);
    expect(state.warmupSequence[state.warmupIndex]?.exerciseName).toBe(second?.exerciseName);
    expect(state.warmupPrep).toBe(true);
  });
});

describe("WarmupView movement name", () => {
  it("is a 20 px title-face heading, not a caption", async () => {
    useSessionStore.setState({
      status: "warmup",
      warmupSequence: WARMUP_SEQUENCE,
      warmupIndex: 0,
      warmupPrep: false,
      timerStartTimestamp: Date.now(),
      timerDuration: WARMUP_SEQUENCE[0].seconds,
    });
    const { getByTestId } = await mountWarmup();

    const style = StyleSheet.flatten(getByTestId("warmup-name").props.style);
    expect(style.fontSize).toBe(20);
    expect(style.fontFamily).toBe(config.fonts.heading.face[700].normal);
  });
});

describe("WarmupView countdown", () => {
  it("sits outside the scrolling area, so a small screen at a large font never hides it", async () => {
    useSessionStore.setState({
      status: "warmup",
      warmupSequence: WARMUP_SEQUENCE,
      warmupIndex: 0,
      warmupPrep: false,
      timerStartTimestamp: Date.now(),
      timerDuration: WARMUP_SEQUENCE[0].seconds,
    });
    const { getByTestId } = await mountWarmup();

    type Node = { type: unknown; parent: Node | null };
    const inScroll = (node: Node | null): boolean =>
      node !== null && (String(node.type).includes("ScrollView") || inScroll(node.parent));
    expect(inScroll(getByTestId("warmup-name"))).toBe(true);
    expect(inScroll(getByTestId("warmup-clock"))).toBe(false);
  });
});
