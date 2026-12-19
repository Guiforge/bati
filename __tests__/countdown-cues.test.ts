import { act, renderHook } from "@testing-library/react-native";

import { useCountdownCues } from "@/hooks/useCountdownCues";
import { playCue, warm } from "@/src/sounds";
import { useSettingsStore } from "@/stores/settings";

/**
 * The beeps must fire exactly three times on the way down and once on zero — no more.
 *
 * The three cases this exists for are all "it fires when it should not": a timed exercise that
 * runs into overtime, a rep-based exercise whose timer never starts, and a re-render at the same
 * second. Each of them looked like it needed a guard parameter and does not, which is only true
 * as long as this file says so.
 */

jest.mock("@/src/sounds", () => ({
  playCue: jest.fn(),
  warm: jest.fn(),
}));

jest.mock("@/stores/settings", () => ({
  useSettingsStore: jest.fn(),
}));

const mockedPlayCue = playCue as jest.MockedFunction<typeof playCue>;
const mockedWarm = warm as jest.MockedFunction<typeof warm>;
const mockedStore = useSettingsStore as unknown as jest.Mock;

function withSound(enabled: boolean) {
  mockedStore.mockImplementation(
    (selector: (s: { soundEnabled: boolean; soundPack: string }) => unknown) =>
      selector({ soundEnabled: enabled, soundPack: "soft" }),
  );
}

/**
 * Play a countdown through the hook and collect the cues, in order.
 *
 * Mounts one second above the sequence so every entry in it is a *new* second. Mounting straight
 * onto a value is silent by design — a screen appearing mid-countdown should not announce the
 * second that was already running — and `from` is there for the tests that check exactly that.
 */
async function countDown(
  seconds: number[],
  { from = (seconds[0] ?? 0) + 1 } = {},
): Promise<string[]> {
  const { rerender } = await renderHook((s: number) => useCountdownCues(s), {
    initialProps: from,
  });
  for (const second of seconds) {
    await act(async () => {
      await rerender(second);
    });
  }
  return mockedPlayCue.mock.calls.map(([cue]) => cue);
}

beforeEach(() => {
  jest.clearAllMocks();
  withSound(true);
});

