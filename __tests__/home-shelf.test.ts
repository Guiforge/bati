import assert from "node:assert/strict";
import type { ShelfCandidate } from "@/db/homeShelf";
import { createTestDb, clientMock as mockClient } from "./helpers/testDb";

/**
 * The sessions Home lays beside the recommended one. One quest alone read as an order; a dozen
 * would be the gallery. What these hold: the shelf is short, it is varied, and it never offers the
 * recommended quest twice or a quest the hero cannot do.
 */

const mockDb = createTestDb();
jest.mock("@/db/client", () => mockClient(mockDb));
// Required, not imported: the import would open the database before `mockDb` exists.
const { homeShelf, pickShelf } = require("@/db/homeShelf") as typeof import("@/db/homeShelf");
const { mainBuilding } = require("@/db/village") as typeof import("@/db/village");
const { listOutings } = require("@/db/outings") as typeof import("@/db/outings");
afterAll(() => mockDb.close());

const quest = (id: number, over: Partial<ShelfCandidate> = {}): ShelfCandidate => ({
  id,
  type: "strength",
  seconds: 600 + id,
  lastDoneAt: null,
  favourite: false,
  goal: false,
  leap: false,
  ...over,
});

describe("pickShelf", () => {
  it("offers one session per type, the shortest first, when nothing was done yet", () => {
    const picked = pickShelf(
      [quest(1, { seconds: 900 }), quest(2, { seconds: 500 }), quest(3, { type: "metabolic" })],
      { exclude: null, last: null, day: 0 },
    );
    expect(picked).toEqual([
      { id: 2, why: null },
      { id: 3, why: null },
    ]);
  });

  it("never repeats the recommended session, not even as the last one done", () => {
    const picked = pickShelf([quest(1), quest(2, { type: "metabolic" })], {
      exclude: 1,
      last: 1,
      day: 0,
    });
    expect(picked.map((p) => p.id)).toEqual([2]);
  });

  it("puts the last session first, then the favourites, then the rest", () => {
    const picked = pickShelf(
      [quest(1), quest(2, { type: "metabolic", favourite: true }), quest(3, { lastDoneAt: 50 })],
      { exclude: null, last: 3, day: 0 },
    );
    expect(picked.slice(0, 2)).toEqual([
      { id: 3, why: "last" },
      { id: 2, why: "favourite" },
    ]);
  });

  it("within a type, offers what was done longest ago before what was done yesterday", () => {
    const picked = pickShelf([quest(1, { lastDoneAt: 200 }), quest(2, { lastDoneAt: 100 })], {
      exclude: null,
      last: null,
      day: 0,
    });
    expect(picked).toEqual([{ id: 2, why: null }]);
  });

  it("puts the sessions of the hero's goal first, two at most, and still holds something else", () => {
    const picked = pickShelf(
      [
        ...[1, 2, 3].map((id) => quest(id, { goal: true })),
        quest(4, { type: "metabolic", seconds: 100 }),
      ],
      { exclude: null, last: null, day: 0 },
    );
    expect(picked).toEqual([
      { id: 1, why: "goal" },
      { id: 2, why: "goal" },
      { id: 4, why: null },
    ]);
  });

  it("changes from one day to the next while nothing is done, and holds still within a day", () => {
    const all = [1, 2, 3, 4].map((id) => quest(id));
    const on = (day: number) => pickShelf(all, { exclude: null, last: null, day })[0]?.id;
    expect([0, 1, 2, 3].map(on)).toEqual([1, 2, 3, 1]);
    expect(on(1)).toBe(on(1));
  });

  it("offers a big step up only when nothing nearer is left", () => {
    const hard = quest(1, { seconds: 60, leap: true });
    const at = (list: ShelfCandidate[]) =>
      pickShelf(list, { exclude: null, last: null, day: 1 }).map((p) => p.id);
    expect(at([hard, quest(2)])).toEqual([2]);
    expect(at([hard])).toEqual([1]);
  });

  it("stops at four", () => {
    const many = Array.from({ length: 9 }, (_, i) => quest(i + 1, { favourite: true }));
    expect(pickShelf(many, { exclude: null, last: null, day: 0 })).toHaveLength(4);
  });
});

test("on the seeded catalogue, a new hero gets several sessions of different types, no outing", async () => {
  const shelf = await homeShelf(null);
  const outings = new Set((await listOutings()).map((o) => o.quest.id));

  expect(shelf.length).toBeGreaterThanOrEqual(2);
  expect(new Set(shelf.map((s) => s.quest.archetype)).size).toBe(shelf.length);
  expect(shelf.some((s) => outings.has(s.quest.id))).toBe(false);
  for (const s of shelf) expect(s.seconds).toBeGreaterThan(0);
});

test("an oath on a movement brings its own sessions to the shelf, and none without one", async () => {
  const { swearOath } = require("@/db/oaths") as typeof import("@/db/oaths");
  const { getChainTo, listExercises } =
    require("@/db/exercises") as typeof import("@/db/exercises");
  expect((await homeShelf(null)).some((s) => s.why === "goal")).toBe(false);

  const pushUps = (await listExercises()).find((e) => e.enName === "Push-ups");
  assert(pushUps);
  await swearOath({ metric: "exercise_pr", exerciseId: pushUps.id, target: 30 });
  const goals = (await homeShelf(null)).filter((s) => s.why === "goal");
  const rungs = new Set((await getChainTo(pushUps.id))?.rungs.map((r) => r.exercise.id));
  expect(goals.length).toBeGreaterThan(0);
  for (const { quest: q } of goals) {
    expect(q.exercises.some((e) => rungs.has(e.exerciseId))).toBe(true);
  }
});

test("a card names the building most of its movements feed, the first on a tie, none without a muscle", () => {
  const m = (...muscles: ("chest" | "legs" | "abs")[]) => ({ muscles });
  expect(mainBuilding([m("legs"), m("chest", "abs"), m("chest")])).toBe("forge");
  expect(mainBuilding([m("legs"), m("chest")])).toBe("farm");
  expect(mainBuilding([m()])).toBeNull();
});
