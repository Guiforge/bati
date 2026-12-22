import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";
import "@/i18n";
import { VillageTour } from "@/components/onboarding/VillageTour";
import { useUserStore } from "@/stores/user";
import config from "@/tamagui.config";

/**
 * The Sage's three questions. Held here: each answer is written before the next step shows, the
 * training level is written before the sessions appear (they are chosen with it), and a failed
 * write keeps the hero where they are instead of losing the answer.
 */

const mockCalls: string[] = [];
let mockFail = false;
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("@/db", () => ({
  preferences: {
    setVillageName: (n: string) => {
      if (mockFail) return Promise.reject(new Error("disk full"));
      mockCalls.push(`name:${n}`);
      return Promise.resolve();
    },
    setTrainingLevel: (l: string) => {
      mockCalls.push(`level:${l}`);
      return Promise.resolve();
    },
    setVillageTour: (on: boolean) => {
      mockCalls.push(`tour:${on}`);
      return Promise.resolve();
    },
  },
}));
jest.mock("@/src/reportError", () => ({ reportError: jest.fn() }));
const mockShowError = jest.fn();
jest.mock("@/components/common/Toast", () => ({ useToast: () => ({ showError: mockShowError }) }));
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));

function mount(hidden = false) {
  return render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 47, left: 0, right: 0, bottom: 34 },
      }}
    >
      <TamaguiProvider config={config} defaultTheme="dark">
        <VillageTour bottomInset={94} hidden={hidden} />
      </TamaguiProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockCalls.length = 0;
  mockFail = false;
  useUserStore.setState({ villageName: "Rochebrune", tour: true });
});

test("name, rule, level: each written in order, then the tour is over", async () => {
  await mount();
  const field = screen.getByTestId("onboarding-village-name");
  expect(field.props.value).toBe("Rochebrune");
  await fireEvent.changeText(field, "  Valdor ");
  await fireEvent.press(screen.getByTestId("onboarding-village-continue"));

  await fireEvent.press(await screen.findByTestId("onboarding-rule-continue"));
  await fireEvent.press(await screen.findByTestId("onboarding-level-regular"));

  await waitFor(() => expect(useUserStore.getState().tour).toBe(false));
  expect(mockCalls).toEqual(["name:Valdor", "level:regular", "tour:false"]);
});

test("the level can be skipped, and nothing is written for it", async () => {
  await mount();
  await fireEvent.press(screen.getByTestId("onboarding-village-continue"));
  await fireEvent.press(await screen.findByTestId("onboarding-rule-continue"));
  await fireEvent.press(await screen.findByTestId("onboarding-level-skip"));
  await waitFor(() => expect(useUserStore.getState().tour).toBe(false));
  expect(mockCalls).toEqual(["name:Rochebrune", "tour:false"]);
});

test("a name that is too short does not go through", async () => {
  await mount();
  await fireEvent.changeText(screen.getByTestId("onboarding-village-name"), " a ");
  await fireEvent.press(screen.getByTestId("onboarding-village-continue"));
  expect(screen.queryByTestId("onboarding-rule-continue")).toBeNull();
  expect(mockCalls).toEqual([]);
});

test("a failed write keeps the hero on the question and says so", async () => {
  mockFail = true;
  await mount();
  await fireEvent.press(screen.getByTestId("onboarding-village-continue"));
  await waitFor(() => expect(mockShowError).toHaveBeenCalledTimes(1));
  expect(screen.getByTestId("onboarding-village-name")).toBeTruthy();
});

test("a building's panel over the map: the Sage lets every touch through", async () => {
  await mount(true);
  const tour = screen.getByTestId("village-tour", { includeHiddenElements: true });
  expect(tour).toHaveStyle({ pointerEvents: "none" });
  expect(tour).toHaveProp("importantForAccessibility", "no-hide-descendants");
});
