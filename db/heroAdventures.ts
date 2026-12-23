import { and, asc, desc, eq, inArray, isNotNull, or } from "drizzle-orm";
import {
  ADVENTURE_ASSETS,
  type AdventureAssetKey,
  type BossAssetKey,
  getBossKey,
} from "@/constants/assetMap";
import { invalidateAdventures } from "./adventures";
import { clip } from "./bossVoice";
import { db, schema, type TransactionTx, transactionOrFallback } from "./client";
import { nextEditStamp } from "./completed";
import { type QuestTemplate, USER_QUEST_AUTHOR } from "./quests";
import { ADMIN_CREATOR, type CreationOrigin, type MuscleCode } from "./schema";
import { uuidv7 } from "./uuid";

/**
 * The one writer of the hero's adventures. An adventure of the hero is a row of `adventures` with
 * `author = 'hero'`, like a quest of the hero is a row of `quests`. It is never deleted: retiring
 * is an edit (`isActive = 0`), so a run, a fight or a victory that names it keeps a row to name.
 */
const {
  adventureRuns,
  adventures,
  adventureSteps,
  bossFights,
  completedQuest,
  heroBosses,
  quests,
} = schema;

export const MIN_STEPS = 2;
export const MAX_STEPS = 8;
export const MAX_TITLE = 60;
export const MAX_DESCRIPTION = 280;
export const MAX_STEP_TEXT = 160;

/** The `adventures.sortOrder` of every hero row: after the game's, ordered by `updatedAt` in the gallery. */
const HERO_SORT_ORDER = 1000;

export type HeroAdventureDraft = {
  title: string;
  description: string;
  /** A bundled cover key, or a `data:` photo the hero chose. */
  imagePath: string;
  /**
   * A boss is a painted monster picked as it is (`monster`), or one the hero created
   * (`heroBoss`, its `hero_bosses.uuid`; `monster` is then that boss's painted monster).
   */
  end: { kind: "route" } | { kind: "boss"; monster: BossAssetKey; heroBoss?: string };
  steps: { questId: number; narrative: string; outro: string }[];
};

/** A monster a hero can pick: a seeded boss adventure, read from the content and not from a table in code. */
export type Monster = {
  key: BossAssetKey;
  bossImagePath: string;
  weakness: MuscleCode | null;
  resistance: MuscleCode | null;
};

/**
 * Every bundled painted boss, one per key, in the content's order. A seventh seeded monster appears
 * here on its own.
 */
export async function listMonsters(): Promise<Monster[]> {
  const rows = await db
    .select({
      bossImagePath: adventures.bossImagePath,
      weakness: adventures.bossWeaknessMuscle,
      resistance: adventures.bossResistanceMuscle,
    })
    .from(adventures)
    .where(
      and(
        eq(adventures.author, ADMIN_CREATOR),
        eq(adventures.kind, "boss"),
        isNotNull(adventures.bossImagePath),
      ),
    )
    .orderBy(asc(adventures.sortOrder), asc(adventures.id));
  const seen = new Set<BossAssetKey>();
  const monsters: Monster[] = [];
  for (const r of rows) {
    const key = getBossKey(r.bossImagePath);
    if (!key || !r.bossImagePath || seen.has(key)) continue;
    seen.add(key);
    monsters.push({
      key,
      bossImagePath: r.bossImagePath,
      weakness: r.weakness,
      resistance: r.resistance,
    });
  }
  return monsters;
}

/** How many seeded monsters every hero may pick from the start: the ones met first in the game. */
export const STARTER_MONSTERS = 2;

/**
 * The monsters the editor offers: the first two by `sortOrder`, plus any the hero has already
 * beaten (a finished run, or the live fight's `defeatedAt`, the two records `getBossBanners`
 * reads), so the editor does not show a monster before the game has. A hero's own photos are
 * the main way to make a boss. This only trims the *offer*: `listMonsters` still resolves every
 * monster, so an adventure saved or imported with a hidden one keeps working.
 */
