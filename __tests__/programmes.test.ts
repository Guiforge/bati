import assert from "node:assert/strict";
import { PROGRAMMES } from "@/constants/adventureShelves";
import { clientMock, createTestDb } from "./helpers/testDb";

/**
 * The programmes, played step by step by the heroes they are for. `content-invariants` reads a
 * quest with every rung owned, so it cannot see what a beginner is served: the first draft of the
 * pull-up one handed them Table Row twice in the same round.
 */
const DAY = 24 * 60 * 60 * 1000;
const PULL_LADDER = [
  "Table Row",
  "Inverted Row",
  "Dead Hang",
  "Scapular Pull-Up",
  "Negative Pull-Up",
  "Chin-Up",
  "Pull-ups",
];

const PUSH_LADDER = ["Wall Push-Up", "Knee Push-Up", "Push-ups", "Pike Push-Up", "Diamond Push-Up"];

const HAND_LADDER = [
  "Wall Push-Up",
  "Knee Push-Up",
  "Push-ups",
  "Pike Push-Up",
  "Wall Handstand",
  "Free Handstand",
];

describe("the programmes", () => {
  const t = createTestDb();

  beforeAll(() => {
    jest.useFakeTimers({ now: new Date("2027-01-04T18:00:00Z"), advanceTimers: true });
    jest.resetModules();
    jest.doMock("../db/client", () => clientMock(t));
  });

  afterEach(() => {
    t.sqlite.exec("DELETE FROM completed_exercises; DELETE FROM completed_sessions");
  });

  afterAll(() => {
    jest.useRealTimers();
    t.close();
  });

  const idOf = (enName: string) =>
    (t.sqlite.prepare("SELECT id FROM exercises WHERE enName = ?").get(enName) as { id: number })
      .id;

  async function own(...names: string[]) {
    const { createCompletedSession } =
      require("../db/completed") as typeof import("../db/completed");
    for (let n = 0; n < 3; n++) {
      jest.setSystemTime(Date.now() + DAY);
      await createCompletedSession({
        exercises: names.map((name, sortOrder) => ({
          exerciseId: idOf(name),
          roundIndex: 0,
          sortOrder,
          result: { type: "reps", value: 5 },
          target: { type: "reps", value: 5 },
        })),
      });
    }
  }

  /** The twelve sessions, every target met, three a week. */
  async function play(programme: string, level: "easy" | "medium" | "hard") {
    const { getQuestById } = require("../db/quests") as typeof import("../db/quests");
    const { estimateQuestSeconds } = require("../db/estimate") as typeof import("../db/estimate");
    const { createCompletedSession } =
      require("../db/completed") as typeof import("../db/completed");
    const steps = t.sqlite
      .prepare(
        `SELECT s.questId FROM adventure_steps s JOIN adventures a ON a.id = s.adventureId
          WHERE a.enTitle = ? ORDER BY s.stepIndex`,
      )
      .all(programme) as { questId: number }[];
    const { computeDamage, scaleBossHp } =
      require("../db/bossFights") as typeof import("../db/bossFights");
    const boss = t.sqlite
      .prepare(
        `SELECT bossTotalHp hp, bossWeaknessMuscle weaknessMuscle,
          bossResistanceMuscle resistanceMuscle FROM adventures WHERE enTitle = ?`,
      )
      .get(programme) as { hp: number; weaknessMuscle: null; resistanceMuscle: null };
    const fight = { ...boss, currentHp: scaleBossHp(boss.hp, level), defeatedAt: null };
    const played: {
      title: string;
      movements: string[];
      kit: string[];
      targets: number[];
      minutes: number;
      bossHp: number;
    }[] = [];
    for (const [i, { questId }] of steps.entries()) {
      jest.setSystemTime(Date.now() + (i % 3 === 0 ? 3 : 2) * DAY);
      const quest = await getQuestById(questId, level as never);
      assert(quest);
      for (const { target, exercise } of quest.exercises) {
        for (let round = 0; round < quest.rounds; round++) {
          fight.currentHp = computeDamage(fight, {
            resultValue: target.value,
            targetValue: target.value,
            targetType: target.type,
            muscles: exercise.muscles,
            style: exercise.style,
            perSide: exercise.perSide,
          }).newHp;
        }
      }
      played.push({
        bossHp: fight.currentHp,
        title: quest.enTitle,
        movements: quest.exercises.map((q) => q.exercise.enName),
        kit: quest.exercises.map((q) => q.exercise.equipment).filter((e) => e !== "none"),
        targets: quest.exercises.map((q) => q.target.value),
        minutes: Math.round(estimateQuestSeconds(quest) / 60),
      });
      await createCompletedSession({
        questId,
        userLevel: level,
        rounds: quest.rounds,
        exercises: Array.from({ length: quest.rounds }, (_, roundIndex) =>
          quest.exercises.map((q, sortOrder) => ({
            exerciseId: q.exercise.id,
            roundIndex,
            sortOrder,
            result: q.target,
            target: q.target,
            prescribed: q.target.value,
          })),
        ).flat(),
      });
    }
    return played;
  }

  // An empty column falls back to English on screen, and nothing else would say so.
  test.each(Object.keys(PROGRAMMES))("%s is written in every language", (programme) => {
    const { id } = t.sqlite
      .prepare("SELECT id FROM adventures WHERE enTitle = ? AND author = 'Admin'")
      .get(programme) as { id: number };
    const quests = `SELECT questId FROM adventure_steps WHERE adventureId = ${id}`;
    const empty = (table: string, field: string, where: string) =>
      ["en", "fr", "de", "es", "ru", "zh"].flatMap((l) =>
        t.sqlite
          .prepare(`SELECT '${l}' AS l, id FROM ${table} WHERE ${l}${field} = '' AND ${where}`)
          .all(),
      );
    for (const field of ["Title", "Description"]) {
      expect(empty("quests", field, `id IN (${quests})`)).toEqual([]);
      expect(empty("adventures", field, `id = ${id}`)).toEqual([]);
    }
    expect(empty("adventure_steps", "Narrative", `adventureId = ${id}`)).toEqual([]);
  });

  // Targets grow from session to session, which the nominal window of `content-invariants` cannot see:
  // the yoga monster fell at the eighth step while the story kept it talking to the twelfth.
  // And every target met empties the pool, or the Triumph is out of an honest hero's reach.
  const expectBossToLast = (played: { bossHp: number }[]) => {
    expect(played[7]?.bossHp).toBeGreaterThan(0);
    expect(played.at(-1)?.bossHp).toBe(0);
  };

  const LEVELS = ["easy", "medium", "hard"] as const;
  const on = (ladder: string[]) => (p: { movements: string[] } | undefined) =>
    p?.movements.find((m) => ladder.includes(m));

  // Programme, ladder, who, what they own, the rung of the first step and of the last.
  const climbs: [string, string[], string, string[], string, string][] = [
    ["The Highest Branch", PULL_LADDER, "a new hero", [], "Table Row", "Scapular Pull-Up"],
    [
      "The Highest Branch",
      PULL_LADDER,
      "a hero who hangs",
      ["Dead Hang"],
      "Scapular Pull-Up",
      "Pull-ups",
    ],
    [
      "The Highest Branch",
      PULL_LADDER,
      "a hero with only the pull-up",
      ["Pull-ups"],
      "Pull-ups",
      "Pull-ups",
    ],
    ["The Last Nail", PUSH_LADDER, "a new hero", [], "Wall Push-Up", "Push-ups"],
    [
      "The Last Nail",
      PUSH_LADDER,
      "a hero on their knees",
      ["Wall Push-Up"],
      "Knee Push-Up",
      "Push-ups",
    ],
    ["The Last Nail", PUSH_LADDER, "a hero with the push-up", ["Push-ups"], "Push-ups", "Push-ups"],
    [
      "Above the Branch",
      PULL_LADDER,
      "a hero who hangs",
      ["Dead Hang"],
      "Scapular Pull-Up",
      "Pull-ups",
    ],
    [
      "Above the Branch",
      PULL_LADDER,
      "a hero with the pull-up",
      ["Pull-ups"],
      "Pull-ups",
      "Pull-ups",
    ],
    [
      "More Stubborn Than Steel",
      PUSH_LADDER,
      "a hero with the push-up",
      ["Push-ups"],
      "Diamond Push-Up",
      "Diamond Push-Up",
    ],
    [
      "More Stubborn Than Steel",
      PUSH_LADDER,
      "a hero with the diamond",
      ["Diamond Push-Up"],
      "Diamond Push-Up",
      "Diamond Push-Up",
    ],
    ["On Your Hands", HAND_LADDER, "a new hero", [], "Wall Push-Up", "Pike Push-Up"],
    [
      "On Your Hands",
      HAND_LADDER,
      "a hero with the push-up",
      ["Push-ups"],
      "Pike Push-Up",
      "Wall Handstand",
    ],
    [
      "On Your Hands",
      HAND_LADDER,
      "a hero on the wall",
      ["Wall Handstand"],
      "Wall Handstand",
      "Wall Handstand",
    ],
    [
      "Head Down",
      HAND_LADDER,
      "a hero on the wall",
      ["Wall Handstand"],
      "Free Handstand",
      "Free Handstand",
    ],
    [
      "Head Down",
      HAND_LADDER,
      "a hero who holds it free",
      ["Free Handstand"],
      "Free Handstand",
      "Free Handstand",
    ],
    [
      "Head Down",
      HAND_LADDER,
      "a hero who skipped the first chapter",
      ["Push-ups"],
      "Pike Push-Up",
      "Free Handstand",
    ],
    [
      "On One Hand",
      HAND_LADDER,
      "a hero on the wall",
      ["Wall Handstand"],
      "Free Handstand",
      "Free Handstand",
    ],
    [
      "On One Hand",
      HAND_LADDER,
      "a hero with the slow negative",
      ["Negative Handstand Push-Up"],
      "Free Handstand",
      "Free Handstand",
    ],
  ];

  describe.each(climbs)("%s", (programme, ladder, who, owned, first, last) => {
    test.each(LEVELS)(`${who}, at %s`, async (level) => {
      if (owned.length > 0) await own(...owned);
      const played = await play(programme, level);

      expect(played).toHaveLength(12);
      // The one programme with no monster.
      if (programme !== "On One Hand") expectBossToLast(played);
      for (const p of played) {
        expect([p.title, new Set(p.movements).size]).toEqual([p.title, p.movements.length]);
        // Shorter allowed than the content window (8 to 25): these heroes meet every target for a month.
        expect(p.minutes).toBeGreaterThanOrEqual(5);
        expect(p.minutes).toBeLessThanOrEqual(25);
      }
      // The pull-up ones hang from a bar, and the bar is all they ask.
      const kit = new Set(played.flatMap((p) => p.kit));
      expect([...kit]).toEqual(ladder === PULL_LADDER ? ["pullup_bar"] : []);
      // One rung further every three sessions that met their target, and never the light day.
      expect([played[0], played[11]].map(on(ladder))).toEqual([first, last]);
    });
  });

  test.each(LEVELS)("On One Hand goes to 40 s on two hands, then on one, at %s", async (level) => {
    await own("Wall Handstand");
    const leads = (played: { movements: string[]; targets: number[] }[]) =>
      played.map((p) => `${p.movements[0]} ${p.targets[0]}`);
    const first = leads(await play("On One Hand", level));
    expect(first.slice(0, 8)).toEqual(
      [5, 10, 15, 20, 25, 30, 35, 40].map((s) => `Free Handstand ${s}`),
    );
    expect(first.join()).not.toContain("Weight-Shift");
    // Played again, as its last words offer: the second session is the first one on one hand.
    expect(leads(await play("On One Hand", level))[1]).toBe("Weight-Shift Handstand 5");
  });

  // Seen on a device: thirty seconds of a first frog stand, because the slot was a Planche Lean's.
  test.each(LEVELS)(
    "a first Frog Stand is a few seconds, and stays under 20, at %s",
    async (level) => {
      await own("Wall Handstand", "Reverse Crunch");
      const frogs = (await play("Head Down", level)).flatMap((p) =>
        p.targets.filter((_, i) => p.movements[i] === "Frog Stand"),
      );
      expect(frogs[0]).toBeLessThanOrEqual(13);
      expect(Math.max(...frogs)).toBeLessThanOrEqual(20);
    },
  );

  test.each(LEVELS)("The Evening Lanterns holds longer at the end, at %s", async (level) => {
    const played = await play("The Evening Lanterns", level);

    expect(played).toHaveLength(12);
    expectBossToLast(played);
    for (const p of played) {
      expect([p.title, p.kit]).toEqual([p.title, []]);
      expect(p.minutes).toBeGreaterThanOrEqual(5);
      expect(p.minutes).toBeLessThanOrEqual(20);
    }
    const [start, end] = [played[0], played[11]];
    assert(start && end);
    expect(end.movements).toEqual(start.movements);
    end.targets.forEach((target, i) => {
      expect(target).toBeGreaterThanOrEqual((start.targets[i] ?? 0) + 15);
    });
  });
});
