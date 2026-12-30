import assert from "node:assert/strict";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { BackHandler, Dimensions, StyleSheet } from "react-native";
import { TamaguiProvider } from "tamagui";

import AdventureDetailsScreen from "@/app/(tabs)/adventures/[id]";
import "@/i18n";
import config from "@/tamagui.config";

// Regression test for 6ed496a: a "boss" adventure is a multi-step campaign that
// culminates in a boss fight on its final step — the CTA must not claim
// "Fight Boss" while step 1 (a regular warm-up step) is what's actually next.

const mockPush = jest.fn();
const mockBack = jest.fn();
const mockNavigate = jest.fn();
const mockDismissTo = jest.fn();
const mockGains = jest.fn().mockResolvedValue(null);
let mockOwned: string[] | null = null;
let mockParams: Record<string, string> = { id: "1" };

// The hero's reminder days set the weeks chip's pace (adventure-weeks-label.test.ts); none here.
jest.mock("@/db/reminders", () => ({ getReminderDays: async () => ({}) }));
jest.mock("@/db/preferences", () => ({
  preferences: {
    getTrainingLevel: async () => "regular",
    getOwnedEquipment: async () => mockOwned,
  },
}));
const mockChapters = jest.fn(async (): Promise<unknown[]> => []);
jest.mock("@/db/chapters", () => ({ listChapters: () => mockChapters() }));
jest.mock("@/db/runGains", () => ({ getLastRunGains: () => mockGains() }));
const mockQuestConfig = jest.fn<Promise<unknown>, [number]>(async () => null);
jest.mock("@/db/questConfig", () => ({
  startingDifficulty: () => "medium",
  getQuestConfig: (id: number) => mockQuestConfig(id),
}));
jest.mock("expo-router", () => ({
  useRouter: () => ({
    push: mockPush,
    back: mockBack,
    navigate: mockNavigate,
    dismissTo: mockDismissTo,
  }),
  useLocalSearchParams: () => mockParams,
  // The screen loads on focus; in tests "focused" is simply "mounted".
  useFocusEffect: (effect: () => undefined | (() => void)) => {
    const { useEffect } = require("react");
    useEffect(effect, [effect]);
  },
}));

jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);

jest.mock("@/stores/settings", () => ({
  useSettingsStore: (selector?: (s: { language: string; reducedMotion: boolean }) => unknown) => {
    const state = { language: "en", reducedMotion: false };
    return selector ? selector(state) : state;
  },
}));

const mockShowError = jest.fn();
jest.mock("@/components/common/Toast", () => ({
  useToast: () => ({ showError: mockShowError, showSuccess: jest.fn(), showInfo: jest.fn() }),
}));
// The file itself is proven in adventure-file.test.ts; here only what the share button says.
jest.mock("@/src/adventureFile", () => ({
  adventureToFile: jest.fn(),
  shareAdventure: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("@/src/reportError", () => ({ reportError: jest.fn() }));

function mockStep(stepIndex: number, questId = 100 + stepIndex) {
  return {
    stepIndex,
    questId,
    imagePath: null,
    enNarrative: "",
    frNarrative: "",
    quest: {
      enTitle: `Step ${stepIndex}`,
      frTitle: `Étape ${stepIndex}`,
      exercises: [],
    },
  };
}

// The screen reads the fight to draw its boss panel. Mocked to null — this test is about which
// CTA a *fresh* campaign shows, and a campaign nobody has started has no fight row yet.
jest.mock("@/db/bossFights", () => ({
  getBossFightByAdventure: jest.fn().mockResolvedValue(null),
}));

jest.mock("@/db", () => ({
  Difficulty: { Easy: "easy", Medium: "medium", Hard: "hard" },
  getAdventureDetails: jest.fn().mockResolvedValue({
    adventure: {
      kind: "boss",
      enTitle: "The Golem",
      frTitle: "Le Golem",
      enDescription: "",
      frDescription: "",
      imagePath: null,
    },
    steps: [mockStep(0), mockStep(1)],
  }),
  getActiveAdventureRun: jest.fn().mockResolvedValue(null),
  offeredFirstStep: jest.fn().mockResolvedValue(null),
  getFinishedRunCountsByAdventure: jest.fn().mockResolvedValue(new Map()),
  listExercises: jest.fn().mockResolvedValue([]),
  getRecentSessionHistory: jest.fn().mockResolvedValue([]),
  startAdventureRun: jest.fn(),
  leaveAdventureRun: jest.fn().mockResolvedValue(undefined),
  suggestDifficultyFromSessions: jest.fn().mockReturnValue({ level: "medium", adjusted: false }),
  previewQuest: jest.fn().mockReturnValue({ seconds: 300, xp: 60 }),
  missingStepQuests: jest.fn().mockResolvedValue([]),
  sparedExerciseIds: jest.fn().mockResolvedValue(new Set()),
  worksSparedZone: jest.fn().mockReturnValue(false),
}));

// The screen reads the hero's ladder and records once for every step, so the head card prices a
// step the way the quest screen behind the CTA will. Neither is what these tests are about.
// The real trainingFocus lives in a module that opens the database at import.
jest.mock("@/db/client", () => ({ db: {}, schema: jest.requireActual("@/db/schema") }));

jest.mock("@/db/quests", () => ({
  QUEST_AS_WRITTEN: { served: new Map(), replaced: new Map(), history: new Map() },
  trainingFocus: jest.requireActual("@/db/quests").trainingFocus,
  loadSlotJournal: jest
    .fn()
    .mockResolvedValue({ served: new Map(), replaced: new Map(), history: new Map() }),
}));

test("boss adventure CTA reads Start Adventure on step 1, not Fight Boss", async () => {
  const { findByText, queryByText } = await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <AdventureDetailsScreen />
    </TamaguiProvider>,
  );

  expect(await findByText(/^Start the First Session/)).toBeVisible();
  expect(queryByText(/^Fight Boss/)).toBeNull();
});

// With no active run, step 0 resolves to "active" (pressable) and step 1 to "locked" (inert) —
// see the fallback in the steps map: `stepStatusByIndex.get(...) ?? (stepIndex === 0 ? "active" : "locked")`.
// The report: "Couper du bois" finished on hard from this row, again and again, and step 2 stayed
// locked. The row pushed the quest without `runStepId`, so every session it started was a plain
// quest the campaign never heard about. It has to be the CTA's door, run step and all.
test("the active step's row starts the run and pushes its run step, like the CTA", async () => {
  mockPush.mockClear();
  const db = require("@/db") as { startAdventureRun: jest.Mock };
  const activeStep = { id: 42, stepIndex: 0, questId: 100, status: "active" };
  db.startAdventureRun.mockResolvedValue({
    run: { id: 7, adventureId: 1, status: "active", difficultyOverride: null },
    steps: [activeStep],
    activeStep,
  });

  const { getByText } = await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <AdventureDetailsScreen />
    </TamaguiProvider>,
  );

  const row = await waitFor(() => getByText("Session 1: Step 0"));
  await fireEvent.press(row);

  // adventureId rides along so the quest screen's chevron can return to this adventure;
  // withAnchor keeps the quests-tab gallery mounted under it so hardware back has somewhere
  // to pop, per 0b41d31 — losing either one silently breaks a screen this test never visits.
  await waitFor(() =>
    expect(mockPush).toHaveBeenCalledWith("/quests/100?level=medium&runStepId=42&adventureId=1", {
      withAnchor: true,
    }),
  );
});

test("a locked step says so to a screen reader alone, and none is in progress before a start", async () => {
  const { getByLabelText, findByText, queryByText } = await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <AdventureDetailsScreen />
    </TamaguiProvider>,
  );

  await findByText("Session 1: Step 0");

  expect(getByLabelText("Session 2: Step 1, BOSS, Locked").props.testID).toBe(
    "adventure-step-1-locked",
  );
  expect(queryByText("Locked")).toBeNull();
  // The monster at the end is the reason to walk the road: its step says so, before any start.
  expect(queryByText("BOSS")).toBeTruthy();
  // "In progress" on an adventure nobody had started, and on one finished with a star.
  expect(queryByText("Active")).toBeNull();

  // "Finish the previous step to unlock it" stood under every locked row, verbatim. Position on
  // the road says it once, for all of them (UX audit 2026-09-10).
  expect(queryByText("Finish the previous step to unlock it")).toBeNull();
});

