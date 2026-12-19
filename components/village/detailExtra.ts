// What the village detail sheet and the iso bubble (MapBubble.tsx) load and format the same way:
// the deeds behind a number, fetched only when opened, and the date of a deed.

import { type FinishedAdventureSummary, listFinishedRunSummaries } from "@/db/adventures";
import {
  type ContributingExercise,
  type ContributingSession,
  getContributingExercises,
  getRecentContributingSessions,
} from "@/db/completed";
import { getExerciseById } from "@/db/exercises";
import { buildingDefinitions } from "@/db/schema";
import type { VillageSelection } from "./VillageDetailSheet";

export const DATE_OPTIONS: Intl.DateTimeFormatOptions = {
  day: "numeric",
  month: "short",
  year: "numeric",
};

/** The detail sheet's second half: the deeds behind the number, fetched only when opened. */
export type Extra =
  | {
      kind: "sessions";
      sessions: ContributingSession[];
      /** Only read for the iso card (`loadExtra` with `exercises`): absent for the old sheet. */
      exercises?: ContributingExercise[];
      /** G8L-81: whether one of those movements is held (measured in time), so the hold note means something here. */
      holds?: boolean;
    }
  | { kind: "adventures"; adventures: FinishedAdventureSummary[] }
  | null;

export async function loadExtra(
  selected: VillageSelection,
  options: { exercises?: boolean } = {},
): Promise<Extra> {
  if (selected.kind === "boss") {
    return { kind: "adventures", adventures: await listFinishedRunSummaries() };
  }

  const building = selected.building;

  // The hall lists the routes that raised it, the arena the bosses fought again: the same
  // split as the tally, so the list never shows a campaign the level did not count.
  if (building.driver === "routes" || building.driver === "rematches") {
    const summaries = await listFinishedRunSummaries();
    return {
      kind: "adventures",
      adventures:
        building.driver === "routes"
          ? summaries.filter((s) => s.kind !== "boss")
          : rematchedMonsters(summaries),
    };
  }

  if (building.driver === "muscle" && building.relatedMuscle) {
    return await sessionsExtra({ muscle: building.relatedMuscle }, options.exercises);
  }

  if (building.driver === "style") {
    const style = buildingDefinitions[building.code].relatedStyle;
    if (style) {
      return await sessionsExtra({ style }, options.exercises);
    }
  }

  return null;
}

/** One line per monster beaten again, whichever adventures it fell in, like `tallyFinishedRuns`. */
export function rematchedMonsters(
  summaries: readonly FinishedAdventureSummary[],
): FinishedAdventureSummary[] {
  const byMonster = new Map<string | null, FinishedAdventureSummary>();
  for (const s of summaries) {
    if (s.kind !== "boss") continue;
    const monster = s.bossImagePath ?? s.imagePath;
    const seen = byMonster.get(monster);
    if (!seen) {
      byMonster.set(monster, s);
      continue;
    }
    const latest = (s.lastFinishedAt ?? 0) > (seen.lastFinishedAt ?? 0) ? s : seen;
    byMonster.set(monster, { ...latest, timesFinished: seen.timesFinished + s.timesFinished });
  }
  return [...byMonster.values()].filter((s) => s.timesFinished > 1);
}

async function sessionsExtra(
  filter: Parameters<typeof getRecentContributingSessions>[0],
  withExercises = false,
): Promise<Extra> {
  const sessions = await getRecentContributingSessions(filter);
  if (!withExercises) return { kind: "sessions", sessions };
  const exercises = await getContributingExercises(filter);
  // shortcut: the hero's five biggest movements only, read one by one; a held sixth goes unsaid. A measure on
  // ContributingExercise would make it exact (db/completed.ts)
  const moves = await Promise.all(exercises.map((e) => getExerciseById(e.exerciseId)));
  return { kind: "sessions", sessions, exercises, holds: moves.some((m) => m?.measure === "time") };
}
