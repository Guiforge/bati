import { render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";
import { BossArena } from "@/components/session/BossArena";
import { i18n } from "@/i18n";
import config from "@/tamagui.config";

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));

const duchess = "assets/images/bosses/high_duchess.webp";

function felled(heroBossName?: string) {
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <TamaguiProvider config={config} defaultTheme="dark">
        <BossArena
          currentHp={0}
          totalHp={400}
          bossName={heroBossName ?? "La Grande-Duchesse"}
          heroBossName={heroBossName}
          bossImagePath={duchess}
          lastDamage={null}
        />
      </TamaguiProvider>
    </SafeAreaProvider>
  );
}

beforeAll(() => i18n.changeLanguage("fr"));

describe("the arena's status line agrees with the boss's name", () => {
  test("the painted Grande-Duchesse is vaincue", async () => {
    await render(felled());
    expect(screen.getByText("VAINCUE")).toBeTruthy();
  });

  // The rest strip a few seconds later said VAINCU for her: one fight, two genders.
  test("the same painting under the hero's name is vaincu", async () => {
    await render(felled("Bob"));
    expect(screen.getByText("VAINCU")).toBeTruthy();
  });
});
