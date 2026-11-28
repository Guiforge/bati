/**
 * @jest-environment node
 */
import { clientMock, createTestDb } from "./helpers/testDb";

let t: ReturnType<typeof createTestDb>;

beforeEach(() => {
  jest.resetModules();
  t = createTestDb();
  jest.doMock("../db/client", () => clientMock(t));
});
afterEach(() => t.close());

const first = () =>
  (require("../db/completed") as typeof import("../db/completed")).getFirstSession();

function add(uuid: string, at: number, outing: string | null = null, moving: number | null = null) {
  t.sqlite
    .prepare(
      `INSERT INTO completed_sessions (uuid, userLevel, xpEarned, performedAt, outing, movingSeconds, durationSeconds)
       VALUES (?, 'medium', 10, ?, ?, ?, ?)`,
    )
    .run(uuid, at, outing, moving, moving);
}

describe("getFirstSession, the row the village seed is drawn from", () => {
  test("the earliest performedAt wins whatever the insertion order", async () => {
    add("m", 2000);
    add("z", 1000);
    add("a", 3000);
    expect(await first()).toEqual({ uuid: "z", performedAt: new Date(1000 * 1000) });
  });

  test("equal performedAt tie-breaks on the smaller uuid", async () => {
    add("z", 1000);
    add("m", 1000);
    expect(await first()).toEqual({ uuid: "m", performedAt: new Date(1000 * 1000) });
  });

  test("a short outing earlier than the rest is not a session and is ignored", async () => {
    add("a-short", 500, "run", 9 * 60);
    add("z-real", 1000);
    expect(await first()).toEqual({ uuid: "z-real", performedAt: new Date(1000 * 1000) });
  });

  test("an empty journal gives null", async () => {
    expect(await first()).toBeNull();
  });
});
