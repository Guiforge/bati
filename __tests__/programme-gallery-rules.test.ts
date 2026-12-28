import type { TFunction } from "i18next";
import {
  gallerySections,
  groupSeries,
  newHeadline,
  posterWords,
} from "@/components/adventures/galleryRules";
import { compactCreate, posterTextOnArt, stacksRow } from "@/constants/adventureShelves";
import { galleryColumns } from "@/constants/questFilters";
import type { Adventure } from "@/db";
import { USER_QUEST_AUTHOR } from "@/db/quests";

// The rules of the two galleries: which adventure takes the big card, what it says, what "Finished"
// shows, and when two tiles or words on a painting no longer fit.

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));

const adventure = (id: number, enTitle: string, over: Partial<Adventure> = {}) =>
  ({ id, enTitle, author: "Admin", kit: [], isActive: 1, stepsCount: 12, ...over }) as Adventure;

const nail = adventure(1, "The Last Nail");
const branch = adventure(2, "The Highest Branch", { kit: ["pullup_bar"] });
const stubborn = adventure(3, "More Stubborn Than Steel");
const golem = adventure(4, "The Golem", { stepsCount: 2 });
const all = [branch, golem, stubborn, nail];
const chapters = [{ adventure: stubborn, after: nail, number: 2 }];

const sections = (over: Partial<Parameters<typeof gallerySections>[0]> = {}) =>
  gallerySections({
    adventures: all,
    runningIds: new Set(),
    newestRun: null,
    finishedCounts: new Map(),
    chapters,
    picked: null,
    ...over,
  });
const ids = (s: ReturnType<typeof sections>) =>
  s.sections.map((part) => [part.id, part.list.map((a) => a.id)]);

describe("the big card", () => {
  test("a new hero is offered the programme that needs nothing, its second chapter next", () => {
    const s = sections();
    expect(s.featured).toBe(nail);
    expect(s.newcomer).toBe(true);
    expect(s.following).toBe(stubborn);
    // The programmes before the short ones, and nothing is listed twice.
    expect(ids(s)).toEqual([
      ["programmes", [2]],
      ["short", [4]],
    ]);
  });

  test("the run under way takes it, the newest of two, and the other becomes a row", () => {
    const s = sections({ runningIds: new Set([1, 2]), newestRun: 2 });
    expect(s.featured).toBe(branch);
    expect(s.newcomer).toBe(false);
    expect(ids(s)).toEqual([
      ["active", [1]],
      ["programmes", [3]],
      ["short", [4]],
    ]);
  });

  test("a goal never hides what is under way", () => {
    const s = sections({ runningIds: new Set([4]), newestRun: 4, picked: "strength" });
    expect(s.featured).toBe(golem);
  });

  test("a hero with a finished one and no run is offered nothing", () => {
    expect(sections({ finishedCounts: new Map([[4, 1]]) }).featured).toBeUndefined();
  });
});

test("Finished shows the finished ones alone, even over a run", () => {
  const s = sections({
    picked: "done",
    finishedCounts: new Map([[4, 2]]),
    runningIds: new Set([1]),
    newestRun: 1,
  });
  expect(s.featured).toBeUndefined();
  expect(ids(s)).toEqual([["past", [4]]]);
  expect(s.soon).toBe(false);
});

describe("Finished", () => {
  const own = adventure(9, "Mine", { author: "user" as Adventure["author"] });
  const mine = (over: Partial<Parameters<typeof gallerySections>[0]>) =>
    sections({ adventures: [...all, { ...own, author: USER_QUEST_AUTHOR }], ...over });

  test("a hero's own finished adventure is listed there, once", () => {
    const done = new Map([[9, 1]]);
    expect(ids(mine({ finishedCounts: done, picked: "done" }))).toEqual([["past", [9]]]);
    expect(ids(mine({ finishedCounts: done })).filter(([id]) => id === "yours")).toEqual([]);
  });

  test("the only finished one being replayed: no chip", () => {
    expect(sections({ finishedCounts: new Map([[1, 1]]), runningIds: new Set([1]) }).hasDone).toBe(
      false,
    );
  });

  test("a finished next chapter is not announced again", () => {
    const s = sections({ finishedCounts: new Map([[3, 1]]), runningIds: new Set([1]) });
    expect(s.following).toBeUndefined();
  });
});

test("Finished picked, then the only finished one replayed: back to All, not an empty screen", () => {
  const s = sections({
    finishedCounts: new Map([[1, 1]]),
    runningIds: new Set([1]),
    picked: "done",
  });
  expect(s.picked).toBeNull();
  expect(s.featured).toBe(nail);
});

test("the chapters of a series share a card, a lone chapter keeps its row", () => {
  const groups = (list: Adventure[]) => groupSeries(list, chapters).map((g) => g.map((a) => a.id));
  expect(groups([nail, stubborn, branch])).toEqual([[1, 3], [2]]);
  expect(groups([stubborn, branch])).toEqual([[3], [2]]);
});

test("a road not begun: the figure, its unit beside it, the sessions under", () => {
  const t = ((key: string, o: { count: number }) => `${key}:${o.count}`) as unknown as TFunction;
  expect(newHeadline(t, 12, null)).toEqual({
    headline: "≈ 4",
    unit: "adventures.unit_weeks:4",
    subline: "adventures.steps:12",
  });
});

test.each([
  [360, 1, false],
  [320, 1, true],
  [360, 1.2, true],
])("a row at %i dp, font %f: stacked %s", (width, fontScale, stacked) => {
  expect(stacksRow(width, fontScale)).toBe(stacked);
});

test.each([
  [360, 1, false],
  [411, 1, false],
  [320, 1, true],
  [320, 1.3, true],
])("Create at %i dp, font %f: icon alone %s", (width, fontScale, alone) => {
  expect(compactCreate(width, fontScale)).toBe(alone);
});

describe("what the card says", () => {
  const session = { run: {}, doneToday: false, index: 4, done: 4, total: 12 };

  test("under way: the session to play", () => {
    expect(posterWords(session)).toEqual({ kind: "running", session: 5, total: 12 });
  });

  test("today's session done: what is walked, not what is next", () => {
    expect(posterWords({ ...session, done: 5, index: 5, doneToday: true })).toEqual({
      kind: "doneToday",
      done: 5,
      total: 12,
    });
  });

  test("not begun: its length", () => {
    expect(posterWords({ ...session, run: null, done: 0, index: 0 })).toEqual({ kind: "new" });
  });
});

test.each([
  [360, 1, 2],
  [360, 1.3, 2],
  [320, 1, 2],
  [320, 1.3, 1],
  [360, 2, 1],
])("%i dp at font %f: %i columns", (width, fontScale, columns) => {
  expect(galleryColumns(width, fontScale)).toBe(columns);
});

test.each([
  ["The Last Nail", 360, 1, true],
  ["The Last Nail", 320, 1, false],
  ["The Last Nail", 360, 1.3, false],
  ["The Evening Lanterns", 400, 1, false],
])("words on %s at %i dp, font %f: %s", (title, width, fontScale, onArt) => {
  expect(posterTextOnArt(title, width, fontScale)).toBe(onArt);
});