export async function listOfferedMonsters(): Promise<Monster[]> {
  const all = await listMonsters();
  if (all.length <= STARTER_MONSTERS) return all;
  const beaten = await db
    .select({ bossImagePath: adventures.bossImagePath })
    .from(adventures)
    .leftJoin(bossFights, eq(bossFights.adventureId, adventures.id))
    .leftJoin(
      adventureRuns,
      and(eq(adventureRuns.adventureId, adventures.id), eq(adventureRuns.status, "finished")),
    )
    .where(
      and(
        eq(adventures.author, ADMIN_CREATOR),
        eq(adventures.kind, "boss"),
        or(isNotNull(bossFights.defeatedAt), isNotNull(adventureRuns.id)),
      ),
    );
  const keys = new Set(beaten.map((r) => getBossKey(r.bossImagePath)));
  return all.filter((m, i) => i < STARTER_MONSTERS || keys.has(m.key));
}

export async function monsterOf(key: BossAssetKey): Promise<Monster | null> {
  return (await listMonsters()).find((m) => m.key === key) ?? null;
}

/**
 * The quests of the 8 most recent sessions that still have one, oldest first, duplicates kept in the
 * order played: the editor's "start from your last sessions". Empty under 2, nothing to build from.
 */
export async function recentSessionQuests(): Promise<number[]> {
  const rows = await db
    .select({ questId: quests.id })
    .from(completedQuest)
    .innerJoin(quests, eq(quests.id, completedQuest.questId))
    .orderBy(desc(completedQuest.performedAt), desc(completedQuest.id))
    .limit(MAX_STEPS);
  return rows.length < MIN_STEPS ? [] : rows.map((r) => r.questId).reverse();
}

/** A step that is the hero's own quest runs as written (`resolveSlot`, `substitute: false`): it can work a spared zone. */
export function worksSparedZone(quest: QuestTemplate, spared: ReadonlySet<number>): boolean {
  return (
    quest.author === USER_QUEST_AUTHOR && quest.exercises.some((s) => spared.has(s.exerciseId))
  );
}

const clamp = (text: string, max: number) => clip(text.trim(), max);

/** A cover is one of the bundled keys or a photo, which the picture field encodes as a JPEG data URI. */
const isCover = (value: string) =>
  Object.hasOwn(ADVENTURE_ASSETS, value) || value.startsWith("data:image/");

type Clean = {
  title: string;
  description: string;
  imagePath: string;
  steps: { questId: number; narrative: string; outro: string }[];
};

function clean(draft: HeroAdventureDraft): Clean {
  const title = clamp(draft.title, MAX_TITLE);
  if (!title) throw new Error("Adventure needs a title");
  if (draft.steps.length < MIN_STEPS || draft.steps.length > MAX_STEPS) {
    throw new Error(`Adventure needs ${MIN_STEPS} to ${MAX_STEPS} steps`);
  }
  if (!isCover(draft.imagePath)) throw new Error("Unknown adventure cover");
  return {
    title,
    description: clamp(draft.description, MAX_DESCRIPTION),
    imagePath: draft.imagePath,
    steps: draft.steps.map((s) => ({
      questId: s.questId,
      narrative: clamp(s.narrative, MAX_STEP_TEXT),
      outro: clamp(s.outro, MAX_STEP_TEXT),
    })),
  };
}

/**
 * The columns that depend on how the adventure ends. `exec` reads the boss of a file import on its
 * own transaction, where the boss it just created is the only place it exists.
 */
