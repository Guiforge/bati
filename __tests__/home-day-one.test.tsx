import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";
import "@/i18n";
import config from "@/tamagui.config";
import { createTestDb, clientMock as mockClient } from "./helpers/testDb";

/**
 * The village home reads what it may show from the journal (db/disclosure.ts): 0, 1 and 3 sessions
 * give three different homes, and the tour gives a fourth with nothing to start on it.
 *
 * The real VillageScene, HomeDock, SessionShelf and QuickActions are rendered over a real database,
 * at 360x640, the smallest window Bati is drawn for.
 */

// The first require pulls the whole Home tree: slow on a cold cache.
jest.setTimeout(60_000);

const mockDb = createTestDb();

jest.mock("@/db/client", () => mockClient(mockDb));
// One router object: a new one per render would re-run every loader keyed on it.
const mockRouter = { push: jest.fn() };
let mockParams: { grown?: string } = {};
const mockNavigation = { addListener: jest.fn(() => () => undefined) };
jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  useNavigation: () => mockNavigation,
  usePathname: () => "/",
  useIsFocused: () => true,
  useFocusEffect: (effect: () => undefined | (() => void)) => {
    const { useEffect } = require("react");
    useEffect(effect, [effect]);
  },
}));
jest.mock("@/components/common/Toast", () => ({
  ...jest.requireActual("@/components/common/Toast"),
  useToast: () => ({ showError: jest.fn() }),
}));
// The sync account lives in the secure store, which a test has none of: no account, no notice.
jest.mock("@/src/deviceSync", () => ({
  lostSync: async () => null,
  syncHealth: async () => ({ lastSuccessAt: null, failure: null, failingSince: null }),
  p2pApart: async () => null,
  lastMerge: async () => null,
  syncAccount: async () => null,
}));
jest.mock("@/modules/bati-reminders", () => ({
  isAvailable: () => false,
  getState: () => ({ enabled: false, log: [] }),
}));
// The app draws the iso map; jest turns it off by default.
jest.mock("@/constants/isoPoc", () => ({
  ...jest.requireActual("@/constants/isoPoc"),
  INTEGRATION: true,
}));
// The map stands in by the two props it shares with the page: it says when the hero pinches in, and
// is told to come back.
const mockMap: { onWalk?: (walking: boolean) => void; recentre?: number } = {};
jest.mock("@/components/village/engine/VillageMap", () => ({
  VillageMap: (props: typeof mockMap) => {
    Object.assign(mockMap, { onWalk: props.onWalk, recentre: props.recentre });
    return null;
  },
}));
jest.mock("@/modules/bati-location", () => ({
  getPermissionStatus: async () => ({ granted: true, canAskAgain: false }),
}));

function logSessions(n: number): void {
  mockDb.sqlite.exec("DELETE FROM completed_sessions");
  const insert = mockDb.sqlite.prepare(
    `INSERT INTO completed_sessions (id, userLevel, durationSeconds, xpEarned, performedAt)
     VALUES (?, 'medium', 1500, 100, ?)`,
  );
  for (let i = 1; i <= n; i++) {
    insert.run(i, Math.floor(Date.now() / 1000) - i * 86400 * 2);
  }
}

async function mountHome() {
  // Required here, not at the top: the screen reads the database module the mock above stands in for.
  const HomeScreen = (require("@/app/(tabs)/index") as typeof import("@/app/(tabs)/index")).default;
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 360, height: 640 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <TamaguiProvider config={config} defaultTheme="dark">
        <HomeScreen />
      </TamaguiProvider>
    </SafeAreaProvider>,
  );
}

const mapUp = () => waitFor(() => expect(screen.getByTestId("village-screen")).toBeTruthy());

const settled = async () => {
  await mapUp();
  // Everything the dock reads has landed once the outing tiles are on screen.
  await waitFor(() => expect(screen.getByTestId("home-outings")).toBeTruthy());
  await waitFor(() => expect(screen.getByTestId("home-shelf")).toBeTruthy());
  await waitFor(() => expect(screen.getByTestId("village-hud")).toBeTruthy());
};

const setTour = (tour: boolean) => {
  const { useUserStore } = require("@/stores/user") as typeof import("@/stores/user");
  useUserStore.setState({ tour, villageName: "Rochebrune", hasFinishedOnboarding: true });
};

beforeEach(() => {
  mockParams = {};
  setTour(false);
});
afterAll(() => mockDb.close());

test("during the tour the Sage is alone on the village: no session, no strip", async () => {
  logSessions(0);
  setTour(true);
  await mountHome();
  await mapUp();

  expect(screen.getByTestId("village-tour")).toBeTruthy();
  expect(screen.queryByTestId("home-dock")).toBeNull();
  expect(screen.queryByTestId("village-hud")).toBeNull();
});

