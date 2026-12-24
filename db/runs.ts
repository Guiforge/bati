import { and, desc, eq, isNotNull } from "drizzle-orm";
import {
  type Bests,
  bestEfforts,
  COOPER_SECONDS,
  type CooperEffort,
  cooperEffort,
} from "@/src/gps/trace";
import { db, schema } from "./client";
import { countSessions, isMeasured } from "./completed";
import { withOutingGoal } from "./expeditions";
import { pointsOf } from "./gps";
import { getOutingHabit } from "./outingHabit";
import { listOutings } from "./outings";
import { getPreference, isStartingOut, preferences, setPreference } from "./preferences";
import { getQuestConfig, loadConfiguredQuest, saveQuestConfig } from "./questConfig";
import type { Locomotion } from "./schema";
import { Difficulty } from "./targets";

const { completedQuest, completedExercises } = schema;

/** An outing Bati measured: no mixed session, nothing typed. */
export type MeasuredRun = {
  uuid: string;
  performedAt: Date;
  metres: number;
  movingSeconds: number;
};

/** One row of the history, whatever was done: a session (`outing` null) or an outing. */
export type Practice = {
  performedAt: Date;
  outing: Locomotion | null;
  metres: number;
  /** Moving time, or how long it lasted when there is none (no GPS, a session). */
  seconds: number;
  /** Set when Bati measured the ground: only these have a pace. */
  measured: MeasuredRun | null;
};

/** Everything done, newest first, what was written down by hand included. */
export async function getPractice(): Promise<Practice[]> {
  const rows = await db
    .select({
      uuid: completedQuest.uuid,
      performedAt: completedQuest.performedAt,
      outing: completedQuest.outing,
      metres: completedQuest.leaguesM,
      movingSeconds: completedQuest.movingSeconds,
      durationSeconds: completedQuest.durationSeconds,
      byHand: completedQuest.byHand,
    })
    .from(completedQuest)
    .orderBy(desc(completedQuest.performedAt));
  return rows.map(
    ({ uuid, performedAt, outing, metres, movingSeconds, durationSeconds, byHand }) => ({
      performedAt,
      outing,
      metres: outing === null ? 0 : (metres ?? 0),
      seconds: (outing === null ? null : movingSeconds) ?? durationSeconds ?? 0,
      measured:
        uuid && outing && byHand === null && metres && movingSeconds
          ? { uuid, performedAt, metres, movingSeconds }
          : null,
    }),
  );
}

/** The outings of one kind that Bati measured. */
export const measuredOf = (rows: readonly Practice[], outing: Locomotion): MeasuredRun[] =>
  rows.flatMap((row) => (row.outing === outing && row.measured ? [row.measured] : []));

/** What was done in `rows`, added up. The pace reads `moved`, the measured part, and nothing else. */
export function totalOf(rows: readonly Practice[]) {
  const sum = (of: (row: Practice) => number) => rows.reduce((total, row) => total + of(row), 0);
  return {
    count: rows.length,
    metres: sum((r) => r.metres),
    seconds: sum((r) => r.seconds),
    moved: {
      metres: sum((r) => r.measured?.metres ?? 0),
      seconds: sum((r) => r.measured?.movingSeconds ?? 0),
    },
  };
}

/** The months of `year` that hold something, oldest first. */
export function byMonth(rows: readonly Practice[], year: number) {
  return Array.from({ length: 12 }, (_, m) => ({
    month: new Date(year, m, 1),
    ...totalOf(
      rows.filter(({ performedAt: at }) => at.getFullYear() === year && at.getMonth() === m),
    ),
  })).filter((month) => month.count > 0);
}

/** The years that hold something, oldest first. */
export const yearsOf = (rows: readonly Practice[]) =>
  [...new Set(rows.map((row) => row.performedAt.getFullYear()))].sort((a, b) => a - b);

/** Those years, added up. */
export const byYear = (rows: readonly Practice[]) =>
  yearsOf(rows).map((year) => ({
    year,
    ...totalOf(rows.filter((row) => row.performedAt.getFullYear() === year)),
  }));

/** What one trace holds: its best times, and the most ground in 12 elapsed minutes, in metres. */
export type RunBests = { times: Bests; twelve: number | null };

/**
 * `runBests`: each run's best times by uuid. A cache that can be read again from the traces, so it
 * is kept out of sync (`MERGED_PREFERENCES`).
 */
const BESTS_KEY = "runBests";

