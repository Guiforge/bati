import { and, desc, eq, gt, isNotNull, lt, lte, ne, type SQL, sql } from "drizzle-orm";
import type { LocationFix } from "@/modules/bati-location";
import { ROUTE, type RoutePoint, type RouteShape, startsTogether } from "@/src/gps/route";
import type { LngLat } from "@/src/gps/trace";
import { db, schema } from "./client";
import type { Locomotion } from "./schema";

const { gpsPoints, completedQuest } = schema;

/**
 * The scaled-integer codec, and the only place that knows the scales.
 *
 * Four consumers read these rows — the recap map, the history, the GPX exporter and the
 * orphan-resume recompute — and four copies of `/ 1e7` is how one of them ends up dividing by
 * 1e6 and drawing a track in the wrong hemisphere while the others look fine. Every read goes
 * through `decode`, every write through `encode`, and a property test round-trips them.
 */
export function encode(sessionId: string, fix: LocationFix) {
  return {
    sessionId,
    t: fix.t,
    latE7: Math.round(fix.lat * 1e7),
    lonE7: Math.round(fix.lon * 1e7),
    eleCm: fix.ele === null ? null : Math.round(fix.ele * 100),
    baroCm: fix.baro === null ? null : Math.round(fix.baro * 100),
    accDm: Math.round(fix.acc * 10),
    speedCms: fix.speed === null ? null : Math.round(fix.speed * 100),
    distFromPrevCm: Math.round(fix.distFromPrev * 100),
  };
}

export type GpsPointRow = ReturnType<typeof encode>;

export function decode(row: GpsPointRow): LocationFix {
  return {
    t: row.t,
    lat: row.latE7 / 1e7,
    lon: row.lonE7 / 1e7,
    ele: row.eleCm === null ? null : row.eleCm / 100,
    baro: row.baroCm === null ? null : row.baroCm / 100,
    acc: row.accDm / 10,
    speed: row.speedCms === null ? null : row.speedCms / 100,
    distFromPrev: row.distFromPrevCm / 100,
  };
}

/**
 * Write a batch of fixes.
 *
 * `INSERT OR IGNORE`: the primary key is `(sessionId, t)` and `t` is the system clock, which
 * steps backwards when the phone syncs time. One duplicate timestamp must cost one point, never
 * the whole batch — the alternative is a trace that stops mid-run for a reason nothing reports.
 */
export async function appendPoints(sessionId: string, fixes: readonly LocationFix[]) {
  if (fixes.length === 0) return;
  await db
    .insert(gpsPoints)
    .values(fixes.map((fix) => encode(sessionId, fix)))
    .onConflictDoNothing();
}

/**
 * Whether a single point is stored. One row, not a count: the backup screens only ask whether a
 * file they write would carry a trace of where the hero has been.
 */
export async function hasGpsHistory(): Promise<boolean> {
  const rows = await db.select({ t: gpsPoints.t }).from(gpsPoints).limit(1);
  return rows.length > 0;
}

/** Every fix of one session, in the order it arrived. */
export async function pointsOf(sessionId: string): Promise<LocationFix[]> {
  const rows = await db
    .select()
    .from(gpsPoints)
    .where(eq(gpsPoints.sessionId, sessionId))
    .orderBy(gpsPoints.t);
  return rows.map(decode);
}

/**
 * How many points a thumbnail is drawn from.
 *
 * A 50 px tile shows the *shape* of a run and nothing finer: at that size two points a second
 * apart are the same pixel. Forty-eight is enough for a loop to read as a loop and an
 * out-and-back as an out-and-back, and it is what keeps a six-hour walk's 21 600 fixes from
 * reaching a list that scrolls.
 */
const PREVIEW_POINTS = 48;

/**
 * A handful of points per session, for the journal's trace thumbnails.
 *
 * One query for the whole visible page rather than one per row: the history is a virtualized
 * list, and a read per card is the pattern `docs/architecture/performance.md` exists to forbid.
 * The thinning happens in SQLite — `ROW_NUMBER` against the session's own total, so every run is
 * reduced to about the same number of points whatever its length — because carrying every fix
 * into JS to throw 99 % of it away is the same cost with extra steps.
 *
 * Keyed by `uuid`, which is what `gps_points` is filed under: the integer `id` names the row in
 * the journal, the uuid names the run.
 */
export async function previewPathsFor(
  sessionIds: readonly string[],
): Promise<Map<string, LngLat[]>> {
  const paths = new Map<string, LngLat[]>();
  if (sessionIds.length === 0) return paths;

  const ids = sql.join(
    sessionIds.map((id) => sql`${id}`),
    sql`, `,
  );

  const rows = await db.all<{ sessionId: string; latE7: number; lonE7: number }>(sql`
    SELECT sessionId, latE7, lonE7 FROM (
      SELECT sessionId, latE7, lonE7,
             ROW_NUMBER() OVER (PARTITION BY sessionId ORDER BY t) - 1 AS n,
             COUNT(*)     OVER (PARTITION BY sessionId)             AS total
      FROM gps_points
      WHERE sessionId IN (${ids})
    )
    WHERE n % MAX(1, total / ${PREVIEW_POINTS}) = 0
    ORDER BY sessionId, n
  `);

  for (const row of rows) {
    const points = paths.get(row.sessionId) ?? [];
    points.push([row.lonE7 / 1e7, row.latE7 / 1e7]);
    paths.set(row.sessionId, points);
  }

  return paths;
}

