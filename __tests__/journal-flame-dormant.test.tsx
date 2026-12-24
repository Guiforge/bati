import { fireEvent, render, screen } from "@testing-library/react-native";
import { TamaguiProvider } from "tamagui";

import { FlameLine } from "@/components/journal/stats/FlameLine";
import type { JournalStats } from "@/components/journal/stats/useJournalStats";
import type { FlameDetail } from "@/db/streaks";
import { i18n } from "@/i18n";
import { useSettingsStore } from "@/stores/settings";
import config from "@/tamagui.config";

// A flame asleep says its count and "dormant", on every page the Journal has, and never says it
// ended: the count is not gone, and the hero back once a week is the one who must see it.

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock("expo-localization", () => ({
  getLocales: () => [{ languageCode: "en", languageTag: "en-US" }],
}));

const NOW = new Date(2026, 10, 20, 12);

const asleep: FlameDetail = {
  current: 0,
  dormant: 45,
  best: 45,
  bestEndedOn: new Date(2026, 9, 1, 12),
  bestIsCurrent: true,
  inWindow: 0,
  quota: 2,
  litUntil: null,
  litDays: 45,
  litDaysLast30: 0,
};

const statsOf = (flame: Partial<FlameDetail>) =>
  ({ now: NOW, flame: { ...asleep, ...flame }, week: Array(7).fill(null) }) as JournalStats;

// The rule behind the count is one tap away: unfolded before it is read.
const wrap = async (ui: React.ReactElement) => {
  await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      {ui}
    </TamaguiProvider>,
  );
  await fireEvent.press(screen.getByTestId("journal-flame-line"));
};

test("the big figure is the sleeping count, labelled dormant, and the note says what keeps it", async () => {
  await wrap(<FlameLine stats={statsOf({})} />);

  const block = screen.getByTestId("journal-flame");
  expect(block).toHaveTextContent(/45banked/);
  expect(block).toHaveTextContent("Every session or outing keeps the banked fire going.", {
    exact: false,
  });
  expect(block).toHaveTextContent("2 more light it.", { exact: false });
  expect(block).toHaveTextContent("This is your best flame.", { exact: false });
  expect(block).not.toHaveTextContent("ended", { exact: false });
});

test("a session in the window does not hide the count: the guard on 'lit 0' comes after", async () => {
  await wrap(<FlameLine stats={statsOf({ inWindow: 1 })} />);

  const block = screen.getByTestId("journal-flame");
  expect(block).toHaveTextContent(/45banked/);
  expect(block).toHaveTextContent("1 more lights it.", { exact: false });
});

test("a flame that is not asleep keeps the old reading", async () => {
  await wrap(
    <FlameLine
      stats={statsOf({ dormant: 0, current: 7, litUntil: NOW, inWindow: 2, bestIsCurrent: false })}
    />,
  );

  const block = screen.getByTestId("journal-flame");
  expect(block).toHaveTextContent(/7days of flame/);
  expect(block).not.toHaveTextContent("banked", { exact: false });
});

test("a flame asleep says the two days its count can be checked against", async () => {
  const stats = {
    ...statsOf({}),
    flameSpan: { from: new Date(2023, 9, 12, 12), to: new Date(2026, 9, 1, 12) },
  } as JournalStats;
  await wrap(<FlameLine stats={stats} />);

  expect(screen.getByTestId("journal-flame")).toHaveTextContent("Lit from Oct 12, 2023 to Oct 1.", {
    exact: false,
  });
});

test("a lit flame says the day it was lit", async () => {
  const stats = {
    ...statsOf({ dormant: 0, current: 7, litUntil: NOW, inWindow: 2, bestIsCurrent: false }),
    flameSpan: { from: new Date(2023, 9, 12, 12), to: NOW },
  } as JournalStats;
  await wrap(<FlameLine stats={stats} />);

  expect(screen.getByTestId("journal-flame")).toHaveTextContent("Lit since Oct 12, 2023.", {
    exact: false,
  });
});

// Seen on the emulator: "Allumée du 30 août 2023 au 5 sept.." with the month's dot and the stop.
test("an abbreviated month ending the sentence does not get a second dot", async () => {
  useSettingsStore.setState({ language: "fr" });
  await i18n.changeLanguage("fr");
  try {
    const stats = {
      ...statsOf({}),
      flameSpan: { from: new Date(2023, 7, 30, 12), to: new Date(2026, 8, 5, 12) },
    } as JournalStats;
    await wrap(<FlameLine stats={stats} />);

    expect(screen.getByTestId("journal-flame")).toHaveTextContent(/au 5 sept\. /);
    expect(screen.getByTestId("journal-flame")).not.toHaveTextContent(/\.\./);
  } finally {
    useSettingsStore.setState({ language: "en" });
    await i18n.changeLanguage("en");
  }
});

// The chip is never empty and never a verdict: lit, banked, the total of lit days.
describe("the flame chip's states", () => {
  const quiet = { dormant: 0, litUntil: null, bestIsCurrent: false, inWindow: 0 };
  const chip = () => screen.getByTestId("journal-flame");

  test("1 or 2 days lit is banked, on the live count", async () => {
    await wrap(<FlameLine stats={statsOf({ ...quiet, current: 2, litDays: 9 })} />);
    expect(chip()).toHaveTextContent(/2banked/);
    expect(chip()).not.toHaveTextContent("in all", { exact: false });
  });

  test("three days and more is the lit tier, on the live count", async () => {
    await wrap(<FlameLine stats={statsOf({ ...quiet, current: 3, litDays: 40 })} />);
    expect(chip()).toHaveTextContent(/3days of flame/);
  });

  test("a wiped count with a lit past says the total, and a session in the window does not hide it", async () => {
    await wrap(<FlameLine stats={statsOf({ ...quiet, current: 0, litDays: 128, inWindow: 1 })} />);
    expect(chip()).toHaveTextContent(/128flame days in all/);
  });

  test("before the first lit day the fire is banked with no figure", async () => {
    await wrap(<FlameLine stats={statsOf({ ...quiet, current: 0, litDays: 0 })} />);
    expect(chip()).toHaveTextContent("banked", { exact: false });
    expect(chip()).not.toHaveTextContent(/\d+banked/);
    expect(chip()).not.toHaveTextContent("in all", { exact: false });
  });
});
