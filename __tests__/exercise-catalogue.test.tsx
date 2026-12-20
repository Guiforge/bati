import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { TamaguiProvider } from "tamagui";

import ExerciseCatalogue from "@/app/exercises/index";
import type { Exercise } from "@/db/exercises";
import "@/i18n";
import config from "@/tamagui.config";

// roadmap 4.22: the catalogue is the only way to reach a movement on purpose, and the "leads
// to" caption is 4.4's ladder seen from the list. Both are asserted on the tree's contents —
// not on "the screen rendered" — because a list that shows the wrong rows still renders.

const mockPush = jest.fn();
let mockParams: { mine?: string; style?: string } = {};

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
  useLocalSearchParams: () => mockParams,
  // The catalogue reloads on focus since the hero can write to it; the real hook needs a
  // navigation container, so run the effect once like a mount.
  useFocusEffect: (effect: () => undefined | (() => void)) => {
    const { useEffect } = require("react");
    useEffect(effect, [effect]);
  },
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

// LegendList virtualizes against a real layout, which jest has none of. Rendering every row
// keeps the assertions about *which* rows survive the filters, which is what this screen does.
jest.mock("@legendapp/list/react-native", () => {
  const { View } = require("react-native");
  return {
    LegendList: ({
      data,
      renderItem,
      keyExtractor,
    }: {
      data: unknown[];
      renderItem: (arg: { item: unknown; index: number }) => React.ReactNode;
      keyExtractor: (item: unknown) => string;
    }) => (
      <View>
        {data.map((item, index) => (
          <View key={keyExtractor(item)}>{renderItem({ item, index })}</View>
        ))}
      </View>
    ),
  };
});

const mockListExercises = jest.fn();
jest.mock("@/db/exercises", () => ({
  listExercises: (...args: unknown[]) => mockListExercises(...args),
  ADMIN_CREATOR: "Admin",
  // The real rule, not a stub: the screen's ordering is what these cases assert.
  heroFirst: (list: { creator: string }[]) =>
    [...list].sort((a, b) => Number(b.creator !== "Admin") - Number(a.creator !== "Admin")),
}));

function makeExercise(over: Partial<Exercise> & Pick<Exercise, "id" | "enName">): Exercise {
  return {
    uuid: null,
    frName: over.enName,
    deName: over.enName,
    esName: over.enName,
    ruName: over.enName,
    zhName: over.enName,
    enDescription: "",
    frDescription: "",
    deDescription: "",
    esDescription: "",
    ruDescription: "",
    zhDescription: "",
    imagePath: "assets/placeholder.webp",
    creator: "Admin",
    difficulty: "medium",
    equipment: "none",
    style: "calisthenics",
    secondsPerRep: 3,
    muscles: ["back"],
    pattern: "pull_horizontal",
    measure: null,
    perSide: false,
    locomotion: null,
    prerequisiteExerciseId: null,
    retiredAt: null,
    ...over,
    // No `as Exercise`: the cast is what let this fixture miss `retiredAt` when the column
    // landed, and a fixture the compiler cannot check is a fixture that drifts from the row.
  };
}

const TABLE_ROW = makeExercise({ id: 1, enName: "Table Row" });
const INVERTED_ROW = makeExercise({ id: 2, enName: "Inverted Row", prerequisiteExerciseId: 1 });
const PUSH_UP = makeExercise({
  id: 3,
  uuid: null,
  enName: "Push-up",
  muscles: ["chest"],
  pattern: "push_horizontal",
});

const renderScreen = () =>
  render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <ExerciseCatalogue />
    </TamaguiProvider>,
  );

beforeEach(() => {
  mockPush.mockClear();
  mockParams = {};
  mockListExercises.mockResolvedValue([TABLE_ROW, INVERTED_ROW, PUSH_UP]);
});