describe("useCountdownCues", () => {
  test("beeps the last three seconds and once on zero", async () => {
    expect(await countDown([5, 4, 3, 2, 1, 0])).toEqual(["tick", "tick", "tick", "go"]);
    // All of them in the hero's pack.
    expect(mockedPlayCue.mock.calls.map(([, pack]) => pack)).toEqual(Array(4).fill("soft"));
  });

  // A timed exercise is not stopped by its own timer: the hero decides when the hold is over,
  // and `remainingSeconds` keeps falling. Zero is announced once and then the set is silent.
  test("goes quiet in overtime instead of beeping every second", async () => {
    // Mounted above the beeping range on purpose, so what this measures is overtime and not the
    // mount rule below.
    expect(await countDown([2, 1, 0, -1, -2, -3, -4], { from: 10 })).toEqual([
      "tick",
      "tick",
      "go",
    ]);
  });

  // useSessionTimer ticks at 10 Hz. Only one in ten of those renders is a new second.
  test("a re-render at the same second says nothing", async () => {
    expect(await countDown([3, 3, 3, 2, 2, 1, 1, 0, 0])).toEqual(["tick", "tick", "tick", "go"]);
  });

  // A rep-based exercise has no timer, so useSessionTimer parks remainingSeconds at 0 forever.
  // Mounting on that zero must not sound like a set just ended.
  test("a rep-based exercise, parked at zero, never fires", async () => {
    expect(await countDown([0, 0], { from: 0 })).toEqual([]);
  });

  // Pause freezes the count and resume shifts the start timestamp, so a second can repeat but
  // never come back up. Adding rest time is the one crossing that *should* beep twice.
  test("added rest time counts down again", async () => {
    expect(await countDown([3, 2, 33, 3, 2, 1, 0])).toEqual([
      "tick",
      "tick",
      "tick",
      "tick",
      "tick",
      "go",
    ]);
  });

  // CountdownView used to open on exactly 3, and a wait resumed late from a pause still can. A
  // blanket "the mount is silent" rule showed a 3 on screen and beeped twice.
  test("a view that opens inside the last three seconds counts all of them", async () => {
    expect(await countDown([3, 2, 1, 0], { from: 3 })).toEqual(["tick", "tick", "tick", "go"]);
  });

  // Android stops the 10 Hz interval while the app is backgrounded, and React batches a burst of
  // updates into one render either way, so a resume arrives as one large step rather than a
  // sequence. The range test is what makes that land correctly, and it is worth pinning: a guard
  // rewritten as `remainingSeconds <= 3` would beep through the whole of overtime.
  test("a backgrounded rest announces zero once, without the ticks it slept through", async () => {
    expect(await countDown([40, 0])).toEqual(["go"]);
  });

  test("a backgrounded timed set wakes up in overtime and stays silent", async () => {
    expect(await countDown([40, -90])).toEqual([]);
  });

  test("says nothing at all when the hero turned sound off", async () => {
    withSound(false);
    expect(await countDown([3, 2, 1, 0])).toEqual([]);
    expect(mockedWarm).not.toHaveBeenCalled();
  });

  // Building the players at the first tick loses that tick: the file is still loading when
  // play() is called. Warming on mount is the whole reason the first "3" is audible.
  test("warms the players on mount, before anything needs to be heard", async () => {
    await renderHook(() => useCountdownCues(30));
    expect(mockedWarm).toHaveBeenCalled();
  });

  // Turning sound on mid-rest re-runs the effect. The hero should hear the next second, not the
  // one they were already on replayed at them.
  test("turning sound on mid-countdown does not replay the current second", async () => {
    const { rerender } = await renderHook((s: number) => useCountdownCues(s), {
      initialProps: 5,
    });
    await act(async () => {
      await rerender(3);
    });
    await act(async () => {
      await rerender(2);
    });
    withSound(false);
    await act(async () => {
      await rerender(2);
    });
    withSound(true);
    await act(async () => {
      await rerender(2);
    });
    expect(mockedPlayCue.mock.calls.map(([cue]) => cue)).toEqual(["tick", "tick"]);
  });
});

describe("useCountdownCues with another zero", () => {
  // A per-side hold counts down to halfway through this same hook, then runs negative.
  test("a per-side hold's halfway sounds the switch, not the end of the set", async () => {
    const { rerender } = await renderHook((s: number) => useCountdownCues(s, "switch"), {
      initialProps: 4,
    });
    for (const second of [3, 2, 1, 0, -1, -30]) {
      await act(async () => {
        await rerender(second);
      });
    }
    expect(mockedPlayCue.mock.calls.map(([cue]) => cue)).toEqual([
      "tick",
      "tick",
      "tick",
      "switch",
    ]);
  });
});

describe("useCountdownCues with no countdown (null)", () => {
  async function play(values: (number | null)[], zeroCue: "go" | "switch" = "go") {
    const [first, ...rest] = values;
    const { rerender } = await renderHook((v: number | null) => useCountdownCues(v, zeroCue), {
      initialProps: first ?? null,
    });
    for (const v of rest) {
      await act(async () => {
        await rerender(v);
      });
    }
    return mockedPlayCue.mock.calls.map(([cue]) => cue);
  }

  // Seen on the emulator: a per-side warm-up step ended, the next one was not per side, and the
  // switch hook went from -15 to the 0 that used to mean "no countdown". Its cue landed 40 ms
  // after the step's real "go" and drowned it.
  test("a countdown that stops being one says nothing", async () => {
    expect(await play([-14, -15, null], "switch")).toEqual([]);
    expect(await play([12, null])).toEqual([]);
  });

  test("the countdown after it starts as a mount", async () => {
    expect(await play([null, 0])).toEqual([]);
    expect(await play([null, 5, 4, 3, 2, 1, 0])).toEqual(["tick", "tick", "tick", "go"]);
  });
});