async function endColumns(end: HeroAdventureDraft["end"], exec: Exec = db) {
  if (end.kind === "route") {
    return {
      kind: "route",
      bossImagePath: null,
      bossWeaknessMuscle: null,
      bossResistanceMuscle: null,
      heroBossUuid: null,
    } as const;
  }
  if (end.heroBoss) {
    const [boss] = await exec
      .select()
      .from(heroBosses)
      .where(eq(heroBosses.uuid, end.heroBoss))
      .limit(1);
    if (!boss) throw new Error("Unknown boss");
    // The fight reads the boss itself (`bossLook`); these keep the row readable on its own.
    return {
      kind: "boss",
      bossImagePath: boss.monster,
      bossWeaknessMuscle: boss.weaknessMuscle,
      bossResistanceMuscle: boss.resistanceMuscle,
      heroBossUuid: boss.uuid,
    } as const;
  }
  const monster = await monsterOf(end.monster);
  if (!monster) throw new Error("Unknown monster");
  return {
    kind: "boss",
    bossImagePath: monster.bossImagePath,
    bossWeaknessMuscle: monster.weakness,
    bossResistanceMuscle: monster.resistance,
    heroBossUuid: null,
  } as const;
}

/** The hero's text sits in every language column, the same in each. */
const texts = (t: string) => ({ en: t, fr: t, de: t, es: t, ru: t, zh: t });

function titleColumns(c: Clean) {
  const title = texts(c.title);
  const description = texts(c.description);
  return {
    enTitle: title.en,
    frTitle: title.fr,
    deTitle: title.de,
    esTitle: title.es,
    ruTitle: title.ru,
    zhTitle: title.zh,
    enDescription: description.en,
    frDescription: description.fr,
    deDescription: description.de,
    esDescription: description.es,
    ruDescription: description.ru,
    zhDescription: description.zh,
    imagePath: c.imagePath,
  };
}

function stepColumns(step: Clean["steps"][number]) {
  return {
    enNarrative: step.narrative,
    frNarrative: step.narrative,
    deNarrative: step.narrative,
    esNarrative: step.narrative,
    ruNarrative: step.narrative,
    zhNarrative: step.narrative,
    enOutroNarrative: step.outro,
    frOutroNarrative: step.outro,
    deOutroNarrative: step.outro,
    esOutroNarrative: step.outro,
    ruOutroNarrative: step.outro,
    zhOutroNarrative: step.outro,
  };
}

/** The connection a write runs on: `db`, or the transaction of a caller that owns one (the file import). */
type Exec = typeof db | TransactionTx;

/** On the caller's transaction when it has one, else on a transaction of our own. */
function inTransaction<T>(exec: Exec | undefined, fn: (tx: Exec) => Promise<T>): Promise<T> {
  return exec ? fn(exec) : transactionOrFallback(fn);
}

async function assertQuestsExist(questIds: readonly number[], exec: Exec = db): Promise<void> {
  const unique = [...new Set(questIds)];
  const found = await exec.select({ id: quests.id }).from(quests).where(inArray(quests.id, unique));
  if (found.length !== unique.length) throw new Error("A step names a quest that does not exist");
}

export async function hasActiveRun(adventureId: number, exec: Exec = db): Promise<boolean> {
  const rows = await exec
    .select({ id: adventureRuns.id })
    .from(adventureRuns)
    .where(and(eq(adventureRuns.adventureId, adventureId), eq(adventureRuns.status, "active")))
    .limit(1);
  return rows.length > 0;
}

/** Throws unless the row is the hero's; returns its stored end kind. */
async function assertHeroAdventure(id: number, exec: Exec = db): Promise<string> {
  const [row] = await exec
    .select({ author: adventures.author, kind: adventures.kind })
    .from(adventures)
    .where(eq(adventures.id, id))
    .limit(1);
  if (row?.author !== USER_QUEST_AUTHOR) throw new Error("Not an adventure of the hero");
  return row.kind;
}

/**
 * `uuid` and `exec` are there for the file import only. With `exec` the body runs on the caller's
 * transaction and opens none (`transactionOrFallback` queues, and an inner call would wait on the
 * outer one forever); the caller then calls `invalidateAdventures()` after its commit.
 */
