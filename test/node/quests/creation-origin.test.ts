/**
 * Where a creation comes from (0098): written at its birth by each door, and by nothing after. Read
 * in the rows of two real databases, one that makes and one that receives.
 */
import { type Device, newDevice } from "../harness/device";
import { useDeviceClocks } from "../harness/world";

beforeAll(() => useDeviceClocks());

let a: Device;
let b: Device;
beforeEach(async () => {
  a = await newDevice("sender");
  b = await newDevice("receiver");
});
afterEach(() => {
  a.close();
  b.close();
});

const TABLES = ["exercises", "quests", "adventures", "hero_bosses"] as const;
type Table = (typeof TABLES)[number];

const row = (d: Device, table: Table, id: number) =>
  d.sqlite.prepare(`SELECT uuid, origin FROM ${table} WHERE id = ?`).get(id) as {
    uuid: string;
    origin: string | null;
  };
const originByUuid = (d: Device, table: Table, uuid: string) =>
  (
    d.sqlite.prepare(`SELECT origin FROM ${table} WHERE uuid = ?`).get(uuid) as
      | { origin: string | null }
      | undefined
  )?.origin;

const draft = (d: Device, name: string) => ({
  ...d.app.exercises.DEFAULT_USER_EXERCISE_DRAFT,
  name,
  description: "",
});
const head = (title: string) => ({
  enTitle: title,
  frTitle: title,
  deTitle: title,
  esTitle: title,
  ruTitle: title,
  zhTitle: title,
  enDescription: "",
  frDescription: "",
  deDescription: "",
  esDescription: "",
  ruDescription: "",
  zhDescription: "",
  rounds: 3,
  restSeconds: 30,
  roundRestSeconds: null,
  imagePath: null,
});

/** One of each, made by hand on `a`: an adventure of two quests, ending on the hero's own boss. */
async function forge() {
  const movement = await a.app.exercises.createUserExercise(draft(a, "Porch push"));
  const quest = (title: string) =>
    a.app.quests.createQuestTemplate({
      ...head(title),
      author: a.app.quests.USER_QUEST_AUTHOR,
      exercises: [
        { exerciseId: movement, images: [], baseTarget: { type: "reps", min: 8, max: 12 } },
      ],
    });
  const morning = await quest("Iron morning");
  const evening = await quest("Iron evening");
  const [monster] = await a.app.heroAdventures.listMonsters();
  if (!monster) throw new Error("no seeded monster");
  const boss = await a.app.heroBosses.createHeroBoss({
    ...a.app.heroBosses.emptyHeroBossDraft(monster.key),
    name: "The landlord",
  });
  const adventure = await a.app.heroAdventures.createHeroAdventure({
    title: "The long road",
    description: "",
    imagePath: "the_golem",
    end: { kind: "boss", monster: monster.key, heroBoss: row(a, "hero_bosses", boss).uuid },
    steps: [morning, evening].map((questId) => ({ questId, narrative: "", outro: "" })),
  });
  return { exercises: movement, quests: morning, hero_bosses: boss, adventures: adventure };
}

async function receive(made: Awaited<ReturnType<typeof forge>>) {
  const { json } = await a.app.pack.packToShare({
    movements: [],
    quests: [],
    bosses: [],
    adventures: [made.adventures],
  });
  const file = await b.app.pack.parsePackData(JSON.parse(json));
  await b.app.pack.importPack(file, {
    movements: new Set(file.movements.map((m) => m.uuid)),
    quests: new Set(file.quests.map((q) => q.quest.uuid)),
    bosses: new Set(file.bosses.map((x) => x.bossUuid)),
    adventures: new Set(file.adventures.map((x) => x.adventure.uuid)),
    useMine: new Set<string>(),
  });
}

test("by hand is `created`, from a pack is `received`, and the game's own rows say nothing", async () => {
  const made = await forge();
  await receive(made);
  for (const table of TABLES) {
    const mine = row(a, table, made[table]);
    expect([table, mine.origin]).toEqual([table, "created"]);
    expect([table, originByUuid(b, table, mine.uuid)]).toEqual([table, "received"]);
  }
  const named = (table: Table, owner: string) =>
    b.sqlite
      .prepare(`SELECT 1 FROM ${table} WHERE ${owner} = 'Admin' AND origin IS NOT NULL`)
      .all();
  expect(named("exercises", "creator")).toEqual([]);
  expect(named("quests", "author")).toEqual([]);
  expect(named("adventures", "author")).toEqual([]);
});

test("an adventure file writes its boss, its quests and itself as `received`", async () => {
  const made = await forge();
  const out = await a.app.adventure.adventureToFile(made.adventures);
  if (!out) throw new Error("nothing to send");
  const file = b.app.adventure.parseAdventureData(JSON.parse(JSON.stringify(out.file)));
  await b.app.adventure.importAdventure(file, { asCopy: false });
  for (const table of TABLES) {
    const { uuid } = row(a, table, made[table]);
    expect([table, originByUuid(b, table, uuid)]).toEqual([table, "received"]);
  }
});

test("the quest filed from an outing is `outing`", async () => {
  const walk = a.sqlite
    .prepare("SELECT id FROM exercises WHERE creator = 'Admin' AND locomotion IS NOT NULL LIMIT 1")
    .get() as { id: number };
  const id = await a.app.quests.createQuestFromOuting(
    { ...head("Evening walk"), exercises: [{ exercise: { id: walk.id } }] },
    1900,
  );
  expect(row(a, "quests", id).origin).toBe("outing");
});

test("an edit and a second import leave it alone, on both phones", async () => {
  const made = await forge();
  await receive(made);
  const uuid = row(a, "quests", made.quests).uuid;
  const theirs = b.sqlite.prepare("SELECT id FROM quests WHERE uuid = ?").get(uuid) as {
    id: number;
  };
  await a.app.exercises.updateUserExercise(made.exercises, draft(a, "Porch push, slow"));
  await a.app.quests.updateQuestMeta(made.quests, head("Iron dawn"));
  await b.app.quests.updateQuestMeta(theirs.id, head("Mine now"));
  expect(row(a, "exercises", made.exercises).origin).toBe("created");
  expect(row(a, "quests", made.quests).origin).toBe("created");
  expect(row(b, "quests", theirs.id).origin).toBe("received");

  // The hero's own quest coming back to the phone that made it.
  const out = await a.app.adventure.questToShare(made.quests);
  await a.app.quest.importQuest(a.app.quest.parseQuestData(JSON.parse(out.json)));
  expect(row(a, "quests", made.quests).origin).toBe("created");
});

test("a creation deleted, then received again, is `received`", async () => {
  const made = await forge();
  const uuid = row(a, "quests", made.quests).uuid;
  const out = await a.app.adventure.questToShare(made.quests);
  a.sqlite.prepare("DELETE FROM adventures WHERE id = ?").run(made.adventures);
  a.sqlite.prepare("DELETE FROM quests WHERE id = ?").run(made.quests);
  await a.app.quest.importQuest(a.app.quest.parseQuestData(JSON.parse(out.json)));
  expect(originByUuid(a, "quests", uuid)).toBe("received");
});
