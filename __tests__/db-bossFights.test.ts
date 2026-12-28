import { clientMock, createTestDb } from "./helpers/testDb";

describe("db/bossFights", () => {
  const t = createTestDb();

  // Fixture ids well above the seeded range, so cleanup can target them.
  const BOSS_WITH_HP = 900; // bossTotalHp set explicitly
  const BOSS_DERIVED_HP = 901; // bossTotalHp null -> computed from its steps
  const BOSS_NO_STEPS = 902; // bossTotalHp null, no steps -> default
  const ROUTE_ADVENTURE = 903; // kind = "route"

  beforeAll(() => {
    jest.resetModules();
    jest.doMock("../db/client", () => clientMock(t));
  });

  afterAll(() => {
    t.close();
  });

  beforeEach(() => {
    t.sqlite.exec("DELETE FROM boss_damage_log");
    t.sqlite.exec("DELETE FROM boss_fights");
    t.sqlite.exec("DELETE FROM adventure_steps WHERE adventureId >= 900");
    t.sqlite.exec("DELETE FROM adventures WHERE id >= 900");

    // A boss with a declared HP pool and a weakness/resistance pair.
    t.sqlite
      .prepare(
        `INSERT INTO adventures (id, questId, kind, enTitle, bossTotalHp, bossWeaknessMuscle, bossResistanceMuscle, imagePath)
         VALUES (?, 1, 'boss', 'Boss ' || ?, 100, 'chest', 'back', 'assets/boss.jpg')`,
      )
      .run(BOSS_WITH_HP, BOSS_WITH_HP);

    // No declared HP: the pool is derived from the steps' exercise targets.
    // Quest 1 appears twice on purpose — a repeated step must count twice.
    t.sqlite
      .prepare(
        `INSERT INTO adventures (id, questId, kind, enTitle, imagePath) VALUES (?, 1, 'boss', 'Boss ' || ?, NULL)`,
      )
      .run(BOSS_DERIVED_HP, BOSS_DERIVED_HP);
    t.sqlite
      .prepare(
        `INSERT INTO adventure_steps (adventureId, stepIndex, questId) VALUES (?, 0, 1), (?, 1, 1)`,
      )
      .run(BOSS_DERIVED_HP, BOSS_DERIVED_HP);

    t.sqlite
      .prepare(
        `INSERT INTO adventures (id, questId, kind, enTitle) VALUES (?, 1, 'boss', 'Boss ' || ?)`,
      )
      .run(BOSS_NO_STEPS, BOSS_NO_STEPS);

    t.sqlite
      .prepare(
        `INSERT INTO adventures (id, questId, kind, enTitle) VALUES (?, 1, 'route', 'Route ' || ?)`,
      )
      .run(ROUTE_ADVENTURE, ROUTE_ADVENTURE);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  function boss() {
    return require("../db/bossFights") as typeof import("../db/bossFights");
  }

  /**
   * One step's worth of the fallback HP pool, in the same unit as calculateBossHp: seconds
   * count as rep-equivalents (3 s = 1 rep, as computeDamage treats them) and every round counts.
   */
  function questStepDamage(questId: number): number {
    const row = t.sqlite
      .prepare(
        `SELECT coalesce(sum(
            CASE qe.targetType
              WHEN 'time' THEN max(1, round(qe.targetMax / 3.0))
              ELSE qe.targetMax
            END
          ), 0) * q.rounds AS total
         FROM quest_exercises qe
         JOIN quests q ON q.id = qe.questId
         WHERE qe.questId = ?`,
      )
      .get(questId) as { total: number };
    return row.total;
  }

  /** Crit odds are 15 % at most; roll above it so damage numbers are exact. */
  function noCrits() {
    jest.spyOn(Math, "random").mockReturnValue(0.99);
  }

  const hit = (damage: number, exerciseId = 1) => ({
    roundIndex: 0,
    exerciseId,
    damage,
    isCritical: false,
    muscle: null,
    style: "strength" as const,
  });

  /**
   * `bossDamageLog.completedSessionId` is a real foreign key, so the attribution can only be
   * written against a session that exists. In the app that is guaranteed: the hits are
   * committed just after `createCompletedSession` returns its id, so the fixture mirrors it.
   */
  const seedSession = (id: number) => {
    t.sqlite
      .prepare("INSERT OR IGNORE INTO completed_sessions (id, performedAt) VALUES (?, ?)")
      .run(id, Math.floor(Date.now() / 1000));
    return id;
  };

  /** The journal, read straight from the table. */
  const log = (bossFightId: number) =>
    t.sqlite
      .prepare(
        "SELECT damageDealt, isCritical, completedSessionId, muscle FROM boss_damage_log WHERE bossFightId = ? ORDER BY id",
      )
      .all(bossFightId) as {
      damageDealt: number;
      isCritical: number;
      completedSessionId: number | null;
      muscle: string | null;
    }[];

  test("creating a fight twice returns the same one, not a second", async () => {
    noCrits();
    const b = boss();

    const first = await b.getOrCreateBossFight(BOSS_WITH_HP, "medium");
    const second = await b.getOrCreateBossFight(BOSS_WITH_HP, "medium");

    expect(first?.id).toBe(second?.id);
    expect(first?.totalHp).toBe(100);
    expect(first?.currentHp).toBe(100);
    expect(first?.weaknessMuscle).toBe("chest");
    expect(await b.getBossFightByAdventure(BOSS_WITH_HP)).toMatchObject({ id: first?.id });
  });

  test("the three builders carry the hero boss's name, lines, weakness and monster, and an edit is seen on the next read", async () => {
    noCrits();
    const b = boss();
    const lines = '{"idle":["Again."],"crit":[],"enrage":["Enough."]}';
    t.sqlite
      .prepare(
        `INSERT INTO hero_bosses (uuid, name, monster, weaknessMuscle, resistanceMuscle, linesJson)
         VALUES ('0192b000-0000-7000-8000-00000000000b', 'Nightcoil', 'assets/images/bosses/shadow_serpent.jpg', 'legs', NULL, ?)`,
      )
      .run(lines);
    t.sqlite
      .prepare(
        "UPDATE adventures SET heroBossUuid = '0192b000-0000-7000-8000-00000000000b' WHERE id = ?",
      )
      .run(BOSS_WITH_HP);
    const expected = {
      bossName: "Nightcoil",
      weaknessMuscle: "legs",
      resistanceMuscle: null,
      imagePath: "assets/images/bosses/shadow_serpent.jpg",
      bossLines: { intro: [], idle: ["Again."], crit: [], enrage: ["Enough."], defeat: [] },
    };

    // New fight.
    expect(await b.getOrCreateBossFight(BOSS_WITH_HP, "medium")).toMatchObject(expected);
    // Existing fight.
    expect(await b.getOrCreateBossFight(BOSS_WITH_HP, "medium")).toMatchObject(expected);
    // Read without creating.
    expect(await b.getBossFightByAdventure(BOSS_WITH_HP)).toMatchObject(expected);

    // The words are the boss's, not the fight row's: an edit applies on the next session.
    t.sqlite
      .prepare(
        "UPDATE hero_bosses SET name = 'Nightcoil II', linesJson = NULL, weaknessMuscle = NULL WHERE uuid = '0192b000-0000-7000-8000-00000000000b'",
      )
      .run();
    expect(await b.getOrCreateBossFight(BOSS_WITH_HP, "medium")).toMatchObject({
      bossName: "Nightcoil II",
      weaknessMuscle: null,
      bossLines: { intro: [], idle: [], crit: [], enrage: [], defeat: [] },
    });

    // A boss deleted under the adventure (a sync) leaves the painted one it was.
    t.sqlite.prepare("DELETE FROM hero_bosses").run();
    expect(await b.getOrCreateBossFight(BOSS_WITH_HP, "medium")).toMatchObject({
      bossName: null,
      weaknessMuscle: "chest",
    });
    t.sqlite.prepare("UPDATE adventures SET heroBossUuid = NULL WHERE id = ?").run(BOSS_WITH_HP);
  });

  test("a game boss has no name of its own and no lines", async () => {
    noCrits();
    const fight = await boss().getOrCreateBossFight(BOSS_DERIVED_HP, "medium");
    expect(fight?.bossName).toBeNull();
    expect(fight?.bossLines).toEqual({ intro: [], idle: [], crit: [], enrage: [], defeat: [] });
  });

  test("a fight in progress is re-read at its current HP, not its total", async () => {
    noCrits();
    const b = boss();

    const fight = await b.getOrCreateBossFight(BOSS_WITH_HP, "medium");
    if (!fight) throw new Error("Expected a boss fight");
    await b.persistSessionDamage(fight.id, [hit(30)], seedSession(60));

    // Both read paths must agree — getOrCreate is the one the session uses on resume.
    expect((await b.getOrCreateBossFight(BOSS_WITH_HP, "medium"))?.currentHp).toBe(70);
    expect((await b.getBossFightByAdventure(BOSS_WITH_HP))?.currentHp).toBe(70);
  });

  test("only boss adventures get a fight; unknown ids get nothing", async () => {
    const b = boss();

    expect(await b.getOrCreateBossFight(ROUTE_ADVENTURE, "medium")).toBeNull();
    expect(await b.getOrCreateBossFight(999_999, "medium")).toBeNull();
    expect(await b.getBossFightByAdventure(999_999)).toBeNull();
  });

  test("HP is derived from the step targets, counting a repeated quest twice", async () => {
    const b = boss();

    const perStep = questStepDamage(1);
    expect(perStep).toBeGreaterThan(0);

    // Two steps of the same quest, scaled by the expected crit rate (30 % chance of double).
    const fight = await b.getOrCreateBossFight(BOSS_DERIVED_HP, "medium");
    expect(fight?.totalHp).toBe(Math.max(50, Math.round(perStep * 2 * b.CAMPAIGN_HP_FRACTION)));
  });

  test("the HP pool scales with the difficulty the run was started at", async () => {
    const b = boss();

    // Targets are scaled 0.75 / 1.0 / 1.25 by USER_LEVEL_MULTIPLIER and damage is the work you
    // did, so a pool tuned at one level is the wrong fight at the other two: on easy the campaign
    // used to run out of steps before the boss ran out of HP.
    expect((await b.getOrCreateBossFight(BOSS_WITH_HP, "easy"))?.totalHp).toBe(75);
    expect((await b.getOrCreateBossFight(BOSS_WITH_HP, "easy"))?.currentHp).toBe(75);
  });

  test("a boss with no steps falls back to the default pool", async () => {
    const b = boss();
    expect((await b.getOrCreateBossFight(BOSS_NO_STEPS, "medium"))?.totalHp).toBe(100);
  });

  test("a missing cover resolves to the placeholder, never null", async () => {
    const b = boss();
    expect((await b.getOrCreateBossFight(BOSS_NO_STEPS, "medium"))?.imagePath).toBe(
      "assets/placeholder.jpg",
    );
    expect((await b.getBossFightByAdventure(BOSS_NO_STEPS))?.imagePath).toBe(
      "assets/placeholder.jpg",
    );
  });

  test("damage lowers HP and appends one history entry per hit", async () => {
    noCrits();
    const b = boss();

    const fight = await b.getOrCreateBossFight(BOSS_WITH_HP, "medium");
    if (!fight) throw new Error("Expected a boss fight");

    const first = b.computeDamage(fight, {
      resultValue: 20,
      targetValue: 25,
      style: "strength",
    });
    expect(first).toMatchObject({ damage: 20, newHp: 80, defeated: false, isCritical: false });

    await b.persistSessionDamage(fight.id, [hit(20), hit(5)], seedSession(61));

    expect((await b.getBossFightByAdventure(BOSS_WITH_HP))?.currentHp).toBe(75);
    const history = log(fight.id);
    expect(history.map((h) => h.damageDealt)).toEqual([20, 5]);
    expect(history.every((h) => h.isCritical === 0)).toBe(true);
  });

  test("weakness multiplies damage, resistance halves it, and a hit is never free", async () => {
    noCrits();
    const b = boss();

    const fight = await b.getOrCreateBossFight(BOSS_WITH_HP, "medium");
    if (!fight) throw new Error("Expected a boss fight");

    const strike = (resultValue: number, muscle: "chest" | "back") =>
      b.computeDamage(fight, {
        style: "strength",
        resultValue,
        targetValue: 25,
        muscles: [muscle],
      });

    expect(strike(10, "chest")).toMatchObject({
      damage: 15,
      weaknessBonus: true,
      resistancePenalty: false,
    });
    expect(strike(10, "back")).toMatchObject({
      damage: 5,
      weaknessBonus: false,
      resistancePenalty: true,
    });

    // 1 rep into a resistance rounds to 0 — the floor keeps the hit meaningful.
    expect(strike(1, "back").damage).toBe(1);
  });

  // Every muscle of the movement counts, in the order the join returns them (alphabetical): only
  // the first used to be read, so push-ups never hit a chest weakness.
  test.each([
    ["push-ups, weak to chest", "chest", null, ["arms", "chest", "shoulder"], 15],
    ["push-ups, resisting chest", null, "chest", ["arms", "chest", "shoulder"], 5],
    ["push-ups, resisting shoulder", null, "shoulder", ["arms", "chest", "shoulder"], 5],
    ["pull-ups, weak to back", "back", "arms", ["arms", "back"], 15],
    ["both touched, the bonus only", "shoulder", "arms", ["arms", "chest", "shoulder"], 15],
    ["nothing matches", "legs", "abs", ["arms", "chest"], 10],
    ["no muscle at all", "chest", "back", [], 10],
  ] as const)("%s", (_, weaknessMuscle, resistanceMuscle, muscles, damage) => {
    jest.spyOn(Math, "random").mockReturnValue(0.99);
    const fight = { currentHp: 100, weaknessMuscle, resistanceMuscle, defeatedAt: null };

    expect(
      boss().computeDamage(fight, {
        resultValue: 10,
        targetValue: 10,
        style: "strength",
        muscles,
      }).damage,
    ).toBe(damage);
  });

  /**
   * Crit is the one thing the session screen lets the hero decide, so it has to be earned. Meeting
   * the target is not a decision — `adjustedReps` starts there and a time result reaches it.
   */
  /**
   * The one place the two currencies could still convert. Base damage for an outing is zero by
   * construction, `Math.max(1, damage)` raised it back to one, and `calculateBossHp` prices an
   * expedition slot at zero — so a boss met with a thirty-second walk lost HP nobody had paid
   * for. Small in points, and exactly the leak the whole style column exists to close.
   */
  test("an outing strikes nothing, floor included, and a crit does not change that", async () => {
    jest.spyOn(Math, "random").mockReturnValue(0);
    const b = boss();

    const fight = await b.getOrCreateBossFight(BOSS_WITH_HP, "medium");
    if (!fight) throw new Error("Expected a boss fight");

    const walk = b.computeDamage(fight, {
      resultValue: 1800,
      targetValue: 900,
      targetType: "time",
      style: "expedition",
    });

    expect(walk.damage).toBe(0);
    expect(walk.newHp).toBe(fight.currentHp);
  });

  // A per-side set logs one side and lands both (0068).
  test("a per-side set hits for both sides", async () => {
    jest.spyOn(Math, "random").mockReturnValue(0.99);
    const b = boss();
    const fight = await b.getOrCreateBossFight(BOSS_WITH_HP, "medium");
    if (!fight) throw new Error("Expected a boss fight");

    const hit = (perSide: boolean) =>
      b.computeDamage(fight, { resultValue: 12, targetValue: 12, style: "strength", perSide })
        .damage;
    expect(hit(true)).toBe(hit(false) * 2);
  });

  test("only exceeding the target can crit, and by more than you exceed it", async () => {
    jest.spyOn(Math, "random").mockReturnValue(0.1);
    const b = boss();

    const fight = await b.getOrCreateBossFight(BOSS_WITH_HP, "medium");
    if (!fight) throw new Error("Expected a boss fight");

    const roll = (resultValue: number, targetValue: number) =>
      b.computeDamage(fight, { resultValue, targetValue, style: "strength" });

    // Short of the target, and exactly on it: no crit roll, even on a lucky number.
    expect(roll(9, 10).isCritical).toBe(false);
    expect(roll(10, 10).isCritical).toBe(false);

    // One rep over twelve is 15 % odds, which 0.1 clears. Double damage.
    expect(roll(13, 12)).toMatchObject({ isCritical: true, damage: 26 });

    // Two reps is no better: at 0.2 neither crits.
    jest.spyOn(Math, "random").mockReturnValue(0.2);
    expect(roll(13, 12).isCritical).toBe(false);
    expect(roll(14, 12).isCritical).toBe(false);

    // ...and never beyond the ceiling, however heroic the set.
    jest.spyOn(Math, "random").mockReturnValue(b.CRIT_CHANCE_ONE_REP);
    expect(roll(500, 12).isCritical).toBe(false);
  });

  // The rule the fight states under the counter, figure for figure. It used to scale with the
  // overshoot, which paid for the grinding reps the safety page says to leave in reserve, made
  // the easy level the one that critted, and on a target lowered to 1 made two reps a sure thing.
  test("crit odds are one rep and no more, the same at every target, and never on a hold", () => {
    const b = boss();

    expect(b.critChance(12, 12)).toBe(0);
    expect(b.critChance(13, 12)).toBe(0.15);
    expect(b.critChance(14, 12)).toBe(0.15);
    expect(b.critChance(17, 12)).toBe(0.15);
    expect(b.critChance(22, 20)).toBe(0.15);
    expect(b.critChance(7, 5)).toBe(0.15);

    expect(b.critChance(90, 30, "time")).toBe(0);
  });

  test("the boss counts two reps past the prescribed target and stops, a hold stops at it", async () => {
    jest.spyOn(Math, "random").mockReturnValue(0.99);
    const b = boss();
    const fight = await b.getOrCreateBossFight(BOSS_WITH_HP, "medium");
    if (!fight) throw new Error("Expected a boss fight");

    const reps = (resultValue: number, targetValue: number, prescribedValue?: number) =>
      b.computeDamage(fight, { resultValue, targetValue, prescribedValue, style: "strength" })
        .damage;

    expect(reps(30, 12)).toBe(14);
    // A stepper raised to 100 does not lift the cap, and one lowered to 1 does not open it.
    expect(reps(30, 100, 12)).toBe(14);
    expect(reps(2, 1, 12)).toBe(2);

    const hold = (seconds: number) =>
      b.computeDamage(fight, {
        resultValue: seconds,
        targetValue: 30,
        targetType: "time",
        style: "strength",
      }).damage;
    expect(hold(362)).toBe(hold(30));
  });

  test("a target lowered to 1 buys no crit: two reps of a prescribed twelve", async () => {
    jest.spyOn(Math, "random").mockReturnValue(0);
    const b = boss();
    const fight = await b.getOrCreateBossFight(BOSS_WITH_HP, "medium");
    if (!fight) throw new Error("Expected a boss fight");

    const hit = b.computeDamage(fight, {
      resultValue: 2,
      targetValue: 1,
      prescribedValue: 12,
      style: "strength",
    });
    expect(hit.isCritical).toBe(false);
  });

  test("a crit is written to the log as one", async () => {
    jest.spyOn(Math, "random").mockReturnValue(0.1);
    const b = boss();

    const fight = await b.getOrCreateBossFight(BOSS_WITH_HP, "medium");
    if (!fight) throw new Error("Expected a boss fight");

    const crit = b.computeDamage(fight, {
      resultValue: 13,
      targetValue: 12,
      style: "strength",
    });
    expect(crit).toMatchObject({ isCritical: true, damage: 26 });

    await b.persistSessionDamage(
      fight.id,
      [{ ...hit(crit.damage), isCritical: crit.isCritical }],
      seedSession(62),
    );
    expect(log(fight.id).at(-1)?.isCritical).toBe(1);
  });

  test("a boss already dead takes no damage from a computed hit", async () => {
    noCrits();
    const b = boss();

    const fight = await b.getOrCreateBossFight(BOSS_WITH_HP, "medium");
    if (!fight) throw new Error("Expected a boss fight");

    const afterDeath = b.computeDamage(
      { ...fight, currentHp: 0, defeatedAt: new Date() },
      { resultValue: 50, targetValue: 25, style: "strength" },
    );
    expect(afterDeath).toMatchObject({ damage: 0, defeated: true, newHp: 0 });
  });

  test("resetting revives the boss at the tier the rematch has earned", async () => {
    noCrits();
    const b = boss();

    const fight = await b.getOrCreateBossFight(BOSS_WITH_HP, "medium");
    if (!fight) throw new Error("Expected a boss fight");
    await b.persistSessionDamage(fight.id, [hit(500)], seedSession(63));

    // First rematch: the pool is re-derived from the adventure and grows by the tier multiplier.
    await b.resetBossFight(fight.id, { userLevel: "medium", tier: 1 });

    const revived = await b.getBossFightByAdventure(BOSS_WITH_HP);
    expect(revived?.totalHp).toBe(Math.round(100 * b.tierHpMultiplier(1)));
    expect(revived?.currentHp).toBe(revived?.totalHp);
    expect(revived?.defeatedAt).toBeNull();
    // The log is the fight's history, not its state — a reset keeps it.
    expect(log(fight.id)).toHaveLength(1);
  });

  test("the tier multiplier grows by a quarter per defeat and stops at double", () => {
    const b = boss();
    expect(b.tierHpMultiplier(0)).toBe(1);
    expect(b.tierHpMultiplier(1)).toBe(1.25);
    expect(b.tierHpMultiplier(4)).toBe(2);
    expect(b.tierHpMultiplier(9)).toBe(2);
    expect(b.tierHpMultiplier(-1)).toBe(1);
  });

  /**
   * The final blow: the campaign's last step just completed, so the boss falls. This is what
   * makes "guaranteed kill" structural — the pacing decides whether the hero manages it early,
   * never whether it happens.
   */
  test("the final blow fells a live boss and logs the remainder as one attributed hit", async () => {
    noCrits();
    const b = boss();

    const fight = await b.getOrCreateBossFight(BOSS_WITH_HP, "medium");
    if (!fight) throw new Error("Expected a boss fight");
    await b.persistSessionDamage(fight.id, [hit(30)], seedSession(89));

    seedSession(90);
    await expect(b.finishBossFight(fight.id, 90)).resolves.toBe(true);

    const dead = await b.getBossFightByAdventure(BOSS_WITH_HP);
    expect(dead?.currentHp).toBe(0);
    expect(dead?.defeatedAt).toBeInstanceOf(Date);

    // The log's sum still equals the pool: 30 dealt, 70 as the blow that ended it.
    const history = log(fight.id);
    expect(history.reduce((sum, e) => sum + e.damageDealt, 0)).toBe(100);
    expect(history.at(-1)).toMatchObject({ damageDealt: 70, completedSessionId: 90 });

    // The pacing already did the job → nothing to fell, and the caller is told so.
    await expect(b.finishBossFight(fight.id, 90)).resolves.toBe(false);
    expect(log(fight.id)).toHaveLength(2);
  });

  test("the tier is the adventure's finished-run count, and shiny never rolls on the read path", async () => {
    const b = boss();
    // Shiny would roll true at 0.01 — the read path must not roll at all.
    jest.spyOn(Math, "random").mockReturnValue(0.01);

    expect((await b.getOrCreateBossFight(BOSS_WITH_HP, "medium"))?.tier).toBe(0);
    expect((await b.getOrCreateBossFight(BOSS_WITH_HP, "medium"))?.shiny).toBe(true);

    t.sqlite
      .prepare("INSERT INTO adventure_runs (adventureId, status) VALUES (?, 'finished')")
      .run(BOSS_WITH_HP);

    expect((await b.getOrCreateBossFight(BOSS_WITH_HP, "medium"))?.tier).toBe(1);
    expect((await b.getBossFightByAdventure(BOSS_WITH_HP))?.tier).toBe(1);
    expect((await b.getBossFightByAdventure(BOSS_WITH_HP))?.shiny).toBe(false);
  });

  test("a defeated fight keeps the tier it was fought at; the rematch is the one that rises", async () => {
    const b = boss();
    const fight = await b.getOrCreateBossFight(BOSS_WITH_HP, "medium");
    if (!fight) throw new Error("fight not created");
    t.sqlite
      .prepare("UPDATE boss_fights SET currentHp = 0, defeatedAt = 1 WHERE id = ?")
      .run(fight.id);
    t.sqlite
      .prepare("INSERT INTO adventure_runs (adventureId, status) VALUES (?, 'finished')")
      .run(BOSS_WITH_HP);

    expect((await b.getBossFightByAdventure(BOSS_WITH_HP))?.tier).toBe(0);

    // The rematch starts: the fight is alive again, and now it is the legendary one.
    t.sqlite
      .prepare("UPDATE boss_fights SET currentHp = 50, defeatedAt = NULL WHERE id = ?")
      .run(fight.id);
    expect((await b.getBossFightByAdventure(BOSS_WITH_HP))?.tier).toBe(1);
  });

  test("resetting a fight that does not exist is a no-op, not an error", async () => {
    const b = boss();
    await expect(
      b.resetBossFight(999_999, { userLevel: "medium", tier: 1 }),
    ).resolves.toBeUndefined();
    expect(log(999_999)).toEqual([]);
  });

  /**
   * A live session banks its hits in memory and commits them here, once, when the session is
   * saved. This is the write path the app actually uses, so it gets the same scrutiny the
   * per-hit one has.
   */
  describe("persistSessionDamage", () => {
    test("commits every banked hit and takes their total off the boss", async () => {
      const b = boss();
      const fight = await b.getOrCreateBossFight(BOSS_WITH_HP, "medium");
      if (!fight) throw new Error("Expected a boss fight");

      await b.persistSessionDamage(fight.id, [hit(30), hit(20, 2)], seedSession(77));

      expect((await b.getBossFightByAdventure(BOSS_WITH_HP))?.currentHp).toBe(50);

      const history = log(fight.id);
      expect(history).toHaveLength(2);
      // The attribution the per-hit path could never record: the session that earned them.
      expect(history.every((e) => e.completedSessionId === 77)).toBe(true);
    });

    test("commits nothing when the session landed no hits", async () => {
      const b = boss();
      const fight = await b.getOrCreateBossFight(BOSS_WITH_HP, "medium");
      if (!fight) throw new Error("Expected a boss fight");

      await b.persistSessionDamage(fight.id, [], seedSession(78));

      expect((await b.getBossFightByAdventure(BOSS_WITH_HP))?.currentHp).toBe(100);
      expect(log(fight.id)).toEqual([]);
    });

    test("overkill clamps to zero and marks the boss defeated", async () => {
      const b = boss();
      const fight = await b.getOrCreateBossFight(BOSS_WITH_HP, "medium");
      if (!fight) throw new Error("Expected a boss fight");

      await b.persistSessionDamage(fight.id, [hit(80), hit(90, 2)], seedSession(79));

      const dead = await b.getBossFightByAdventure(BOSS_WITH_HP);
      expect(dead?.currentHp).toBe(0);
      expect(dead?.defeatedAt).toBeInstanceOf(Date);
    });

    test("leaves an already-dead boss alone", async () => {
      const b = boss();
      const fight = await b.getOrCreateBossFight(BOSS_WITH_HP, "medium");
      if (!fight) throw new Error("Expected a boss fight");
      await b.persistSessionDamage(fight.id, [hit(500)], seedSession(80));

      const written = await b.persistSessionDamage(fight.id, [hit(10)], seedSession(81));

      // The second commit found the fight already over and wrote nothing — and says so, or the
      // caller drops its banked hits and the work vanishes with no log row.
      expect(written).toBe(false);
      expect(log(fight.id)).toHaveLength(1);
    });

    test("committing against a missing fight is a reported refusal, not a throw", async () => {
      const b = boss();
      await expect(b.persistSessionDamage(999_999, [hit(10)], seedSession(82))).resolves.toBe(
        false,
      );
    });

    test("an empty commit reports success — nothing to write is not a failure to write", async () => {
      const b = boss();
      await expect(b.persistSessionDamage(999_999, [], seedSession(83))).resolves.toBe(true);
    });
  });
});