function parse(raw: string | null): unknown {
  try {
    return raw === null ? null : JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * The best times of every run, reading only the traces not read yet, one at a time and saved as
 * they go. `null` when `stopped` said so first: the next call resumes.
 */
export async function fillRunBests(
  runs: readonly MeasuredRun[],
  stopped: () => boolean,
): Promise<Record<string, RunBests> | null> {
  const stored = parse(await getPreference(BESTS_KEY));
  const cache = (typeof stored === "object" && stored !== null ? stored : {}) as Record<
    string,
    RunBests | undefined
  >;
  for (const run of runs) {
    // An entry from before `twelve` is a bare list of times: read again.
    if (cache[run.uuid]?.times) continue;
    // A breath between two traces, so the screen keeps answering taps.
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (stopped()) return null;
    const fixes = await pointsOf(run.uuid);
    const effort = cooperEffort(fixes);
    cache[run.uuid] = {
      times: bestEfforts(fixes),
      twelve: effort.status === "ok" ? Math.round(effort.metres) : null,
    };
    await setPreference(BESTS_KEY, JSON.stringify(cache));
  }
  return Object.fromEntries(runs.map((run) => [run.uuid, cache[run.uuid] as RunBests]));
}

/** The quickest of each distance across the runs. */
export function bestOfAll(all: Record<string, RunBests>): Bests {
  const pick = (i: 0 | 1 | 2) => {
    const times = Object.values(all).flatMap(({ times: t }) => t[i] ?? []);
    return times.length === 0 ? null : Math.min(...times);
  };
  return [pick(0), pick(1), pick(2)];
}

/** A test the hero confirmed. Its date is its session's; a deleted session's test is ignored. */
export type CooperTest = { uuid: string; metres: number };

const TESTS_KEY = "cooperTests";

export async function getCooperTests(): Promise<CooperTest[]> {
  const stored = parse(await getPreference(TESTS_KEY));
  if (!Array.isArray(stored)) return [];
  return stored.filter(
    (test): test is CooperTest =>
      typeof test?.uuid === "string" && typeof test?.metres === "number" && test.metres > 0,
  );
}

/**
 * `null` takes the test back. The list is written even when empty, never deleted: a missing row
 * would read as the other device being newer (db/merge.ts). Two tests confirmed on two phones
 * before a sync: the last writer wins.
 */
export async function setCooperTest(uuid: string, metres: number | null): Promise<void> {
  const rest = (await getCooperTests()).filter((test) => test.uuid !== uuid);
  const next = metres === null ? rest : [...rest, { uuid, metres: Math.round(metres) }];
  await setPreference(TESTS_KEY, JSON.stringify(next));
}

/**
 * Whether a 12 minute test may be proposed: never to a hero starting out, and only to one with a
 * running habit who has run 12 minutes in one go this month.
 */
export async function canTakeCooperTest(now = new Date()): Promise<boolean> {
  const [level, sessions, habit] = await Promise.all([
    preferences.getTrainingLevel(),
    countSessions(),
    getOutingHabit("run", now),
  ]);
  return (
    !isStartingOut(level, sessions) &&
    habit.usual !== null &&
    (habit.longestSeconds ?? 0) >= COOPER_SECONDS
  );
}

export type CooperCandidate = {
  uuid: string;
  /** The metres the hero confirmed, when they did. */
  confirmed: number | null;
  /** What the trace says, when nothing is confirmed yet. */
  effort: CooperEffort | null;
};

/**
 * What a session's page says about the test: `null` for anything but a measured run that set out
 * for 12 minutes, or that was confirmed. Never recognised on its own.
 */
export async function readCooperCandidate(
  sessionId: number,
  now = new Date(),
): Promise<CooperCandidate | null> {
  const [[session], sets, tests] = await Promise.all([
    db
      .select({ uuid: completedQuest.uuid })
      .from(completedQuest)
      .where(
        and(
          eq(completedQuest.id, sessionId),
          eq(completedQuest.outing, "run"),
          isMeasured(),
          isNotNull(completedQuest.leaguesM),
        ),
      ),
    db
      .select({ value: completedExercises.targetValue })
      .from(completedExercises)
      .where(
        and(eq(completedExercises.sessionId, sessionId), eq(completedExercises.targetType, "time")),
      ),
    getCooperTests(),
  ]);
  const uuid = session?.uuid;
  if (!uuid) return null;
  const confirmed = tests.find((test) => test.uuid === uuid)?.metres ?? null;
  if (confirmed !== null) return { uuid, confirmed, effort: null };
  if (sets.reduce((sum, set) => sum + (set.value ?? 0), 0) !== COOPER_SECONDS) return null;
  if (!(await canTakeCooperTest(now))) return null;
  return { uuid, confirmed: null, effort: cooperEffort(await pointsOf(uuid)) };
}

/**
 * The door to the test: the run is set to 12 minutes, the way Home's goal chip sets it
 * (`QuickActions`), and the GPS is turned back on, since without a trace there is no result. Both
 * stay set afterwards. Answers the run's quest, or `null` when there is none.
 */
export async function prepareCooperRun(): Promise<number | null> {
  const run = (await listOutings()).find((outing) => outing.exercise.locomotion === "run");
  if (!run) return null;
  const id = run.quest.id;
  const [saved, loaded] = await Promise.all([
    getQuestConfig(id),
    loadConfiguredQuest(id, Difficulty.Medium),
  ]);
  if (!loaded) return null;
  await saveQuestConfig(
    id,
    withOutingGoal(loaded.quest, saved ?? { level: Difficulty.Medium }, {
      type: "time",
      seconds: COOPER_SECONDS,
    }),
  );
  await preferences.setOutingGps(true);
  return id;
}