/**
 * The newest past outings of one activity that started where today did, as route shapes. Two
 * queries, whatever the history: one row per outing with its first point (a primary-key seek
 * each, `gps_points` is keyed `(sessionId, t)`), then the points of at most `ROUTE.candidates` of
 * them, thinned in SQLite. `outing = locomotion` is the strict rule: a past mixed session is
 * never a candidate. `before` is a `Date`, drizzle stores seconds.
 */
export async function routeCandidates(
  locomotion: Locomotion,
  start: RoutePoint,
  before: Date,
  exclude: string,
): Promise<RouteShape[]> {
  const firstOf = (col: "latE7" | "lonE7") =>
    sql<
      number | null
    >`(SELECT g.${sql.raw(col)} FROM gps_points g WHERE g.sessionId = "completed_sessions"."uuid" ORDER BY g.t LIMIT 1)`;
  const rows = await db
    .select({
      id: completedQuest.uuid,
      performedAt: completedQuest.performedAt,
      latE7: firstOf("latE7"),
      lonE7: firstOf("lonE7"),
    })
    .from(completedQuest)
    .where(
      and(
        eq(completedQuest.outing, locomotion),
        gt(completedQuest.leaguesM, 0),
        isNotNull(completedQuest.uuid),
        ne(completedQuest.uuid, exclude),
        lt(completedQuest.performedAt, before),
      ),
    )
    .orderBy(desc(completedQuest.performedAt), desc(completedQuest.id));

  const near: { id: string; performedAt: Date }[] = [];
  for (const r of rows) {
    if (near.length === ROUTE.candidates) break;
    if (r.id === null || r.latE7 === null || r.lonE7 === null) continue;
    if (startsTogether(start, { lat: r.latE7 / 1e7, lon: r.lonE7 / 1e7 })) {
      near.push({ id: r.id, performedAt: r.performedAt });
    }
  }
  if (near.length === 0) return [];

  const ids = sql.join(
    near.map((c) => sql`${c.id}`),
    sql`, `,
  );
  const points = await db.all<{ sessionId: string; latE7: number; lonE7: number }>(sql`
    SELECT sessionId, latE7, lonE7 FROM (
      SELECT sessionId, latE7, lonE7,
             ROW_NUMBER() OVER (PARTITION BY sessionId ORDER BY t) - 1 AS n
      FROM gps_points
      WHERE sessionId IN (${ids})
    )
    WHERE n % ${sql.raw(String(ROUTE.stride))} = 0
    ORDER BY sessionId, n
  `);
  const byId = new Map<string, RoutePoint[]>();
  for (const p of points) {
    const list = byId.get(p.sessionId) ?? [];
    list.push({ lat: p.latE7 / 1e7, lon: p.lonE7 / 1e7 });
    byId.set(p.sessionId, list);
  }
  return near.map((c) => ({ ...c, points: byId.get(c.id) ?? [] }));
}

/**
 * One league is a kilometre here. The one place that knows the scale: the road's floors, the
 * oath's target and every "N leagues" a screen prints divide by this.
 *
 * It lives in `src/gps/track.ts` and is re-exported here, where its three readers already import
 * it from. The recap's league markers need the same number and must not reach a drizzle client
 * to get it: `src/gps/` is pure on purpose, and a copy of `1000` in the drawing code is exactly
 * the second source this app keeps finding in its own bug reports.
 */
export { METRES_PER_LEAGUE } from "@/src/gps/track";

/**
 * Leagues: the second currency, in metres.
 *
 * Summed over *sessions* rather than over fixes, and that is not a detail. A
 * `SUM(distFromPrevCm)` is exactly the sum `src/gps/track.ts` refuses: it counts drift while the
 * hero stood still, and it counts the length of a teleport the reducer broke the line at. It
 * also counted points no session owned — a run in progress, or one discarded before the next
 * sweep. One outing had two lengths, and the larger one grew the village.
 *
 * `completed_sessions.leaguesM` is what the reducer decided, written once at save. Metres and
 * never seconds; see docs/designs/expeditions.md.
 */
export async function totalLeaguesM(upTo?: Date): Promise<number> {
  const rows = await db
    .select({ m: sql<number>`coalesce(sum(${completedQuest.leaguesM}), 0)` })
    .from(completedQuest)
    .where(upTo ? lte(completedQuest.performedAt, upTo) : undefined);
  return rows[0]?.m ?? 0;
}

/** The leagues total, and the part of it this session brought. */
export type RoadStep = { totalM: number; sessionM: number };

