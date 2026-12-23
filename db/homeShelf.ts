import { getRecentSessionHistory } from "./completed";
import { getChainTo, listExercises } from "./exercises";
import { hasOutdoorMovement } from "./expeditions";
import { getFavouriteQuestIds } from "./favourites";
import { getAdvancedQuestIds, getLastWorkoutByQuest } from "./muscleBalance";
import { getOathProgress, isOathFrozen, oathNeedsExercise } from "./oaths";
import { preferences } from "./preferences";
import { previewQuests } from "./preview";
import { getAllQuestConfigs, indexExercises } from "./questConfig";
import { getEligibleQuestIds, listQuestTemplates, type QuestTemplate } from "./quests";
import { type BuildingCode, type QuestType, questType } from "./schema";
import { mainBuilding } from "./village";

/** How many sessions stand beside the recommended one: past that it is the gallery's job. */
const SHELF_SIZE = 4;
/** Sessions for the hero's goal: two, so the shelf still holds something else. */
const GOAL_SIZE = 2;
/** Among sessions nothing tells apart, how many take turns, one a day. */
const TURNS = 3;

export type ShelfCandidate = {
  id: number;
  /** Null for a quest the hero wrote. */
  type: QuestType | null;
  seconds: number;
  /** Epoch seconds, null when never done. */
  lastDoneAt: number | null;
  favourite: boolean;
  /** Trains the movement the hero swore on. */
  goal: boolean;
  /** A big step up for this hero: offered after the others. */
  leap: boolean;
};

/** Best first, the equals at the top taking turns from one day to the next. */
function inTurn(candidates: readonly ShelfCandidate[], day: number): ShelfCandidate[] {
  const sorted = [...candidates].sort(
    (a, b) =>
      Number(a.leap) - Number(b.leap) ||
      (a.lastDoneAt ?? 0) - (b.lastDoneAt ?? 0) ||
      a.seconds - b.seconds ||
      a.id - b.id,
  );
  const first = sorted[0];
  const equals = sorted
    .filter((c) => c.leap === first?.leap && c.lastDoneAt === first.lastDoneAt)
    .slice(0, TURNS);
  const at = equals.length > 0 ? day % equals.length : 0;
  return [...equals.slice(at), ...equals.slice(0, at), ...sorted.slice(equals.length)];
}

/** Why a session is on the shelf, when it is there for the hero's own reasons. */
export type ShelfReason = "goal" | "last" | "favourite" | null;

/**
 * The sessions offered beside the recommended one: those for the hero's goal, the last one done,
 * their favourites, then one per type of training. Within a type, what is within reach first, never
 * done before done, then longest ago, then shortest; and the first equals take turns by `day`, or a
 * session left aside would stand there every day.
 */
export function pickShelf(
  candidates: readonly ShelfCandidate[],
  { exclude, last, day }: { exclude: number | null; last: number | null; day: number },
): { id: number; why: ShelfReason }[] {
  const open = candidates.filter((c) => c.id !== exclude);
  const goals = inTurn(
    open.filter((c) => c.goal && c.id !== last),
    day,
  ).slice(0, GOAL_SIZE);
  const picked = [
    ...goals.map((c) => ({ ...c, why: "goal" as const })),
    ...open.filter((c) => c.id === last).map((c) => ({ ...c, why: "last" as const })),
    ...open
      .filter((c) => c.favourite && c.id !== last && !goals.includes(c))
      .map((c) => ({ ...c, why: "favourite" as const })),
  ];
  const types = new Set(picked.map((c) => c.type));
  const others = [...new Set(open.map((c) => c.type))].filter((t) => t !== null && !types.has(t));
  const rest = inTurn(
    others.flatMap((type) =>
      inTurn(
        open.filter((c) => c.type === type),
        day,
      ).slice(0, 1),
    ),
    0,
  );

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

/**
 * The movements that serve the oath, every rung of its ladder: a quest written on any of them hands
 * the hero the rung they stand on. Empty without an oath on a movement, or with one on hold.
 */
async function goalMovements(): Promise<ReadonlySet<number>> {
  const progress = await getOathProgress();
  if (!progress || progress.isFulfilled || !oathNeedsExercise(progress.oath.metric)) {
    return new Set();
  }
  const { exerciseId } = progress.oath;
  if (exerciseId === null || (await isOathFrozen(progress.oath))) return new Set();
  const chain = await getChainTo(exerciseId);
  return new Set([exerciseId, ...(chain?.rungs.map((r) => r.exercise.id) ?? [])]);
}

/** The shelf as Home draws it. Outings are left out: they have their own row, with a goal to set. */
export async function homeShelf(exclude: number | null): Promise<ShelfQuest[]> {
  const [
    templates,
    exercises,
    configs,
    eligible,
    favourites,
    lastDone,
    recent,
    goal,
    advanced,
    level,
  ] = await Promise.all([
    listQuestTemplates(),
    listExercises(),
    getAllQuestConfigs(),
    getEligibleQuestIds(),
    getFavouriteQuestIds(),
    getLastWorkoutByQuest(),
    getRecentSessionHistory(1),
    goalMovements(),
    getAdvancedQuestIds(),
    preferences.getTrainingLevel(),
  ]);
  const now = new Date();
  const day = Math.round(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000);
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
      goal: q.exercises.some((e) => goal.has(e.exerciseId)),
      leap: level !== "advanced" && advanced.has(q.id) && !lastDone.has(q.id),
    })),
    { exclude, last, day },
  );
  return picked.flatMap(({ id, why }) => {
    const quest = open.find((q) => q.id === id);
    if (!quest) return [];
    const movements = quest.exercises.flatMap((e) => byId[e.exerciseId] ?? []);
    return [{ quest, seconds: seconds(id), why, building: mainBuilding(movements) }];
  });
}