test("day one: several sessions, one recommended, and no level, flame or programme door yet", async () => {
  logSessions(0);
  await mountHome();
  await settled();

  expect(screen.getByTestId("village-hud-name")).toHaveTextContent("Rochebrune");
  expect(screen.getAllByText("Recommended")).toHaveLength(1);
  await waitFor(() => expect(screen.getAllByTestId(/^home-shelf-\d+$/).length).toBeGreaterThan(1));
  expect(screen.getByTestId("home-all-sessions")).toBeTruthy();
  expect(screen.getAllByLabelText(/^Goal for/).length).toBeGreaterThan(0);
  expect(screen.queryByTestId("village-hud-level")).toBeNull();
  expect(screen.queryByTestId("village-hud-flame")).toBeNull();
  expect(screen.queryByTestId("home-programmes")).toBeNull();
});

test("after one session: the level, and the door to the programmes", async () => {
  logSessions(1);
  await mountHome();
  await settled();

  await waitFor(() => expect(screen.getByTestId("village-hud-level")).toBeTruthy());
  expect(screen.getByTestId("home-programmes")).toBeTruthy();
});

test("behind the splash of a first launch, nothing is drawn and no guide is spent", async () => {
  // Expo Router mounts the opening tab before the root layout can send the hero to the first screen.
  // The Sage's line was cued, drawn and marked seen there, so a new hero never read it.
  const { useUserStore } = require("@/stores/user") as typeof import("@/stores/user");
  const { useChorusStore } = require("@/stores/chorus") as typeof import("@/stores/chorus");
  useChorusStore.setState({ current: null });
  logSessions(0);
  useUserStore.setState({ hasFinishedOnboarding: false });
  await mountHome();
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 200));
  });
  expect(screen.queryByTestId("village-screen")).toBeNull();
  expect(useChorusStore.getState().current).toBeNull();
});

test("over the victory screen the dock is put away, and nowhere else once a session is finished", async () => {
  const { useSessionStore } = require("@/stores/session") as typeof import("@/stores/session");
  logSessions(1);
  useSessionStore.setState({ status: "finished" });
  const dock = () => screen.getByTestId("home-dock", { includeHiddenElements: true });

  // Back from the victory screen leaves "finished" behind it: the home itself keeps its sessions.
  await mountHome();
  await mapUp();
  expect(dock()).toHaveStyle({ pointerEvents: "box-none" });

  // "See your village": a session started from here took the victory's place, and its note.
  mockParams = { grown: "forge:1:2" };
  await screen.unmount();
  await mountHome();
  await mapUp();
  expect(dock()).toHaveStyle({ pointerEvents: "none" });
  useSessionStore.setState({ status: "idle" });
});

test("pinched in, only the strip stays over the village, and one button brings the dock back", async () => {
  logSessions(1);
  await mountHome();
  await settled();
  const dock = () => screen.getByTestId("home-dock", { includeHiddenElements: true });
  await waitFor(() => expect(mockMap.onWalk).toBeDefined());
  expect(screen.queryByTestId("home-dock-return")).toBeNull();

  await act(async () => mockMap.onWalk?.(true));
  expect(dock()).toHaveStyle({ pointerEvents: "none" });
  expect(screen.getByTestId("village-hud")).toBeTruthy();

  const before = mockMap.recentre ?? 0;
  await fireEvent.press(screen.getByLabelText("Back to the sessions"));
  expect(mockMap.recentre).toBe(before + 1);

  await act(async () => mockMap.onWalk?.(false));
  expect(dock()).toHaveStyle({ pointerEvents: "box-none" });
  expect(screen.queryByTestId("home-dock-return")).toBeNull();
});

test("one map at a time: the home gives its own up while a village stands over the victory", async () => {
  const { pushVillage } =
    require("@/stores/pushedVillage") as typeof import("@/stores/pushedVillage");
  logSessions(1);
  await mountHome();
  await settled();

  let pop = () => {};
  await act(() => {
    pop = pushVillage();
  });
  expect(screen.queryByTestId("village-screen")).toBeNull();
  await act(async () => pop());
  await settled();

  // The pushed one counts itself, and keeps its map.
  await screen.unmount();
  mockParams = { grown: "forge:1:2" };
  await mountHome();
  await mapUp();
  const { usePushedVillage } =
    require("@/stores/pushedVillage") as typeof import("@/stores/pushedVillage");
  expect(usePushedVillage.getState().count).toBe(1);
  await screen.unmount();
  expect(usePushedVillage.getState().count).toBe(0);
});