export async function createHeroAdventure(
  draft: HeroAdventureDraft,
  { uuid, exec, origin = "created" }: { uuid?: string; exec?: Exec; origin?: CreationOrigin } = {},
): Promise<number> {
  const c = clean(draft);
  // `endColumns` reads the seeded monsters on `db` (content no import writes) and a hero boss on `exec`.
  const end = await endColumns(draft.end, exec);
  await assertQuestsExist(
    c.steps.map((s) => s.questId),
    exec,
  );
  const first = c.steps[0];
  if (!first) throw new Error("Adventure needs steps");

  const id = await inTransaction(exec, async (tx) => {
    const [row] = await tx
      .insert(adventures)
      .values({
        ...titleColumns(c),
        ...end,
        author: USER_QUEST_AUTHOR,
        uuid: uuid ?? uuidv7(),
        origin,
        questId: first.questId,
        sortOrder: HERO_SORT_ORDER,
        isActive: 1,
        bossTotalHp: null,
      })
      .returning({ id: adventures.id });
    if (!row) throw new Error("Failed to create adventure");
    await tx.insert(adventureSteps).values(
      c.steps.map((s, stepIndex) => ({
        adventureId: row.id,
        stepIndex,
        questId: s.questId,
        imagePath: null,
        ...stepColumns(s),
      })),
    );
    return row.id;
  });
  if (!exec) invalidateAdventures();
  return id;
}

/**
 * Rewrite an adventure of the hero. Never touches `isActive`: editing a retired adventure (reachable
 * while a run of it is active here) keeps it retired, so do not share an insert-shaped "whole row"
 * helper with `createHeroAdventure`.
 *
 * With a run under way the steps and the end are frozen: the quests and the end of the draft are
 * ignored, and only the texts, the cover and the title change, the step texts by position. The
 * boss itself is edited on its own (`db/heroBosses.ts`) and so stays editable under a run.
 *
 * ponytail: a fight kept after a left partie keeps the pool of the old steps (PARK-1). Fix (c)
 * rescales it to the new pool keeping the fraction of HP already taken, if a hero reports it.
 */
export async function updateHeroAdventure(
  id: number,
  draft: HeroAdventureDraft,
  exec?: Exec,
): Promise<void> {
  await assertHeroAdventure(id, exec);
  const c = clean(draft);
  const frozen = await hasActiveRun(id, exec);
  const end = frozen ? null : await endColumns(draft.end, exec);
  if (!frozen) {
    await assertQuestsExist(
      c.steps.map((s) => s.questId),
      exec,
    );
  }
  const first = c.steps[0];
  if (!first) throw new Error("Adventure needs steps");

  await inTransaction(exec, async (tx) => {
    await tx
      .update(adventures)
      .set({
        ...titleColumns(c),
        ...(end ? { ...end, questId: first.questId } : {}),
        updatedAt: nextEditStamp(adventures.updatedAt),
      })
      .where(eq(adventures.id, id));

    if (!frozen) {
      await tx.delete(adventureSteps).where(eq(adventureSteps.adventureId, id));
      await tx.insert(adventureSteps).values(
        c.steps.map((s, stepIndex) => ({
          adventureId: id,
          stepIndex,
          questId: s.questId,
          imagePath: null,
          ...stepColumns(s),
        })),
      );
      return;
    }
    // An update by position, never a delete and insert: the run copied the steps' quests.
    const rows = await tx
      .select({ id: adventureSteps.id })
      .from(adventureSteps)
      .where(eq(adventureSteps.adventureId, id))
      .orderBy(asc(adventureSteps.stepIndex));
    for (const [i, row] of rows.entries()) {
      const step = c.steps[i];
      if (!step) break;
      await tx.update(adventureSteps).set(stepColumns(step)).where(eq(adventureSteps.id, row.id));
    }
  });
  if (!exec) invalidateAdventures();
}

/**
 * The hero's adventure with this uuid, retired included. An Admin adventure has no uuid and is
 * never matched: the filter is on the author too.
 */
