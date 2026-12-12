import { and, eq, gte, isNotNull, isNull } from "drizzle-orm";
import { db, schema, transactionOrFallback } from "./client";
import { getPreference, setPreference } from "./preferences";
import { NON_REP_STYLE } from "./workUnits";
import { computeSessionXp, type XpSet } from "./xp";

const { completedExercises, completedQuest, exercises } = schema;

/**
 * Absent: the repair has not run on this database. Otherwise the XP given back and not yet
 * acknowledged, `"0"` once it is, or when there was none.
 */
const GIFT_KEY = "xpRepairGift";

/**
 * The clock that took the XP shipped in 1.13.0, on 2026-08-26, with the weights XP still uses.
 * Three weeks later, because a row does not say which version wrote it: a hero who had not
 * updated yet was paid by lighter weights, and reads like one who lost XP.
 */
const SINCE = new Date("2026-09-16T00:00:00Z");

/** Below this in all, nothing happens: not worth a word to the hero, so not worth a write. */
const SMALLEST_GIFT = 10;

/**
 * Every price changed since 3.0.1, as it was when these sessions were paid. Read at today's price, a
 * full session of jump squats would look underpaid, and burpees that lost XP would not. A hero can
 * skip versions, so a later migration that moves a price adds the old one here:
 * `db-xp-repair.test.ts` turns red until it does.
 */
const PRICE_THEN: Record<string, Partial<XpSet["exercise"]>> = {
  Burpee: { secondsPerRep: 5 },
  "Jump Squat": { secondsPerRep: 2 },
  "Scapular Pull-Up": { secondsPerRep: 2 },
  "Single-Leg Deadlift": { difficulty: "hard" },
  "Dead Hang": { difficulty: "easy" },
};

/** The measured workouts of that time, with their sets. Never an outing, a hand entry or a correction. */
async function loadSessions() {
  const rows = await db
    .select({
      id: completedQuest.id,
      paid: completedQuest.xpEarned,
      userLevel: completedQuest.userLevel,
      durationSeconds: completedQuest.durationSeconds,
      resultType: completedExercises.resultType,
      resultValue: completedExercises.resultValue,
      targetValue: completedExercises.targetValue,
      prescribedValue: completedExercises.prescribedValue,
      sides: completedExercises.sides,
      enName: exercises.enName,
      creator: exercises.creator,
      secondsPerRep: exercises.secondsPerRep,
      difficulty: exercises.difficulty,
      style: exercises.style,
    })
    .from(completedQuest)
    .innerJoin(completedExercises, eq(completedExercises.sessionId, completedQuest.id))
    .innerJoin(exercises, eq(exercises.id, completedExercises.exerciseId))
    .where(
      and(
        gte(completedQuest.performedAt, SINCE),
        isNotNull(completedQuest.durationSeconds),
        isNull(completedQuest.outing),
        isNull(completedQuest.leaguesM),
        isNull(completedQuest.byHand),
        isNull(completedQuest.setsEditedAt),
      ),
    );
  const sessions = new Map<number, typeof rows>();
  for (const row of rows) sessions.set(row.id, [...(sessions.get(row.id) ?? []), row]);
  return sessions;
}

type SavedSet =
  Awaited<ReturnType<typeof loadSessions>> extends Map<number, (infer R)[]> ? R : never;

/** What a saved session should have paid, or null when a set in it has no price to trust. */
function worth(sets: SavedSet[]): number | null {
  const [session] = sets;
  if (!session) return null;
  // A hero can change the tempo of their own movement after the session, and a mixed quest's
  // ground was paid by its trace: neither can be priced again from the row.
  if (sets.some((s) => s.creator !== "Admin" || s.style === NON_REP_STYLE)) return null;

  return computeSessionXp({
    sets: sets.map((s) => ({
      exercise: {
        secondsPerRep: s.secondsPerRep,
        difficulty: s.difficulty,
        style: s.style,
        perSide: s.sides === 2,
        ...PRICE_THEN[s.enName],
      },
      target: { type: s.resultType, value: s.prescribedValue ?? s.targetValue ?? s.resultValue },
      result: { type: s.resultType, value: s.resultValue },
    })),
    // The rest taken was never saved, so the whole clock stands in for it: the doubt goes to the hero.
    effortCeilingSeconds: session.durationSeconds ?? 0,
    userLevel: session.userLevel,
  });
}

/**
 * Give back, once, the XP that fast reps and long rests took away until 3.0.1
 * (`SPEED_ALLOWANCE`, `sessionClock`).
 *
 * A session only ever goes up, and sync keeps the larger XP of a session, so two devices cannot
 * pay it twice. A session that carried an oath or Triumph bonus may hide its loss under it and be
 * missed: never say that everything came back.
 *
 * Runs at launch before anything reads XP. The rows, the total and the mark that it ran are one
 * transaction: a launch killed halfway starts over.
 */
export async function repairUnderpaidSessions(): Promise<void> {
  if ((await getPreference(GIFT_KEY)) !== null) return;

  const owed: { id: number; xp: number; missing: number }[] = [];
  for (const [id, sets] of await loadSessions()) {
    const xp = worth(sets);
    const paid = sets[0]?.paid ?? 0;
    if (xp !== null && xp > paid) owed.push({ id, xp, missing: xp - paid });
  }
  const total = owed.reduce((sum, o) => sum + o.missing, 0);
  const given = total >= SMALLEST_GIFT ? owed : [];

  await transactionOrFallback(async (tx) => {
    for (const { id, xp } of given) {
      await tx.update(completedQuest).set({ xpEarned: xp }).where(eq(completedQuest.id, id));
    }
    await setPreference(GIFT_KEY, String(given.length > 0 ? total : 0), tx);
  });
}

/** The XP given back that the hero has not acknowledged yet, 0 when there is nothing to say. */
export async function getXpRepairGift(): Promise<number> {
  return Number((await getPreference(GIFT_KEY)) ?? 0);
}

export function closeXpRepairGift(): Promise<void> {
  return setPreference(GIFT_KEY, "0");
}