describe("a chapter of a series", () => {
  const before = { id: 5, enTitle: "The First Part", frTitle: "La première partie" };
  const chapter = {
    adventure: { id: 1, enTitle: "The Golem", frTitle: "Le Golem" },
    number: 2,
    after: before,
    begun: false,
    waiting: true,
    byJournal: false,
  };
  const open = () =>
    render(
      <TamaguiProvider config={config} defaultTheme="dark">
        <AdventureDetailsScreen />
      </TamaguiProvider>,
    );
  beforeEach(() => {
    mockPush.mockClear();
    (require("@/db") as { startAdventureRun: jest.Mock }).startAdventureRun.mockClear();
  });
  afterEach(() => mockChapters.mockResolvedValue([]));

  test("its turn not come, the page leads to the one before and still starts this one", async () => {
    mockChapters.mockResolvedValue([chapter]);
    const db = require("@/db") as { startAdventureRun: jest.Mock };
    const { findByText, getByTestId } = await open();

    expect(await findByText("It comes after chapter 1: The First Part.")).toBeTruthy();
    expect(getByTestId("adventure-chapter-strong")).toBeTruthy();
    await fireEvent.press(getByTestId("adventure-previous-chapter"));
    expect(mockPush).toHaveBeenCalledWith("/adventures/5");

    expect(await findByText(/^Start anyway/)).toBeTruthy();
    await fireEvent.press(getByTestId("adventure-start"));
    await waitFor(() => expect(db.startAdventureRun).toHaveBeenCalledWith({ adventureId: 1 }));
  });

  test("chapter 1 says it is one, of how many, and what comes next", async () => {
    mockChapters.mockResolvedValue([
      {
        ...chapter,
        adventure: { id: 6, enTitle: "The Sequel", frTitle: "La suite" },
        after: { id: 1, enTitle: "The Golem", frTitle: "Le Golem" },
      },
    ]);
    const { findByTestId, getByText } = await open();

    expect((await findByTestId("adventure-chapter-number")).props.children).toBe("Chapter 1 of 2");
    expect(getByText("Then, chapter 2: The Sequel")).toBeTruthy();
  });

  test("a later chapter counts itself in the series", async () => {
    mockChapters.mockResolvedValue([chapter]);
    const { findByTestId } = await open();
    expect((await findByTestId("adventure-chapter-number")).props.children).toBe("Chapter 2 of 2");
  });

  test("open on the journal, it says why and starts like any other", async () => {
    mockChapters.mockResolvedValue([{ ...chapter, waiting: false, byJournal: true }]);
    const { findByText, queryByTestId } = await open();

    expect(await findByText("Open: your journal says you are at this level already.")).toBeTruthy();
    expect(queryByTestId("adventure-previous-chapter")).toBeNull();
    expect(queryByTestId("adventure-chapter-strong")).toBeNull();
    expect(await findByText(/^Start the First Session/)).toBeTruthy();
  });

  test("a finished chapter names the next one until it is begun", async () => {
    const db = require("@/db") as { getFinishedRunCountsByAdventure: jest.Mock };
    db.getFinishedRunCountsByAdventure.mockResolvedValue(new Map([[1, 1]]));
    const next = {
      ...chapter,
      adventure: { id: 6, enTitle: "The Sequel", frTitle: "La suite" },
      after: { id: 1, enTitle: "The Golem", frTitle: "Le Golem" },
      waiting: false,
    };
    mockChapters.mockResolvedValue([next]);
    const first = await open();
    expect(await first.findByTestId("adventure-next-chapter")).toHaveTextContent(/The Sequel/);
    await first.unmount();

    mockChapters.mockResolvedValue([{ ...next, begun: true }]);
    const second = await open();
    await second.findByTestId("adventure-choose-next");
    expect(second.queryByTestId("adventure-next-chapter")).toBeNull();
    db.getFinishedRunCountsByAdventure.mockResolvedValue(new Map());
  });
});

