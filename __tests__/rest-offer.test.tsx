import assert from "node:assert/strict";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { TamaguiProvider } from "tamagui";
import type { Quest } from "@/db/quests";
import config from "@/tamagui.config";
import { createTestDb } from "./helpers/testDb";

/**
 * The rest setting offered on the victory screen, on a real database: who sees it, how often, and
 * that the tap reaches the quest the next session starts from. Only the session count is stubbed.
 */
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
const mockT = createTestDb();
jest.mock("@/db/client", () => {
  const { clientMock } = require("./helpers/testDb");
  return clientMock(mockT);
});
const mockReport = jest.fn();
jest.mock("@/src/reportError", () => ({ reportError: (...a: unknown[]) => mockReport(...a) }));
jest.mock("@/hooks/useHaptics", () => ({ useHaptics: () => ({ selection: jest.fn() }) }));
let mockSessions = 5;
jest.mock("@/db/completed", () => ({
  ...jest.requireActual("@/db/completed"),
  getSessionAggregates: async () => ({ totalSessions: mockSessions }),
}));
let mockCutShort = 3;
jest.mock("@/stores/session", () => ({
  useSessionStore: (pick: (s: unknown) => unknown) => pick({ restsCutShort: mockCutShort }),
}));

const { RestAfterWin } =
  require("@/components/session/RestAfterWin") as typeof import("@/components/session/RestAfterWin");
const { restOfferDue } = require("@/src/restOffer") as typeof import("@/src/restOffer");
const quests = require("@/db/quests") as typeof import("@/db/quests");
const { loadConfiguredQuest, saveQuestConfig } =
  require("@/db/questConfig") as typeof import("@/db/questConfig");

async function restingQuest(): Promise<Quest> {
  const found = (await quests.listQuestTemplates()).find(
    (q) => q.author === "Admin" && q.archetype && q.restSeconds > 30,
  );
  assert(found);
  const loaded = await loadConfiguredQuest(found.id);
  assert(loaded);
  return loaded.quest;
}
const mount = (quest: Quest) =>
  render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <RestAfterWin quest={quest} />
    </TamaguiProvider>,
  );

beforeEach(() => {
  mockSessions = 5;
  mockCutShort = 3;
  mockReport.mockClear();
  mockT.sqlite.exec("DELETE FROM user_preferences");
  quests.invalidateQuestTemplates();
});
afterAll(() => mockT.close());

test("due after three cut rests and five sessions, not before", async () => {
  const quest = await restingQuest();
  expect(await restOfferDue(3, quest)).toBe(true);
  expect(await restOfferDue(2, quest)).toBe(false);
  mockSessions = 4;
  expect(await restOfferDue(3, quest)).toBe(false);
});

test("silent where the setting would change nothing", async () => {
  const quest = await restingQuest();
  expect(await restOfferDue(3, { ...quest, author: quests.USER_QUEST_AUTHOR })).toBe(false);

  await saveQuestConfig(quest.id, { level: "medium", restSeconds: 45 });
  expect(await restOfferDue(3, quest)).toBe(false);
  mockT.sqlite.exec("DELETE FROM user_preferences");
  expect(await restOfferDue(3, quest)).toBe(true);

  await quests.setRestDefault(60);
  expect(await restOfferDue(3, quest)).toBe(false);
});

test("shown twice, then never again", async () => {
  const quest = await restingQuest();
  for (const times of [1, 2]) {
    const view = await mount(quest);
    expect(await screen.findByTestId("victory-rest-offer")).toBeTruthy();
    await waitFor(() =>
      expect(
        mockT.sqlite
          .prepare("SELECT value FROM user_preferences WHERE key = 'restOfferShown'")
          .get(),
      ).toEqual({ value: String(times) }),
    );
    await view.unmount();
  }
  expect(await restOfferDue(3, quest)).toBe(false);
  expect(mockReport).not.toHaveBeenCalled();
});

test("one tap on 30 s is the rest the same quest starts with next time", async () => {
  const quest = await restingQuest();
  await mount(quest);
  await fireEvent.press(await screen.findByTestId("settings-rest-default-30"));
  await waitFor(async () =>
    expect((await loadConfiguredQuest(quest.id))?.quest.restSeconds).toBe(30),
  );
  expect(screen.getByTestId("victory-rest-offer")).toBeTruthy();
});
