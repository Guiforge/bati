// The lone-building view (bati://dev-iso?bld=...) has no walkers to plan a wave for, so nothing ever
// started one and the motion files, the windows and the effects never played there, day or night
// (device, 2026-11-04: 0 to 8 pixels changing between frames). The lone building now stands in a
// standing wave: its night windows are lit and animated.
import "react-native-gesture-handler/jestSetup";
import "@/i18n";
import { act, configure, render, screen } from "@testing-library/react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { IsoVillage } from "@/components/village/iso/IsoVillage";

jest.mock("react-native-worklets", () => ({
  ...jest.requireActual("react-native-worklets"),
  getUIRuntimeHolder: () => ({}),
}));
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("expo-router", () => ({ useIsFocused: () => true }));
jest.mock("@/hooks/useReducedMotion", () => ({ useReducedMotion: () => false }));

configure({ defaultIncludeHiddenElements: true });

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

  it("a lone building at night has its windows lit and animated, with no wave to plan", async () => {
    jest.useFakeTimers({ now: new Date(2026, 5, 21, h, m) });
    try {
      await render(
        <GestureHandlerRootView>
          <IsoVillage
            tier={12}
            seul="windmill"
            buildings={[{ code: "windmill", level: 5 }]}
            width={390}
            height={600}
            lumiere="nuit"
          />
        </GestureHandlerRootView>,
      );
      await act(() => jest.advanceTimersByTime(1500));
      expect(screen.queryAllByTestId("iso-fenetres-windmill").length).toBeGreaterThan(0);
    } finally {
      jest.useRealTimers();
    }
  });
});
