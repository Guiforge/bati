import { fireEvent, render, screen } from "@testing-library/react-native";
import { TamaguiProvider } from "tamagui";

import { PathCard } from "@/components/journal/stats/PathCard";
import { focusOf, openingOf } from "@/components/paths/pathGeometry";
import type { PathNodeState, PathTree, PathTreeNode, PathTrees } from "@/db/exercises";
import "@/i18n";
import config from "@/tamagui.config";

const mockGetPathTrees = jest.fn();
const mockPush = jest.fn();

jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("@/stores/settings", () => ({
  useSettingsStore: (selector: (s: { language: string }) => unknown) =>
    selector({ language: "en" }),
}));
jest.mock("@/db/exercises", () => ({ getPathTrees: () => mockGetPathTrees() }));
jest.mock("@/hooks/useReloadOnChange", () => ({
  useReloadOnChange: (_c: string, load: (c: () => boolean) => Promise<unknown>) => {
    const { useEffect } = require("react");
    useEffect(() => {
      load(() => false).catch(() => undefined);
    }, []);
  },
}));

const move = (enName: string) =>
  ({ id: enName.length, enName, frName: enName, imagePath: "" }) as PathTreeNode["exercise"];
const node = (enName: string, state: PathNodeState, over: Partial<PathTreeNode> = {}) =>
  ({
    exercise: move(enName),
    state,
    metTarget: 0,
    required: 3,
    parentId: null,
    depth: 0,
    summits: [],
    next: [],
    setAside: false,
    ...over,
  }) satisfies PathTreeNode;
const tree = (root: string, lastWorkedAt: number | null, nodes: PathTreeNode[]): PathTree => ({
  root: move(root),
  lastWorkedAt,
  nodes,
});

describe("the tree to open", () => {
  const push = tree("Wall Push-Up", null, []);
  const pull = tree("Table Row", null, []);
  const legs = tree("Wall Sit", null, []);

  test("never worked: the first in the screen's order, whatever the database's", () => {
    const { trees, tree: opening } = openingOf([legs, pull, push]);
    expect(trees).toEqual([push, pull, legs]);
    expect(opening).toBe(push);
  });

  test("the one worked last, unless another is asked for", () => {
    const worked = [push, { ...pull, lastWorkedAt: 5 }, { ...legs, lastWorkedAt: 9 }];
    expect(openingOf(worked).tree?.root.enName).toBe("Wall Sit");
    expect(openingOf(worked, "pull").tree?.root.enName).toBe("Table Row");
  });

  test("a tree without a painting comes last and is never taken for the one asked for", () => {
    const unknown = tree("Bird Dog", null, []);
    expect(openingOf([unknown, push]).tree).toBe(push);
    expect(openingOf([unknown]).tree).toBe(unknown);
  });

  test("its focus is the first step in progress, else the summit", () => {
    const climbing = [
      node("Squat", "acquired"),
      node("Lunge", "current"),
      node("Jump Squat", "current"),
    ];
    expect(focusOf(tree("Squat", 1, climbing))?.exercise.enName).toBe("Lunge");
    const climbed = [node("Squat", "acquired"), node("Lunge", "acquired")];
    expect(focusOf(tree("Squat", 1, climbed))?.exercise.enName).toBe("Lunge");
  });
});

describe("the Journal's path card", () => {
  const show = async (trees: PathTree[], lightened = false) => {
    mockGetPathTrees.mockResolvedValue({ trees, lightened } satisfies PathTrees);
    await render(
      <TamaguiProvider config={config} defaultTheme="dark">
        <PathCard />
      </TamaguiProvider>,
    );
  };
  const pull = (over: Partial<PathTreeNode> = {}) => [
    tree("Wall Push-Up", null, [node("Wall Push-Up", "current")]),
    tree("Table Row", 5, [node("Table Row", "acquired"), node("Inverted Row", "current", over)]),
  ];
  const counted =
    "Your paths, Pull, Inverted Row, in progress, Hit your target in 1 more session to acquire it.";

  beforeEach(() => mockPush.mockClear());

  test("opens the tree it names", async () => {
    await show(pull({ metTarget: 2 }));
    await fireEvent.press(await screen.findByLabelText(counted));
    expect(mockPush).toHaveBeenCalledWith("/paths?tree=pull");
  });

  test("a light week counts nothing", async () => {
    await show(pull({ metTarget: 2 }), true);
    expect(
      await screen.findByLabelText("Your paths, Pull, Inverted Row, in progress"),
    ).toBeTruthy();
  });

  test("a step set aside says so and counts nothing", async () => {
    await show(pull({ metTarget: 2, setAside: true }));
    expect(await screen.findByText("Inverted Row · Set aside")).toBeTruthy();
    expect(screen.queryByLabelText(counted)).toBeNull();
  });

  test("a climbed tree shows its name, not its summit as a thing to do", async () => {
    await show([tree("Table Row", 5, [node("Muscle-Up", "acquired")])]);
    expect(await screen.findByText("Pull")).toBeTruthy();
    expect(screen.queryByText("Muscle-Up")).toBeNull();
  });

  test("trees that cannot be read leave a plain door", async () => {
    mockGetPathTrees.mockRejectedValue(new Error("boom"));
    await render(
      <TamaguiProvider config={config} defaultTheme="dark">
        <PathCard />
      </TamaguiProvider>,
    );
    await fireEvent.press(screen.getByLabelText("Your paths"));
    expect(mockPush).toHaveBeenCalledWith("/paths");
  });
});
