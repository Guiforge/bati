import { fireEvent, render, screen } from "@testing-library/react-native";
import { TamaguiProvider } from "tamagui";

import { KillReport } from "@/components/journal/KillReport";
import config from "@/tamagui.config";

/** The report's CTA opens the campaign with the gallery anchored beneath it, so back has a page to pop to. */

// The key, with its gender context when one is passed: "journal.felled_on_female".
jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: { context?: string }) => (o?.context ? `${k}_${o.context}` : k),
  }),
}));
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("@/stores/settings", () => ({
  useSettingsStore: (selector: (s: { language: string }) => unknown) =>
    selector({ language: "en" }),
}));

const baseReport = {
  adventureId: 7,
  title: { en: "Dragon" },
  bossImagePath: null,
  felledAt: new Date(0),
  steps: 3,
  days: 2,
  pool: 100,
  lastBlow: null,
  hurt: [],
  xpSession: 1,
  xpRun: 2,
  victories: 1,
  nextBoss: null,
};

test("the boss CTA pushes the campaign with withAnchor", async () => {
  const report = baseReport;
  await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <KillReport report={report as never} session={{ id: 1 } as never} onOpenLog={jest.fn()} />
    </TamaguiProvider>,
  );
  await fireEvent.press(screen.getByTestId("journal-cta-boss"));
  expect(mockPush).toHaveBeenCalledWith("/adventures/7?from=%2Fjournal%2F1", { withAnchor: true });
});

// F-04: the next boss is named only once the hero has met it.
test.each([
  [null, "journal.left_all"],
  [{ name: null }, "journal.left_next_unmet"],
  [{ name: { en: "Stone Golem" } }, "journal.left_next"],
])("next boss %j says %s", async (nextBoss, line) => {
  await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <KillReport
        report={{ ...baseReport, nextBoss } as never}
        session={{ id: 1 } as never}
        onOpenLog={jest.fn()}
      />
    </TamaguiProvider>,
  );
  expect(screen.getByText(new RegExp(`${line}$`))).toBeTruthy();
});

// The Grande-Duchesse's painting under a name the hero gave it: "Bob" is vaincu, not vaincue.
test.each([
  [null, "journal.felled_on_female"],
  ["Bob", "journal.felled_on"],
])("the duchess painting named %j is felled with %s", async (bossName, key) => {
  await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <KillReport
        report={
          {
            ...baseReport,
            bossImagePath: "assets/images/bosses/high_duchess.webp",
            bossName,
          } as never
        }
        session={{ id: 1 } as never}
        onOpenLog={jest.fn()}
      />
    </TamaguiProvider>,
  );
  expect(screen.getByText(key)).toBeTruthy();
});