test("a completed adventure offers a replay and wears its stars", async () => {
  const db = require("@/db") as { getFinishedRunCountsByAdventure: jest.Mock };
  db.getFinishedRunCountsByAdventure.mockResolvedValue(new Map([[1, 2]]));

  const { findByText, getByText, queryByText } = await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <AdventureDetailsScreen />
    </TamaguiProvider>,
  );

  expect(await findByText("Replay Programme")).toBeVisible();

  // The stars live inside the details Card, which mounts with `opacity="enter:0"`.
  // `findByText` resolves the moment the node joins the tree — sometimes mid-animation, while an
  // ancestor is still fully transparent — so asserting visibility straight off it failed about
  // one run in three. `waitFor` retries until the enter transition has settled, which keeps the
  // assertion (they must be *visible*, not merely rendered) instead of weakening it to a
  // truthiness check. The CTA above sits outside that Card and never raced.
  await waitFor(() => expect(getByText("★★")).toBeVisible());

  expect(queryByText(/^Start the First Session/)).toBeNull();
  // The next session is elsewhere: no level on a road already walked.
  expect(queryByText("Medium")).toBeNull();
  db.getFinishedRunCountsByAdventure.mockResolvedValue(new Map());
});

// The difficulty tag is the suggestion made visible: `Difficulty` is now the same type as the
// stored code, so nothing converts between the two — the label has to come straight from it.
test.each([
  ["easy", "Easy"],
  ["medium", "Medium"],
  ["hard", "Hard"],
])("the tag wears the suggested difficulty (%s)", async (suggested, label) => {
  const db = require("@/db") as { suggestDifficultyFromSessions: jest.Mock };
  db.suggestDifficultyFromSessions.mockReturnValue({ level: suggested, adjusted: false });

  const { findByText } = await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <AdventureDetailsScreen />
    </TamaguiProvider>,
  );

  expect(await findByText(label)).toBeTruthy();
});

// The screen carries no difficulty control, so a level that moves on its own has to say why —
// otherwise the hero sees their adventure harden with nothing to point at.
describe("the caption under the tag", () => {
  const suggestion = () =>
    (require("@/db") as { suggestDifficultyFromSessions: jest.Mock }).suggestDifficultyFromSessions;

  const renderScreen = () =>
    render(
      <TamaguiProvider config={config} defaultTheme="dark">
        <AdventureDetailsScreen />
      </TamaguiProvider>,
    );

  test("appears when the feeling moved the level", async () => {
    suggestion().mockReturnValue({ level: "hard", adjusted: true });

    const { findByText } = await renderScreen();

    expect(await findByText("From your feedback")).toBeTruthy();
  });

  test("stays away when the level is the hero's own doing", async () => {
    suggestion().mockReturnValue({ level: "hard", adjusted: false });

    const { findByText, queryByText } = await renderScreen();

    await findByText("Hard");
    expect(queryByText("From your feedback")).toBeNull();
  });
});

// "Le progrès offert": with no run yet, the first session may already count as step 1. The screen
// asks the same read `startAdventureRun` does, so what it announces is what "Commencer" opens: the
// first row done, the second one active, and the preview that of the second.
test("with the first session offered, the list and the preview show step 2 as the one to play", async () => {
  const db = require("@/db") as {
    getFinishedRunCountsByAdventure: jest.Mock;
    offeredFirstStep: jest.Mock;
    previewQuest: jest.Mock;
    startAdventureRun: jest.Mock;
  };
  db.getFinishedRunCountsByAdventure.mockResolvedValue(new Map());
  db.offeredFirstStep.mockResolvedValueOnce({ performedAt: new Date(1_000) });
  db.previewQuest.mockClear();
  mockPush.mockClear();

  const { findByTestId, getByTestId } = await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <AdventureDetailsScreen />
    </TamaguiProvider>,
  );

  // The walked session is folded away until asked for.
  await fireEvent.press(await findByTestId("adventure-done-steps"));
  expect(await findByTestId("adventure-step-0-completed")).toBeTruthy();
  expect(await findByTestId("adventure-step-1-active")).toBeTruthy();
  await waitFor(() =>
    expect(db.previewQuest).toHaveBeenLastCalledWith(
      expect.objectContaining({ enTitle: "Step 1" }),
      expect.anything(),
      null,
      expect.anything(),
      expect.anything(),
    ),
  );

  // And "Start" opens the quest `startAdventureRun` made active, which is step 1's.
  const active = { id: 43, stepIndex: 1, questId: 101, status: "active" };
  db.startAdventureRun.mockResolvedValue({
    run: { id: 7, adventureId: 1, status: "active", difficultyOverride: null },
    steps: [{ id: 42, stepIndex: 0, questId: 100, status: "completed" }, active],
    activeStep: active,
  });
  await fireEvent.press(getByTestId("adventure-start"));
  await waitFor(() =>
    expect(mockPush).toHaveBeenCalledWith(
      expect.stringMatching(/^\/quests\/101\?level=\w+&runStepId=43&adventureId=1$/),
      { withAnchor: true },
    ),
  );
});

