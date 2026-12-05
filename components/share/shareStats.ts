import type { TFunction } from "i18next";
import { formatHoursMinutes } from "@/components/journal/journalFormat";
import { HIDDEN_ENDS_M, trimEnds } from "@/components/journal/tracePreview";
import { formatDistance, formatElevation, formatRate } from "@/constants/distanceFormat";
import type { RateKind } from "@/constants/outingDisplay";
import { formatDuration } from "@/db";
import type { Chronicle } from "@/db/chronicle";
import type { CompletedSession } from "@/db/completed";
import type { DistanceUnit } from "@/db/preferences";
import { formatCount } from "@/db/targets";
import { TIER_NAMES } from "@/db/village";
import type { LngLat } from "@/src/gps/trace";
import type { AppLanguage } from "@/src/i18n/deviceLanguage";

export type ShareStat = { value: string; label: string };

type Stats = (ShareStat | null)[];

/** What it paid, signed like the journal's row ("+30 XP"), so it reads as a gain and not a score. */
function xp(session: CompletedSession, t: TFunction, language: AppLanguage): ShareStat | null {
  if (session.xpEarned <= 0) return null;
  return { value: `+${formatCount(language, session.xpEarned)}`, label: t("share.xp") };
}

/** Ground first, then the figures the journal's own Ground panel gives, from the same columns. */
function outingStats(
  session: CompletedSession,
  t: TFunction,
  language: AppLanguage,
  unit: DistanceUnit,
  rate: RateKind,
): Stats {
  const metres = session.leaguesM ?? 0;
  const moving = session.movingSeconds ?? session.durationSeconds ?? 0;
  const ascent = session.ascentM ?? 0;
  // A distance and a time the hero typed make no pace (nothing was measured to divide), and the
  // distance wears the one mark the Journal gives it, in its place under the figure.
  const typed = session.byHand != null;
  const paced = metres > 0 && moving > 0 && !typed;
  return [
    metres > 0
      ? {
          value: formatDistance(metres, unit, language),
          label: t(typed ? "past_session.hand_mark_distance" : "share.distance"),
        }
      : null,
    moving > 0
      ? { value: formatDuration(moving, language), label: t("journal.ground_moving") }
      : null,
    paced
      ? {
          value: formatRate(metres, moving * 1000, unit, language, rate),
          label: t(`journal.ground_${rate}`),
        }
      : null,
    ascent > 0
      ? { value: formatElevation(ascent, unit, language), label: t("journal.ground_climbed") }
      : null,
    xp(session, t, language),
  ];
}

/** A workout's length, its rounds and what it paid. */
function workoutStats(session: CompletedSession, t: TFunction, language: AppLanguage): Stats {
  const rounds = new Set(session.exercises.map((e) => e.roundIndex)).size;
  const duration = session.durationSeconds ?? 0;
  return [
    duration > 0 ? { value: formatDuration(duration, language), label: t("share.duration") } : null,
    rounds > 0 ? { value: formatCount(language, rounds), label: t("share.rounds") } : null,
    xp(session, t, language),
  ];
}

/**
 * The numbers under a shared card, each one only when it measured something. A zero is left out
 * rather than drawn: "0 m climbed" on a flat walk reads as a failure.
 */
export function shareStats(
  session: CompletedSession,
  t: TFunction,
  language: AppLanguage,
  unit: DistanceUnit,
  rate: RateKind,
): ShareStat[] {
  const stats =
    session.outing != null
      ? outingStats(session, t, language, unit, rate)
      : workoutStats(session, t, language);
  return stats.filter((s): s is ShareStat => s !== null);
}

/**
 * The figures under the year's chronicle. The sessions, the time and the village always stand, so
 * a week-old hero's card keeps a veteran's shape; the rest is left out at zero, as above.
 */
export function chronicleStats(
  chronicle: Chronicle,
  t: TFunction,
  language: AppLanguage,
  unit: DistanceUnit,
): ShareStat[] {
  const { figures, bosses, longestFlame } = chronicle;
  const sessions = figures.quests + figures.outings;
  const count = (n: number, key: string): ShareStat | null =>
    n > 0 ? { value: formatCount(language, n), label: t(key, { count: n }) } : null;
  const stats: Stats = [
    { value: formatCount(language, sessions), label: t("chronicle.sessions", { count: sessions }) },
    {
      // In hours, as the Journal writes the same total: a year in minutes read "4537 min 42s".
      value: formatHoursMinutes(t, figures.questSeconds + figures.outingSeconds),
      label: t("share.duration"),
    },
    figures.leaguesM > 0
      ? { value: formatDistance(figures.leaguesM, unit, language), label: t("share.distance") }
      : null,
    count(figures.records, "chronicle.records"),
    count(bosses, "chronicle.bosses"),
    count(longestFlame, "chronicle.flame_days"),
    { value: TIER_NAMES[chronicle.villageTier][language], label: t("chronicle.village") },
  ];
  return stats.filter((s): s is ShareStat => s !== null);
}

/**
 * What the card's kicker calls the session: the boss it felled, else the record it set, else what
 * kind of session it was. A record counts from the row's flag as well as its detail, so a session
 * from before the detail was kept (`0051`) is announced as the journal's list announces it.
 */
export function shareKicker(
  log: { records: readonly unknown[]; session: Pick<CompletedSession, "hasNewRecords" | "outing"> },
  felledBoss: boolean,
): string {
  if (felledBoss) return "share.kicker_kill";
  if (log.records.length > 0 || log.session.hasNewRecords) return "share.kicker_record";
  return log.session.outing != null ? "share.kicker_outing" : "share.kicker_quest";
}

/**
 * The run as a picture that leaves the phone may show it: without its first and last stretch,
 * map or not, since a loop from the front door draws the street in front of it either way. Empty
 * for a run too short to keep anything, which then shares as a workout does, with its painting.
 */
export function sharedLine(trace: readonly (readonly LngLat[])[]): (readonly LngLat[])[] {
  return trimEnds(trace, HIDDEN_ENDS_M);
}
