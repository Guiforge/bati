import * as schema from "../db/schema";
import { clientMock, createTestDb } from "./helpers/testDb";

const { completedQuest } = schema;

describe("db/restSuggestions", () => {
  const t = createTestDb();

  beforeAll(() => {
    jest.resetModules();
    jest.doMock("../db/client", () => clientMock(t));
  });

  afterAll(() => {
    t.close();
  });

  beforeEach(() => {
    t.db.delete(completedQuest).run();
  });

  // Helper to add a session on a specific date
  async function addSessionOnDate(daysAgo: number): Promise<void> {
    const date = new Date();
    date.setDate(date.getDate() - daysAgo);
    // Midnight, never noon: the rule ignores anything after `now`, and "today at noon" is the
    // future for a run before 12:00, which failed every test that counts today.
    date.setHours(0, 0, 0, 0);

    await t.db.insert(completedQuest).values({
      questId: 1,
      performedAt: date,
      durationSeconds: 1800,
      userLevel: "medium",
      xpEarned: 100,
    });
  }

  test("returns shouldRest: false for empty database", async () => {
    const { getRestSuggestion } =
      require("../db/restSuggestions") as typeof import("../db/restSuggestions");
    const result = await getRestSuggestion();
    expect(result.shouldRest).toBe(false);
    expect(result.reason).toBe("none");
  });

  test("returns shouldRest: false for low activity", async () => {
    const { getRestSuggestion } =
      require("../db/restSuggestions") as typeof import("../db/restSuggestions");
    await addSessionOnDate(0); // Today
    await addSessionOnDate(2); // 2 days ago

    const result = await getRestSuggestion();
    expect(result.shouldRest).toBe(false);
  });

  test("suggests rest after 5 consecutive training days", async () => {
    const { getRestSuggestion } =
      require("../db/restSuggestions") as typeof import("../db/restSuggestions");
    // 5 consecutive days ending today
    await addSessionOnDate(0);
    await addSessionOnDate(1);
    await addSessionOnDate(2);
    await addSessionOnDate(3);
    await addSessionOnDate(4);

    const result = await getRestSuggestion();
    expect(result.shouldRest).toBe(true);
    expect(result.reason).toBe("consecutive_days");
    expect(result.daysInARow).toBe(5);
  });

  test("suggests rest for high volume (6+ sessions)", async () => {
    const { getRestSuggestion } =
      require("../db/restSuggestions") as typeof import("../db/restSuggestions");
    // 6 sessions scattered in last 7 days
    await addSessionOnDate(0);
    await addSessionOnDate(0); // Multiple same day
    await addSessionOnDate(1);
    await addSessionOnDate(2);
    await addSessionOnDate(4);
    await addSessionOnDate(6);

    const result = await getRestSuggestion();
    expect(result.shouldRest).toBe(true);
    expect(result.recentSessionCount).toBe(6);
  });

  test("suggests rest for very high volume (10+ sessions)", async () => {
    const { getRestSuggestion } =
      require("../db/restSuggestions") as typeof import("../db/restSuggestions");
    // 10 sessions in last 7 days
    for (let i = 0; i < 10; i++) {
      await addSessionOnDate(i % 7);
    }

    const result = await getRestSuggestion();
    expect(result.shouldRest).toBe(true);
    expect(result.reason).toBe("high_volume");
  });

  test("does not suggest rest for old consecutive days", async () => {
    const { getRestSuggestion } =
      require("../db/restSuggestions") as typeof import("../db/restSuggestions");
    // 5 consecutive days but ending 3 days ago (not connected to today/yesterday)
    await addSessionOnDate(3);
    await addSessionOnDate(4);
    await addSessionOnDate(5);
    await addSessionOnDate(6);
    await addSessionOnDate(7);

    const result = await getRestSuggestion();
    // Only 4 sessions are in the 7-day window (days 3-6)
    // They are not consecutive from today/yesterday, so consecutive check fails
    expect(result.daysInARow).toBe(0);
  });

  describe("deload", () => {
    /** Four sessions in the week that ended `weeksAgo` weeks ago. */
    async function heavyWeek(weeksAgo: number): Promise<void> {
      const base = weeksAgo * 7;
      // Offsets stay a day clear of the week's edge: sessions sit at midnight, so a late run on the
      // far side of a clock change measured the 6th as the 7th and moved it a week back.
      for (const offset of [1, 2, 3, 5]) await addSessionOnDate(base + offset);
    }

    test("four heavy weeks in a row earn an easier one", async () => {
      const { getRestSuggestion } =
        require("../db/restSuggestions") as typeof import("../db/restSuggestions");

      for (let week = 0; week < 4; week++) await heavyWeek(week);

      const result = await getRestSuggestion();
      expect(result.reason).toBe("deload");
      expect(result.shouldRest).toBe(true);
      expect(result.heavyWeeks).toBeGreaterThanOrEqual(4);
    });

    // Only bites under a zone that changes its clocks: the Paris run of the gate is what proves it.
    test("a late evening does not lose a week to the clock change behind it", () => {
      const { restSuggestionAt } =
        require("../db/restSuggestions") as typeof import("../db/restSuggestions");
      const now = new Date(2026, 10, 3, 23, 38);
      const sessions = [0, 1, 2, 3].flatMap((week) =>
        [1, 2, 4, 6].map((offset) => new Date(2026, 10, 3 - week * 7 - offset)),
      );

      expect(restSuggestionAt(sessions, now).heavyWeeks).toBe(4);
    });

    test("an easier week in the middle resets the count", async () => {
      const { getRestSuggestion } =
        require("../db/restSuggestions") as typeof import("../db/restSuggestions");

      await heavyWeek(0);
      await heavyWeek(1);
      // Week 2 was light — two sessions.
      await addSessionOnDate(2 * 7 + 1);
      await addSessionOnDate(2 * 7 + 3);
      await heavyWeek(3);

      expect((await getRestSuggestion()).reason).toBe("none");
    });

    test("the acute rules still win: a hard week is not a deload", async () => {
      const { getRestSuggestion } =
        require("../db/restSuggestions") as typeof import("../db/restSuggestions");

      // Six sessions in seven days, but a day off in the middle so the consecutive-days rule
      // stays quiet: the weekly-volume rule must still be the one that answers.
      for (const daysAgo of [0, 1, 2, 3, 5, 6]) await addSessionOnDate(daysAgo);

      expect((await getRestSuggestion()).reason).toBe("overtraining");
    });
  });
});
