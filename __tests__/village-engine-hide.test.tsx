// G7-03: bati://dev-iso?hide=ground,air mounts nothing for a hidden layer.
import "react-native-gesture-handler/jestSetup";
import "@/i18n";
import { act, render, screen } from "@testing-library/react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";
import DevIsoRoute, { type DevIsoParams } from "@/app/dev-iso";
import { uninstallBridge } from "@/components/village/engine/dev/bridge";
import { LAYERS } from "@/src/engine/scene/kinds";
import * as reportErrorModule from "@/src/reportError";

jest.mock("react-native-worklets", () => ({
  ...jest.requireActual("react-native-worklets"),
  getUIRuntimeHolder: () => ({}),
}));
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));

let mockParams: DevIsoParams = {};
const mockRedirect = jest.fn((_: { href: string }) => null);
let mockFocused = true;
let mockReduced = false;
jest.mock("@/hooks/useReducedMotion", () => ({ useReducedMotion: () => mockReduced }));
// Plain copies of the real modules, whose properties a test assigns (and beforeEach restores): the
// route reads them live through its import, with no second module registry (and no second React).
jest.mock("@/src/distribution", () => ({ ...jest.requireActual("@/src/distribution") }));
jest.mock("@/constants/isoPoc", () => ({ ...jest.requireActual("@/constants/isoPoc") }));
jest.mock("expo-router", () => ({
  useIsFocused: () => mockFocused,
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  usePathname: () => "/dev-iso",
  useLocalSearchParams: () => mockParams,
  Redirect: (props: { href: string }) => mockRedirect(props),
}));
jest.mock("@/components/village/engine/VillageMap", () => {
  const actual = jest.requireActual("@/components/village/engine/VillageMap");
  return {
    VillageMap: (props: object) => actual.VillageMap(props),
  };
});

beforeEach(() => {
  mockParams = {};
  mockRedirect.mockClear();
  mockFocused = true;
  mockReduced = false;
});
afterEach(() => {
  uninstallBridge();
  jest.restoreAllMocks();
});

function open(params: DevIsoParams) {
  mockParams = params;
  return render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <GestureHandlerRootView>
        <TamaguiProvider config={require("@/tamagui.config").default} defaultTheme="dark">
          <DevIsoRoute />
        </TamaguiProvider>
      </GestureHandlerRootView>
    </SafeAreaProvider>,
  );
}
const settle = () => act(async () => {});
type Node = NonNullable<typeof screen.root>;
const layerNode = (id: string): Node | null =>
  screen.queryByTestId(`layer-${id}`, { hidden: true });
const hostsUnder = (id: string) =>
  layerNode(id)?.queryAll((n) => typeof n.type === "string", { includeSelf: true }).length ?? 0;
const mountedLayers = () => LAYERS.filter((id) => layerNode(id) !== null);
const SHOWN = LAYERS.filter((l) => l !== "ground" && l !== "air");

// These screens read the wall clock for the light and the day: pin it, and run at noon and at 23:30.
describe.each([
  ["noon", 12, 0],
  ["23:30", 23, 30],
])("at %s", (_label, h, m) => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date(2026, 5, 21, h, m), advanceTimers: true });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  describe("the hide param on the dev route", () => {
    test("hide=ground,air mounts no node of ground and air, every host of the others", async () => {
      const plain = await open({});
      await settle();
      const baseline = Object.fromEntries(SHOWN.map((id) => [id, hostsUnder(id)]));
      expect(mountedLayers()).toEqual([...LAYERS]);
      await plain.unmount();
      await open({ hide: "ground,air" });
      await settle();
      expect(layerNode("ground")).toBeNull();
      expect(layerNode("air")).toBeNull();
      expect(mountedLayers()).toEqual(SHOWN);
      expect(Object.fromEntries(SHOWN.map((id) => [id, hostsUnder(id)]))).toEqual(baseline);
    });

    test("an unknown name is ignored and reported, the other names still apply", async () => {
      const report = jest.spyOn(reportErrorModule, "reportError").mockImplementation(() => {});
      await open({ hide: "ground,bogus" });
      await settle();
      expect(layerNode("ground")).toBeNull();
      expect(mountedLayers()).toEqual(LAYERS.filter((l) => l !== "ground"));
      expect(report).toHaveBeenCalledTimes(1);
      expect(report.mock.calls[0]?.[0]).toBe("dev-iso hide");
      expect(String(report.mock.calls[0]?.[1])).toContain("bogus");
    });

    test("no hide param mounts every layer", async () => {
      await open({});
      await settle();
      expect(mountedLayers()).toEqual([...LAYERS]);
    });
  });
});
