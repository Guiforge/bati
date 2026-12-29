import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { TamaguiProvider } from "tamagui";

import ExerciseDetails from "@/app/exercises/[id]";
import "@/i18n";
import config from "@/tamagui.config";

// The path block used to live *inside* the next-step card, which only renders when a harder
// variation exists. So on the thirteen summits — Dragon Flag, Handstand Push-Up, Muscle-Up, the
// movements a hero opens out of ambition — the whole ladder was absent. These assertions are on
// the tree's contents, not on "the screen rendered": a screen missing its best block still
// renders.

const mockPush = jest.fn();
/** Coming back to the page. */
let mockFocus: () => void = () => {};

// Setting aside is not what this file is about.
jest.mock("@/hooks/useSetAside");
jest.mock("@/db/oaths", () => ({ getOath: () => Promise.resolve(null) }));

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
  useFocusEffect: (effect: () => void) => {
    mockFocus = effect;
    require("react").useEffect(effect, [effect]);
  },
  useLocalSearchParams: () => ({ id: "30" }),
}));

jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);

jest.mock("@/stores/settings", () => ({
  useSettingsStore: (selector?: (s: { language: string }) => unknown) => {
    const state = { language: "en" };
    return selector ? selector(state) : state;
  },
}));

const mockGetExerciseById = jest.fn();
const mockGetChainTo = jest.fn();
const mockGetNextProgression = jest.fn();

jest.mock("@/db", () => ({
  preferences: { getSetAsideExercises: jest.fn().mockResolvedValue([]) },
  getExerciseById: (id: number) => mockGetExerciseById(id),
  // Seed content, so the hero actions never render here — this suite is about the ladder.
  isUserExercise: (ex: { creator: string }) => ex.creator !== "Admin",
  getExerciseUsage: () => Promise.resolve({ completedRows: 0, questRows: 0, preferenceRows: 0 }),
  retireUserExercise: jest.fn(),
  deleteUserExercise: jest.fn(),
}));
// The screen reads the hero's own sessions, and `db/movementSheet` opens the database at import
// time. The ladder is what most of this file is about, so the journal is empty unless a test
// fills it. The arrow is what makes the `const` above legal: a factory body runs on first
// require, not at hoist time.
const mockGetMovementSheet = jest.fn();
jest.mock("@/db/movementSheet", () => ({
  getMovementSheet: (id: number) => mockGetMovementSheet(id),
}));
jest.mock("@/components/exercises/ProgressTrail", () => ({
  ProgressTrail: ({ unit }: { unit: { record: number } }) => {
    const { Text } = require("react-native");
    return <Text testID="movement-sheet">{unit.record}</Text>;
  },
}));

jest.mock("@/db/exercises", () => ({
  getChainTo: (id: number) => mockGetChainTo(id),
  getNextProgression: (id: number) => mockGetNextProgression(id),
}));

const movement = (id: number, enName: string) => ({ id, enName, frName: enName, imagePath: "" });

const rung = (id: number, enName: string, isEarned: boolean) => ({
  exercise: movement(id, enName),
  metTarget: isEarned ? 3 : 0,
  required: 3,
  isEarned,
});

/** Dragon Flag — the top of the core lever path, so `getNextProgression` has nothing to return. */
const DRAGON_FLAG = {
  id: 30,
  enName: "Dragon Flag",
  frName: "Dragon flag",
  enDescription: "",
  frDescription: "",
  imagePath: "",
  creator: "Admin",
  difficulty: "hard" as const,
  equipment: "none" as const,
  style: "calisthenics" as const,
  secondsPerRep: 3,
  muscles: ["abs" as const],
  pattern: "core" as const,
  prerequisiteExerciseId: 20,
};

const CORE_PATH = ["Dead Bug", "Hollow Body Hold", "Dragon Flag"];

/**
 * Mount the Dragon Flag page with the hero standing on `position`, `earned` rungs marked as earned
 * lately, and `climbed` saying whether the summit is behind them.
 */
async function mountSummit(position: number, earned: boolean[], climbed = false) {
  mockGetChainTo.mockResolvedValue({
    rungs: CORE_PATH.map((name, i) => rung((i + 1) * 10, name, earned[i] === true)),
    position,
    climbed,
  });
  await mountScreen();
}