export async function findHeroAdventureByUuid(
  uuid: string,
  exec: Exec = db,
): Promise<{ id: number; title: string } | null> {
  const [row] = await exec
    .select({ id: adventures.id, title: adventures.enTitle })
    .from(adventures)
    .where(and(eq(adventures.author, USER_QUEST_AUTHOR), eq(adventures.uuid, uuid)))
    .limit(1);
  return row ?? null;
}

/**
 * An adventure from a file. Already here by uuid (retired included) and no run of it under way:
 * updated in place and brought back (`isActive = 1`, a re-import brings it back). A run under way:
 * written beside it under a fresh uuid, because its steps are frozen. Else created under the
 * file's uuid. Runs on the caller's transaction; the caller invalidates after the commit.
 */
export async function fileHeroAdventure(
  draft: HeroAdventureDraft,
  uuid: string,
  exec: TransactionTx,
): Promise<{ id: number; updated: boolean }> {
  const here = await findHeroAdventureByUuid(uuid, exec);
  if (!here)
    return {
      id: await createHeroAdventure(draft, { uuid, exec, origin: "received" }),
      updated: false,
    };
  // Checked again here, in the transaction: the preview read "copy" earlier, and the unique index
  // on `adventures.uuid` would otherwise be what says no.
  if (await hasActiveRun(here.id, exec)) {
    return {
      id: await createHeroAdventure(draft, { uuid: uuidv7(), exec, origin: "received" }),
      updated: false,
    };
  }
  await updateHeroAdventure(here.id, draft, exec);
  await exec.update(adventures).set({ isActive: 1 }).where(eq(adventures.id, here.id));
  return { id: here.id, updated: true };
}

/** Retire: the row stays with `isActive = 0`, nothing deleted, no tombstone. Refused while a run is under way. */
export async function retireHeroAdventure(id: number): Promise<void> {
  await assertHeroAdventure(id);
  if (await hasActiveRun(id))
    throw new Error("Leave the playthrough before retiring the adventure");
  await db
    .update(adventures)
    .set({ isActive: 0, updatedAt: nextEditStamp(adventures.updatedAt) })
    .where(eq(adventures.id, id));
  invalidateAdventures();
}

/**
 * What the editor opens on: the raw rows, so the "on the way back" texts and the monster survive a
 * save (the detail reader carries neither). `questId` is as stored, a step whose quest is gone
 * included; the editor decides what to show of it. `frozen`: a run is under way.
 */
export async function loadHeroAdventureDraft(
  id: number,
): Promise<(HeroAdventureDraft & { frozen: boolean; uuid: string | null }) | null> {
  const [row] = await db.select().from(adventures).where(eq(adventures.id, id)).limit(1);
  if (!row || row.author !== USER_QUEST_AUTHOR) return null;
  const steps = await db
    .select()
    .from(adventureSteps)
    .where(eq(adventureSteps.adventureId, id))
    .orderBy(asc(adventureSteps.stepIndex));
  const key = getBossKey(row.bossImagePath);
  const monster = row.kind === "boss" ? (key ?? (await listMonsters())[0]?.key ?? null) : null;
  // A boss that is gone (sync can lag a deletion) leaves the adventure on its painted monster.
  const [boss] = row.heroBossUuid
    ? await db
        .select({ monster: heroBosses.monster })
        .from(heroBosses)
        .where(eq(heroBosses.uuid, row.heroBossUuid))
        .limit(1)
    : [];
  const heroBoss = boss ? row.heroBossUuid : null;
  const cover =
    row.imagePath && isCover(row.imagePath)
      ? row.imagePath
      : (Object.keys(ADVENTURE_ASSETS)[0] as AdventureAssetKey);
  return {
    title: row.enTitle,
    description: row.enDescription,
    imagePath: cover,
    end: monster ? { kind: "boss", monster, ...(heroBoss ? { heroBoss } : {}) } : { kind: "route" },
    steps: steps.map((s) => ({
      questId: s.questId,
      narrative: s.enNarrative,
      outro: s.enOutroNarrative,
    })),
    frozen: await hasActiveRun(id),
    uuid: row.uuid,
  };
}
