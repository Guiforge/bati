import { render } from "@testing-library/react-native";
import { StyleSheet, Text } from "react-native";
import { TamaguiProvider } from "tamagui";

import { NHeaderRow } from "@/components/journal/nocturne";
import { WallRow } from "@/components/journal/stats/StatsView";
import type { WallEntry } from "@/db/journal";
import "@/i18n";
import config from "@/tamagui.config";

// Audit 2026-10-03: at a large font, and in French at the normal size ("sur les memes 3 jours"),
// a card's title and its right-hand caption shared one unwrapped row and clipped. And the wall's
// sub-line lost the record's year ("Mar 30, 2...") to a one-line cap.

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock("expo-localization", () => ({
  getLocales: () => [{ languageCode: "en", languageTag: "en-US" }],
}));

const wrap = async (ui: React.ReactElement) =>
  await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      {ui}
    </TamaguiProvider>,
  );

test("a card header wraps, so the caption drops under the title instead of clipping", async () => {
  const view = await wrap(
    <NHeaderRow>
      <Text>Title</Text>
    </NHeaderRow>,
  );
  const row = StyleSheet.flatten(view.getByTestId("journal-card-header").props.style);
  expect(row.flexWrap).toBe("wrap");
});

test("the wall's sub-line may take two lines, so a record keeps its year", async () => {
  const entry: WallEntry = {
    exerciseId: 1,
    name: {
      en: "Push-ups",
      fr: "Pompes",
      de: "Liegestuetze",
      es: "Flexiones",
      ru: "Push-ups",
      zh: "Push-ups",
    },
    imagePath: "",
    type: "reps",
    perSide: false,
    best: 24,
    last: 11,
    recordAt: new Date(2025, 2, 30, 12),
    recordSessionId: 7,
    lastHitAt: new Date(2025, 2, 30, 12),
    lastHitSessionId: 7,
    lastAt: new Date(2025, 2, 30, 12),
    seasonBest: 24,
  };
  const view = await wrap(<WallRow entry={entry} now={new Date(2026, 8, 15, 12)} />);
  expect(view.getByTestId("journal-wall-sub").props.numberOfLines).toBe(2);
});

test("a one-sided movement's wall row says its figure is per side", async () => {
  const entry: WallEntry = {
    exerciseId: 2,
    name: {
      en: "Side Plank",
      fr: "Gainage latéral",
      de: "Seitstütz",
      es: "Plancha lateral",
      ru: "Side Plank",
      zh: "Side Plank",
    },
    imagePath: "",
    type: "time",
    perSide: true,
    best: 26,
    last: 26,
    recordAt: new Date(2026, 8, 14, 12),
    recordSessionId: 7,
    lastHitAt: new Date(2026, 8, 14, 12),
    lastHitSessionId: 7,
    lastAt: new Date(2026, 8, 14, 12),
    seasonBest: 26,
  };
  const view = await wrap(<WallRow entry={entry} now={new Date(2026, 8, 15, 12)} />);
  expect(view.getByText("hold per side")).toBeTruthy();
});

test("in a light week the wall row sets no target above the objective", async () => {
  const entry: WallEntry = {
    exerciseId: 2,
    name: { en: "Plank", fr: "Gainage", de: "Brett", es: "Plancha", ru: "Plank", zh: "Plank" },
    imagePath: "",
    type: "time",
    perSide: false,
    best: 60,
    last: 45,
    recordAt: new Date(2026, 8, 14, 12),
    recordSessionId: 7,
    lastHitAt: new Date(2026, 8, 14, 12),
    lastHitSessionId: 7,
    lastAt: new Date(2026, 8, 14, 12),
    seasonBest: 60,
  };
  const now = new Date(2026, 8, 15, 12);
  const normal = await wrap(<WallRow entry={entry} now={now} />);
  expect(normal.getByText("hold")).toBeTruthy();
  await normal.unmount();
  const light = await wrap(<WallRow entry={entry} now={now} showTarget={false} />);
  expect(light.queryByText("hold")).toBeNull();
});