// "Arrêter ce programme" (D-34): a secondary button under the CTA, only with a run under way, behind
// a confirmation. Judged on the db call and the reloaded page, not on a route.
describe("leaving the playthrough", () => {
  type Db = { getActiveAdventureRun: jest.Mock; leaveAdventureRun: jest.Mock };
  const db = () => require("@/db") as Db;
  const renderScreen = () =>
    render(
      <TamaguiProvider config={config} defaultTheme="dark">
        <AdventureDetailsScreen />
      </TamaguiProvider>,
    );
  const activeStep = { id: 43, stepIndex: 1, questId: 101, status: "active" };
  const underWay = {
    run: { id: 7, adventureId: 1, status: "active", difficultyOverride: null },
    steps: [{ id: 42, stepIndex: 0, questId: 100, status: "completed" }, activeStep],
    activeStep,
  };

  beforeEach(() => {
    db().leaveAdventureRun.mockClear();
    (
      require("@/db") as { getFinishedRunCountsByAdventure: jest.Mock }
    ).getFinishedRunCountsByAdventure.mockResolvedValue(new Map());
  });
  afterEach(() => {
    db().getActiveAdventureRun.mockReset().mockResolvedValue(null);
  });

  test("confirming leaves the run, reloads, and the CTA offers a fresh start", async () => {
    let left = false;
    db().getActiveAdventureRun.mockImplementation(() => Promise.resolve(left ? null : underWay));
    db().leaveAdventureRun.mockImplementation(() => {
      left = true;
      return Promise.resolve();
    });
    const { findByTestId, findByText, getByTestId, queryByTestId } = await renderScreen();
    // The second of two sessions, the boss's.
    expect(await findByText(/^Fight/)).toBeTruthy();

    await fireEvent.press(await findByTestId("adventure-leave"));
    // Asking changes nothing by itself.
    expect(db().leaveAdventureRun).not.toHaveBeenCalled();
    await fireEvent.press(getByTestId("confirm-dialog-confirm"));

    await waitFor(() => expect(db().leaveAdventureRun).toHaveBeenCalledWith(1));
    expect(await findByText(/^Start the First Session/)).toBeTruthy();
    await waitFor(() => expect(queryByTestId("adventure-leave")).toBeNull());
  });

  test("under way, the page still leads to the other adventures and leaves nothing", async () => {
    mockParams = { id: "1", from: "home" };
    db().getActiveAdventureRun.mockResolvedValue(underWay);
    const { findByTestId } = await renderScreen();

    await fireEvent.press(await findByTestId("adventure-see-all"));

    expect(mockDismissTo).toHaveBeenCalledWith("/adventures");
    expect(db().leaveAdventureRun).not.toHaveBeenCalled();
  });

  test("come from the gallery, the back arrow is the way there: no second button", async () => {
    mockParams = { id: "1" };
    db().getActiveAdventureRun.mockResolvedValue(underWay);
    const { findByTestId, queryByTestId } = await renderScreen();

    await findByTestId("adventure-leave");
    expect(queryByTestId("adventure-see-all")).toBeNull();
  });

  test("cancelling leaves nothing", async () => {
    db().getActiveAdventureRun.mockResolvedValue(underWay);
    const { findByTestId, getByTestId } = await renderScreen();

    await fireEvent.press(await findByTestId("adventure-leave"));
    await fireEvent.press(getByTestId("confirm-dialog-cancel"));

    expect(db().leaveAdventureRun).not.toHaveBeenCalled();
  });

  test("is absent without a run", async () => {
    const first = await renderScreen();
    await first.findByTestId("adventure-start");
    expect(first.queryByTestId("adventure-leave")).toBeNull();
    expect(first.queryByTestId("adventure-see-all")).toBeNull();
  });
});

