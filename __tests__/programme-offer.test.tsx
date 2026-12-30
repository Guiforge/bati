import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { TamaguiProvider } from "tamagui";
import "@/i18n";
import config from "@/tamagui.config";
import type { createTestDb } from "./helpers/testDb";

/** "What is a programme" is said after a first session, to a hero who never began one, once. */

// The database is made inside the factory: imports are hoisted above any const of this file.
jest.mock("@/db/client", () => {
  const helper = require("./helpers/testDb") as typeof import("./helpers/testDb");
  const t = helper.createTestDb();
  return { ...helper.clientMock(t), testDb: t };
});
const { testDb: mockT } = jest.requireMock("@/db/client") as {
  testDb: ReturnType<typeof createTestDb>;
};
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));

import { ProgrammeCard } from "@/components/home/ProgrammeCard";
import { preferences } from "@/db/preferences";
import { PROGRAMME_OFFER_UNTIL_SESSIONS, programmeOfferDue } from "@/src/programmeOffer";

afterAll(() => mockT.close());
beforeEach(() => {
  mockPush.mockClear();
  mockT.sqlite.exec(
    "DELETE FROM completed_sessions; DELETE FROM adventure_runs; DELETE FROM user_preferences",
  );
});

const log = (id: number) =>
  mockT.sqlite
    .prepare(
      `INSERT INTO completed_sessions (id, userLevel, durationSeconds, xpEarned, performedAt)
       VALUES (?, 'medium', 900, 50, ?)`,
    )
    .run(id, Math.floor(Date.now() / 1000) - id * 3600);

test("from the first session on, and only in the first days", async () => {
  expect(await programmeOfferDue()).toBe(false);
  log(1);
  // The village's guide speaks first; the offer waits for the visit after it.
  expect(await programmeOfferDue()).toBe(false);
  await preferences.setGuidesSeen(["guide_village"]);
  expect(await programmeOfferDue()).toBe(true);
  await preferences.setGuidesSeen([]);
  for (let id = 2; id <= PROGRAMME_OFFER_UNTIL_SESSIONS; id++) log(id);
  expect(await programmeOfferDue()).toBe(false);
});

test("never to a hero who already began a programme", async () => {
  log(1);
  log(2);
  mockT.sqlite.exec(
    "INSERT INTO adventure_runs (adventureId, status) SELECT id, 'active' FROM adventures LIMIT 1",
  );
  expect(await programmeOfferDue()).toBe(false);
});

const mount = () =>
  render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <ProgrammeCard />
    </TamaguiProvider>,
  );

test("a tap leads to the programmes, and the offer does not come back", async () => {
  log(1);
  log(2);
  await mount();
  await fireEvent.press(screen.getByTestId("home-programme-offer"));
  expect(mockPush).toHaveBeenCalledWith("/adventures");
  await waitFor(async () => expect(await programmeOfferDue()).toBe(false));
});

test("the cross closes it for good and leads nowhere", async () => {
  log(1);
  log(2);
  await mount();
  await fireEvent.press(screen.getByTestId("home-programme-dismiss"));
  expect(mockPush).not.toHaveBeenCalled();
  expect(screen.queryByTestId("home-programme-offer")).toBeNull();
  await waitFor(async () => expect(await programmeOfferDue()).toBe(false));
});
