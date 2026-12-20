import { clientMock, createTestDb } from "./helpers/testDb";

/**
 * A card and the screen behind it must quote one duration and one reward.
 *
 * They quoted two. `db/preview.ts` read the template at the hero's level and stopped there;
 * `getQuestById` also serves the rung the hero actually works and prescribes a hold at 67% of
 * their own record. On a five-year journal 27 of the 37 seeded quests disagreed, "up to +207 XP"
 * on a Chop Wood card over "+200" on its screen, "+63 XP per step" on an adventure poster over
 * "+94" (verification 2026-09-15, B4).
 *
 * Both now go through `resolveSlot`, so this sweeps every seeded quest and fails the moment one
 * of the two paths learns something the other does not. The detail path here is the one the quest
 * screen composes: `getQuestById` at the saved level, then `applyQuestConfig`.
 */
describe("a quest card and its screen quote the same numbers", () => {
  const t = createTestDb();

  beforeAll(() => {
    jest.resetModules();
    jest.doMock("../db/client", () => clientMock(t));
  });

  afterEach(() => {
    t.sqlite.exec("DELETE FROM completed_exercises");
    t.sqlite.exec("DELETE FROM completed_sessions");
    api().quests.invalidateQuestTemplates();
  });

  afterAll(() => t.close());

  function api() {
    return {
      quests: require("../db/quests") as typeof import("../db/quests"),
      preview: require("../db/preview") as typeof import("../db/preview"),
      config: require("../db/questConfig") as typeof import("../db/questConfig"),
      exercises: require("../db/exercises") as typeof import("../db/exercises"),
      estimate: require("../db/estimate") as typeof import("../db/estimate"),
      xp: require("../db/xp") as typeof import("../db/xp"),
      expeditions: require("../db/expeditions") as typeof import("../db/expeditions"),
    };
  }

  function idOf(enName: string): number {
    return (
      t.sqlite.prepare("SELECT id FROM exercises WHERE enName = ?").get(enName) as { id: number }
    ).id;
  }

  /** One session on `exerciseId`, at `value` in `unit`, on target. */
  function log(exerciseId: number, unit: "reps" | "time", value: number, daysAgo = 0): void {
    const at = Math.floor(Date.now() / 1000) - daysAgo * 24 * 60 * 60;
    const info = t.sqlite
      .prepare(
        "INSERT INTO completed_sessions (userLevel, xpEarned, performedAt) VALUES ('medium', 10, ?)",
      )
      .run(at);
    t.sqlite
      .prepare(
        `INSERT INTO completed_exercises
           (sessionId, exerciseId, roundIndex, sortOrder, resultType, resultValue, targetType,
            targetValue, performedAt)
         VALUES (?, ?, 0, 0, ?, ?, ?, ?, ?)`,
      )
      .run(Number(info.lastInsertRowid), exerciseId, unit, value, unit, value, at);
  }

  /** The movements a screen lists, once each: what the card draws. */
  const movementsOf = (quest: { exercises: { exercise: { id: number } }[] }) => [
    ...new Set(quest.exercises.map((slot) => slot.exercise.id)),
  ];

  /**
   * Every seeded quest, priced both ways. Returns the quests whose two answers differ, named, so
   * a failure says which quest and by how much rather than "expected 27 to be 0".
   */
  async function disagreements(
    configs: Map<number, import("../db/questConfig").QuestConfig>,
  ): Promise<string[]> {
    const { quests, preview, config, exercises, estimate, xp, expeditions } = api();
    const templates = await quests.listQuestTemplates();
    const catalogue = config.indexExercises(await exercises.listExercises());

    // The card: one batched read for the whole gallery.
    const cards = await preview.previewQuests(templates, catalogue, configs);

    // With nothing saved, the level the screen opens at: the starting rule, and none for an outing.
    const defaults = await config.loadDefaultLevels();
    const out: string[] = [];
    for (const template of templates) {
      const saved = configs.get(template.id) ?? null;
      const level =
        saved?.level ??
        (expeditions.isOutingQuest(template, catalogue)
          ? quests.Difficulty.Medium
          : defaults(template.id));
      const raw = await quests.getQuestById(template.id, level);
      if (!raw) throw new Error(`quest ${template.id} vanished`);
      const screen = config.applyQuestConfig(
        raw,
        saved,
        catalogue,
        await config.loadSwapJournal(saved),
      );

      const card = cards.get(template.id);
      const seconds = estimate.estimateQuestSeconds(screen);
      const reward = xp.estimateQuestXp(screen, level);

      const drawn = JSON.stringify(card);
      const listed = JSON.stringify({ seconds, xp: reward, movements: movementsOf(screen) });
      if (drawn !== listed) out.push(`${template.enTitle}: card ${drawn}, screen ${listed}`);
    }
    return out;
  }

  test("a hero with no history, so every ladder slot is substituted", async () => {
    expect(await disagreements(new Map())).toEqual([]);
  });

  // An adventure poster prices its cover quest at the level the campaign would run at, where the
  // gallery prices it at the hero's saved config. Both go through `previewQuests`, so the level it
  // is handed has to reach the card: the poster said "up to +60 XP per step" over a detail screen
  // quoting +90 for the same step.
  test("a level handed to previewQuests is the one every card is priced at", async () => {
    const { quests, preview, config, exercises, xp } = api();
    const templates = await quests.listQuestTemplates();
    const catalogue = config.indexExercises(await exercises.listExercises());
    const saved = new Map([[templates[0]?.id ?? 0, { level: quests.Difficulty.Easy }]]);

    const cards = await preview.previewQuests(
      templates,
      catalogue,
      saved as Parameters<typeof preview.previewQuests>[2],
      quests.Difficulty.Hard,
    );

    for (const template of templates) {
      const raw = await quests.getQuestById(template.id, quests.Difficulty.Hard);
      if (!raw) throw new Error(`quest ${template.id} vanished`);
      expect(cards.get(template.id)?.xp).toBe(xp.estimateQuestXp(raw, quests.Difficulty.Hard));
    }
  });

  // "Do X instead" on every slot the ladder stepped down, for a hero with no history: each pin
  // is prescribed what the quest wrote for the movement. The card built its slots without the
  // slot's account of the substitution, so it priced a pin at the unit's default while the
  // screen priced the quest's own number.
  test("a hero who took the written movement back on every stepped-down slot", async () => {
    const { quests } = api();
    const pins = new Map<number, import("../db/questConfig").QuestConfig>();
    for (const template of await quests.listQuestTemplates()) {
      const quest = await quests.getQuestById(template.id, quests.Difficulty.Medium);
      const swaps = Object.fromEntries(
        (quest?.exercises ?? []).flatMap((slot) =>
          slot.substitutedFor && !slot.substitutedFor.setAside
            ? [[String(slot.id), slot.substitutedFor.id] as const]
            : [],
        ),
      );
      if (Object.keys(swaps).length > 0) {
        pins.set(template.id, { level: quests.Difficulty.Medium, swaps });
      }
    }

    // The seeded catalogue has stepped-down slots for a new hero, or this proves nothing.
    expect(pins.size).toBeGreaterThan(5);
    expect(await disagreements(pins)).toEqual([]);
  });

  // The round a light week takes off is on the screen behind the card (`lightenRounds`); a card
  // that still priced the full quest said "12 min, +186 XP" over a screen saying "8 min, +124 XP".
  test("a running light week lightens the card as it lightens the screen", async () => {
    const { quests, preview, config, exercises, estimate, xp } = api();
    const lightWeek = require("../db/lightWeek") as typeof import("../db/lightWeek");
    const templates = await quests.listQuestTemplates();
    const catalogue = config.indexExercises(await exercises.listExercises());
    const before = await preview.previewQuests(templates, catalogue, new Map());
    await lightWeek.acceptLightWeek(new Date(Date.now() - 24 * 60 * 60 * 1000));
    try {
      const cards = await preview.previewQuests(templates, catalogue, new Map());
      let lightened = 0;
      for (const template of templates) {
        const loaded = await config.loadConfiguredQuest(template.id);
        if (!loaded) throw new Error(`quest ${template.id} vanished`);
        expect(cards.get(template.id)).toEqual({
          seconds: estimate.estimateQuestSeconds(loaded.quest),
          xp: xp.estimateQuestXp(loaded.quest, loaded.level),
          movements: movementsOf(loaded.quest),
        });
        if ((cards.get(template.id)?.seconds ?? 0) < (before.get(template.id)?.seconds ?? 0)) {
          lightened++;
        }
      }
      expect(lightened).toBeGreaterThan(0);
    } finally {
      t.sqlite.exec("DELETE FROM user_preferences");
    }
  });

  test("a hero whose records move the holds and whose rungs move the movements", async () => {
    // A long plank pulls every plank slot up off `HOLD_FRACTION_OF_MAX`, and three clean wall
    // push-up sessions move the push-up slots one rung up the chain.
    log(idOf("Plank"), "time", 180, 1);
    for (const day of [2, 3, 4]) log(idOf("Wall Push-Up"), "reps", 10, day);

    expect(await disagreements(new Map())).toEqual([]);
  });

  test("a hero who saved a level and an override on a quest", async () => {
    const { quests } = api();
    const templates = await quests.listQuestTemplates();
    const chop = templates.find((q) => q.enTitle === "Chop Wood");
    const first = chop?.exercises[0];
    if (!chop || !first) throw new Error("Chop Wood has no slots");

    expect(
      await disagreements(
        new Map([
          [chop.id, { level: quests.Difficulty.Hard, rounds: 5, targets: { [first.id]: 7 } }],
        ]),
      ),
    ).toEqual([]);
  });
});
