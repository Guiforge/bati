import assert from "node:assert/strict";

import { clientMock, createTestDb, ownEveryRung } from "./helpers/testDb";

describe("db/quests", () => {
  const t = createTestDb();

  beforeAll(() => {
    jest.resetModules();
    jest.doMock("../db/client", () => clientMock(t));
  });

  // The journal decides which rung a slot is served at, so a test that seeds it must not leak
  // into the next one — and the resolved quest is memoized per (id, level) with no TTL.
  afterEach(() => {
    t.sqlite.exec("DELETE FROM completed_exercises");
    t.sqlite.exec("DELETE FROM completed_sessions");
    (require("../db/quests") as typeof import("../db/quests")).invalidateQuestTemplates();
  });

  afterAll(() => {
    t.close();
  });

  test("listQuestTemplates includes seeded quest", async () => {
    const quests = require("../db/quests") as typeof import("../db/quests");

    const all = await quests.listQuestTemplates();
    expect(all.length).toBeGreaterThanOrEqual(5);
    const seeded = all.find((q) => q.frTitle === "Couper du bois");
    const extra = all.find((q) => q.frTitle === "Forge du tronc");

    expect(seeded).toBeTruthy();
    expect(seeded?.rounds).toBe(3);
    expect(typeof seeded?.restSeconds).toBe("number");
    expect(seeded?.exercises.length).toBe(3);

    expect(extra).toBeTruthy();
    expect(extra?.exercises.length).toBeGreaterThan(0);
  });

  test("trainingFocus keeps what a quest is for and drops what it only brushes", () => {
    const quests = require("../db/quests") as typeof import("../db/quests");
    type Quests = typeof quests;

    // Only the fields trainingFocus reads. Arms 3, back 2, legs 1.
    const exercisesById = {
      1: { id: 1, muscles: ["arms", "back"] },
      2: { id: 2, muscles: ["arms", "back"] },
      3: { id: 3, muscles: ["arms"] },
      4: { id: 4, muscles: ["legs"] },
    } as unknown as Parameters<Quests["trainingFocus"]>[1];

    const quest = {
      archetype: "strength",
      exercises: [1, 2, 3, 4].map((exerciseId) => ({ exerciseId })),
    } as unknown as Parameters<Quests["trainingFocus"]>[0][number];

    const focus = quests.trainingFocus([quest], exercisesById);

    // Legs sits under half of arms' count: one exercise out of four says nothing about the quest.
    expect(focus.muscles).toEqual(["arms", "back"]);
    expect(focus.archetype).toBe("strength");

    // Hypertrophy reads as strength, and is counted as such: two against one circuit, not a tie
    // that the circuit, first in line, would win.
    const of = (archetype: string) => ({ ...quest, archetype }) as typeof quest;
    const mixed = [of("circuit"), of("hypertrophy"), of("strength")];
    expect(quests.trainingFocus(mixed, exercisesById).archetype).toBe("strength");

    // User-authored quests declare no archetype — the label starts on the muscles instead.
    const authored = { ...quest, archetype: null } as typeof quest;
    expect(quests.trainingFocus([authored], exercisesById).archetype).toBeNull();
  });

  test("getQuestById computes targets from user level", async () => {
    // Assert the movements the template names, so own every rung: on an empty journal a slot is
    // served at the bottom of its chain (issue #33), which has its own file.
    ownEveryRung(t);

    const quests = require("../db/quests") as typeof import("../db/quests");

    const templates = await quests.listQuestTemplates();
    const seeded = templates.find((q) => q.frTitle === "Couper du bois");
    expect(seeded).toBeTruthy();
    if (!seeded) throw new Error("Seeded quest 'Couper du bois' not found");

    const quest = await quests.getQuestById(seeded.id, quests.Difficulty.Easy);
    expect(quest).toBeTruthy();
    if (!quest) throw new Error("Quest not found by id");

    const first = quest.exercises[0];
    if (!first) throw new Error("Expected quest exercise #1");
    expect(first.exercise.enName).toBe("Squat");
    expect(first.target.type).toBe("reps");
    // The helper's journal (10 met at 10, medium) anchors the target now: 11 at medium, 8 at
    // Easy, raised to the quest's floor at Easy (12-16 x 0.75). The band's middle on a journal
    // with nothing in it is asserted in `db-progressive-target`.
    expect(first.target.value).toBe(9);

    const second = quest.exercises[1];
    if (!second) throw new Error("Expected quest exercise #2");
    expect(second.exercise.enName).toBe("Push-ups");
    expect(second.target.type).toBe("reps");
    expect(second.target.value).toBe(8);

    const third = quest.exercises[2];
    if (!third) throw new Error("Expected quest exercise #3");
    expect(third.exercise.enName).toBe("Plank");
    expect(third.target.type).toBe("time");
    // 30 rather than 29: time targets are snapped to the stepper's five-second grid.
    expect(third.target.value).toBe(30);
  });

  /**
   * The ghost only matters if it reaches the object the session screen and the quest screen both
   * read — `getQuestById`'s output. Testing the query alone would not have caught a slot picking
   * up the wrong unit, which is the one way this can be wrong and still look right.
   */
  test("getQuestById carries the journal onto each slot, in that slot's unit", async () => {
    const quests = require("../db/quests") as typeof import("../db/quests");

    const templates = await quests.listQuestTemplates();
    const seeded = templates.find((q) => q.frTitle === "Couper du bois");
    assert(seeded);

    // With no history a slot serves its easier rung — Squat's is Wall Sit, a hold, so the slot
    // would read in seconds. Own the served rungs first: this test is about the written slots.
    const fresh = await quests.getQuestById(seeded.id, quests.Difficulty.Easy);
    assert(fresh);
    expect(fresh.exercises[0]?.substitutedFor?.enName).toBe("Squat");
    const now = Math.floor(Date.now() / 1000);
    let sessionId = 8000;
    for (const slot of fresh.exercises) {
      if (!slot.substitutedFor) continue;
      for (const day of [1, 2, 3]) {
        sessionId += 1;
        const at = now - day * 86400;
        t.sqlite.exec(`
      INSERT INTO completed_sessions (id, performedAt) VALUES (${sessionId}, ${at});
      INSERT INTO completed_exercises (sessionId, exerciseId, resultType, resultValue, targetType, targetValue, performedAt, sortOrder)
        VALUES (${sessionId}, ${slot.exercise.id}, '${slot.target.type}', ${slot.target.value}, '${slot.target.type}', ${slot.target.value}, ${at}, 0);`);
      }
    }
    quests.invalidateQuestTemplates();

    const before = await quests.getQuestById(seeded.id, quests.Difficulty.Easy);
    assert(before);
    const squatId = before.exercises[0]?.exercise.id;
    const plankId = before.exercises[2]?.exercise.id;
    assert(squatId);
    assert(plankId);
    expect(before.exercises[0]?.exercise.enName).toBe("Squat");

    // No history on the squat yet: no ghost at all, rather than a zero.
    expect(before.exercises[0]?.ghost).toBeUndefined();

    t.sqlite.exec(`
      INSERT INTO completed_sessions (id, performedAt) VALUES (9001, ${now});
      INSERT INTO completed_exercises (sessionId, exerciseId, resultType, resultValue, performedAt, sortOrder) VALUES
        (9001, ${squatId}, 'reps', 22, ${now}, 0),
        (9001, ${squatId}, 'time', 600, ${now}, 1),
        (9001, ${plankId}, 'time', 600, ${now}, 2);
    `);

    const after = await quests.getQuestById(seeded.id, quests.Difficulty.Easy);
    assert(after);

    // The squat slot asks for reps, so it must show the 22 — never the 600 s hold logged against
    // the same movement, which is what a pooled max would have handed it.
    const squat = after.exercises[0];
    expect(squat?.target.type).toBe("reps");
    expect(squat?.ghost).toMatchObject({ last: 22, best: 22 });

    // The plank slot asks for a hold, so its ghost is in seconds — and the same record still
    // drives the prescription, which is the behaviour this read replaced `getMaxHoldSeconds` for.
    const plank = after.exercises[2];
    expect(plank?.target.type).toBe("time");
    expect(plank?.ghost).toMatchObject({ last: 600, best: 600 });
    expect(plank?.target.value ?? 0).toBeGreaterThan(29);

    t.sqlite.exec(`DELETE FROM completed_exercises WHERE sessionId = 9001`);
    t.sqlite.exec(`DELETE FROM completed_sessions WHERE id = 9001`);
  });

  /**
   * A hold is worked at a fraction of the hero's max on purpose (see db/targets.ts,
   * HOLD_FRACTION_OF_MAX). An outing shares the same "time" measure but not that reasoning: a
   * one-hour walk does not exhaust the way a maximal isometric does, so it must never prescribe
   * the next one at a fraction of itself.
   */
  test("an outing's own previous best never becomes a fraction-of-max target, unlike a hold", async () => {
    const quests = require("../db/quests") as typeof import("../db/quests");

    const templates = await quests.listQuestTemplates();
    const warden = templates.find((q) => q.enTitle === "The Warden's Round");
    assert(warden);

    const walk = t.sqlite
      .prepare("SELECT id FROM exercises WHERE enName = 'Warden''s Walk' AND creator = 'Admin'")
      .get() as { id: number } | undefined;
    assert(walk);

    const now = Math.floor(Date.now() / 1000);
    t.sqlite.exec(`
      INSERT INTO completed_sessions (id, performedAt) VALUES (9201, ${now});
      INSERT INTO completed_exercises
        (sessionId, exerciseId, resultType, resultValue, targetType, targetValue, performedAt, sortOrder)
        VALUES (9201, ${walk.id}, 'time', 3600, 'time', 1200, ${now}, 0);
    `);
    quests.invalidateQuestTemplates();

    const quest = await quests.getQuestById(warden.id, quests.Difficulty.Medium);
    assert(quest);
    const slot = quest.exercises[0];
    assert(slot);
    // A submaximal read of the one-hour walk (2412s) would still be wrong wherever it landed:
    // the band's own midpoint is what the quest prescribes and what a hero must still get. 2700s
    // since `0050` reseeded the round to 30-60 minutes, and no longer scaled by the hero's level
    // either — a walk is neither easy nor hard.
    expect(slot.target.value).toBe(2700);

    t.sqlite.exec(`DELETE FROM completed_exercises WHERE sessionId = 9201`);
    t.sqlite.exec(`DELETE FROM completed_sessions WHERE id = 9201`);
  });

  test("create/update/set/delete quest template", async () => {
    const quests = require("../db/quests") as typeof import("../db/quests");
    const exercises = require("../db/exercises") as typeof import("../db/exercises");

    const allEx = await exercises.listExercises();
    const squat = allEx.find((e) => e.enName === "Squat");
    expect(squat).toBeTruthy();
    if (!squat) throw new Error("Seeded exercise 'Squat' not found");

    const id = await quests.createQuestTemplate({
      enTitle: "Test quest",
      frTitle: "Quete test",
      deTitle: "Quete test",
      esTitle: "Quete test",
      ruTitle: "Quete test",
      zhTitle: "Quete test",
      enDescription: "Test",
      frDescription: "Test",
      deDescription: "Test",
      esDescription: "Test",
      ruDescription: "Test",
      zhDescription: "Test",
      rounds: 1,
      restSeconds: 20,
      roundRestSeconds: 60,
      exercises: [
        {
          exerciseId: squat.id,
          images: ["assets/placeholder.jpg"],
          baseTarget: { type: "reps", min: 10, max: 14 },
        },
      ],
    });

    const created = await quests.getQuestTemplateById(id);
    expect(created?.enTitle).toBe("Test quest");
    expect(created?.roundRestSeconds).toBe(60);
    expect(created?.exercises.length).toBe(1);

    await quests.updateQuestMeta(id, { enTitle: "Test quest updated" });
    const updated = await quests.getQuestTemplateById(id);
    expect(updated?.enTitle).toBe("Test quest updated");

    await quests.setQuestExercises(id, []);
    const emptied = await quests.getQuestTemplateById(id);
    expect(emptied?.exercises.length).toBe(0);

    await quests.deleteQuest(id);
    expect(await quests.getQuestTemplateById(id)).toBeNull();
  });

  // The quest editor's up and down buttons only reorder the array it hands to setQuestExercises:
  // the session must be served in that order, from the database.
  test("the order setQuestExercises writes is the order the session gets", async () => {
    const quests = require("../db/quests") as typeof import("../db/quests");
    const exercises = require("../db/exercises") as typeof import("../db/exercises");
    const allEx = await exercises.listExercises();
    const squat = allEx.find((e) => e.enName === "Squat");
    const pushUp = allEx.find((e) => e.enName === "Push-ups");
    assert(squat && pushUp);
    const slot = (exerciseId: number) => ({
      exerciseId,
      images: [],
      baseTarget: { type: "reps" as const, min: 10, max: 10 },
    });
    const id = await quests.createQuestTemplate({
      enTitle: "Ordered",
      frTitle: "Ordered",
      deTitle: "Ordered",
      esTitle: "Ordered",
      ruTitle: "Ordered",
      zhTitle: "Ordered",
      enDescription: "",
      frDescription: "",
      deDescription: "",
      esDescription: "",
      ruDescription: "",
      zhDescription: "",
      rounds: 1,
      restSeconds: 20,
      roundRestSeconds: null,
      exercises: [slot(squat.id), slot(pushUp.id)],
    });

    await quests.setQuestExercises(id, [slot(pushUp.id), slot(squat.id)]);
    // A hero on every rung is served the movements as written, not an easier step of the ladder.
    ownEveryRung(t);
    quests.invalidateQuestTemplates();
    const quest = await quests.getQuestById(id, quests.Difficulty.Easy);

    expect(quest?.exercises.map((e) => e.exercise.enName)).toEqual(["Push-ups", "Squat"]);
    await quests.deleteQuest(id);
  });

  test("deleting a hero quest leaves a tombstone later than its row, an Admin quest none", async () => {
    const quests = require("../db/quests") as typeof import("../db/quests");
    const make = (author?: "hero") =>
      quests.createQuestTemplate({
        enTitle: "Mine",
        frTitle: "Mienne",
        deTitle: "Mine",
        esTitle: "Mine",
        ruTitle: "Mine",
        zhTitle: "Mine",
        enDescription: "",
        frDescription: "",
        deDescription: "",
        esDescription: "",
        ruDescription: "",
        zhDescription: "",
        rounds: 1,
        restSeconds: 20,
        roundRestSeconds: 60,
        exercises: [],
        ...(author ? { author } : {}),
      });
    t.sqlite.exec("DELETE FROM deleted_content");
    const admin = await make();
    await quests.deleteQuest(admin);
    expect(t.sqlite.prepare("SELECT count(*) AS n FROM deleted_content").get()).toEqual({ n: 0 });

    const hero = await make("hero");
    const row = t.sqlite.prepare("SELECT uuid, updatedAt FROM quests WHERE id = ?").get(hero) as {
      uuid: string;
      updatedAt: number;
    };
    await quests.deleteQuest(hero);
    const tombstone = t.sqlite.prepare("SELECT uuid, deletedAt FROM deleted_content").get() as {
      uuid: string;
      deletedAt: number;
    };
    expect(tombstone.uuid).toBe(row.uuid);
    expect(tombstone.deletedAt).toBeGreaterThan(row.updatedAt);
  });

  /**
   * The bridge (docs/designs/outing-doors.md, T17): what the hero just walked, filed as a quest.
   * A distance never becomes a target here — `questTargetTypes` is reps and time, and a walk's
   * metres live in the quest config.
   */
  test("an outing becomes a quest with a time target on the five-second grid", async () => {
    const quests = require("../db/quests") as typeof import("../db/quests");

    const walk = t.sqlite
      .prepare("SELECT id FROM exercises WHERE enName = 'Warden''s Walk' AND creator = 'Admin'")
      .get() as { id: number } | undefined;
    assert(walk);

    const id = await quests.createQuestFromOuting(
      {
        enTitle: "The Long Walk",
        frTitle: "La longue marche",
        deTitle: "La longue marche",
        esTitle: "La longue marche",
        ruTitle: "La longue marche",
        zhTitle: "La longue marche",
        enDescription: "Out and back",
        frDescription: "Aller et retour",
        deDescription: "Aller et retour",
        esDescription: "Aller et retour",
        ruDescription: "Aller et retour",
        zhDescription: "Aller et retour",
        imagePath: "assets/placeholder.jpg",
        exercises: [{ exercise: { id: walk.id } }],
      },
      1937,
    );

    const created = await quests.getQuestTemplateById(id);
    assert(created);
    expect(created.author).toBe("hero");
    expect(created.enTitle).toBe("The Long Walk");
    // One round, no rest: a free outing measured one uninterrupted stretch.
    expect(created.rounds).toBe(1);
    expect(created.restSeconds).toBe(0);
    expect(created.roundRestSeconds).toBeNull();
    expect(created.exercises.length).toBe(1);
    expect(created.exercises[0]?.exerciseId).toBe(walk.id);
    // 1937 rounded to the grid the stepper moves in, so the hero can walk the number back.
    expect(created.exercises[0]?.baseTarget).toEqual({ type: "time", min: 1935, max: 1935 });

    await quests.deleteQuest(id);
  });

  /**
   * A walk saved as a quest is offered again at the length it was.
   *
   * `TIME_TARGET_MAX` is an hour, and it is right for the thing it was written for: nobody
   * planks for an hour. Applied to a walk it made this bridge lossy in the one direction that
   * matters — a two-hour ride came back as a one-hour quest, and the hero could not push the
   * stepper back up to ask for what they had just done. `targetRangeFor` takes a style now, and
   * an expedition's ceiling is twelve hours, which is past any outing a person walks back from
   * and still short of a forgotten phone.
   */
  test("a two-hour walk is offered again as two hours, and a forgotten phone is not", async () => {
    const quests = require("../db/quests") as typeof import("../db/quests");

    const walk = t.sqlite
      .prepare("SELECT id FROM exercises WHERE enName = 'Warden''s Walk' AND creator = 'Admin'")
      .get() as { id: number } | undefined;
    assert(walk);

    const id = await quests.createQuestFromOuting(
      {
        enTitle: "The Ride",
        frTitle: "La sortie",
        deTitle: "La sortie",
        esTitle: "La sortie",
        ruTitle: "La sortie",
        zhTitle: "La sortie",
        enDescription: "",
        frDescription: "",
        deDescription: "",
        esDescription: "",
        ruDescription: "",
        zhDescription: "",
        imagePath: null,
        exercises: [{ exercise: { id: walk.id } }],
      },
      2 * 3600,
    );

    const created = await quests.getQuestTemplateById(id);
    expect(created?.exercises[0]?.baseTarget.max).toBe(2 * 3600);
    await quests.deleteQuest(id);

    // And there is still a ceiling, twelve hours up rather than one.
    const absurd = await quests.createQuestFromOuting(
      {
        enTitle: "The Forgotten Phone",
        frTitle: "Le téléphone oublié",
        deTitle: "Le téléphone oublié",
        esTitle: "Le téléphone oublié",
        ruTitle: "Le téléphone oublié",
        zhTitle: "Le téléphone oublié",
        enDescription: "",
        frDescription: "",
        deDescription: "",
        esDescription: "",
        ruDescription: "",
        zhDescription: "",
        imagePath: null,
        exercises: [{ exercise: { id: walk.id } }],
      },
      30 * 3600,
    );
    expect((await quests.getQuestTemplateById(absurd))?.exercises[0]?.baseTarget.max).toBe(
      12 * 3600,
    );

    await quests.deleteQuest(absurd);
  });

  test("a hero quest keeps 'no cover' as a real state, and can be given one later", async () => {
    const { createQuestTemplate, getQuestTemplateById, updateQuestMeta } =
      require("../db/quests") as typeof import("../db/quests");

    const id = await createQuestTemplate({
      enTitle: "Cover test",
      frTitle: "Cover test",
      deTitle: "Cover test",
      esTitle: "Cover test",
      ruTitle: "Cover test",
      zhTitle: "Cover test",
      enDescription: "",
      frDescription: "",
      deDescription: "",
      esDescription: "",
      ruDescription: "",
      zhDescription: "",
      author: "hero",
      archetype: null,
      rounds: 1,
      restSeconds: 30,
      roundRestSeconds: null,
      exercises: [],
    });

    // Null, not the placeholder path: the gallery paints a muscle-tinted banner for a quest with
    // no cover, and writing the placeholder would replace that with a grey plate.
    const raw = t.sqlite.prepare("SELECT imagePath FROM quests WHERE id = ?").get(id) as {
      imagePath: string | null;
    };
    expect(raw.imagePath).toBeNull();

    await updateQuestMeta(id, { imagePath: "arcane_gauntlet" });
    expect((await getQuestTemplateById(id))?.imagePath).toBe("arcane_gauntlet");

    await updateQuestMeta(id, { imagePath: null });
    const cleared = t.sqlite.prepare("SELECT imagePath FROM quests WHERE id = ?").get(id) as {
      imagePath: string | null;
    };
    expect(cleared.imagePath).toBeNull();
  });
});
