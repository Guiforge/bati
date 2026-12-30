import { fireEvent, render } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";
import { VillageHud } from "@/components/home/VillageHud";
import config from "@/tamagui.config";

/**
 * The strip over the village. The face is the only door to Settings and carries a gear that says so
 * (audit 2026-10-03); the name is the only door to the village's drawer. Day one shows neither a
 * level nor a flame: both would be an empty gauge nobody has explained.
 */

const mockPush = jest.fn();
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("@/components/common/FlameFlicker", () => ({ FlameFlicker: () => null }));

const onOpenVillage = jest.fn();
const onFlame = jest.fn();

function mount(level: { value: number; title: string; progress: number } | null) {
  return render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 47, left: 0, right: 0, bottom: 0 },
      }}
    >
      <TamaguiProvider config={config} defaultTheme="dark">
        <VillageHud
          name="Rochebrune"
          level={level}
          flame={level ? { days: "3", label: "3 days in a row", onPress: onFlame } : null}
          crest={null}
          onOpenVillage={onOpenVillage}
          villageLabel="Rochebrune. Your village"
        />
      </TamaguiProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => jest.clearAllMocks());

test("the face opens Settings and wears the gear", async () => {
  const view = await mount(null);
  expect(view.getByTestId("home-settings-gear")).toBeTruthy();
  await fireEvent.press(view.getByTestId("home-settings"));
  expect(mockPush).toHaveBeenCalledWith("/settings");
});

test("the name opens the village's own page, and says so", async () => {
  const view = await mount(null);
  await fireEvent.press(view.getByLabelText("Rochebrune. Your village"));
  expect(onOpenVillage).toHaveBeenCalledTimes(1);
});

test("no level and no flame until the hero has one", async () => {
  const dayOne = await mount(null);
  expect(dayOne.getByTestId("village-hud-name")).toHaveTextContent("Rochebrune");
  expect(dayOne.queryByTestId("village-hud-level")).toBeNull();
  expect(dayOne.queryByTestId("village-hud-flame")).toBeNull();

  const trained = await mount({ value: 12, title: "Level 12", progress: 40 });
  expect(trained.getByTestId("village-hud-level")).toHaveTextContent("Level 12");
  expect(trained.getByLabelText("3 days in a row")).toBeTruthy();
});

test("the flame says what it is when touched", async () => {
  const view = await mount({ value: 2, title: "Level 2", progress: 10 });
  await fireEvent.press(view.getByLabelText("3 days in a row"));
  expect(onFlame).toHaveBeenCalledTimes(1);
});
