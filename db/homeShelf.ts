import { getRecentSessionHistory } from "./completed";
import { listExercises } from "./exercises";
import { hasOutdoorMovement } from "./expeditions";
import { getFavouriteQuestIds } from "./favourites";
import { getLastWorkoutByQuest } from "./muscleBalance";
import { previewQuests } from "./preview";
import { getAllQuestConfigs, indexExercises } from "./questConfig";
import { getEligibleQuestIds, listQuestTemplates, type QuestTemplate } from "./quests";
import { type BuildingCode, type QuestType, questType } from "./schema";
import { mainBuilding } from "./village";

/** How many sessions stand beside the recommended one: past that it is the gallery's job. */
const SHELF_SIZE = 4;

export type ShelfCandidate = {
  id: number;
  /** Null for a quest the hero wrote. */
  type: QuestType | null;
  seconds: number;
  /** Epoch seconds, null when never done. */
  lastDoneAt: number | null;
  favourite: boolean;
};

/** Why a session is on the shelf, when it is there for the hero's own reasons. */
export type ShelfReason = "last" | "favourite" | null;

/**
 * The sessions offered beside the recommended one: the last one done, the hero's favourites, then
 * one per type of training. Within a type, never done first, then longest ago, then shortest.
 */
export function pickShelf(
  candidates: readonly ShelfCandidate[],
  { exclude, last }: { exclude: number | null; last: number | null },
): { id: number; why: ShelfReason }[] {
  const open = candidates.filter((c) => c.id !== exclude);
  const picked = [
    ...open.filter((c) => c.id === last).map((c) => ({ ...c, why: "last" as const })),
    ...open
      .filter((c) => c.favourite && c.id !== last)
      .map((c) => ({ ...c, why: "favourite" as const })),
  ];
  const types = new Set(picked.map((c) => c.type));
  const rest = open
    .filter((c) => c.type !== null && !types.has(c.type))
    .sort(
      (a, b) => (a.lastDoneAt ?? 0) - (b.lastDoneAt ?? 0) || a.seconds - b.seconds || a.id - b.id,
    )
    .filter((c) => !types.has(c.type) && types.add(c.type));

  return [...picked, ...rest.map((c) => ({ ...c, why: null }))]
    .slice(0, SHELF_SIZE)
    .map(({ id, why }) => ({ id, why }));
}

export type ShelfQuest = {
  quest: QuestTemplate;
  seconds: number;
  why: ShelfReason;
  building: BuildingCode | null;
};

/** The shelf as Home draws it. Outings are left out: they have their own row, with a goal to set. */
export async function homeShelf(exclude: number | null): Promise<ShelfQuest[]> {
  const [templates, exercises, configs, eligible, favourites, lastDone, recent] = await Promise.all(
    [
      listQuestTemplates(),
      listExercises(),
      getAllQuestConfigs(),
      getEligibleQuestIds(),
      getFavouriteQuestIds(),
      getLastWorkoutByQuest(),
      getRecentSessionHistory(1),
    ],
  );
  const byId = indexExercises(exercises);
  // A mixed quest that reads the position starts from its own screen, after its notice.
  const last = recent[0]?.questId ?? null;
  const open = templates.filter(
    (q) =>
      // What the hero did or pinned is their choice, whatever the app would have picked for them.
      (eligible.has(q.id) || q.id === last || favourites.has(q.id)) && !hasOutdoorMovement(q, byId),
  );
  const previews = await previewQuests(open, byId, configs);
  const seconds = (id: number) => previews.get(id)?.seconds ?? 0;

  const picked = pickShelf(
    open.map((q) => ({
      id: q.id,
      type: q.archetype ? questType(q.archetype) : null,
      seconds: seconds(q.id),
      lastDoneAt: lastDone.get(q.id) ?? null,
      favourite: favourites.has(q.id),
    })),
    { exclude, last },
  );
  return picked.flatMap(({ id, why }) => {
    const quest = open.find((q) => q.id === id);
    if (!quest) return [];
    const movements = quest.exercises.flatMap((e) => byId[e.exerciseId] ?? []);
    return [{ quest, seconds: seconds(id), why, building: mainBuilding(movements) }];
  });
}
