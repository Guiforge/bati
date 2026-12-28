import { and, eq, inArray, sql } from "drizzle-orm";
import { SERIES } from "@/constants/adventureShelves";
import { db, schema } from "./client";
import { loadDeclared } from "./goalStart";
import { SAYS_NOTHING_BELOW, setMetSql } from "./progress";
import { ADMIN_CREATOR, type QuestTargetType } from "./schema";

const { adventureRuns, adventures } = schema;

/** Where an adventure of a series stands for this hero, see docs/gameplay/adventures.md § Chapters. */
export type Chapter = {
  adventure: typeof adventures.$inferSelect;
  number: number;
  /** The chapter before. */
  after: typeof adventures.$inferSelect;
  /** It has a run, whatever became of it. */
  begun: boolean;
  /**
   * The hero does better to play the chapter before first. Advice, never a lock: the page still
   * starts this one.
   */
  waiting: boolean;
  /** Open on the journal alone: neither chapter was ever played to the end or begun. */
  byJournal: boolean;
};

/**
 * Three sets of `movement` at `value` in one session, or one clean session on a rung above it.
 * `itself`: only the first counts.
 */
export async function reached(
  movement: string,
  type: QuestTargetType,
  value: number,
  itself = false,
): Promise<boolean> {
  const [row] = await db.all<{ ok: number }>(sql`
    WITH RECURSIVE
      base(id) AS (SELECT id FROM exercises WHERE enName = ${movement} AND creator = ${ADMIN_CREATOR}),
      above(id) AS (
        SELECT id FROM exercises WHERE prerequisiteExerciseId IN (SELECT id FROM base)
        UNION
        SELECT e.id FROM exercises e JOIN above a ON e.prerequisiteExerciseId = a.id
      )
    SELECT EXISTS (
      SELECT 1 FROM completed_exercises
      WHERE exerciseId IN (SELECT id FROM base) AND resultType = ${type} AND resultValue >= ${value}
      GROUP BY sessionId HAVING COUNT(*) >= 3
    ) OR EXISTS (
      SELECT 1 FROM completed_exercises
      WHERE ${itself ? 0 : 1} AND exerciseId IN (SELECT id FROM above) AND ladderNeutral = 0
        ${type === "time" ? sql`AND exerciseId NOT IN (SELECT id FROM exercises WHERE enName IN ${[...SAYS_NOTHING_BELOW]})` : sql``}
      GROUP BY sessionId HAVING MIN(${setMetSql}) = 1
    ) AS ok`);
  return row?.ok === 1;
}

/**
 * Every later chapter of the game, read from the runs and the journal. Nothing is stored, so a
 * deleted session corrects this too, and a second phone (runs stay on theirs) opens by the journal.
 *
 * Once a chapter has a run, even one left, it never waits again. While the chapter before is under
 * way it does wait, whatever the journal says: the journal's threshold falls in the middle of it.
 */
export async function listChapters(): Promise<Chapter[]> {
  const titles = Object.entries(SERIES).flatMap(([title, { after }]) => [title, after]);
  const rows = await db
    .select()
    .from(adventures)
    .where(and(eq(adventures.author, ADMIN_CREATOR), inArray(adventures.enTitle, titles)));
  const byTitle = new Map(rows.map((row) => [row.enTitle, row]));
  const runs = await db
    .select({ adventureId: adventureRuns.adventureId, status: adventureRuns.status })
    .from(adventureRuns);
  const { holds } = await loadDeclared();
  const has = (id: number, status?: "active" | "finished") =>
    runs.some((r) => r.adventureId === id && (status === undefined || r.status === status));

  const chapters = await Promise.all(
    Object.entries(SERIES).map(async ([title, { chapter, after, opens }]) => {
      const adventure = byTitle.get(title);
      const previous = byTitle.get(after);
      if (!adventure || !previous) return null;
      const begun = has(adventure.id);
      const played = begun || has(previous.id, "finished");
      const byJournal =
        !played &&
        !has(previous.id, "active") &&
        (await reached(opens.movement, opens.type, opens.value));
      // They said they can already do what opens it, even in the middle of the chapter before.
      const declared = opens.type === "time" && (holds.get(opens.movement) ?? 0) >= opens.value;
      return {
        adventure,
        number: chapter,
        after: previous,
        begun,
        waiting: !played && !byJournal && !declared,
        byJournal,
      };
    }),
  );
  return chapters.filter((c) => c !== null);
}
