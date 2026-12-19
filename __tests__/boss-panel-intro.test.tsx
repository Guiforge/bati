import { render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";
import "@/i18n";
import { BossPanel } from "@/components/adventures/BossPanel";
import type { BossFight } from "@/db/bossFights";
import config from "@/tamagui.config";

/** The panel says the hero's opening line where it said the generic one; a painted boss says its own arrival and departure, an unpainted one keeps the generic ones. */
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));

const fight = (intro: string[], over: Partial<BossFight> = {}): BossFight => ({
  id: 1,
  adventureId: 1,
  totalHp: 100,
  currentHp: 100,
  weaknessMuscle: null,
  resistanceMuscle: null,
  defeatedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  imagePath: "assets/images/bosses/stone_golem.jpg",
  enName: "Nightcoil",
  frName: "Nightcoil",
  deName: "Nightcoil",
  esName: "Nightcoil",
  ruName: "Nightcoil",
  zhName: "Nightcoil",
  tier: 0,
  shiny: false,
  bossLines: { intro, idle: [], crit: [], enrage: [], defeat: [] },
  ...over,
});

const mount = (f: BossFight) =>
  render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <TamaguiProvider config={config} defaultTheme="dark">
        <BossPanel fight={f} language="en" />
      </TamaguiProvider>
    </SafeAreaProvider>,
  );

test("the hero's opening line replaces the generic one", async () => {
  await mount(fight(["Who dares?", "Second."]));
  expect(screen.getByText("Who dares?")).toBeTruthy();
  expect(screen.queryByText("A powerful foe blocks your path.")).toBeNull();
});

test("a painted boss says its own arrival", async () => {
  await mount(fight([]));
  expect(
    screen.getByText("The stones in your wall came from my quarry. I've come to take them back."),
  ).toBeTruthy();
});

test("a felled painted boss says its departure", async () => {
  await mount(fight([], { defeatedAt: new Date(), currentHp: 0 }));
  expect(
    screen.getByText("Keep them. They behave better at your place, the ungrateful lot."),
  ).toBeTruthy();
});

test("a hero's boss keeps the generic lines", async () => {
  await mount(fight([], { bossName: "Gus" }));
  expect(screen.getByText("A powerful foe blocks your path.")).toBeTruthy();
});

test("an unpainted boss falls back to the generic line", async () => {
  await mount(fight([], { imagePath: "assets/other.jpg" }));
  expect(screen.getByText("A powerful foe blocks your path.")).toBeTruthy();
});

test("a boss already hit says what the hero took from it, not how it boasts", async () => {
  await mount(fight(["Who dares?"], { currentHp: 60 }));
  expect(screen.getByText("You have already taken 40 HP from it.")).toBeTruthy();
  expect(screen.queryByText("Who dares?")).toBeNull();
});
