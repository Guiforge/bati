import { and, inArray, sql } from "drizzle-orm";
import { FLAME_PIVOT } from "@/constants/flame";
import {
  type ChronicleExercise,
  type ChronicleKill,
  type ChronicleMonth,
  exerciseOfTheYear,
  killsByBoss,
  monthsBetween,
} from "./chroniclePanels";
import { db, schema } from "./client";
import { countsAsSession } from "./completed";
import { longestPathClimbedBetween, type MovementRef } from "./exercises";
import {
  getBossKills,
  getOldestSessionAt,
  getPeriodFigures,
  longestOutingBetween,
  type PeriodFigures,
  periodWindow,
} from "./journal";
import type { Locomotion } from "./schema";
import { getPausePeriods, getWeeklyQuota, longestFlameSince } from "./streaks";
import { calculateLevelFromXp, getTotalXp } from "./userLevel";
import { getVillageTier, type VillageTier } from "./village";

const { completedQuest } = schema;

/** How far back a day's flame looks: its own week and the one before it. */
const FLAME_LOOKBACK_MS = 14 * 24 * 60 * 60 * 1000;

export type ChronicleWindow = { year: number; from: Date; to: Date };

/**
 * The year a chronicle is about, or null outside December and January. December is the year so
 * far, because that is when such a recap is shared; January is the year just finished, whole.
 */
export function chronicleWindow(now: Date): ChronicleWindow | null {
  const month = now.getMonth();
  if (month === 11) {
    const year = now.getFullYear();
    return { year, from: new Date(year, 0, 1), to: now };
  }
  if (month === 0) {
    const year = now.getFullYear() - 1;
    return {
      year,
      from: new Date(year, 0, 1),
      to: new Date(new Date(year + 1, 0, 1).getTime() - 1),
    };
  }
  return null;
}

/** How long the finished month is offered, from the first of the next one. */
const MONTH_OPEN_DAYS = 7;
/** Under this many sessions a month is not offered, and nothing says so. */
const MONTH_MIN_SESSIONS = 3;

/** The month just finished, for its first days after. The year's own chronicle takes its place. */
function monthWindow(now: Date): ChronicleWindow | null {
  if (chronicleWindow(now) || now.getDate() > MONTH_OPEN_DAYS) return null;
  const from = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const to = new Date(new Date(now.getFullYear(), now.getMonth(), 1).getTime() - 1);
  return { year: from.getFullYear(), from, to };
}

export type Chronicle = {
  year: number;
  /** The first of January, or the hero's first session when they arrived during the year. */
  since: Date;
  to: Date;
  figures: PeriodFigures;
  bosses: number;
  /** The longest lit run inside the year, in days: a run carried over from December is cut there. */
  longestFlame: number;
  /** The tier the village stood at when the window closed, not today's. */
  villageTier: VillageTier;
  /** The tier it stood at when the window opened: the first one for a hero who arrived during it. */
  startTier: VillageTier;
  /** From `since`'s month to the last: their sum is the figures' quests and outings. */
  months: ChronicleMonth[];
  exercise: ChronicleExercise | null;
  /** One per boss; their `times` add up to `bosses`. */
  kills: ChronicleKill[];
  feat: ChronicleFeat | null;
};

/** The year's one big thing: a whole path climbed, else the longest outing out of several. */
export type ChronicleFeat =
  | { kind: "path"; root: MovementRef; summit: MovementRef }
  | { kind: "outing"; metres: number; at: Date; outing: Locomotion };

async function featOf(from: Date, to: Date, outings: number): Promise<ChronicleFeat | null> {
  const path = await longestPathClimbedBetween(from, to);
  if (path) return { kind: "path", ...path };
  // Out of a single one, "the longest" says nothing.
  const outing = outings >= 2 ? await longestOutingBetween(from, to) : null;
  return outing?.outing
    ? { kind: "outing", metres: outing.value, at: outing.at, outing: outing.outing }
    : null;
}