// The hero's own adventures (adventure-builder): the pencil, the step that lost its quest, and the
// line under a step that would work the zone they are sparing.
describe("an adventure the hero wrote", () => {
  const db = () =>
    require("@/db") as {
      getAdventureDetails: jest.Mock;
      missingStepQuests: jest.Mock;
      worksSparedZone: jest.Mock;
    };
  const details = (author: string) => ({
    adventure: {
      kind: "route",
      author,
      enTitle: "Tale",
      frTitle: "Tale",
      enDescription: "",
      frDescription: "",
      imagePath: null,
    },
    steps: [mockStep(0), mockStep(1)],
  });
  const renderScreen = () =>
    render(
      <TamaguiProvider config={config} defaultTheme="dark">
        <AdventureDetailsScreen />
      </TamaguiProvider>,
    );

  afterEach(() => {
    db().missingStepQuests.mockResolvedValue([]);
    db().worksSparedZone.mockReturnValue(false);
  });

  test("the pencil leads to the editor, and the game's adventures have none", async () => {
    mockPush.mockClear();
    db().getAdventureDetails.mockResolvedValueOnce(details("hero"));
    const own = await renderScreen();
    await own.findByText("Tale");
    await fireEvent.press(own.getByTestId("adventure-edit"));
    expect(mockPush).toHaveBeenCalledWith("/adventures/edit?id=1");
    await own.unmount();

    db().getAdventureDetails.mockResolvedValueOnce(details("Admin"));
    const game = await renderScreen();
    await game.findByText("Tale");
    expect(game.queryByTestId("adventure-edit")).toBeNull();
  });

  test("a step without its quest hides Start and says why, for the hero's and the game's", async () => {
    db().missingStepQuests.mockResolvedValue([1]);
    db().getAdventureDetails.mockResolvedValueOnce(details("hero"));
    const own = await renderScreen();
    expect(
      await own.findByText("A session has lost its quest. Edit the programme to play it again."),
    ).toBeTruthy();
    expect(own.queryByTestId("adventure-start")).toBeNull();
    await own.unmount();

    db().getAdventureDetails.mockResolvedValueOnce(details("Admin"));
    const game = await renderScreen();
    expect(await game.findByText("A session has lost its quest.")).toBeTruthy();
    expect(game.queryByTestId("adventure-start")).toBeNull();
    await game.unmount();

    // Finished, then broken: the rematch goes, the way to another adventure stays.
    const counts = (require("@/db") as { getFinishedRunCountsByAdventure: jest.Mock })
      .getFinishedRunCountsByAdventure;
    counts.mockResolvedValueOnce(new Map([[1, 1]]));
    db().getAdventureDetails.mockResolvedValueOnce(details("Admin"));
    const past = await renderScreen();
    expect(await past.findByText("A session has lost its quest.")).toBeTruthy();
    expect(past.getByTestId("adventure-choose-next")).toBeTruthy();
  });

  test("a step that works the spared zone wears its line", async () => {
    db().worksSparedZone.mockImplementation(
      (quest: { enTitle: string }) => quest.enTitle === "Step 1",
    );
    db().getAdventureDetails.mockResolvedValueOnce(details("hero"));
    const { findByTestId, queryByTestId } = await renderScreen();
    expect(await findByTestId("adventure-step-1-zone")).toBeTruthy();
    expect(queryByTestId("adventure-step-0-zone")).toBeNull();
  });
});

// Sharing an adventure: a dialog always says what leaves before the share sheet opens.
describe("sharing an adventure the hero wrote", () => {
  const file = () =>
    require("@/src/adventureFile") as { adventureToFile: jest.Mock; shareAdventure: jest.Mock };
  const db = () => require("@/db") as { getAdventureDetails: jest.Mock };
  const written = (over: Record<string, number>) => ({
    json: '{"kind":"bati-adventure"}',
    file: { adventure: { title: "Tale" } },
    photos: 0,
    leftOut: 0,
    stepsLeft: 0,
    ...over,
  });
  const open = async () => {
    db().getAdventureDetails.mockResolvedValueOnce({
      adventure: {
        kind: "route",
        author: "hero",
        enTitle: "Tale",
        frTitle: "Tale",
        enDescription: "",
        frDescription: "",
        imagePath: null,
      },
      steps: [mockStep(0), mockStep(1)],
    });
    const screen = await render(
      <TamaguiProvider config={config} defaultTheme="dark">
        <AdventureDetailsScreen />
      </TamaguiProvider>,
    );
    await screen.findByText("Tale");
    return screen;
  };

  beforeEach(() => {
    file().adventureToFile.mockReset();
    file().shareAdventure.mockClear();
    mockShowError.mockClear();
  });

  test("the dialog holds the three sentences in order, and Share sends the written file", async () => {
    file().adventureToFile.mockResolvedValue(written({ photos: 2, leftOut: 1, stepsLeft: 1 }));
    const screen = await open();
    await fireEvent.press(screen.getByTestId("adventure-share"));

    expect(await screen.findByText("Share this adventure")).toBeTruthy();
    expect(
      screen.getByText(
        "The file holds 2 photos. 1 session stays out of the file: its quest is gone, or one of its texts is too long. 1 photo cannot travel in the file and stays on your phone.",
      ),
    ).toBeTruthy();
    expect(file().shareAdventure).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText("Share"));
    expect(file().shareAdventure).toHaveBeenCalledWith('{"kind":"bati-adventure"}', "Tale");
  });

  test("with nothing left out and no photo, only the no-photo sentence", async () => {
    file().adventureToFile.mockResolvedValue(written({}));
    const screen = await open();
    await fireEvent.press(screen.getByTestId("adventure-share"));
    expect(
      await screen.findByText("The file holds your adventure and its quests, with no photo."),
    ).toBeTruthy();
  });

  test("cancel does not share", async () => {
    file().adventureToFile.mockResolvedValue(written({ photos: 1 }));
    const screen = await open();
    await fireEvent.press(screen.getByTestId("adventure-share"));
    await screen.findByText("The file holds 1 photo.");
    await fireEvent.press(screen.getByText("Cancel"));
    expect(file().shareAdventure).not.toHaveBeenCalled();
  });

  test("under two steps that can travel it toasts and opens no dialog", async () => {
    file().adventureToFile.mockResolvedValue(null);
    const screen = await open();
    await fireEvent.press(screen.getByTestId("adventure-share"));
    await waitFor(() =>
      expect(mockShowError).toHaveBeenCalledWith(
        "Fewer than 2 sessions can travel in a file. Check their quests first.",
      ),
    );
    expect(screen.queryByText("Share this adventure")).toBeNull();
  });

  test("a file that cannot be written is reported and said", async () => {
    const boom = new Error("fails its own reader");
    file().adventureToFile.mockRejectedValue(boom);
    const screen = await open();
    await fireEvent.press(screen.getByTestId("adventure-share"));
    await waitFor(() =>
      expect(mockShowError).toHaveBeenCalledWith("The file could not be written. Try again."),
    );
    const { reportError } = require("@/src/reportError") as { reportError: jest.Mock };
    expect(reportError).toHaveBeenCalledWith("adventures.share", boom);
    expect(screen.queryByText("Share this adventure")).toBeNull();
  });

  test("the game's adventures have no share button", async () => {
    db().getAdventureDetails.mockResolvedValueOnce({
      adventure: {
        kind: "route",
        author: "Admin",
        enTitle: "Tale",
        frTitle: "Tale",
        enDescription: "",
        frDescription: "",
        imagePath: null,
      },
      steps: [mockStep(0), mockStep(1)],
    });
    const screen = await render(
      <TamaguiProvider config={config} defaultTheme="dark">
        <AdventureDetailsScreen />
      </TamaguiProvider>,
    );
    await screen.findByText("Tale");
    expect(screen.queryByTestId("adventure-share")).toBeNull();
  });
});