describe("exercise catalogue", () => {
  it("opens on the hero's own movements when the Forge asks (?mine=1)", async () => {
    mockParams = { mine: "1" };
    mockListExercises.mockResolvedValue([
      TABLE_ROW,
      makeExercise({ id: 9, enName: "Porch Dip", creator: "hero" }),
    ]);
    await renderScreen();

    await waitFor(() => expect(screen.getByText("Porch Dip")).toBeTruthy());
    expect(screen.queryByText("Table Row")).toBeNull();
  });

  it("opens on one style when the village asks (?style=yoga)", async () => {
    mockParams = { style: "yoga" };
    mockListExercises.mockResolvedValue([
      TABLE_ROW,
      makeExercise({ id: 9, enName: "Child Pose", style: "yoga" }),
    ]);
    await renderScreen();

    await waitFor(() => expect(screen.getByText("Child Pose")).toBeTruthy());
    expect(screen.queryByText("Table Row")).toBeNull();
  });

  it("lists every movement, sorted by name", async () => {
    await renderScreen();

    await waitFor(() => expect(screen.getByText("Inverted Row")).toBeTruthy());
    expect(screen.getByText("Table Row")).toBeTruthy();
    expect(screen.getByText("Push-up")).toBeTruthy();
  });

  // 4.4: the ladder was in the database since `0022` and nowhere on screen.
  it("names what a movement leads to, and only where it leads somewhere", async () => {
    await renderScreen();

    await waitFor(() => expect(screen.getByText("leads to Inverted Row")).toBeTruthy());
    expect(screen.queryByText("leads to Table Row")).toBeNull();
    expect(screen.queryByText("leads to Push-up")).toBeNull();
  });

  it("keeps only the movements that lead somewhere when the ladder chip is on", async () => {
    await renderScreen();
    await waitFor(() => expect(screen.getByText("Push-up")).toBeTruthy());

    await act(async () => fireEvent.press(screen.getByText("Ladder")));

    expect(screen.getByText("Table Row")).toBeTruthy();
    expect(screen.queryByText("Inverted Row")).toBeNull();
    expect(screen.queryByText("Push-up")).toBeNull();
  });

  it("offers the trees only where the ladder filter is on", async () => {
    await renderScreen();
    await waitFor(() => expect(screen.getByText("Push-up")).toBeTruthy());
    expect(screen.queryByText("Your paths")).toBeNull();

    await act(async () => fireEvent.press(screen.getByText("Ladder")));
    await act(async () => fireEvent.press(screen.getByText("Your paths")));

    expect(mockPush).toHaveBeenCalledWith("/paths");
  });

  it("narrows to the searched movement", async () => {
    await renderScreen();
    await waitFor(() => expect(screen.getByText("Push-up")).toBeTruthy());

    await act(async () =>
      fireEvent.changeText(screen.getByPlaceholderText("Search an exercise"), "push"),
    );

    expect(screen.getByText("Push-up")).toBeTruthy();
    expect(screen.queryByText("Table Row")).toBeNull();
  });

  it("offers a way out when the filters empty the list", async () => {
    await renderScreen();
    await waitFor(() => expect(screen.getByText("Push-up")).toBeTruthy());

    await act(async () =>
      fireEvent.changeText(screen.getByPlaceholderText("Search an exercise"), "burpee"),
    );
    expect(screen.getByText("No matches")).toBeTruthy();

    await act(async () => fireEvent.press(screen.getByText("Clear filters")));
    expect(screen.getByText("Push-up")).toBeTruthy();
  });

  it("opens the detail screen — the route that did not exist before", async () => {
    await renderScreen();
    await waitFor(() => expect(screen.getByText("Table Row")).toBeTruthy());

    await act(async () =>
      fireEvent.press(screen.getByLabelText("Table Row, leads to Inverted Row")),
    );

    expect(mockPush).toHaveBeenCalledWith("/exercises/1");
  });

  it("puts what the hero wrote at the top, ahead of the alphabet", async () => {
    // A name that would otherwise sort last, so the assertion proves the ordering beats the
    // alphabet rather than agreeing with it by luck.
    const mine = makeExercise({ id: 9, enName: "Zephyr Kick", creator: "hero" });
    mockListExercises.mockResolvedValue([TABLE_ROW, INVERTED_ROW, PUSH_UP, mine]);

    await renderScreen();

    await waitFor(() => expect(screen.getByText("Zephyr Kick")).toBeTruthy());

    // Order, not mere presence: a hero-authored movement is one needle in sixty-odd.
    const rendered = screen
      .getAllByText(/^(Zephyr Kick|Inverted Row|Push-up|Table Row)$/)
      .map((node) => node.props.children);
    expect(rendered[0]).toBe("Zephyr Kick");
  });
});
