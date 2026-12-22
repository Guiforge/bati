import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { TamaguiProvider } from "tamagui";
import "@/i18n";
import { SessionShelf } from "@/components/home/SessionShelf";
import config from "@/tamagui.config";

/**
 * Home used to put forward one quest, which new heroes read as an order. The shelf keeps the same
 * recommendation (`decideHomeOffer`, the real `useSmartAction` reads it here) and lays others
 * beside it. What is held: which card starts what, and that one card only is the recommended one.
 */

let mockOffer: unknown = null;
let mockShelf: unknown[] = [];
const mockHomeShelf = jest.fn();
const mockStart = jest.fn().mockResolvedValue(undefined);
const mockPush = jest.fn();

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("@/db/homeOffer", () => ({ decideHomeOffer: async () => mockOffer }));
jest.mock("@/db/homeShelf", () => ({
  homeShelf: (exclude: number | null) => {
    mockHomeShelf(exclude);
    return Promise.resolve(mockShelf);
  },
}));
jest.mock("@/db/estimate", () => ({ formatDurationEstimate: () => "20 min" }));
jest.mock("@/components/home/useStartQuest", () => ({
  useStartQuest:
    () =>
    (...a: unknown[]) =>
      mockStart(...a),
}));
const mockRouter = { push: mockPush };
jest.mock("expo-router", () => ({ useRouter: () => mockRouter }));
jest.mock("@/hooks/useReloadOnChange", () => ({
  useReloadOnChange: (_key: string, load: (c: () => boolean) => unknown) => {
    require("react").useEffect(() => {
      load(() => false);
    }, [load]);
  },
}));

const quest = (id: number, enTitle: string) => ({
  id,
  enTitle,
  frTitle: enTitle,
  imagePath: null,
  archetype: "strength",
  exercises: [{ id: 1, exercise: { muscles: ["chest"] } }],
});
const CHOP = quest(5, "Chop Wood");

async function mount(programmes = true) {
  await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <SessionShelf programmes={programmes} />
    </TamaguiProvider>,
  );
  await screen.findByTestId("home-shelf");
}

beforeEach(() => {
  jest.clearAllMocks();
  mockShelf = [
    { quest: quest(7, "Bear Walk"), seconds: 600, why: "last", building: "farm" },
    { quest: quest(8, "Long Bridge"), seconds: 900, why: null, building: null },
  ];
});

test("the recommended session leads with its reason, and others stand beside it", async () => {
  mockOffer = { kind: "stale_quest", days: 9, quest: CHOP, startable: true, seconds: 1200 };
  await mount();

  await screen.findByText("Bear Walk");
  expect(screen.getAllByText("Recommended")).toHaveLength(1);
  expect(screen.getByTestId("home-start-session")).toHaveTextContent(
    /Recommended.*Chop Wood.*20 min · Last done 9 days ago/,
  );
  expect(screen.getByText("Your last session")).toBeTruthy();
  expect(screen.getByText("Long Bridge")).toBeTruthy();
  // The shelf is asked to leave the recommended one out, so no quest is offered twice.
  expect(mockHomeShelf).toHaveBeenLastCalledWith(5);
});

test("the round button starts its own session, the card opens it", async () => {
  mockOffer = { kind: "stale_quest", days: 9, quest: CHOP, startable: true, seconds: 1200 };
  await mount();
  await screen.findByText("Bear Walk");

  await fireEvent.press(screen.getByTestId("home-shelf-7-start"));
  await waitFor(() => expect(mockStart).toHaveBeenCalledWith(7));
  expect(mockPush).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByTestId("home-start-session-start"));
  await waitFor(() => expect(mockStart).toHaveBeenLastCalledWith(5));

  await fireEvent.press(screen.getByTestId("home-shelf-7"));
  expect(mockPush).toHaveBeenCalledWith("/quests/7", { withAnchor: true });
  expect(mockStart).toHaveBeenCalledTimes(2);
});

test("a quest that reads the position is opened, never started, from its card", async () => {
  mockOffer = { kind: "stale_quest", days: 9, quest: CHOP, startable: false, seconds: 1200 };
  await mount();
  await fireEvent.press(screen.getByTestId("home-start-session-start"));
  expect(mockStart).not.toHaveBeenCalled();
  expect(mockPush).toHaveBeenCalledWith("/quests/5", { withAnchor: true });
});

test("a day already done says so, recommends nothing, and keeps the others in reach", async () => {
  mockOffer = { kind: "done_today", next: { quest: CHOP, startable: true, seconds: 1200 } };
  await mount();
  expect(screen.getByTestId("home-done-today")).toHaveTextContent(
    /Done for today\..*Your next session: Chop Wood, 20 min/,
  );
  expect(screen.queryByTestId("home-start-session")).toBeNull();
  expect(await screen.findByText("Bear Walk")).toBeTruthy();
});

test("the doors: all sessions always, programmes once the hero has trained", async () => {
  mockOffer = { kind: "gallery" };
  await mount(false);
  expect(screen.queryByTestId("home-programmes")).toBeNull();
  await fireEvent.press(screen.getByTestId("home-all-sessions"));
  expect(mockPush).toHaveBeenCalledWith("/quests");

  await mount(true);
  await fireEvent.press(screen.getByTestId("home-programmes"));
  expect(mockPush).toHaveBeenLastCalledWith("/adventures");
});

test("a session says which building it raises; a reason to train it speaks first", async () => {
  mockOffer = { kind: "first_day", quest: CHOP, startable: true, seconds: 1200 };
  await mount();
  await screen.findByText("Bear Walk");
  expect(screen.getByTestId("home-start-session-raises")).toHaveTextContent("Forge");
  expect(screen.getByTestId("home-start-session").props.accessibilityLabel).toMatch(
    /Raises: Forge/,
  );
  expect(screen.getByTestId("home-shelf-7-raises")).toHaveTextContent("Farm");
  // No muscle to name: the type stands in.
  expect(screen.queryByTestId("home-shelf-8-raises")).toBeNull();
  expect(screen.getByTestId("home-shelf-8")).toHaveTextContent(/20 min · Strength/);
});