/** Null when the session credited no ground: it moved nobody along the road. */
export async function roadStep(sessionId: number): Promise<RoadStep | null> {
  const [totalM, session] = await Promise.all([
    totalLeaguesM(),
    firstOuting(eq(completedQuest.id, sessionId)),
  ]);
  return session?.leaguesM ? { totalM, sessionM: session.leaguesM } : null;
}

/** What the session that owns a trace says about itself: which quest, when, how far, how long. */
export type OutingSession = {
  /** The row id, which is what the share screen is opened with. */
  id: number;
  questId: number | null;
  performedAt: Date;
  /** The reducer's metres, written once at save. Null on a session that measured no ground. */
  leaguesM: number | null;
  /**
   * The reducer's moving seconds, written once at save beside the metres. Null on a session that
   * measured no ground, and on every outing saved before 0046 — the recap says nothing about
   * their pace rather than replaying a trace it cannot prove is whole.
   */
  movingSeconds: number | null;
  /** The reducer's metres of climb, written at save beside them (0052). Null when unmeasured. */
  ascentM: number | null;
  /** How the ground was crossed, which decides whether it reads as a pace or a speed. */
  outing: Locomotion | null;
};

/**
 * The session behind a trace, found by the name the points are filed under.
 *
 * The recap is reached by `uuid` from two places and knows nothing else about the run, so
 * without this it had to re-derive the distance from the fixes — a third answer to "how far did
 * I go", next to the panel's and the village's. `leaguesM` is the one the road was paid in, and
 * it is what the recap prints.
 */
export function outingSession(sessionId: string): Promise<OutingSession | null> {
  return firstOuting(eq(completedQuest.uuid, sessionId));
}

/**
 * The newest outing of one activity that measured both ground and time: what the preview on
 * "Affichage des sorties" draws the panel from. A mixed quest stores no activity and is never it.
 */
export function lastOutingOf(locomotion: Locomotion): Promise<OutingSession | null> {
  return firstOuting(
    and(
      eq(completedQuest.outing, locomotion),
      gt(completedQuest.leaguesM, 0),
      gt(completedQuest.movingSeconds, 0),
    ),
  );
}

async function firstOuting(where: SQL | undefined): Promise<OutingSession | null> {
  const rows = await db
    .select({
      id: completedQuest.id,
      questId: completedQuest.questId,
      performedAt: completedQuest.performedAt,
      leaguesM: completedQuest.leaguesM,
      movingSeconds: completedQuest.movingSeconds,
      ascentM: completedQuest.ascentM,
      outing: completedQuest.outing,
    })
    .from(completedQuest)
    .where(where)
    .orderBy(desc(completedQuest.performedAt), desc(completedQuest.id))
    .limit(1);

  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    questId: row.questId ?? null,
    performedAt: row.performedAt,
    leaguesM: row.leaguesM ?? null,
    movingSeconds: row.movingSeconds ?? null,
    ascentM: row.ascentM ?? null,
    outing: row.outing ?? null,
  };
}

/**
 * Sessions whose points were written but whose row never was: the app died mid-run.
 *
 * Points are written while the session is still going, so a crash leaves a trace with no session
 * to belong to. Finding them is a query rather than a flag because a flag would be a second
 * writer for a fact the data already carries.
 */
export async function orphanedSessionIds(): Promise<string[]> {
  // A subquery rather than reading every uuid into JS and building a `NOT IN (...)` from it: that
  // list grows one entry per session for the life of the install, and this runs on every home
  // mount.
  const rows = await db
    .selectDistinct({ sessionId: gpsPoints.sessionId })
    .from(gpsPoints)
    .where(
      sql`${gpsPoints.sessionId} not in (select ${completedQuest.uuid} from ${completedQuest} where ${completedQuest.uuid} is not null)`,
    );
  return rows.map((r) => r.sessionId);
}

/** Drop a run the hero chose not to keep. Points are the only thing an orphan ever wrote. */
export async function deletePoints(sessionId: string): Promise<void> {
  await db.delete(gpsPoints).where(eq(gpsPoints.sessionId, sessionId));
}

/**
 * Throw away ground nothing will ever claim.
 *
 * Points are written every second while a session runs, so an app that dies mid-outing leaves a
 * trace with no session and no snapshot to resume from. Nobody is coming for those: they are not
 * in the journal, no screen can reach them, and they would still be summed into the leagues that
 * grow the High Road — a village built by a run that, as far as the hero is concerned, never
 * happened.
 *
 * `keep` is the session the recovery banner is offering, whose points are exactly the ones that
 * must survive. Passing it is not optional in practice: sweeping without it deletes the trace of
 * the run the hero is about to resume.
 */
export async function sweepOrphanedPoints(keep: string | null): Promise<number> {
  const orphans = (await orphanedSessionIds()).filter((id) => id !== keep);
  for (const id of orphans) await deletePoints(id);
  return orphans.length;
}