async function mountScreen() {
  await act(async () => {
    // Assigned rather than left as a bare statement: `render` returns a thenable-shaped result,
    // which the floating-promise rule reads as an unhandled promise.
    const _tree = render(
      <TamaguiProvider config={config} defaultTheme="dark">
        <ExerciseDetails />
      </TamaguiProvider>,
    );
    // Both ladder queries resolve on mount; let them land before any assertion runs.
    await Promise.resolve();
    return _tree;
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGetExerciseById.mockResolvedValue(DRAGON_FLAG);
  mockGetNextProgression.mockResolvedValue(null);
  mockGetMovementSheet.mockResolvedValue([]);
});

describe("the path on the exercise screen", () => {
  it("speaks on a summit, where there is no next rung to hang it on", async () => {
    await mountSummit(1, [false, false, false]);

    // Named, not numbered: "rung 1 of 3" is a coordinate nobody can want or tell anyone about.
    expect(screen.getByText(/PATH OF THE DRAGON/i)).toBeTruthy();
  });

  it("names the rung the hero stands on, never the page's own movement", async () => {
    await mountSummit(1, [false, false, false]);

    // A beginner opening Dragon Flag is pointed at Dead Bug — the honest answer to "this is too hard".
    expect(screen.getByText(/Your current rung: Dead Bug/i)).toBeTruthy();
  });

  it("does not draw the rung under way as an earned one, even the last", async () => {
    const bars = () =>
      screen
        .getAllByTestId("path-segment")
        .map((bar) => StyleSheet.flatten(bar.props.style).opacity ?? 1);
    await mountSummit(3, [true, true, false]);
    expect(bars()).toEqual([1, 1, 0.4]);

    await screen.unmount();
    await mountSummit(3, [true, true, true], true);
    expect(bars()).toEqual([1, 1, 1]);
  });

  it("opens that rung when tapped, so the path can be walked back down", async () => {
    await mountSummit(1, [false, false, false]);

    await act(async () => {
      await fireEvent.press(screen.getByText(/Your current rung: Dead Bug/i));
    });

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/exercises/10"));
  });

  it("offers the trees as a separate action, on the tree the movement belongs to", async () => {
    await mountSummit(1, [false, false, false]);

    await act(async () => {
      await fireEvent.press(screen.getByText("Your paths"));
    });

    expect(mockPush).toHaveBeenCalledWith("/paths?tree=core");
    // The card's own press still opens the rung the hero stands on.
    expect(mockPush).not.toHaveBeenCalledWith("/exercises/10");
  });

  it("declares the path climbed only once the hero has reached its top", async () => {
    await mountSummit(3, [true, true, true], true);

    expect(screen.getByText(/PATH OF THE DRAGON · CLIMBED/i)).toBeTruthy();
    // Nothing left to point at: a climbed path is not a to-do list.
    expect(screen.queryByText(/Your current rung/i)).toBeNull();
  });

  it("stays climbed after the summit's last clean sessions leave the window", async () => {
    // `isEarned` is windowed; where the hero stands is not. "Climbed" must not blink out after a
    // quiet summer (rule C, `ladderPosition`).
    await mountSummit(3, [false, false, false], true);

    expect(screen.getByText(/PATH OF THE DRAGON · CLIMBED/i)).toBeTruthy();
  });

  it("says where an unnamed path is going instead of calling its movement a rung", async () => {
    // "PLANK · RUNG 1/2" read as "the plank is rung 1". The chain ends on a movement with no path
    // name, so the caption says the hero is working up to it.
    mockGetChainTo.mockResolvedValue({
      rungs: [rung(10, "Dead Bug", false), rung(20, "Plank", false)],
      position: 1,
      climbed: false,
    });
    await mountScreen();

    expect(screen.getByText("WORKING UP TO PLANK · RUNG 1 OF 2")).toBeTruthy();
  });

  it("reads the climb from the hero's standing, never from one rung's recent sessions", async () => {
    // A top rung earned lately is not, on its own, a climbed path: `getChainTo` says whether it is.
    await mountSummit(1, [false, false, true]);

    expect(screen.getByText(/PATH OF THE DRAGON · RUNG 1\/3/i)).toBeTruthy();
    expect(screen.queryByText(/CLIMBED/i)).toBeNull();
  });

  it("counts the sessions left, which is what earns the rung", async () => {
    mockGetChainTo.mockResolvedValue(null);
    mockGetNextProgression.mockResolvedValue({
      from: movement(30, "Dragon Flag"),
      next: movement(40, "Human Flag"),
      metTarget: 1,
      required: 3,
      isEarned: false,
      alsoNext: [],
    });
    await mountScreen();

    expect(screen.getByText("Hit your target in 2 more sessions to earn it.")).toBeTruthy();
  });
});

describe("a rung that forks", () => {
  beforeEach(() => mockGetChainTo.mockResolvedValue(null));

  it("names the movements the card has no room to illustrate", async () => {
    // Push-ups opens Dip, Pike Push-Up and Diamond Push-Up; the card announced Dip and stopped.
    mockGetNextProgression.mockResolvedValue({
      from: movement(30, "Push-ups"),
      next: movement(40, "Dip"),
      metTarget: 0,
      required: 3,
      isEarned: false,
      alsoNext: [movement(50, "Pike Push-Up"), movement(60, "Diamond Push-Up")],
    });
    await mountScreen();

    // The rung is the subject, not the card's headline: "Dip also leads to…" would be a different,
    // and false, sentence. The same words close the quest log and the victory card.
    expect(
      screen.getByText("The same rung also leads to Pike Push-Up and Diamond Push-Up."),
    ).toBeTruthy();
  });

  it("says nothing extra when the rung leads to one movement", async () => {
    mockGetNextProgression.mockResolvedValue({
      from: movement(30, "Wall Push-Up"),
      next: movement(40, "Knee Push-Up"),
      metTarget: 0,
      required: 3,
      isEarned: false,
      alsoNext: [],
    });
    await mountScreen();

    expect(screen.queryByText(/also leads to/i)).toBeNull();
  });
});

describe("the hero's own numbers", () => {
  beforeEach(() => mockGetChainTo.mockResolvedValue(null));

  it("opens a trained movement on its sheet, named once in the header", async () => {
    mockGetMovementSheet.mockResolvedValue([{ type: "reps" }]);
    await mountScreen();

    expect(screen.getByTestId("movement-sheet")).toBeTruthy();
    expect(screen.getAllByText("Dragon Flag")).toHaveLength(1);
    expect(screen.queryByTestId("exercise-detail-name")).toBeNull();
    // The lesson is still on the page, under the numbers.
    expect(screen.getByText("tempo 3s/rep")).toBeTruthy();
  });

  it("reads the sessions again on coming back, keeping the page up meanwhile", async () => {
    mockGetMovementSheet.mockResolvedValue([{ type: "reps", record: 12 }]);
    await mountScreen();
    let answer: (units: unknown) => void = () => {};
    mockGetMovementSheet.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    await act(async () => mockFocus());
    expect(screen.getByTestId("movement-sheet").props.children).toBe(12);
    await act(async () => answer([{ type: "reps", record: 9 }]));
    expect(screen.getByTestId("movement-sheet").props.children).toBe(9);
  });

  it("says the read failed instead of passing for a movement never done", async () => {
    mockGetMovementSheet.mockRejectedValue(new Error("boom"));
    await mountScreen();

    expect(screen.getByText("Failed to load exercise")).toBeTruthy();
    mockGetMovementSheet.mockResolvedValue([{ type: "reps", record: 12 }]);
    await act(async () => {
      await fireEvent.press(screen.getByText(/Retry/));
    });
    expect(screen.getByTestId("movement-sheet")).toBeTruthy();
    expect(screen.queryByText("Failed to load exercise")).toBeNull();
  });

  it("claims nothing while the sessions are being read", async () => {
    mockGetMovementSheet.mockReturnValue(new Promise(() => {}));
    await mountScreen();

    expect(screen.queryByTestId("exercise-detail-name")).toBeNull();
    expect(screen.queryByText("tempo 3s/rep")).toBeNull();
  });
});

describe("the tempo chip", () => {
  beforeEach(() => mockGetChainTo.mockResolvedValue(null));

  it("is not offered for a hold, which has no repetitions to pace", async () => {
    // Plank, Wall Sit and Side Plank all carry `secondsPerRep = 1` for the estimator, and the
    // page read "tempo 1s/rep" under a 45 s hold.
    mockGetExerciseById.mockResolvedValue({ ...DRAGON_FLAG, measure: "time", secondsPerRep: 1 });
    await mountScreen();

    expect(screen.queryByText(/tempo/i)).toBeNull();
  });

  it("stays on a counted movement", async () => {
    mockGetExerciseById.mockResolvedValue({ ...DRAGON_FLAG, measure: "reps" });
    await mountScreen();

    expect(screen.getByText("tempo 3s/rep")).toBeTruthy();
  });
});

describe("the exercise's name", () => {
  it("sits in a récitatif on the art, not in a card under it", async () => {
    await mountSummit(1, [false, false, false]);

    const box = screen.getByTestId("exercise-detail-name");
    expect(within(box).getByRole("header")).toBeTruthy();
    expect(within(box).getByText("Dragon Flag")).toBeTruthy();
    expect(screen.getAllByText("Dragon Flag")).toHaveLength(1);
  });
});
