import { fireEvent, render, screen } from "@testing-library/react-native";
import { TamaguiProvider } from "tamagui";

import BossesScreen from "@/app/(tabs)/journal/bosses";
import config from "@/tamagui.config";

/**
 * A hero who has felled nothing used to open this shelf onto a black page with one grey line and
 * nowhere to go. The bosses still standing are on it now, as silhouettes, each opening its campaign.
 */

jest.mock("react-i18next", () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
  useNavigation: () => ({ canGoBack: () => true }),
  // The duo card above the shelf loads on focus; this suite is about the shelf.
  useFocusEffect: jest.fn(),
}));
jest.mock("@/stores/settings", () => ({
  useSettingsStore: (selector: (s: { language: string }) => unknown) =>
    selector({ language: "en" }),
}));
jest.mock("@/src/reportError", () => ({ reportError: jest.fn() }));

const mockKills = jest.fn();
const mockStanding = jest.fn();
jest.mock("@/db/journal", () => ({
  getBossKills: () => mockKills(),
  getStandingBosses: () => mockStanding(),
}));

const standing = [
  { adventureId: 11, title: { en: "Fire Dragon" }, imagePath: "fire_dragon.webp", met: false },
  { adventureId: 12, title: { en: "Stone Golem" }, imagePath: "stone_golem.webp", met: false },
];

async function mount() {
  await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <BossesScreen />
    </TamaguiProvider>,
  );
}

beforeEach(() => {
  mockPush.mockClear();
  mockKills.mockResolvedValue([]);
  mockStanding.mockResolvedValue(standing);
});

test("an empty shelf shows the bosses still standing, and a press opens that campaign", async () => {
  await mount();
  const rows = await screen.findAllByTestId("journal-boss-standing");
  expect(rows).toHaveLength(2);
  // Silhouettes: the name is not given away.
  expect(screen.queryByText("Fire Dragon")).toBeNull();

  await fireEvent.press(rows[1] as (typeof rows)[number]);
  expect(mockPush).toHaveBeenCalledWith("/adventures/12?from=%2Fjournal%2Fbosses", {
    withAnchor: true,
  });
});

test("a screen reader is not told the name the silhouette hides, only what the press does", async () => {
  await mount();
  const rows = await screen.findAllByTestId("journal-boss-standing");
  for (const row of rows) {
    expect(row.props.accessibilityLabel).toBe("journal.boss_standing_label");
    expect(row.props.accessibilityRole).toBe("button");
  }
  expect(screen.queryByLabelText("Fire Dragon")).toBeNull();
});

test("with every boss felled there is nothing standing to show", async () => {
  mockStanding.mockResolvedValue([]);
  mockKills.mockResolvedValue([
    {
      adventureId: 11,
      title: { en: "Fire Dragon" },
      imagePath: "fire_dragon.webp",
      felledAt: new Date(2026, 0, 5),
      sessionId: 3,
    },
  ]);
  await mount();
  expect(await screen.findByText("Fire Dragon")).toBeTruthy();
  expect(screen.queryByTestId("journal-boss-standing")).toBeNull();
});

// F-04: a hero sees no boss they have not met. Unmet, not even the faded painting: an empty disc.
test("an unmet boss shows no painting; a met one shows its painting and its name", async () => {
  mockStanding.mockResolvedValue([
    { adventureId: 11, title: { en: "Fire Dragon" }, imagePath: "fire_dragon.webp", met: true },
    { adventureId: 12, title: { en: "Stone Golem" }, imagePath: "stone_golem.webp", met: false },
  ]);
  await mount();
  const rows = await screen.findAllByTestId("journal-boss-standing");

  expect(screen.getByText("Fire Dragon")).toBeTruthy();
  expect(screen.queryByText("Stone Golem")).toBeNull();
  expect(rows[0]?.props.accessibilityLabel).toBe("Fire Dragon. journal.boss_standing_label");
  expect(rows[1]?.props.accessibilityLabel).toBe("journal.boss_standing_label");
  // One painting on the page: the met boss's.
  const sources = JSON.stringify(screen.toJSON()).match(/"testUri":"[^"]*"/g) ?? [];
  expect(sources).toEqual(['"testUri":"../../../assets/images/bosses/fire_dragon.webp"']);
});
