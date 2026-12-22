import { render, screen, within } from "@testing-library/react-native";
import { TamaguiProvider } from "tamagui";

import { StatsView } from "@/components/journal/stats/StatsView";
import type { JournalStats } from "@/components/journal/stats/useJournalStats";
import "@/i18n";
import config from "@/tamagui.config";

// The wall's title is the page's mode told in one line. Four modes and a light week pick among
// five titles; the light week outranks the veteran's ("a target above the objective would
// contradict the set"), and a rest day says what stands, like a light week.

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn() }) }));
// The card reads the database on focus; `journal-path-card.test.tsx` covers it.
jest.mock("@/components/journal/stats/PathCard", () => ({ PathCard: () => null }));
jest.mock("expo-localization", () => ({
  getLocales: () => [{ languageCode: "en", languageTag: "en-US" }],
}));

const NOW = new Date(2026, 9, 18, 12);
const DAY = 24 * 60 * 60 * 1000;

const base = {
  now: NOW,
  isFirstDay: false,
  trainedToday: true,
  lightWeek: false,
  wall: [],
  flame: {
    current: 0,
    dormant: 0,
    best: 0,
    bestEndedOn: null,
    bestIsCurrent: false,
    inWindow: 0,
    quota: 2,
    litUntil: null,
    litDays: 0,
    litDaysLast30: 0,
  },
  flameSpan: null,
  handInWindow: 0,
  week: Array(7).fill(null),
  // A recent record and a young hero: neither a veteran nor an empty page.
  latestRecord: { at: new Date(NOW.getTime() - 3 * DAY), kind: "reps", exerciseName: null },
  firstSessionAt: new Date(NOW.getTime() - 30 * DAY),
  balance: { totalVolume: 0, muscles: [] },
  hardSets: [],
  reps30: 0,
  level: {
    level: 1,
    totalXp: 0,
    currentLevelXp: 0,
    xpToNextLevel: 100,
    xpProgress: 0,
    title: { en: "Recruit", fr: "", de: "", es: "", ru: "", zh: "" },
  },
  xpPerSession: null,
  shelf: { unlocked: 0, total: 1, next: null },
  bosses: 0,
  chronicle: null,
  monthPicture: null,
  month: {
    current: {},
    previous: {},
    previousFrom: NOW,
    previousTo: NOW,
    days: 31,
    activity: new Map(),
    questDays: 0,
  },
} as unknown as JournalStats;

// A hero a year in, whose last record is older than the stale limit: the veteran's page.
const veteran = {
  firstSessionAt: new Date(NOW.getTime() - 400 * DAY),
  latestRecord: { at: new Date(NOW.getTime() - 120 * DAY), kind: "reps", exerciseName: null },
};

async function titleOf(over: Partial<JournalStats>) {
  await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <StatsView stats={{ ...base, ...over }} />
    </TamaguiProvider>,
  );
  const wall = screen.getByTestId("journal-wall");
  // The kicker is the first text of the wall.
  return within(wall).getAllByText(/./)[0]?.props.children;
}

test("a first day's wall is titled with the first records", async () => {
  expect(await titleOf({ isFirstDay: true, trainedToday: false })).toBe("Your first records");
});

test("a light week says what still stands", async () => {
  expect(await titleOf({ lightWeek: true })).toBe("Still standing");
});

test("a light week outranks the veteran's page", async () => {
  expect(await titleOf({ ...veteran, lightWeek: true })).toBe("Still standing");
});

test("a veteran with no recent record has a season to beat", async () => {
  expect(await titleOf(veteran)).toBe("Your season to beat");
});

test("a rest day says what still stands", async () => {
  expect(await titleOf({ trainedToday: false })).toBe("Still standing");
});

test("an ordinary day has something to beat next time", async () => {
  expect(await titleOf({})).toBe("To beat next time");
});
