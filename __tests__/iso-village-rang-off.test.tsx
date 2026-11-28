// The village tab with every painted flag off (the default under jest): the map is the one of
// today, no building goes through the engine, whatever rank the hero has claimed.
import "react-native-gesture-handler/jestSetup";
import "@/i18n";
import { configure, render, screen } from "@testing-library/react-native";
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

  test("flag off: the sprite is drawn by the map, the engine's body is absent", async () => {
    await render(
      <GestureHandlerRootView>
        <IsoVillage
          tier={12}
          buildings={[{ code: "campfire", level: 5 }]}
          width={390}
          height={390}
          niveauxReclames={{ campfire: 2 }}
          basesReclamees={{}}
        />
      </GestureHandlerRootView>,
    );
    expect(screen.getByTestId("iso-maquette-campfire")).toBeTruthy();
    expect(screen.queryByTestId("batiment-corps")).toBeNull();
  });
});