// Home's "Continue the adventure" passes from=home: back, by the chevron and by the system, goes
// to Home. Unwinding the tab first is what keeps the stuck-Adventures-tab bug (R4-D2) away; any
// other door keeps the plain pop.
describe("back from an adventure opened from Home", () => {
  afterEach(() => {
    mockParams = { id: "1" };
    mockBack.mockClear();
    mockNavigate.mockClear();
    mockDismissTo.mockClear();
  });

  const mount = () =>
    render(
      <TamaguiProvider config={config} defaultTheme="dark">
        <AdventureDetailsScreen />
      </TamaguiProvider>,
    );

  test("the chevron unwinds the tab and lands on Home", async () => {
    mockParams = { id: "1", from: "home" };
    const { findByLabelText } = await mount();

    await fireEvent.press(await findByLabelText("Go back"));

    expect(mockDismissTo).toHaveBeenCalledWith("/adventures");
    expect(mockNavigate).toHaveBeenCalledWith("/");
    expect(mockBack).not.toHaveBeenCalled();
  });

  test("the system back does the same, and is consumed", async () => {
    mockParams = { id: "1", from: "home" };
    const spy = jest.spyOn(BackHandler, "addEventListener");
    const { findByText } = await mount();
    await findByText(/^Start the First Session/);

    const handler = spy.mock.calls.find(([name]) => name === "hardwareBackPress")?.[1];
    spy.mockRestore();
    assert(handler);
    expect((handler as () => boolean)()).toBe(true);
    expect(mockDismissTo).toHaveBeenCalledWith("/adventures");
    expect(mockNavigate).toHaveBeenCalledWith("/");
  });

  test("from the Journal's bosses, the chevron returns there", async () => {
    mockParams = { id: "1", from: "/journal/bosses" };
    const { findByLabelText } = await mount();

    await fireEvent.press(await findByLabelText("Go back"));

    expect(mockDismissTo).toHaveBeenCalledWith("/adventures");
    expect(mockNavigate).toHaveBeenCalledWith("/journal/bosses");
  });

  test("an origin that is not Home or the Journal is ignored", async () => {
    mockParams = { id: "1", from: "/settings" };
    const { findByLabelText } = await mount();

    await fireEvent.press(await findByLabelText("Go back"));

    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  test("the quests it opens carry the origin, so Home > adventure > quest > back > back is Home", async () => {
    mockParams = { id: "1", from: "home" };
    mockPush.mockClear();
    const { findByText } = await mount();

    await fireEvent.press(await findByText(/^Start the First Session/));

    await waitFor(() =>
      expect(mockPush).toHaveBeenCalledWith(
        expect.stringMatching(/adventureId=1&adventureFrom=home$/),
        { withAnchor: true },
      ),
    );
  });

  test("opened any other way, the chevron still pops", async () => {
    const { findByLabelText } = await mount();

    await fireEvent.press(await findByLabelText("Go back"));

    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});

// Persona audit 61: at 130 % the title column beside the painting was ~120 dp and broke mid-word.
describe("a step row at a large font", () => {
  const rowDirection = async (fontScale: number) => {
    const real = Dimensions.get("window");
    jest.spyOn(Dimensions, "get").mockImplementation(() => ({ ...real, fontScale }) as never);
    const db = require("@/db") as { getAdventureDetails: jest.Mock };
    const details = await db.getAdventureDetails();
    db.getAdventureDetails.mockResolvedValueOnce({
      ...details,
      steps: [{ ...details.steps[0], imagePath: "assets/images/exercises/squat.webp" }],
    });
    const { findByTestId } = await render(
      <TamaguiProvider config={config} defaultTheme="dark">
        <AdventureDetailsScreen />
      </TamaguiProvider>,
    );
    const row = await findByTestId("adventure-step-0-active");
    return StyleSheet.flatten(row.props.style).flexDirection;
  };
  afterEach(() => jest.restoreAllMocks());

  test("puts the painting above the text at 130 %", async () => {
    expect(await rowDirection(1.3)).toBe("column");
  });

  test("keeps it beside the text at 100 %", async () => {
    expect(await rowDirection(1)).toBe("row");
  });
});

describe("an adventure that needs kit", () => {
  const db = () => require("@/db") as Record<string, jest.Mock>;

  beforeEach(() => {
    mockParams = { id: "1" };
    const step = mockStep(0);
    db().listExercises?.mockResolvedValue([{ id: 7, equipment: "pullup_bar", enName: "Pull-ups" }]);
    db().getActiveAdventureRun?.mockResolvedValue(null);
    db().getAdventureDetails?.mockResolvedValue({
      adventure: {
        kind: "boss",
        author: "Admin",
        enTitle: "The Highest Branch",
        enDescription: "",
      },
      steps: [{ ...step, quest: { ...step.quest, exercises: [{ exerciseId: 7 }] } }, mockStep(1)],
    });
    db().startAdventureRun?.mockClear();
    db().startAdventureRun?.mockResolvedValue({ run: {}, activeStep: null, steps: [] });
  });

  afterEach(() => {
    mockOwned = null;
  });

  const open = () =>
    render(
      <TamaguiProvider config={config} defaultTheme="dark">
        <AdventureDetailsScreen />
      </TamaguiProvider>,
    );

  test("a hero without it is told, and may start anyway", async () => {
    mockOwned = [];
    const screen = await open();
    await fireEvent.press(await screen.findByTestId("adventure-start"));

    expect(db().startAdventureRun).not.toHaveBeenCalled();
    await fireEvent.press(await screen.findByText(/^Start anyway/));
    expect(db().startAdventureRun).toHaveBeenCalledWith({ adventureId: 1 });
  });

  // Its button already says "Start anyway" for the order: one question, the kit on the page.
  test("a waiting chapter without the kit starts in one tap, and says the kit on the page", async () => {
    mockOwned = [];
    mockChapters.mockResolvedValue([
      {
        adventure: { id: 1, enTitle: "The Highest Branch", frTitle: "" },
        number: 2,
        after: { id: 5, enTitle: "The First Part", frTitle: "" },
        begun: false,
        waiting: true,
        byJournal: false,
      },
    ]);
    try {
      const screen = await open();
      expect(await screen.findByTestId("adventure-chapter-kit")).toBeTruthy();
      await fireEvent.press(screen.getByTestId("adventure-start"));
      await waitFor(() => expect(db().startAdventureRun).toHaveBeenCalledWith({ adventureId: 1 }));
    } finally {
      mockChapters.mockResolvedValue([]);
    }
  });

  // The row is the button by another door: it skipped the question.
  test("the first step's row asks the same, and says what the session is made of", async () => {
    mockOwned = [];
    const screen = await open();
    expect(await screen.findByText("Pull-ups")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("adventure-step-0-active"));

    expect(db().startAdventureRun).not.toHaveBeenCalled();
    expect(await screen.findByText(/^Start anyway/)).toBeTruthy();
  });

  test("not begun, the card says its weeks and sessions, and the line under it not twice", async () => {
    const screen = await open();
    expect(await screen.findByTestId("adventure-card-headline")).toHaveTextContent("≈ 1");
    expect(screen.getByText("week")).toBeTruthy();
    expect(screen.getByText("2 sessions")).toBeTruthy();
    // The card's own line comes before the step rows'.
    expect(screen.getAllByTestId("adventure-card-meta")[0]).toHaveTextContent(/Pull-up bar/);
    expect(screen.queryByText(/≈ 1 week ·/)).toBeNull();
  });

  test("under way, the page opens on the next session, with the movement the hero swapped in", async () => {
    const step = { ...mockStep(1), stepIndex: 1 };
    db().listExercises?.mockResolvedValue([
      { id: 7, equipment: "pullup_bar", enName: "Pull-ups" },
      { id: 8, equipment: null, enName: "Table Row" },
    ]);
    db().getAdventureDetails?.mockResolvedValue({
      adventure: {
        kind: "boss",
        author: "Admin",
        enTitle: "The Highest Branch",
        enDescription: "",
      },
      steps: [
        mockStep(0),
        { ...step, questId: 200, quest: { ...step.quest, exercises: [{ id: 70, exerciseId: 7 }] } },
      ],
    });
    db().getActiveAdventureRun?.mockResolvedValue({
      run: { id: 1 },
      steps: [
        { id: 1, stepIndex: 0, status: "completed" },
        { id: 2, stepIndex: 1, questId: 200, status: "active" },
      ],
      activeStep: { id: 2, stepIndex: 1, questId: 200, status: "active" },
    });
    mockQuestConfig.mockImplementation(async (id) => (id === 200 ? { swaps: { 70: 8 } } : null));

    const screen = await open();
    expect((await screen.findByTestId("adventure-next-movements")).props.children).toBe(
      "Table Row",
    );
    expect(screen.getByLabelText("Session 2 of 2")).toBeTruthy();
    mockQuestConfig.mockImplementation(async () => null);

    // What it is for stays on the page once the road is under way.
    expect(screen.getByTestId("adventure-goal")).toHaveTextContent(
      "Work towards your first pull-up",
    );
    expect(screen.queryByTestId("adventure-done-today")).toBeNull();
  });

  test("a session done today: the page says so, and the next one stays open", async () => {
    db().getActiveAdventureRun?.mockResolvedValue({
      run: { id: 1 },
      steps: [
        { id: 1, stepIndex: 0, status: "completed", completedAt: new Date() },
        { id: 2, stepIndex: 1, questId: 101, status: "active", completedAt: null },
      ],
      activeStep: { id: 2, stepIndex: 1, questId: 101, status: "active" },
    });
    const screen = await open();
    expect(await screen.findByTestId("adventure-done-today")).toHaveTextContent(
      "Done for today. The next one waits for you tomorrow.",
    );
    expect(screen.getByTestId("adventure-start")).toBeEnabled();
  });

  test("a folded session says what it trains, to a screen reader too", async () => {
    db().listExercises?.mockResolvedValue([
      { id: 7, equipment: null, enName: "Pull-ups", muscles: ["back"] },
    ]);
    const step = mockStep(1);
    db().getAdventureDetails?.mockResolvedValue({
      adventure: { kind: "route", author: "hero", enTitle: "Tale", enDescription: "" },
      steps: [mockStep(0), { ...step, quest: { ...step.quest, exercises: [{ exerciseId: 7 }] } }],
    });
    const screen = await open();
    expect(await screen.findByTestId("adventure-step-1-works")).toHaveTextContent("Back");
    expect(screen.getByLabelText(/^Session 2: Step 1, Back/)).toBeTruthy();
    // No goal of the game's on an adventure the hero wrote: its title says it.
    expect(screen.queryByTestId("adventure-goal")).toBeNull();
  });

  test.each([[null], [["pullup_bar"]]])("owning %p, nothing is asked", async (owned) => {
    mockOwned = owned;
    const screen = await open();
    await fireEvent.press(await screen.findByTestId("adventure-start"));

    expect(db().startAdventureRun).toHaveBeenCalled();
  });
});

test("a finished adventure says what its last run changed, and stays quiet during a rematch", async () => {
  const db = require("@/db") as Record<string, jest.Mock>;
  mockParams = { id: "1" };
  const name = (enName: string) => ({ id: enName.length, enName });
  mockGains.mockResolvedValue({
    sessions: 12,
    gains: [
      { kind: "rung", from: name("Table Row"), to: name("Dead Hang") },
      {
        kind: "figure",
        exercise: name("Push-ups"),
        from: { type: "reps", value: 8 },
        to: { type: "reps", value: 11 },
      },
    ],
  });
  db.getFinishedRunCountsByAdventure?.mockResolvedValue(new Map([[1, 1]]));
  db.getActiveAdventureRun?.mockResolvedValue(null);
  const page = () =>
    render(
      <TamaguiProvider config={config} defaultTheme="dark">
        <AdventureDetailsScreen />
      </TamaguiProvider>,
    );

  const screen = await page();
  expect(await screen.findByText("12 sessions done")).toBeVisible();
  expect(screen.getByLabelText("At the start: Table Row. At the end: Dead Hang.")).toBeVisible();
  expect(screen.getByLabelText("Push-ups: 8 reps at the start, 11 reps at the end.")).toBeVisible();
  // Walked to the end: no step is waiting, and none is locked again.
  expect(screen.getByTestId("adventure-step-0-completed")).toBeTruthy();
  expect(screen.getByTestId("adventure-step-1-completed")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("adventure-choose-next"));
  expect(mockDismissTo).toHaveBeenLastCalledWith("/adventures");
  await screen.unmount();

  db.getActiveAdventureRun?.mockResolvedValue({ run: { id: 2 }, steps: [], activeStep: null });
  const again = await page();
  await again.findByTestId("adventure-leave");
  expect(again.queryByTestId("run-gains")).toBeNull();
  expect(again.queryByTestId("adventure-choose-next")).toBeNull();
});

// The page a hero lands on right after "I accept" (GoalView).
test("a goal's programme just accepted: start, the offer's words on the road, a way to change", async () => {
  const db = require("@/db") as Record<string, jest.Mock>;
  const named = (index: number, enTitle: string) => {
    const s = mockStep(index);
    return { ...s, quest: { ...s.quest, enTitle } };
  };
  db.getAdventureDetails?.mockResolvedValue({
    adventure: { kind: "route", author: "Admin", enTitle: "On One Hand", enDescription: "" },
    steps: [named(0, "The Clockmaker's Workshop"), named(1, "Behind the Clock Face")],
  });
  db.getFinishedRunCountsByAdventure?.mockResolvedValue(new Map());
  const activeStep = { id: 42, stepIndex: 0, questId: 100, status: "active" };
  db.getActiveAdventureRun?.mockResolvedValue({
    run: { id: 7, adventureId: 1, status: "active", difficultyOverride: null },
    steps: [activeStep, { id: 43, stepIndex: 1, questId: 101, status: "locked" }],
    activeStep,
  });
  try {
    const screen = await render(
      <TamaguiProvider config={config} defaultTheme="dark">
        <AdventureDetailsScreen />
      </TamaguiProvider>,
    );
    expect(await screen.findByText(/^Start the First Session/)).toBeTruthy();
    expect(screen.getByTestId("adventure-step-1-works")).toHaveTextContent("Strength");
    expect(screen.getByTestId("adventure-change-start")).toBeTruthy();
  } finally {
    db.getActiveAdventureRun?.mockResolvedValue(null);
  }
});
