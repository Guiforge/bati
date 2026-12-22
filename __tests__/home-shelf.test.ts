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
  ...over,
});

describe("pickShelf", () => {
  it("offers one session per type, the shortest first, when nothing was done yet", () => {
    const picked = pickShelf(
      [quest(1, { seconds: 900 }), quest(2, { seconds: 500 }), quest(3, { type: "metabolic" })],
      { exclude: null, last: null },
    );
    expect(picked).toEqual([
      { id: 2, why: null },
      { id: 3, why: null },
    ]);
  });

  it("never repeats the recommended session, not even as the last one done", () => {
    const picked = pickShelf([quest(1), quest(2, { type: "metabolic" })], { exclude: 1, last: 1 });
    expect(picked.map((p) => p.id)).toEqual([2]);
  });

  it("puts the last session first, then the favourites, then the rest", () => {
    const picked = pickShelf(
      [quest(1), quest(2, { type: "metabolic", favourite: true }), quest(3, { lastDoneAt: 50 })],
      { exclude: null, last: 3 },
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
    });
    expect(picked).toEqual([{ id: 2, why: null }]);
  });

  it("stops at four", () => {
    const many = Array.from({ length: 9 }, (_, i) => quest(i + 1, { favourite: true }));
    expect(pickShelf(many, { exclude: null, last: null })).toHaveLength(4);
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

test("a card names the building most of its movements feed, the first on a tie, none without a muscle", () => {
  const m = (...muscles: ("chest" | "legs" | "abs")[]) => ({ muscles });
  expect(mainBuilding([m("legs"), m("chest", "abs"), m("chest")])).toBe("forge");
  expect(mainBuilding([m("legs"), m("chest")])).toBe("farm");
  expect(mainBuilding([m()])).toBeNull();
});