/**
 * The chronicle the Journal offers today: this month's window, when it holds a session. The door
 * is never drawn on a year with nothing in it, so the empty screen behind it is a deep link's.
 */
export async function chronicleToOpen(now: Date): Promise<ChronicleWindow | null> {
  const window = chronicleWindow(now);
  if (!window) return null;
  const [row] = await db
    .select({ id: completedQuest.id })
    .from(completedQuest)
    .where(periodWindow(window.from, window.to))
    .limit(1);
  return row ? window : null;
}

/** What the figures call a session: a workout written down by hand is in neither. */
const told = () =>
  sql<number>`(${completedQuest.outing} IS NOT NULL OR ${completedQuest.byHand} IS NULL)`;

/** The month the Journal offers today, when it holds enough sessions to make a picture. */
export async function monthToOpen(now: Date): Promise<ChronicleWindow | null> {
  const window = monthWindow(now);
  if (!window) return null;
  const rows = await db
    .select({ id: completedQuest.id })
    .from(completedQuest)
    .where(and(periodWindow(window.from, window.to), told()))
    .limit(MONTH_MIN_SESSIONS);
  return rows.length === MONTH_MIN_SESSIONS ? window : null;
}

/** The figures of a year, or of a month, every one of them over the same window. Null with no session in it. */
export async function getChronicle({ year, from, to }: ChronicleWindow): Promise<Chronicle | null> {
  // From two weeks before the year: a day's flame looks that far back, so the 1st of January is
  // lit or not as the hero saw it, though December's days are not counted.
  const rows = await db
    .select({
      at: completedQuest.performedAt,
      counts: sql<number>`${countsAsSession()}`,
      told: told(),
    })
    .from(completedQuest)
    .where(periodWindow(new Date(from.getTime() - FLAME_LOOKBACK_MS), to))
    .orderBy(completedQuest.performedAt);
  const first = rows.find((r) => r.at >= from)?.at;
  if (!first) return null;
  // The flame reads only what counts as showing up, as every other flame does: a walk to the
  // letterbox is in the year's sessions and not in its flame.
  const dates = rows.filter((r) => Number(r.counts) === 1).map((r) => r.at);

  const [figures, kills, quota, pauses, xp, startXp, oldest, exercise] = await Promise.all([
    getPeriodFigures(from, to),
    getBossKills(),
    getWeeklyQuota(),
    getPausePeriods(),
    getTotalXp(to),
    getTotalXp(new Date(from.getTime() - 1)),
    getOldestSessionAt(),
    exerciseOfTheYear(from, to),
  ]);

  // A kill is dated by the session that finished it, as every other figure is: a run is stamped
  // when it was saved, and a session begun at 23:40 on the 31st is the old year's, boss and all.
  const killing = kills.flatMap((k) => (k.sessionId == null ? [] : [k.sessionId]));
  const startedAt = new Map(
    (killing.length === 0
      ? []
      : await db
          .select({ id: completedQuest.id, at: completedQuest.performedAt })
          .from(completedQuest)
          .where(inArray(completedQuest.id, killing))
    ).map((r) => [r.id, r.at]),
  );

  const felled = kills.filter((k) => {
    const at = (k.sessionId != null && startedAt.get(k.sessionId)) || k.felledAt;
    return at >= from && at <= to;
  });
  const since = oldest && oldest < from ? from : first;
  const sessions = rows.filter((r) => r.at >= from && Number(r.told) === 1).map((r) => r.at);

  return {
    year,
    since,
    to,
    figures,
    bosses: felled.length,
    longestFlame: longestFlameSince(dates, quota, from, to, FLAME_PIVOT, pauses),
    villageTier: getVillageTier(calculateLevelFromXp(xp)),
    startTier: getVillageTier(calculateLevelFromXp(startXp)),
    months: monthsBetween(sessions, since, to),
    exercise,
    kills: killsByBoss(felled),
    feat: await featOf(from, to, figures.outings),
  };
}
